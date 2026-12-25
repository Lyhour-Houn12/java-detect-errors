"""Every entry must recognise its own broken code and stay silent on its corrected code."""
import json
import re
import shutil
import subprocess

import pytest

from pedes import extractor, knowledge
from pedes.knowledge import FOLDER, read_json

ENTRIES = [read_json(path) for path in sorted((FOLDER / "entries").glob("*.json"))]
LESSONS = [read_json(path) for path in sorted((FOLDER / "lessons").glob("*.json"))]


@pytest.mark.parametrize("entry", ENTRIES, ids=lambda e: e["id"])
def test_broken_code_is_diagnosed(entry, analyze):
    results = analyze(entry["broken_code"])
    assert [r["diagnosis"] and r["diagnosis"]["id"] for r in results] == [entry["id"]]
    assert (results[0]["message"] or "").startswith(entry["javac_output"] or "")
    assert (results[0]["message"] is None) == (entry["javac_output"] is None)
    assert set(results[0]["facts"]) <= set(read_json(FOLDER / "facts.json"))
    explanation = results[0]["diagnosis"]
    assert explanation["lesson"]["id"] == entry["lesson"]
    assert "…" not in "".join(explanation[field] for field in knowledge.EXPLANATIONS), "a fact is missing"


@pytest.mark.parametrize("entry", ENTRIES, ids=lambda e: e["id"])
def test_corrected_code_has_no_problem(entry, analyze):
    assert analyze(entry["corrected_code"]) == []


@pytest.mark.parametrize("field, groups", [("category", read_json(FOLDER / "categories.json")), ("lesson", LESSONS)])
def test_every_category_and_lesson_has_at_least_two_entries(field, groups):
    for group in groups:
        assert sum(e[field] == group["id"] for e in ENTRIES) >= 2, group["id"]


@pytest.mark.parametrize("topic_id", [topic["id"] for lesson in LESSONS for topic in lesson["topics"]])
def test_example_of_a_lesson_is_correct_and_prints_what_the_lesson_shows(topic_id, client, tmp_path):
    topic = next(t for t in client.get("/api/rules").get_json()["topics"] if t["id"] == topic_id)
    assert client.post("/api/analyze", json={"code": topic["program"]}).get_json()["results"] == []
    source = tmp_path / "Main.java"
    source.write_text(topic["program"], encoding="utf-8")
    typed = "".join(line + "\n" for line in re.findall(r"\[\[(.*?)\]\]", topic["output"]))
    ran = subprocess.run([extractor.tool("java"), str(source)], input=typed, capture_output=True, text=True, timeout=30)
    assert (ran.stdout, ran.stderr) == (re.sub(r"\[\[.*?\]\]\n", "", topic["output"]), "")


def test_every_fact_of_the_extractor_is_listed():
    listed = set(read_json(FOLDER / "facts.json"))
    code = "\n".join(entry["broken_code"].replace("class Main", f"class {entry['id']}") for entry in ENTRIES
                     if not entry["javac_output"])
    for problem in extractor.extract(code):
        assert set(problem["facts"]) <= listed


RULE = {"rule_id": "X", "priority": 1, "conditions": {"name": "a"}, "adds": {"issue": "Y"}}


@pytest.mark.parametrize("change, reason", [
    ({"status": "approved"}, "needs a reviewer"),
    ({"status": "finished"}, "unknown status 'finished'"),
    ({"category": "spelling"}, "no category named 'spelling'"),
    ({"lesson": "threads"}, "no lesson named 'threads'"),
    ({"topic": "input"}, "no topic named 'input' in the lesson 'basics'"),
    ({"fix_en": ""}, "fix_en is empty"),
    ({"sample": ""}, "sample is empty"),
    ({"fix_en": "Write {nmae}."}, "no fact named 'nmae', did you mean 'name'"),
    ({"rules": [RULE | {"adds": {"diagnosis": "JAVA_999"}}]}, "X: no entry named 'JAVA_999'"),
    ({"rules": [RULE | {"conditions": {}}]}, "X: needs a valid status, conditions and adds"),
    ({"rules": [RULE | {"conditions": {"limt": "5"}}]}, "X: there is no fact named 'limt', did you mean 'limit'"),
    ({"rules": [RULE | {"conditions": {"limit": {"one_of": ["5"]}}}]}, "X: limit: unknown test 'one_of'"),
    ({"rules": [RULE | {"priority": "high"}]}, "X: the priority must be a whole number"),
    ({"rules": [RULE, RULE]}, "X: another rule has the same rule_id"),
])
def test_bad_entry_stops_startup_with_the_reason(change, reason, tmp_path):
    folder = tmp_path / "knowledge"
    shutil.copytree(FOLDER, folder)
    path = folder / "entries" / "JAVA_001.json"
    path.write_text(json.dumps(read_json(path) | change), encoding="utf-8")
    with pytest.raises(ValueError, match=re.escape(reason)) as error:
        knowledge.load(tmp_path / "test.sqlite3", folder)
    assert "JAVA_001.json" in str(error.value) or "JAVA_999" in reason
