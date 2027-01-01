const fs = require("node:fs");
const data = require("../data/archive.json");
const v = (r) => [r.ink / 100, r.fibres / 100, r.gap / 25];
const sigmoid = (x) => 1 / (1 + Math.exp(-x));
const average = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;
function fitLogistic(rows) {
  let weights = [0, 0, 0, 0];
  for (let iteration = 0; iteration < 800; iteration++) {
    const gradients = [0, 0, 0, 0];
    for (const row of rows) {
      const x = [1, ...v(row)],
        error =
          row.joined - sigmoid(x.reduce((a, n, i) => a + n * weights[i], 0));
      x.forEach((n, i) => (gradients[i] += (n * error) / rows.length));
    }
    weights = weights.map(
      (n, i) => n + 0.8 * (gradients[i] - (i ? 0.00003 * n : 0)),
    );
  }
  return { kind: "logistic", weights };
}
function fitTree(rows, depth = 0) {
  const probability =
    (rows.reduce((a, r) => a + r.joined, 0) + 1) / (rows.length + 2);
  if (
    depth >= 5 ||
    rows.length < 45 ||
    probability < 0.03 ||
    probability > 0.97
  )
    return { probability };
  let best = null;
  function impurity(set) {
    if (!set.length) return 0;
    const p = average(set.map((r) => r.joined));
    return set.length * p * (1 - p);
  }
  for (let feature = 0; feature < 3; feature++)
    for (let threshold = 0.1; threshold < 1; threshold += 0.1) {
      const left = rows.filter((r) => v(r)[feature] < threshold),
        right = rows.filter((r) => v(r)[feature] >= threshold);
      if (left.length < 15 || right.length < 15) continue;
      const error = impurity(left) + impurity(right);
      if (!best || error < best.error)
        best = { feature, threshold, left, right, error };
    }
  if (!best) return { probability };
  return {
    feature: best.feature,
    threshold: best.threshold,
    left: fitTree(best.left, depth + 1),
    right: fitTree(best.right, depth + 1),
  };
}
function predict(m, r) {
  const x = v(r);
  if (m.kind === "constant") return m.prior;
  if (m.kind === "logistic")
    return sigmoid([1, ...x].reduce((a, n, i) => a + n * m.weights[i], 0));
  let tree = m.tree;
  while (tree.probability === undefined)
    tree = x[tree.feature] < tree.threshold ? tree.left : tree.right;
  return tree.probability;
}
function metrics(m, rows) {
  const bins = Array.from({ length: 5 }, () => []);
  const loss = rows.map((r) => {
    const p = predict(m, r);
    bins[Math.min(4, Math.floor(p * 5))].push([p, r.joined]);
    return (p - r.joined) ** 2;
  });
  return {
    n: rows.length,
    brier: average(loss),
    calibration: bins.map((b, i) => ({
      from: i / 5,
      to: (i + 1) / 5,
      n: b.length,
      predicted: b.length ? average(b.map((x) => x[0])) : null,
      observed: b.length ? average(b.map((x) => x[1])) : null,
    })),
  };
}
const training = data.filter((r) => r.batch <= 75),
  validation = data.filter((r) => r.batch > 75 && r.batch <= 90),
  evaluation = data.filter((r) => r.batch > 90 && r.batch <= 120);
const baseline = {
  kind: "constant",
  prior: average(training.map((r) => r.joined)),
};
const methods = {
  constant: baseline,
  logistic: fitLogistic(training),
  tree: { kind: "tree", tree: fitTree(training) },
};
const development = Object.fromEntries(
  Object.entries(methods).map(([k, m]) => [k, metrics(m, validation)]),
);
const selected = Object.keys(development).sort(
  (a, b) => development[a].brier - development[b].brier || a.localeCompare(b),
)[0];
const refit = [...training, ...validation];
const finalMethods = {
  constant: baseline,
  logistic: fitLogistic(refit),
  tree: { kind: "tree", tree: fitTree(refit) },
};
const test = Object.fromEntries(
  Object.entries(finalMethods).map(([k, m]) => [k, metrics(m, evaluation)]),
);
const batches = [...new Set(evaluation.map((r) => r.batch))]
  .map((batch) => ({
    batch,
    ...metrics(
      finalMethods[selected],
      evaluation.filter((r) => r.batch === batch),
    ),
  }))
  .sort((a, b) => b.brier - a.brier);
const record = {
  version: "ayaz-seam-model-v1",
  selected,
  predictor: finalMethods[selected],
  baseline,
  methods: finalMethods,
  features: ["ink/100", "fibres/100", "gap/25"],
  split: {
    fit: [1, 75],
    development: [76, 90],
    test: [91, 120],
    refit: [1, 90],
  },
  trainingRows: training.length,
  developmentRows: validation.length,
  testRows: evaluation.length,
  development,
  test,
  worstSession: batches[0],
  trainingCommand: "npm run train",
};
fs.writeFileSync("data/model.json", JSON.stringify(record, null, 2) + "\n");
console.log(
  JSON.stringify(
    { selected, development, test, worstSession: batches[0] },
    null,
    2,
  ),
);
