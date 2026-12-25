"""Forward-chaining inference engine. It knows nothing about Java; all knowledge is in the rules."""


def same(a, b):
    return type(a) is type(b) and a == b


def matches(rule, memory):
    return all(key in memory and same(memory[key], value) for key, value in rule["conditions"].items())


def infer(facts, rules, allow_draft=False, max_steps=20):
    """Fire matching rules, highest priority first, until none is left.

    Statuses: diagnosed, no_diagnosis, no_active_rules, conflict, step_limit.
    """
    allowed = {"approved", "draft"} if allow_draft else {"approved"}
    active = [rule for rule in rules if rule["status"] in allowed]
    memory = dict(facts)
    trace, fired = [], set()

    def result(status):
        return {"status": status, "memory": memory, "trace": trace}

    if not active:
        return result("no_active_rules")
    while True:
        agenda = [r for r in active if r["rule_id"] not in fired and matches(r, memory)]
        if not agenda:
            return result("diagnosed" if "diagnosis" in memory else "no_diagnosis")
        if len(fired) >= max_steps:
            return result("step_limit")
        rule = min(agenda, key=lambda r: (-r["priority"], r["rule_id"]))
        # Two rules that disagree mean the knowledge base is wrong, so give no diagnosis.
        if any(key in memory and not same(memory[key], value) for key, value in rule["adds"].items()):
            return result("conflict")
        trace.append({
            "rule_id": rule["rule_id"],
            "matched": {key: memory[key] for key in rule["conditions"]},
            "added": dict(rule["adds"]),
        })
        memory.update(rule["adds"])
        fired.add(rule["rule_id"])
