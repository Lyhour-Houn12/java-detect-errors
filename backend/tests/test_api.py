import sqlite3

import pytest

from pedes import create_app, extractor, history


@pytest.mark.parametrize("body, status", [
    ({"code": "  \n"}, 400), ({}, 400), ([], 400), ({"code": 5}, 400),
    ({"code": "x" * 20_001}, 413), ({"code": "x" * 300_000}, 413),
])
def test_bad_input_is_rejected(client, body, status):
    for url in ("/api/analyze", "/api/history"):
        response = client.post(url, json=body)
        assert response.status_code == status
        assert response.get_json()["error"]


def test_analyzing_does_not_fill_the_history(client):
    before = client.get("/api/history").get_json()
    client.post("/api/analyze", json={"code": "class A { }"})
    assert client.get("/api/history").get_json() == before


def test_missing_java_is_reported(client, monkeypatch):
    def broken(*_args):
        raise extractor.ExtractorError("no java")
    monkeypatch.setattr(extractor, "extract", broken)
    assert client.post("/api/analyze", json={"code": "class A { }"}).status_code == 503


def test_knowledge_base_is_listed(client):
    body = client.get("/api/rules").get_json()
    assert len(body["categories"]) == 6
    assert [lesson["number"] for lesson in body["lessons"]] == [1, 2, 3, 4, 5, 6, 7]
    assert body["topics"][0]["id"] == "program"
    assert {topic["lesson"] for topic in body["topics"]} == {lesson["id"] for lesson in body["lessons"]}
    assert {"ISSUE_01", "JAVA_001.1"} <= {r["rule_id"] for r in body["rules"]}
    assert "JAVA_001" in {e["id"] for e in body["entries"]}
    assert client.get("/api/examples").get_json()["examples"]


def test_history_can_be_listed_reopened_and_deleted(client):
    code = "class A { int x = y; int z = y; }"
    saved = client.post("/api/history", json={"code": code}).get_json()
    url = f"/api/history/{saved['id']}"

    newest = client.get("/api/history").get_json()["history"][0]
    assert (newest["id"], newest["problem_count"]) == (saved["id"], 2)
    assert newest["diagnoses"] == [{"name": "Undeclared variable", "name_km": "អថេរមិនទាន់ប្រកាស"}]
    reopened = client.get(url).get_json()
    assert (reopened["code"], reopened["results"]) == (code, saved["results"])

    assert client.delete(url).status_code == 204
    assert client.get(url).status_code == client.delete(url).status_code == 404


def test_history_survives_a_restart(tmp_path):
    config = {"DATABASE": str(tmp_path / "test.sqlite3")}
    create_app(config).test_client().post("/api/history", json={"code": "class A { }"})
    assert len(create_app(config).test_client().get("/api/history").get_json()["history"]) == 1


def test_old_history_gets_english(client):
    database = client.application.config["DATABASE"]
    results = client.post("/api/analyze", json={"code": "class A { int x = y; }"}).get_json()["results"]
    english = {field: results[0]["diagnosis"].pop(field) for field in ("cause_en", "fix_en")}
    saved = history.save(database, "class A { int x = y; }", results)
    diagnosis = client.get(f"/api/history/{saved}").get_json()["results"][0]["diagnosis"]
    assert {field: diagnosis[field] for field in english} == english


def test_saved_code_can_be_named(client):
    code = "class A { }"
    saved = client.post("/api/history", json={"code": code, "name": "  លំហាត់ loop "}).get_json()
    url = f"/api/history/{saved['id']}"
    assert client.get("/api/history").get_json()["history"][0]["name"] == "លំហាត់ loop"
    assert client.patch(url, json={"name": "New"}).status_code == 204
    assert client.get(url).get_json()["name"] == "New"
    for bad in (5, "x" * 61):
        assert client.patch(url, json={"name": bad}).status_code == 400
        assert client.post("/api/history", json={"code": code, "name": bad}).status_code == 400
    assert client.patch("/api/history/999999", json={"name": "x"}).status_code == 404


def test_older_database_gets_names(tmp_path):
    database = tmp_path / "old.sqlite3"
    with sqlite3.connect(database) as db:
        db.execute("""CREATE TABLE analyses (id INTEGER PRIMARY KEY AUTOINCREMENT, created_at TEXT NOT NULL,
                      code TEXT NOT NULL, results TEXT NOT NULL)""")
        db.execute("INSERT INTO analyses VALUES (1, '2026-12-25T03:00:00+00:00', 'class A { }', '[]')")
    client = create_app({"DATABASE": str(database)}).test_client()
    assert [(h["id"], h["name"]) for h in client.get("/api/history").get_json()["history"]] == [(1, "")]
