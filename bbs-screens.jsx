// bbs-screens.jsx — all SWITCHBOARD screens
const { useState, useEffect, useRef } = React;

/* ════════════════════════════════════════════════════════════
   SCREEN 1 — CONNECT / DIAL IN
   ════════════════════════════════════════════════════════════ */
function ConnectScreen({ onLogin }) {
  const [phase, setPhase] = useState("dialing"); // dialing → login
  const known = (window.SB && window.SB.knownHandle && window.SB.knownHandle()) || "";
  const [handle, setHandle] = useState(known);
  const inputRef = useRef(null);
  const lines = useTyper(window.HANDSHAKE, 230, () => setPhase("login"));

  useEffect(() => { if (phase === "login" && inputRef.current) inputRef.current.focus(); }, [phase]);

  // let callers skip the dial sequence (and rescue throttled timers)
  useEffect(() => {
    if (phase !== "dialing") return;
    function skip(e) {
      if (e.type === "keydown" && e.key !== "Enter" && e.key !== " ") return;
      setPhase("login");
    }
    window.addEventListener("keydown", skip);
    return () => window.removeEventListener("keydown", skip);
  }, [phase]);

  function submit(e) {
    e.preventDefault();
    onLogin(handle.trim().toUpperCase() || "GUEST" + Math.floor(Math.random() * 900 + 100));
  }

  return (
    <div className="screen connect" onClick={() => phase === "dialing" && setPhase("login")}>
      <div className="connect__crt">
        <Banner />
        <div className="connect__log">
          {lines.map((ln, i) => (
            <div key={i} className={"connect__line" + ((ln || "").includes("OK") ? " ok" : "") + ((ln || "").startsWith("CONNECT") || (ln || "").startsWith("CARRIER") ? " connect-ok" : "")}>
              {ln ? ln : "\u00A0"}
            </div>
          ))}
          {phase === "dialing" && <div className="connect__skip">press <span className="key">ENTER</span> to skip ▸</div>}
        </div>

        {phase === "login" && (
          <form className="login" onSubmit={submit}>
            <Rule />
            <div className="login__welcome">
              {known ? (
                <><span className="amber">WELCOME BACK, {known}.</span> press <span className="key">ENTER</span> to re-board — or type a new handle.</>
              ) : (
                <><span className="amber">NEW CALLER?</span> pick a handle and press <span className="key">ENTER</span>. No password — this is a friendly board.</>
              )}
            </div>
            <label className="login__field">
              <span className="login__label">LOGIN HANDLE:</span>
              <span className="login__inputwrap">
                <input
                  ref={inputRef}
                  className="login__input"
                  value={handle}
                  maxLength={16}
                  spellCheck={false}
                  autoComplete="off"
                  onChange={(e) => setHandle(e.target.value.replace(/[^A-Za-z0-9_]/g, "").toUpperCase())}
                  placeholder=""
                />
                {handle.length < 16 && <Cursor />}
              </span>
            </label>
            <div className="login__hint">
              suggestions: SOLDER_SMOKE · N1HNP · INKWELL · GREENHORN
            </div>
            <button type="submit" className="login__go">
              ◂ CONNECT TO {window.SYS.name} ▸
            </button>
          </form>
        )}
      </div>
    </div>
  );
}

/* ════════════════════════════════════════════════════════════
   SHARED — the menu actions
   ════════════════════════════════════════════════════════════ */
const MENU = [
  { key: "M", id: "boards",   label: "MESSAGE BASES",  desc: "8 areas · read & post",         glyph: "✉" },
  { key: "W", id: "who",      label: "WHO'S ONLINE",   desc: "see who's dialed in",           glyph: "◉" },
  { key: "F", id: "files",    label: "FILE LIBRARY",   desc: "schematics · firmware · art",   glyph: "▤" },
  { key: "G", id: "arcade",   label: "DOOR GAMES",     desc: "Loss · Starship · Mothman",     glyph: "▸" },
  { key: "B", id: "bulletin", label: "BENCH BULLETIN", desc: "word from the SYSOP",           glyph: "✶" },
  { key: "P", id: "profile",  label: "YOUR PROFILE",   desc: "stats & preferences",           glyph: "☺" },
  { key: "O", id: "logoff",   label: "LOG OFF",        desc: "drop carrier",                  glyph: "⏻" },
];

function StatGrid() {
  return (
    <div className="statgrid">
      <div className="statgrid__cell"><span className="statgrid__k">CALLERS</span><span className="statgrid__v">{window.SYS.callers.toLocaleString()}</span></div>
      <div className="statgrid__cell"><span className="statgrid__k">NODE</span><span className="statgrid__v">{window.SYS.node}</span></div>
      <div className="statgrid__cell"><span className="statgrid__k">BAUD</span><span className="statgrid__v">{window.SYS.baud}</span></div>
      <div className="statgrid__cell"><span className="statgrid__k">SYSOP</span><span className="statgrid__v">M.B. PARKS</span></div>
      <div className="statgrid__cell"><span className="statgrid__k">QTH</span><span className="statgrid__v">{window.SYS.callsign}</span></div>
      <div className="statgrid__cell"><span className="statgrid__k">EST.</span><span className="statgrid__v">{window.SYS.estab}</span></div>
    </div>
  );
}

/* ════════════════════════════════════════════════════════════
   SCREEN 2 — MAIN MENU  (variant A: BULLETIN / classic ANSI)
   ════════════════════════════════════════════════════════════ */
function MenuClassic({ handle, go, copy }) {
  return (
    <div className="screen menu menu--classic">
      <Banner small />
      <div className="menu__greet">
        {copy.greeting} <span className="amber">{handle}</span>. {copy.subgreeting}
      </div>
      <StatGrid />
      <Rule />
      <div className="menu__list" role="menu">
        {MENU.map((m) => (
          <button key={m.id} className="mrow" role="menuitem" onClick={() => go(m.id)}>
            <span className="mrow__key">[{m.key}]</span>
            <span className="mrow__glyph">{m.glyph}</span>
            <span className="mrow__label">{m.label}</span>
            <span className="mrow__dots" aria-hidden="true" />
            <span className="mrow__desc">{m.desc}</span>
          </button>
        ))}
      </div>
      <Rule />
      <div className="menu__prompt">
        <span className="menu__promptlabel">Command [{MENU.map((m) => m.key).join(",")}]:</span> <Cursor />
      </div>
    </div>
  );
}

/* ════════════════════════════════════════════════════════════
   SCREEN 2 — MAIN MENU  (variant B: CONSOLE / tradigital datasheet)
   ════════════════════════════════════════════════════════════ */
function MenuConsole({ handle, go, copy }) {
  return (
    <div className="screen menu menu--console">
      <div className="console__head">
        <div className="console__title">
          <div className="console__no">Nº {window.SYS.no}</div>
          <div>
            <h1 className="console__name">{window.SYS.name}</h1>
            <div className="console__tag">{window.SYS.tagline}</div>
          </div>
        </div>
        <div className="console__readout">
          <div className="readout__row"><span>CARRIER</span><b className="green">2400/ARQ</b></div>
          <div className="readout__row"><span>OPERATOR</span><b>{handle}</b></div>
          <div className="readout__row"><span>CALLERS</span><b>{window.SYS.callers.toLocaleString()}</b></div>
          <div className="readout__row"><span>QTH</span><b>{window.SYS.callsign}</b></div>
        </div>
      </div>
      <div className="console__greet">{copy.greeting} <span className="amber">{handle}</span>. {copy.subgreeting}</div>
      <div className="console__grid">
        {MENU.map((m) => (
          <button key={m.id} className="card" onClick={() => go(m.id)}>
            <span className="card__key">{m.key}</span>
            <span className="card__glyph">{m.glyph}</span>
            <span className="card__label">{m.label}</span>
            <span className="card__desc">{m.desc}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

/* ════════════════════════════════════════════════════════════
   SCREEN 3 — MESSAGE BASES (board list + thread list)
   ════════════════════════════════════════════════════════════ */
function BoardsScreen({ openThread }) {
  const store = useStore();
  const [active, setActive] = useState(window.BOARDS[0].id);
  const [composing, setComposing] = useState(false);
  const [subj, setSubj] = useState("");
  const [body, setBody] = useState("");
  const board = window.BOARDS.find((b) => b.id === active);
  const threads = store.boardThreads(active);

  function submitTopic(e) {
    e.preventDefault();
    if (!subj.trim() || !body.trim()) return;
    const id = store.createThread(active, subj, body);
    setSubj(""); setBody(""); setComposing(false);
    openThread(active, id);
  }

  return (
    <div className="screen boards">
      <div className="boards__head">
        <h2 className="screen__title">✉ MESSAGE BASES</h2>
        <span className="screen__subtitle">choose an area, then a topic — newest at top</span>
      </div>
      <div className="boards__body">
        <nav className="boards__rail">
          {window.BOARDS.map((b) => (
            <button key={b.id} className={"brail" + (b.id === active ? " is-active" : "") + " hue-" + b.hue} onClick={() => { setActive(b.id); setComposing(false); }}>
              <span className="brail__glyph">{b.glyph}</span>
              <span className="brail__name">{b.name}</span>
              <span className="brail__msgs">{b.msgs.toLocaleString()}</span>
            </button>
          ))}
        </nav>
        <div className="boards__threads">
          <div className={"threadhead hue-" + board.hue}>
            <span className="threadhead__glyph">{board.glyph}</span>
            <span className="threadhead__name">{board.name}</span>
            <span className="threadhead__blurb">{board.blurb}</span>
          </div>

          {composing ? (
            <form className="composer" onSubmit={submitTopic}>
              <div className="composer__label">＋ NEW TOPIC IN {board.name}</div>
              <input className="composer__subj" value={subj} onChange={(e) => setSubj(e.target.value)} placeholder="subject line…" maxLength={80} autoFocus spellCheck={false} />
              <textarea className="composer__body" value={body} onChange={(e) => setBody(e.target.value)} placeholder="say your piece… the regulars are listening" rows={4} spellCheck={false} />
              <div className="composer__actions">
                <button type="button" className="composer__cancel" onClick={() => setComposing(false)}>CANCEL</button>
                <button type="submit" className="reply__send" disabled={!subj.trim() || !body.trim()}>POST TOPIC ▸</button>
              </div>
            </form>
          ) : (
            <>
              <div className="threadlist__cols">
                <span aria-hidden="true"></span>
                <span className="col-subj">SUBJECT</span>
                <span className="col-by">FROM</span>
                <span className="col-re">RE</span>
              </div>
              {threads.map((t) => (
                <button key={t.id} className="trow" onClick={() => openThread(active, t.id)}>
                  <span className="trow__bullet" aria-hidden="true">{t.mine ? "★" : t.hot ? "▸" : "·"}</span>
                  <span className="trow__subj">
                    {t.hot && <span className="tag-hot">HOT</span>}
                    {t.mine && <span className="tag-mine">YOURS</span>}
                    {t.subj}
                  </span>
                  <span className="trow__by">{t.by}<span className="trow__loc">{t.loc}</span></span>
                  <span className="trow__re">{t.replies}</span>
                </button>
              ))}
              <button className="newpost" onClick={() => setComposing(true)}>＋ POST A NEW TOPIC TO {board.name}</button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

/* ════════════════════════════════════════════════════════════
   SCREEN 4 — THREAD VIEW + REPLY
   ════════════════════════════════════════════════════════════ */
function ThreadScreen({ boardId, threadId, handle, back }) {
  const store = useStore();
  const board = window.BOARDS.find((b) => b.id === boardId);
  const thread = store.getThread(boardId, threadId);
  const [draft, setDraft] = useState("");
  const endRef = useRef(null);

  useEffect(() => {
    if (endRef.current) endRef.current.scrollIntoView({ block: "nearest" });
  }, [thread && thread.posts.length]);

  if (!thread) return null;
  const posts = thread.posts;

  function post(e) {
    e.preventDefault();
    const body = draft.trim();
    if (!body) return;
    store.addReply(boardId, threadId, body);
    setDraft("");
  }

  return (
    <div className="screen thread">
      <div className="thread__head">
        <button className="backbtn" onClick={back}>◂ BASES</button>
        <span className={"thread__crumb hue-" + board.hue}>{board.glyph} {board.name}</span>
        <span className="thread__count">{posts.length} {posts.length === 1 ? "MSG" : "MSGS"}</span>
      </div>
      <h2 className="thread__subj">{thread.subj}</h2>
      <Rule />
      <div className="thread__scroll">
        {posts.map((p, i) => (
          <article key={i} className={"post" + (p.op ? " post--op" : "") + (p.mine ? " post--mine" : "")}>
            <div className="post__gutter">
              <span className="post__no">#{i + 1}</span>
            </div>
            <div className="post__body">
              <header className="post__meta">
                <span className={"post__by" + (p.op ? " amber" : "")}>{p.by}{p.op && <span className="badge-op">SYSOP</span>}{p.mine && <span className="badge-you">YOU</span>}</span>
                <span className="post__loc">{p.loc}</span>
                <span className="post__ago">{rel(p)}</span>
              </header>
              <div className="post__text">{p.body.split("\n\n").map((para, j) => <p key={j}>{para}</p>)}</div>
            </div>
          </article>
        ))}
        <div ref={endRef} />
      </div>
      <form className="reply" onSubmit={post}>
        <div className="reply__label">▾ REPLY AS <span className="amber">{handle}</span></div>
        <div className="reply__inputwrap">
          <textarea
            className="reply__input"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) post(e); }}
            placeholder="type your message… 80 columns, be kind. ⌘↵ to send"
            rows={2}
            spellCheck={false}
          />
        </div>
        <div className="reply__actions">
          <span className="reply__cols">{draft.length} chars</span>
          <button type="submit" className="reply__send" disabled={!draft.trim()}>POST ▸</button>
        </div>
      </form>
    </div>
  );
}

/* ════════════════════════════════════════════════════════════
   SECONDARY SCREENS — Who / Bulletin / Files / Profile
   ════════════════════════════════════════════════════════════ */
function PanelScreen({ title, subtitle, children, back }) {
  return (
    <div className="screen panel">
      <div className="thread__head">
        <button className="backbtn" onClick={back}>◂ MENU</button>
      </div>
      <h2 className="screen__title">{title}</h2>
      <span className="screen__subtitle">{subtitle}</span>
      <Rule />
      <div className="panel__body">{children}</div>
    </div>
  );
}

function WhoScreen({ back }) {
  const store = useStore();
  const list = store.onlineList();
  return (
    <PanelScreen title="◉ WHO'S ONLINE" subtitle={`${list.length} of 4 nodes active right now`} back={back}>
      <div className="who">
        <div className="who__cols"><span>NODE</span><span>HANDLE</span><span>DOING</span><span>QTH</span></div>
        {list.map((u) => (
          <div key={u.handle} className={"who__row" + (u.op ? " who__row--op" : "") + (u.you ? " who__row--you" : "")}>
            <span className="who__node">{u.node}</span>
            <span className="who__handle">{u.handle}{u.op && <span className="badge-op">SYSOP</span>}{u.you && <span className="badge-you">YOU</span>}</span>
            <span className="who__doing">{u.doing}</span>
            <span className="who__loc">{u.loc}</span>
          </div>
        ))}
      </div>
      <p className="panel__note">paging the SYSOP is enabled between sunrise and the second cup of coffee.</p>
    </PanelScreen>
  );
}

function BulletinScreen({ back }) {
  return (
    <PanelScreen title="✶ BENCH BULLETIN" subtitle="word from the SYSOP · posted MMXXVI.06" back={back}>
      <div className="bulletin">
        <p><span className="amber">Welcome to SWITCHBOARD.</span> This is Field Instrument Nº {window.SYS.no} — a message base for makers, hams, photographers, and anyone who keeps a logbook in graphite.</p>
        <p>House rules are short: be an elmer to someone greener than you. Keep it offline-first in spirit. No B.S. — tolerance is rated at 0.001 of nominal.</p>
        <p>The board runs on the bench between solder fumes and CW. Expect downtime when the bands are open or the darkroom light is on.</p>
        <p className="bulletin__sig">— {window.SYS.sysop}, {window.SYS.location} · {window.SYS.callsign}</p>
      </div>
    </PanelScreen>
  );
}

function FilesScreen({ back }) {
  const files = [
    { n:"ENDFED-40M.SCH",   sz:"14K", d:"end-fed half-wave, the maple-tree special" },
    { n:"REFLOW-LEADFREE.TXT", sz:"3K", d:"the paste profile that finally worked" },
    { n:"PLOTTER-FORTRAN.F", sz:"22K", d:"Calcomp pen routines, by way of 1981" },
    { n:"MOTHMAN-CABINET.STL", sz:"1.1M", d:"the arcade cab, printable" },
    { n:"RODINAL-STAND.PDF", sz:"88K", d:"the one-hour developing notes" },
  ];
  return (
    <PanelScreen title="▤ FILE LIBRARY" subtitle="schematics · firmware · darkroom notes · GPL-3.0" back={back}>
      <div className="files">
        <div className="files__cols"><span>FILENAME</span><span>SIZE</span><span>DESCRIPTION</span></div>
        {files.map((f) => (
          <div key={f.n} className="files__row">
            <span className="files__name">{f.n}</span>
            <span className="files__sz">{f.sz}</span>
            <span className="files__d">{f.d}</span>
          </div>
        ))}
      </div>
      <p className="panel__note">files fetched live, kept in the browser. nothing leaves the bench.</p>
    </PanelScreen>
  );
}

function ProfileScreen({ handle, back }) {
  const store = useStore();
  const s = store.session() || { posts: 0, calls: 1, joined: Date.now() };
  const rank = rankFor(s.posts);
  const next = nextRank(s.posts);
  const joined = new Date(s.joined).toLocaleDateString("en-US", { month: "short", day: "numeric" });
  return (
    <PanelScreen title="☺ YOUR PROFILE" subtitle={`operator record for ${handle}`} back={back}>
      <div className="statgrid statgrid--profile">
        <div className="statgrid__cell"><span className="statgrid__k">HANDLE</span><span className="statgrid__v amber">{handle}</span></div>
        <div className="statgrid__cell"><span className="statgrid__k">RANK</span><span className="statgrid__v">{rank.name}</span></div>
        <div className="statgrid__cell"><span className="statgrid__k">POSTS</span><span className="statgrid__v">{s.posts}</span></div>
        <div className="statgrid__cell"><span className="statgrid__k">CALLS</span><span className="statgrid__v">{s.calls}</span></div>
        <div className="statgrid__cell"><span className="statgrid__k">JOINED</span><span className="statgrid__v">{joined}</span></div>
        <div className="statgrid__cell"><span className="statgrid__k">FLAIR</span><span className="statgrid__v">⚙ {rank.name === "ELMER" ? "ELMER" : "RISING"}</span></div>
      </div>
      {next ? (
        <p className="panel__note">{next.at - s.posts} more {next.at - s.posts === 1 ? "post" : "posts"} to reach <span className="amber">{next.name}</span> — the board remembers everything you write.</p>
      ) : (
        <p className="panel__note">you've reached <span className="amber">ELMER</span>, the top rank. now go sit with someone greener.</p>
      )}
    </PanelScreen>
  );
}

function LogoffScreen({ onReconnect, handle }) {
  return (
    <div className="screen logoff">
      <div className="connect__crt">
        <pre className="logoff__art" aria-hidden="true">{
`NO CARRIER

73 de ${window.SYS.callsign}
session closed — ${new Date().toLocaleTimeString()}`}</pre>
        <p className="logoff__msg">
          thanks for dialing in, <span className="amber">{handle}</span>.<br />
          the bench is always warm. come back when the bands are open.
        </p>
        <button className="login__go" onClick={onReconnect}>◂ RE-DIAL {window.SYS.name} ▸</button>
      </div>
    </div>
  );
}

Object.assign(window, {
  ConnectScreen, MenuClassic, MenuConsole, BoardsScreen, ThreadScreen,
  WhoScreen, BulletinScreen, FilesScreen, ProfileScreen, LogoffScreen,
});
