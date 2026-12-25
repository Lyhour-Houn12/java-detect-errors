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
            code TEXT NOT NULL, results TEXT NOT NULL)""")


def save(database, code, results):
    now = datetime.now(timezone.utc).isoformat(timespec="seconds")
    with closing(connect(database)) as db, db:
        return db.execute("INSERT INTO analyses (created_at, code, results) VALUES (?, ?, ?)",
                          (now, code, json.dumps(results, ensure_ascii=False))).lastrowid


def recent(database):
    """The newest analyses, without their code: when, how many problems, and which diagnoses."""
    with closing(connect(database)) as db:
        rows = db.execute("SELECT id, created_at, results FROM analyses ORDER BY id DESC LIMIT ?",
                          (LIST_LIMIT,)).fetchall()
    summaries = []
    for row in rows:
        results = json.loads(row["results"])
        names = {r["diagnosis"]["id"]: {"name": r["diagnosis"]["name"], "name_km": r["diagnosis"]["name_km"]}
                 for r in results if r["diagnosis"]}
        summaries.append({"id": row["id"], "created_at": row["created_at"], "problem_count": len(results),
                          "diagnoses": list(names.values())})
    return summaries


def get(database, analysis_id):
    with closing(connect(database)) as db:
        row = db.execute("SELECT * FROM analyses WHERE id = ?", (analysis_id,)).fetchone()
    return dict(row) | {"results": json.loads(row["results"])} if row else None


def delete(database, analysis_id):
    with closing(connect(database)) as db, db:
        return db.execute("DELETE FROM analyses WHERE id = ?", (analysis_id,)).rowcount > 0
