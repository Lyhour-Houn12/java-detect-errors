import { Compartment, EditorState } from '@codemirror/state';
import { EditorView, placeholder } from '@codemirror/view';
import { useEffect, useImperativeHandle, useRef } from 'react';
import { loaded, setMarks } from './marks.js';
import { editing, reading, readOnly, showSuggestions } from './setup.js';

const NONE = [];
const textSize = new Compartment();
const texts = new Compartment(); // The language can change while the editor is open.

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
          reading(handlers),
          texts.of([]),
          textSize.of([]),
          editable ? editing(handlers) : readOnly,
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
    suggest() {
      view.current.focus();
      showSuggestions(view.current);
    },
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
