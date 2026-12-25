const kindOf = (result) =>
  `${result.diagnosis?.id ?? result.facts.error_code}:${result.facts.name ?? ''}`;

/** The goal's problems, each open or fixed, followed by any new ones. */
export function listItems({ goal, results }) {
  const open = [...results];
  const items = goal.map((problem) => {
    const index = open.findIndex((result) => kindOf(result) === kindOf(problem));
    return index < 0
      ? { result: problem, fixed: true }
      : { result: open.splice(index, 1)[0], fixed: false };
  });
  items.push(...open.map((result) => ({ result, fixed: false })));
  const seen = {};
  return items.map((item) => {
    const kind = kindOf(item.result);
    seen[kind] = (seen[kind] ?? 0) + 1;
    return { ...item, id: `${kind}#${seen[kind]}` };
  });
}
