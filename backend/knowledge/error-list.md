# Error list (draft for team review)

The `javac` column is real output from JDK 25 for the sample. **None** means `javac` accepts the code, so the extractor describes the code itself and the rules decide.

All entries are written as drafts. To do as a team: give each one an author and a different reviewer, check the Khmer and English text, then approve it in its file in `entries/`. The lessons in `lessons/` need the same review.

The entries are grouped by Java lesson (`lessons/`). The type is the kind of error from the proposal (`categories.json`).

## 1. Java Basics

| ID       | Error                           | Type            | Sample                   | `javac` says                        | Entry | Author | Reviewer |
| -------- | ------------------------------- | --------------- | ------------------------ | ----------------------------------- | ----- | ------ | -------- |
| JAVA_001 | Missing semicolon               | Syntax Error    | `int a = 5`              | `';' expected`                      | Draft |        |          |
| JAVA_002 | Missing closing brace           | Syntax Error    | `if (x > 1) { x = 2;`    | `reached end of file while parsing` | Draft |        |          |
| JAVA_003 | Missing closing parenthesis     | Syntax Error    | `if (x > 1 { x = 2; }`   | `')' expected`                      | Draft |        |          |
| JAVA_022 | Wrong capital letters in a name | Data Type Error | `system.out.println(x);` | `package system does not exist`     | Draft |        |          |

## 2. Variables and Data Types

| ID       | Error                               | Type            | Sample                                 | `javac` says                                                             | Entry | Author | Reviewer |
| -------- | ----------------------------------- | --------------- | -------------------------------------- | ------------------------------------------------------------------------ | ----- | ------ | -------- |
| JAVA_004 | Undeclared variable                 | Variable Error  | `System.out.println(name);`            | `cannot find symbol`                                                     | Draft |        |          |
| JAVA_005 | Variable declared twice             | Variable Error  | `int x = 4;`                           | `variable x is already defined in method main(String[])`                 | Draft |        |          |
| JAVA_006 | Variable used before it has a value | Variable Error  | `int y; x = y;`                        | `variable y might not have been initialized`                             | Draft |        |          |
| JAVA_007 | Incompatible data type              | Data Type Error | `int age = "20";`                      | `incompatible types: String cannot be converted to int`                  | Draft |        |          |
| JAVA_008 | Possible loss of data in conversion | Data Type Error | `int d = 3.5;`                         | `incompatible types: possible lossy conversion from double to int`       | Draft |        |          |
| JAVA_009 | Unknown type or class name          | Data Type Error | `Strng name = "Dara";`                 | `cannot find symbol`                                                     | Draft |        |          |
| JAVA_023 | Changing a final variable           | Variable Error  | `final int max = 10; max = 20;`        | `cannot assign a value to final variable max`                            | Draft |        |          |
| JAVA_024 | Text in single quotes               | Data Type Error | `String name = 'Dara';`                | `unclosed character literal`                                             | Draft |        |          |
| JAVA_025 | Number too big for int              | Data Type Error | `long people = 8000000000;`            | `integer number too large`                                               | Draft |        |          |
| JAVA_026 | Name starts with a digit            | Variable Error  | `int 1score = 90;`                     | `not a statement`                                                        | Draft |        |          |
| JAVA_052 | Missing import                      | Data Type Error | `Scanner input = …   (no import)`      | `cannot find symbol`                                                     | Draft |        |          |
| JAVA_053 | Wrong name in an import             | Data Type Error | `import java.utils.Scanner;`           | `package java.utils does not exist`                                      | Draft |        |          |
| JAVA_054 | Scanner made without System.in      | Method Error    | `new Scanner()`                        | `no suitable constructor found for Scanner(no arguments)`                | Draft |        |          |
| JAVA_055 | new is missing                      | Syntax Error    | `Scanner input = Scanner(System.in);`  | `cannot find symbol`                                                     | Draft |        |          |
| JAVA_056 | ( ) missing after a method name     | Syntax Error    | `input.nextInt`                        | `cannot find symbol`                                                     | Draft |        |          |
| JAVA_057 | Method called on the class          | Method Error    | `Scanner.nextInt()`                    | `non-static method nextInt() cannot be referenced from a static context` | Draft |        |          |
| JAVA_058 | Typed number is not stored          | Variable Error  | `input.nextInt();`                     | **None**                                                                 | Draft |        |          |
| JAVA_059 | nextLine() right after nextInt()    | Method Error    | `input.nextInt(); … input.nextLine();` | **None**                                                                 | Draft |        |          |

## 3. Operators and Expressions

| ID       | Error                                    | Type           | Sample                            | `javac` says                                | Entry | Author | Reviewer |
| -------- | ---------------------------------------- | -------------- | --------------------------------- | ------------------------------------------- | ----- | ------ | -------- |
| JAVA_013 | Operator not allowed for these types     | Operator Error | `s = s - 1;`                      | `bad operand types for binary operator '-'` | Draft |        |          |
| JAVA_027 | Whole-number division loses the decimals | Operator Error | `double average = total / count;` | **None**                                    | Draft |        |          |
| JAVA_028 | =+ used instead of +=                    | Operator Error | `points =+ 5;`                    | **None**                                    | Draft |        |          |
| JAVA_029 | Division by zero                         | Operator Error | `apples / 0`                      | **None**                                    | Draft |        |          |
| JAVA_030 | => or =< instead of >= or <=             | Operator Error | `if (age => 18) { }`              | `illegal start of expression`               | Draft |        |          |
| JAVA_031 | Two comparisons in one, as in 1 < x < 5  | Operator Error | `if (50 < score < 100) { }`       | `bad operand types for binary operator '<'` | Draft |        |          |

## 4. Conditional Statements

| ID       | Error                               | Type               | Sample                          | `javac` says                                             | Entry | Author | Reviewer |
| -------- | ----------------------------------- | ------------------ | ------------------------------- | -------------------------------------------------------- | ----- | ------ | -------- |
| JAVA_010 | = used instead of == in a condition | Operator Error     | `if (x = 5) { }`                | `incompatible types: int cannot be converted to boolean` | Draft |        |          |
| JAVA_011 | Boolean assigned inside a condition | Operator Error     | `if (ok = true) { }`            | **None**                                                 | Draft |        |          |
| JAVA_018 | else without if                     | Control Flow Error | `else { x = 1; }`               | `'else' without 'if'`                                    | Draft |        |          |
| JAVA_019 | Semicolon right after if            | Control Flow Error | `if (x > 5); { x = 1; }`        | `warning: [empty] empty statement after if`              | Draft |        |          |
| JAVA_032 | Condition without ( )               | Syntax Error       | `if age > 18 { }`               | `'(' expected`                                           | Draft |        |          |
| JAVA_033 | Missing break in a switch           | Control Flow Error | `case 1: x = 2; case 2: x = 3;` | **None**                                                 | Draft |        |          |
| JAVA_034 | The same case twice                 | Control Flow Error | `case 1: break; case 1: break;` | `duplicate case label`                                   | Draft |        |          |
| JAVA_035 | Comparing a value with itself       | Operator Error     | `if (age > age) { }`            | **None**                                                 | Draft |        |          |
| JAVA_036 | Condition is not true or false      | Data Type Error    | `if (count) { }`                | `incompatible types: int cannot be converted to boolean` | Draft |        |          |

## 5. Loops

| ID       | Error                              | Type               | Sample                                   | `javac` says                   | Entry | Author | Reviewer |
| -------- | ---------------------------------- | ------------------ | ---------------------------------------- | ------------------------------ | ----- | ------ | -------- |
| JAVA_021 | Loop counts in the wrong direction | Control Flow Error | `for (int i = 0; i < 5; i--) { x = i; }` | **None**                       | Draft |        |          |
| JAVA_037 | Semicolon right after a loop       | Control Flow Error | `for (int i = 0; i < 3; i++); { }`       | **None**                       | Draft |        |          |
| JAVA_038 | Loop that never ends               | Control Flow Error | `while (i < 3) { x = i; }`               | **None**                       | Draft |        |          |
| JAVA_039 | Commas in a for loop               | Syntax Error       | `for (int i = 0, i < 3, i++) { }`        | `';' expected`                 | Draft |        |          |
| JAVA_040 | Code that can never run            | Control Flow Error | `while (true) { } x = 1;`                | `unreachable statement`        | Draft |        |          |
| JAVA_041 | break or continue outside a loop   | Control Flow Error | `if (i > 3) { break; }`                  | `break outside switch or loop` | Draft |        |          |
| JAVA_042 | Loop that never starts             | Control Flow Error | `for (int i = 10; i < 5; i++) { }`       | **None**                       | Draft |        |          |

## 6. Arrays and Strings

| ID       | Error                                      | Type               | Sample                                              | `javac` says                                            | Entry | Author | Reviewer |
| -------- | ------------------------------------------ | ------------------ | --------------------------------------------------- | ------------------------------------------------------- | ----- | ------ | -------- |
| JAVA_012 | == used to compare strings                 | Operator Error     | `if (s == "a") { }`                                 | **None**                                                | Draft |        |          |
| JAVA_020 | Loop goes one step too far                 | Control Flow Error | `for (int i = 0; i <= n.length; i++) { x = n[i]; }` | **None**                                                | Draft |        |          |
| JAVA_043 | Index outside the array or String          | Data Type Error    | `new int[3] … scores[3] = 90;`                      | **None**                                                | Draft |        |          |
| JAVA_044 | length written the wrong way               | Method Error       | `scores.length()`                                   | `cannot find symbol`                                    | Draft |        |          |
| JAVA_045 | Wrong type of value in an array            | Data Type Error    | `int[] ages = {20, "21"};`                          | `incompatible types: String cannot be converted to int` | Draft |        |          |
| JAVA_046 | Printing an array directly                 | Data Type Error    | `System.out.println(scores);`                       | **None**                                                | Draft |        |          |
| JAVA_047 | [ ] used on something that is not an array | Data Type Error    | `name[0]`                                           | `array required, but String found`                      | Draft |        |          |
| JAVA_048 | Changed String is not stored               | Method Error       | `name.toUpperCase();`                               | **None**                                                | Draft |        |          |
| JAVA_049 | == used to compare arrays                  | Operator Error     | `if (a == b) { }`                                   | **None**                                                | Draft |        |          |
| JAVA_050 | Array made without new                     | Syntax Error       | `int scores[3];`                                    | `']' expected`                                          | Draft |        |          |
| JAVA_051 | Backwards loop starts one step too far     | Control Flow Error | `for (int i = n.length; i >= 0; i--) { x = n[i]; }` | **None**                                                | Draft |        |          |

## 7. Methods

| ID       | Error                     | Type         | Sample                          | `javac` says                                                           | Entry | Author | Reviewer |
| -------- | ------------------------- | ------------ | ------------------------------- | ---------------------------------------------------------------------- | ----- | ------ | -------- |
| JAVA_014 | Wrong number of arguments | Method Error | `add(1);`                       | `method add in class Main cannot be applied to given types;`           | Draft |        |          |
| JAVA_015 | Wrong argument type       | Method Error | `add("1", 2);`                  | `incompatible types: String cannot be converted to int`                | Draft |        |          |
| JAVA_016 | Method does not exist     | Method Error | `ad(1, 2);`                     | `cannot find symbol`                                                   | Draft |        |          |
| JAVA_017 | Missing return statement  | Method Error | `static int f() { }`            | `missing return statement`                                             | Draft |        |          |
| JAVA_060 | static is missing         | Method Error | `void greet() { … }   greet();` | `non-static method greet() cannot be referenced from a static context` | Draft |        |          |
