import { useEffect, useState } from 'react';
import { readStored, store } from '@/shared/storage.js';

/** A number the student chose, kept for the next visit. */
export function useSetting(key, start) {
  const [value, setValue] = useState(
    () => Number(readStored(key, start)) || start
  );
  useEffect(() => store(key, value), [key, value]);
  return [value, setValue];
}
