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
    # A general rule stands behind a more specific one.
    ("ok = x && 1;", ["JAVA_013"]),
    ("if (1 < x < 5) { }", ["JAVA_031"]),
    ("if (s == s) { }", ["JAVA_035"]),
    ("if (n == n) { }", ["JAVA_035"]),
    ("x = s.length;", ["JAVA_044"]),
    ("x = list.length;", ["JAVA_044"]),
    ("s.count();", ["JAVA_044"]),
    # One slip that javac answers with several errors is explained once.
    ("s = 'Hello there';", ["JAVA_024"]),
    ("int 2x = 5;", ["JAVA_026"]),
    ("if (x =< 1) { }", ["JAVA_030"]),
    ("while x < 3 { x++; }", ["JAVA_032"]),
    ("if x > 0 x = 2;", ["JAVA_032"]),
    ("for (int i = 0; i < 3, i++) { }", ["JAVA_039"]),
    ("int[3] a;", ["JAVA_050"]),
    ("int a[3];\n a[0] = 1;", ["JAVA_050"]),
    ("for (int i = 0, i < 3, i++) {\n x = i; }", ["JAVA_039"]),
    ("int[] a = int[3];", ["JAVA_050"]),
    # The same mistake in another shape.
    ("final int a; a = 1; a = 2;", ["JAVA_023"]),
    ("double d; d = (x / 2);", ["JAVA_027"]),
    ("x =- 1;", ["JAVA_028"]),
    ("x =+ x * 2;", ["JAVA_028"]),
    ("x = x % 0;", ["JAVA_029"]),
    ("if (s) { }", ["JAVA_036"]),
    ("while (x < 3); x++;", ["JAVA_037"]),
    ("for (x = 0; x < 3; x++); { }", ["JAVA_037"]),
    ("do { s = s + 1; } while (x < 3);", ["JAVA_038"]),
    ("for (int i = 0, j = 0; i < 3; j++) { }", ["JAVA_038"]),
    ("while (!ok) { s += 1; }", ["JAVA_038"]),
    ("return; x = 1;", ["JAVA_040"]),
    ("continue;", ["JAVA_041"]),
    ("for (int i = 0; i > 3; i--) { }", ["JAVA_042"]),
    ("x = n[-1];", ["JAVA_043"]),
    ('String t = "ab"; char c = t.charAt(2);', ["JAVA_043"]),
    ("x = n[n.length];", ["JAVA_043"]),
    ("double[] d = {1, 2}; int[] a = {1.5};", ["JAVA_045"]),
    ('s = "n: " + n;', ["JAVA_046"]),
    ("s = list[0];", ["JAVA_047"]),
    ("s.trim();", ["JAVA_048"]),
    ("int i = 0; while (i <= n.length) { x = n[i]; i++; }", ["JAVA_020"]),
    ("while (x < 9) { x--; }", ["JAVA_021"]),
    # Real errors outside the knowledge base keep the javac message.
    ("for (int i = 0 i < 3; i++) { }", [None]),
    ("int y = ;", [None]),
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
    # Lesson 2
    "char c = 'A'; char d = '\\n'; char e = '\\''; long big = 8_000_000_000L; float f = 1.5f; int h = 0x1F; double g = 1e5;",
    "final int[] a = {1}; a[0] = 2;",
    # Lesson 3
    "x = -1; x = - 1; x=-1; x = +1; x=++x; x=--x; x=-x + 2; ok = !ok;",
    "x = x / 2; double d = x / 2.0; double e = (double) x / 2; double f = 10 / 5; int r = x % 2;",
    "double d = 1.0 / 0;",
    "boolean between = 1 < x && x < 5;",
    # Lesson 4
    "switch (x) { case 1: case 2: x = 3; break; case 3: return; default: x = 0; }",
    "switch (x) { case 1: x = 2; // falls through\n case 2: x = 3; }",
    "switch (x) { case 1 -> x = 2; case 2 -> x = 3; default -> { } }",
    "switch (x) { case 1: if (ok) { return; } else { break; } case 2: { x = 1; break; } case 3: throw new RuntimeException(); default: }",
    "switch (x) { case 1: while (true) { } case 2: x = 1; }",
    "double d = 0; if (d != d) { }",
    "if (n[0] == n[1] || n.length == n[0] || s.charAt(0) == s.charAt(0)) { }",
    # Lesson 5
    "while (true) { x++; }",
    "while (x < 3) { if (ok) break; }",
    "while (x < 3) { x = add(x, 1); }",
    "while (x < list.size()) { list.remove(0); }",
    "while (n[0] < 3) { n[0]++; }",
    "for (int i = 0; i < 3; i++) for (int j = 0; j < i; j++) { x += j; }",
    "int i = 0; while (n[i++] != 0); x = i;",
    "for (;;) { if (ok) { return; } }",
    "for (int i = 0, j = 9; i < j; i++, j--) { }",
    "for (int i = 5; i >= 5; i--) { } for (int i = 0; i <= 0; i++) { }",
    "do { x--; } while (x > 0);",
    # Lesson 6
    "int[] a = new int[3]; a[0] = 1; a[2] = 3; a = new int[9]; a[8] = 1;",
    "int[] a = new int[x]; a[5] = 1;",
    "int[][] g = new int[2][5]; g[1][4] = 1; x = g[0].length;",
    'String t = "ab"; char c = t.charAt(1); t += "cdef"; c = t.charAt(5);',
    "char[] letters = {'a'}; System.out.println(letters); System.out.println(Arrays.toString(n)); System.out.println(n[0] + n.length);",
    "s = s.trim(); s.length(); list.remove(s); list.add(s); map.put(1, s);",
    "if (n == null || Arrays.equals(n, n)) { }",
    "int i = 0; while (i <= n.length) { if (i == n.length) break; x = n[i]; i++; }",
    "for (int i = 0; i <= n.length; i++) { if (i < n.length) x = n[i]; }",
    "for (int i = n.length; i > 0; i--) { x = n[i - 1]; }",
    "for (int i = s.length() - 1; i >= 0; i--) { s += s.charAt(i); }",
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


SCANNER = """import java.util.*;
class Main {
    static void main(String[] args) {
        Scanner in = new Scanner(System.in);
        %s
    }
}
"""


@pytest.mark.parametrize("lines, expected", [
    ("int a = in.nextInt; String b = in.nextLine;", ["JAVA_056", "JAVA_056"]),
    ("Scanner two = Scanner(System.in);", ["JAVA_055"]),
    ("Scanner two = new Scanner(System.out);", ["JAVA_054"]),
    ("double d = Scanner.nextDouble();", ["JAVA_057"]),
    ("in.nextDouble();", ["JAVA_058"]),
    ("int a = in.nextInt(); String s = in.nextLine();", ["JAVA_059"]),
    ("String a = in.next(); System.out.print(a); int b = Integer.parseInt(in.nextLine());", ["JAVA_059"]),
    ("String s = in.nextLine(); int a = in.nextInt(); String t = in.next();", []),
    ("int a = in.nextInt(); in.nextLine(); String s = in.nextLine();", []),
    ("int a = in.nextInt(); if (a > 0) { in.nextLine(); } String s = in.nextLine();", []),
    ("Scanner two = new Scanner(System.in); int a = two.nextInt(); String s = in.nextLine();", []),
    ("while (!in.hasNextInt()) { in.next(); } int a = in.nextInt();", []),
])
def test_input(analyze, lines, expected):
    assert diagnoses(analyze(SCANNER % lines)) == expected


@pytest.mark.parametrize("line, expected", [
    ("", ["JAVA_052"]),  # Once, although the class is used four times.
    ("import java.utils.Scanner;", ["JAVA_053"]),
    ("import java.util.scanner;", ["JAVA_053"]),
    ("import java.util.Scaner;", ["JAVA_009", "JAVA_052"]),
])
def test_import(analyze, line, expected):
    lines = "Scanner two = new Scanner(System.in);"
    assert diagnoses(analyze((SCANNER % lines).replace("import java.util.*;", line))) == expected


def test_unfinished_code_is_not_called_an_endless_loop(analyze):
    results = analyze("class Main { static void f(int i) { while (i < 3) { System.out.println(i);")
    assert "JAVA_038" not in diagnoses(results)


def test_slips_in_comments_and_texts_are_ignored(analyze):
    code = 'class Main { int a = 1 // for (a, b, c) => 2x\n; String s = "if a => 1st \'text\'"; int b = ; }'
    assert diagnoses(analyze(code)) == [None]


def test_only_the_line_with_the_slip_is_affected(analyze):
    results = analyze(PROGRAM % "int 2x = 5;\n x = \"5\";")
    assert diagnoses(results) == ["JAVA_026", "JAVA_007"]
