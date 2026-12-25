"""Saved analyses. Results are stored as shown, so later rule changes do not alter old ones."""
import json
from contextlib import closing
from datetime import datetime, timezone

from .knowledge import connect

LIST_LIMIT = 100


def prepare(database):
    with closing(connect(database)) as db, db:
        db.execute("""CREATE TABLE IF NOT EXISTS analyses (
            id INTEGER PRIMARY KEY AUTOINCREMENT, created_at TEXT NOT NULL,
            code TEXT NOT NULL, results TEXT NOT NULL, name TEXT NOT NULL DEFAULT '')""")
        # Databases made before saved code could have a name.
        if "name" not in {row["name"] for row in db.execute("PRAGMA table_info(analyses)")}:
            db.execute("ALTER TABLE analyses ADD COLUMN name TEXT NOT NULL DEFAULT ''")


def save(database, code, results, name=""):
    now = datetime.now(timezone.utc).isoformat(timespec="seconds")
    with closing(connect(database)) as db, db:
        return db.execute("INSERT INTO analyses (created_at, code, results, name) VALUES (?, ?, ?, ?)",
                          (now, code, json.dumps(results, ensure_ascii=False), name)).lastrowid


def recent(database):
    """The newest analyses, without their code: name, when, how many problems, and which diagnoses."""
    with closing(connect(database)) as db:
        rows = db.execute("SELECT id, name, created_at, results FROM analyses ORDER BY id DESC LIMIT ?",
                          (LIST_LIMIT,)).fetchall()
    summaries = []
    for row in rows:
        results = json.loads(row["results"])
        names = {r["diagnosis"]["id"]: {"name": r["diagnosis"]["name"], "name_km": r["diagnosis"]["name_km"]}
                 for r in results if r["diagnosis"]}
        summaries.append({"id": row["id"], "name": row["name"], "created_at": row["created_at"], "problem_count": len(results),
                          "diagnoses": list(names.values())})
    return summaries


def get(database, analysis_id):
    with closing(connect(database)) as db:
        row = db.execute("SELECT * FROM analyses WHERE id = ?", (analysis_id,)).fetchone()
    return dict(row) | {"results": json.loads(row["results"])} if row else None


def rename(database, analysis_id, name):
    with closing(connect(database)) as db, db:
        return db.execute("UPDATE analyses SET name = ? WHERE id = ?", (name, analysis_id)).rowcount > 0


def delete(database, analysis_id):
    with closing(connect(database)) as db, db:
        return db.execute("DELETE FROM analyses WHERE id = ?", (analysis_id,)).rowcount > 0
