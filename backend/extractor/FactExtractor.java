import com.sun.source.tree.*;
import com.sun.source.util.*;
import com.sun.tools.javac.api.ClientCodeWrapper;
import com.sun.tools.javac.util.JCDiagnostic;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.*;
import javax.lang.model.element.*;
import javax.lang.model.type.*;
import javax.lang.model.util.*;
import javax.tools.*;

/**
 * Reads Java source from stdin and prints JSON facts about it.
 * Kind "error" is a problem javac reported. Kind "observation" describes code that javac accepts;
 * most observations are harmless, and the rules decide which ones are mistakes.
 * With a folder as its argument it also compiles code without errors into that folder, and names the
 * class to run in main-class.txt (empty when no class has a main method). It never runs the code.
 */
public class FactExtractor {
    record Node(TreePath path, long start, long end) {
        Tree tree() { return path.getLeaf(); }
        Tree parent() { return path.getParentPath() == null ? null : path.getParentPath().getLeaf(); }
    }

    record Brackets(int openBraces, int closeBraces, int openParens, int closeParens, boolean inForHeader) {}

    static String source;
    static Trees trees;
    static Elements elements;
    static CompilationUnitTree unit;
    static LineMap lines;
    static final List<Node> nodes = new ArrayList<>(); // Parents come before their children.
    static final List<String> output = new ArrayList<>();

    public static void main(String[] args) throws Exception {
        source = new String(System.in.readAllBytes(), StandardCharsets.UTF_8);
        JavaFileObject file = new SimpleJavaFileObject(URI.create("string:///Main.java"), JavaFileObject.Kind.SOURCE) {
            @Override public CharSequence getCharContent(boolean ignore) { return source; }
            // Accept any public class name; the student is not submitting a file.
            @Override public boolean isNameCompatible(String name, JavaFileObject.Kind kind) { return true; }
        };

        JavaCompiler compiler = ToolProvider.getSystemJavaCompiler();
        DiagnosticCollector<JavaFileObject> collector = new DiagnosticCollector<>();
        StandardJavaFileManager files = compiler.getStandardFileManager(null, Locale.ENGLISH, StandardCharsets.UTF_8);
        files.setLocation(StandardLocation.CLASS_PATH, List.of());
        // should-stop.ifError=FLOW: keep checking types after a syntax error (internal javac option).
        List<String> options = List.of("-proc:none", "-Xlint:empty", "-XDshould-stop.ifError=FLOW");
        JavacTask task = (JavacTask) compiler.getTask(null, files, collector, options, null, List.of(file));

        trees = Trees.instance(task);
        elements = task.getElements();
        SourcePositions positions = trees.getSourcePositions();
        for (CompilationUnitTree parsed : task.parse()) {
            unit = parsed;
            lines = unit.getLineMap();
            new TreePathScanner<Void, Void>() {
                @Override public Void scan(Tree tree, Void unused) {
                    if (tree != null) {
                        TreePath path = getCurrentPath() == null ? new TreePath(unit) : new TreePath(getCurrentPath(), tree);
                        nodes.add(new Node(path, positions.getStartPosition(unit, tree), positions.getEndPosition(unit, tree)));
                    }
                    return super.scan(tree, unused);
                }
            }.scan(unit, null);
        }
        Iterable<? extends Element> declared = task.analyze();

        for (Diagnostic<? extends JavaFileObject> d : collector.getDiagnostics()) {
            if (d.getKind() == Diagnostic.Kind.ERROR || d.getCode().equals("compiler.warn.empty.if")) error(d);
        }
        for (Node node : nodes) {
            if (node.tree() instanceof BinaryTree b) comparison(node, b);
            else if (node.tree() instanceof AssignmentTree a) assignmentInCondition(node, a);
            else if (node.tree() instanceof ForLoopTree f) forLoop(node, f);
        }
        // Last, because generating class files changes the syntax trees.
        if (args.length > 0 && collector.getDiagnostics().stream().noneMatch(d -> d.getKind() == Diagnostic.Kind.ERROR)) {
            Path folder = Path.of(args[0]);
            String main = mainClass(declared);
            files.setLocationFromPaths(StandardLocation.CLASS_OUTPUT, List.of(folder));
            task.generate();
            Files.writeString(folder.resolve("main-class.txt"), main);
        }
        System.out.write(("[" + String.join(",", output) + "]").getBytes(StandardCharsets.UTF_8));
        System.out.flush();
    }

    /** The first class with a main method that Java 25 can start, or "". */
    static String mainClass(Iterable<? extends Element> declared) {
        for (Element element : declared) {
            if (!(element instanceof TypeElement type)) continue;
            for (ExecutableElement method : ElementFilter.methodsIn(type.getEnclosedElements())) {
                boolean parameters = method.getParameters().isEmpty() || method.getParameters().size() == 1
                    && method.getParameters().getFirst().asType().toString().equals("java.lang.String[]");
                if (method.getSimpleName().contentEquals("main") && parameters
                    && !method.getModifiers().contains(Modifier.PRIVATE)) return type.getQualifiedName().toString();
            }
        }
        return "";
    }

    // ---- Problems reported by javac ----

    static void error(Diagnostic<? extends JavaFileObject> d) {
        Map<String, Object> facts = new LinkedHashMap<>();
        String code = d.getCode().replaceFirst("^compiler\\.(err|warn)\\.", "");
        Object[] args = d instanceof ClientCodeWrapper.DiagnosticSourceUnwrapper w ? w.d.getArgs() : new Object[0];

        // Variants of one message differ only in detail, so give them one code.
        if (code.matches("expected[234]?")) code = "expected";
        if (code.startsWith("cant.resolve")) code = "cant.resolve";
        facts.put("error_code", code);

        switch (code) {
            case "expected" -> {
                List<String> tokens = Arrays.stream(args).map(a -> String.valueOf(a).replace("'", "")).toList();
                Brackets before = brackets(d.getPosition());
                Brackets all = brackets(source.length());
                facts.put("expected_token", tokens.contains(")") ? ")" : tokens.isEmpty() ? "" : tokens.getFirst());
                facts.put("in_for_header", before.inForHeader());
                facts.put("unclosed_parenthesis", all.openParens() > all.closeParens());
            }
            case "premature.eof" -> {
                Brackets all = brackets(source.length());
                facts.put("unclosed_brace", all.openBraces() > all.closeBraces());
                facts.put("open_braces", all.openBraces());
                facts.put("close_braces", all.closeBraces());
            }
            case "cant.resolve", "already.defined" -> {
                if (args.length > 1) {
                    facts.put("symbol_kind", kind(args[0]));
                    // already.defined names a method with its parameters, so keep only the name.
                    String name = String.valueOf(args[1]).replaceFirst("\\(.*", "");
                    facts.put("name", name);
                    if (code.equals("cant.resolve")) capitals(facts, d.getPosition(), kind(args[0]), name);
                }
            }
            case "doesnt.exist" -> {
                if (args.length > 0) facts.put("name", String.valueOf(args[0]));
                boolean inImport = enclosing(d.getPosition(), ImportTree.class) != null;
                facts.put("in_import", inImport);
                if (!inImport && args.length > 0) capitals(facts, d.getPosition(), "package", String.valueOf(args[0]));
            }
            case "report.access" -> { // System.Out is a hidden class of the JDK, so javac calls it private.
                String name = String.valueOf(args[0]).replaceFirst("\\(.*", "").replaceFirst(".*\\.", "");
                facts.put("name", name);
                capitals(facts, d.getPosition(), "variable", name);
            }
            case "var.might.not.have.been.initialized" -> facts.put("name", String.valueOf(args[0]));
            case "operator.cant.be.applied.1" -> {
                facts.put("operator", String.valueOf(args[0]));
                facts.put("left_type", simple(args[1]));
                facts.put("right_type", simple(args[2]));
            }
            case "cant.apply.symbol" -> {
                facts.put("symbol_kind", kind(args[0]));
                facts.put("name", String.valueOf(args[1]));
                if (args[args.length - 1] instanceof JCDiagnostic reason) facts.put("reason", misc(reason));
                facts.put("parameters", args[2] instanceof Collection<?> p ? types(p) : "");
                facts.put("expected_count", args[2] instanceof Collection<?> p ? p.size() : 0);
                facts.put("given_count", args[3] instanceof Collection<?> p ? p.size() : 0);
            }
            case "missing.ret.stmt" -> {
                MethodTree method = enclosing(d.getPosition(), MethodTree.class);
                if (method != null) {
                    facts.put("name", method.getName().toString());
                    facts.put("return_type", String.valueOf(method.getReturnType()));
                }
            }
            case "prob.found.req" -> {
                if (args.length > 0 && args[0] instanceof JCDiagnostic reason) {
                    facts.put("reason", misc(reason));
                    Object[] types = reason.getArgs();
                    if (types.length > 1) {
                        facts.put("found_type", simple(types[0]));
                        facts.put("required_type", simple(types[1]));
                    }
                }
                place(d, facts);
            }
            default -> { }
        }
        // A problem that starts on an earlier line, such as a method without return, is shown where javac points.
        long start = d.getStartPosition();
        if (start < 0 || lines.getLineNumber(start) != d.getLineNumber()) start = d.getPosition();
        add("error", d.getLineNumber(), start, d.getEndPosition(), d.getMessage(Locale.ENGLISH).replace("java.lang.", ""), facts);
    }

    // ---- Names that differ only in capital letters ----

    static void capitals(Map<String, Object> facts, long position, String kind, String name) {
        Optional<String> correct = names(position, kind, name).stream()
            .filter(other -> other.equalsIgnoreCase(name) && !other.equals(name)).findFirst();
        facts.put("wrong_capitals", correct.isPresent());
        correct.ifPresent(other -> facts.put("correct_name", other));
    }

    /** Names that Java would accept where the unknown name was used. */
    static List<String> names(long position, String kind, String name) {
        List<String> names = new ArrayList<>();
        String member = null; // In math.max, the unknown name is math and the member is max.
        for (Node n : nodes) {
            if (n.start() > position || position > n.end() || !(n.tree() instanceof MemberSelectTree select)) continue;
            if (select.getExpression().toString().equals(name)) member = select.getIdentifier().toString();
            if (!select.getIdentifier().contentEquals(name) || kind.equals("package")) continue;
            // The unknown name comes after a dot, so only members of the value before the dot count.
            TypeMirror type = trees.getTypeMirror(new TreePath(n.path(), select.getExpression()));
            if (type instanceof ArrayType) return List.of("length");
            if (!(type instanceof DeclaredType declared)) return List.of();
            for (Element e : elements.getAllMembers((TypeElement) declared.asElement())) {
                if ((e instanceof ExecutableElement) == kind.equals("method")) names.add(e.getSimpleName().toString());
            }
            return names;
        }
        for (Node n : nodes) {
            if (kind.equals("method") && n.tree() instanceof MethodTree m) names.add(m.getName().toString());
            if (kind.equals("variable") && n.tree() instanceof VariableTree v && inScope(n, position)) names.add(v.getName().toString());
        }
        if (kind.equals("class")) {
            names.addAll(List.of("int", "double", "boolean", "char", "long", "float", "short", "byte"));
            for (TypeElement type : visibleClasses()) names.add(type.getSimpleName().toString());
        } else if (member != null) {
            // An undeclared variable may share its letters with a class, so the class must have that static member.
            for (TypeElement type : visibleClasses()) {
                for (Element e : elements.getAllMembers(type)) {
                    if (e.getModifiers().contains(Modifier.STATIC) && e.getSimpleName().contentEquals(member)) {
                        names.add(type.getSimpleName().toString());
                    }
                }
            }
        }
        return names;
    }

    static boolean inScope(Node variable, long position) {
        for (Node n : nodes) {
            if (n.tree() == variable.parent()) {
                return n.start() <= position && position <= n.end() && (n.tree() instanceof ClassTree || variable.end() <= position);
            }
        }
        return false;
    }

    /** Classes that can be used without a package name: the student's own, imported ones and java.lang. */
    static List<TypeElement> visibleClasses() {
        List<TypeElement> classes = new ArrayList<>();
        for (Node n : nodes) {
            if (n.tree() instanceof ClassTree && trees.getElement(n.path()) instanceof TypeElement type) classes.add(type);
        }
        for (ImportTree line : unit.getImports()) {
            String name = line.getQualifiedIdentifier().toString();
            if (name.endsWith(".*")) addPackage(classes, name.substring(0, name.length() - 2));
            else if (elements.getTypeElement(name) instanceof TypeElement type) classes.add(type);
        }
        addPackage(classes, "java.lang");
        return classes;
    }

    static void addPackage(List<TypeElement> classes, String name) {
        PackageElement found = elements.getPackageElement(name);
        if (found == null) return;
        for (TypeElement type : ElementFilter.typesIn(found.getEnclosedElements())) {
            if (type.getModifiers().contains(Modifier.PUBLIC)) classes.add(type);
        }
    }

    /** Adds where the wrongly typed expression sits, and the variable or method that receives it. */
    static void place(Diagnostic<?> d, Map<String, Object> facts) {
        String place = "other";
        for (Node n : nodes) { // The first match is the outermost expression at that position.
            if (!(n.tree() instanceof ExpressionTree e) || n.start() != d.getStartPosition() || n.end() != d.getEndPosition()) continue;
            Tree parent = n.parent();
            if (parent instanceof VariableTree v && v.getInitializer() == e) {
                place = "variable_value";
                facts.put("name", v.getName().toString());
            } else if (parent instanceof AssignmentTree a && a.getExpression() == e) {
                place = "variable_value";
                facts.put("name", a.getVariable().toString());
            } else if (parent instanceof MethodInvocationTree call && call.getArguments().contains(e)) {
                place = "method_argument";
                ExpressionTree method = call.getMethodSelect();
                facts.put("name", method instanceof MemberSelectTree m ? m.getIdentifier().toString() : method.toString());
            } else if (parent instanceof NewClassTree created && created.getArguments().contains(e)) {
                place = "method_argument";
                facts.put("name", created.getIdentifier().toString());
            } else if (parent instanceof ReturnTree) {
                place = "return_value";
            } else if (isCondition(n)) {
                place = "condition";
            }
            facts.put("is_assignment", e instanceof AssignmentTree);
            break;
        }
        facts.put("place", place);
    }

    // ---- Observations about code that javac accepts ----

    static void comparison(Node node, BinaryTree b) {
        if (b.getKind() != Tree.Kind.EQUAL_TO && b.getKind() != Tree.Kind.NOT_EQUAL_TO) return;
        Map<String, Object> facts = new LinkedHashMap<>();
        facts.put("observation", "comparison");
        facts.put("operator", b.getKind() == Tree.Kind.EQUAL_TO ? "==" : "!=");
        facts.put("left_type", typeOf(node, b.getLeftOperand()));
        facts.put("right_type", typeOf(node, b.getRightOperand()));
        facts.put("left", b.getLeftOperand().toString());
        facts.put("right", b.getRightOperand().toString());
        add("observation", lines.getLineNumber(node.start()), node.start(), node.end(), null, facts);
    }

    static void assignmentInCondition(Node node, AssignmentTree a) {
        if (!isCondition(node)) return;
        Map<String, Object> facts = new LinkedHashMap<>();
        facts.put("observation", "assignment_in_condition");
        facts.put("name", a.getVariable().toString());
        facts.put("variable_type", typeOf(node, a.getVariable()));
        facts.put("value_is_method_call", a.getExpression() instanceof MethodInvocationTree);
        add("observation", lines.getLineNumber(node.start()), node.start(), node.end(), null, facts);
    }

    /** Describes for (...; i < limit; i++) loops. Loops of any other shape are left alone. */
    static void forLoop(Node node, ForLoopTree loop) {
        if (!(loop.getCondition() instanceof BinaryTree test) || !(test.getLeftOperand() instanceof IdentifierTree variable)) return;
        String operator = switch (test.getKind()) {
            case LESS_THAN -> "<";
            case LESS_THAN_EQUAL -> "<=";
            case GREATER_THAN -> ">";
            case GREATER_THAN_EQUAL -> ">=";
            default -> null;
        };
        String name = variable.getName().toString();
        String step = loop.getUpdate().size() == 1 ? step(loop.getUpdate().getFirst().getExpression(), name) : null;
        if (operator == null || step == null) return;

        Map<String, Object> facts = new LinkedHashMap<>();
        facts.put("observation", "for_loop");
        facts.put("name", name);
        facts.put("limit_operator", operator);
        facts.put("limit", test.getRightOperand().toString());
        facts.put("step", step);
        facts.put("variable_changed_in_body", changes(loop.getStatement(), name));
        facts.put("limit_is_size_of_indexed_data", indexesUpTo(node, loop.getStatement(), test.getRightOperand(), name));
        add("observation", lines.getLineNumber(node.start()), node.start(), node.end(), null, facts);
    }

    /** "up" or "down" when the expression moves the variable by a fixed amount, otherwise null. */
    static String step(ExpressionTree update, String name) {
        return switch (update) {
            case UnaryTree u when u.getExpression().toString().equals(name) -> switch (u.getKind()) {
                case PREFIX_INCREMENT, POSTFIX_INCREMENT -> "up";
                case PREFIX_DECREMENT, POSTFIX_DECREMENT -> "down";
                default -> null;
            };
            case CompoundAssignmentTree c when c.getVariable().toString().equals(name) && isNumber(c.getExpression()) ->
                switch (c.getKind()) {
                    case PLUS_ASSIGNMENT -> "up";
                    case MINUS_ASSIGNMENT -> "down";
                    default -> null;
                };
            case AssignmentTree a when a.getVariable().toString().equals(name)
                    && a.getExpression() instanceof BinaryTree b
                    && b.getLeftOperand().toString().equals(name) && isNumber(b.getRightOperand()) ->
                switch (b.getKind()) {
                    case PLUS -> "up";
                    case MINUS -> "down";
                    default -> null;
                };
            default -> null;
        };
    }

    static boolean isNumber(ExpressionTree e) {
        return e instanceof LiteralTree l && l.getValue() instanceof Number n && n.doubleValue() > 0;
    }

    static boolean changes(Tree body, String name) {
        boolean[] found = {false};
        new TreeScanner<Void, Void>() {
            @Override public Void visitAssignment(AssignmentTree t, Void v) { check(t.getVariable()); return super.visitAssignment(t, v); }
            @Override public Void visitCompoundAssignment(CompoundAssignmentTree t, Void v) { check(t.getVariable()); return super.visitCompoundAssignment(t, v); }
            @Override public Void visitUnary(UnaryTree t, Void v) {
                if (t.getKind().toString().endsWith("CREMENT")) check(t.getExpression());
                return super.visitUnary(t, v);
            }
            void check(Tree target) { found[0] |= target.toString().equals(name); }
        }.scan(body, null);
        return found[0];
    }

    /** True when the limit is data.length, text.length() or list.size() and the body reads that data at [name]. */
    static boolean indexesUpTo(Node loop, Tree body, ExpressionTree limit, String name) {
        boolean isCall = limit instanceof MethodInvocationTree;
        if (!((isCall ? ((MethodInvocationTree) limit).getMethodSelect() : limit) instanceof MemberSelectTree size)) return false;
        String data = size.getExpression().toString();
        String reader = switch (size.getIdentifier().toString()) {
            case "length" -> isCall ? "charAt" : "[]";
            // A Map also has size() and get(), but its keys may start at 1.
            case "size" -> typeOf(loop, size.getExpression()).matches("(Array|Linked)?List(<.*)?") ? "get" : null;
            default -> null;
        };
        if (reader == null) return false;
        boolean[] found = {false};
        new TreeScanner<Void, Void>() {
            @Override public Void visitArrayAccess(ArrayAccessTree t, Void v) {
                if (reader.equals("[]")) check(t.getExpression(), t.getIndex());
                return super.visitArrayAccess(t, v);
            }
            @Override public Void visitMethodInvocation(MethodInvocationTree t, Void v) {
                if (t.getMethodSelect() instanceof MemberSelectTree m && m.getIdentifier().contentEquals(reader)
                        && t.getArguments().size() == 1) check(m.getExpression(), t.getArguments().getFirst());
                return super.visitMethodInvocation(t, v);
            }
            void check(Tree target, Tree index) {
                found[0] |= target.toString().equals(data) && index.toString().equals(name);
            }
        }.scan(body, null);
        return found[0];
    }

    // ---- Helpers ----

    /** True for the whole condition of an if, while, do or for, ignoring brackets around it. */
    static boolean isCondition(Node node) {
        TreePath child = node.path();
        TreePath parent = child.getParentPath();
        while (parent != null && parent.getLeaf() instanceof ParenthesizedTree) {
            child = parent;
            parent = parent.getParentPath();
        }
        Tree condition = parent == null ? null : switch (parent.getLeaf()) {
            case IfTree t -> t.getCondition();
            case WhileLoopTree t -> t.getCondition();
            case DoWhileLoopTree t -> t.getCondition();
            case ForLoopTree t -> t.getCondition();
            default -> null;
        };
        return condition == child.getLeaf();
    }

    static <T extends Tree> T enclosing(long position, Class<T> type) {
        T innermost = null;
        for (Node n : nodes) {
            if (type.isInstance(n.tree()) && n.start() <= position && position <= n.end()) innermost = type.cast(n.tree());
        }
        return innermost;
    }

    /** Type of an expression somewhere below the given node, or "unknown". */
    static String typeOf(Node node, Tree expression) {
        TreePath path = TreePath.getPath(node.path(), expression);
        TypeMirror type = path == null ? null : trees.getTypeMirror(path);
        return type == null ? "unknown" : simple(type);
    }

    /** Counts brackets before a position, skipping strings and comments. */
    static Brackets brackets(long position) {
        int openBraces = 0, closeBraces = 0, openParens = 0, closeParens = 0;
        Deque<Boolean> open = new ArrayDeque<>(); // One entry per open "(": does it belong to a for?
        String word = "", s = source;
        for (int i = 0; i < s.length() && i < position; i++) {
            char c = s.charAt(i);
            if (s.startsWith("//", i)) {
                while (i < s.length() && s.charAt(i) != '\n') i++;
            } else if (s.startsWith("/*", i)) {
                int end = s.indexOf("*/", i + 2);
                i = end < 0 ? s.length() : end + 1;
            } else if (s.startsWith("\"\"\"", i)) {
                for (i += 3; i < s.length() && !s.startsWith("\"\"\"", i); i++) if (s.charAt(i) == '\\') i++;
                i += 2;
                word = "";
            } else if (c == '"' || c == '\'') {
                for (i++; i < s.length() && s.charAt(i) != c && s.charAt(i) != '\n'; i++) if (s.charAt(i) == '\\') i++;
                word = "";
            } else if (Character.isJavaIdentifierStart(c)) {
                int start = i;
                while (i + 1 < s.length() && Character.isJavaIdentifierPart(s.charAt(i + 1))) i++;
                word = s.substring(start, i + 1);
            } else if (!Character.isWhitespace(c)) {
                switch (c) {
                    case '(' -> { openParens++; open.push(word.equals("for")); }
                    case ')' -> { closeParens++; if (!open.isEmpty()) open.pop(); }
                    case '{' -> { openBraces++; open.clear(); }
                    case '}' -> { closeBraces++; open.clear(); }
                    default -> { }
                }
                word = "";
            }
        }
        return new Brackets(openBraces, closeBraces, openParens, closeParens, !open.isEmpty() && open.peek());
    }

    static String kind(Object value) { return String.valueOf(value).replace("kindname.", ""); }

    static String misc(JCDiagnostic reason) { return reason.getCode().replaceFirst("^compiler\\.misc\\.", ""); }

    static String types(Collection<?> types) { return String.join(", ", types.stream().map(FactExtractor::simple).toList()); }

    /** java.util.List<java.lang.String> becomes List<String>. */
    static String simple(Object type) {
        return String.valueOf(type).replaceAll("\\b(?:[a-z_][\\w$]*\\.)+(?=[A-Z])", "").replace("<nulltype>", "null");
    }

    /** Start and end are offsets into the source, cut to the reported line. They are equal when something is missing. */
    static void add(String kind, long line, long start, long end, String message, Map<String, Object> facts) {
        int lineStart = 0;
        for (long i = 1; i < line; i++) lineStart = source.indexOf('\n', lineStart) + 1;
        int lineEnd = source.indexOf('\n', lineStart);
        if (lineEnd < 0) lineEnd = source.length();
        long from = Math.clamp(start, lineStart, lineEnd);
        long to = Math.clamp(end, from, lineEnd);
        output.add("{\"kind\":" + json(kind) + ",\"line\":" + line + ",\"start\":" + from + ",\"end\":" + to
                + ",\"message\":" + (message == null ? "null" : json(message)) + ",\"facts\":" + json(facts) + "}");
    }

    static String json(Object value) {
        if (value instanceof Boolean || value instanceof Integer) return value.toString();
        if (value instanceof Map<?, ?> map) {
            StringJoiner out = new StringJoiner(",", "{", "}");
            map.forEach((k, v) -> out.add(json(k) + ":" + json(v)));
            return out.toString();
        }
        StringBuilder out = new StringBuilder("\"");
        for (char c : String.valueOf(value).toCharArray()) {
            if (c == '"' || c == '\\') out.append('\\').append(c);
            else if (c < 0x20) out.append(String.format("\\u%04x", (int) c));
            else out.append(c);
        }
        return out.append('"').toString();
    }
}
