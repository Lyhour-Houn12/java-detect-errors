from pedes.engine import infer


def rule(rule_id, conditions, adds, priority=1, status="approved"):
    return {"rule_id": rule_id, "conditions": conditions, "adds": adds, "priority": priority, "status": status}


def fired(result):
    return [step["rule_id"] for step in result["trace"]]


def test_chains_rules_through_working_memory():
    rules = [rule("B", {"issue": "I"}, {"diagnosis": "D"}), rule("A", {"code": "x"}, {"issue": "I"})]
    result = infer({"code": "x"}, rules)
    assert result["status"] == "diagnosed"
    assert fired(result) == ["A", "B"]


def test_higher_priority_fires_first():
    rules = [rule("A", {"f": 1}, {"a": 1}, priority=1), rule("B", {"f": 1}, {"b": 1}, priority=5)]
    assert fired(infer({"f": 1}, rules)) == ["B", "A"]


def test_unmatched_facts_give_no_diagnosis():
    assert infer({"f": 2}, [rule("A", {"f": 1}, {"diagnosis": "D"})])["status"] == "no_diagnosis"


def test_true_is_not_the_same_as_one():
    assert infer({"f": True}, [rule("A", {"f": 1}, {"diagnosis": "D"})])["status"] == "no_diagnosis"


def test_disagreeing_rules_stop_with_a_conflict():
    rules = [rule("A", {"f": 1}, {"diagnosis": "D"}), rule("B", {"f": 1}, {"diagnosis": "E"})]
    assert infer({"f": 1}, rules)["status"] == "conflict"


def test_draft_rules_only_fire_when_allowed():
    rules = [rule("A", {"f": 1}, {"diagnosis": "D"}, status="draft")]
    assert infer({"f": 1}, rules)["status"] == "no_active_rules"
    assert infer({"f": 1}, rules, allow_draft=True)["status"] == "diagnosed"


def test_does_not_change_the_input_facts():
    facts = {"f": 1}
    infer(facts, [rule("A", {"f": 1}, {"diagnosis": "D"})])
    assert facts == {"f": 1}
