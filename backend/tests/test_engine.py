import pytest

from pedes import conditions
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


def test_specific_rule_wins_over_a_general_one():
    general = rule("A", {"f": 1}, {"diagnosis": "GENERAL"})
    specific = rule("B", {"f": 1, "g": 2}, {"diagnosis": "SPECIFIC"})
    assert infer({"f": 1, "g": 2}, [general, specific])["memory"]["diagnosis"] == "SPECIFIC"
    assert infer({"f": 1, "g": 3}, [general, specific])["memory"]["diagnosis"] == "GENERAL"


def test_higher_priority_wins_over_a_more_specific_rule():
    rules = [rule("A", {"f": 1}, {"diagnosis": "D"}, priority=5), rule("B", {"f": 1, "g": 2}, {"diagnosis": "E"})]
    result = infer({"f": 1, "g": 2}, rules)
    assert (result["status"], result["memory"]["diagnosis"], fired(result)) == ("diagnosed", "D", ["A"])


def test_a_rule_cannot_change_a_given_fact():
    assert infer({"f": 1}, [rule("A", {"f": 1}, {"f": 2})])["status"] == "conflict"


@pytest.mark.parametrize("condition, value, expected", [
    ({"in": ["<", "<="]}, "<=", True),
    ({"in": ["<", "<="]}, ">", False),
    ({"in": [1]}, True, False),
    ({"not": "null"}, "String", True),
    ({"not": "null"}, "null", False),
    ({"not": ["int", "long"]}, "long", False),
    ({"gte": 0, "lt": 3}, 2, True),
    ({"gte": 0, "lt": 3}, 3, False),
    ({"gt": 0}, "5", False),
    ({"gt": 0}, True, False),
    ({"lte": {"fact": "limit"}}, 10, True),
    ({"is": {"fact": "limit"}}, 10, True),
    ({"not": {"fact": "limit"}}, 10, False),
    ({"is": {"fact": "nowhere"}}, 10, False),
    ({"known": True}, "anything", True),
])
def test_conditions(condition, value, expected):
    conditions.check({"f": condition})
    assert conditions.holds("f", condition, {"f": value, "limit": 10}) is expected


@pytest.mark.parametrize("condition", [{"not": 1}, {"known": True}, {"in": [1]}, 1])
def test_a_missing_fact_never_matches(condition):
    assert not conditions.holds("f", condition, {"g": 1})


@pytest.mark.parametrize("condition", [
    {}, {"equals": 1}, {"in": "abc"}, {"in": []}, {"gt": "5"}, {"gt": True}, {"is": {"other": "x"}},
    {"in": {"fact": "x"}}, {"known": False}, ["<", "<="], None,
])
def test_wrongly_written_condition_is_refused(condition):
    with pytest.raises(ValueError, match="^f: "):
        conditions.check({"f": condition})
