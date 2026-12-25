const MIN = 30;
const MAX = 75;
const START = 58;
const STEP = 2;

/** The line between two panels. Drag it, or use the arrow keys. `value` is the left width in percent. */
export default function Divider({ value = START, onChange, label }) {
  const change = (width) => onChange(Math.round(Math.min(Math.max(width, MIN), MAX)));

  function onPointerMove(event) {
    if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
    const { left, width } = event.currentTarget.parentElement.getBoundingClientRect();
    change(((event.clientX - left) / width) * 100);
  }

  function onKeyDown(event) {
    const step = { ArrowLeft: -STEP, ArrowRight: STEP }[event.key];
    if (!step) return;
    event.preventDefault();
    change(value + step);
  }

  return (
    <div
      className="divider"
      role="separator"
      tabIndex={0}
      aria-orientation="vertical"
      aria-label={label}
      aria-valuenow={value}
      aria-valuemin={MIN}
      aria-valuemax={MAX}
      onPointerDown={(event) => event.currentTarget.setPointerCapture(event.pointerId)}
      onPointerMove={onPointerMove}
      onDoubleClick={() => change(START)}
      onKeyDown={onKeyDown}
    />
  );
}
