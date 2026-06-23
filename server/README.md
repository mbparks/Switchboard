# SWITCHBOARD — Backend

A real, shared (multiplayer) backend for the SWITCHBOARD BBS prototype. It
replaces the prototype's browser-only `localStorage` store with a server so
posts, threads, presence, and accounts persist server-side and are visible
across all callers.

Built to the contract in the project root [`../README.md`](../README.md): the
client `SB.*` store now talks to this server instead of `localStorage`, and the
screens were left untouched.

## Stack

- **Node ≥ 22.5** with the built-in `node:sqlite` driver — **no native build
  step**.
- **Express** for the REST API.
- **`ws`** for the live WebSocket (presence + live thread posts).
- **SQLite** for storage. The schema mirrors the Postgres schema proposed in
  the root README; see [Porting to Postgres](#porting-to-postgres).

Only two runtime dependencies (`express`, `ws`).

## Run it

```bash
cd server
npm install
npm start            # http://localhost:3000  (ws://localhost:3000/ws)
```

The server also **serves the existing frontend** from the repo root, so the
whole board runs from one origin:

- open <http://localhost:3000> → the BBS, now backed by the API.

On first boot it creates `data/switchboard.db` and seeds the 8 boards plus the
prototype's seed threads/posts.

```bash
npm run dev          # same, with --watch auto-reload
npm test             # end-to-end HTTP tests (node --test, in-memory DB)
npm run seed         # wipe + re-seed the database to factory content
```

## Configuration (env)

| Var | Default | Meaning |
|-----|---------|---------|
| `PORT` | `3000` | HTTP/WS port |
| `SB_DB_FILE` | `data/switchboard.db` | SQLite file, or `:memory:` |
| `SB_SECRET` | dev value | HMAC secret for signing the device-token cookie — **set this in production** |
| `SB_STRICT_CLAIM` | off | `1` = hard handle claiming (re-using a handle from another device is rejected 409). Default is the friendly, passwordless prototype behavior. |
| `SB_ALLOW_RESET` | off | `1` = enable `POST /api/reset` (re-seed). Dev only. |

## REST API

All under `/api`. Identity is a signed `sb_token` **HttpOnly cookie** issued by
`POST /api/session` and required for writes.

| Method | Path | Body | Returns |
|--------|------|------|---------|
| `POST` | `/session` | `{ handle }` | `{ returning, session }` + sets cookie |
| `GET`  | `/session` | — | `{ session \| null }` (from cookie) |
| `GET`  | `/boards` | — | `Board[]` |
| `GET`  | `/boards/:boardId/threads` | — | `Thread[]` (no posts, newest-first) |
| `GET`  | `/threads/:threadId` | — | `Thread` + `Post[]` |
| `POST` | `/boards/:boardId/threads` | `{ subject, body, id? }` | `Thread` (201) |
| `POST` | `/threads/:threadId/posts` | `{ body, id? }` | `Post` (201) |
| `GET`  | `/presence` | — | `OnlineUser[]` |
| `POST` | `/presence/heartbeat` | `{ doing }` | `{ ok }` |
| `POST` | `/reset` | — | re-seed (guarded by `SB_ALLOW_RESET`) |

Notes:
- **`reply_count` / `post_count`** are server-maintained inside the insert
  transaction. Seed threads keep their inflated flavor `reply_count`; real new
  threads start at 0.
- **Ordering:** threads are newest-first by `last_at`, which is bumped on every
  new post so active threads rise.
- **`mine` / `YOURS`** is computed per request by comparing the post/thread
  author to the cookie's handle — never stored.
- **`op` / SYSOP badge** is set for posts by users with `is_op = true`
  (`SYSOP` and `N1HNP` from the seed content).
- **`id?`** lets the client supply a UUID for optimistic UI; the WebSocket echo
  is deduped against it. Non-UUID values are ignored and the server mints one.
- **Validation:** handles match `^[A-Z0-9_]{1,16}$`; subjects ≤ 80 chars;
  bodies ≤ 4000 chars; empty content rejected.
- **Rate limiting:** writes 20/min and logins 30/min per ip+handle (429 with
  `Retry-After`).

## WebSocket (`/ws`)

Connection lifetime is presence: on connect (with `?handle=…` or a `hello`
message) the caller is marked online; on disconnect they're removed. A
heartbeat ping/pong reaps dead sockets.

Client → server: `hello`, `doing`, `watch {threadId}`, `unwatch {threadId}`.
Server → client: `presence {list}`, `thread {boardId, thread}`,
`post {boardId, threadId, post}`, `hello-ok`.

The browser store (`../bbs-store.jsx`) maps these straight onto its existing
`subscribe()` → re-render pattern.

## Auth & abuse

The board is **passwordless** by design (matches the prototype): type a handle,
you're in. Hardening that ships:

- a signed HttpOnly **device-token cookie** that remembers your handle and
  authenticates writes (you can't post as `SYSOP` without having claimed it);
- **server-side validation** of every handle/subject/body;
- **rate limiting** on writes and logins.

Optional **strict claiming** (`SB_STRICT_CLAIM=1`) binds each handle to the
first device that used it and reserves the seed accounts. Left off by default to
preserve the friendly, suggestion-driven login UX. Magic-link / OAuth would slot
in at `POST /api/session` if you later want recoverable accounts.

## Layout

```
server/
├─ src/
│  ├─ server.js      HTTP + static frontend + WS upgrade wiring
│  ├─ routes.js      REST endpoints (/api)
│  ├─ store.js       data access; rows → client-shaped Thread/Post/Session
│  ├─ db.js          node:sqlite schema, migrations, transaction helper, seed
│  ├─ seed-data.js   canonical boards + seed threads (ported from bbs-data.jsx)
│  ├─ presence.js    presence table + Who's-Online list builder
│  ├─ realtime.js    WebSocket hub (presence + thread channels)
│  ├─ auth.js        passwordless claim + signed cookie token
│  ├─ validate.js    handle/subject/body validation
│  ├─ rate-limit.js  in-memory fixed-window limiter
│  └─ seed-cli.js    `npm run seed`
├─ test/api.test.js  end-to-end HTTP tests
└─ data/             SQLite file (gitignored)
```

## Porting to Postgres

The SQLite schema in `db.js` is a 1:1 shape match for the Postgres schema in the
root README. To switch:

1. Swap `node:sqlite` for a `pg` `Pool` in `db.js`; keep the same table/column
   names.
2. Change `INTEGER` epoch-ms columns to `timestamptz` (or keep `bigint` ms) and
   `0/1` booleans to real `boolean`.
3. Replace the `transaction()` helper with `BEGIN/COMMIT` over a pooled client,
   and make the `store.js` functions `async`.
4. `gen_random_uuid()` can replace the app-side `randomUUID()` defaults.

The REST/WS layer and the browser store don't change.
