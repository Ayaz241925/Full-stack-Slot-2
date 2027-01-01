const assert = require("node:assert/strict");
const { login, field } = require("./rehearsal.cjs");
const base = process.env.BASE_URL || "http://127.0.0.1:3000";
const api = async (url, token, command) => {
  const response = await fetch(base + "/" + url, {
    method: command ? "POST" : "GET",
    headers: {
      Authorization: "Bearer " + token,
      "Content-Type": "application/json",
    },
    body: command ? JSON.stringify(command) : undefined,
  });
  return [response.status, await response.json()];
};
(async () => {
  const curator = await login("curator"),
    examiner = await login("examiner"),
    historian = await login("historian"),
    path = "api/folio/ayaz-test-" + Date.now();
  const passed = [];
  const check = (title, a, b) => {
    assert.deepEqual(a, b, title);
    passed.push(title);
  };
  check("missing token denied", (await api(path, ""))[0], 401);
  check(
    "examiner cannot open",
    (await api(path, examiner, { key: "role", version: 0, action: "open" }))[0],
    403,
  );
  check(
    "unknown field rejected",
    (
      await api(path, curator, {
        key: "field",
        version: 0,
        action: "open",
        invalid: 3,
      })
    )[0],
    400,
  );
  const open = { key: "open", version: 0, action: "open" };
  check("open v1", (await api(path, curator, open))[1].version, 1);
  check(
    "authorise v2",
    (
      await api(path, curator, {
        key: "t4",
        version: 1,
        action: "authorise",
        test: "T4",
      })
    )[1].phase,
    "Pending",
  );
  check(
    "record v3",
    (
      await api(path, examiner, {
        key: "read",
        version: 2,
        action: "record",
        test: "T4",
        answer: "yes",
      })
    )[1].version,
    3,
  );
  check(
    "retry returns original state",
    (await api(path, curator, open))[1].version,
    1,
  );
  check(
    "reused key meaning changed",
    (await api(path, curator, { ...open, version: 3 }))[0],
    409,
  );
  check(
    "historical pending",
    (await api(path + "?at=2", historian))[1].phase,
    "Pending",
  );
  check(
    "live protected from historical",
    (await api(path, historian))[1].version,
    3,
  );
  check(
    "unavailable version refused",
    (await api(path + "?at=100", historian))[0],
    400,
  );
  const racePath = "api/folio/ayaz-race-" + Date.now(),
    both = await Promise.all([
      api(racePath, curator, { key: "a", version: 0, action: "open" }),
      api(racePath, curator, { key: "b", version: 0, action: "open" }),
    ]);
  check(
    "only one concurrent command accepted",
    both.map((v) => v[0]).sort((a, b) => a - b),
    [201, 409],
  );
  check(
    "journal has single event",
    (await api(racePath + "/events", historian))[1].length,
    1,
  );
  const journal = await field(
    require("../data/hearing.json"),
    "ayaz-hearing-" + Date.now(),
  );
  check("hearing published", journal.at(-1).snapshot.phase, "Published");
  check("seven decisions", journal.length, 7);
  console.log(
    JSON.stringify({ passed: passed.length, checks: passed }, null, 2),
  );
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
