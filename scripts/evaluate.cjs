const data = require("../data/archive.json"),
  model = require("../data/model.json");
const { probability } = require("../dist/evidence");
const test = data.filter((r) => r.batch >= 91 && r.batch <= 120);
const operational =
  test.reduce((a, r) => a + (probability(r) - r.joined) ** 2, 0) / test.length;
console.log(
  JSON.stringify(
    {
      selected: model.selected,
      model: model.version,
      heldOut: model.test,
      operationalBrier: operational,
      difference: Math.abs(operational - model.test[model.selected].brier),
      worstSession: model.worstSession,
    },
    null,
    2,
  ),
);
