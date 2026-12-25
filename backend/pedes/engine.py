"""Forward-chaining inference engine. It knows nothing about Java; all knowledge is in the rules."""
from .conditions import holds, same


def matches(rule, memory):
    return all(holds(key, condition, memory) for key, condition in rule["conditions"].items())


def strength(rule):
    """Higher priority wins; between equals, the rule with more conditions is the more specific one."""
    return rule["priority"], len(rule["conditions"])


def infer(facts, rules, allow_draft=False, max_steps=20):
    """Fire matching rules, strongest first, until none is left.

    A rule that disagrees with a stronger one is skipped, so a general rule can stand behind specific
    ones. Rules of equal strength that disagree mean the knowledge base is wrong: that is a conflict.

    Statuses: diagnosed, no_diagnosis, no_active_rules, conflict, step_limit.
    """
    allowed = {"approved", "draft"} if allow_draft else {"approved"}
    waiting = [rule for rule in rules if rule["status"] in allowed]
    memory = dict(facts)
    concluded_by = {}  # The strength of the rule behind each conclusion. Given facts have none.
    trace = []

    def result(status):
        return {"status": status, "memory": memory, "trace": trace}

    if not waiting:
        return result("no_active_rules")
    while True:
        agenda = [rule for rule in waiting if matches(rule, memory)]
        if not agenda:
            return result("diagnosed" if "diagnosis" in memory else "no_diagnosis")
        if len(trace) >= max_steps:
            return result("step_limit")
        rule = min(agenda, key=lambda r: (*(-part for part in strength(r)), r["rule_id"]))
        waiting.remove(rule)
        disputed = [key for key, value in rule["adds"].items() if key in memory and not same(memory[key], value)]
        if disputed:
            if all(key in concluded_by and concluded_by[key] > strength(rule) for key in disputed):
                continue
            return result("conflict")
        trace.append({
            "rule_id": rule["rule_id"],
            "matched": {key: memory[key] for key in rule["conditions"]},
            "added": dict(rule["adds"]),
        })
        for key, value in rule["adds"].items():
            if key not in memory:
                memory[key] = value
                concluded_by[key] = strength(rule)
