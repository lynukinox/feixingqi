export function newReport(id, config, version) {
  return {
    id, config, version, started:Date.now(), status:'running',
    matches:[], issues:[], cards:{}, combos:{}, wins:[0,0,0,0],
  };
}

export function record(report, result) {
  if (result.issue) {
    report.issues.push(result);
    return;
  }
  const {cards, combos, ...match} = result;
  report.matches.push(match);
  report.wins[result.winner]++;
  for (const [kind, stats] of Object.entries(cards)) {
    const totals = report.cards[kind] ??= {};
    for (const [key, value] of Object.entries(stats)) totals[key] = (totals[key] ?? 0) + value;
  }
  for (const [name, count] of Object.entries(combos)) {
    report.combos[name] = (report.combos[name] ?? 0) + count;
  }
}
