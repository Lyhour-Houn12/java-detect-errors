import { useSyncExternalStore } from 'react';

const query = matchMedia('(max-width: 900px)'); // The same width as in the stylesheets.

function subscribe(onChange) {
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
}

/** True when the screen has room for one panel at a time. */
export const usePhone = () => useSyncExternalStore(subscribe, () => query.matches);
