// bbs-store.jsx — the client half of the backend.
//
// This is a NETWORK-BACKED drop-in for the old localStorage store. The public
// surface is identical to the prototype's `SB.*` (login / boardThreads /
// getThread / createThread / addReply / onlineList / session / subscribe …) so
// none of the screens had to change. Under the hood it:
//
//   • talks to the REST API at /api (see server/),
//   • keeps a local cache so the synchronous getters the screens call in render
//     still return immediately (then re-render via emit() when data lands),
//   • applies optimistic updates on write for the snappy local feel,
//   • opens a WebSocket to /ws for live presence + live thread posts.
//
// If the backend is unreachable the optimistic updates still drive the UI, so
// the board degrades to single-player instead of breaking.
const { useState: useStoreState, useEffect: useStoreEffect } = React;

/* ─────────────────────────────────────────────────────────────
   RANKS — the seven Maker Scout ranks (Field Instrument Nº016)
   (kept client-side; derived from session.posts)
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
  const API = "/api";
  const subs = new Set();

  const state = {
    session: null,
    threads: {},      // boardId -> Thread[]  (list; posts filled in on open)
    threadById: {},   // threadId -> Thread   (with posts)
    online: [],
  };
  // in-flight guards so we don't double-fetch
  const fetching = { boards: {}, threads: {}, presence: false };

  let ws = null;
  let wsHandle = null;

  function emit() { subs.forEach((fn) => fn()); }

  function uuid() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    // fallback v4-ish
    return "xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx".replace(/x/g, () =>
      Math.floor(Math.random() * 16).toString(16));
  }

  async function api(method, path, body) {
    const res = await fetch(API + path, {
      method,
      credentials: "same-origin",
      headers: body ? { "content-type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
    if (!res.ok) {
      let msg = res.statusText;
      try { msg = (await res.json()).error || msg; } catch (e) {}
      const err = new Error(msg); err.status = res.status; throw err;
    }
    return res.status === 204 ? null : res.json();
  }

  /* ── live socket ─────────────────────────────────────────── */
  function connectWs(handle) {
    if (typeof WebSocket === "undefined") return;
    wsHandle = handle;
    try {
      const proto = location.protocol === "https:" ? "wss:" : "ws:";
      ws = new WebSocket(`${proto}//${location.host}/ws?handle=${encodeURIComponent(handle)}`);
    } catch (e) { return; }

    ws.onmessage = (ev) => {
      let msg; try { msg = JSON.parse(ev.data); } catch (e) { return; }
      if (msg.type === "presence") { state.online = msg.list; emit(); }
      else if (msg.type === "thread") { mergeThread(msg.boardId, msg.thread); }
      else if (msg.type === "post") { mergePost(msg.boardId, msg.threadId, msg.post); }
    };
    ws.onclose = () => { ws = null; setTimeout(() => { if (wsHandle) connectWs(wsHandle); }, 3000); };
    ws.onerror = () => { try { ws.close(); } catch (e) {} };
  }
  function wsSend(obj) { try { if (ws && ws.readyState === 1) ws.send(JSON.stringify(obj)); } catch (e) {} }

  /* ── cache mergers (dedupe by id) ────────────────────────── */
  function mergeThread(boardId, thread) {
    const list = state.threads[boardId];
    if (list && !list.some((t) => t.id === thread.id)) {
      state.threads[boardId] = [thread, ...list];
      emit();
    }
  }
  function mergePost(boardId, threadId, post) {
    const t = state.threadById[threadId];
    if (t) {
      if (!t.posts.some((p) => p.id === post.id)) {
        t.posts.push({ ...post, n: t.posts.length + 1 });
        t.replies = (t.replies || 0) + 1;
      }
    }
    const list = state.threads[boardId];
    const meta = list && list.find((x) => x.id === threadId);
    if (meta) meta.replies = (meta.replies || 0) + 1;
    emit();
  }

  /* ── background fetchers ─────────────────────────────────── */
  function fetchBoard(boardId) {
    if (fetching.boards[boardId]) return;
    fetching.boards[boardId] = true;
    api("GET", `/boards/${boardId}/threads`)
      .then((list) => { state.threads[boardId] = list; emit(); })
      .catch(() => {})
      .finally(() => { fetching.boards[boardId] = false; });
  }
  function fetchThread(threadId) {
    if (fetching.threads[threadId]) return;
    fetching.threads[threadId] = true;
    wsSend({ type: "watch", threadId });
    api("GET", `/threads/${threadId}`)
      .then((t) => { state.threadById[threadId] = t; emit(); })
      .catch(() => {})
      .finally(() => { fetching.threads[threadId] = false; });
  }
  function fetchPresence() {
    if (fetching.presence) return;
    fetching.presence = true;
    api("GET", "/presence")
      .then((list) => { state.online = list; emit(); })
      .catch(() => {})
      .finally(() => { fetching.presence = false; });
  }

  return {
    get() { return state; },
    subscribe(fn) { subs.add(fn); return () => subs.delete(fn); },

    session() { return state.session; },
    knownHandle() { try { return localStorage.getItem("switchboard.handle") || ""; } catch (e) { return ""; } },

    // login is called synchronously by the app; we kick the network and
    // optimistically seed a session so the menu/profile render right away.
    login(handle) {
      const had = state.session && state.session.handle === handle;
      state.session = state.session && had
        ? { ...state.session, calls: (state.session.calls || 1) + 1 }
        : { handle, joined: Date.now(), posts: 0, calls: 1 };
      try { localStorage.setItem("switchboard.handle", handle); } catch (e) {}
      emit();

      api("POST", "/session", { handle })
        .then((r) => { if (r && r.session) { state.session = r.session; emit(); } })
        .catch(() => {});

      connectWs(handle);
      fetchPresence();
      // warm the default board so MESSAGE BASES is instant
      fetchBoard(window.BOARDS[0].id);
      return had;
    },

    logoff() { wsHandle = null; if (ws) { try { ws.close(); } catch (e) {} ws = null; } },

    boardThreads(boardId) {
      if (!state.threads[boardId]) { fetchBoard(boardId); return []; }
      return state.threads[boardId];
    },

    getThread(boardId, threadId) {
      const cached = state.threadById[threadId];
      if (cached) return cached;
      fetchThread(threadId);
      // fall back to list metadata (no posts yet) so the header can render
      const meta = (state.threads[boardId] || []).find((t) => t.id === threadId);
      return meta ? { ...meta, boardId, posts: [] } : null;
    },

    createThread(boardId, subj, body) {
      const h = state.session.handle;
      const id = uuid();
      const now = Date.now();
      const thread = {
        id, subj: subj.trim(), by: h, loc: "your bench", replies: 0, hot: false, mine: true,
        boardId,
        posts: [{ id: uuid(), by: h, loc: "your bench", n: 1, ts: now, body: body.trim(), mine: true }],
      };
      // optimistic
      state.threadById[id] = thread;
      if (state.threads[boardId]) state.threads[boardId] = [thread, ...state.threads[boardId]];
      if (state.session) state.session = { ...state.session, posts: (state.session.posts || 0) + 1 };
      emit();

      api("POST", `/boards/${boardId}/threads`, { id, subject: subj, body })
        .then((server) => {
          state.threadById[server.id] = server;
          const list = state.threads[boardId];
          if (list) {
            const i = list.findIndex((t) => t.id === id);
            if (i >= 0) list[i] = server;
          }
          wsSend({ type: "watch", threadId: server.id });
          emit();
        })
        .catch(() => {/* keep optimistic copy; single-player fallback */});

      return id;
    },

    addReply(boardId, threadId, body, opts = {}) {
      const h = state.session ? state.session.handle : "GUEST";
      const id = uuid();
      const t = state.threadById[threadId];
      const text = String(body).trim();
      if (t) {
        t.posts.push({ id, by: h, loc: "your bench", n: t.posts.length + 1, ts: Date.now(), body: text, mine: true });
        t.replies = (t.replies || 0) + 1;
      }
      const meta = (state.threads[boardId] || []).find((x) => x.id === threadId);
      if (meta) meta.replies = (meta.replies || 0) + 1;
      if (state.session) state.session = { ...state.session, posts: (state.session.posts || 0) + 1 };
      emit();

      api("POST", `/threads/${threadId}/posts`, { id, body: text }).catch(() => {});
    },

    onlineList() {
      if (!state.online.length) fetchPresence();
      return state.online;
    },

    reset() {
      api("POST", "/reset").then(() => {
        state.threads = {}; state.threadById = {}; state.online = [];
        emit();
        fetchPresence();
        fetchBoard(window.BOARDS[0].id);
      }).catch(() => {});
    },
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
