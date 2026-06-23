// db.js — SQLite data layer for SWITCHBOARD.
//
// Uses Node's built-in `node:sqlite` (Node >= 22.5) so there is no native
// build step. The schema mirrors the Postgres schema in the project README;
// porting to Postgres is a matter of swapping this module for a `pg` client
// and adjusting a few placeholder/sql dialect details (notes in README.md).

import { DatabaseSync } from "node:sqlite";
import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import fs from "node:fs";
import path from "node:path";
import { BOARDS, THREADS, ONLINE, agoToMs } from "./seed-data.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_DB = path.join(__dirname, "..", "data", "switchboard.db");

let db;

export function getDb() {
  if (!db) throw new Error("db not initialized — call initDb() first");
  return db;
}

// node:sqlite has no better-sqlite3-style .transaction(); wrap BEGIN/COMMIT.
export function transaction(fn) {
  const d = getDb();
  d.exec("BEGIN");
  try {
    const r = fn();
    d.exec("COMMIT");
    return r;
  } catch (e) {
    try { d.exec("ROLLBACK"); } catch {}
    throw e;
  }
}

export function initDb(file = process.env.SB_DB_FILE || DEFAULT_DB) {
  if (file !== ":memory:") fs.mkdirSync(path.dirname(file), { recursive: true });
  db = new DatabaseSync(file === ":memory:" ? ":memory:" : file);
  db.exec("PRAGMA journal_mode = WAL;");
  db.exec("PRAGMA foreign_keys = ON;");
  migrate(db);
  seedIfEmpty(db);
  return db;
}

function migrate(d) {
  d.exec(`
    CREATE TABLE IF NOT EXISTS users (
      handle      TEXT PRIMARY KEY,
      loc         TEXT,
      token       TEXT,                 -- device/session token that claimed the handle
      joined_at   INTEGER NOT NULL,     -- epoch ms
      post_count  INTEGER NOT NULL DEFAULT 0,
      call_count  INTEGER NOT NULL DEFAULT 0,
      is_op       INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS boards (
      id     TEXT PRIMARY KEY,
      name   TEXT NOT NULL,
      blurb  TEXT NOT NULL,
      glyph  TEXT,
      hotkey TEXT,
      hue    TEXT,
      msgs   INTEGER NOT NULL DEFAULT 0,
      sort   INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS threads (
      id          TEXT PRIMARY KEY,
      board_id    TEXT NOT NULL REFERENCES boards(id),
      subject     TEXT NOT NULL,
      author      TEXT NOT NULL REFERENCES users(handle),
      hot         INTEGER NOT NULL DEFAULT 0,
      reply_count INTEGER NOT NULL DEFAULT 0,
      created_at  INTEGER NOT NULL,
      last_at     INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_threads_board_last ON threads (board_id, last_at DESC);

    CREATE TABLE IF NOT EXISTS posts (
      id         TEXT PRIMARY KEY,
      thread_id  TEXT NOT NULL REFERENCES threads(id) ON DELETE CASCADE,
      author     TEXT NOT NULL REFERENCES users(handle),
      loc        TEXT,
      body       TEXT NOT NULL,
      is_op      INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_posts_thread_created ON posts (thread_id, created_at);

    CREATE TABLE IF NOT EXISTS presence (
      handle  TEXT PRIMARY KEY REFERENCES users(handle),
      doing   TEXT,
      node    INTEGER,
      seen_at INTEGER NOT NULL
    );
  `);
}

// ── seeding ────────────────────────────────────────────────────────────────

function seedIfEmpty(d) {
  const count = d.prepare("SELECT COUNT(*) AS n FROM boards").get().n;
  if (count > 0) return;
  seed(d);
}

// Wipe and re-seed to factory content. Used by initial boot and by reset().
export function seed(d = getDb()) {
  transaction(() => {
    d.exec("DELETE FROM presence; DELETE FROM posts; DELETE FROM threads; DELETE FROM users; DELETE FROM boards;");

    const insBoard = d.prepare(
      "INSERT INTO boards (id, name, blurb, glyph, hotkey, hue, msgs, sort) VALUES (?,?,?,?,?,?,?,?)"
    );
    BOARDS.forEach((b, i) => insBoard.run(b.id, b.name, b.blurb, b.glyph, b.key, b.hue, b.msgs, i));

    // Collect every author across seed content + the online list, plus which
    // of them are operators (anyone with an op:true post, or op:true online).
    const now = Date.now();
    const authors = new Map(); // handle -> { loc, is_op }
    const note = (handle, loc, op) => {
      const cur = authors.get(handle) || { loc: null, is_op: 0 };
      if (loc && !cur.loc) cur.loc = loc;
      if (op) cur.is_op = 1;
      authors.set(handle, cur);
    };
    for (const list of Object.values(THREADS)) {
      for (const t of list) {
        note(t.by, t.loc, false);
        for (const p of t.posts) note(p.by, p.loc, p.op);
      }
    }
    for (const u of ONLINE) note(u.handle, u.loc, u.op);

    const insUser = d.prepare(
      "INSERT INTO users (handle, loc, token, joined_at, post_count, call_count, is_op) VALUES (?,?,?,?,?,?,?)"
    );
    // Seed accounts joined "before the board opened" and get a system token so
    // they cannot be claimed by random callers.
    for (const [handle, info] of authors) {
      insUser.run(handle, info.loc, "system", now - 86400e3 * 30, 0, 1, info.is_op);
    }

    const insThread = d.prepare(
      "INSERT INTO threads (id, board_id, subject, author, hot, reply_count, created_at, last_at) VALUES (?,?,?,?,?,?,?,?)"
    );
    const insPost = d.prepare(
      "INSERT INTO posts (id, thread_id, author, loc, body, is_op, created_at) VALUES (?,?,?,?,?,?,?)"
    );
    const bumpPosts = d.prepare("UPDATE users SET post_count = post_count + 1 WHERE handle = ?");

    for (const [boardId, list] of Object.entries(THREADS)) {
      for (const t of list) {
        const tid = t.id; // keep the prototype's stable ids (t1, t2, …)
        let firstTs = now;
        let lastTs = 0;
        const postRows = t.posts.map((p) => {
          const ts = agoToMs(p.ago, now);
          firstTs = Math.min(firstTs, ts);
          lastTs = Math.max(lastTs, ts);
          return { ...p, ts };
        });
        insThread.run(
          tid, boardId, t.subj, t.by, t.hot ? 1 : 0,
          // keep the inflated flavor reply_count from the prototype
          t.replies || 0, firstTs, lastTs || firstTs
        );
        for (const p of postRows) {
          insPost.run(randomUUID(), tid, p.by, p.loc, p.body, p.op ? 1 : 0, p.ts);
          bumpPosts.run(p.by);
        }
      }
    }
  });
}
