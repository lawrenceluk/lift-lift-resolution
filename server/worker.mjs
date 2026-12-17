import { httpServerHandler } from "cloudflare:node";
import express from "express";
import { GitHubApiPointOneStore } from "./lib/point-one-store";
import { registerRoutes } from "./routes";

const app = express();
app.use(express.json());
app.use(express.urlencoded({ extended: false }));

let store;
const server = registerRoutes(
  app,
  () => (store ??= new GitHubApiPointOneStore()),
  { requireAppSecret: true },
);

app.use((err, _req, res, _next) => {
  res.status(err.status || err.statusCode || 500).json({
    message: err.message || "Internal Server Error",
  });
});

const api = httpServerHandler(server);

export default {
  fetch(request, env, ctx) {
    if (/^\/api(?:\/|$)/i.test(new URL(request.url).pathname)) {
      return api.fetch(request, env, ctx);
    }
    return env.ASSETS.fetch(request);
  },
};
