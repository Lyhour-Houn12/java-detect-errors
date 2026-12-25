import { Annotation, StateEffect, StateField } from '@codemirror/state';
import { Decoration, EditorView, WidgetType } from '@codemirror/view';

/** The number at the end of a line with a mistake. */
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

/** Shows where something is missing, such as a semicolon. */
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

/** Marks a change that did not come from the student. */
export const loaded = Annotation.define();
/** Takes {marks, changedLines}. */
export const setMarks = StateEffect.define();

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

export const markField = StateField.define({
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
