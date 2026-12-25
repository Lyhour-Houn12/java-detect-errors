const PATHS = {
  back: 'M19 12H5M11 6l-6 6 6 6',
  book: 'M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3zM5 17a3 3 0 0 1 3-3h11',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  close: 'M6 6l12 12M18 6L6 18',
  code: 'M8 7l-5 5 5 5M16 7l5 5-5 5',
  clock: 'M12 7v5l3 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z',
  down: 'M6 9l6 6 6-6',
  examples: 'M4 5h16M4 12h16M4 19h10',
  globe: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0zM3 12h18M12 3c5 5 5 13 0 18M12 3c-5 5-5 13 0 18',
  left: 'M14 6l-6 6 6 6',
  new: 'M12 5v14M5 12h14',
  play: 'M7 4.5v15l12-7.5z',
  rename: 'M4 20l1-4L16 5l3 3L8 19zM14 7l3 3',
  right: 'M10 6l6 6-6 6',
  save: 'M6 4h12v16l-6-4-6 4z',
  search: 'M17 11a6 6 0 1 1-12 0 6 6 0 0 1 12 0zM15.5 15.5L20 20',
  send: 'M5 12h14M13 6l6 6-6 6',
  stop: 'M6 6h12v12H6z',
  trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13',
};
const FILLED = ['play', 'stop'];

export default function Icon({ name }) {
  return (
    <svg
      className="icon"
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill={FILLED.includes(name) ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round">
      <path d={PATHS[name]} />
    </svg>
  );
}
