"""Similar-looking code must get different diagnoses, and correct code must get none."""
import pytest

from pedes.knowledge import FOLDER, read_json

PROGRAM = """
import java.util.*;
class Main {
    static int add(int a, int b) { return a + b; }
    static void run(int x, boolean ok, String s, int[] n, List<String> list, Map<Integer, String> map) {
        %s
    }
}
"""


def diagnoses(results):
    return [r["diagnosis"] and r["diagnosis"]["id"] for r in results]


def test_proposal_example_gives_three_diagnoses(analyze):
    results = analyze(read_json(FOLDER / "examples.json")[0]["code"])
    assert [(r["line"], r["diagnosis"]["id"]) for r in results] == [(3, "JAVA_001"), (3, "JAVA_007"), (4, "JAVA_004")]


def test_finds_mistakes_that_javac_accepts(analyze):
    results = analyze(read_json(FOLDER / "examples.json")[1]["code"])
    assert diagnoses(results) == ["JAVA_012", "JAVA_020"]
    assert all(r["message"] is None for r in results)


@pytest.mark.parametrize("statement, expected", [
    # One compiler error code, four different mistakes.
    ('x = "5";', ["JAVA_007"]),
    ("x = 3.5;", ["JAVA_008"]),
    ("if (x = 5) { }", ["JAVA_010"]),
    ('add("1", 2);', ["JAVA_015"]),
    ("add(1.5, 2);", ["JAVA_015"]),
    ("system.out.println(x);", ["JAVA_022"]),
    ('System.out.println("hi";', ["JAVA_003"]),
    ("if (x > 5); { x = 1; } else { x = 2; }", ["JAVA_018", "JAVA_019"]),
    ("while (ok = false) { }", ["JAVA_011"]),
    ('if (s != "a") { }', ["JAVA_012"]),
    ("for (int i = 0; i <= s.length(); i++) { s.charAt(i); }", ["JAVA_020"]),
    ("for (int i = 0; i <= list.size(); i++) { list.get(i); }", ["JAVA_020"]),
    ("for (int i = 10; i >= 0; i += 1) { }", ["JAVA_021"]),
    ("for (int i = 0; i <= n.length; i = i - 1) { x = n[i]; }", ["JAVA_021"]),
    # Real errors outside the knowledge base keep the javac message.
    ("for (int i = 0 i < 3; i++) { }", [None]),
    ("if (x) { }", [None]),
])
def test_diagnosis_fits_the_mistake(statement, expected, analyze):
    results = analyze(PROGRAM % statement)
    assert diagnoses(results) == expected
    assert all(r["diagnosis"] or r["message"] for r in results)


@pytest.mark.parametrize("statement", [
    "if (s == null || null != s) { }",
    'if (s.equals("a")) { }',
    "if (x == 5) { }",
    "while (ok = list.remove(s)) { }",
    "for (int i = n.length - 1; i >= 0; i--) { x = n[i]; }",
    "for (int i = 1; i <= n.length; i++) { x = n[i - 1]; }",
    "for (int i = 1; i <= map.size(); i++) { s = map.get(i); }",
    "for (int i = 1; i <= 10; i++) { x += i; }",
    "for (int i = 10; i > 0; i -= 2) { }",
    "for (int i = 0; i < 5; i--) { i += 2; }",
    'System.out.println("if (x = 5) { ( "); // { (',
    'String t = """\n  "quoted" { (\n  """;',
])
def test_correct_code_gets_no_false_alarm(statement, analyze):
    assert analyze(PROGRAM % statement) == []


def test_explanation_uses_the_students_own_code(analyze):
    [result] = analyze(PROGRAM % "add(1);")
    assert "add(int, int)" in result["diagnosis"]["fix_km"]
    assert [step["rule_id"] for step in result["trace"]] == ["ISSUE_11", "JAVA_014.1", "JAVA_014.2"]


def test_public_class_may_have_any_name(analyze):
    assert analyze("public class Student { }") == []


@pytest.mark.parametrize("code, expected", [
    ('class A { int age = "20"; }', '"20"'),
    ("class A { int x = missing; }", "missing"),
    ('class A { boolean f(String s) { return s == "a"; } }', 's == "a"'),
    ("class A {\n  int f(int x) { }\n}", "{ }"),
    ("class A {\n  int f(int x) {\n  }\n}", "}"),
    ("class A {\n  void f() { for (int i = 0; i < 5; i--) {\n } }\n}", "for (int i = 0; i < 5; i--) {"),
    ("class A { int x = 1 }", ""),  # Nothing to underline: the semicolon is missing.
])
def test_position_covers_the_mistake(code, expected, analyze):
    [result] = analyze(code)
    assert code[result["start"]:result["end"]] == expected
    assert code[:result["start"]].count("\n") == result["line"] - 1


@pytest.mark.parametrize("statement, diagnosis, correct", [
    ('string s = "a";', "JAVA_022", "String"),
    ("Int n = 1;", "JAVA_022", "int"),
    ("System.out.Println(1);", "JAVA_022", "println"),
    ("System.Out.println(1);", "JAVA_022", "out"),
    ("int m = math.max(1, 2);", "JAVA_022", "Math"),
    ("scanner in = null;", "JAVA_022", "Scanner"),
    ("int[] a = {1}; int n = a.Length;", "JAVA_022", "length"),
    ("int age = 1; int n = Age;", "JAVA_022", "age"),
    ("HELPER();", "JAVA_022", "helper"),
    # The same letters as a class or a later variable, but that is not the mistake.
    ("int n = string.length();", "JAVA_004", None),
    ("int n = Age; int age = 1;", "JAVA_004", None),
    ("{ int age = 1; } int n = Age;", "JAVA_004", None),
    ("System.out.printline(1);", "JAVA_016", None),
    ("Strng s = null;", "JAVA_009", None),
])
def test_wrong_capital_letters(analyze, statement, diagnosis, correct):
    results = analyze("import java.util.*; class Main { static void helper() { } static void f() { " + statement + " } }")
    assert diagnoses(results) == [diagnosis]
    assert results[0]["facts"].get("correct_name") == correct
