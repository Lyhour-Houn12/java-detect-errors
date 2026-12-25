# Error list (draft for team review)

The `javac` column is real output from JDK 25 for the sample. **None** means `javac` accepts the code, so the extractor describes the code itself and the rules decide.

All entries are written as drafts. To do as a team: give each one an author and a different reviewer, check the Khmer and English text, then approve it in its file in `entries/`.

## Syntax

| ID       | Error                       | Sample                 | `javac` says                        | Entry | Author | Reviewer |
| -------- | --------------------------- | ---------------------- | ----------------------------------- | ----- | ------ | -------- |
| JAVA_001 | Missing semicolon           | `int a = 5`            | `';' expected`                      | Draft |        |          |
| JAVA_002 | Missing closing brace       | `if (x > 1) { x = 2;`  | `reached end of file while parsing` | Draft |        |          |
| JAVA_003 | Missing closing parenthesis | `if (x > 1 { x = 2; }` | `')' expected`                      | Draft |        |          |

## Variable

| ID       | Error                               | Sample                      | `javac` says                                             | Entry | Author | Reviewer |
| -------- | ----------------------------------- | --------------------------- | -------------------------------------------------------- | ----- | ------ | -------- |
| JAVA_004 | Undeclared variable                 | `System.out.println(name);` | `cannot find symbol`                                     | Draft |        |          |
| JAVA_005 | Variable declared twice             | `int x = 4;`                | `variable x is already defined in method main(String[])` | Draft |        |          |
| JAVA_006 | Variable used before it has a value | `int y; x = y;`             | `variable y might not have been initialized`             | Draft |        |          |

## Data Type

| ID       | Error                               | Sample                   | `javac` says                                                       | Entry | Author | Reviewer |
| -------- | ----------------------------------- | ------------------------ | ------------------------------------------------------------------ | ----- | ------ | -------- |
| JAVA_007 | Incompatible data type              | `int age = "20";`        | `incompatible types: String cannot be converted to int`            | Draft |        |          |
| JAVA_008 | Possible loss of data in conversion | `int d = 3.5;`           | `incompatible types: possible lossy conversion from double to int` | Draft |        |          |
| JAVA_009 | Unknown type or class name          | `Strng name = "Dara";`   | `cannot find symbol`                                               | Draft |        |          |
| JAVA_022 | Wrong capital letters in a name     | `system.out.println(x);` | `package system does not exist`                                    | Draft |        |          |

## Operator

| ID       | Error                                | Sample               | `javac` says                                             | Entry | Author | Reviewer |
| -------- | ------------------------------------ | -------------------- | -------------------------------------------------------- | ----- | ------ | -------- |
| JAVA_010 | = used instead of == in a condition  | `if (x = 5) { }`     | `incompatible types: int cannot be converted to boolean` | Draft |        |          |
| JAVA_011 | Boolean assigned inside a condition  | `if (ok = true) { }` | **None**                                                 | Draft |        |          |
| JAVA_012 | == used to compare strings           | `if (s == "a") { }`  | **None**                                                 | Draft |        |          |
| JAVA_013 | Operator not allowed for these types | `s = s - 1;`         | `bad operand types for binary operator '-'`              | Draft |        |          |

## Method

| ID       | Error                     | Sample               | `javac` says                                                 | Entry | Author | Reviewer |
| -------- | ------------------------- | -------------------- | ------------------------------------------------------------ | ----- | ------ | -------- |
| JAVA_014 | Wrong number of arguments | `add(1);`            | `method add in class Main cannot be applied to given types;` | Draft |        |          |
| JAVA_015 | Wrong argument type       | `add("1", 2);`       | `incompatible types: String cannot be converted to int`      | Draft |        |          |
| JAVA_016 | Method does not exist     | `ad(1, 2);`          | `cannot find symbol`                                         | Draft |        |          |
| JAVA_017 | Missing return statement  | `static int f() { }` | `missing return statement`                                   | Draft |        |          |

## Control Flow

| ID       | Error                              | Sample                                              | `javac` says                                | Entry | Author | Reviewer |
| -------- | ---------------------------------- | --------------------------------------------------- | ------------------------------------------- | ----- | ------ | -------- |
| JAVA_018 | else without if                    | `else { x = 1; }`                                   | `'else' without 'if'`                       | Draft |        |          |
| JAVA_019 | Semicolon right after if           | `if (x > 5); { x = 1; }`                            | `warning: [empty] empty statement after if` | Draft |        |          |
| JAVA_020 | Loop goes one step too far         | `for (int i = 0; i <= n.length; i++) { x = n[i]; }` | **None**                                    | Draft |        |          |
| JAVA_021 | Loop counts in the wrong direction | `for (int i = 0; i < 5; i--) { x = i; }`            | **None**                                    | Draft |        |          |
