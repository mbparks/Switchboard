// seed-data.js — canonical static content for SWITCHBOARD BBS.
//
// This is the server-side source of truth for the 8 boards plus the seed
// threads/posts that ship on a fresh database. It is a faithful port of the
// data blocks in ../../bbs-data.jsx (BOARDS / THREADS / ONLINE / SYS). The
// prototype's React components live only in the client; only the *data* is
// duplicated here so the backend can stand on its own.

export const SYS = {
  name: "SWITCHBOARD",
  no: "037",
  tagline: "a party line for the bench",
  sysop: "SYSOP",
  node: "01 of 04",
  baud: "2400",
  callers: 14223,
  location: "MOUNTAIN MARYLAND",
  callsign: "N1HNP",
  estab: "MMXXVI",
};

// The 8 message bases. `sort` preserves the catalog order; everything else
// mirrors bbs-data.jsx → BOARDS.
export const BOARDS = [
  { id: "bench",  key: "1", name: "THE BENCH",         glyph: "⚙", blurb: "general making · works in progress",      msgs: 1204, hue: "amber" },
  { id: "instr",  key: "2", name: "FIELD INSTRUMENTS", glyph: "⌖", blurb: "the catalog · features · bug reports",     msgs: 892,  hue: "cyan"  },
  { id: "packet", key: "3", name: "PACKET & WIRE",     glyph: "≈", blurb: "ham radio · RF · electronics",            msgs: 2310, hue: "green" },
  { id: "dark",   key: "4", name: "THE DARKROOM",      glyph: "◐", blurb: "film · daguerreotype · the Nikon N60",    msgs: 540,  hue: "coral" },
  { id: "stacks", key: "5", name: "THE STACKS",        glyph: "▤", blurb: "books · records · what's on the platter", msgs: 766,  hue: "amber" },
  { id: "elmer",  key: "6", name: "ELMER'S CORNER",    glyph: "✶", blurb: "ask an elmer · mentoring · first solder", msgs: 1011, hue: "cyan"  },
  { id: "swap",   key: "7", name: "THE SWAP MEET",     glyph: "⇄", blurb: "trade parts · gear · green shoe finds",   msgs: 433,  hue: "green" },
  { id: "arcade", key: "8", name: "THE ARCADE",        glyph: "▸", blurb: "Loss · Starship · Mothman · high scores", msgs: 318,  hue: "coral" },
];

// Seed threads keyed by board id. Note: `replies` are intentionally inflated
// for flavor (the prototype shipped them this way); they do NOT equal the
// number of seed posts. New, real threads start their reply_count at 0 and
// increment accurately. `ago` strings are converted to real timestamps on
// import so that newest-first ordering looks right out of the box.
export const THREADS = {
  bench: [
    { id: "t1", subj: "Re: gears, circuits, and bytes running wild — show your bench", by: "SOLDER_SMOKE", loc: "Akron OH", replies: 41, hot: true,
      posts: [
        { by: "SOLDER_SMOKE", loc: "Akron OH", n: 1, ago: "3h", body: "Cleared the bench for the first time since spring. One vise, one hot-air station, a tin of resistors sorted by nobody. Post yours — i want to see the chaos." },
        { by: "GEARHEAD81", loc: "Pittsburgh PA", n: 2, ago: "3h", body: "Mine is 90% coffee rings and 10% surface mount. The 10% is winning lately. Got the reflow profile dialed for the lead-free paste finally." },
        { by: "SYSOP", loc: "Mountain MD", n: 3, ago: "2h", op: true, body: "Bench is a state of mind. Mine has a Calcomp plotter wedged next to a Nikon and that is the whole personality of this place.\n\nKeep the contraptions weird." },
        { by: "K3WLR", loc: "Boulder CO", n: 4, ago: "58m", body: "+1 for weird. Currently soldering a theremin into a thrifted radio chassis. It hums at people. Working as intended." },
      ] },
    { id: "t2", subj: "anyone else keep a paper logbook for digital projects?", by: "INKWELL", loc: "Ithaca NY", replies: 18, hot: false,
      posts: [
        { by: "INKWELL", loc: "Ithaca NY", n: 1, ago: "1d", body: "Graph paper, mechanical pencil, one line per commit. My git history lies; the notebook never does. Am i alone here." },
        { by: "SYSOP", loc: "Mountain MD", n: 2, ago: "22h", op: true, body: "Not alone. The bench logbook is the source of truth. Pixels are for show; graphite is for record." },
      ] },
    { id: "t3", subj: "WIP: a clock that tells time in roman numerals only", by: "MMXXVI_FAN", loc: "Reno NV", replies: 7, hot: false,
      posts: [
        { by: "MMXXVI_FAN", loc: "Reno NV", n: 1, ago: "2d", body: "Nixie-adjacent but with little flip cards. Reads XI:XLVII right now. Nobody can tell the time but it looks incredible." },
      ] },
  ],
  instr: [
    { id: "t4", subj: "FEATURE: Periplus should sync with Milepost journals", by: "FIELDHAND", loc: "Bend OR", replies: 23, hot: true,
      posts: [
        { by: "FIELDHAND", loc: "Bend OR", n: 1, ago: "5h", body: "Nº008 Periplus and Nº003 Milepost overlap so much. A place-anchored note in Periplus should drop a pin in the Milepost journal. One bench, one record." },
        { by: "SYSOP", loc: "Mountain MD", n: 2, ago: "4h", op: true, body: "Logged on the bench. The instruments are meant to be independent but a shared place-index is reasonable. No promises on a date — they ship ~4 a year and the queue is long." },
        { by: "NULLSET", loc: "Austin TX", n: 3, ago: "3h", body: "please keep them offline-first though. half the appeal of the catalog is it works in a dead zone." },
      ] },
    { id: "t5", subj: "Bitwright Nº023 — DuckyScript export adds a trailing newline", by: "PAYLOAD", loc: "Reston VA", replies: 5, hot: false,
      posts: [
        { by: "PAYLOAD", loc: "Reston VA", n: 1, ago: "1d", body: "Minor: export tacks on an extra blank line that some parsers choke on. Workbench is otherwise flawless. Filing here instead of email per the manifest." },
      ] },
    { id: "t6", subj: "which field instrument do you actually reach for daily?", by: "DAILYDRIVER", loc: "Madison WI", replies: 31, hot: true,
      posts: [
        { by: "DAILYDRIVER", loc: "Madison WI", n: 1, ago: "8h", body: "For me it's Nº001 Ledger every single morning, then Nº007 Almanac. The rest are special-occasion. Curious what the daily-carry looks like for everyone else." },
      ] },
  ],
  packet: [
    { id: "t7", subj: "Worked 40m last night and the band was ON FIRE", by: "N1HNP", loc: "Mountain MD", replies: 27, hot: true,
      posts: [
        { by: "N1HNP", loc: "Mountain MD", n: 1, ago: "6h", op: true, body: "SFI was up, K index flat, and 40m opened like a door. Logged 30 contacts before midnight including a station in Tasmania on 5 watts. CW only. Hands still tingling." },
        { by: "DITDAH", loc: "Tucson AZ", n: 2, ago: "5h", body: "5 watts to VK?! that's the good stuff. what antenna?" },
        { by: "N1HNP", loc: "Mountain MD", n: 3, ago: "5h", op: true, body: "End-fed half-wave up in a maple, sloping toward the ridge. Cheapest part of the whole station and it outperforms everything." },
      ] },
    { id: "t8", subj: "newcomer: is packet radio worth learning in MMXXVI?", by: "FRESHKEY", loc: "Tulsa OK", replies: 14, hot: false,
      posts: [
        { by: "FRESHKEY", loc: "Tulsa OK", n: 1, ago: "1d", body: "Got my ticket last month. Everyone says packet is dead but this whole BBS is dial-up cosplay so clearly we like dead things here. Where do i start." },
      ] },
  ],
  dark: [
    { id: "t9", subj: "developing at home: Rodinal stand vs the usual", by: "STOPBATH", loc: "Portland ME", replies: 12, hot: false,
      posts: [
        { by: "STOPBATH", loc: "Portland ME", n: 1, ago: "2d", body: "One hour stand in Rodinal 1:100, two gentle inversions at 30 min. Grain like gravel but the tonality is unreal on HP5. Anyone else go this slow on purpose?" },
      ] },
    { id: "t10", subj: "the daguerreotype instrument got me into actual long exposure", by: "SLOWLIGHT", loc: "Taos NM", replies: 9, hot: true,
      posts: [
        { by: "SLOWLIGHT", loc: "Taos NM", n: 1, ago: "11h", body: "Nº013 measures exposures in hours and days. Started doing the same in real life with a pinhole on the porch. A whole afternoon collapsed into one frame. Changed how i see." },
      ] },
  ],
  stacks: [
    { id: "t11", subj: "on the platter right now — drop yours", by: "WAXWORKS", loc: "Detroit MI", replies: 53, hot: true,
      posts: [
        { by: "WAXWORKS", loc: "Detroit MI", n: 1, ago: "4h", body: "Johnny Cash — Hurt, for the ninth time today. The bench demands it." },
        { by: "SYSOP", loc: "Mountain MD", n: 2, ago: "3h", op: true, body: "Primus, Wynona's Big Brown Beaver. No notes. Vinyl encouraged per the operating conditions." },
      ] },
    { id: "t12", subj: "Project Hail Mary as a maker manifesto, discuss", by: "ROCKY", loc: "Logan UT", replies: 16, hot: false,
      posts: [
        { by: "ROCKY", loc: "Logan UT", n: 1, ago: "1d", body: "Guy solves everything with a bench, scrap, and stubbornness. That's the whole site's credo in a paperback. Fight me." },
      ] },
  ],
  elmer: [
    { id: "t13", subj: "[ASK] first time soldering SMD — what do i actually need", by: "GREENHORN", loc: "Fresno CA", replies: 22, hot: true,
      posts: [
        { by: "GREENHORN", loc: "Fresno CA", n: 1, ago: "7h", body: "0805 and bigger to start. I have an iron and hope. What's the smallest list of gear that doesn't suck?" },
        { by: "SYSOP", loc: "Mountain MD", n: 2, ago: "6h", op: true, body: "Flux. More flux. A fine tip, good light, tweezers you trust, and patience. Tin one pad, place, tack one corner, then the rest. You'll be fine. Everyone's first joint is a blob — that's how it goes." },
      ] },
    { id: "t14", subj: "an elmer is the most underrated word in this hobby", by: "GRATEFUL", loc: "Athens GA", replies: 8, hot: false,
      posts: [
        { by: "GRATEFUL", loc: "Athens GA", n: 1, ago: "2d", body: "Mine sat with me for three hours until i passed my exam. Pay it forward, everyone. Find someone greener than you and just answer the dumb question kindly." },
      ] },
  ],
  swap: [
    { id: "t15", subj: "[FS] box of mixed through-hole, name a fair price", by: "PARTSBIN", loc: "Erie PA", replies: 6, hot: false,
      posts: [
        { by: "PARTSBIN", loc: "Erie PA", n: 1, ago: "1d", body: "Cleaning the garage. Resistors, caps, a few hundred LEDs, some 7400-series logic. Ship from PA. Trades welcome — looking for a decent bench DMM." },
      ] },
    { id: "t16", subj: "[WTB] Calcomp plotter pens, any condition", by: "INKSTARVED", loc: "Dayton OH", replies: 3, hot: false,
      posts: [
        { by: "INKSTARVED", loc: "Dayton OH", n: 1, ago: "3d", body: "The Fortran instrument lit a fire and now i want the real thing. Dried out is fine, i'll refill. Long shot but this is the right crowd." },
      ] },
  ],
  arcade: [
    { id: "t17", subj: "MOTHMAN high score thread — current king is suspicious", by: "POINTPUSHER", loc: "Cleveland OH", replies: 19, hot: true,
      posts: [
        { by: "POINTPUSHER", loc: "Cleveland OH", n: 1, ago: "9h", body: "223,000 at the top of the board and the handle is literally SYSOP. The house always wins huh." },
        { by: "SYSOP", loc: "Mountain MD", n: 2, ago: "8h", op: true, body: "The house built the cabinet. The house gets a warm-up score. Beat it fair and i'll pin your handle to the welcome screen." },
      ] },
  ],
};

// Ambient "regulars" shown on the Who's Online board even with nobody live.
// Live WebSocket presence is layered on top of this (see presence.js).
export const ONLINE = [
  { handle: "SYSOP",        node: 1, doing: "tending the boards",       loc: "Mountain MD", op: true },
  { handle: "SOLDER_SMOKE", node: 2, doing: "reading THE BENCH",        loc: "Akron OH" },
  { handle: "N1HNP",        node: 3, doing: "posting to PACKET & WIRE", loc: "Mountain MD" },
  { handle: "WAXWORKS",     node: 4, doing: "browsing THE STACKS",      loc: "Detroit MI" },
];

// Parse a seed `ago` label ("3h", "58m", "2d", "1d") into an epoch-ms offset
// behind `now`, so seeded content sorts believably newest-first.
export function agoToMs(ago, now = Date.now()) {
  const m = /^(\d+)\s*([mhd])$/.exec(String(ago || "").trim());
  if (!m) return now;
  const n = Number(m[1]);
  const unit = m[2];
  const mult = unit === "m" ? 60e3 : unit === "h" ? 3600e3 : 86400e3;
  return now - n * mult;
}
