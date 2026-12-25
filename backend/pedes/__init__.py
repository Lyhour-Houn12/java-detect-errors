from pathlib import Path

from flask import Flask, jsonify, request
from werkzeug.exceptions import RequestEntityTooLarge

from . import history, knowledge, runner
from .analysis import add_english, analyze
from .extractor import ExtractorError

MAX_CODE_LENGTH = 20_000
MAX_NAME_LENGTH = 60


def create_app(config=None):
    app = Flask(__name__, instance_path=str(Path(__file__).resolve().parent.parent / "instance"))
    app.json.ensure_ascii = False
    app.config.update(
        DATABASE=str(Path(app.instance_path) / "pedes.sqlite3"),
        ALLOW_DRAFT=True,  # Set to False once the team has approved the rules.
        MAX_CONTENT_LENGTH=256 * 1024,
        # Runs start programs on this computer, so other websites must not reach them through a fake host name.
        TRUSTED_HOSTS=["localhost", "127.0.0.1"],
    )
    app.config.update(config or {})
    Path(app.config["DATABASE"]).parent.mkdir(parents=True, exist_ok=True)
    knowledge.load(app.config["DATABASE"])
    history.prepare(app.config["DATABASE"])

    def fail(status, code):
        """The app shows the text for this code in the chosen language."""
        return jsonify(error=code), status

    @app.errorhandler(RequestEntityTooLarge)
    def body_too_large(_error):
        return fail(413, "too_long")

    def analyze_request(output=None):
        """Analyze the code in the request. Returns (code, results, None) or (None, None, error)."""
        body = request.get_json(silent=True)
        code = body.get("code") if isinstance(body, dict) else None
        if not isinstance(code, str) or not code.strip():
            return None, None, fail(400, "empty_code")
        if len(code) > MAX_CODE_LENGTH:
            return None, None, fail(413, "too_long")
        try:
            return code, analyze(code, app.config["DATABASE"], app.config["ALLOW_DRAFT"], output), None
        except ExtractorError as error:
            app.logger.error("Extractor failed: %s", error)
            return None, None, fail(503, "analysis_failed")

    @app.post("/api/analyze")
    def analyze_code():
        _code, results, error = analyze_request()
        return error or jsonify(results=results)

    @app.post("/api/runs")
    def start_run():
        folder = runner.new_folder()
        _code, results, error = analyze_request(folder)
        status, run_id = (None, None) if error else runner.start(folder)
        if status != "running":
            runner.remove(folder)
        return error or (jsonify(status=status, id=run_id, results=results), 201 if run_id else 200)

    @app.get("/api/runs/<run_id>")
    def read_run(run_id):
        run = runner.get(run_id)
        if not run:
            return fail(404, "run_gone")
        part = run.read(request.args.get("from", 0, int))
        crash = knowledge.explain_crash(run.output, app.config["DATABASE"]) if part["exit_code"] else None
        return jsonify(part | {"crash": crash})

    @app.post("/api/runs/<run_id>/input")
    def type_into_run(run_id):
        run, body = runner.get(run_id), request.get_json(silent=True)
        if not run:
            return fail(404, "run_gone")
        if not isinstance(body, dict) or not isinstance(body.get("text"), str):
            return fail(400, "no_text")
        run.write(body["text"])
        return "", 204

    @app.delete("/api/runs/<run_id>")
    def stop_run(run_id):
        run = runner.get(run_id)
        if run:
            run.stop("stopped")
        return "", 204

    def name_in_request():
        """The name for saved code: "" when none is given, None when it is not usable."""
        body = request.get_json(silent=True)
        name = body.get("name", "") if isinstance(body, dict) else ""
        return name.strip() if isinstance(name, str) and len(name.strip()) <= MAX_NAME_LENGTH else None

    @app.post("/api/history")
    def save_history():
        name = name_in_request()
        if name is None:
            return fail(400, "bad_name")
        code, results, error = analyze_request()
        return error or (jsonify(id=history.save(app.config["DATABASE"], code, results, name), results=results), 201)

    @app.get("/api/history")
    def list_history():
        return jsonify(history=history.recent(app.config["DATABASE"]))

    @app.get("/api/history/<int:analysis_id>")
    def get_history(analysis_id):
        analysis = history.get(app.config["DATABASE"], analysis_id)
        if not analysis:
            return fail(404, "not_found")
        add_english(analysis["results"], app.config["DATABASE"])
        return jsonify(analysis)

    @app.patch("/api/history/<int:analysis_id>")
    def rename_history(analysis_id):
        name = name_in_request()
        if name is None:
            return fail(400, "bad_name")
        return ("", 204) if history.rename(app.config["DATABASE"], analysis_id, name) else fail(404, "not_found")

    @app.delete("/api/history/<int:analysis_id>")
    def delete_history(analysis_id):
        return ("", 204) if history.delete(app.config["DATABASE"], analysis_id) else fail(404, "not_found")

    @app.get("/api/rules")
    def list_rules():
        database = app.config["DATABASE"]
        return jsonify(
            lessons=list(knowledge.lessons(database).values()),
            topics=list(knowledge.topics(database).values()),
            categories=list(knowledge.categories(database).values()),
            entries=list(knowledge.entries(database).values()),
            rules=knowledge.rules(database),
        )

    @app.get("/api/examples")
    def list_examples():
        return jsonify(examples=knowledge.read_json(knowledge.FOLDER / "examples.json"))

    return app
