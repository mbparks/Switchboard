// bbs-store.jsx — the "backend": persistent datastore + live AI callers
// Persists to localStorage so every post, thread, and your rank survive reloads.
// Live callers reply to your posts in-character via window.claude.complete.
const { useState: useStoreState, useEffect: useStoreEffect } = React;

/* ─────────────────────────────────────────────────────────────
   RANKS — the seven Maker Scout ranks (Field Instrument Nº016)
   ───────────────────────────────────────────────────────────── */
const RANKS = [
  { name: "FIRST SOLDER", at: 0 },
  { name: "TINKERER",     at: 2 },
  { name: "BUILDER",      at: 5 },
  { name: "JOURNEYMAN",   at: 10 },
  { name: "MAKER",        at: 20 },
  { name: "OLD HAND",     at: 40 },
  { name: "ELMER",        at: 75 },
];
function rankFor(posts) {
  let r = RANKS[0];
  for (const x of RANKS) if (posts >= x.at) r = x;
  return r;
}
function nextRank(posts) {
  return RANKS.find((x) => x.at > posts) || null;
}

/* ─────────────────────────────────────────────────────────────
   THE STORE
   ───────────────────────────────────────────────────────────── */
const SB = (function () {
  const KEY = "switchboard.v2";
  const subs = new Set();
  let state = null;

  function seed() {
    const threads = {};
    for (const b of window.BOARDS) {
      threads[b.id] = (window.THREADS[b.id] || []).map((t) => ({
        ...t, posts: t.posts.map((p) => ({ ...p })),
      }));
    }
    return { v: 2, session: null, threads };
  }
  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) { const s = JSON.parse(raw); if (s && s.threads) return s; }
    } catch (e) {}
    return seed();
  }
  function persist() { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {} }
  function emit() { persist(); subs.forEach((fn) => fn()); }

  state = load();

  function uid() { return "u" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }

  return {
    get() { return state; },
    subscribe(fn) { subs.add(fn); return () => subs.delete(fn); },

    session() { return state.session; },
    knownHandle() { try { return localStorage.getItem("switchboard.handle") || ""; } catch (e) { return ""; } },

    login(handle) {
      const returning = state.session && state.session.handle === handle;
      if (returning) {
        state.session.calls += 1;
      } else {
        state.session = { handle, joined: Date.now(), posts: 0, calls: 1 };
      }
      try { localStorage.setItem("switchboard.handle", handle); } catch (e) {}
      emit();
      return returning;
    },
    logoff() { /* keep session data for "welcome back" */ },

    boardThreads(boardId) { return state.threads[boardId] || []; },
    getThread(boardId, threadId) {
      return (state.threads[boardId] || []).find((t) => t.id === threadId);
    },

    createThread(boardId, subj, body) {
      const h = state.session.handle;
      const id = uid();
      const thread = {
        id, subj: subj.trim(), by: h, loc: "your bench", replies: 0, hot: false, mine: true,
        posts: [{ by: h, loc: "your bench", n: 1, ts: Date.now(), body: body.trim(), mine: true }],
      };
      state.threads[boardId] = [thread, ...(state.threads[boardId] || [])];
      state.session.posts += 1;
      emit();
      return id;
    },

    addReply(boardId, threadId, body, opts = {}) {
      const t = this.getThread(boardId, threadId);
      if (!t) return;
      t.posts.push({
        by: opts.by || state.session.handle,
        loc: opts.loc || "your bench",
        n: t.posts.length + 1,
        ts: Date.now(),
        body: String(body).trim(),
        mine: !opts.ai,
        ai: !!opts.ai,
        op: !!opts.op,
      });
      t.replies = (t.replies || 0) + 1;
      if (!opts.ai) state.session.posts += 1;
      emit();
    },

    onlineList() {
      const me = state.session;
      const base = window.ONLINE.filter((u) => !me || u.handle !== me.handle);
      const out = base.slice();
      if (me) out.splice(1, 0, { handle: me.handle, node: 2, doing: "dialed in now", loc: "your bench", you: true });
      return out;
    },

    reset() { state = seed(); try { localStorage.removeItem("switchboard.handle"); } catch (e) {} emit(); },
  };
})();

function wait(ms) { return new Promise((r) => setTimeout(r, ms)); }

// relative timestamp for live posts; seeded posts keep their string `ago`
function rel(p) {
  if (p.ago && !p.ts) return p.ago;
  if (!p.ts) return "now";
  const s = (Date.now() - p.ts) / 1000;
  if (s < 50) return "now";
  if (s < 3600) return Math.floor(s / 60) + "m";
  if (s < 86400) return Math.floor(s / 3600) + "h";
  return Math.floor(s / 86400) + "d";
}

// React glue
function useStore() {
  const [, force] = useStoreState(0);
  useStoreEffect(() => SB.subscribe(() => force((x) => x + 1)), []);
  return SB;
}

Object.assign(window, { SB, RANKS, rankFor, nextRank, rel, useStore });
