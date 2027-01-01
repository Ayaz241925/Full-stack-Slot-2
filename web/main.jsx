import React, {
  createContext,
  useContext,
  useEffect,
  useState,
  useMemo,
  useRef,
} from "react";
import { createRoot } from "react-dom/client";
import {
  HashRouter,
  Routes,
  Route,
  NavLink,
  useLocation,
} from "react-router-dom";
import { configureStore, createSlice } from "@reduxjs/toolkit";
import { Provider, useDispatch, useSelector } from "react-redux";
import "bootstrap/dist/css/bootstrap.min.css";
import "./style.css";

const ui = createSlice({
  name: "workspace",
  initialState: { pinned: "", selected: "" },
  reducers: {
    pin: (s, a) => {
      s.pinned = a.payload;
    },
    select: (s, a) => {
      s.selected = a.payload;
    },
    clear: () => ({ pinned: "", selected: "" }),
  },
});
const store = configureStore({ reducer: ui.reducer });
const DeskContext = createContext(null),
  useDesk = () => useContext(DeskContext);
const roles = ["curator", "examiner", "historian"];
function param(k) {
  return new URL(window.location.href).searchParams.get(k);
}
function writeParams(p) {
  const url = new URL(window.location.href);
  Object.entries(p).forEach(([k, v]) =>
    v === null ? url.searchParams.delete(k) : url.searchParams.set(k, v),
  );
  window.history.replaceState({}, "", url);
}
const roleLabels = {
  curator: "Conservation · Curator",
  examiner: "Inspections · Examiner",
  historian: "Publication · Historian",
};
const percent = (n) => (n == null ? "—" : (n * 100).toFixed(1) + "%");
async function call(path, token, body) {
  const res = await fetch("/" + path, {
    method: body ? "POST" : "GET",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: "Bearer " + token } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const payload = await res.json();
  if (!res.ok) {
    const e = new Error(
      Array.isArray(payload.message)
        ? payload.message.join("; ")
        : payload.message || res.statusText,
    );
    e.status = res.status;
    throw e;
  }
  return payload;
}
function useArchive(session, id, onExpire) {
  const [current, setCurrent] = useState(null),
    [collection, setCollection] = useState(null),
    [err, setErr] = useState(""),
    [connected, setConnected] = useState("Loading");
  const generation = useRef(0);
  async function refresh() {
    const n = generation.current;
    try {
      const data = await call("api/folio/" + id, session.token);
      if (n !== generation.current) return;
      setCurrent((old) => (old && old.version > data.version ? old : data));
      setConnected("Live");
      setErr("");
    } catch (e) {
      if (e.status === 401) onExpire();
      else {
        setConnected("Disconnected");
        setErr(e.message);
      }
    }
  }
  useEffect(() => {
    generation.current++;
    setCurrent(null);
    setConnected("Loading");
    refresh();
    const t = setInterval(refresh, 4000);
    return () => clearInterval(t);
  }, [id, session.token]);
  useEffect(() => {
    call("api/collection", session.token)
      .then(setCollection)
      .catch((e) => {
        if (e.status === 401) onExpire();
        else setErr(e.message);
      });
  }, [session.token]);
  return { current, collection, err, connected, refresh, setCurrent, setErr };
}
function Login({ onLogin, expired }) {
  const [role, setRole] = useState("curator"),
    [password, setPassword] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  async function enter(ev) {
    ev.preventDefault();
    setBusy(true);
    try {
      onLogin(await call("login", "", { name: role, password }));
      setPassword("");
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="login-shell">
      <section className="login-story">
        <div className="brand-mark">
          P<span>25</span>
        </div>
        <small>ROYAL ARCHIVE • CASE 02</small>
        <h1>
          Two accounts.
          <br />
          One surviving word.
        </h1>
        <p>
          Reconstruct the Flood Depositions, examine evidence, and publish only
          what the documents establish.
        </p>
        <div className="story-card">
          <span>DAWN</span>
          <strong>At dawn, the queen did …</strong>
          <span>DUSK</span>
          <strong>At dusk, the warden did …</strong>
        </div>
      </section>
      <section className="login-form">
        <small>PALIMPSEST / EXAMINATION CONSOLE</small>
        <h2>Enter the archive</h2>
        <p>Choose your independent desk.</p>
        {expired && (
          <p className="notice error">
            Session expired. Sign in again to resume.
          </p>
        )}
        <form onSubmit={enter}>
          <label>
            Desk
            <select value={role} onChange={(e) => setRole(e.target.value)}>
              {roles.map((r) => (
                <option value={r} key={r}>
                  {roleLabels[r]}
                </option>
              ))}
            </select>
          </label>
          <label>
            Access password
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </label>
          <button className="primary" disabled={busy}>
            {busy ? "Signing in…" : "Sign in"}
          </button>
          {error && <p role="alert">{error}</p>}
        </form>
      </section>
    </main>
  );
}
const fact = (t) =>
  t.kind === "upper"
    ? t.a + " on Dawn"
    : t.kind === "turned"
      ? t.a + " reversed"
      : t.kind === "same"
        ? t.a + " shares row with " + t.b
        : t.a + " precedes " + t.b + " on same row";
function Metrics({ finding: f }) {
  return (
    <div className="stats-grid">
      <article>
        <small>FINDING</small>
        <strong className={"verdict " + f.verdict.toLowerCase()}>
          {f.verdict}
        </strong>
        <span>Document language only</span>
      </article>
      <article>
        <small>PHYSICAL ARRANGEMENTS</small>
        <strong>{f.total}</strong>
        <span>{f.transcriptions} sentence pairs</span>
      </article>
      <article>
        <small>DENIAL / AFFIRMATION</small>
        <strong>
          {f.negative} / {f.positive}
        </strong>
        <span>{f.pairs} opposing pairs</span>
      </article>
      <article>
        <small>RANKING MASS</small>
        <strong>{percent(f.confidence)}</strong>
        <span>Not a historical probability</span>
      </article>
    </div>
  );
}
function Proof({ f }) {
  const exp = f.explanation;
  return (
    <section className="panel proof">
      <h3>Evidence certificate</h3>
      <p>
        {f.verdict === "Disputed"
          ? "Opposite readings survive. Compare their physical assignments."
          : f.verdict === "Conflict"
            ? "No reconstruction survives the active readings. The archive keeps the contradictory evidence."
            : "All surviving physical assignments support this finding."}
      </p>
      {exp?.smallest && (
        <p>
          <strong>Minimum evidence:</strong>{" "}
          {exp.smallest.join(", ") || "opening collection alone"}
        </p>
      )}
      {exp?.withdraw && (
        <p>
          <strong>Minimum withdrawal:</strong> {exp.withdraw.join(", ")}
        </p>
      )}
      <details>
        <summary>Proof of minimum size</summary>
        {exp?.examined.map((x, i) => (
          <p key={i}>
            {x.kind}, subset size {x.size}: {x.tested} examined
          </p>
        ))}
      </details>
    </section>
  );
}
function Strips({ names, label, collection, onPick, selected, comparison }) {
  return (
    <div className="strip-group">
      <small>{label}</small>
      <div className="strip-flow">
        {names.map((code, i) => {
          const strip = collection.fragments.find(
              (s) => s.id === code.slice(0, -1),
            ),
            turned = code.endsWith("-"),
            marks = turned
              ? strip.marks.split("").reverse().join("")
              : strip.marks;
          const changed = comparison && comparison[i] !== code;
          return (
            <button
              key={i}
              className={
                "strip" +
                (changed ? " changed" : "") +
                (selected === i ? " selected" : "")
              }
              onClick={() => onPick?.(i, strip, code)}
              aria-pressed={selected === i}
              aria-label={
                strip.id +
                (turned ? " reversed" : " photographed") +
                ", " +
                strip.words +
                (changed ? ", changed position" : "")
              }
            >
              <span>
                {code}
                <b>
                  {marks[0]} | {marks[1]}
                </b>
              </span>
              <strong>{strip.words}</strong>
              {changed && <em>Changed</em>}
            </button>
          );
        })}
      </div>
    </div>
  );
}
function Reading({ keyValue, compare }) {
  const { collection, request, current, at } = useDesk();
  const [w, setW] = useState(null),
    [focus, setFocus] = useState(null);
  useEffect(() => {
    if (keyValue)
      request("check" + (at === null ? "" : "?at=" + at), { key: keyValue })
        .then(setW)
        .catch(() => setW(null));
    else setW(null);
  }, [keyValue, current.version, at]);
  if (!w) return <p>Choose a physical reconstruction.</p>;
  return (
    <div className="reading">
      <div className="card-label">
        {w.denied ? "DENIAL" : "AFFIRMATION"} · score {w.score.toFixed(4)}
        <span>{w.rejected.length} disputed boxes</span>
      </div>
      {w.names.map((row, i) => (
        <div key={i}>
          <Strips
            names={row}
            label={i ? "DUSK" : "DAWN"}
            collection={collection}
            comparison={compare?.split("/")[i]?.split(".")}
            onPick={(_, strip, code) => setFocus({ strip, code })}
          />
          <p className="transcript">{w.lines[i]}</p>
        </div>
      ))}
      {focus && (
        <aside className="focus-detail">
          <strong>
            {focus.code} · {focus.strip.words}
          </strong>{" "}
          | columns {focus.strip.slots.join(", ")} | photographed marks{" "}
          {focus.strip.marks} | {focus.strip.turn ? "reversible" : "locked"}
        </aside>
      )}
      <details>
        <summary>Inspect seam probabilities and disputed cards</summary>
        <div className="scroll-table">
          <table>
            <thead>
              <tr>
                <th>Seam</th>
                <th>Ink</th>
                <th>Fibres</th>
                <th>Gap</th>
                <th>p join</th>
              </tr>
            </thead>
            <tbody>
              {w.seams.map((e) => (
                <tr key={e.from}>
                  <td>
                    {e.from} → {e.to}
                  </td>
                  <td>{e.ink}</td>
                  <td>{e.fibres}</td>
                  <td>{e.gap}</td>
                  <td>{percent(e.p)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {w.disagreements?.map((d, i) => (
          <p key={i}>
            {d.box} · {fact(d)} · recorded {d.yes ? "yes" : "no"}
          </p>
        ))}
      </details>
    </div>
  );
}
function Workshop({ initial }) {
  const { collection, request, at } = useDesk();
  const [tiles, setTiles] = useState([]),
    [chosen, select] = useState(null),
    [feedback, report] = useState("");
  useEffect(() => {
    setTiles(initial ? initial.split("/").flatMap((r) => r.split(".")) : []);
    select(null);
    report("");
  }, [initial]);
  if (!tiles.length) return null;
  const n = collection.length,
    k = [tiles.slice(0, n).join("."), tiles.slice(n).join(".")].join("/");
  function swap(i) {
    if (chosen === null) {
      select(i);
      return;
    }
    setTiles((old) => {
      const x = [...old];
      [x[chosen], x[i]] = [x[i], x[chosen]];
      return x;
    });
    select(null);
  }
  const movable =
    chosen !== null &&
    collection.fragments.find((f) => f.id === tiles[chosen].slice(0, -1))?.turn;
  return (
    <section className="panel">
      <h3>Private workbench</h3>
      <p>
        Select two strips to exchange. Reversal is enabled only for a selected
        movable strip.
      </p>
      {[0, 1].map((r) => (
        <Strips
          key={r}
          names={tiles.slice(r * n, (r + 1) * n)}
          label={r ? "DUSK" : "DAWN"}
          collection={collection}
          selected={
            chosen !== null && Math.floor(chosen / n) === r ? chosen % n : null
          }
          onPick={(i) => swap(r * n + i)}
        />
      ))}
      <div className="actions">
        <button
          disabled={!movable}
          onClick={() =>
            setTiles((old) =>
              old.map((t, i) =>
                i === chosen
                  ? t.slice(0, -1) + (t.endsWith("+") ? "-" : "+")
                  : t,
              ),
            )
          }
        >
          Reverse selected
        </button>
        <button
          className="primary"
          onClick={async () => {
            try {
              const result = await request(
                "check" + (at === null ? "" : "?at=" + at),
                { key: k },
              );
              report(
                result
                  ? "Admissible reconstruction"
                  : "Rejected by physical constraints or active evidence; your draft is kept.",
              );
            } catch (e) {
              report(e.message);
            }
          }}
        >
          Verify arrangement
        </button>
        <button
          onClick={() => {
            setTiles(initial.split("/").flatMap((r) => r.split(".")));
            select(null);
            report("");
          }}
        >
          Reset
        </button>
      </div>
      <p className="mono">{k}</p>
      <p role="status">{feedback}</p>
    </section>
  );
}
function ReadingDesk() {
  const { current, collection, request, at } = useDesk(),
    f = current.finding;
  const [choice, setChoice] = useState(""),
    [constant, setConstant] = useState(null),
    pinned = useSelector((s) => s.pinned),
    dispatch = useDispatch();
  useEffect(() => {
    setChoice("");
    setConstant(null);
  }, [current.version, at]);
  const keys = [
      ...new Set(
        [...f.candidates.map((c) => c.key), f.contrast].filter(Boolean),
      ),
    ],
    key = keys.includes(choice) ? choice : keys[0];
  return (
    <>
      <Metrics finding={f} />
      <div className="section-heading">
        <h2>Reading table</h2>
        <button
          onClick={async () =>
            setConstant(
              await request(
                "analysis?ranking=constant" + (at === null ? "" : "&at=" + at),
              ),
            )
          }
        >
          Compare constant model
        </button>
      </div>
      {constant && (
        <div className="notice">
          Constant model: {constant.verdict} · {percent(constant.confidence)}{" "}
          denial weighting · {constant.total} physical arrangements
        </div>
      )}
      <div className="reading-layout">
        <div>
          <section className="panel">
            <label>
              Ranked candidate
              <select
                value={key || ""}
                onChange={(e) => setChoice(e.target.value)}
              >
                {keys.map((k, i) => (
                  <option key={k} value={k}>
                    #{i + 1} • {k}
                  </option>
                ))}
              </select>
            </label>
            <Reading keyValue={key} compare={pinned} />
            <div className="actions">
              <button
                onClick={() => dispatch(ui.actions.pin(key))}
                disabled={!key}
              >
                Pin this reading
              </button>
              <button
                onClick={() => setChoice(f.contrast)}
                disabled={!f.contrast}
              >
                Opposing witness
              </button>
            </div>
            {pinned && pinned !== key && (
              <>
                <h4>Pinned comparison</h4>
                <Reading keyValue={pinned} compare={key} />
              </>
            )}
          </section>
          <Workshop initial={key} />
        </div>
        <aside>
          <Proof f={f} />
          <section className="panel">
            <h3>Fragment catalogue</h3>
            <div className="catalogue">
              {collection.fragments.map((s) => (
                <div key={s.id}>
                  <b>
                    {s.id} · {s.marks}
                  </b>
                  <span>{s.words}</span>
                  <small>
                    columns {s.slots.join(", ")} {s.turn ? "↻" : ""}
                  </small>
                </div>
              ))}
            </div>
          </section>
          <section className="panel">
            <h3>Legacy cards</h3>
            {collection.cards.map((c, i) => (
              <p key={i}>
                <b>{c.box}</b> · {fact(c)}: {c.yes ? "yes" : "no"}
              </p>
            ))}
          </section>
        </aside>
      </div>
    </>
  );
}
function InspectionDesk() {
  const { current: s, collection, role, request, send, at, busy } = useDesk();
  const [plan, setPlan] = useState(null);
  useEffect(() => {
    if (s.phase === "Study")
      request("plan" + (at === null ? "" : "?at=" + at))
        .then(setPlan)
        .catch(() => setPlan(null));
    else setPlan(null);
  }, [s.version, at]);
  const live = at === null;
  return (
    <>
      <Metrics finding={s.finding} />
      <div className="section-heading">
        <h2>Conservation laboratory</h2>
        <div className="actions">
          {live && role === "curator" && s.phase === "Sealed" && (
            <button
              className="primary"
              disabled={busy}
              onClick={() => send({ action: "open" })}
            >
              Open folio
            </button>
          )}
          {live && role === "curator" && s.phase === "Study" && (
            <button
              className="primary"
              disabled={busy}
              onClick={() => send({ action: "submit" })}
            >
              Submit for review
            </button>
          )}
          {live && role === "historian" && s.phase === "Review" && (
            <button
              className="primary"
              disabled={busy}
              onClick={() => send({ action: "publish" })}
            >
              Publish finding
            </button>
          )}
        </div>
      </div>
      <div className="reading-layout">
        <div>
          <section className="panel">
            <div className="budget-line">
              <b>{s.budget} credits available</b>
              <span>{s.usedPatches?.length ?? 0} patches consumed</span>
            </div>
            {s.pending && (
              <div className="notice pending">
                <h3>Pending inspection: {s.pending}</h3>
                {live && role === "examiner" && (
                  <div className="actions">
                    {["yes", "no", "blank"].map((answer) => (
                      <button
                        key={answer}
                        disabled={
                          busy ||
                          (answer === "blank" &&
                            s.readings.some((r) => r.answer === "blank"))
                        }
                        onClick={() =>
                          send({ action: "record", test: s.pending, answer })
                        }
                      >
                        Record {answer}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
            <div className="inspection-list">
              {collection.tests.map((t) => {
                const reading = s.readings.find((r) => r.test === t.id),
                  available = s.available.includes(t.id);
                return (
                  <article key={t.id}>
                    <div>
                      <b>
                        {t.id} • {fact(t)}
                      </b>
                      <small>
                        PATCH {t.patches.join(" / ")} · {t.cost} credit
                        {t.cost === 1 ? "" : "s"}
                      </small>
                    </div>
                    <span className={reading ? "tag done" : "tag"}>
                      {reading
                        ? reading.answer
                        : s.pending === t.id
                          ? "pending"
                          : available
                            ? "available"
                            : "unavailable"}
                    </span>
                    {live && role === "curator" && available && (
                      <button
                        className="primary"
                        disabled={busy}
                        onClick={() =>
                          send({ action: "authorise", test: t.id })
                        }
                      >
                        Authorise {t.id}
                      </button>
                    )}
                  </article>
                );
              })}
            </div>
            {live &&
              role === "examiner" &&
              s.phase === "Study" &&
              s.readings.some((r) => r.answer !== "blank") && (
                <form
                  className="revision"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const d = new FormData(e.target);
                    send({ action: "revise", ...Object.fromEntries(d) });
                  }}
                >
                  <h3>Correct transcript</h3>
                  <label>
                    Reading
                    <select name="test">
                      {s.readings
                        .filter((r) => r.answer !== "blank")
                        .map((r) => (
                          <option key={r.test}>{r.test}</option>
                        ))}
                    </select>
                  </label>
                  <label>
                    New answer
                    <select name="answer">
                      <option>yes</option>
                      <option>no</option>
                    </select>
                  </label>
                  <label>
                    Reason
                    <input name="reason" required />
                  </label>
                  <button disabled={busy}>Record correction</button>
                </form>
              )}
          </section>
        </div>
        <aside>
          <section className="panel">
            <h3>Inspection decision tree</h3>
            {plan ? (
              <>
                <div className="decision-card">
                  <small>OPTIMAL NEXT DECISION</small>
                  <strong>{plan.preferred}</strong>
                  <span>
                    {plan.states} distinct states · {plan.elapsedMs?.toFixed(2)}{" "}
                    ms
                  </span>
                </div>
                {plan.choices.map((t) => (
                  <details key={t.id}>
                    <summary>
                      {t.id} · {t.worst} worst pairs
                    </summary>
                    <p>
                      Expected pairs {t.mean.toFixed(4)} · expected cost{" "}
                      {t.cost.toFixed(3)}
                    </p>
                    {t.branches.map((b) => (
                      <details key={b.answer}>
                        <summary>
                          {b.answer} / {percent(b.probability)} / next {b.next}
                        </summary>
                        <p>
                          {b.size} physical arrangements; worst terminal pairs{" "}
                          {b.pairs}
                        </p>
                        {b.children?.map((c) => (
                          <p key={c.id}>
                            {c.id}: {c.worst} / {c.mean.toFixed(3)} /{" "}
                            {c.cost.toFixed(3)}
                          </p>
                        ))}
                      </details>
                    ))}
                  </details>
                ))}
              </>
            ) : (
              <p>Open a live study to see the decision tree.</p>
            )}
          </section>
          <Proof f={s.finding} />
        </aside>
      </div>
    </>
  );
}
function LedgerDesk() {
  const { current: s, collection, id, request, at, setAt } = useDesk();
  const [events, setEvents] = useState([]),
    [preview, setPreview] = useState(null);
  useEffect(() => {
    request("events")
      .then(setEvents)
      .catch(() => {});
    setPreview(null);
  }, [s.version, at, id]);
  return (
    <>
      <Metrics finding={s.finding} />
      <div className="section-heading">
        <h2>Archival ledger • v{s.version}</h2>
        <div className="actions">
          <button onClick={() => setAt(null)}>Return to live</button>
          <button onClick={() => window.print()}>Print finding</button>
          <a
            className="button-link"
            download={id + ".json"}
            href={
              "data:application/json;charset=utf-8," +
              encodeURIComponent(
                JSON.stringify({ folio: id, collection, events }, null, 2),
              )
            }
          >
            Export evidence
          </a>
        </div>
      </div>
      {s.phase === "Published" && (
        <section className="panel museum">
          <small>MUSEUM LABEL</small>
          <h3>{s.finding.verdict}</h3>
          <p>
            {s.finding.verdict === "Disputed"
              ? "Opposite readings remain admissible."
              : s.finding.verdict === "Conflict"
                ? "Recorded readings conflict with the archive."
                : "Every surviving arrangement supports the " +
                  s.finding.verdict.toLowerCase() +
                  " finding."}{" "}
            {s.finding.explanation?.smallest?.length
              ? "Minimum evidence: " +
                s.finding.explanation.smallest.join(", ") +
                "."
              : ""}{" "}
            This concerns the words in the documents, not the historical conduct
            of the queen.
          </p>
        </section>
      )}
      <div className="reading-layout">
        <section className="panel">
          <h3>Accepted journal</h3>
          <button onClick={() => setAt(0)}>v0 — opening</button>
          <div className="timeline">
            {events.map((e) => (
              <article key={e.seq}>
                <button onClick={() => setAt(e.version)}>v{e.version}</button>
                <div>
                  <b>
                    {e.actor} · {e.command.action}
                  </b>
                  <small>
                    {e.command.test || ""} {e.command.answer || ""}{" "}
                    {e.command.reason || ""}
                  </small>
                </div>
                <time>{e.at?.slice(11, 19)}</time>
              </article>
            ))}
          </div>
        </section>
        <aside>
          <Proof f={s.finding} />
          <section className="panel">
            <h3>Readings in selected version</h3>
            {s.readings.map((r) => (
              <div key={r.test} className="reading-history">
                <b>
                  {r.test}: {r.answer} · revision {r.revision}
                </b>
                <button
                  onClick={async () =>
                    setPreview(
                      await request(
                        "analysis?at=" + s.version + "&omit=" + r.test,
                      ),
                    )
                  }
                >
                  Preview without {r.test}
                </button>
              </div>
            ))}
            {preview && (
              <>
                <h4>Counterfactual only</h4>
                <Metrics finding={preview} />
              </>
            )}
          </section>
        </aside>
      </div>
    </>
  );
}
function Workspace({ session, logout }) {
  const [id, setId] = useState(param("folio") || "archive"),
    [draft, setDraft] = useState(id),
    [at, setAtState] = useState(
      param("at") === null ? null : Number(param("at")),
    ),
    [past, setPast] = useState(null),
    [busy, setBusy] = useState(false),
    [notice, setNotice] = useState("");
  const route = useLocation(),
    dispatch = useDispatch();
  const api = useArchive(session, id, () => logout(true));
  const request = (suffix, body) => {
    const path = "api/folio/" + id + (suffix ? "/" + suffix : "");
    return call(path, session.token, body);
  };
  const active = at === null ? api.current : past;
  function setAt(v) {
    setAtState(v);
    writeParams({ folio: id, at: v });
    setPast(null);
  }
  useEffect(() => {
    if (at !== null)
      call("api/folio/" + id + "?at=" + at, session.token)
        .then(setPast)
        .catch((e) => setNotice(e.message));
  }, [id, at]);
  async function send(body) {
    if (!api.current || at !== null || busy) return;
    setBusy(true);
    setNotice("");
    try {
      const result = await request("", {
        ...body,
        version: api.current.version,
        key: crypto.randomUUID(),
      });
      api.setCurrent(result);
      setNotice("Accepted · version " + result.version);
    } catch (e) {
      setNotice("Rejected: " + e.message);
      if (e.status === 401) logout(true);
    } finally {
      setBusy(false);
    }
  }
  function open(e) {
    e.preventDefault();
    setId(draft);
    setAtState(null);
    writeParams({ folio: draft, at: null });
    dispatch(ui.actions.clear());
    setNotice("");
  }
  return (
    <div className="archive-shell">
      <aside className="sidebar">
        <div className="side-brand">
          <span>P</span>
          <div>
            <b>PALIMPSEST</b>
            <small>ROYAL ARCHIVE</small>
          </div>
        </div>
        <p className="side-role">{roleLabels[session.role]}</p>
        <nav>
          <NavLink to="/">Reading table</NavLink>
          <NavLink to="/inspections">Conservation</NavLink>
          <NavLink to="/ledger">Journal</NavLink>
        </nav>
        <div className="side-footer">
          <small>LIVE EVIDENCE · v{api.current?.version ?? "—"}</small>
          <button onClick={() => logout(false)}>Sign out</button>
        </div>
      </aside>
      <main className="main-area">
        <header>
          <div>
            <small>COLLECTION / {api.collection?.name || "Loading"}</small>
            <h1>
              {route.pathname === "/inspections"
                ? "Conservation"
                : route.pathname === "/ledger"
                  ? "Journal"
                  : "Reading desk"}
            </h1>
          </div>
          <div className="header-tools">
            <span
              className={"connection " + (api.connected === "Live" ? "ok" : "")}
            >
              {api.connected}
            </span>
            <form onSubmit={open}>
              <label className="sr-only">Folio</label>
              <input
                aria-label="Folio"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                pattern="[a-z0-9-]{1,40}"
                required
              />
              <button>Load</button>
            </form>
          </div>
        </header>
        {active && (
          <div className="state-bar">
            <b>{id}</b> · {active.phase} · v{active.version} · {active.budget}{" "}
            credits{" "}
            {at !== null && (
              <span className="tag pending">
                Historical read-only{" "}
                <button onClick={() => setAt(null)}>Live</button>
              </span>
            )}
          </div>
        )}
        {(api.err || notice) && (
          <p className="notice" role="status">
            {api.err || notice} <button onClick={api.refresh}>Refresh</button>
          </p>
        )}
        {active && api.collection ? (
          <DeskContext.Provider
            value={{
              collection: api.collection,
              current: active,
              id,
              request,
              send,
              role: session.role,
              at,
              setAt,
              busy,
            }}
          >
            <Routes key={id}>
              <Route path="/" element={<ReadingDesk />} />
              <Route path="/inspections" element={<InspectionDesk />} />
              <Route path="/ledger" element={<LedgerDesk />} />
            </Routes>
          </DeskContext.Provider>
        ) : (
          <p className="panel">Loading archive…</p>
        )}
      </main>
    </div>
  );
}
function App() {
  const [session, setSession] = useState(() => {
      try {
        return JSON.parse(sessionStorage.getItem("archive-session"));
      } catch {
        return null;
      }
    }),
    [expired, setExpired] = useState(false);
  function login(info) {
    sessionStorage.setItem("archive-session", JSON.stringify(info));
    setSession(info);
    setExpired(false);
  }
  function logout(value) {
    sessionStorage.removeItem("archive-session");
    store.dispatch(ui.actions.clear());
    setExpired(value);
    setSession(null);
  }
  return session ? (
    <Workspace session={session} logout={logout} />
  ) : (
    <Login onLogin={login} expired={expired} />
  );
}
createRoot(document.getElementById("root")).render(
  <Provider store={store}>
    <HashRouter>
      <App />
    </HashRouter>
  </Provider>,
);
