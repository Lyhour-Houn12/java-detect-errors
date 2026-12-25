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
import {
  Compartment,
  Annotation,
  EditorState,
  StateEffect,
  StateField,
  Prec,
} from '@codemirror/state';
import {
  Decoration,
  EditorView,
  keymap,
  lineNumbers,
  placeholder,
  WidgetType,
  highlightActiveLine,
  highlightActiveLineGutter,
} from '@codemirror/view';
import { tags } from '@lezer/highlight';
import { useEffect, useImperativeHandle, useRef } from 'react';
import { suggestions } from '../suggestions.js';

const NONE = [];

// Tab accepts a suggestion. Enter always starts a new line, so typing is never changed by surprise.
const suggestionKeys = [
  { key: 'Tab', run: acceptCompletion },
  { key: 'ArrowDown', run: moveCompletionSelection(true) },
  { key: 'ArrowUp', run: moveCompletionSelection(false) },
  { key: 'Escape', run: closeCompletion },
];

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

class Badge extends WidgetType {
  constructor(mark, index) {
    super();
    Object.assign(this, {
      number: mark.number,
      selected: mark.selected,
      index,
    });
  }
  eq(other) {
    return (
      other.number === this.number && other.selected === this.selected && other.index === this.index
    );
  }
  toDOM() {
    const button = document.createElement('button');
    button.type = 'button';
    button.tabIndex = -1; // The list beside the editor offers the same choice to the keyboard.
    button.className = this.selected ? 'badge selected' : 'badge';
    button.dataset.mark = this.index;
    button.textContent = this.number;

    return button;
  }
  ignoreEvent() {
    return false;
  }
}

class Missing extends WidgetType {
  eq() {
    return true;
  }
  toDOM() {
    const box = document.createElement('span');
    box.className = 'missing';
    return box;
  }
}

const loaded = Annotation.define(); // Marks a change that did not come from the student.
const setMarks = StateEffect.define();
const textSize = new Compartment();
const texts = new Compartment(); // The language can change while the editor is open.

function decorate(doc, marks, changedLines) {
  const ranges = changedLines.map((line) =>
    Decoration.line({ class: 'changed' }).range(doc.line(line).from)
  );
  marks.forEach((mark, index) => {
    const start = Math.min(mark.start, doc.length);
    const end = Math.min(mark.end, doc.length);
    const line = doc.lineAt(start);
    if (mark.selected) ranges.push(Decoration.line({ class: 'current' }).range(line.from));
    ranges.push(
      end > start
        ? Decoration.mark({
            class: 'mistake',
            attributes: { 'data-mark': String(index) },
          }).range(start, end)
        : Decoration.widget({ widget: new Missing(), side: 1 }).range(start),
      Decoration.widget({ widget: new Badge(mark, index), side: 2 }).range(line.to)
    );
  });
  return Decoration.set(ranges, true);
}

const markField = StateField.define({
  create: () => Decoration.none,
  update(decorations, transaction) {
    let next = transaction.annotation(loaded)
      ? Decoration.none
      : decorations.map(transaction.changes);
    for (const effect of transaction.effects) {
      if (effect.is(setMarks))
        next = decorate(transaction.state.doc, effect.value.marks, effect.value.changedLines);
    }
    return next;
  },
  provide: (field) => EditorView.decorations.from(field),
});

/**
 * Java code with numbered mistakes. Without onChange it is read-only.
 * `size` is the text size in pixels; without it the page's own size is used.
 * `marks` are {start, end, number, selected}; pass a new array only when they belong to `value`.
 */
export default function CodeEditor({
  value,
  onChange,
  label,
  hint = '',
  marks = NONE,
  onPick,
  onRun,
  onSave,
  onCursor,
  changedLines = NONE,
  size,
  ref,
}) {
  const host = useRef(null);
  const view = useRef(null);
  const handlers = useRef({});
  const first = useRef({ value, editable: Boolean(onChange) });

  useEffect(() => {
    handlers.current = { onChange, onPick, onRun, onSave, onCursor };
  });

  useEffect(() => {
    const { value: doc, editable } = first.current;
    view.current = new EditorView({
      parent: host.current,
      state: EditorState.create({
        doc,
        extensions: [
          lineNumbers(),
          EditorView.lineWrapping, // Keeps the badge at the end of a long line in view.
          java(),
          EditorView.theme({}, { dark: true }),
          syntaxHighlighting(colors),
          markField,
          texts.of([]),
          textSize.of([]),
          EditorView.domEventHandlers({
            mousedown(event) {
              const target = event.target.closest?.('[data-mark]');
              if (!target) return false;
              handlers.current.onPick?.(Number(target.dataset.mark));
              return target.tagName === 'BUTTON';
            },
          }),
          editable
            ? [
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
                keymap.of([
                  ...closeBracketsKeymap,
                  ...defaultKeymap,
                  ...historyKeymap,
                  indentWithTab,
                ]),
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
              ]
            : [EditorState.readOnly.of(true), EditorView.editable.of(false)],
        ],
      }),
    });
    return () => view.current.destroy();
  }, []);

  useEffect(() => {
    view.current.dispatch({
      effects: texts.reconfigure([
        EditorView.contentAttributes.of({ 'aria-label': label }),
        placeholder(hint),
      ]),
    });
  }, [label, hint]);

  useEffect(() => {
    // A changed theme makes the editor measure its lines again, so the line numbers stay beside them.
    if (size)
      view.current.dispatch({
        effects: textSize.reconfigure(EditorView.theme({ '&': { fontSize: `${size}px` } })),
      });
  }, [size]);

  useImperativeHandle(ref, () => ({
    goToLine(number) {
      const { doc } = view.current.state;
      const { from } = doc.line(Math.min(number, doc.lines));
      view.current.dispatch({
        selection: { anchor: from },
        scrollIntoView: true,
      });
      view.current.focus();
    },
  }));

  useEffect(() => {
    const { doc } = view.current.state;
    if (doc.toString() === value) return;
    view.current.dispatch({
      changes: { from: 0, to: doc.length, insert: value },
      annotations: loaded.of(true),
    });
  }, [value]);

  useEffect(() => {
    const editor = view.current;
    editor.dispatch({ effects: setMarks.of({ marks, changedLines }) });
    const selected = marks.find((mark) => mark.selected);
    if (!selected) return;
    // Scroll only inside the editor, so the page does not jump on a phone.
    const { top, bottom } = editor.lineBlockAt(Math.min(selected.start, editor.state.doc.length));
    const { scrollTop, clientHeight } = editor.scrollDOM;
    if (top < scrollTop || bottom > scrollTop + clientHeight)
      editor.scrollDOM.scrollTop = top - clientHeight / 3;
  }, [marks, changedLines]);

  return <div className="code" ref={host} />;
}
