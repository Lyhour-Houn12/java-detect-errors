import i18n from './i18n.js';
import {
  completeAnyWord,
  completeFromList,
  ifNotIn,
  snippetCompletion,
} from '@codemirror/autocomplete';

const shortcuts = [
  ['sout', 'System.out.println(${});', 'print'],
  ['main', 'public static void main(String[] args) {\n\t${}\n}', 'main'],
  ['fori', 'for (int ${i} = 0; ${i} < ${count}; ${i}++) {\n\t${}\n}', 'loop'],
  ['while', 'while (${condition}) {\n\t${}\n}', 'loop'],
  ['if', 'if (${condition}) {\n\t${}\n}', 'condition'],
  ['ifelse', 'if (${condition}) {\n\t${}\n} else {\n\t${}\n}', 'condition'],
  ['scanner', 'Scanner ${input} = new Scanner(System.in);', 'input'],
];

const words =
  'boolean break case char class continue default double else extends false final float import int interface long new null private protected public return static String switch this true try catch void Integer Math Scanner System ArrayList';

/** Short names that expand into code, Java words, and words already in the file. */
export const suggestions = [
  (context) =>
    completeFromList([
      ...shortcuts.map(([label, template, detail]) =>
        snippetCompletion(template, {
          label,
          detail: i18n.t(`suggestions.${detail}`),
          boost: 1,
        }),
      ),
      ...words.split(' ').map((label) => ({ label })),
    ])(context),
  completeAnyWord,
].map((source) =>
  ifNotIn(
    ['StringLiteral', 'TextBlock', 'LineComment', 'BlockComment'],
    source,
  ),
);
