const fs = require("node:fs");
// Independent checker builds all legal complete row candidates, then combines
// disjoint rows. Unlike the operational bitset solver it uses lists and sets.
function enumerate(c, readings = []) {
  function line(anchor) {
    const candidates = [];
    function fill(row, unused) {
      const col = row.length;
      if (col === c.length) {
        candidates.push(row);
        return;
      }
      for (const f of unused) {
        if (!f.slots.includes(col) || (!col && f.id !== anchor)) continue;
        for (const turn of f.turn ? [0, 1] : [0]) {
          const left = f.marks[turn],
            right = f.marks[1 - turn];
          if (col === 0 ? left !== "^" : left === "^" || left === "$") continue;
          if (
            col === c.length - 1
              ? right !== "$"
              : right === "^" || right === "$"
          )
            continue;
          if (col) {
            const previous = row[col - 1].right;
            if (previous !== left && previous !== "?" && left !== "?") continue;
          }
          fill(
            [...row, { id: f.id, words: f.words, turn, right }],
            unused.filter((x) => x.id !== f.id),
          );
        }
      }
    }
    fill([], c.fragments);
    return candidates;
  }
  const upper = line("A"),
    lower = line("B"),
    results = [];
  for (const a of upper)
    for (const b of lower) {
      const upperIds = a.map((x) => x.id);
      if (b.some((x) => upperIds.includes(x.id))) continue;
      const location = (id) => {
        const r = upperIds.includes(id) ? 0 : 1,
          row = r ? b : a;
        return [
          r,
          row.findIndex((x) => x.id === id),
          row.find((x) => x.id === id).turn,
        ];
      };
      const value = (f) => {
        const x = location(f.a);
        if (f.kind === "upper") return !x[0];
        if (f.kind === "turned") return !!x[2];
        const y = location(f.b);
        return f.kind === "same" ? x[0] === y[0] : x[0] === y[0] && x[1] < y[1];
      };
      const boxes = new Set(
        c.cards.filter((x) => value(x) !== x.yes).map((x) => x.box),
      );
      if (boxes.size > c.allowance) continue;
      const answers = Object.fromEntries(
        c.tests.map((x) => [x.id, value(x) ? "yes" : "no"]),
      );
      if (
        readings.some(
          (r) => r.answer !== "blank" && r.answer !== answers[r.test],
        )
      )
        continue;
      const key = [a, b]
        .map((row) => row.map((x) => x.id + (x.turn ? "-" : "+")).join("."))
        .join("/");
      results.push({
        key,
        denied: location("Q")[0] === location("N")[0],
        answers,
        lines: [a, b].map((row) => row.map((x) => x.words).join(" ")),
      });
    }
  return results.sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
}
function decisionTree(pool, tests, credits, blank = true) {
  const d = pool.filter((x) => x.denied).length,
    a = pool.length - d;
  const results = [{ id: "STOP", worst: d * a, mean: d * a, cost: 0 }];
  if (d && a)
    for (const test of tests.filter((t) => t.cost <= credits)) {
      const future = tests.filter(
        (t) =>
          t.id !== test.id && !t.patches.some((p) => test.patches.includes(p)),
      );
      const parts = [
        ["yes", pool.filter((w) => w.answers[test.id] === "yes")],
        ["no", pool.filter((w) => w.answers[test.id] === "no")],
        ...(blank ? [["blank", pool]] : []),
      ].filter((x) => x[1].length);
      const branches = parts.map(([answer, subset]) => ({
        p:
          answer === "blank"
            ? 0.2
            : ((blank ? 0.8 : 1) * subset.length) / pool.length,
        best: decisionTree(
          subset,
          future,
          credits - test.cost,
          blank && answer !== "blank",
        )[0],
      }));
      results.push({
        id: test.id,
        worst: Math.max(...branches.map((b) => b.best.worst)),
        mean: branches.reduce((a, b) => a + b.p * b.best.mean, 0),
        cost: test.cost + branches.reduce((a, b) => a + b.p * b.best.cost, 0),
      });
    }
  return results.sort(
    (a, b) =>
      a.worst - b.worst ||
      (Math.abs(a.mean - b.mean) > 1e-9 ? a.mean - b.mean : 0) ||
      (Math.abs(a.cost - b.cost) > 1e-9 ? a.cost - b.cost : 0) ||
      (a.id === "STOP" ? -1 : b.id === "STOP" ? 1 : a.id.localeCompare(b.id)),
  );
}
module.exports = { enumerate, decisionTree };
if (require.main === module) {
  const c = JSON.parse(
      fs.readFileSync(process.argv[2] || "data/flood.json", "utf8"),
    ),
    readings = process.argv[3] ? JSON.parse(process.argv[3]) : [];
  const start = performance.now(),
    pool = enumerate(c, readings),
    denied = pool.filter((w) => w.denied).length;
  console.log(
    JSON.stringify(
      {
        total: pool.length,
        denied,
        affirmed: pool.length - denied,
        distinctTranscriptions: new Set(
          pool.map((w) => JSON.stringify(w.lines)),
        ).size,
        keys: pool.map((w) => w.key),
        elapsedMs: performance.now() - start,
      },
      null,
      2,
    ),
  );
}
