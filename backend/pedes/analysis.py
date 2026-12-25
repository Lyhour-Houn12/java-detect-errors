"""Code in, explained diagnoses out: extract facts, infer once per problem, then explain."""
import logging

from . import engine, extractor, knowledge

log = logging.getLogger(__name__)


class Facts(dict):
    """Fills an explanation. A fact the extractor could not find shows as "…" instead of failing."""

    def __missing__(self, key):
        return "…"


def analyze(code, database, allow_draft, output=None):
    """With an `output` folder, code without errors is also compiled into it."""
    rules = knowledge.rules(database)
    entries = knowledge.entries(database)
    categories = knowledge.categories(database)
    lessons = knowledge.lessons(database)
    results = []
    for problem in extractor.extract(code, output):
        outcome = engine.infer(problem["facts"], rules, allow_draft)
        if outcome["status"] in {"conflict", "step_limit"}:
            log.warning("Knowledge base problem (%s) for facts %s", outcome["status"], problem["facts"])
        if outcome["memory"].get("hidden"):  # A rule decided that another problem already says it.
            continue
        # An observation describes code that javac accepts. Without a diagnosis it is normal code.
        if problem["kind"] == "observation" and outcome["status"] != "diagnosed":
            continue
        result = {**problem, "status": outcome["status"], "trace": outcome["trace"], "diagnosis": None}
        if outcome["status"] == "diagnosed":
            memory = outcome["memory"]
            result["diagnosis"] = explain(entries[memory["diagnosis"]], categories, lessons,
                                          Facts(memory, line=problem["line"]))
        results.append(result)
    return results


def explain(entry, categories, lessons, facts):
    return {
        "id": entry["id"],
        "name": entry["name"],
        "name_km": entry["name_km"],
        "entry_status": entry["status"],
        "category": categories[entry["category"]],
        "lesson": lessons[entry["lesson"]],
        "topic": entry["topic"],
        **{field: entry[field].format_map(facts) for field in knowledge.EXPLANATIONS},
        "example": {"broken": entry["broken_code"], "corrected": entry["corrected_code"]},
        "source": entry["source"],
    }


def add_english(results, database):
    """Explanations saved before the app had English get it from the current entry."""
    entries = knowledge.entries(database)
    for result in results:
        diagnosis = result["diagnosis"]
        if diagnosis and "cause_en" not in diagnosis and diagnosis["id"] in entries:
            facts = Facts(result["facts"], line=result["line"])
            for field in ("cause_en", "fix_en"):
                diagnosis[field] = entries[diagnosis["id"]][field].format_map(facts)
    return results
