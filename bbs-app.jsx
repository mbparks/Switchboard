// bbs-app.jsx — router, tweaks, mount
const { useState, useEffect } = React;

const TWEAK_DEFAULTS = /*EDITMODE-BEGIN*/{
  "menuLayout": "console",
  "theme": "dusk",
  "accent": "#f0b32e",
  "palette": ["#f0b32e", "#5ad1c8", "#7ee08a", "#f08a6b"],
  "uiFont": "'JetBrains Mono', monospace",
  "displayFont": "'VT323', monospace",
  "scanlines": true,
  "glow": true,
  "greeting": "Good evening,",
  "subgreeting": "the bench is warm and the boards are open."
}/*EDITMODE-END*/;

function App() {
  const [t, setTweak] = useTweaks(TWEAK_DEFAULTS);
  const [handle, setHandle] = useState(null);
  const [route, setRoute] = useState({ name: "connect" });

  // apply theme + tweak vars to :root
  useEffect(() => {
    const r = document.documentElement;
    r.dataset.theme = t.theme;
    r.style.setProperty("--accent", t.accent);
    const pal = t.palette || TWEAK_DEFAULTS.palette;
    r.style.setProperty("--c-amber", pal[0]);
    r.style.setProperty("--c-cyan", pal[1]);
    r.style.setProperty("--c-green", pal[2]);
    r.style.setProperty("--c-coral", pal[3]);
    r.style.setProperty("--ui-font", t.uiFont);
    r.style.setProperty("--display-font", t.displayFont);
    r.dataset.scanlines = t.scanlines ? "on" : "off";
    r.dataset.glow = t.glow ? "on" : "off";
  }, [t]);

  // live clock in status bar
  useEffect(() => {
    function tick() {
      document.querySelectorAll("[data-clock]").forEach((el) => {
        el.textContent = new Date().toLocaleTimeString("en-GB");
      });
    }
    tick();
    const iv = setInterval(tick, 1000);
    return () => clearInterval(iv);
  });

  function go(id) {
    if (id === "boards") setRoute({ name: "boards" });
    else if (id === "logoff") setRoute({ name: "logoff" });
    else setRoute({ name: id });
  }

  const copy = { greeting: t.greeting, subgreeting: t.subgreeting };

  // ── connect screen (full takeover, no chrome) ──
  if (!handle || route.name === "connect") {
    return (
      <Shell t={t} setTweak={setTweak} bare>
        <ConnectScreen onLogin={(h) => { SB.login(h); setHandle(h); setRoute({ name: "menu" }); }} />
      </Shell>
    );
  }

  if (route.name === "logoff") {
    return (
      <Shell t={t} setTweak={setTweak} bare>
        <LogoffScreen handle={handle} onReconnect={() => { setHandle(null); setRoute({ name: "connect" }); }} />
      </Shell>
    );
  }

  let body, here = "MAIN MENU";
  switch (route.name) {
    case "menu":
      body = t.menuLayout === "classic"
        ? <MenuClassic handle={handle} go={go} copy={copy} />
        : <MenuConsole handle={handle} go={go} copy={copy} />;
      here = "MAIN MENU";
      break;
    case "boards":
      body = <BoardsScreen openThread={(b, th) => setRoute({ name: "thread", boardId: b, threadId: th })} />;
      here = "MESSAGE BASES";
      break;
    case "thread":
      body = <ThreadScreen boardId={route.boardId} threadId={route.threadId} handle={handle} back={() => setRoute({ name: "boards" })} />;
      here = "READING";
      break;
    case "who":      body = <WhoScreen back={() => setRoute({ name: "menu" })} />; here = "WHO'S ONLINE"; break;
    case "bulletin": body = <BulletinScreen back={() => setRoute({ name: "menu" })} />; here = "BULLETIN"; break;
    case "files":    body = <FilesScreen back={() => setRoute({ name: "menu" })} />; here = "FILE LIBRARY"; break;
    case "profile":  body = <ProfileScreen handle={handle} back={() => setRoute({ name: "menu" })} />; here = "PROFILE"; break;
    case "arcade":   body = <ArcadeScreen back={() => setRoute({ name: "menu" })} />; here = "DOOR GAMES"; break;
    default:         body = <MenuConsole handle={handle} go={go} copy={copy} />;
  }

  return (
    <Shell t={t} setTweak={setTweak} handle={handle} here={here} onHome={() => setRoute({ name: "menu" })} showHome={route.name !== "menu"}>
      {body}
    </Shell>
  );
}

// door-games placeholder screen reusing PanelScreen
function ArcadeScreen({ back }) {
  const games = [
    { n:"LOSS",     d:"a four-panel descent",            score:"—" },
    { n:"STARSHIP", d:"hold the line at lightspeed",     score:"98,400" },
    { n:"MOTHMAN",  d:"point Pleasant, after dark",      score:"223,000" },
  ];
  return (
    <PanelScreen title="▸ DOOR GAMES" subtitle="step through the door — scores kept on the board" back={back}>
      <div className="files">
        <div className="files__cols"><span>GAME</span><span>HIGH</span><span>DESCRIPTION</span></div>
        {games.map((g) => (
          <div key={g.n} className="files__row files__row--game">
            <span className="files__name amber">▸ {g.n}</span>
            <span className="files__sz">{g.score}</span>
            <span className="files__d">{g.d}</span>
          </div>
        ))}
      </div>
      <p className="panel__note">doors open in the arcade at mbparks.com/arcade — high scores sync back here.</p>
    </PanelScreen>
  );
}

/* ── outer chrome: CRT bezel + status bar + tweaks ── */
function Shell({ children, t, setTweak, bare, handle, here, onHome, showHome }) {
  return (
    <div className="crt-shell">
      <div className="crt-screen">
        {showHome && <button className="homebtn" onClick={onHome} title="back to main menu">▣ MENU</button>}
        <div className="crt-content">{children}</div>
        {!bare && <StatusBar handle={handle} here={here} />}
        <div className="crt-overlay" aria-hidden="true" />
        <div className="crt-vignette" aria-hidden="true" />
      </div>

      <TweaksPanel>
        <TweakSection label="Layout" />
        <TweakRadio label="Main menu" value={t.menuLayout} options={["classic", "console"]}
          onChange={(v) => setTweak("menuLayout", v)} />
        <TweakSection label="Theme" />
        <TweakRadio label="Mode" value={t.theme} options={["dusk", "day"]}
          onChange={(v) => setTweak("theme", v)} />
        <TweakColor label="Accent" value={t.accent}
          options={["#f0b32e", "#5ad1c8", "#7ee08a", "#f08a6b", "#c79bff"]}
          onChange={(v) => setTweak("accent", v)} />
        <TweakColor label="ANSI palette" value={t.palette}
          options={[
            ["#f0b32e", "#5ad1c8", "#7ee08a", "#f08a6b"],
            ["#ffb000", "#ff8c42", "#ffd479", "#e85d4e"],
            ["#7ee08a", "#5ad1c8", "#9be870", "#3fae8f"],
            ["#c79bff", "#8ad7ff", "#ff9bce", "#ffd479"],
          ]}
          onChange={(v) => setTweak("palette", v)} />
        <TweakSection label="Type" />
        <TweakSelect label="UI font" value={t.uiFont}
          options={["'JetBrains Mono', monospace", "'IBM Plex Mono', monospace", "'DM Mono', monospace", "'Courier New', monospace"]}
          onChange={(v) => setTweak("uiFont", v)} />
        <TweakSelect label="Display font" value={t.displayFont}
          options={["'VT323', monospace", "'Silkscreen', monospace", "'JetBrains Mono', monospace"]}
          onChange={(v) => setTweak("displayFont", v)} />
        <TweakSection label="CRT" />
        <TweakToggle label="Scanlines" value={t.scanlines} onChange={(v) => setTweak("scanlines", v)} />
        <TweakToggle label="Phosphor glow" value={t.glow} onChange={(v) => setTweak("glow", v)} />
        <TweakSection label="Copy" />
        <TweakText label="Greeting" value={t.greeting} onChange={(v) => setTweak("greeting", v)} />
        <TweakText label="Sub-greeting" value={t.subgreeting} onChange={(v) => setTweak("subgreeting", v)} />
      </TweaksPanel>
    </div>
  );
}

ReactDOM.createRoot(document.getElementById("root")).render(<App />);
