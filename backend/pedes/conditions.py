"""The language of rule conditions. A condition is a plain value, or one or more tests that must all hold:

    "step": "down"                          the fact equals this value
    "limit_operator": {"in": ["<", "<="]}   it is one of these
    "left_type": {"not": "null"}            it is anything else (a list excludes several values)
    "index": {"gte": 0, "lt": 10}           it is a number in this range (gt, gte, lt, lte)
    "left": {"is": {"fact": "right"}}       it equals another fact; the other tests accept a fact too
    "middle": {"known": true}               the extractor found it, whatever it is

A fact that is missing never matches, not even with "not".
"""
import operator


def same(a, b):
    return type(a) is type(b) and a == b


def one_of(value, options):
    return any(same(value, option) for option in options)


def is_number(value):
    return isinstance(value, (int, float)) and not isinstance(value, bool)


def _number_test(compare):
    return lambda value, limit: is_number(value) and is_number(limit) and compare(value, limit)


TESTS = {
    "is": same,
    "in": one_of,
    "not": lambda value, other: not (one_of(value, other) if isinstance(other, list) else same(value, other)),
    "known": lambda value, yes: yes,
    "gt": _number_test(operator.gt),
    "gte": _number_test(operator.ge),
    "lt": _number_test(operator.lt),
    "lte": _number_test(operator.le),
}
RANGES = {"gt", "gte", "lt", "lte"}


def _refers_to_fact(operand):
    return isinstance(operand, dict)


def holds(key, condition, memory):
    if key not in memory:
        return False
    if not isinstance(condition, dict):
        return same(memory[key], condition)
    for test, operand in condition.items():
        if _refers_to_fact(operand):
            if operand["fact"] not in memory:
                return False
            operand = memory[operand["fact"]]
        if not TESTS[test](memory[key], operand):
            return False
    return True


def facts_used(conditions):
    """The names of all facts that the conditions mention."""
    names = set(conditions)
    for condition in conditions.values():
        if isinstance(condition, dict):
            names |= {operand["fact"] for operand in condition.values() if _refers_to_fact(operand)}
    return names


def check(conditions):
    """Raise ValueError, in words a rule author can act on, when a condition is not written correctly."""
    for key, condition in conditions.items():
        if not isinstance(condition, dict):
            _check_plain(key, condition)
            continue
        if not condition:
            raise ValueError(f"{key}: the test is empty")
        for test, operand in condition.items():
            if test not in TESTS:
                raise ValueError(f"{key}: unknown test {test!r}, use one of {', '.join(TESTS)}")
            if test == "known":
                if operand is not True:
                    raise ValueError(f"{key}: 'known' can only be true")
            elif _refers_to_fact(operand):
                if test == "in" or set(operand) != {"fact"} or not isinstance(operand["fact"], str):
                    raise ValueError(f'{key}: write another fact as {{"is": {{"fact": "name"}}}}')
            elif test == "in" or (test == "not" and isinstance(operand, list)):
                if not isinstance(operand, list) or not operand:
                    raise ValueError(f"{key}: {test!r} needs a list of values")
                for value in operand:
                    _check_plain(key, value)
            elif test in RANGES and not is_number(operand):
                raise ValueError(f"{key}: {test!r} needs a number, not {operand!r}")
            else:
                _check_plain(key, operand)


def _check_plain(key, value):
    if not isinstance(value, (str, int, float, bool)):
        raise ValueError(f"{key}: {value!r} is not a text, a number, true or false")
