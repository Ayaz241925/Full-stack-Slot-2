const os = require("node:os"),
  { login, request } = require("./rehearsal.cjs");
(async () => {
  const curator = await login("curator"),
    reader = await login("historian"),
    prefix = "ayaz-load-" + Date.now(),
    readTimes = [],
    writeTimes = [],
    failure = [];
  for (let i = 0; i < 100; i++)
    await request("api/folio/" + prefix + "-shared", reader);
  const begin = performance.now();
  await Promise.all(
    Array.from({ length: 20 }, (_, client) =>
      (async () => {
        for (let i = 0; i < 50; i++) {
          const write = i % 10 === 0,
            id = prefix + "-" + client + "-" + i,
            start = performance.now();
          try {
            await request(
              "api/folio/" + (write ? id : prefix + "-shared"),
              write ? curator : reader,
              write
                ? {
                    key: "open-" + client + "-" + i,
                    version: 0,
                    action: "open",
                  }
                : undefined,
            );
            (write ? writeTimes : readTimes).push(performance.now() - start);
          } catch (e) {
            failure.push({ id, error: e.message });
          }
        }
      })(),
    ),
  );
  const elapsed = performance.now() - begin,
    summary = (a) => {
      a.sort((a, b) => a - b);
      return {
        n: a.length,
        p50: a[Math.ceil(0.5 * a.length) - 1],
        p95: a[Math.ceil(0.95 * a.length) - 1],
      };
    };
  let reconciliation = 0;
  for (let c = 0; c < 20; c++)
    for (let i = 0; i < 50; i += 10) {
      const events = await request(
        "api/folio/" + prefix + "-" + c + "-" + i + "/events",
        reader,
      );
      if (events.length === 1 && events[0].key === "open-" + c + "-" + i)
        reconciliation++;
    }
  console.log(
    JSON.stringify(
      {
        hardware: {
          cpu: os.cpus()[0]?.model,
          cores: os.cpus().length,
          ram: os.totalmem(),
        },
        operations: 1000,
        clients: 20,
        warmup: 100,
        read: summary(readTimes),
        write: summary(writeTimes),
        throughput: 1000 / (elapsed / 1000),
        elapsedMs: elapsed,
        failures: failure,
        reconciledDecisions: reconciliation,
      },
      null,
      2,
    ),
  );
  if (failure.length || reconciliation !== 100) process.exitCode = 1;
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
