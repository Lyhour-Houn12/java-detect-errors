/**
 * Line numbers in `after` that `before` does not have. Empty lines do not count: there is nothing to see,
 * and the editor may be showing the code without its last one.
 */
export function changedLines(after, before) {
  const old = before.split('\n');
  return after.split('\n').flatMap((line, index) => {
    if (line.trim() === '') return [];
    const found = old.indexOf(line);
    if (found < 0) return [index + 1];
    old.splice(found, 1);
    return [];
  });
}
