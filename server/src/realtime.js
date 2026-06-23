// realtime.js — WebSocket hub for live presence + live threads.
//
// Protocol (JSON text frames). Client → server:
//   { type:"hello", handle, doing }   announce presence (handle also accepted
//                                     as a ?handle= query param on connect)
//   { type:"doing", doing }           update what you're doing
//   { type:"watch", threadId }        receive live posts for a thread
//   { type:"unwatch", threadId }
//
// Server → client:
//   { type:"presence", list:[...] }           broadcast on any presence change
//   { type:"thread", boardId, thread }        a new thread was created
//   { type:"post", boardId, threadId, post }  a new post landed (to watchers)
//   { type:"hello-ok", handle }

import { WebSocketServer } from "ws";
import { validHandle, normalizeHandle } from "./validate.js";
import { upsertPresence, touchPresence, removePresence, buildOnlineList } from "./presence.js";

export function createHub() {
  const wss = new WebSocketServer({ noServer: true });
  const watchers = new Map(); // threadId -> Set<ws>

  function send(ws, obj) {
    if (ws.readyState === ws.OPEN) {
      try { ws.send(JSON.stringify(obj)); } catch {}
    }
  }

  function broadcast(obj) {
    const msg = JSON.stringify(obj);
    for (const ws of wss.clients) if (ws.readyState === ws.OPEN) {
      try { ws.send(msg); } catch {}
    }
  }

  function broadcastPresence() {
    const msg = JSON.stringify({ type: "presence", list: buildOnlineList(null) });
    for (const ws of wss.clients) {
      if (ws.readyState !== ws.OPEN) continue;
      // personalize the `you` flag per socket
      if (ws.handle) {
        send(ws, { type: "presence", list: buildOnlineList(ws.handle) });
      } else {
        try { ws.send(msg); } catch {}
      }
    }
  }

  function setHandle(ws, rawHandle, doing) {
    const handle = normalizeHandle(rawHandle);
    if (!validHandle(handle)) return;
    ws.handle = handle;
    upsertPresence(handle, doing, null);
    send(ws, { type: "hello-ok", handle });
    broadcastPresence();
  }

  function watch(ws, threadId) {
    if (typeof threadId !== "string") return;
    if (!watchers.has(threadId)) watchers.set(threadId, new Set());
    watchers.get(threadId).add(ws);
    ws.watched.add(threadId);
  }

  function unwatch(ws, threadId) {
    watchers.get(threadId)?.delete(ws);
    ws.watched.delete(threadId);
  }

  wss.on("connection", (ws, req) => {
    ws.isAlive = true;
    ws.watched = new Set();
    ws.handle = null;

    // allow ?handle= on the upgrade URL for a zero-roundtrip hello
    try {
      const url = new URL(req.url, "http://localhost");
      const h = url.searchParams.get("handle");
      if (h) setHandle(ws, h, url.searchParams.get("doing"));
    } catch {}

    ws.on("pong", () => { ws.isAlive = true; if (ws.handle) touchPresence(ws.handle); });

    ws.on("message", (data) => {
      let msg;
      try { msg = JSON.parse(data.toString()); } catch { return; }
      if (!msg || typeof msg.type !== "string") return;
      switch (msg.type) {
        case "hello": setHandle(ws, msg.handle, msg.doing); break;
        case "doing": if (ws.handle) { touchPresence(ws.handle, String(msg.doing || "").slice(0, 60)); broadcastPresence(); } break;
        case "watch": watch(ws, msg.threadId); break;
        case "unwatch": unwatch(ws, msg.threadId); break;
      }
    });

    ws.on("close", () => {
      for (const tid of ws.watched) watchers.get(tid)?.delete(ws);
      if (ws.handle) { removePresence(ws.handle); broadcastPresence(); }
    });

    ws.on("error", () => {});
  });

  // heartbeat: terminate sockets that stop ponging
  const beat = setInterval(() => {
    for (const ws of wss.clients) {
      if (ws.isAlive === false) { try { ws.terminate(); } catch {} continue; }
      ws.isAlive = false;
      try { ws.ping(); } catch {}
    }
  }, 30_000);
  beat.unref?.();
  wss.on("close", () => clearInterval(beat));

  return {
    wss,
    handleUpgrade(req, socket, head) {
      wss.handleUpgrade(req, socket, head, (ws) => wss.emit("connection", ws, req));
    },
    // called by routes after a successful write
    emitNewThread(boardId, thread) { broadcast({ type: "thread", boardId, thread }); },
    emitNewPost(boardId, threadId, post) {
      const set = watchers.get(threadId);
      if (set) for (const ws of set) send(ws, { type: "post", boardId, threadId, post });
    },
    broadcastPresence,
  };
}
