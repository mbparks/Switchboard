// server.js — boots the SWITCHBOARD backend.
//
// Serves:
//   • REST API under /api          (routes.js)
//   • the live WebSocket at /ws     (realtime.js)
//   • the existing frontend prototype as static files from the repo root, so
//     the whole multiplayer board runs from one origin (relative /api + /ws).

import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";

import { initDb } from "./db.js";
import { makeRoutes } from "./routes.js";
import { createHub } from "./realtime.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.join(__dirname, "..", "..");
const PORT = Number(process.env.PORT || 3000);

initDb();

const app = express();
app.use(express.json({ limit: "64kb" }));

// trust X-Forwarded-* when behind a proxy so req.ip is the real client
app.set("trust proxy", true);

const hub = createHub();
app.use("/api", makeRoutes(hub));

app.get("/healthz", (_req, res) => res.json({ ok: true }));

// Serve the prototype. "/" → the BBS html; everything else from the repo root
// (the .jsx files the page loads via <script type="text/babel">).
app.get("/", (_req, res) => res.sendFile(path.join(REPO_ROOT, "Switchboard BBS.html")));
app.use(
  express.static(REPO_ROOT, {
    extensions: ["html"],
    setHeaders: (res, file) => {
      // .jsx must be served as JS-ish text so Babel-standalone can fetch it
      if (file.endsWith(".jsx")) res.type("text/babel");
    },
  })
);

const server = http.createServer(app);

// Route WebSocket upgrades for /ws to the realtime hub.
server.on("upgrade", (req, socket, head) => {
  const { pathname } = new URL(req.url, "http://localhost");
  if (pathname === "/ws") hub.handleUpgrade(req, socket, head);
  else socket.destroy();
});

server.listen(PORT, () => {
  console.log(`SWITCHBOARD backend up on http://localhost:${PORT}  (ws://localhost:${PORT}/ws)`);
});

export { app, server, hub };
