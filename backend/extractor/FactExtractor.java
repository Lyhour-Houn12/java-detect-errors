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
    static boolean hasSyntaxError; // Then parts of the code may be lost, so nothing is said about what is missing.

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

        hasSyntaxError = collector.getDiagnostics().stream().anyMatch(d -> d.getKind() == Diagnostic.Kind.ERROR
            && SYNTAX_ERRORS.contains(code(d)));
        for (Diagnostic<? extends JavaFileObject> d : collector.getDiagnostics()) {
            if (d.getKind() == Diagnostic.Kind.ERROR || d.getCode().equals("compiler.warn.empty.if")) error(d);
        }
        for (Node node : nodes) {
            switch (node.tree()) {
                case BinaryTree b -> { comparison(node, b); division(node, b); arrayInText(node, b); }
                case AssignmentTree a -> { assignmentInCondition(node, a); signedAssignment(node, a); }
                case ForLoopTree f -> forLoop(node, f);
                case WhileLoopTree w -> whileLoop(node, "while", w.getCondition(), w.getStatement());
                case DoWhileLoopTree w -> whileLoop(node, "do", w.getCondition(), w.getStatement());
                case SwitchTree w -> switchCases(w);
                case BlockTree b -> readsLineAfterNumber(b);
                case ArrayAccessTree a -> index(node, a.getExpression(), a.getIndex(), a.getExpression() + ".length");
                case MethodInvocationTree call -> { charAt(node, call); arrayPrinted(node, call); }
                case ExpressionStatementTree e -> ignoredResult(node, e);
                default -> { }
            }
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

    static final Set<String> SYNTAX_ERRORS = Set.of("expected", "not.stmt", "illegal.start.of.expr",
        "illegal.start.of.type", "illegal.start.of.stmt", "unclosed.char.lit", "unclosed.str.lit", "empty.char.lit",
        "premature.eof", "else.without.if", "illegal.char");

    /** The code of a message without its prefix. Variants differ only in detail, so they share one code. */
    static String code(Diagnostic<?> d) {
        String code = d.getCode().replaceFirst("^compiler\\.(err|warn)\\.", "");
        if (code.matches("expected[234]?")) return "expected";
        return code.startsWith("cant.resolve") ? "cant.resolve" : code;
    }

    static void error(Diagnostic<? extends JavaFileObject> d) {
        Map<String, Object> facts = new LinkedHashMap<>();
        String code = code(d);
        Object[] args = d instanceof ClientCodeWrapper.DiagnosticSourceUnwrapper w ? w.d.getArgs() : new Object[0];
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
                    if (code.equals("cant.resolve")) {
                        capitals(facts, d.getPosition(), kind(args[0]), name);
                        owner(facts, d.getPosition(), name);
                        if (kind(args[0]).equals("class")) libraryClass(facts, d.getPosition(), name);
                        if (kind(args[0]).equals("method") && !facts.containsKey("owner"))
                            facts.put("name_is_class", visibleClasses().stream().anyMatch(c -> c.getSimpleName().contentEquals(name)));
                    }
                }
            }
            case "doesnt.exist" -> {
                if (args.length > 0) facts.put("name", String.valueOf(args[0]));
                boolean inImport = enclosing(d.getPosition(), ImportTree.class) != null;
                facts.put("in_import", inImport);
                if (inImport) {
                    String written = enclosing(d.getPosition(), ImportTree.class).getQualifiedIdentifier().toString();
                    libraryClass(facts, d.getPosition(), written.substring(written.lastIndexOf('.') + 1));
                }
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
                sides(d, facts);
            }
            case "incomparable.types" -> {
                sides(d, facts);
                facts.put("left_type", simple(args[0]));
                facts.put("right_type", simple(args[1]));
            }
            case "cant.assign.val.to.var" -> facts.put("name", String.valueOf(args[args.length - 1]));
            case "var.might.already.be.assigned" -> facts.put("name", String.valueOf(args[0]));
            case "int.number.too.large" -> facts.put("number", String.valueOf(args[0]));
            case "array.req.but.found" -> {
                ArrayAccessTree access = enclosing(d.getPosition(), ArrayAccessTree.class);
                facts.put("found_type", simple(args[0]));
                if (access != null) {
                    facts.put("name", access.getExpression().toString());
                    facts.put("index", access.getIndex().toString());
                }
            }
            case "duplicate.case.label" -> {
                CaseTree repeated = enclosing(d.getPosition(), CaseTree.class);
                if (repeated != null) facts.put("label", label(repeated));
            }
            case "break.outside.switch.loop" -> facts.put("keyword", "break");
            case "cont.outside.loop" -> facts.put("keyword", "continue");
            case "unreachable.stmt" -> {
                String previous = previous(d.getPosition());
                if (previous != null) facts.put("previous", previous);
            }
            case "cant.apply.symbols", "non-static.cant.be.ref" -> {
                String name = String.valueOf(args[1]).replaceFirst("\\(.*", "");
                facts.put("symbol_kind", kind(args[0]));
                facts.put("name", name);
                owner(facts, d.getPosition(), name);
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
        long end = d.getEndPosition();
        Form form = form(d.getLineNumber(), code, facts);
        if (form != null) {
            facts.put("written_form", form.name());
            facts.put("written", source.substring((int) form.start(), (int) form.end()));
            facts.put("suggested", form.suggested());
            facts.put("follows_earlier_slip", forms.put(d.getLineNumber(), form) != null);
            start = form.start();
            end = form.end();
        } else if (Set.of("cant.resolve", "var.might.not.have.been.initialized").contains(code) && declaredWrongly(facts.get("name"))) {
            facts.put("follows_earlier_slip", true);
        }
        add("error", d.getLineNumber(), start, end, d.getMessage(Locale.ENGLISH).replace("java.lang.", ""), facts);
    }

    /** True when an earlier slip is in the declaration of this name, so javac does not know the variable well. */
    static boolean declaredWrongly(Object name) {
        return forms.values().stream().anyMatch(f -> DECLARATION_SLIPS.contains(f.name())
            && Arrays.asList(source.substring((int) f.start(), (int) f.end()).split("\\W+")).contains(name));
    }

    static final Set<String> DECLARATION_SLIPS = Set.of("commas_in_for", "array_without_new");

    /** The two sides of the operator that javac complains about; middle is b in a < b < c. */
    static void sides(Diagnostic<?> d, Map<String, Object> facts) {
        for (Node n : nodes) {
            if (!(n.tree() instanceof BinaryTree b) || n.start() != d.getStartPosition() || n.end() != d.getEndPosition()) continue;
            facts.putIfAbsent("operator", operator(b));
            facts.put("left", b.getLeftOperand().toString());
            facts.put("right", b.getRightOperand().toString());
            if (b.getLeftOperand() instanceof BinaryTree first) facts.put("middle", first.getRightOperand().toString());
            return;
        }
    }

    /** For a name after a dot: what stands before the dot, and how to ask that for its size. */
    static void owner(Map<String, Object> facts, long position, String name) {
        for (Node n : nodes) {
            if (n.start() > position || position > n.end() || !(n.tree() instanceof MemberSelectTree select)
                    || !select.getIdentifier().contentEquals(name)) continue;
            String type = typeOf(n, select.getExpression());
            String size = type.endsWith("[]") ? "length" : type.equals("String") ? "length()" : isList(type) ? "size()" : null;
            facts.put("owner", select.getExpression().toString());
            facts.put("owner_type", type);
            if (size != null) facts.put("size_is_written", size);
            facts.put("name_is_method", type(n, select.getExpression()) instanceof DeclaredType declared
                && elements.getAllMembers((TypeElement) declared.asElement()).stream()
                    .anyMatch(e -> e.getKind() == ElementKind.METHOD && e.getSimpleName().contentEquals(name)));
            return;
        }
    }

    static final List<String> LIBRARY = List.of("java.util", "java.io", "java.time", "java.text", "java.math",
        "java.util.regex", "java.nio.file");
    static final Set<String> missingImports = new HashSet<>(); // Classes whose missing or wrong import is already reported.

    /** For an unknown class: its full name when it is in a package that beginners use. */
    static void libraryClass(Map<String, Object> facts, long position, String name) {
        boolean inImport = enclosing(position, ImportTree.class) != null;
        facts.put("in_import", inImport);
        String wanted = inImport ? name.substring(0, 1).toUpperCase(Locale.ROOT) + name.substring(1) : name;
        for (String folder : LIBRARY) {
            if (elements.getTypeElement(folder + "." + wanted) == null) continue;
            facts.put("library_class", folder + "." + wanted);
            // One import repairs every place where the class is used.
            if (!missingImports.add(wanted)) facts.put("follows_earlier_slip", true);
            return;
        }
    }

    static boolean isList(String type) { return type.matches("(Array|Linked)?List(<.*)?"); }

    static String label(CaseTree c) {
        return c.getExpressions().isEmpty() ? "default"
            : "case " + String.join(", ", c.getExpressions().stream().map(Object::toString).toList());
    }

    /** The keyword of the statement directly before the one at this position: return, break, while, ... */
    static String previous(long position) {
        String found = null;
        for (Node n : nodes) {
            if (n.start() > position || position >= n.end()) continue;
            List<? extends StatementTree> statements = switch (n.tree()) {
                case BlockTree b -> b.getStatements();
                case CaseTree c when c.getStatements() != null -> c.getStatements();
                default -> List.of();
            };
            for (int i = 1; i < statements.size(); i++) {
                if (start(statements.get(i)) != position) continue;
                found = switch (statements.get(i - 1).getKind()) {
                    case RETURN -> "return";
                    case BREAK -> "break";
                    case CONTINUE -> "continue";
                    case THROW -> "throw";
                    case WHILE_LOOP, DO_WHILE_LOOP -> "while";
                    case FOR_LOOP -> "for";
                    default -> null;
                };
            }
        }
        return found;
    }

    // ---- Slips that javac answers with several unrelated messages ----

    /** Something written in a way Java does not have, with its place and the usual way to write it. */
    record Form(String name, long start, long end, String suggested) {}

    static final Map<Long, Form> forms = new HashMap<>(); // The slip found on a line, for the errors after it.

    static Form form(long line, String code, Map<String, Object> facts) {
        if (forms.containsKey(line)) return forms.get(line);
        if (!SYNTAX_ERRORS.contains(code)) return null;
        int from = (int) lines.getStartPosition(line);
        int to = source.indexOf('\n', from) < 0 ? source.length() : source.indexOf('\n', from);
        String text = masked().substring(from, to);
        String token = String.valueOf(facts.get("expected_token"));

        java.util.regex.Matcher m = find("'([^'\\\\]{2,})'", text);
        if (code.equals("unclosed.char.lit") && m != null)
            return new Form("text_in_single_quotes", from + m.start(), from + m.end(), '"' + m.group(1) + '"');
        m = find("(?<![\\w.])(?!0[xXbB])(?!\\d[\\d_]*([eE]\\d+)?[lLfFdD]?\\b)(\\d+)([A-Za-z_]\\w*)", text);
        if (m != null) return new Form("name_starts_with_digit", from + m.start(), from + m.end(), m.group(3) + m.group(2));
        m = find("=([<>])", text);
        if (m != null) return new Form("reversed_comparison", from + m.start(), from + m.end(), m.group(1) + "=");
        m = find("\\bfor\\s*\\(([^:]*?,[^:]*?)\\)\\s*(\\{|\\w|$)", text);
        if (m != null && m.group(1).chars().filter(c -> c == ';' || c == ',').count() == 2 && m.group(1).contains(","))
            return new Form("commas_in_for", from + m.start(1), from + m.end(1), m.group(1).replaceAll("\\s*[,;]\\s*", "; "));
        m = find("\\b(if|while)\\s+([^\\s({][^{;]*?)\\s*(\\{|$)", text);
        if (m == null) m = find("\\b(if|while)\\s+([\\w.]+\\s*(?:[=!<>]=|[<>])\\s*[\\w.]+)", text);
        if (m != null && token.equals("("))
            return new Form("condition_without_parentheses", from + m.start(2), from + m.end(2), m.group(1) + " (" + m.group(2) + ")");
        if (token.equals("]")) {
            m = find("\\b(\\w+)\\s+(\\w+)\\s*\\[\\s*(\\w+)\\s*]", text);
            if (m != null) return array(from, m, m.group(1), m.group(2), m.group(3));
            m = find("\\b(\\w+)\\s*\\[\\s*(\\w+)\\s*]\\s+(\\w+)", text);
            if (m != null) return array(from, m, m.group(1), m.group(3), m.group(2));
            m = find("(?<==)\\s*(\\w+)\\s*\\[\\s*(\\w+)\\s*]", text);
            if (m != null) return new Form("array_without_new", from + m.start(1), from + m.end(), "new " + m.group(1) + "[" + m.group(2) + "]");
        }
        return null;
    }

    static Form array(int from, java.util.regex.Matcher m, String type, String name, String size) {
        return new Form("array_without_new", from + m.start(), from + m.end(),
            type + "[] " + name + " = new " + type + "[" + size + "]");
    }

    static java.util.regex.Matcher find(String pattern, String text) {
        java.util.regex.Matcher m = java.util.regex.Pattern.compile(pattern).matcher(text);
        return m.find() ? m : null;
    }

    /** The source with the content of texts and comments replaced by spaces, so only code is left. */
    static String masked() {
        StringBuilder out = new StringBuilder(source);
        java.util.regex.Matcher m = java.util.regex.Pattern.compile(
            "\"\"\"[\\s\\S]*?\"\"\"|\"(?:[^\"\\\\\\n]|\\\\.)*\"|//[^\\n]*|/\\*[\\s\\S]*?\\*/").matcher(source);
        while (m.find()) for (int i = m.start(); i < m.end(); i++) if (source.charAt(i) != '\n') out.setCharAt(i, ' ');
        return out.toString();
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
            } else if (parent instanceof NewArrayTree) {
                place = "array_value";
            } else if (isCondition(n)) {
                place = "condition";
                facts.put("name", e.toString());
            }
            facts.put("is_assignment", e instanceof AssignmentTree);
            break;
        }
        facts.put("place", place);
    }

    // ---- Observations about code that javac accepts ----

    static void comparison(Node node, BinaryTree b) {
        if (!COMPARISONS.contains(operator(b))) return;
        Map<String, Object> facts = new LinkedHashMap<>();
        facts.put("observation", "comparison");
        facts.put("operator", operator(b));
        facts.put("left_type", typeOf(node, b.getLeftOperand()));
        facts.put("right_type", typeOf(node, b.getRightOperand()));
        facts.put("left", b.getLeftOperand().toString());
        facts.put("right", b.getRightOperand().toString());
        facts.put("arrays_compared", type(node, b.getLeftOperand()) instanceof ArrayType && type(node, b.getRightOperand()) instanceof ArrayType);
        facts.put("sides_are_variables", isVariable(b.getLeftOperand()) && isVariable(b.getRightOperand()));
        observe(node, facts);
    }

    static final Set<String> COMPARISONS = Set.of("==", "!=", "<", "<=", ">", ">=");

    static String operator(BinaryTree b) {
        return switch (b.getKind()) {
            case EQUAL_TO -> "==";
            case NOT_EQUAL_TO -> "!=";
            case LESS_THAN -> "<";
            case LESS_THAN_EQUAL -> "<=";
            case GREATER_THAN -> ">";
            case GREATER_THAN_EQUAL -> ">=";
            case DIVIDE -> "/";
            case REMAINDER -> "%";
            default -> b.getKind().toString();
        };
    }

    /** A variable, a field or an array place: reading it twice gives the same value. */
    static boolean isVariable(ExpressionTree e) {
        return switch (e) {
            case IdentifierTree i -> true;
            case MemberSelectTree m -> isVariable(m.getExpression());
            case ArrayAccessTree a -> isVariable(a.getExpression()) && (isVariable(a.getIndex()) || a.getIndex() instanceof LiteralTree);
            default -> false;
        };
    }

    static void division(Node node, BinaryTree b) {
        if (b.getKind() != Tree.Kind.DIVIDE && b.getKind() != Tree.Kind.REMAINDER) return;
        Integer left = number(b.getLeftOperand()), right = number(b.getRightOperand());
        Map<String, Object> facts = new LinkedHashMap<>();
        facts.put("observation", "division");
        facts.put("operator", operator(b));
        facts.put("left", b.getLeftOperand().toString());
        facts.put("right", b.getRightOperand().toString());
        facts.put("whole_numbers", isWhole(type(node, b.getLeftOperand())) && isWhole(type(node, b.getRightOperand())));
        if (right != null) facts.put("right_number", right);
        facts.put("divides_exactly", left != null && right != null && right != 0 && left % right == 0);
        TreePath target = node.path().getParentPath();
        while (target.getLeaf() instanceof ParenthesizedTree) target = target.getParentPath();
        ExpressionTree assigned = target.getLeaf() instanceof AssignmentTree a ? a.getVariable() : null;
        TypeMirror type = assigned != null ? trees.getTypeMirror(new TreePath(target, assigned))
            : target.getLeaf() instanceof VariableTree ? trees.getTypeMirror(target) : null;
        if (type != null) {
            facts.put("name", assigned != null ? assigned.toString() : ((VariableTree) target.getLeaf()).getName().toString());
            facts.put("stored_as_type", simple(type));
        }
        observe(node, facts);
    }

    static boolean isWhole(TypeMirror type) {
        return type != null && EnumSet.of(TypeKind.BYTE, TypeKind.SHORT, TypeKind.INT, TypeKind.LONG, TypeKind.CHAR).contains(type.getKind());
    }

    /** x =+ 1: a sign that touches the = and probably belongs in front of it. */
    static void signedAssignment(Node node, AssignmentTree a) {
        // Read from the source, because javac turns "- 1" into one number.
        int sign = (int) start(a.getExpression());
        int end = (int) trees.getSourcePositions().getEndPosition(unit, a.getExpression());
        if (sign < 1 || end < sign + 2 || !"+-".contains(source.substring(sign, sign + 1))
                || source.charAt(sign + 1) == source.charAt(sign)) return; // ++i and --i are fine.
        Map<String, Object> facts = new LinkedHashMap<>();
        facts.put("observation", "signed_assignment");
        facts.put("name", a.getVariable().toString());
        facts.put("sign", source.substring(sign, sign + 1));
        facts.put("value", source.substring(sign + 1, end).strip());
        facts.put("sign_touches_equals", source.charAt(sign - 1) == '=');
        facts.put("space_after_sign", Character.isWhitespace(source.charAt(sign + 1)));
        observe(node, facts);
    }

    static void assignmentInCondition(Node node, AssignmentTree a) {
        if (!isCondition(node)) return;
        Map<String, Object> facts = new LinkedHashMap<>();
        facts.put("observation", "assignment_in_condition");
        facts.put("name", a.getVariable().toString());
        facts.put("variable_type", typeOf(node, a.getVariable()));
        facts.put("value_is_method_call", a.getExpression() instanceof MethodInvocationTree);
        observe(node, facts);
    }

    static void forLoop(Node node, ForLoopTree loop) {
        Map<String, Object> facts = loop("for", node, loop.getCondition(), loop.getStatement(), loop.getUpdate());
        String name = (String) facts.get("name");
        if (name != null && loop.getUpdate().size() == 1) {
            String step = step(loop.getUpdate().getFirst().getExpression(), name);
            if (step != null) facts.put("step", step);
            facts.put("changed_elsewhere", changes(loop.getStatement(), name));
        }
        ExpressionTree start = loop.getInitializer().size() != 1 ? null : switch (loop.getInitializer().getFirst()) {
            case VariableTree v when v.getName().contentEquals(String.valueOf(name)) -> v.getInitializer();
            case ExpressionStatementTree e when e.getExpression() instanceof AssignmentTree a
                && a.getVariable().toString().equals(name) -> a.getExpression();
            default -> null;
        };
        facts.put("variable_belongs_to_loop", loop.getInitializer().size() == 1 && loop.getInitializer().getFirst() instanceof VariableTree);
        if (start != null) {
            facts.put("start", start.toString());
            if (number(start) != null) facts.put("start_number", number(start));
            facts.put("start_is_size_of_indexed_data", indexesUpTo(node, loop.getStatement(), start, name));
        }
        observe(node, facts);
    }

    static void whileLoop(Node node, String kind, ExpressionTree condition, StatementTree body) {
        Map<String, Object> facts = loop(kind, node, condition, body, List.of());
        String name = (String) facts.get("name");
        // Only a single i++ that runs in every round tells which way the variable moves.
        if (name != null && body instanceof BlockTree block) {
            List<String> steps = block.getStatements().stream()
                .filter(s -> s instanceof ExpressionStatementTree e && step(e.getExpression(), name) != null)
                .map(s -> step(((ExpressionStatementTree) s).getExpression(), name)).toList();
            if (steps.size() == 1) facts.put("step", steps.getFirst());
            facts.put("changed_elsewhere", changeCount(body, name) > steps.size());
        }
        observe(node, facts);
    }

    /** What all loops have in common. "name" and "limit" are only known for conditions like i < limit. */
    static Map<String, Object> loop(String kind, Node node, ExpressionTree condition, StatementTree body,
                                    List<? extends Tree> update) {
        while (condition instanceof ParenthesizedTree p) condition = p.getExpression();
        Map<String, Object> facts = new LinkedHashMap<>();
        facts.put("observation", "loop");
        facts.put("loop_kind", kind);
        if (condition instanceof BinaryTree test && test.getLeftOperand() instanceof IdentifierTree variable
                && Set.of("<", "<=", ">", ">=").contains(operator(test))) {
            String name = variable.getName().toString();
            facts.put("name", name);
            facts.put("limit_operator", operator(test));
            facts.put("limit", test.getRightOperand().toString());
            if (number(test.getRightOperand()) != null) facts.put("limit_number", number(test.getRightOperand()));
            facts.put("limit_is_size_of_indexed_data", indexesUpTo(node, body, test.getRightOperand(), name));
        }
        facts.put("empty_body", body instanceof EmptyStatementTree);
        facts.put("followed_by_block", next(node) instanceof BlockTree);
        facts.put("can_leave_early", canLeave(body));
        Set<String> variables = condition == null ? null : localVariables(node, condition);
        // Without variables, as in while (true), the loop is meant to go on. After a syntax error code may be missing.
        if (variables != null && !variables.isEmpty() && !hasSyntaxError) {
            facts.put("condition_variables", String.join(", ", variables));
            facts.put("condition_can_change", variables.stream().anyMatch(v -> changes(body, v) || update.stream().anyMatch(u -> changes(u, v))));
        }
        return facts;
    }

    /** The local variables a condition reads, or null when its value may also depend on something else. */
    static Set<String> localVariables(Node node, ExpressionTree condition) {
        Set<String> found = new LinkedHashSet<>();
        boolean[] simple = {true};
        new TreeScanner<Void, Void>() {
            @Override public Void scan(Tree tree, Void v) {
                switch (tree) {
                    case null -> { return null; }
                    case IdentifierTree i -> {
                        Element element = trees.getElement(TreePath.getPath(node.path(), i));
                        if (element != null && (element.getKind() == ElementKind.LOCAL_VARIABLE || element.getKind() == ElementKind.PARAMETER)) {
                            found.add(i.getName().toString());
                        } else simple[0] = false;
                    }
                    case MemberSelectTree m -> {
                        TypeMirror type = type(node, m.getExpression());
                        boolean size = m.getIdentifier().contentEquals("length")
                            && (type instanceof ArrayType || type != null && simple(type).equals("String"));
                        if (!size) simple[0] = false;
                    }
                    case MethodInvocationTree call -> { if (!(call.getMethodSelect() instanceof MemberSelectTree)) simple[0] = false; }
                    case UnaryTree u -> { if (u.getKind().toString().endsWith("CREMENT")) simple[0] = false; }
                    case BinaryTree b -> { }
                    case LiteralTree l -> { }
                    case ParenthesizedTree p -> { }
                    default -> simple[0] = false;
                }
                return super.scan(tree, v);
            }
        }.scan(condition, null);
        return simple[0] ? found : null;
    }

    static boolean canLeave(Tree body) {
        boolean[] found = {false};
        new TreeScanner<Void, Void>() {
            @Override public Void scan(Tree tree, Void v) {
                found[0] |= tree instanceof BreakTree || tree instanceof ReturnTree || tree instanceof ThrowTree
                    || tree instanceof MethodInvocationTree call && call.getMethodSelect().toString().endsWith("System.exit");
                return super.scan(tree, v);
            }
        }.scan(body, null);
        return found[0];
    }

    /** The statement after this one in the same block, or null. */
    static StatementTree next(Node node) {
        List<? extends StatementTree> statements = node.parent() instanceof BlockTree b ? b.getStatements() : List.of();
        int index = statements.indexOf(node.tree());
        return index >= 0 && index + 1 < statements.size() ? statements.get(index + 1) : null;
    }

    static void switchCases(SwitchTree tree) {
        if (hasSyntaxError) return;
        List<? extends CaseTree> cases = tree.getCases();
        for (int i = 0; i + 1 < cases.size(); i++) {
            CaseTree c = cases.get(i);
            if (c.getCaseKind() != CaseTree.CaseKind.STATEMENT || c.getStatements().isEmpty()) continue;
            Node node = nodes.stream().filter(n -> n.tree() == c).findFirst().orElseThrow();
            Map<String, Object> facts = new LinkedHashMap<>();
            facts.put("observation", "switch_case");
            facts.put("label", label(c));
            facts.put("next_label", label(cases.get(i + 1)));
            facts.put("runs_into_next_case", continues(c.getStatements().getLast()));
            String text = source.substring((int) node.start(), (int) start(cases.get(i + 1)));
            facts.put("comment_says_on_purpose", text.toLowerCase(Locale.ROOT).matches("(?s).*(//|/\\*).*\\bfall.*"));
            observe(node, facts);
        }
    }

    /** True when the code after this statement surely can be reached. Loops and nested switches are not judged. */
    static boolean continues(StatementTree statement) {
        return switch (statement) {
            case ExpressionStatementTree e -> !e.getExpression().toString().contains("System.exit");
            case VariableTree v -> true;
            case EmptyStatementTree e -> true;
            case IfTree i -> i.getElseStatement() == null || continues(i.getThenStatement()) || continues(i.getElseStatement());
            case BlockTree b -> b.getStatements().isEmpty() || continues(b.getStatements().getLast());
            default -> false;
        };
    }

    /** Reading data[index] or text.charAt(index), as far as the numbers can be known without running the code. */
    static void index(Node node, ExpressionTree data, ExpressionTree index, String size) {
        Map<String, Object> facts = new LinkedHashMap<>();
        facts.put("observation", "index");
        facts.put("name", data.toString());
        facts.put("index", index.toString());
        facts.put("index_is_size", index.toString().equals(size));
        Integer known = data instanceof IdentifierTree variable ? knownSize(node, variable) : null;
        facts.put("size", known == null ? size : known.toString());
        if (known != null) facts.put("size_number", known);
        if (number(index) != null) facts.put("index_number", number(index));
        observe(node, facts);
    }

    static void charAt(Node node, MethodInvocationTree call) {
        if (call.getMethodSelect() instanceof MemberSelectTree m && m.getIdentifier().contentEquals("charAt")
                && call.getArguments().size() == 1 && typeOf(node, m.getExpression()).equals("String")) {
            index(node, m.getExpression(), call.getArguments().getFirst(), m.getExpression() + ".length()");
        }
    }

    /** The size of a local array or text that gets its value once, when it is declared. */
    static Integer knownSize(Node node, IdentifierTree variable) {
        Element element = trees.getElement(TreePath.getPath(node.path(), variable));
        if (element == null || element.getKind() != ElementKind.LOCAL_VARIABLE) return null;
        for (Node n : nodes) {
            if (n.tree() instanceof VariableTree v && element.equals(trees.getElement(n.path()))) return size(n, v);
        }
        return null;
    }

    static Integer size(Node declaration, VariableTree variable) {
        if (changes(declaration.parent(), variable.getName().toString())) return null;
        return switch (variable.getInitializer()) {
            case NewArrayTree a when a.getInitializers() != null -> (Integer) a.getInitializers().size();
            case NewArrayTree a when !a.getDimensions().isEmpty() -> number(a.getDimensions().getFirst());
            case LiteralTree l when l.getValue() instanceof String text -> (Integer) text.length();
            case null, default -> null;
        };
    }

    static void arrayPrinted(Node node, MethodInvocationTree call) {
        if (!call.getMethodSelect().toString().matches("System\\.(out|err)\\.print(ln)?") || call.getArguments().size() != 1) return;
        arrayAsText(node, call.getArguments().getFirst(), "print");
    }

    static void arrayInText(Node node, BinaryTree b) {
        if (b.getKind() != Tree.Kind.PLUS || !typeOf(node, b.getLeftOperand()).equals("String") && !typeOf(node, b.getRightOperand()).equals("String")) return;
        arrayAsText(node, b.getLeftOperand(), "join");
        arrayAsText(node, b.getRightOperand(), "join");
    }

    static void arrayAsText(Node node, ExpressionTree value, String use) {
        if (!(type(node, value) instanceof ArrayType array)) return;
        Map<String, Object> facts = new LinkedHashMap<>();
        facts.put("observation", "array_as_text");
        facts.put("used_to", use);
        facts.put("name", value.toString());
        facts.put("array_type", simple(array));
        facts.put("suggested", (array.getComponentType() instanceof ArrayType ? "Arrays.deepToString(" : "Arrays.toString(") + value + ")");
        observe(node, facts);
    }

    /** nextInt() leaves the end of the line behind, and a nextLine() directly after it reads only that. */
    static void readsLineAfterNumber(BlockTree block) {
        Map<String, String> last = new HashMap<>(); // For each Scanner, the method that read from it last.
        for (StatementTree statement : block.getStatements()) {
            boolean simple = statement instanceof VariableTree || statement instanceof ExpressionStatementTree;
            List<Node> calls = nodes.stream().filter(n -> n.tree() instanceof MethodInvocationTree call
                    && call.getMethodSelect() instanceof MemberSelectTree m && typeOf(n, m.getExpression()).equals("Scanner")
                    && inside(n, statement))
                .sorted(Comparator.comparingLong(Node::end)).toList();
            for (Node n : calls) {
                MemberSelectTree m = (MemberSelectTree) ((MethodInvocationTree) n.tree()).getMethodSelect();
                String scanner = m.getExpression().toString(), method = m.getIdentifier().toString();
                String before = last.put(scanner, simple ? method : "");
                if (!simple || !method.equals("nextLine") || before == null || !before.matches("next(Int|Double|Long|Float|Boolean)?")
                        || n.parent() instanceof ExpressionStatementTree) continue;
                Map<String, Object> facts = new LinkedHashMap<>();
                facts.put("observation", "line_after_number");
                facts.put("name", scanner);
                facts.put("previous_method", before);
                observe(n, facts);
            }
        }
    }

    static boolean inside(Node node, Tree tree) {
        for (TreePath path = node.path(); path != null; path = path.getParentPath()) if (path.getLeaf() == tree) return true;
        return false;
    }

    /** A method call whose result is not used, such as text.trim(); */
    static void ignoredResult(Node node, ExpressionStatementTree statement) {
        if (!(statement.getExpression() instanceof MethodInvocationTree call) || !(call.getMethodSelect() instanceof MemberSelectTree m)) return;
        TypeMirror result = type(node, call);
        if (result == null || result.getKind() == TypeKind.VOID || result.getKind() == TypeKind.ERROR) return;
        Map<String, Object> facts = new LinkedHashMap<>();
        facts.put("observation", "ignored_result");
        facts.put("name", m.getExpression().toString());
        facts.put("method", m.getIdentifier().toString());
        facts.put("call", call.toString());
        facts.put("owner_type", typeOf(node, m.getExpression()));
        facts.put("result_type", simple(result));
        facts.put("owner_is_variable", m.getExpression() instanceof IdentifierTree);
        observe(node, facts);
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

    /** The value of a whole number written in the code, or null. */
    static Integer number(ExpressionTree e) {
        return switch (e) {
            case LiteralTree l when l.getValue() instanceof Integer n -> n;
            case UnaryTree u when u.getKind() == Tree.Kind.UNARY_MINUS && number(u.getExpression()) != null -> (Integer) (-number(u.getExpression()));
            case ParenthesizedTree p -> number(p.getExpression());
            case null, default -> null;
        };
    }

    static boolean changes(Tree body, String name) { return changeCount(body, name) > 0; }

    static int changeCount(Tree body, String name) {
        int[] found = {0};
        new TreeScanner<Void, Void>() {
            @Override public Void visitAssignment(AssignmentTree t, Void v) { check(t.getVariable()); return super.visitAssignment(t, v); }
            @Override public Void visitCompoundAssignment(CompoundAssignmentTree t, Void v) { check(t.getVariable()); return super.visitCompoundAssignment(t, v); }
            @Override public Void visitUnary(UnaryTree t, Void v) {
                if (t.getKind().toString().endsWith("CREMENT")) check(t.getExpression());
                return super.visitUnary(t, v);
            }
            void check(Tree target) { if (target.toString().equals(name)) found[0]++; }
        }.scan(body, null);
        return found[0];
    }

    /**
     * True when the limit is data.length, text.length() or list.size() and the body reads that data at [name].
     * A body that compares the variable with the limit itself is probably careful enough, so that is false.
     */
    static boolean indexesUpTo(Node loop, Tree body, ExpressionTree limit, String name) {
        boolean isCall = limit instanceof MethodInvocationTree;
        if (!((isCall ? ((MethodInvocationTree) limit).getMethodSelect() : limit) instanceof MemberSelectTree size)) return false;
        String data = size.getExpression().toString();
        String reader = switch (size.getIdentifier().toString()) {
            case "length" -> isCall ? "charAt" : "[]";
            // A Map also has size() and get(), but its keys may start at 1.
            case "size" -> isList(typeOf(loop, size.getExpression())) ? "get" : null;
            default -> null;
        };
        if (reader == null) return false;
        boolean[] found = {false}, careful = {false};
        new TreeScanner<Void, Void>() {
            @Override public Void visitBinary(BinaryTree b, Void v) {
                careful[0] |= COMPARISONS.contains(operator(b)) && b.getLeftOperand().toString().equals(name)
                    && b.getRightOperand().toString().equals(limit.toString());
                return super.visitBinary(b, v);
            }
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
        return found[0] && !careful[0];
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
        TypeMirror type = type(node, expression);
        return type == null ? "unknown" : simple(type);
    }

    static TypeMirror type(Node node, Tree expression) {
        TreePath path = TreePath.getPath(node.path(), expression);
        return path == null ? null : trees.getTypeMirror(path);
    }

    static long start(Tree tree) { return trees.getSourcePositions().getStartPosition(unit, tree); }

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

    static void observe(Node node, Map<String, Object> facts) {
        long line = lines.getLineNumber(node.start());
        if (forms.containsKey(line)) { // The code on this line is not what the student meant.
            facts.put("written_form", forms.get(line).name());
            facts.put("follows_earlier_slip", true);
        }
        add("observation", line, node.start(), node.end(), null, facts);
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
