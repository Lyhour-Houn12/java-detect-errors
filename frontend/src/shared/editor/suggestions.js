import { ifNotIn, snippet } from '@codemirror/autocomplete';
import i18n from '@/shared/i18n';
import { declaredAt } from './declared.js';
import { IMPORTS, membersOf, resultOf } from './javaMembers.js';

const shortcuts = [
  ['sout', 'System.out.println(${});', 'print'],
  ['main', 'public static void main(String[] args) {\n\t${}\n}', 'main'],
  ['fori', 'for (int ${i} = 0; ${i} < ${count}; ${i}++) {\n\t${}\n}', 'loop'],
  ['while', 'while (${condition}) {\n\t${}\n}', 'loop'],
  ['if', 'if (${condition}) {\n\t${}\n}', 'condition'],
  ['ifelse', 'if (${condition}) {\n\t${}\n} else {\n\t${}\n}', 'condition'],
  ['scanner', 'Scanner ${input} = new Scanner(System.in);', 'input', 'Scanner'],
];

const words =
  'boolean break case char class continue default do double else extends false final float import int interface long new null private protected public return static String switch this true try catch void Arrays ArrayList Double Integer Math Scanner System';

const WORD = /^\w*$/;

/** A type and then the start of a name, as in "int ag" or "String[] na". */
const NAMING =
  /(?:^|[\s(,<])(?:boolean|char|class|double|float|int|long|void|[A-Z]\w*)(?:<[^>]*>)?(?:\[\])*\s+\w*$/;

/** The line up to the cursor. What is inside " " could hold brackets and dots, so it is blanked out. */
function lineBefore({ state, pos }) {
  const { from } = state.doc.lineAt(pos);
  return state
    .sliceDoc(from, pos)
    .replace(
      /"(?:[^"\\]|\\.)*"/g,
      (part) => `"${'_'.repeat(part.length - 2)}"`
    );
}

/** Adds the import of a class that needs one, so that a suggestion never causes a mistake itself. */
function addImport(view, name) {
  const code = view.state.doc.toString();
  if (
    new RegExp(`^\\s*import\\s+java\\.util\\.(${name}|\\*)\\s*;`, 'm').test(
      code
    )
  )
    return;
  if (new RegExp(`\\bclass\\s+${name}\\b`).test(code)) return;
  const [first] = code.match(/^\s*package\s[^;]*;[^\n]*\n/) ?? [''];
  const hasOthers = /^\s*import\s/.test(code.slice(first.length));
  view.dispatch({
    changes: {
      from: first.length,
      insert: `import java.util.${name};\n${hasOthers ? '' : '\n'}`,
    },
    userEvent: 'input.complete',
  });
}

/** Writes `template` and then the import of `needs`, when the code has none yet. */
const write = (template, needs) => (view, completion, from, to) => {
  snippet(template)(view, completion, from, to);
  if (IMPORTS.includes(needs)) addImport(view, needs);
};

/** A field, or a method with places to fill in. Keeps the parentheses that are already there. */
function member({ name, parameters }, detail, boost) {
  const places = (parameters ?? [])
    .map((parameter) => `\${${parameter}}`)
    .join(', ');
  // println and print also work without a value, so their place starts empty.
  const inside = places || (name.startsWith('print') ? '${}' : '');
  return {
    label: parameters ? `${name}(${parameters.join(', ')})` : name,
    detail,
    boost,
    apply(view, completion, from, to) {
      const isCall = view.state.sliceDoc(to, to + 1) === '(';
      const template =
        parameters && !isCall ? `${name}(${inside})\${}` : `${name}\${}`;
      snippet(template)(view, completion, from, to);
    },
  };
}

/** The place of the bracket that opens what the last character of `text` closes. */
function openingOf(text) {
  let depth = 0;
  for (let i = text.length - 1; i >= 0; i--) {
    if (')]'.includes(text[i])) depth++;
    if ('(['.includes(text[i]) && --depth === 0) return i;
  }
  return -1;
}

/** The type of the expression that `text` ends with: "String", "int[]", "static Math", or undefined. */
function typeOf(text, declared) {
  if (text.endsWith('"')) return 'String';
  if (text.endsWith(']')) {
    const array = typeOf(text.slice(0, openingOf(text)).trimEnd(), declared);
    return array?.endsWith('[]') ? array.slice(0, -2) : undefined;
  }
  const isCall = text.endsWith(')');
  const start = isCall ? text.slice(0, Math.max(openingOf(text), 0)) : text;
  const [, before, name] =
    start.match(/^(.*?)([A-Za-z_]\w*(?:<[\w<>, ]*>)?)\s*$/) ?? [];
  if (!name) return undefined;
  if (before.trimEnd().endsWith('.')) {
    const owner = typeOf(before.trimEnd().slice(0, -1).trimEnd(), declared);
    return owner && resultOf(owner, name);
  }
  if (isCall && /\bnew\s+$/.test(before)) return name;
  const kind = isCall ? 'method' : 'variable';
  const own = declared.find((one) => one.name === name && one.kind === kind);
  return own?.type ?? (isCall ? undefined : `static ${name}`);
}

/** What can follow the dot before the cursor, or null when the cursor is not after a dot. */
function afterDot(context) {
  const text = lineBefore(context);
  const [, owner, typed] = text.match(/^(.*\S)\s*\.\s*(\w*)$/) ?? [];
  if (owner === undefined) return null;
  const type = typeOf(owner, declaredAt(context.state, context.pos)) ?? '';
  return {
    from: context.pos - typed.length,
    validFor: WORD,
    options: membersOf(type).map((one, index) =>
      member(
        one,
        i18n.t(`suggestions.members.${one.group}.${one.name}`),
        -index
      )
    ),
  };
}

/** The classes to import, after the word import. */
function inImport(context) {
  const typed = context.matchBefore(/^\s*import\s+[\w.]*/);
  if (!typed) return null;
  return {
    from: context.pos - typed.text.match(/[\w.]*$/)[0].length,
    validFor: /^[\w.]*$/,
    options: IMPORTS.map((name) => ({ label: `java.util.${name};` })),
  };
}

/** The student's own names first, then short names that expand into code, then Java words. */
function names(context) {
  const word = context.matchBefore(/\w*/);
  const isNumber = /^\d/.test(word.text);
  // While a new name is being chosen, a suggestion would only be in the way.
  const isNaming = NAMING.test(lineBefore(context));
  if (isNumber || (!context.explicit && (word.text === '' || isNaming)))
    return null;
  return {
    from: word.from,
    validFor: WORD,
    options: [
      ...declaredAt(context.state, word.from).map((one, index) => {
        const boost = Math.max(50 - index, 2);
        return one.kind === 'method'
          ? member(one, one.type, boost)
          : { label: one.name, detail: one.type || one.kind, boost };
      }),
      ...shortcuts.map(([label, template, detail, needs]) => ({
        label,
        detail: i18n.t(`suggestions.${detail}`),
        boost: 1,
        apply: write(template, needs),
      })),
      ...words.split(' ').map((label) => ({
        label,
        ...(IMPORTS.includes(label) && { apply: write(label, label) }),
      })),
    ],
  };
}

export const suggestions = [
  ifNotIn(
    [
      'StringLiteral',
      'TextBlock',
      'CharacterLiteral',
      'LineComment',
      'BlockComment',
    ],
    (context) => {
      const isInText = lineBefore(context).split('"').length % 2 === 0; // The last " is not closed yet.
      return isInText
        ? null
        : (inImport(context) ?? afterDot(context) ?? names(context));
    }
  ),
];
