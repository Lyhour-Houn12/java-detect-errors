/** Where to mark a problem. Entries saved by the first version have only a line number. */
export function placeOf({ start, end, line }, code) {
  if (start !== undefined) return { start, end };
  const lines = code.split('\n');
  const from = lines.slice(0, line - 1).join('\n').length + (line > 1 ? 1 : 0);
  const text = lines[line - 1] ?? '';
  return { start: from + text.length - text.trimStart().length, end: from + text.trimEnd().length };
}
