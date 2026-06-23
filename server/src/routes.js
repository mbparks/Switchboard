// routes.js — the REST surface. Mounted under /api.
//
//   POST /api/session                      { handle } → { returning, session }
//   GET  /api/session                      → { session } | { session: null }
//   GET  /api/boards                       → Board[]
//   GET  /api/boards/:boardId/threads      → Thread[]  (no posts, newest first)
//   GET  /api/threads/:threadId            → Thread + Post[]
//   POST /api/boards/:boardId/threads      { subject, body, id? } → Thread
//   POST /api/threads/:threadId/posts      { body, id? } → Post
//   GET  /api/presence                     → OnlineUser[]
//   POST /api/presence/heartbeat           { doing } → { ok }
//   POST /api/reset                        (dev only) re-seed

import { Router } from "express";
import * as store from "./store.js";
import { seed } from "./db.js";
import { buildOnlineList, touchPresence } from "./presence.js";
import { getToken, setTokenCookie, mintToken } from "./auth.js";
import { normalizeHandle, validHandle, checkSubject, checkBody } from "./validate.js";
import { makeLimiter, rateLimit } from "./rate-limit.js";

const writeLimiter = makeLimiter({ windowMs: 60_000, max: 20 }); // 20 posts/min/ip+handle
const loginLimiter = makeLimiter({ windowMs: 60_000, max: 30 });

export function makeRoutes(hub) {
  const r = Router();

  // attach the acting handle (from the device-token cookie) to every request
  r.use((req, _res, next) => {
    req.token = getToken(req);
    req.handle = req.token ? store.handleForToken(req.token) : null;
    next();
  });

  function requireHandle(req, res, next) {
    if (!req.handle) return res.status(401).json({ error: "dial in first" });
    next();
  }

  // ── session ───────────────────────────────────────────────────────────────
  r.post("/session", rateLimit(loginLimiter), (req, res) => {
    const handle = normalizeHandle(req.body?.handle);
    if (!validHandle(handle)) {
      return res.status(400).json({ error: "handle must be 1–16 chars: A–Z, 0–9, underscore" });
    }
    const result = store.login(handle, req.token);
    if (!result.ok) return res.status(result.status || 400).json({ error: result.error });

    setTokenCookie(res, result.token || mintToken());
    res.json({ returning: result.returning, session: result.session });
  });

  r.get("/session", (req, res) => {
    res.json({ session: req.handle ? store.sessionFor(req.handle) : null });
  });

  // ── boards & threads ──────────────────────────────────────────────────────
  r.get("/boards", (_req, res) => res.json(store.listBoards()));

  r.get("/boards/:boardId/threads", (req, res) => {
    if (!store.boardExists(req.params.boardId)) return res.status(404).json({ error: "no such board" });
    res.json(store.boardThreads(req.params.boardId, req.handle));
  });

  r.get("/threads/:threadId", (req, res) => {
    const t = store.getThread(req.params.threadId, req.handle);
    if (!t) return res.status(404).json({ error: "no such thread" });
    res.json(t);
  });

  r.post("/boards/:boardId/threads", requireHandle, rateLimit(writeLimiter), (req, res) => {
    const { boardId } = req.params;
    if (!store.boardExists(boardId)) return res.status(404).json({ error: "no such board" });
    const subj = checkSubject(req.body?.subject);
    if (!subj.ok) return res.status(400).json({ error: subj.error });
    const body = checkBody(req.body?.body);
    if (!body.ok) return res.status(400).json({ error: body.error });

    const thread = store.createThread(
      boardId,
      { subject: subj.value, body: body.value, clientId: req.body?.id },
      req.handle
    );
    hub?.emitNewThread(boardId, thread);
    res.status(201).json(thread);
  });

  r.post("/threads/:threadId/posts", requireHandle, rateLimit(writeLimiter), (req, res) => {
    const body = checkBody(req.body?.body);
    if (!body.ok) return res.status(400).json({ error: body.error });

    const result = store.addReply(
      req.params.threadId,
      { body: body.value, clientId: req.body?.id },
      req.handle
    );
    if (!result) return res.status(404).json({ error: "no such thread" });
    hub?.emitNewPost(result.boardId, req.params.threadId, result.post);
    res.status(201).json(result.post);
  });

  // ── presence ──────────────────────────────────────────────────────────────
  r.get("/presence", (req, res) => res.json(buildOnlineList(req.handle)));

  r.post("/presence/heartbeat", requireHandle, (req, res) => {
    touchPresence(req.handle, String(req.body?.doing || "").slice(0, 60) || undefined);
    hub?.broadcastPresence();
    res.json({ ok: true });
  });

  // ── dev/admin ─────────────────────────────────────────────────────────────
  r.post("/reset", (req, res) => {
    if (process.env.SB_ALLOW_RESET !== "1") return res.status(403).json({ error: "reset disabled" });
    seed();
    res.json({ ok: true });
  });

  return r;
}
