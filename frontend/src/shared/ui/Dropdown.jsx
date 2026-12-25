import { useEffect, useId, useRef, useState } from 'react';
import Icon from './Icon.jsx';

const NOTHING_TO_TYPE = 700; // ms after which typed letters start a new search

/**
 * A list to choose from. Options are {value, label, about}.
 * Without `value` it works as a menu: the button always shows `label`.
 */
export default function Dropdown({ label, options, value, onChange, icon, align = 'left' }) {
  const [isOpen, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const button = useRef(null);
  const list = useRef(null);
  const typed = useRef({ text: '', time: 0 });
  const id = useId();
  const chosen = options.find((option) => option.value === value);

  useEffect(() => {
    if (isOpen) list.current.focus();
  }, [isOpen]);

  useEffect(() => {
    if (isOpen) list.current.children[active]?.scrollIntoView({ block: 'nearest' });
  }, [isOpen, active]);

  function open() {
    setActive(Math.max(options.indexOf(chosen), 0));
    setOpen(true);
  }

  function close() {
    setOpen(false);
    button.current.focus();
  }

  function choose(option) {
    close();
    onChange(option.value);
  }

  function findTyped(letter) {
    const now = Date.now();
    const text =
      (now - typed.current.time < NOTHING_TO_TYPE ? typed.current.text : '') + letter.toLowerCase();
    typed.current = { text, time: now };
    const found = options.findIndex((option) =>
      option.label.toLowerCase().startsWith(text)
    );
    if (found >= 0) setActive(found);
  }

  function onKeyDown(event) {
    const last = options.length - 1;
    const actions = {
      ArrowDown: () => setActive(Math.min(active + 1, last)),
      ArrowUp: () => setActive(Math.max(active - 1, 0)),
      Home: () => setActive(0),
      End: () => setActive(last),
      Enter: () => choose(options[active]),
      ' ': () => choose(options[active]),
      Escape: close,
    };
    if (actions[event.key]) {
      event.preventDefault();
      actions[event.key]();
    } else if (event.key.length === 1 && !event.metaKey && !event.ctrlKey) {
      findTyped(event.key);
    }
  }

  return (
    <div
      className="dropdown"
      onBlur={(event) => event.currentTarget.contains(event.relatedTarget) || setOpen(false)}>
      <button
        ref={button}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-label={chosen ? `${label}: ${chosen.label}` : label}
        disabled={options.length === 0}
        onMouseDown={(event) => event.preventDefault()} // Keeps the focus in the list, so a second click closes it.
        onClick={() => (isOpen ? close() : open())}
        onKeyDown={(event) => {
          if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
          event.preventDefault();
          open();
        }}>
        {icon && <Icon name={icon} />}
        <span className="text">{chosen?.label ?? label}</span>
        <Icon name="down" />
      </button>
      {isOpen && (
        <ul
          ref={list}
          role="listbox"
          tabIndex={-1}
          className={align}
          aria-label={label}
          aria-activedescendant={`${id}-${active}`}
          onKeyDown={onKeyDown}>
          {options.map((option, index) => (
            <li
              key={option.value}
              id={`${id}-${index}`}
              role="option"
              aria-selected={option === chosen}
              className={index === active ? 'active' : undefined}
              onPointerMove={() => setActive(index)}
              onClick={() => choose(option)}>
              <span>
                {option.label}
                {option.about && <small>{option.about}</small>}
              </span>
              {option === chosen && <Icon name="check" />}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
