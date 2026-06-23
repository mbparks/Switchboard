// presence.js — who's online. Backed by the `presence` table, refreshed by
// live WebSocket connections (connection lifetime == "online"). The ambient
// "regulars" from the seed ONLINE list are layered underneath so the Who's
// Online board is never empty on a quiet night.

import { getDb } from "./db.js";
import { ONLINE } from "./seed-data.js";

export function upsertPresence(handle, doing, node) {
  getDb()
    .prepare(`INSERT INTO presence (handle, doing, node, seen_at) VALUES (?,?,?,?)
              ON CONFLICT(handle) DO UPDATE SET doing=excluded.doing, node=excluded.node, seen_at=excluded.seen_at`)
    .run(handle, doing || "dialed in now", node ?? null, Date.now());
}

export function touchPresence(handle, doing) {
  if (doing) {
    getDb().prepare("UPDATE presence SET doing=?, seen_at=? WHERE handle=?").run(doing, Date.now(), handle);
  } else {
    getDb().prepare("UPDATE presence SET seen_at=? WHERE handle=?").run(Date.now(), handle);
  }
}

export function removePresence(handle) {
  getDb().prepare("DELETE FROM presence WHERE handle=?").run(handle);
}

// Build the Who's Online list: ambient regulars + everyone currently live,
// deduped by handle (live wins), node numbers normalized 1..N. `me` (a handle
// or null) is flagged with `you`.
export function buildOnlineList(me = null) {
  const live = getDb()
    .prepare(`SELECT p.handle, p.doing, u.loc, u.is_op
              FROM presence p JOIN users u ON u.handle = p.handle
              ORDER BY p.seen_at ASC`)
    .all();

  const byHandle = new Map();
  // ambient regulars first…
  for (const u of ONLINE) {
    byHandle.set(u.handle, { handle: u.handle, doing: u.doing, loc: u.loc, op: !!u.op });
  }
  // …then live connections override / add.
  for (const u of live) {
    byHandle.set(u.handle, { handle: u.handle, doing: u.doing, loc: u.loc || "your bench", op: !!u.is_op });
  }

  const out = [];
  let node = 1;
  for (const u of byHandle.values()) {
    out.push({ ...u, node: node++, you: me != null && u.handle === me });
  }
  // Ensure the current caller appears even before their WS settles.
  if (me && !byHandle.has(me)) {
    out.splice(1, 0, { handle: me, node: out.length + 1, doing: "dialed in now", loc: "your bench", op: false, you: true });
  }
  return out;
}
