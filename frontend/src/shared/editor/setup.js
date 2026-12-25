import {
  acceptCompletion,
  autocompletion,
  closeBrackets,
  closeBracketsKeymap,
  closeCompletion,
  moveCompletionSelection,
} from '@codemirror/autocomplete';
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands';
import { java } from '@codemirror/lang-java';
import {
  bracketMatching,
  HighlightStyle,
  indentOnInput,
  indentUnit,
  syntaxHighlighting,
} from '@codemirror/language';
import { EditorState, Prec } from '@codemirror/state';
import {
  EditorView,
  highlightActiveLine,
  highlightActiveLineGutter,
  keymap,
  lineNumbers,
} from '@codemirror/view';
import { tags } from '@lezer/highlight';
import { loaded, markField } from './marks.js';
import { suggestions } from './suggestions.js';

const colors = HighlightStyle.define([
  {
    tag: [tags.keyword, tags.modifier, tags.bool, tags.null],
    color: 'var(--purple)',
  },
  {
    tag: [tags.typeName, tags.className, tags.standard(tags.typeName)],
    color: 'var(--blue)',
  },
  { tag: [tags.string, tags.character], color: 'var(--yellow)' },
  { tag: tags.comment, color: 'var(--muted)', fontStyle: 'italic' },
]);

// Tab accepts a suggestion. Enter always starts a new line, so typing is never changed by surprise.
const suggestionKeys = [
  { key: 'Tab', run: acceptCompletion },
  { key: 'ArrowDown', run: moveCompletionSelection(true) },
  { key: 'ArrowUp', run: moveCompletionSelection(false) },
  { key: 'Escape', run: closeCompletion },
];

/** What every Java editor here has. `handlers` is a ref to the current event handlers. */
export const reading = (handlers) => [
  lineNumbers(),
  EditorView.lineWrapping, // Keeps the badge at the end of a long line in view.
  java(),
  EditorView.theme({}, { dark: true }),
  syntaxHighlighting(colors),
  markField,
  EditorView.domEventHandlers({
    mousedown(event) {
      const target = event.target.closest?.('[data-mark]');
      if (!target) return false;
      handlers.current.onPick?.(Number(target.dataset.mark));
      return target.tagName === 'BUTTON';
    },
  }),
];

export const readOnly = [EditorState.readOnly.of(true), EditorView.editable.of(false)];

/** What the student's own editor has as well. */
export const editing = (handlers) => [
  history(),
  indentOnInput(),
  indentUnit.of('    '),
  bracketMatching(),
  closeBrackets(),
  highlightActiveLine(),
  highlightActiveLineGutter(),
  autocompletion({
    override: suggestions,
    defaultKeymap: false,
    icons: false,
  }),
  Prec.highest(
    keymap.of([
      ...suggestionKeys,
      {
        key: 'Mod-Enter',
        run: () => (handlers.current.onRun?.(), true),
      },
      {
        key: 'Mod-s',
        run: () => (handlers.current.onSave?.(), true),
      },
    ])
  ),
  keymap.of([...closeBracketsKeymap, ...defaultKeymap, ...historyKeymap, indentWithTab]),
  EditorView.updateListener.of((update) => {
    if (update.docChanged || update.selectionSet) {
      const { head } = update.state.selection.main;
      const line = update.state.doc.lineAt(head);
      handlers.current.onCursor?.({
        line: line.number,
        column: head - line.from + 1,
      });
    }
    if (update.docChanged && !update.transactions.some((t) => t.annotation(loaded))) {
      handlers.current.onChange(update.state.doc.toString());
    }
  }),
];
