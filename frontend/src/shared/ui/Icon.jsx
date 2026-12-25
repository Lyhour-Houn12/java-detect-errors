const PATHS = {
  alert: 'M12 4l9 16H3zM12 10v4M12 17v.01',
  array: 'M3 8h18v8H3zM9 8v8M15 8v8',
  back: 'M19 12H5M11 6l-6 6 6 6',
  box: 'M4 8l8-4 8 4v8l-8 4-8-4zM4 8l8 4 8-4M12 12v8',
  braces:
    'M9 4c-4 0-1 8-5 8 4 0 1 8 5 8M15 4c4 0 1 8 5 8-4 0-1 8-5 8',
  branch: 'M12 3v6M12 9l-6 5v6M12 9l6 5v6M3 17l3 3 3-3M15 17l3 3 3-3',
  book: 'M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3zM5 17a3 3 0 0 1 3-3h11',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  close: 'M6 6l12 12M18 6L6 18',
  code: 'M8 7l-5 5 5 5M16 7l5 5-5 5',
  clock: 'M12 7v5l3 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z',
  down: 'M6 9l6 6 6-6',
  examples: 'M4 5h16M4 12h16M4 19h10',
  external: 'M14 4h6v6M20 4l-9 9M18 14v6H4V6h6',
  globe: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0zM3 12h18M12 3c5 5 5 13 0 18M12 3c-5 5-5 13 0 18',
  left: 'M14 6l-6 6 6 6',
  loop: 'M4 11a8 8 0 0 1 14-4l2 2M20 4v5h-5M20 13a8 8 0 0 1-14 4l-2-2M4 20v-5h5',
  math: 'M4 7h6M7 4v6M14 7h6M4.5 14.5l5 5M9.5 14.5l-5 5M14 17h6M17 14v.01M17 20v.01',
  method: 'M8 6h8v12H8zM2 12h6M16 12h6M19 9l3 3-3 3',
  new: 'M12 5v14M5 12h14',
  play: 'M7 4.5v15l12-7.5z',
  rename: 'M4 20l1-4L16 5l3 3L8 19zM14 7l3 3',
  right: 'M10 6l6 6-6 6',
  save: 'M6 4h12v16l-6-4-6 4z',
  search: 'M17 11a6 6 0 1 1-12 0 6 6 0 0 1 12 0zM15.5 15.5L20 20',
  send: 'M5 12h14M13 6l6 6-6 6',
  silent:
    'M4 4l16 16M10 5.3A9.5 9.5 0 0 1 21 12a12 12 0 0 1-2.3 3.3M6.5 7A12 12 0 0 0 3 12c2 4 5 6.7 9 6.7a9 9 0 0 0 4-1M10 10a3 3 0 0 0 4 4',
  stop: 'M6 6h12v12H6z',
  terminal: 'M3 5h18v14H3zM7 9l3 3-3 3M13 15h4',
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
