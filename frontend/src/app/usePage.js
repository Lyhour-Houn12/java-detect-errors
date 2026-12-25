import { useEffect, useState } from 'react';

export const PAGES = {
  '#/': { name: 'analyze', icon: 'code' },
  '#/lessons': { name: 'lessons', icon: 'book' },
  '#/history': { name: 'history', icon: 'clock' },
};

// #/lessons/input is the page #/lessons with the item "input". Also accepts an address typed by hand, such as /history.
function readAddress() {
  const [name = '', item = ''] = (location.hash || location.pathname).split(/[#/]+/).filter(Boolean);
  const page = `#/${name.toLowerCase()}`;
  return page in PAGES ? { page, item } : { page: '#/', item: '' };
}

/** The open page, a key of PAGES, and the item that is open on it. */
export function usePage() {
  const [address, setAddress] = useState(readAddress);
  useEffect(() => {
    const update = () => setAddress(readAddress());
    addEventListener('hashchange', update);
    return () => removeEventListener('hashchange', update);
  }, []);
  return address;
}
