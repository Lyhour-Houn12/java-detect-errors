import { useEffect, useState } from 'react';

export const PAGES = {
  '#/': { name: 'analyze', icon: 'code' },
  '#/knowledge': { name: 'knowledge', icon: 'book' },
  '#/history': { name: 'history', icon: 'clock' },
};

// Also accepts an address typed by hand, such as /history.
function pageFromAddress() {
  const name = (location.hash || location.pathname).replace(/[#/]/g, '').toLowerCase();
  return `#/${name}` in PAGES ? `#/${name}` : '#/';
}

/** The address of the open page: a key of PAGES. */
export function usePage() {
  const [page, setPage] = useState(pageFromAddress);
  useEffect(() => {
    const update = () => setPage(pageFromAddress());
    addEventListener('hashchange', update);
    return () => removeEventListener('hashchange', update);
  }, []);
  return page;
}
