const test = require("node:test"),
  assert = require("node:assert/strict"),
  cp = require("node:child_process");
const E = require("../dist/evidence"),
  F = require("../dist/folio"),
  V = require("../scripts/verify.cjs");
const reading = (test, answer) => ({ test, answer, revision: 1 });
const action = (
  s,
  action,
  rest = {},
  actor = action === "record" || action === "revise"
    ? "examiner"
    : action === "publish"
      ? "historian"
      : "curator",
) =>
  F.decide(
    s,
    { key: "k" + s.version, version: s.version, action, ...rest },
    actor,
  );
const study = () => action(F.opening(), "open");
const testCases = [
  [
    "list verifier and bitset engine agree",
    () =>
      assert.deepEqual(
        E.worldKeys().sort(),
        V.enumerate(E.collection).map((w) => w.key),
      ),
  ],
  ["opening has 32 worlds", () => assert.equal(E.analyse([]).total, 32)],
  ["16 denials", () => assert.equal(E.analyse([]).negative, 16)],
  ["16 affirmations", () => assert.equal(E.analyse([]).positive, 16)],
  [
    "4 transcription pairs",
    () => assert.equal(E.analyse([]).transcriptions, 4),
  ],
  ["256 opposing pairs", () => assert.equal(E.analyse([]).pairs, 256)],
  [
    "T4 yes reduces to eight",
    () => assert.equal(E.analyse([reading("T4", "yes")]).total, 8),
  ],
  [
    "T4 and T5 decisive",
    () =>
      assert.equal(
        E.analyse([reading("T4", "yes"), reading("T5", "no")]).verdict,
        "Affirmed",
      ),
  ],
  [
    "minimal proof T4 and T5",
    () =>
      assert.deepEqual(
        E.explain([reading("T4", "yes"), reading("T5", "no")]).smallest,
        ["T4", "T5"],
      ),
  ],
  [
    "before cannot cross rows",
    () =>
      assert.equal(
        E.holds([[{ id: "Q" }], [{ id: "N" }]], {
          kind: "before",
          a: "Q",
          b: "N",
        }),
        false,
      ),
  ],
  ["exterior unknown cannot join", () => assert.equal(E.join("?", "$"), false)],
  [
    "constant model cannot change count",
    () => assert.equal(E.analyse([], "constant").total, 32),
  ],
  [
    "constant physical denial weight",
    () =>
      assert.ok(Math.abs(E.analyse([], "constant").confidence - 0.5) < 1e-9),
  ],
  [
    "blank leaves population unchanged",
    () => assert.equal(E.analyse([reading("T4", "blank")]).total, 32),
  ],
  [
    "blank consumes N1 patch",
    () =>
      assert.ok(
        !E.remaining({ budget: 3, readings: [reading("T4", "blank")] }).some(
          (x) => x.id === "T2",
        ),
      ),
  ],
  [
    "pending consumes shared patch",
    () =>
      assert.ok(
        !E.remaining({ budget: 3, readings: [], pending: "T4" }).some(
          (x) => x.id === "T2",
        ),
      ),
  ],
  [
    "planner equal to independent exhaustive budget two",
    () => {
      const x = E.recommend({ budget: 2, readings: [] }).choices,
        y = V.decisionTree(V.enumerate(E.collection), E.collection.tests, 2);
      assert.deepEqual(
        x.map((t) => t.id),
        y.map((t) => t.id),
      );
      for (const a of x) {
        const b = y.find((v) => v.id === a.id);
        assert.equal(a.worst, b.worst);
        assert.ok(Math.abs(a.mean - b.mean) < 1e-9);
        assert.ok(Math.abs(a.cost - b.cost) < 1e-9);
      }
    },
  ],
  [
    "exact budget four preferred T6",
    () => assert.equal(E.recommend(F.opening()).preferred, "T6"),
  ],
  [
    "curator spends one credit",
    () => assert.equal(action(study(), "authorise", { test: "T4" }).budget, 3),
  ],
  [
    "examiner cannot open",
    () => assert.throws(() => action(F.opening(), "open", {}, "examiner")),
  ],
  [
    "bad action payload refused",
    () => assert.throws(() => action(F.opening(), "open", { answer: "yes" })),
  ],
  [
    "one pending action only",
    () =>
      assert.throws(() =>
        action(action(study(), "authorise", { test: "T4" }), "authorise", {
          test: "T5",
        }),
      ),
  ],
  [
    "incorrect inspection refused",
    () =>
      assert.throws(() =>
        action(action(study(), "authorise", { test: "T4" }), "record", {
          test: "T5",
          answer: "yes",
        }),
      ),
  ],
  [
    "one blank maximum",
    () => {
      let s = action(action(study(), "authorise", { test: "T4" }), "record", {
        test: "T4",
        answer: "blank",
      });
      s = action(s, "authorise", { test: "T5" });
      assert.throws(() => action(s, "record", { test: "T5", answer: "blank" }));
    },
  ],
  [
    "blank uncorrectable",
    () => {
      const s = action(action(study(), "authorise", { test: "T4" }), "record", {
        test: "T4",
        answer: "blank",
      });
      assert.throws(() =>
        action(s, "revise", { test: "T4", answer: "yes", reason: "retry" }),
      );
    },
  ],
  [
    "revision requires opposite answer",
    () => {
      const s = action(action(study(), "authorise", { test: "T4" }), "record", {
        test: "T4",
        answer: "yes",
      });
      assert.throws(() =>
        action(s, "revise", { test: "T4", answer: "yes", reason: "same" }),
      );
    },
  ],
  [
    "revision preserves budget",
    () => {
      const s = action(action(study(), "authorise", { test: "T4" }), "record", {
          test: "T4",
          answer: "yes",
        }),
        t = action(s, "revise", {
          test: "T4",
          answer: "no",
          reason: "correction",
        });
      assert.equal(t.budget, s.budget);
      assert.equal(t.readings[0].revision, 2);
    },
  ],
  [
    "published immutable",
    () =>
      assert.throws(() =>
        action(action(action(study(), "submit"), "publish"), "open"),
      ),
  ],
  [
    "Ash conflict and corrected result",
    () => {
      const answer = cp.execFileSync(
        process.execPath,
        [
          "-e",
          `const e=require('./dist/evidence');const r=(test,answer)=>({test,answer,revision:1});console.log(JSON.stringify([e.analyse([r('L1','yes'),r('L2','yes'),r('L3','no')]).verdict,e.analyse([r('L1','yes'),r('L2','yes'),r('L3','yes')]).verdict]))`,
        ],
        { encoding: "utf8", env: { ...process.env, COLLECTION: "ash" } },
      );
      assert.deepEqual(JSON.parse(answer), ["Conflict", "Affirmed"]);
    },
  ],
];
for (const [name, check] of testCases) test(name, check);
