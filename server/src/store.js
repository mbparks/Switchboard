// store.js — server-side data access. Returns objects already shaped like the
// client's data model (Thread / Post / Session) so the REST layer is a thin
// pass-through and the browser store barely has to transform anything.

import { randomUUID } from "node:crypto";
import { getDb, transaction } from "./db.js";
import { isUuid } from "./validate.js";
import { STRICT_CLAIM, mintToken } from "./auth.js";

// ── shape mappers ───────────────────────────────────────────────────────────

function threadRow(r, me) {
  return {
    id: r.id,
    subj: r.subject,
    by: r.author,
    loc: r.loc || "your bench",
    replies: r.reply_count,
    hot: !!r.hot,
    mine: me != null && r.author === me,
    created: r.created_at,
    last: r.last_at,
  };
}

function postRow(r, n, me) {
  return {
    id: r.id,
    by: r.author,
    loc: r.loc || "your bench",
    n,
    ts: r.created_at,
    body: r.body,
    mine: me != null && r.author === me,
    op: !!r.is_op,
  };
}

// ── users / sessions ────────────────────────────────────────────────────────

function findUser(handle) {
  return getDb().prepare("SELECT * FROM users WHERE handle=?").get(handle);
}

export function sessionFor(handle) {
  const u = findUser(handle);
  if (!u) return null;
  return { handle: u.handle, joined: u.joined_at, posts: u.post_count, calls: u.call_count };
}

// Resolve the authenticated handle for a device token. A real device token is
// bound to exactly one handle (see bindToken), so this is unambiguous. Seed
// accounts carry the non-token sentinel "system" and never match here.
export function handleForToken(deviceToken) {
  if (!deviceToken) return null;
  const r = getDb().prepare("SELECT handle FROM users WHERE token=?").get(deviceToken);
  return r ? r.handle : null;
}

// Bind a real device token to one handle, clearing it from any other account
// so the token→handle mapping stays unique.
function bindToken(handle, token) {
  const db = getDb();
  db.prepare("UPDATE users SET token=NULL WHERE token=? AND handle<>?").run(token, handle);
  db.prepare("UPDATE users SET token=? WHERE handle=?").run(token, handle);
}

// Claim-or-resume a handle. `deviceToken` is the validated cookie token (or
// null). Returns { ok, status?, error?, returning, session, token }.
//  - token is the (possibly new) device token to set back as a cookie.
export function login(handle, deviceToken) {
  const db = getDb();
  const u = findUser(handle);

  if (!u) {
    // brand-new handle: claim it to this device
    const token = deviceToken || mintToken();
    db.prepare(
      "INSERT INTO users (handle, loc, token, joined_at, post_count, call_count, is_op) VALUES (?,?,?,?,0,1,0)"
    ).run(handle, "your bench", token, Date.now());
    bindToken(handle, token); // ensure no other account holds this token
    return { ok: true, returning: false, session: sessionFor(handle), token };
  }

  const isSeed = u.token === "system";
  const tokenMatches = deviceToken && u.token === deviceToken;

  if (STRICT_CLAIM && !tokenMatches) {
    return {
      ok: false,
      status: 409,
      error: isSeed ? "that handle is reserved" : "that handle is claimed by another caller",
    };
  }

  // Resume. In non-strict mode we softly (re)bind seed/unbound handles to the
  // current device so "welcome back" works next time.
  const token = tokenMatches ? u.token : (deviceToken || mintToken());
  if (!tokenMatches) bindToken(handle, token);
  db.prepare("UPDATE users SET call_count = call_count + 1 WHERE handle=?").run(handle);

  return { ok: true, returning: !!tokenMatches, session: sessionFor(handle), token };
}

// ── boards / threads / posts ────────────────────────────────────────────────

export function listBoards() {
  return getDb()
    .prepare("SELECT id, name, blurb, glyph, hotkey AS key, hue, msgs FROM boards ORDER BY sort ASC")
    .all();
}

export function boardExists(boardId) {
  return !!getDb().prepare("SELECT 1 FROM boards WHERE id=?").get(boardId);
}

// Thread list for a board, newest-first by last_at, WITHOUT posts.
export function boardThreads(boardId, me) {
  const rows = getDb()
    .prepare(
      `SELECT t.*, u.loc AS loc
       FROM threads t JOIN users u ON u.handle = t.author
       WHERE t.board_id = ?
       ORDER BY t.last_at DESC, t.created_at DESC`
    )
    .all(boardId);
  return rows.map((r) => threadRow(r, me));
}

// One thread including all posts in order.
export function getThread(threadId, me) {
  const db = getDb();
  const r = db
    .prepare(`SELECT t.*, u.loc AS loc FROM threads t JOIN users u ON u.handle = t.author WHERE t.id = ?`)
    .get(threadId);
  if (!r) return null;
  const posts = db
    .prepare("SELECT * FROM posts WHERE thread_id=? ORDER BY created_at ASC, rowid ASC")
    .all(threadId);
  return {
    ...threadRow(r, me),
    boardId: r.board_id,
    posts: posts.map((p, i) => postRow(p, i + 1, me)),
  };
}

// Create a thread + its first post atomically. Bumps the author's post_count.
// `clientId` lets the browser supply an id for optimistic UI (deduped on the
// WS echo); anything that isn't a uuid is replaced with a fresh one.
export function createThread(boardId, { subject, body, clientId }, author) {
  const db = getDb();
  const id = isUuid(clientId) ? clientId : randomUUID();
  const now = Date.now();
  const u = findUser(author);
  const isOp = u ? !!u.is_op : false;

  transaction(() => {
    db.prepare(
      "INSERT INTO threads (id, board_id, subject, author, hot, reply_count, created_at, last_at) VALUES (?,?,?,?,0,0,?,?)"
    ).run(id, boardId, subject, author, now, now);
    db.prepare(
      "INSERT INTO posts (id, thread_id, author, loc, body, is_op, created_at) VALUES (?,?,?,?,?,?,?)"
    ).run(randomUUID(), id, author, u?.loc || "your bench", body, isOp ? 1 : 0, now);
    db.prepare("UPDATE users SET post_count = post_count + 1 WHERE handle=?").run(author);
  });
  return getThread(id, author);
}

// Append a reply. Bumps reply_count, last_at (so the thread rises), and the
// author's post_count — all in one transaction.
export function addReply(threadId, { body, clientId }, author) {
  const db = getDb();
  const t = db.prepare("SELECT id, board_id FROM threads WHERE id=?").get(threadId);
  if (!t) return null;
  const id = isUuid(clientId) ? clientId : randomUUID();
  const now = Date.now();
  const u = findUser(author);
  const isOp = u ? !!u.is_op : false;

  transaction(() => {
    db.prepare(
      "INSERT INTO posts (id, thread_id, author, loc, body, is_op, created_at) VALUES (?,?,?,?,?,?,?)"
    ).run(id, threadId, author, u?.loc || "your bench", body, isOp ? 1 : 0, now);
    db.prepare("UPDATE threads SET reply_count = reply_count + 1, last_at = ? WHERE id=?").run(now, threadId);
    db.prepare("UPDATE users SET post_count = post_count + 1 WHERE handle=?").run(author);
  });

  const n = db.prepare("SELECT COUNT(*) AS c FROM posts WHERE thread_id=?").get(threadId).c;
  const row = db.prepare("SELECT * FROM posts WHERE id=?").get(id);
  return { boardId: t.board_id, post: postRow(row, n, author) };
}
