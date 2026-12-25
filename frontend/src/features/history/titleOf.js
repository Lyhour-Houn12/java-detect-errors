import { timeOf } from './dates.js';

/** Saved code without a name goes by the time it was saved. */
export const titleOf = ({ name, created_at }) =>
  name || timeOf(new Date(created_at));
