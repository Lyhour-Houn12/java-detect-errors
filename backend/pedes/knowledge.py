"""Loads the JSON knowledge files into SQLite at startup and reads them back for the engine."""
import json
import sqlite3
from contextlib import closing
from pathlib import Path

FOLDER = Path(__file__).resolve().parent.parent / "knowledge"
STATUSES = {"draft", "approved", "rejected"}
EXPLANATIONS = ("cause_km", "cause_en", "fix_km", "fix_en")

SCHEMA = """
DROP TABLE IF EXISTS rules;
DROP TABLE IF EXISTS entries;
DROP TABLE IF EXISTS categories;
CREATE TABLE categories (id TEXT PRIMARY KEY, name TEXT NOT NULL, name_km TEXT NOT NULL);
CREATE TABLE entries (
    id TEXT PRIMARY KEY, category TEXT NOT NULL REFERENCES categories(id), status TEXT NOT NULL,
    content TEXT NOT NULL
);
CREATE TABLE rules (
    rule_id TEXT PRIMARY KEY, entry_id TEXT REFERENCES entries(id), status TEXT NOT NULL,
    priority INTEGER NOT NULL, conditions TEXT NOT NULL, adds TEXT NOT NULL
);
"""


def read_json(path):
    return json.loads(Path(path).read_text(encoding="utf-8"))


def connect(database):
    connection = sqlite3.connect(database)
    connection.row_factory = sqlite3.Row
    connection.execute("PRAGMA foreign_keys = ON")
    return connection


def load(database, folder=FOLDER):
    """Replace the stored knowledge with the files. A bad file stops startup with its name."""
    with closing(connect(database)) as db, db:
        db.executescript(SCHEMA)
        for category in read_json(folder / "categories.json"):
            db.execute("INSERT INTO categories VALUES (:id, :name, :name_km)", category)
        for rule in read_json(folder / "shared_rules.json"):
            _add_rule(db, rule, None, rule["status"])
        for path in sorted((folder / "entries").glob("*.json")):
            try:
                entry = read_json(path)
                if entry["status"] not in STATUSES:
                    raise ValueError(f"unknown status {entry['status']!r}")
                if entry["status"] == "approved" and not entry["reviewer"]:
                    raise ValueError("an approved entry needs a reviewer")
                if not all(entry[field] for field in EXPLANATIONS):
                    raise ValueError("an explanation is empty")
                db.execute("INSERT INTO entries VALUES (?, ?, ?, ?)",
                           (entry["id"], entry["category"], entry["status"], json.dumps(entry, ensure_ascii=False)))
                for rule in entry["rules"]:
                    _add_rule(db, rule, entry["id"], entry["status"])
            except (KeyError, ValueError, sqlite3.IntegrityError) as error:
                raise ValueError(f"{path.name}: {error!r}") from error
        _check_conclusions(db)


def _check_conclusions(db):
    """A diagnosis must name an existing entry, and a category must match that entry's own."""
    categories_by_entry = dict(db.execute("SELECT id, category FROM entries").fetchall())
    for row in db.execute("SELECT rule_id, entry_id, adds FROM rules"):
        adds = json.loads(row["adds"])
        if "diagnosis" in adds and adds["diagnosis"] not in categories_by_entry:
            raise ValueError(f"{row['rule_id']}: no entry named {adds['diagnosis']!r}")
        if "category" in adds and adds["category"] != categories_by_entry.get(row["entry_id"]):
            raise ValueError(f"{row['rule_id']}: category differs from its entry")


def _add_rule(db, rule, entry_id, status):
    if status not in STATUSES or not rule["conditions"] or not rule["adds"]:
        raise ValueError(f"{rule['rule_id']}: needs a valid status, conditions and adds")
    db.execute("INSERT INTO rules VALUES (?, ?, ?, ?, ?, ?)",
               (rule["rule_id"], entry_id, status, rule["priority"],
                json.dumps(rule["conditions"]), json.dumps(rule["adds"])))


def rules(database):
    with closing(connect(database)) as db:
        return [dict(row) | {"conditions": json.loads(row["conditions"]), "adds": json.loads(row["adds"])}
                for row in db.execute("SELECT * FROM rules ORDER BY priority DESC, rule_id")]


def entries(database):
    with closing(connect(database)) as db:
        return {row["id"]: json.loads(row["content"]) for row in db.execute("SELECT id, content FROM entries")}


def categories(database):
    with closing(connect(database)) as db:
        return {row["id"]: dict(row) for row in db.execute("SELECT * FROM categories")}
