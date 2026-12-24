// A late, older copy of a session must never replace a newer one in the log.
// Real routes and both stores; the GitHub store talks to an in-memory GitHub.
// Run: npm run test:guard
import { test, beforeEach, after } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import express from "express";
import type { AddressInfo } from "node:net";

const repo = mkdtempSync(path.join(tmpdir(), "llr-guard-"));
execFileSync("git", ["init", "-q"], { cwd: repo });
execFileSync("git", ["config", "user.email", "test@example.com"], { cwd: repo });
execFileSync("git", ["config", "user.name", "test"], { cwd: repo });
process.env.APP_SECRET = "";

const { registerRoutes } = await import("../server/routes");
const { GitHubApiPointOneStore, LocalGitPointOneStore } = await import("../server/lib/point-one-store");
const { StaleSessionError } = await import("../server/lib/session-version");

const app = express();
app.use(express.json());
const store = new LocalGitPointOneStore(repo);
const server = registerRoutes(app, () => store);
await new Promise<void>((r) => server.listen(0, r));
const base = `http://localhost:${(server.address() as AddressInfo).port}`;
after(() => { server.close(); rmSync(repo, { recursive: true, force: true }); });

let n = 0;
let name = "";
beforeEach(() => { name = `Guard ${++n}`; });
const at = (hhmm: string, day = 23) => `2026-12-${day}T${hhmm}:00.000Z`;
const session = (times: string[], extra: object = {}) => ({
  id: "s-1", theme: "full", name, performedDate: "2026-12-23",
  exercises: [{ id: "s-1-e1", name: "Row", sets: times.map((t, i) => ({ setNumber: i + 1, reps: 8, completed: true, loggedAt: t })) }],
  ...extra,
});
const file = () => path.join(repo, "point-one/workout/log", `2026-12-23-${name.toLowerCase().replace(" ", "-")}.json`);
const filedSets = () => JSON.parse(readFileSync(file(), "utf8")).exercises[0].sets.length;
const post = async (body: object) => {
  const res = await fetch(`${base}/api/session`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  return { status: res.status, body: await res.json() };
};

test("an older copy is refused and the newer file is untouched", async () => {
  assert.equal((await post(session([at("20:00"), at("20:05")], { sealed: "departure", departedAt: at("20:10") }))).status, 200);
  const before = readFileSync(file(), "utf8");
  const res = await post(session([at("20:00")], { sealed: "departure", departedAt: at("20:02") }));
  assert.equal(res.status, 409);
  assert.match(res.body.path, /2026-12-23-guard-1\.json$/);
  assert.equal(readFileSync(file(), "utf8"), before);
});

test("a stale copy that auto-seals the next morning is still older", async () => {
  await post(session([at("20:00"), at("20:05")], { sealed: "departure", departedAt: at("20:10") }));
  assert.equal((await post(session([at("20:00")], { sealed: "auto", departedAt: at("15:00", 24) }))).status, 409);
  assert.equal(filedSets(), 2);
});

test("a same-day amend that deletes sets still overwrites (D9)", async () => {
  await post(session([at("20:00"), at("20:05")], { sealed: "departure", departedAt: at("20:10") }));
  assert.equal((await post(session([at("20:00")], { sealed: "departure", departedAt: at("20:12") }))).status, 200);
  assert.equal(filedSets(), 1);
});

test("a retry of the same delivery succeeds", async () => {
  const body = session([at("20:00")], { sealed: "departure", departedAt: at("20:10") });
  assert.equal((await post(body)).status, 200);
  assert.equal((await post(body)).status, 200);
});

test("updatedAt decides when present, so an auto-sealed deletion is kept", async () => {
  await post(session([at("20:00"), at("20:05")], { sealed: "departure", departedAt: at("20:10"), updatedAt: at("20:10") }));
  assert.equal((await post(session([at("20:00")], { sealed: "auto", departedAt: at("15:00", 24), updatedAt: at("20:15") }))).status, 200);
  assert.equal(filedSets(), 1);
});

test("a retry does not undo Point One's own correction", async () => {
  const body = session([at("20:00")], { sealed: "departure", departedAt: at("20:10") });
  await post(body);
  writeFileSync(file(), JSON.stringify({ ...body, sealed: "chat", note: "fixed" }));
  assert.equal((await post(body)).status, 409);
});

test("an unreadable or undated file is replaced, as before", async () => {
  await post(session([]));
  assert.equal((await post(session([at("20:00")]))).status, 200);
  writeFileSync(file(), "not json");
  assert.equal((await post(session([at("20:00")]))).status, 200);
});

test("the GitHub store refuses the same way and never sends the write", async () => {
  const realFetch = globalThis.fetch;
  let filed: string | undefined;
  let puts = 0;
  process.env.GITHUB_TOKEN = "test";
  globalThis.fetch = (async (_url: string, init?: RequestInit) => {
    if (init?.method === "PUT") {
      const body = JSON.parse(String(init.body));
      assert.equal(body.sha, filed === undefined ? undefined : "sha-1");
      puts++;
      filed = body.content;
      return Response.json({});
    }
    return filed === undefined ? new Response("", { status: 404 }) : Response.json({ sha: "sha-1", content: filed });
  }) as typeof fetch;
  try {
    const store = new GitHubApiPointOneStore();
    const newer = session([at("20:00"), at("20:05")], { sealed: "departure", departedAt: at("20:10") });
    await store.writeSession(newer);
    await store.writeSession(newer);
    await assert.rejects(store.writeSession(session([at("20:00")], { sealed: "departure", departedAt: at("20:02") })), StaleSessionError);
    assert.equal(puts, 2);
  } finally {
    globalThis.fetch = realFetch;
  }
});
