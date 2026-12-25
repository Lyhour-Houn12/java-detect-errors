"""Every entry must recognise its own broken code and stay silent on its corrected code."""
import json
import shutil

import pytest

from pedes import knowledge
from pedes.knowledge import FOLDER, read_json

ENTRIES = [read_json(path) for path in sorted((FOLDER / "entries").glob("*.json"))]


@pytest.mark.parametrize("entry", ENTRIES, ids=lambda e: e["id"])
def test_broken_code_is_diagnosed(entry, analyze):
    results = analyze(entry["broken_code"])
    assert [r["diagnosis"] and r["diagnosis"]["id"] for r in results] == [entry["id"]]
    assert (results[0]["message"] or "").startswith(entry["javac_output"] or "")
    assert (results[0]["message"] is None) == (entry["javac_output"] is None)
    explanation = results[0]["diagnosis"]
    assert "…" not in "".join(explanation[field] for field in knowledge.EXPLANATIONS), "a fact is missing"


@pytest.mark.parametrize("entry", ENTRIES, ids=lambda e: e["id"])
def test_corrected_code_has_no_problem(entry, analyze):
    assert analyze(entry["corrected_code"]) == []


def test_every_category_has_at_least_two_entries():
    for category in read_json(FOLDER / "categories.json"):
        assert sum(e["category"] == category["id"] for e in ENTRIES) >= 2, category["id"]


@pytest.mark.parametrize("change", [
    {"status": "approved"},  # Nobody reviewed it.
    {"status": "finished"},
    {"category": "spelling"},
    {"fix_en": ""},
    {"rules": [{"rule_id": "X", "priority": 1, "conditions": {"a": 1}, "adds": {"diagnosis": "JAVA_999"}}]},
    {"rules": [{"rule_id": "X", "priority": 1, "conditions": {}, "adds": {"a": 1}}]},
])
def test_bad_entry_stops_startup(change, tmp_path):
    folder = tmp_path / "knowledge"
    shutil.copytree(FOLDER, folder)
    path = folder / "entries" / "JAVA_001.json"
    path.write_text(json.dumps(read_json(path) | change), encoding="utf-8")
    with pytest.raises(ValueError):
        knowledge.load(tmp_path / "test.sqlite3", folder)
