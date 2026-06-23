// api.test.js — end-to-end HTTP tests. Boots the real server on an ephemeral
// port with an in-memory database and drives it over fetch, threading the
// session cookie through like a browser would.
//
//   node --test

import { test, before, after } from "node:test";
import assert from "node:assert/strict";

process.env.PORT = "0";
process.env.SB_DB_FILE = ":memory:";
process.env.SB_ALLOW_RESET = "1";

const { server } = await import("../src/server.js");
await new Promise((r) => (server.listening ? r() : server.once("listening", r)));
const base = `http://localhost:${server.address().port}`;

after(() => server.close());

// minimal cookie jar
function jar() {
  let cookie = "";
  return {
    async req(method, path, body) {
      const res = await fetch(base + path, {
        method,
        headers: { "content-type": "application/json", ...(cookie ? { cookie } : {}) },
        body: body == null ? undefined : JSON.stringify(body),
      });
      const sc = res.headers.get("set-cookie");
      if (sc) cookie = sc.split(";")[0];
      const text = await res.text();
      let json; try { json = JSON.parse(text); } catch { json = text; }
      return { status: res.status, json };
    },
  };
}

test("boards list ships all 8 in catalog order", async () => {
  const j = jar();
  const { status, json } = await j.req("GET", "/api/boards");
  assert.equal(status, 200);
  assert.equal(json.length, 8);
  assert.equal(json[0].id, "bench");
  assert.equal(json[7].id, "arcade");
});

test("seed thread carries posts and flavor reply_count", async () => {
  const j = jar();
  const { json } = await j.req("GET", "/api/threads/t1");
  assert.equal(json.subj.startsWith("Re: gears"), true);
  assert.equal(json.replies, 41);
  assert.equal(json.posts.length, 4);
  assert.equal(json.posts[2].op, true); // SYSOP post
  assert.equal(json.posts[0].n, 1);
});

test("rejects bad handles, accepts good ones", async () => {
  const j = jar();
  const bad = await j.req("POST", "/api/session", { handle: "no spaces!" });
  assert.equal(bad.status, 400);
  const ok = await j.req("POST", "/api/session", { handle: "tinker_99" });
  assert.equal(ok.status, 200);
  assert.equal(ok.json.session.handle, "TINKER_99"); // normalized upper
  assert.equal(ok.json.returning, false);
});

test("must be dialed in to post", async () => {
  const j = jar();
  const res = await j.req("POST", "/api/boards/bench/threads", { subject: "hi", body: "yo" });
  assert.equal(res.status, 401);
});

test("create thread, reply, and watch counters move", async () => {
  const j = jar();
  await j.req("POST", "/api/session", { handle: "BUILDER_X" });

  const created = await j.req("POST", "/api/boards/bench/threads", {
    subject: "my first contraption", body: "it hums at people. working as intended.",
  });
  assert.equal(created.status, 201);
  assert.equal(created.json.mine, true);
  assert.equal(created.json.replies, 0);
  assert.equal(created.json.posts.length, 1);
  const tid = created.json.id;

  // appears newest-first on the board
  const list = await j.req("GET", "/api/boards/bench/threads");
  assert.equal(list.json[0].id, tid);
  assert.equal(list.json[0].mine, true);

  const reply = await j.req("POST", `/api/threads/${tid}/posts`, { body: "second the motion" });
  assert.equal(reply.status, 201);
  assert.equal(reply.json.n, 2);

  const after = await j.req("GET", `/api/threads/${tid}`);
  assert.equal(after.json.replies, 1);
  assert.equal(after.json.posts.length, 2);

  // post_count drove the session (2 posts = thread + reply)
  const sess = await j.req("GET", "/api/session");
  assert.equal(sess.json.session.posts, 2);
});

test("client-supplied uuid is honored (optimistic dedupe)", async () => {
  const j = jar();
  await j.req("POST", "/api/session", { handle: "OPTIMIST" });
  const id = "11111111-2222-4333-8444-555555555555";
  const created = await j.req("POST", "/api/boards/swap/threads", { id, subject: "[FS] flux", body: "lots of it" });
  assert.equal(created.json.id, id);
});

test("validation rejects empty + oversized content", async () => {
  const j = jar();
  await j.req("POST", "/api/session", { handle: "VALIDATOR" });
  const empty = await j.req("POST", "/api/boards/bench/threads", { subject: "  ", body: "x" });
  assert.equal(empty.status, 400);
  const big = await j.req("POST", "/api/boards/bench/threads", { subject: "x".repeat(81), body: "x" });
  assert.equal(big.status, 400);
});

test("op badge attaches to operator posts", async () => {
  const j = jar();
  // logging in as a seed op account works in default (non-strict) mode
  await j.req("POST", "/api/session", { handle: "SYSOP" });
  const created = await j.req("POST", "/api/boards/bench/threads", { subject: "house rules", body: "be kind." });
  assert.equal(created.json.posts[0].op, true);
});

test("presence reflects the caller", async () => {
  const j = jar();
  await j.req("POST", "/api/session", { handle: "NETOP" });
  await j.req("POST", "/api/presence/heartbeat", { doing: "reading THE BENCH" });
  const pres = await j.req("GET", "/api/presence");
  const me = pres.json.find((u) => u.handle === "NETOP");
  assert.ok(me, "caller present");
  assert.equal(me.you, true);
});
