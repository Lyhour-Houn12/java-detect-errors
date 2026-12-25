/** Small settings kept in the browser. Storage can be blocked; the app works without it. */
export function readStored(key, fallback) {
  try {
    return localStorage.getItem(`pedes-${key}`) || fallback;
  } catch {
    return fallback;
  }
}

export function store(key, value) {
  try {
    localStorage.setItem(`pedes-${key}`, value);
  } catch {
    // See above.
  }
}
