import time

import pytest

from pedes import runner


def program(body, before=""):
    return before + "public class Main { public static void main(String[] args) throws Exception {\n" + body + "\n} }"


def start(client, code):
    response = client.post("/api/runs", json={"code": code})
    assert response.status_code in (200, 201), response.get_json()
    return response.get_json()


def read(client, run_id, until=None):
    """Read until the program ends, or until its output contains `until`."""
    text, deadline = "", time.monotonic() + 15
    while time.monotonic() < deadline:
        part = client.get(f"/api/runs/{run_id}?from={len(text)}").get_json()
        text += part["output"]
        if part["done"] or (until and until in text):
            return text, part
    pytest.fail(f"The program did not end. Output: {text[:200]}")


def test_output_is_shown(client):
    run = start(client, program('System.out.println("សួស្ដី");'))
    assert (run["status"], run["results"]) == ("running", [])
    folder = runner.get(run["id"]).folder
    text, end = read(client, run["id"])
    assert text.splitlines() == ["សួស្ដី"]
    assert (end["ending"], end["exit_code"]) == ("finished", 0)
    assert not folder.exists()


def test_program_can_ask_for_input(client):
    run = start(client, program('var in = new Scanner(System.in); System.out.print("Name? ");'
                                'System.out.println("Hi " + in.nextLine());', "import java.util.*;\n"))
    assert read(client, run["id"], until="Name? ")[0] == "Name? "
    assert client.post(f"/api/runs/{run['id']}/input", json={"text": "ដារ៉ា\n"}).status_code == 204
    assert "Hi ដារ៉ា" in read(client, run["id"])[0]


def test_code_with_errors_is_not_run(client):
    run = start(client, program('int age = "20";'))
    assert (run["status"], run["id"]) == ("mistakes", None)
    assert run["results"][0]["diagnosis"]["id"] == "JAVA_007"


def test_mistakes_that_javac_accepts_are_run_and_reported(client):
    run = start(client, program("int[] a = {1}; for (int i = 0; i <= a.length; i++) { System.out.println(a[i]); }"))
    assert [r["diagnosis"]["id"] for r in run["results"]] == ["JAVA_020"]
    text, end = read(client, run["id"])
    assert "ArrayIndexOutOfBoundsException" in text and "(Main.java:2)" in text
    assert end["exit_code"] == 1


@pytest.mark.parametrize("code, status", [
    ("class A { }", "no_main"),
    ("class A { private static void main(String[] args) { } }", "no_main"),
    ("class A { } public class B { public static void main(String... args) { } }", "running"),
    ("package shop; public class B { public static void main(String[] args) { } }", "running"),
    ("void main() { IO.println(1); }", "running"),
])
def test_main_class_is_found(client, code, status):
    run = start(client, code)
    assert run["status"] == status
    if run["id"]:
        assert read(client, run["id"])[1]["exit_code"] == 0


def test_endless_loop_can_be_stopped(client):
    run = start(client, program("while (true) { }"))
    assert client.delete(f"/api/runs/{run['id']}").status_code == 204
    assert read(client, run["id"])[1]["ending"] == "stopped"


def test_endless_output_is_cut(client):
    text, end = read(client, start(client, program('while (true) System.out.println("x");'))["id"])
    assert (end["ending"], len(text)) == ("output_limit", runner.MAX_OUTPUT)


@pytest.mark.parametrize("limit, ending", [("MAX_SECONDS", "time_limit"), ("ABANDONED", "stopped")])
def test_forgotten_program_is_stopped(client, monkeypatch, limit, ending):
    monkeypatch.setattr(runner, limit, 0.2)
    run = runner.get(start(client, program("System.in.read();"))["id"])
    run.process.wait(timeout=5)
    assert run.read(0)["ending"] == ending


def test_only_a_few_programs_run_at_once(client):
    runs = [runner.get(start(client, program("System.in.read();"))["id"]) for _ in range(runner.MAX_RUNS + 1)]
    runs[0].process.wait(timeout=5)
    assert all(run.process.poll() is None for run in runs[1:])
    for run in runs[1:]:
        run.stop("stopped")


def test_other_sites_cannot_start_programs(client):
    code = program("")
    assert client.post("/api/runs", json={"code": code}, headers={"Host": "evil.example"}).status_code == 400
    # A web page may send plain text to another site without permission, but not JSON.
    assert client.post("/api/runs", data=f'{{"code": "{code}"}}', content_type="text/plain").status_code == 400


def test_unknown_run(client):
    assert client.get("/api/runs/none").status_code == 404
    assert client.post("/api/runs/none/input", json={"text": "x"}).status_code == 404


@pytest.mark.parametrize("body, topic", [
    ("System.out.println(10 / Integer.parseInt(\"0\"));", "whole_division"),
    ("int[] a = {1}; int i = a.length; System.out.println(a[i]);", "index"),
    ("throw new IllegalStateException();", None),
])
def test_crash_is_explained(client, body, topic):
    end = read(client, start(client, program(body))["id"])[1]
    assert end["exit_code"] == 1
    assert (end["crash"] and end["crash"]["topic"]) == topic


def test_typing_a_word_for_a_number_is_explained(client):
    run = start(client, program('var in = new Scanner(System.in); System.out.print("Age? "); int age = in.nextInt();'
                                "System.out.println(age);", "import java.util.*;\n"))
    read(client, run["id"], until="Age? ")
    client.post(f"/api/runs/{run['id']}/input", json={"text": "abc\n"})
    end = read(client, run["id"])[1]
    assert end["crash"]["exception"] == "InputMismatchException"
