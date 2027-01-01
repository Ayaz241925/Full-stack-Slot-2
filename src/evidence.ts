import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
type Strip = {
  id: string;
  words: string;
  slots: number[];
  marks: string;
  ink: number;
  fibres: number;
  level: number;
  turn: boolean;
};
type Fact = { kind: string; a: string; b: string };
type Card = Fact & { box: string; yes: boolean };
type Probe = Fact & { id: string; cost: number; patches: string[] };
type Collection = {
  name: string;
  length: number;
  budget: number;
  allowance: number;
  fragments: Strip[];
  cards: Card[];
  tests: Probe[];
};
export type Reading = { test: string; answer: string; revision: number };
export type Position = {
  budget: number;
  readings: Reading[];
  pending?: string;
};
type Tile = Strip & { reverse: boolean; left: string; right: string };
type Rows = Tile[][];
const read = (file: string) => JSON.parse(readFileSync(file, "utf8"));
const hash = (v: unknown) =>
  createHash("sha256").update(JSON.stringify(v)).digest("hex").slice(0, 16);
export function validateCollection(c: Collection) {
  if (
    !c ||
    !Number.isInteger(c.length) ||
    c.length < 4 ||
    c.length > 7 ||
    !Number.isInteger(c.budget) ||
    c.budget < 0 ||
    c.budget > 6 ||
    !Number.isInteger(c.allowance) ||
    c.allowance < 0 ||
    !Array.isArray(c.fragments) ||
    c.fragments.length !== 2 * c.length ||
    !Array.isArray(c.cards) ||
    c.cards.length > 12 ||
    !Array.isArray(c.tests) ||
    c.tests.length > 10
  )
    throw Error("Invalid collection dimensions");
  const ids = new Set(c.fragments.map((f) => f.id));
  if (
    ids.size !== c.fragments.length ||
    !["A", "B", "Q", "W", "N"].every((id) => ids.has(id))
  )
    throw Error("Fragment identities missing or duplicated");
  for (const f of c.fragments)
    if (
      !/^[A-Za-z0-9]+$/.test(f.id) ||
      typeof f.words !== "string" ||
      typeof f.turn !== "boolean" ||
      typeof f.marks !== "string" ||
      f.marks.length !== 2 ||
      !Array.isArray(f.slots) ||
      !f.slots.length ||
      new Set(f.slots).size !== f.slots.length ||
      f.slots.some((i) => !Number.isInteger(i) || i < 0 || i >= c.length) ||
      ![f.ink, f.fibres].every(
        (n) => Number.isFinite(n) && n >= 0 && n <= 100,
      ) ||
      !Number.isFinite(f.level) ||
      f.level < 0 ||
      f.level > 25
    )
      throw Error("Invalid fragment: " + f.id);
  const fact = (f: Fact) =>
    ["upper", "same", "turned", "before"].includes(f.kind) &&
    ids.has(f.a) &&
    (!["same", "before"].includes(f.kind) || ids.has(f.b));
  if (c.cards.some((f) => !fact(f) || !f.box || typeof f.yes !== "boolean"))
    throw Error("Invalid catalogue card");
  if (
    new Set(c.tests.map((t) => t.id)).size !== c.tests.length ||
    c.tests.some(
      (t) =>
        !fact(t) ||
        !t.id ||
        !Number.isInteger(t.cost) ||
        t.cost <= 0 ||
        !Array.isArray(t.patches) ||
        !t.patches.length ||
        new Set(t.patches).size !== t.patches.length,
    )
  )
    throw Error("Invalid inspection");
  return c;
}
export const collection: Collection = validateCollection(
  read(
    process.env.COLLECTION_FILE ||
      "data/" + (process.env.COLLECTION === "ash" ? "ash" : "flood") + ".json",
  ),
);
export const model = read("data/model.json");
export const collectionVersion = hash(collection),
  modelVersion = hash(model);
const ascii = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
const clamp = (p: number) => Math.max(1e-9, Math.min(1 - 1e-9, p));
export function probability(
  s: { ink: number; fibres: number; gap: number },
  m = model.predictor,
) {
  const x = [s.ink / 100, s.fibres / 100, s.gap / 25];
  if (m.kind === "constant") return m.prior;
  if (m.kind === "logistic")
    return (
      1 /
      (1 + Math.exp(-[1, ...x].reduce((a, n, i) => a + n * m.weights[i], 0)))
    );
  let node = m.tree;
  while (node.probability === undefined)
    node = x[node.feature] < node.threshold ? node.left : node.right;
  return node.probability;
}
function index(rows: Rows, id: string) {
  for (let row = 0; row < 2; row++) {
    const col = rows[row].findIndex((f) => f.id === id);
    if (col >= 0) return { row, col, tile: rows[row][col] };
  }
  return null;
}
export function holds(rows: Rows, f: Fact) {
  const a = index(rows, f.a),
    b = index(rows, f.b);
  if (!a) return false;
  switch (f.kind) {
    case "upper":
      return a.row === 0;
    case "turned":
      return a.tile.reverse;
    case "same":
      return !!b && a.row === b.row;
    case "before":
      return !!b && a.row === b.row && a.col < b.col;
    default:
      return false;
  }
}
const exterior = (mark: string) => mark === "^" || mark === "$";
export const join = (a: string, b: string) =>
  !exterior(a) && !exterior(b) && (a === b || a === "?" || b === "?");
// Column-interleaved constraint search; each used-fragment bit can be set once.
function describe(rows: Rows) {
  const disagreements = collection.cards.filter(
    (c) => holds(rows, c) !== c.yes,
  );
  const rejected = [...new Set(disagreements.map((c) => c.box))].sort(ascii);
  const names = rows.map((r) => r.map((t) => t.id + (t.reverse ? "-" : "+")));
  const seams = rows.flatMap((r) =>
    r.slice(1).map((b, i) => {
      const a = r[i],
        features = {
          ink: 100 - Math.abs(a.ink - b.ink),
          fibres: 100 - Math.abs(a.fibres - b.fibres),
          gap: Math.abs(a.level - b.level),
        };
      return { from: a.id, to: b.id, ...features, p: probability(features) };
    }),
  );
  return {
    key: names.map((r) => r.join(".")).join("/"),
    names,
    denied: holds(rows, { kind: "same", a: "Q", b: "N" }),
    rejected,
    disagreements,
    seams,
    score: seams.reduce((sum, e) => sum + Math.log(clamp(e.p)), 0),
    lines: rows.map((r) => r.map((t) => t.words).join(" ")),
    answers: Object.fromEntries(
      collection.tests.map((t) => [t.id, holds(rows, t) ? "yes" : "no"]),
    ),
  };
}
type World = ReturnType<typeof describe>;
function search() {
  const found: World[] = [];
  const rows: Rows = [[], []],
    n = collection.length;
  const options = Array.from({ length: n }, (_, col) =>
    collection.fragments.flatMap((f, i) =>
      !f.slots.includes(col)
        ? []
        : (f.turn ? [false, true] : [false]).map((reverse) => ({
            i,
            tile: {
              ...f,
              reverse,
              left: f.marks[reverse ? 1 : 0],
              right: f.marks[reverse ? 0 : 1],
            },
          })),
    ),
  );
  function place(pos: number, used: number) {
    if (pos === 2 * n) {
      const w = describe(rows);
      if (w.rejected.length <= collection.allowance) found.push(w);
      return;
    }
    const col = Math.floor(pos / 2),
      row = pos % 2;
    for (const { i, tile } of options[col]) {
      const bit = 1 << i;
      if (used & bit) continue;
      if (
        col === 0
          ? tile.id !== (row === 0 ? "A" : "B") || tile.left !== "^"
          : !join(rows[row][col - 1].right, tile.left)
      )
        continue;
      if (col === n - 1 ? tile.right !== "$" : exterior(tile.right)) continue;
      rows[row].push(tile);
      place(pos + 1, used | bit);
      rows[row].pop();
    }
  }
  place(0, 0);
  return found.sort((a, b) => b.score - a.score || ascii(a.key, b.key));
}
const worlds = search(),
  allMask = (1n << BigInt(worlds.length)) - 1n;
const testMasks = new Map(
  collection.tests.map((t) => [
    t.id,
    worlds.reduce(
      (m, w, i) => (w.answers[t.id] === "yes" ? m | (1n << BigInt(i)) : m),
      0n,
    ),
  ]),
);
const denialMask = worlds.reduce(
  (m, w, i) => (w.denied ? m | (1n << BigInt(i)) : m),
  0n,
);
function count(mask: bigint) {
  let n = 0;
  while (mask) {
    mask &= mask - 1n;
    n++;
  }
  return n;
}
function maskFor(readings: Reading[]) {
  let mask = allMask;
  for (const r of readings) {
    if (r.answer === "blank") continue;
    const yes = testMasks.get(r.test);
    if (yes === undefined) return 0n;
    mask &= r.answer === "yes" ? yes : allMask ^ yes;
  }
  return mask;
}
function poolOf(mask: bigint) {
  return worlds.filter((_, i) => (mask & (1n << BigInt(i))) !== 0n);
}
export function inspect(key: string, readings: Reading[]) {
  return poolOf(maskFor(readings)).find((w) => w.key === key) ?? null;
}
function totals(mask: bigint) {
  const negative = count(mask & denialMask),
    total = count(mask),
    positive = total - negative;
  return { negative, positive, total, pairs: negative * positive };
}
function verdict(mask: bigint) {
  const t = totals(mask);
  return !t.total
    ? "Conflict"
    : !t.negative
      ? "Affirmed"
      : !t.positive
        ? "Denied"
        : "Disputed";
}
function combinations(items: Reading[], n: number) {
  const out: Reading[][] = [];
  function walk(start: number, prefix: Reading[]) {
    if (prefix.length === n) {
      out.push(prefix);
      return;
    }
    for (let i = start; i <= items.length - (n - prefix.length); i++)
      walk(i + 1, [...prefix, items[i]]);
  }
  walk(0, []);
  return out;
}
export function explain(readings: Reading[]) {
  const active = readings
      .filter((r) => r.answer !== "blank")
      .sort((a, b) => ascii(a.test, b.test)),
    target = verdict(maskFor(active));
  let smallest: string[] | null = null,
    withdraw: string[] | null = null;
  const examined: { size: number; tested: number; kind: string }[] = [];
  if (target !== "Disputed")
    for (let size = 0; size <= active.length; size++) {
      let tested = 0;
      for (const subset of combinations(active, size)) {
        tested++;
        if (verdict(maskFor(subset)) === target) {
          smallest = subset.map((r) => r.test);
          break;
        }
      }
      examined.push({ size, tested, kind: "proof" });
      if (smallest !== null) break;
    }
  if (target === "Conflict" && allMask !== 0n)
    for (let size = 0; size <= active.length; size++) {
      let tested = 0;
      for (const subset of combinations(active, size)) {
        tested++;
        if (maskFor(active.filter((r) => !subset.includes(r))) !== 0n) {
          withdraw = subset.map((r) => r.test);
          break;
        }
      }
      examined.push({ size, tested, kind: "withdrawal" });
      if (withdraw !== null) break;
    }
  return { smallest, withdraw, examined, openingCount: worlds.length };
}
export function analyse(readings: Reading[], ranking = "selected") {
  const mask = maskFor(readings),
    physical = poolOf(mask),
    t = totals(mask);
  const ranked =
    ranking === "constant"
      ? physical
          .map((w) => ({
            ...w,
            score: w.seams.length * Math.log(clamp(model.baseline.prior)),
          }))
          .sort((a, b) => ascii(a.key, b.key))
      : physical;
  const weights = ranked.map((w) =>
      Math.exp(w.score - (ranked[0]?.score ?? 0)),
    ),
    mass = weights.reduce((a, b) => a + b, 0);
  return {
    ...t,
    verdict: verdict(mask),
    transcriptions: new Set(physical.map((w) => JSON.stringify(w.lines))).size,
    confidence: mass
      ? weights.reduce((a, w, i) => a + (ranked[i].denied ? w : 0), 0) / mass
      : null,
    candidates: ranked
      .slice(0, 12)
      .map(({ key, score, denied, lines }) => ({ key, score, denied, lines })),
    contrast: ranked.find((w) => w.denied !== ranked[0]?.denied)?.key,
    witnesses: {
      denied: ranked.find((w) => w.denied),
      affirmed: ranked.find((w) => !w.denied),
    },
    explanation: explain(readings),
    collectionVersion,
    modelVersion: ranking === "constant" ? "constant" : model.version,
  };
}
export function worldKeys() {
  return worlds.map((w) => w.key);
}
export function remaining(s: Position) {
  const used = collection.tests.filter(
    (t) => t.id === s.pending || s.readings.some((r) => r.test === t.id),
  );
  const patches = new Set(used.flatMap((t) => t.patches));
  return collection.tests.filter(
    (t) =>
      t.cost <= s.budget &&
      !used.includes(t) &&
      t.patches.every((p) => !patches.has(p)),
  );
}
type Choice = {
  id: string;
  worst: number;
  mean: number;
  cost: number;
  branches: Branch[];
};
type Branch = {
  answer: string;
  size: number;
  pairs: number;
  probability: number;
  next: string;
  children?: Choice[];
};
function order(a: Choice, b: Choice) {
  return (
    a.worst - b.worst ||
    (Math.abs(a.mean - b.mean) > 1e-9 ? a.mean - b.mean : 0) ||
    (Math.abs(a.cost - b.cost) > 1e-9 ? a.cost - b.cost : 0) ||
    (a.id === "STOP"
      ? b.id === "STOP"
        ? 0
        : -1
      : b.id === "STOP"
        ? 1
        : ascii(a.id, b.id))
  );
}
export function recommend(s: Position) {
  const started = performance.now(),
    memo = new Map<string, Choice[]>();
  const forbidden = collection.tests.map((t) =>
    collection.tests.reduce(
      (mask, u, i) =>
        u === t || u.patches.some((p) => t.patches.includes(p))
          ? mask | (1 << i)
          : mask,
      0,
    ),
  );
  const available = s.pending
    ? 0
    : remaining(s).reduce((m, t) => m | (1 << collection.tests.indexOf(t)), 0);
  function optimize(
    mask: bigint,
    opts: number,
    credits: number,
    blank: boolean,
  ): Choice[] {
    const key =
        mask.toString(16) + ":" + opts + ":" + credits + ":" + Number(blank),
      hit = memo.get(key);
    if (hit) return hit;
    const t = totals(mask),
      choices: Choice[] = [
        { id: "STOP", worst: t.pairs, mean: t.pairs, cost: 0, branches: [] },
      ];
    if (t.pairs)
      for (let i = 0; i < collection.tests.length; i++) {
        const probe = collection.tests[i];
        if (!(opts & (1 << i)) || probe.cost > credits) continue;
        const yes = mask & testMasks.get(probe.id)!,
          no = mask ^ yes,
          rest = opts & ~forbidden[i];
        const outcomes: [string, bigint][] = [
          ["yes", yes],
          ["no", no],
          ...(blank ? [["blank", mask] as [string, bigint]] : []),
        ];
        const branches: Branch[] = [];
        let worst = 0,
          mean = 0,
          cost = probe.cost;
        for (const [answer, child] of outcomes) {
          if (!child) continue;
          const size = count(child),
            probability =
              answer === "blank" ? 0.2 : ((blank ? 0.8 : 1) * size) / t.total;
          const next = optimize(
            child,
            rest,
            credits - probe.cost,
            blank && answer !== "blank",
          )[0];
          worst = Math.max(worst, next.worst);
          mean += probability * next.mean;
          cost += probability * next.cost;
          branches.push({
            answer,
            size,
            pairs: next.worst,
            probability,
            next: next.id,
          });
        }
        choices.push({ id: probe.id, worst, mean, cost, branches });
      }
    choices.sort(order);
    memo.set(key, choices);
    return choices;
  }
  const mask = maskFor(s.readings),
    blank = !s.readings.some((r) => r.answer === "blank"),
    result = optimize(mask, available, s.budget, blank);
  const choices = result.map((choice) => {
    const i = collection.tests.findIndex((t) => t.id === choice.id);
    if (i < 0) return choice;
    const yes = mask & testMasks.get(choice.id)!,
      no = mask ^ yes;
    return {
      ...choice,
      branches: choice.branches.map((b) => ({
        ...b,
        children: optimize(
          b.answer === "yes" ? yes : b.answer === "no" ? no : mask,
          available & ~forbidden[i],
          s.budget - collection.tests[i].cost,
          blank && b.answer !== "blank",
        ),
      })),
    };
  });
  return {
    preferred: result[0].id,
    choices,
    states: memo.size,
    elapsedMs: performance.now() - started,
  };
}
