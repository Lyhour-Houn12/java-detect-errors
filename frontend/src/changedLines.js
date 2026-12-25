/** Line numbers in `after` that `before` does not have. */
export function changedLines(after, before) {
  const old = before.split('\n');
  return after.split('\n').flatMap((line, index) => {
    const found = old.indexOf(line);
    if (found < 0) return [index + 1];
    old.splice(found, 1);
    return [];
  });
}
