import type { Express, RequestHandler } from "express";
import { createServer, type Server } from "http";
import type { PointOneStore } from "./lib/point-one-store";
import { StaleSessionError } from "./lib/session-version";

export function registerRoutes(
  app: Express,
  getStore: () => PointOneStore,
  { requireAppSecret = false } = {},
): Server {
  // Local development may omit the code. A Worker always requires it so an
  // unconfigured deployment cannot expose the program or accept sessions.
  const requireSecret: RequestHandler = (req, res, next) => {
    const expected = process.env.APP_SECRET;
    if (expected ? req.header("x-app-secret") === expected : !requireAppSecret) {
      next();
      return;
    }
    res.status(401).json({ message: "Invalid or missing access code." });
  };

  // Health check endpoint — left open so liveness probes don't need the code.
  app.get("/api/health", (_req, res) => {
    res.json({
      status: "ok",
      timestamp: new Date().toISOString()
    });
  });

  // --- GIT SEAM ----------------------------------------------------------
  // This frontend is a thin limb of the Point One brain, whose canonical state
  // is a git repo. The brain writes the program (the plan); the frontend reads
  // it and appends performed sessions (actuals) back. See lib/point-one-store.
  //
  // The health check stays open. All other API routes go through the gate.
  app.use("/api", requireSecret);

  // GET /api/program — read the program JSON the brain wrote.
  app.get("/api/program", async (_req, res) => {
    try {
      const program = await getStore().readProgram();
      res.json(program);
    } catch (err) {
      res.status(404).json({ message: (err as Error).message });
    }
  });

  // GET /api/pt — the PT home-exercise sheet (markdown), for the /pt page that
  // warm-up links point at. Read-only; gated like the program (personal data).
  app.get("/api/pt", async (_req, res) => {
    try {
      const markdown = await getStore().readPtProgram();
      res.json({ markdown });
    } catch (err) {
      res.status(404).json({ message: (err as Error).message });
    }
  });

  // POST /api/session — append a performed session (actuals). Append-only:
  // writes one file per session, commits only that file, never the program.
  app.post("/api/session", async (req, res) => {
    const body = req.body;
    if (
      typeof body !== "object" ||
      body === null ||
      Array.isArray(body) ||
      typeof body.name !== "string" ||
      body.name.trim() === ""
    ) {
      res
        .status(400)
        .json({ message: "Body must be a session object with a non-empty `name`." });
      return;
    }
    try {
      const { path, committed } = await getStore().writeSession(body);
      res.json({ ok: true, path, committed });
    } catch (err) {
      if (err instanceof StaleSessionError) {
        // Not retryable: the sender's copy is out of date and the filed one stands.
        res.status(409).json({ message: err.message, path: err.path });
        return;
      }
      res.status(500).json({ message: (err as Error).message });
    }
  });
  // -----------------------------------------------------------------------

  return createServer(app);
}
