# Point One — fitness frontend

This branch (`point-one-fitness-frontend`) repurposes LLR as the **thin fitness frontend for Point One**. The standalone "brain" (AI coach, Supabase auth + program library, in-app AI generation) has been stripped; the app is now a local-first gym logger whose program comes from — and whose logged sessions go back to — the Point One git repo. Design spec: `…/Point One/workspace/point-one-workout.md` § Frontend.

## Run (local dev)

```bash
PORT=5051 \
POINT_ONE_REPO="/Users/law/Documents/Claude Cowork/Point One" \
npm run dev
```

- Open `http://localhost:5051` on the Mac, or `http://<mac-LAN-ip>:5051` from your phone on the same wifi (add to iOS home screen for the PWA feel).
- `APP_SECRET` is **optional**: unset → no gate (local dev); set (e.g. `APP_SECRET=somecode`) → the app requires that code once per device and sends it as `x-app-secret`. Use it when exposing the app on the public internet.
- macOS reserves port 5000 — use 5051 (or any free port).

## The git seam (how it talks to Point One)

Canonical data is **JSON in the Point One git repo**. Two endpoints, plus a read-only `GET /api/pt` for the PT sheet (`server/routes.ts` + `server/lib/point-one-store.ts`):

- `GET /api/program` → reads `point-one/workout/program.json` (the current "program on tap" — themed sessions to pull from).
- `POST /api/session` → writes the hydrated session to `point-one/workout/log/<YYYY-MM-DD>-<slug>.json` and `git commit`s that one file. **Append-only** — never overwrites the program or another session.

The store is behind an interface (`PointOneStore`). `LocalGitPointOneStore` (fs + `git`) is used for local dev. For remote deploy, implement `GitHubApiPointOneStore` (read via GET contents, write via PUT contents — commits in one call) and swap the one constructor line; routes don't change.

## The seam contract (schema 2 — program-on-tap)

Settled in `…/Point One/workspace/point-one-workout-v2.md` (decisions D1–D16); the brain's half lives in `…/Point One/skills/workout-plan.md`. The model: **the seam is a conversation with a trainer, not a data sync.** A logged session is a message to the brain; a regenerated program is the reply. Delivery states everyone understands: **saved → delivered → ingested**.

### The program envelope (`program.json`)

A single JSON object (the `Week[]` array shape is retired):

```json
{
  "schema": 2,
  "generation": 3,                  // monotonic; ALL client freshness keys off this
  "generatedAt": "ISO timestamp",
  "basedOn": ["2026-06-08-upper-volume-lighter.json"],  // log files ingested INTO this generation
  "changelog": "one coach-voiced line: what changed and why (last → try)",
  "block": { "focus": "Accumulation", "startedOn": "2026-06-08", "note": "…" },
  "queue": [ /* PrescribedSession, ordered; first of a theme = next on tap */ ],
  "history": [ /* PerformedSession — ingested records, embedded for history display */ ]
}
```

`PrescribedSession`: `{ id, theme, name, plannedDate?, warmup?, notes?, exercises: [{ id, name, groupLabel?, warmupSets, workingSets, reps, targetLoad, restSeconds, notes?, sets: [] }] }`.
`PerformedSession`: the prescription fields plus `performedDate`, `startedAt?`, `departedAt?`, `sealed?` (`"departure" | "auto" | "chat"`), `note?`, and `exercises[].sets` filled with what was logged.

**Session notes format.** `PrescribedSession.notes` renders collapsed by default (title + first line as teaser; tap to expand, open state kept per session in `localStorage` key `llr_notes_open:<sessionId>`). Expanded: blank lines split sections, a line that is only `**Label**` is a heading, `- ` lines are bullets, inline `**bold**` is bold; all as text nodes, no HTML. Plain one-paragraph notes still work (teaser = first sentence). Brain side: `skills/workout-plan.md` § Session notes format.

**Warm-up links.** A `warmup` line may contain in-app links written `[label](/path)`; only app-relative targets (starting with `/`) render as links, anything else stays literal text. `/pt` is the PT page: it renders `point-one/workout/pt-home-program.md`, read through `GET /api/pt` (gated like `/api/program`; the store reads it from the same repo/branch as the program). PT warm-up lines link there, e.g. `[PT wall slides](/pt) 2×10, 5 s holds`. Links work only in `warmup`, not in `notes`.

### The rules both sides hold

- **Absolute IDs.** Session IDs (`s-<YYYY-MM-DD>-<slug>`, e.g. `s-2026-06-09-lower-heavy`) are minted by the brain and **opaque to the client** — routing tokens only, never parsed for position. An ID refers to one prescription forever; a revised prescription arrives under a new ID. Exercise IDs are `<sessionId>-e<n>`.
- **Truth transfers at ingestion** (D2). Actuals are device-truth from the first logged set until the brain ingests them; the brain never touches un-ingested local state and owns everything not yet started. Once a session's log filename appears in `basedOn`, git is truth — the client replaces its local copy with the `history` record on pull. Merge is conflict-free by construction; there is no conflict UI.
- **A new generation waits for the session** (D1, "auto-apply when safe"). While he's on a queued session, or has an unsealed record with logged sets, the client keeps its current program and applies the latest one once he finishes or leaves. A device with no program always hydrates (D13). `npm run test:e2e` covers this in a real browser against a throwaway repo.
- **`performedDate`, stamped local** (D8). The client stamps the **America/Los_Angeles calendar date of the first logged set**. The log filename is `<performedDate>-<slug>.json` — never a UTC slice of a completion timestamp. The server honors a client-supplied `performedDate`.
- **Departure, not completion** (D6/D7). A session record is a journal of what happened. Logged sets are facts; unlogged sets are absence (no per-set resolution); `skipped: true` on an exercise is the explicit one-tap signal; trailing unlogged work reads as truncation. "Done for today" seals with an optional one-line `note`; a session with logged sets that idles past end of its local calendar day self-seals (`sealed: "auto"`) and delivers on next open.
- **A departed session is consumed** (D10). Next pull of that theme serves the theme's next queued session. Whether truncated work folds forward is the brain's coaching call.
- **Same-day amends on device; later corrections via chat** (D9). Re-delivery on the same `performedDate` overwrites the same file, unless the filed copy is newer: then the API answers 409 and leaves it alone. A copy's age is its `updatedAt` if it has one, otherwise the later of its last `loggedAt` and its `departedAt` (ignored on `auto` seals); a tie also loses to a file Point One corrected (`sealed: "chat"`). After that day, corrections go through the brain (it amends the log in git; the device picks it up on pull).
- **Eager delivery; the outbox is the failure path** (D11). localStorage is a cache of truth already in git, not the journal of record (iOS Safari can evict it). Deliver on seal/departure; retry on open/focus/online. Duplicate guard: session id + `performedDate`.
- **Honest tempo** (D12). The brain is async. "Delivered ✓ — Point One picks this up on its next pass" is true; a syncing spinner is not.
- **No sample fallback** (D13). A fresh device hydrates from the seam or fails visibly. Never a fictional program persisted as truth.
- **Slug rule** (shared): lowercase, alphanumerics and dashes, runs of other chars collapse to one dash, trimmed (`server/lib/point-one-store.ts` `slugify`).

## Exercise art (avatar slideshows)

The expanded exercise card shows a swipeable 2–4 frame slideshow (Start → Middle → End) of his pixel avatar doing the movement. Art is keyed by **exercise name**, not by program data: `program.json` is unchanged, and the brain never writes art fields. An exercise with no art renders exactly as before (no image, no placeholder).

- **Registry** `shared/exercise-art.json` (generated, bundled into the client): `{ basePath: "/exercise-art", exercises: [{ key, label, aliases[], frames: [{ file, caption }] }] }`. Source of truth for keys/labels/aliases/prompt text is `exercise-art/specs.json`; `compose.py` rebuilds the registry from specs plus whatever frames exist on disk.
- **Frames** `client/public/exercise-art/<key>/<n>.png` (480×400, cream `#FFF8EB` matching the panel), served as static files outside the `/api` secret gate. One set per unique movement, reused by every session and generation.
- **Matching** (`shared/exerciseArt.ts`): `normalizeExerciseName` lowercases, drops parentheticals (`Lateral Raise (cable or DB)` → `lateral raise`), drops apostrophes/`°`, collapses other non-alphanumerics to one space; then exact lookup against key (dashes as spaces), label, and aliases. No fuzzy matching — a name that doesn't match gets no art rather than the wrong art. Variant names that need different art get their own key (e.g. `cable-lateral-raise` vs `lateral-raise`, `calf-raise` vs `calf-tib-raise`).
- **Pipeline (on demand, when the brain introduces a new movement):**
  1. `git pull --rebase` in this repo first (a stale checkout reports false misses), then `npx tsx exercise-art/missing.ts <path-to>/point-one/workout/program.json` lists unmatched names (`queue` lines exit 1; `history` lines are informational).
  2. If an existing key fits, add the name to that entry's `aliases` in `exercise-art/specs.json`. Otherwise add `{ key, label, aliases, desc }` — `desc` is the form brief (equipment, view, start/middle/end positions).
  3. `exercise-art/gen.sh <key>…` (parallel via `PAR`, default 3) generates a 2×2 sheet per key with Codex CLI's built-in image generation, always conditioned on `exercise-art/avatar-ref.png`. Codex is signed in with his ChatGPT plan (no API key), so generation has no per-image cost — the same route the PT illustrations used. Sheets land in `exercise-art/sheets/` (gitignored).
  4. **Look at every sheet** before composing: correct equipment, sane anatomy, gym exercises not on the floor, start/middle/end actually differ. Regenerate (re-run `gen.sh <key>`, tightening `desc`) if not.
  5. `exercise-art/.venv/bin/python exercise-art/compose.py <key>…` slices, aligns and writes the frames and the registry (first run: `python3 -m venv exercise-art/.venv && exercise-art/.venv/bin/pip install pillow`).
  6. `node tests/exercise-art.e2e.mjs <program.json> [screenshot-dir]` checks in a phone viewport that every matched exercise in every queued session shows a slideshow, images decode, an unknown name shows none, and a swipe advances. Then `npm run check`, commit, and deploy by hand (see **Deploy to Cloudflare Workers** below). Pushing `main` does not update lift.luk.xyz.

## How a session flows

1. App loads → if localStorage is empty, fetches the program from `/api/program` (localStorage wins if present, so in-progress logged sets are never clobbered; falls back to bundled sample if offline + empty).
2. Pick the session theme you're training; log sets as you go (localStorage, instant/offline).
3. Complete the session → `POST /api/session` fires (non-blocking; if offline, data stays local and a toast says it'll sync). The hydrated session lands as a commit in the Point One repo.
4. "Pull latest program from Point One" (header menu) re-fetches `program.json` when the brain has progressed the block (confirms first if there are unsynced logged sets).

## Deploy to Railway (retired for lift.luk.xyz)

**Live app is no longer on Railway.** Since Dec 9 2026 lift.luk.xyz is served by the Cloudflare Worker `lift-lift-resolution`, deployed by hand with `npm run deploy:worker` from the worker branch (see below). The Railway service and its auto-deploy on push to `main` no longer serve the domain. The rest of this section is kept for rollback.


A deployed instance can't see your local repo, so it uses the **GitHub-API store** (`POINT_ONE_STORE=github`) — it reads `program.json` from and commits session logs to `lawrenceluk/point-one@main` over the GitHub contents API.

**Env vars on the Railway service:**

| Var | Value |
|---|---|
| `POINT_ONE_STORE` | `github` |
| `GITHUB_TOKEN` | a GitHub PAT with **Contents: Read and write** on `lawrenceluk/point-one` (secret — set only in Railway) |
| `GITHUB_REPO` | `lawrenceluk/point-one` |
| `GITHUB_BRANCH` | `main` |
| `POINT_ONE_WORKOUT_PATH` | `point-one/workout` (optional; this is the default) |
| `APP_SECRET` | your gym access code (you'll type this in the app once per device) |
| `PORT` | injected by Railway — leave unset |

Stale Supabase/OpenRouter vars from the old app are now ignored; remove them if you like.

**Steps (the credential/deploy parts are yours — I can't touch tokens or Railway auth):**
1. **Create the GitHub PAT** — github.com → Settings → Developer settings → Fine-grained tokens → repo `lawrenceluk/point-one`, permission **Contents: Read and write**. Copy it. (A classic token with `repo` scope also works.)
2. **Point the Railway service at the branch** `point-one-fitness-frontend` (already pushed to GitHub) — or merge it to `main` of the LLR repo. Nixpacks runs `npm install && npm run build`, then `npm start`.
3. **Set the env vars** above (esp. `GITHUB_TOKEN` + `APP_SECRET`).
4. **Deploy**, then open the Railway URL, enter your `APP_SECRET`, confirm the program loads, log a session, and check a `point-one/workout/log/<date>-<slug>.json` commit appears in `lawrenceluk/point-one@main`.

`program.json` is already committed to `point-one@main`, so the read path works as soon as the token + env are set.

## Deploy to Cloudflare Workers

**This is the live deploy path (since Dec 9 2026).** Nothing deploys on push: after merging a change into the worker branch, run `npm run deploy:worker` by hand, then check `lift.luk.xyz` (for art, `/exercise-art/<key>/1.png` must return `image/png`). The worker branch started as `migrate/cloudflare-workers` (c3b5c69, deployed Dec 9) and is now `deploy/worker-arnold-art` (640fc01, deployed Dec 16 as version d25cac98-533d-4f0d-b6b9-06264cc090ba; rollback 1a395508-2606-4975-8de4-b3ea759010cd). `main` has not been merged with the worker changes, so base new work on the worker branch and redeploy from it. List versions with `npx wrangler@4.172.1 deployments list --name lift-lift-resolution`.

From a clean checkout with Node 22, run `npm ci` and `npm run deploy:worker` using the existing Cloudflare account. Run `npm run dev:worker` to start the local Worker. Both commands set Wrangler's build platform to Node so Express's body parser can use Node streams. Wrangler builds the Vite client into `dist/public` and uploads it as Static Assets. The Worker runs the same four Express routes as Railway and uses the GitHub Contents API store. It defaults to `lawrenceluk/point-one@main` and the `point-one/workout` directory. The Worker also honors `GITHUB_REPO`, `GITHUB_BRANCH`, and `POINT_ONE_WORKOUT_PATH` bindings if the deployment uses different values.

Configure `APP_SECRET` and `GITHUB_TOKEN` as encrypted Worker secrets. Use the same app access code to preserve existing device access. The GitHub token needs Contents read and write access to the data repo. Until the access code is configured, the SPA and `/api/health` work and every protected endpoint returns `401`.

Verify the SPA, `/pt`, and the four API routes on `workers.dev`, including authenticated reads and invalid-session validation, before changing `lift.luk.xyz`. Keep a snapshot of the Lift DNS record and the Railway service running for rollback. After changing the domain, repeat the checks and confirm `x-railway-edge` is absent. Restore the previous DNS and routing if the checks fail.

## Deferred (not built)

- Real PWA / service worker — "local-first" is localStorage only today; true offline-install would be net-new.
- In-gym "text the trainer" coach (spec's v2) — v1 is deviate-and-log (modify/log freely; the brain reconciles after).
- Brain-side auto-progression of `program.json` from the logged sessions (currently the program is authored interactively via `/workout`).
- `package.json` dependency cleanup (Supabase/OpenRouter/WS/Drizzle deps are now unused but left in place).

## Don't

- Push this branch to `main` until it's been used and trusted.
- Add an in-frontend coach/library/generation — those live in the Point One brain by design (thin-limb). (Exception: the static exercise-art library above — it is presentation only, keyed by name, and never changes what is prescribed.)
