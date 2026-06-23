# Handoff: Switchboard BBS — Backend Implementation

> **Status:** the backend described in this handoff is implemented in
> [`server/`](server/). It's a Node + Express + SQLite (`node:sqlite`) +
> WebSocket service that fulfills the store contract below, and it serves the
> existing frontend so the whole board runs from one origin. The browser store
> (`bbs-store.jsx`) is now network-backed instead of `localStorage`-backed.
> Quick start: `cd server && npm install && npm start`, then open
> <http://localhost:3000>. See [`server/README.md`](server/README.md).

## Overview
**Switchboard** is a dial-up-style bulletin board system (BBS) — Field Instrument Nº 037 for the mbparks.com maker community. It's a web app with a connect/login sequence, eight message areas ("bases"), threaded reading + posting, a new-topic composer, per-user rank progression, profiles, and a "who's online" view, all wrapped in a CRT terminal aesthetic.

The prototype is **fully functional client-side today**: it persists everything to the browser's `localStorage`. The goal of this handoff is to replace that browser-only store with a **real, shared backend** so that posts, threads, presence, and accounts are persisted server-side and visible across all callers (multiplayer), not just within one browser.

This README is self-sufficient: a developer who wasn't in the original conversation can implement the backend from this document alone.

---

## About the Design Files
The files in this bundle are **design references created in HTML/React (via Babel) prototypes** — they show the intended look, data model, and behavior. They are **not** meant to be shipped as-is into production.

The task is to **recreate this app in the target codebase's environment** (or pick an appropriate stack if none exists yet) and **stand up a real backend** behind it. The current client already defines a clean store interface (`SB.*`) that acts as a contract — the backend work is largely "make these methods talk to a server instead of `localStorage`," plus the server itself.

## Fidelity
**High-fidelity.** Final colors, typography, spacing, interactions, and copy are all in place. The frontend can be recreated pixel-for-pixel from the prototype; this handoff focuses on the **backend and the client↔server contract**.

---

## Current Architecture (what exists)

```
index ("Switchboard BBS.html")
├─ tweaks-panel.jsx   – the in-design Tweaks panel (visual only; not backend-relevant)
├─ bbs-data.jsx       – STATIC content: SYS constants, the 8 BOARDS, seed THREADS,
│                       ONLINE seed list, the dial-in HANDSHAKE lines, CRT components
├─ bbs-store.jsx      – THE STATE LAYER. A singleton `SB` over localStorage + a
│                       `useStore()` React hook (pub/sub). THIS is what the backend replaces.
├─ bbs-screens.jsx    – all screens (Connect, MainMenu ×2 variants, Boards, Thread,
│                       Who, Bulletin, Files, Profile, Logoff)
└─ bbs-app.jsx        – router + Tweaks wiring + mount
```

- **Persistence today:** `localStorage` key `switchboard.v2` holds the whole state blob; `switchboard.handle` holds the last handle for "welcome back."
- **No network, no auth, no other users.** Boards are hard-coded; threads seed from `bbs-data.jsx` on first run.
- The store exposes a small, deliberate API (below). Screens never touch `localStorage` directly — they only call `SB.*` and subscribe via `useStore()`. **Keep this boundary.** The cleanest migration swaps the body of each `SB` method for a network call and leaves the screens untouched.

---

## The Client Data Model (current shape — your schema should mirror this)

Top-level persisted state:
```ts
state = {
  v: 2,
  session: Session | null,
  threads: { [boardId: string]: Thread[] }   // newest first
}

Session = {
  handle: string,    // uppercase [A-Z0-9_], ≤16 chars, passwordless today
  joined: number,    // epoch ms
  posts:  number,    // count of the user's own posts (drives rank)
  calls:  number     // number of login sessions
}

Thread = {
  id:      string,   // unique
  subj:    string,   // subject line, ≤80 chars
  by:      string,   // author handle
  loc:     string,   // author "QTH"/location label, e.g. "Akron OH" or "your bench"
  replies: number,   // reply count (seed threads ship inflated counts for flavor)
  hot:     boolean,  // shows a HOT tag
  mine:    boolean,  // authored by current user (shows YOURS tag + ★)
  posts:   Post[]
}

Post = {
  by:   string,
  loc:  string,
  n:    number,      // 1-based ordinal (display only; client also uses array index)
  ts?:  number,      // epoch ms for live posts; seed posts use `ago` instead
  ago?: string,      // e.g. "3h" — only on seed content
  body: string,
  mine?: boolean,    // current user's post → YOU badge + green accent
  op?:   boolean     // SYSOP/operator post → SYSOP badge + amber accent
  // (an `ai` flag existed in an earlier version; AI callers have been removed)
}
```

### The 8 boards (static — seed these into a `boards` table)
| id | name | blurb | hue |
|----|------|-------|-----|
| `bench` | THE BENCH | general making · works in progress | amber |
| `instr` | FIELD INSTRUMENTS | the catalog · features · bug reports | cyan |
| `packet` | PACKET & WIRE | ham radio · RF · electronics | green |
| `dark` | THE DARKROOM | film · daguerreotype · the Nikon N60 | coral |
| `stacks` | THE STACKS | books · records · what's on the platter | amber |
| `elmer` | ELMER'S CORNER | ask an elmer · mentoring · first solder | cyan |
| `swap` | THE SWAP MEET | trade parts · gear · green shoe finds | green |
| `arcade` | THE ARCADE | Loss · Starship · Mothman · high scores | coral |

Each board also carries a `glyph`, `key` (hotkey letter), and a flavor `msgs` count. Full definitions are in `bbs-data.jsx` → `BOARDS`. Seed thread/post content is in `bbs-data.jsx` → `THREADS`.

### Rank ladder (derived from `session.posts`, client-side — keep or move server-side)
`FIRST SOLDER`(0) → `TINKERER`(2) → `BUILDER`(5) → `JOURNEYMAN`(10) → `MAKER`(20) → `OLD HAND`(40) → `ELMER`(75). See `bbs-store.jsx` → `RANKS` / `rankFor()` / `nextRank()`.

---

## The Store API (the contract to make network-backed)

These are the only methods the UI calls. File: `bbs-store.jsx`.

| Method | Current behavior | Backend mapping (suggested) |
|--------|------------------|------------------------------|
| `SB.login(handle)` | Creates/updates session, persists handle, returns `true` if returning caller | `POST /api/session` → upsert user, create session, return `{returning, session}` |
| `SB.knownHandle()` | Last handle from `localStorage` | Client keeps this locally (cookie/localStorage) OR `GET /api/session` from auth cookie |
| `SB.session()` | Current session object | From auth/session cookie |
| `SB.boardThreads(boardId)` | Threads for a board, newest first | `GET /api/boards/:boardId/threads` |
| `SB.getThread(boardId, threadId)` | One thread incl. all posts | `GET /api/threads/:threadId` |
| `SB.createThread(boardId, subj, body)` | Inserts thread + first post, bumps `posts`, returns new id | `POST /api/boards/:boardId/threads` → returns thread |
| `SB.addReply(boardId, threadId, body, opts)` | Appends a post, increments `replies`, bumps `posts` | `POST /api/threads/:threadId/posts` → returns post |
| `SB.onlineList()` | Seed list + current user injected | `GET /api/presence` (see WebSocket note) |
| `SB.subscribe(fn)` / `useStore()` | Pub/sub so React re-renders on any change | Keep client-side; trigger on fetch success and/or WS push |
| `SB.reset()` | Re-seed to factory content (dev/testing) | Admin-only or drop |

**Migration tactic:** make each method `async` and `await` the corresponding endpoint, then call the existing `emit()`/notify so subscribers re-render. The screens already handle async-ish flows (the removed AI path used `await`), so making these promise-based is low-risk. Add optimistic updates if you want the snappy local feel.

---

## Proposed Backend

Stack-agnostic; any of Node/Express, Next.js route handlers, Supabase/PostgREST, Rails, or Go will do. Recommended: **Postgres** + a thin REST layer + **WebSocket (or SSE)** for presence and live thread updates.

### SQL schema (Postgres)
```sql
create table users (
  handle      text primary key check (handle ~ '^[A-Z0-9_]{1,16}$'),
  loc         text,                 -- "QTH" / location label
  joined_at   timestamptz not null default now(),
  post_count  int not null default 0,
  call_count  int not null default 0,
  is_op       boolean not null default false
);

create table boards (
  id     text primary key,          -- 'bench', 'instr', ...
  name   text not null,
  blurb  text not null,
  glyph  text, hotkey text, hue text,
  sort   int not null default 0
);

create table threads (
  id          uuid primary key default gen_random_uuid(),
  board_id    text not null references boards(id),
  subject     text not null check (char_length(subject) <= 80),
  author      text not null references users(handle),
  hot         boolean not null default false,
  reply_count int not null default 0,
  created_at  timestamptz not null default now(),
  last_at     timestamptz not null default now()   -- for newest-first ordering
);
create index on threads (board_id, last_at desc);

create table posts (
  id         uuid primary key default gen_random_uuid(),
  thread_id  uuid not null references threads(id) on delete cascade,
  author     text not null references users(handle),
  body       text not null,
  is_op      boolean not null default false,
  created_at timestamptz not null default now()
);
create index on posts (thread_id, created_at);

-- presence: rows expire; refresh via heartbeat or WS connection lifetime
create table presence (
  handle     text primary key references users(handle),
  doing      text,                  -- "reading THE BENCH"
  node       int,
  seen_at    timestamptz not null default now()
);
```

### REST endpoints
```
POST   /api/session                       { handle } → { returning, session }
GET    /api/boards                        → Board[]
GET    /api/boards/:boardId/threads       → Thread[] (no posts; newest first)
GET    /api/threads/:threadId             → Thread + Post[]
POST   /api/boards/:boardId/threads       { subject, body } → Thread
POST   /api/threads/:threadId/posts       { body } → Post  (server sets last_at, reply_count++, post_count++)
GET    /api/presence                      → OnlineUser[]
POST   /api/presence/heartbeat            { doing }  (or derive from WS connection)
```
- **`reply_count` / `post_count`** are server-maintained (transaction on insert). The client's inflated seed reply counts are flavor only — start real threads at 0.
- **Ordering:** threads newest-first by `last_at` (bump on every new post so active threads rise). `mine`/`YOURS` is computed per-request by comparing `author` to the session handle (don't store it).
- **`op` flag:** posts by a user with `is_op = true` render with the SYSOP badge. Make `SYSOP`/`m.b. parks` an op account.

### Live updates (recommended)
- **Presence:** WebSocket connection lifetime = "online." On connect, upsert `presence`; on disconnect, delete. Broadcast the list to the Who's Online view. (SSE or short polling are acceptable fallbacks.)
- **Live threads:** broadcast new posts on a `thread:<id>` channel so an open thread updates without refetch. Maps directly onto the existing `useStore()` subscribe → re-render pattern.

### Auth & abuse (decide before launch)
The prototype is **passwordless** — anyone claims any handle. For a real shared board, pick one:
1. **Claim + cookie** (lowest friction): first use of a handle binds it to a session cookie / device token; reuse requires that token. Easy, weak.
2. **Magic-link email** or OAuth: real accounts, recoverable handles.
3. Keep passwordless but add: handle reservation for ops, rate limiting on `POST` routes, profanity/spam filtering, soft-delete + moderation for ops, and an audit trail.
At minimum add **rate limiting** and **server-side length/content validation** on thread/post creation. Handles must match `^[A-Z0-9_]{1,16}$`.

---

## Interactions & Behavior (for frontend re-creation)
- **Connect screen:** typewriter "dial-in" handshake (skippable via click or Enter), then a handle prompt. Prefills the remembered handle and greets returning callers.
- **Main menu:** two layout variants toggled by a Tweak — `console` (datasheet card grid, default) and `classic` (ANSI hotkey list with dotted leaders + blinking command prompt). Hotkeys M/W/F/G/B/P/O.
- **Boards:** left rail of 8 areas + thread list (newest first). "Post a new topic" opens an inline composer (subject + body) that creates a thread and opens it. Your own threads show a ★ and `YOURS` tag.
- **Thread:** posts in sequence with `#n`, handle, location, relative time; SYSOP/YOU badges. Reply box supports ⌘/Ctrl+Enter to send. Auto-scrolls to newest. (Posting persists; nothing auto-replies — the earlier AI-caller feature was removed.)
- **Profile:** live `posts`/`calls`/`joined` + current rank and "N more posts to <next rank>."
- **Who's Online:** node list with the current user injected and badged YOU.

## State Management (client)
- Single `SB` singleton + `useStore()` (a `useState` force-update subscribed to `SB`'s listener set). Every mutation calls `emit()` → persist → notify subscribers.
- Route state lives in `bbs-app.jsx` (`{name, boardId, threadId}`); not persisted.
- Tweaks (theme/fonts/layout/copy) are visual only — see `TWEAK_DEFAULTS` in `bbs-app.jsx`.

## Design Tokens
Defined as CSS variables in the `<style>` block of `Switchboard BBS.html`. Two themes via `[data-theme]`:
- **Dusk (default, dark)** — bg `#0c1020`/`#131828`, panels `#171d33`/`#1d2440`, lines `#2b3458`, ink `#e7e2cf`, dim `#9aa0bd`, faint `#5e6691`.
- **Day (light)** — bg `#d8d2c2`/`#e9e3d2`, panels `#f4efe2`/`#ece6d6`, ink `#2a2718`.
- **Accents** (ANSI palette, tweakable): amber `#f0b32e`, cyan `#5ad1c8`, green `#7ee08a`, coral `#f08a6b`.
- **Type:** display `VT323` (CRT pixel), UI `JetBrains Mono` (both Google Fonts). Radii 5–18px. CRT scanline + vignette + glow overlays are decorative.

## Assets
None external — no images. The banner is drawn with box-drawing characters in `bbs-data.jsx` → `Banner`. Fonts load from Google Fonts (VT323, JetBrains Mono; IBM Plex Mono / DM Mono / Silkscreen offered as Tweaks). The bundler thumbnail is an inline SVG in the HTML.

## Files (in this bundle)
- `Switchboard BBS.html` — entry point + all CSS/design tokens
- `bbs-data.jsx` — static content: boards, seed threads, constants (seed your DB from here)
- `bbs-store.jsx` — **the state layer to replace with the backend** (API contract lives here)
- `bbs-screens.jsx` — all screens
- `bbs-app.jsx` — router + mount
- `tweaks-panel.jsx` — Tweaks panel (visual only)
