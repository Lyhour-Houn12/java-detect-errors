"""Loads the JSON knowledge files into SQLite at startup and reads them back for the engine."""
import difflib
import json
import re
import sqlite3
import string
import textwrap
from contextlib import closing, contextmanager
from pathlib import Path

from . import conditions

FOLDER = Path(__file__).resolve().parent.parent / "knowledge"
STATUSES = {"draft", "approved", "rejected"}
EXPLANATIONS = ("cause_km", "cause_en", "fix_km", "fix_en")
TOPIC_TEXTS = ("title_km", "title_en", "text_km", "text_en", "parts", "code", "output")

# Around the lines of an example that is not a whole program.
FRAME = """public class Main {
    public static void main(String[] args) {
%s
    }
}
"""

SCHEMA = """
DROP TABLE IF EXISTS rules;
DROP TABLE IF EXISTS entries;
DROP TABLE IF EXISTS categories;
DROP TABLE IF EXISTS crashes;
DROP TABLE IF EXISTS topics;
DROP TABLE IF EXISTS lessons;
CREATE TABLE lessons (id TEXT PRIMARY KEY, number INTEGER NOT NULL UNIQUE, content TEXT NOT NULL);
CREATE TABLE topics (id TEXT PRIMARY KEY, lesson TEXT NOT NULL REFERENCES lessons(id), content TEXT NOT NULL);
CREATE TABLE crashes (exception TEXT PRIMARY KEY, topic TEXT NOT NULL REFERENCES topics(id), content TEXT NOT NULL);
CREATE TABLE categories (id TEXT PRIMARY KEY, name TEXT NOT NULL, name_km TEXT NOT NULL);
CREATE TABLE entries (
    id TEXT PRIMARY KEY, lesson TEXT NOT NULL REFERENCES lessons(id),
    category TEXT NOT NULL REFERENCES categories(id), status TEXT NOT NULL, content TEXT NOT NULL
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
    """Replace the stored knowledge with the files. A bad file stops startup with its name and the reason."""
    with closing(connect(database)) as db, db:
        db.executescript(SCHEMA)
        for path in sorted((folder / "lessons").glob("*.json")):
            with _errors_in(path.name):
                _add_lesson(db, read_json(path))
        with _errors_in("crashes.json"):
            for crash in read_json(folder / "crashes.json"):
                _add_crash(db, crash)
        with _errors_in("categories.json"):
            db.executemany("INSERT INTO categories VALUES (:id, :name, :name_km)", read_json(folder / "categories.json"))
        with _errors_in("shared_rules.json"):
            shared = read_json(folder / "shared_rules.json")
        entries = {}
        for path in sorted((folder / "entries").glob("*.json")):
            with _errors_in(path.name):
                entries[path.name] = read_json(path)
        with _errors_in("facts.json"):
            # What a rule adds can be used by the next rule, so it is a fact as well.
            every_rule = shared + [rule for entry in entries.values() for rule in entry["rules"]]
            facts = set(read_json(folder / "facts.json")).union(*(rule["adds"] for rule in every_rule))
        for rule in shared:
            with _errors_in("shared_rules.json"):
                _add_rule(db, rule, None, rule["status"], facts)
        for name, entry in entries.items():
            with _errors_in(name):
                _add_entry(db, entry, facts)
        _check_conclusions(db)


@contextmanager
def _errors_in(name):
    try:
        yield
    except KeyError as error:
        raise ValueError(f"{name}: the field {error} is missing") from error
    except (ValueError, sqlite3.Error) as error:
        raise ValueError(f"{name}: {error}") from error


def _check_review(item):
    if item["status"] not in STATUSES:
        raise ValueError(f"unknown status {item['status']!r}")
    if item["status"] == "approved" and not item["reviewer"]:
        raise ValueError("what is approved needs a reviewer")


def _add_lesson(db, lesson):
    _check_review(lesson)
    topics = lesson["topics"]
    about = {field: lesson[field] for field in ("id", "number", "name", "name_km", "status")}
    db.execute("INSERT INTO lessons VALUES (?, ?, ?)", (lesson["id"], lesson["number"], json.dumps(about, ensure_ascii=False)))
    for topic in topics:
        for field in TOPIC_TEXTS:
            if not topic[field]:
                raise ValueError(f"topic {topic['id']!r}: {field} is empty")
        if any(not part[field] for part in topic["parts"] for field in ("code", "means_km", "means_en")):
            raise ValueError(f"topic {topic['id']!r}: a part is empty")
        code = topic["code"]
        program = code if "class " in code else FRAME % textwrap.indent(code.rstrip("\n"), " " * 8)
        db.execute("INSERT INTO topics VALUES (?, ?, ?)",
                   (topic["id"], lesson["id"], json.dumps(topic | {"program": program}, ensure_ascii=False)))


def _add_crash(db, crash):
    if any(not crash[field] for field in EXPLANATIONS):
        raise ValueError(f"{crash['exception']}: a text is empty")
    if not db.execute("SELECT 1 FROM topics WHERE id = ?", (crash["topic"],)).fetchone():
        raise ValueError(f"{crash['exception']}: no topic named {crash['topic']!r}")
    db.execute("INSERT INTO crashes VALUES (?, ?, ?)",
               (crash["exception"], crash["topic"], json.dumps(crash, ensure_ascii=False)))


def _add_entry(db, entry, facts):
    _check_review(entry)
    for table, field in (("lessons", "lesson"), ("categories", "category")):
        if not db.execute(f"SELECT 1 FROM {table} WHERE id = ?", (entry[field],)).fetchone():
            raise ValueError(f"no {field} named {entry[field]!r}")
    if not db.execute("SELECT 1 FROM topics WHERE id = ? AND lesson = ?", (entry["topic"], entry["lesson"])).fetchone():
        raise ValueError(f"no topic named {entry['topic']!r} in the lesson {entry['lesson']!r}")
    for field in ("sample", *EXPLANATIONS):
        if not entry[field]:
            raise ValueError(f"{field} is empty")
        if field == "sample":
            continue
        used = {name for _, name, _, _ in string.Formatter().parse(entry[field]) if name is not None}
        _check_facts(field, used - {"line"}, facts)
    db.execute("INSERT INTO entries VALUES (?, ?, ?, ?, ?)",
               (entry["id"], entry["lesson"], entry["category"], entry["status"], json.dumps(entry, ensure_ascii=False)))
    for rule in entry["rules"]:
        _add_rule(db, rule, entry["id"], entry["status"], facts)


def _add_rule(db, rule, entry_id, status, facts):
    name = rule["rule_id"]
    if status not in STATUSES or not rule["conditions"] or not rule["adds"]:
        raise ValueError(f"{name}: needs a valid status, conditions and adds")
    if type(rule["priority"]) is not int:
        raise ValueError(f"{name}: the priority must be a whole number")
    try:
        conditions.check(rule["conditions"])
    except ValueError as error:
        raise ValueError(f"{name}: {error}") from error
    _check_facts(name, conditions.facts_used(rule["conditions"]), facts)
    if db.execute("SELECT 1 FROM rules WHERE rule_id = ?", (name,)).fetchone():
        raise ValueError(f"{name}: another rule has the same rule_id")
    db.execute("INSERT INTO rules VALUES (?, ?, ?, ?, ?, ?)",
               (name, entry_id, status, rule["priority"], json.dumps(rule["conditions"]), json.dumps(rule["adds"])))


def _check_facts(place, used, facts):
    for name in sorted(used - facts):
        similar = difflib.get_close_matches(name, facts, n=1)
        hint = f", did you mean {similar[0]!r}?" if similar else ". The facts are listed in facts.json."
        raise ValueError(f"{place}: there is no fact named {name!r}{hint}")


def _check_conclusions(db):
    """A diagnosis must name an existing entry, and a category must match that entry's own."""
    categories_by_entry = dict(db.execute("SELECT id, category FROM entries").fetchall())
    for row in db.execute("SELECT rule_id, entry_id, adds FROM rules"):
        adds = json.loads(row["adds"])
        if "diagnosis" in adds and adds["diagnosis"] not in categories_by_entry:
            raise ValueError(f"{row['rule_id']}: no entry named {adds['diagnosis']!r}")
        if "category" in adds and adds["category"] != categories_by_entry.get(row["entry_id"]):
            raise ValueError(f"{row['rule_id']}: category differs from its entry")


def rules(database):
    with closing(connect(database)) as db:
        return [dict(row) | {"conditions": json.loads(row["conditions"]), "adds": json.loads(row["adds"])}
                for row in db.execute("SELECT * FROM rules ORDER BY priority DESC, rule_id")]


def entries(database):
    with closing(connect(database)) as db:
        return {row["id"]: json.loads(row["content"]) for row in db.execute(
            "SELECT entries.id, entries.content FROM entries JOIN lessons ON lessons.id = lesson ORDER BY number, entries.id")}


def lessons(database):
    """The lessons by ID, without their topics."""
    with closing(connect(database)) as db:
        return {row["id"]: json.loads(row["content"]) for row in db.execute("SELECT * FROM lessons ORDER BY number")}


def topics(database):
    """The topics by ID, in the order they are taught. Each has the ID of its lesson."""
    with closing(connect(database)) as db:
        return {row["id"]: json.loads(row["content"]) | {"lesson": row["lesson"]} for row in db.execute(
            "SELECT topics.* FROM topics JOIN lessons ON lessons.id = lesson ORDER BY number, topics.rowid")}


def explain_crash(output, database):
    """Why a program stopped, from the last exception in its output, or None when that is not a known one."""
    found = re.findall(r'Exception in thread "[^"]*" (?:\w+\.)*(\w+)', output)
    with closing(connect(database)) as db:
        row = found and db.execute("SELECT content FROM crashes WHERE exception = ?", (found[-1],)).fetchone()
    return json.loads(row["content"]) if row else None


def categories(database):
    with closing(connect(database)) as db:
        return {row["id"]: dict(row) for row in db.execute("SELECT * FROM categories")}
