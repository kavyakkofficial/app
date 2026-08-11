import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowRight, BookOpen, Compass, ExternalLink, Feather, Flame, Globe, Heart, History,
  Menu, Plus, Search, Shuffle, Sparkles, Star, Trophy, X, Zap
} from "lucide-react";
import { toast, Toaster } from "sonner";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

const navItems = [
  ["roulette", "Roulette", Compass],
  ["challenge", "Weekly", Trophy],
  ["library", "Library", BookOpen],
  ["history", "History", History],
  ["passport", "Passport", Globe],
  ["contribute", "Contribute", Plus],
];

function getSessionId() {
  let sid = localStorage.getItem("literary-session-id");
  if (!sid) {
    sid = "sid-" + Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
    localStorage.setItem("literary-session-id", sid);
  }
  return sid;
}

function api(path, options) {
  return fetch(`${API}${path}`, options).then(async (r) => {
    if (!r.ok) throw new Error("Request failed");
    return r.json();
  });
}

function relativeTime(iso) {
  if (!iso) return "";
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return "";
  const diff = Math.max(0, Date.now() - then);
  const s = Math.floor(diff / 1000);
  if (s < 45) return "just now";
  const m = Math.floor(s / 60);
  if (m < 2) return "a minute ago";
  if (m < 60) return `${m} minutes ago`;
  const h = Math.floor(m / 60);
  if (h < 2) return "an hour ago";
  if (h < 24) return `${h} hours ago`;
  const d = Math.floor(h / 24);
  if (d < 2) return "yesterday";
  if (d < 7) return `${d} days ago`;
  const w = Math.floor(d / 7);
  const words = ["", "one", "two", "three", "four"];
  if (w < 5) return `${words[w]} week${w === 1 ? "" : "s"} ago`;
  const mo = Math.floor(d / 30);
  if (mo < 12) return `${mo} month${mo === 1 ? "" : "s"} ago`;
  const y = Math.floor(d / 365);
  return `${y} year${y === 1 ? "" : "s"} ago`;
}

const CONTINENT_KEYWORDS = {
  "Africa": ["nigeri", "kenyan", "south african", "egyptian", "ethiop", "ghanaian", "zimbabw", "moroccan", "algerian", "senegal", "african (?!ameri)"],
  "Asia": ["chinese", "indian", "bengali", "japan", "korean", "iranian", "iraqi", "sri lankan", "pakistani", "vietnamese", "thai", "filipino", "indones", "mongol", "tibet", "arab", "turkish"],
  "Europe": ["british", "french", "german", "italian", "spanish", "portuguese", "russian", "austrian", "dutch", "greek", "roman", "polish", "czech", "swedish", "norwegian", "danish", "finnish", "hungarian", "irish", "scottish", "european", "modernist"],
  "North America": ["american", "canadian", "mexican", "caribbean", "cuban", "jamaican", "haitian", "harlem"],
  "South America": ["argentin", "brazilian", "chilean", "colombian", "peruvian", "venezuel", "ecuador", "uruguay", "latin america"],
  "Oceania": ["australian", "new zealand", "maori", "samoan", "tongan", "fijian", "polynesian"],
};

const CONTINENT_ORDER = ["North America", "South America", "Europe", "Africa", "Asia", "Oceania"];

function continentFor(culture) {
  if (!culture) return "Elsewhere";
  const c = culture.toLowerCase();
  for (const cont of CONTINENT_ORDER) {
    for (const kw of CONTINENT_KEYWORDS[cont]) {
      const re = new RegExp(kw);
      if (re.test(c)) return cont;
    }
  }
  return "Elsewhere";
}

export default function App() {
  const [sessionId] = useState(getSessionId);
  const [page, setPage] = useState("roulette");
  const [pick, setPick] = useState(null);
  const [picks, setPicks] = useState([]);
  const [history, setHistory] = useState([]);
  const [favorites, setFavorites] = useState([]);
  const [genres, setGenres] = useState("All");
  const [mood, setMood] = useState("All");
  const [reflection, setReflection] = useState("");
  const [rating, setRating] = useState(0);
  const [unlocked, setUnlocked] = useState(false);
  const [spinning, setSpinning] = useState(false);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("All");
  const [mobileNav, setMobileNav] = useState(false);
  const [challenge, setChallenge] = useState(null);
  const [drawCount, setDrawCount] = useState(0);
  const [personalized, setPersonalized] = useState(false);
  const [drawMode, setDrawMode] = useState("regular");
  const [strength, setStrength] = useState(() => localStorage.getItem("literary-strength") || "gentle");
  const [editor, setEditor] = useState(null);
  const [streak, setStreak] = useState(null);
  const [editorDismissed, setEditorDismissed] = useState(() => {
    const today = new Date().toISOString().slice(0, 10);
    return localStorage.getItem("literary-editor-dismissed") === today;
  });
  const [revisiting, setRevisiting] = useState(null);
  const [followUpText, setFollowUpText] = useState("");
  const [streakHistory, setStreakHistory] = useState([]);
  const [calendar, setCalendar] = useState({ days: [], start: "", end: "" });
  const [recap, setRecap] = useState(null);
  const [recapDismissed, setRecapDismissed] = useState(() => localStorage.getItem("literary-recap-dismissed") || "");
  const [nudgeDismissed, setNudgeDismissed] = useState(() => {
    const today = new Date().toISOString().slice(0, 10);
    return localStorage.getItem("literary-nudge-dismissed") === today;
  });
  const [passport, setPassport] = useState(null);
  const [seenCultures, setSeenCultures] = useState(() => {
    try { return new Set(JSON.parse(localStorage.getItem("literary-seen-cultures") || "[]")); }
    catch { return new Set(); }
  });

  const favoriteIds = useMemo(() => new Set(favorites.map((f) => f.id)), [favorites]);
  const isFavorite = pick && favoriteIds.has(pick.id);

  const refreshReflections = useCallback(async () => {
    try {
      const data = await api(`/reflections?session_id=${sessionId}`);
      setHistory(data.reflections || []);
    } catch (e) { /* ignore */ }
  }, [sessionId]);

  const refreshFavorites = useCallback(async () => {
    try {
      const data = await api(`/favorites?session_id=${sessionId}`);
      setFavorites(data.favorites || []);
    } catch (e) { /* ignore */ }
  }, [sessionId]);

  const refreshChallenge = useCallback(async () => {
    try {
      const data = await api(`/challenges/weekly`);
      setChallenge(data);
    } catch (e) { /* ignore */ }
  }, []);

  const refreshStreak = useCallback(async () => {
    try {
      const data = await api(`/streak?session_id=${sessionId}`);
      setStreak(data);
    } catch (e) { /* ignore */ }
  }, [sessionId]);

  const refreshEditor = useCallback(async () => {
    try {
      const data = await api(`/picks/editor-daily`);
      setEditor(data);
    } catch (e) { /* ignore */ }
  }, []);

  const refreshStreakHistory = useCallback(async () => {
    try {
      const data = await api(`/streak/history?session_id=${sessionId}&weeks=10`);
      setStreakHistory(data.weeks || []);
    } catch (e) { /* ignore */ }
  }, [sessionId]);

  const refreshCalendar = useCallback(async () => {
    try {
      const data = await api(`/reflections/calendar?session_id=${sessionId}&days=84`);
      setCalendar(data || { days: [] });
    } catch (e) { /* ignore */ }
  }, [sessionId]);

  const refreshRecap = useCallback(async () => {
    try {
      const data = await api(`/challenges/recap?session_id=${sessionId}`);
      setRecap(data && data.available ? data : null);
    } catch (e) { /* ignore */ }
  }, [sessionId]);

  const refreshPassport = useCallback(async () => {
    try {
      const data = await api(`/passport?session_id=${sessionId}`);
      setPassport(data || null);
    } catch (e) { /* ignore */ }
  }, [sessionId]);

  useEffect(() => {
    api("/picks").then((d) => setPicks(d.picks || [])).catch(() => {});
    refreshReflections();
    refreshFavorites();
    refreshChallenge();
    refreshStreak();
    refreshEditor();
    refreshStreakHistory();
    refreshCalendar();
    refreshRecap();
    refreshPassport();
  }, [refreshReflections, refreshFavorites, refreshChallenge, refreshStreak, refreshEditor, refreshStreakHistory, refreshCalendar, refreshRecap, refreshPassport]);

  // First draw on mount
  useEffect(() => {
    if (!pick) {
      spin("regular", true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // New-culture toast: the first time a reader lands on a culture they've never opened before
  useEffect(() => {
    const culture = pick?.culture;
    if (!culture) return;
    setSeenCultures((prev) => {
      if (prev.has(culture)) return prev;
      const next = new Set(prev);
      next.add(culture);
      try { localStorage.setItem("literary-seen-cultures", JSON.stringify([...next])); } catch (e) { /* ignore */ }
      if (prev.size > 0) {
        const cont = continentFor(culture);
        toast.success(`New stamp: ${culture}${cont !== "Elsewhere" ? " · " + cont : ""}`, { duration: 3800 });
      }
      return next;
    });
  }, [pick?.culture]);

  const spin = async (mode = "regular", initial = false) => {
    if (!initial && !unlocked && pick) {
      return toast.error("Leave a reflection before the next draw.");
    }
    setSpinning(true);
    setDrawMode(mode);
    try {
      let data;
      if (mode === "surprise") {
        data = await api(`/roulette/surprise?session_id=${sessionId}`);
      } else if (mode === "challenge") {
        data = await api(`/challenges/draw?session_id=${sessionId}`);
      } else {
        const params = new URLSearchParams({ session_id: sessionId, strength });
        if (genres !== "All") params.set("preferred_genre", genres);
        if (mood !== "All") params.set("preferred_mood", mood);
        if (pick) params.set("exclude_ids", pick.id);
        data = await api(`/roulette/spin?${params.toString()}`);
        setPersonalized(!!data.personalized);
      }
      setTimeout(() => {
        setPick(data.pick);
        setReflection("");
        setRating(0);
        setUnlocked(false);
        setSpinning(false);
        setRevisiting(null);
        setFollowUpText("");
        setDrawCount((n) => n + (initial ? 0 : 1));
        setPage("roulette");
        refreshPassport();
        if (mode === "surprise") toast.success("A wildly different draw arrives.");
        else if (mode === "challenge") toast.success(`From this week's theme: ${data.theme?.title || ""}`);
        else if (!initial) toast.success("A new reading has entered the room.");
      }, 620);
    } catch {
      setSpinning(false);
      toast.error("The roulette wheel stumbled. Try again.");
    }
  };

  const submitReflection = async (event) => {
    event.preventDefault();
    if (!reflection.trim() || !rating) return toast.error("Add one line and a rating before moving on.");
    try {
      await api("/reflections", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          session_id: sessionId,
          pick_id: pick.id,
          pick_title: pick.title,
          author: pick.author,
          rating,
          reflection: reflection.trim(),
          genre: pick.genre,
          culture: pick.culture,
          category: pick.category,
          mood: pick.mood,
        }),
      });
      setUnlocked(true);
      refreshReflections();
      refreshStreak();
      refreshStreakHistory();
      refreshCalendar();
      refreshRecap();
      toast.success("Reflection recorded. The next draw is yours.");
    } catch {
      toast.error("Your reflection could not be saved.");
    }
  };

  const toggleStrength = () => {
    const next = strength === "gentle" ? "bold" : "gentle";
    setStrength(next);
    localStorage.setItem("literary-strength", next);
    toast.success(next === "bold" ? "Bolder tailored draws." : "Back to gentle serendipity.");
  };

  const openReflection = async (reflectionItem) => {
    try {
      const data = await api(`/picks/${reflectionItem.pick_id}`);
      if (data.pick) {
        setRevisiting(reflectionItem);
        setFollowUpText("");
        setPick(data.pick);
        setUnlocked(true);
        setReflection("");
        setRating(0);
        setPage("roulette");
      }
    } catch {
      toast.error("That reading has walked off the shelf.");
    }
  };

  const submitFollowUp = async (event) => {
    event.preventDefault();
    if (!followUpText.trim() || !revisiting) return;
    try {
      await api("/reflections", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          session_id: sessionId,
          pick_id: revisiting.pick_id,
          pick_title: revisiting.pick_title,
          author: revisiting.author,
          rating: revisiting.rating,
          reflection: followUpText.trim(),
          genre: revisiting.genre,
          culture: revisiting.culture,
          category: revisiting.category,
          mood: revisiting.mood,
          follow_up_to: revisiting.id,
        }),
      });
      setFollowUpText("");
      refreshReflections();
      refreshStreakHistory();
      refreshCalendar();
      toast.success("A new layer added to your thought.");
    } catch {
      toast.error("The follow-up could not be saved.");
    }
  };

  const dismissEditor = () => {
    const today = new Date().toISOString().slice(0, 10);
    localStorage.setItem("literary-editor-dismissed", today);
    setEditorDismissed(true);
  };

  const dismissRecap = () => {
    if (!recap) return;
    const key = String(recap.week_index);
    localStorage.setItem("literary-recap-dismissed", key);
    setRecapDismissed(key);
  };

  const dismissNudge = () => {
    const today = new Date().toISOString().slice(0, 10);
    localStorage.setItem("literary-nudge-dismissed", today);
    setNudgeDismissed(true);
  };

  // Nudge shows when: user has a live streak (count > 0) but not yet earned,
  // less than 2 days remain in the week, and they didn't reflect today.
  const showNudge = useMemo(() => {
    if (nudgeDismissed || !streak) return false;
    if (streak.earned) return false;
    if ((streak.count ?? 0) < 1) return false;
    const remaining = streak.seconds_remaining ?? 999999;
    if (remaining > 2 * 86400) return false;
    const today = new Date().toISOString().slice(0, 10);
    const reflectedToday = (calendar?.days || []).some((d) => d.date === today && d.count > 0);
    return !reflectedToday;
  }, [nudgeDismissed, streak, calendar]);

  const nudgeInfo = streak ? {
    remaining: streak.count && streak.goal ? streak.goal - streak.count : 0,
    theme: streak.theme?.title,
    hoursLeft: Math.max(1, Math.floor((streak.seconds_remaining || 0) / 3600)),
  } : null;

  const showRecap = recap && String(recap.week_index) !== recapDismissed;

  const toggleFavorite = async () => {
    if (!pick) return;
    try {
      const data = await api(`/favorites/toggle/${pick.id}?session_id=${sessionId}`, { method: "POST" });
      refreshFavorites();
      toast.success(data.status === "added" ? "Saved to your shelf." : "Removed from favorites.");
    } catch {
      toast.error("Couldn't update your shelf.");
    }
  };

  const openPick = (item) => {
    setPick(item);
    setUnlocked(true);
    setReflection("");
    setRating(0);
    setRevisiting(null);
    setFollowUpText("");
    setPage("roulette");
  };

  const filtered = useMemo(() => picks.filter((item) => {
    const text = `${item.title} ${item.author} ${item.genre} ${item.category} ${item.culture}`.toLowerCase();
    return (!query || text.includes(query.toLowerCase())) &&
      (category === "All" || item.category.toLowerCase().includes(category.toLowerCase()));
  }), [picks, query, category]);

  const changePage = (next) => { setPage(next); setMobileNav(false); };

  return <div className="app-shell">
    <Toaster position="top-center" richColors />
    <header className="topbar" data-testid="site-header">
      <button className="brand" onClick={() => changePage("roulette")} data-testid="brand-home-button">
        <span className="brand-mark"><Feather size={19} /></span>
        <span><b>The Literary Roulette</b><small>one curious read at a time</small></span>
      </button>
      <button className="mobile-menu" onClick={() => setMobileNav(!mobileNav)} data-testid="mobile-menu-button" aria-label="Open navigation">
        {mobileNav ? <X /> : <Menu />}
      </button>
      <nav className={`main-nav ${mobileNav ? "open" : ""}`} data-testid="main-navigation">
        {navItems.map(([id, label, Icon]) => (
          <button key={id} className={page === id ? "nav-link active" : "nav-link"}
            onClick={() => changePage(id)} data-testid={`nav-${id}-button`}>
            <Icon size={16} />{label}
          </button>
        ))}
      </nav>
      <button className="shelf-link" onClick={() => changePage("favorites")} data-testid="favorites-button">
        <Heart size={17} fill={favorites.length ? "currentColor" : "none"} />
        <span>Shelf</span>
        <em data-testid="favorites-count">{favorites.length}</em>
      </button>
    </header>

    <main className="main-content">
      {page === "roulette" && (
        <Roulette pick={pick} spinning={spinning} unlocked={unlocked}
          reflection={reflection} setReflection={setReflection}
          rating={rating} setRating={setRating}
          submitReflection={submitReflection}
          spin={spin} drawCount={drawCount}
          genres={genres} setGenres={setGenres}
          mood={mood} setMood={setMood}
          isFavorite={isFavorite} toggleFavorite={toggleFavorite}
          personalized={personalized} drawMode={drawMode}
          strength={strength} toggleStrength={toggleStrength}
          challenge={challenge} onOpenChallenge={() => changePage("challenge")}
          editor={editor} editorDismissed={editorDismissed} dismissEditor={dismissEditor}
          openEditorPick={() => editor && openPick(editor.pick)}
          streak={streak}
          nudge={showNudge ? nudgeInfo : null} dismissNudge={dismissNudge}
          revisiting={revisiting} followUpText={followUpText}
          setFollowUpText={setFollowUpText} submitFollowUp={submitFollowUp}
          followUps={revisiting ? history.filter((h) => h.follow_up_to === revisiting.id) : []}
          onExitRevisit={() => { setRevisiting(null); setFollowUpText(""); }} />
      )}
      {page === "challenge" && (
        <Challenge challenge={challenge} streak={streak}
          streakHistory={streakHistory} calendar={calendar}
          recap={showRecap ? recap : null} dismissRecap={dismissRecap}
          onDraw={() => spin("challenge")} onOpen={openPick} />
      )}
      {page === "library" && (
        <Library picks={filtered} query={query} setQuery={setQuery}
          category={category} setCategory={setCategory}
          favorites={favoriteIds} setPick={openPick} />
      )}
      {page === "history" && (
        <HistoryView history={history} onReopen={openReflection} />
      )}
      {page === "passport" && (
        <Passport passport={passport} onOpen={openPick} />
      )}
      {page === "favorites" && (
        <Favorites picks={favorites} setPick={openPick} />
      )}
      {page === "contribute" && (
        <Contribute onAdded={(item) => {
          setPicks((prev) => [...prev, item]);
          openPick(item);
        }} />
      )}
    </main>
    <footer data-testid="site-footer">
      <span>© The Literary Roulette</span>
      <span>Made for readers who like a little serendipity.</span>
    </footer>
  </div>;
}

function Roulette({ pick, spinning, unlocked, reflection, setReflection, rating, setRating,
  submitReflection, spin, drawCount, genres, setGenres, mood, setMood,
  isFavorite, toggleFavorite, personalized, drawMode, strength, toggleStrength,
  challenge, onOpenChallenge, editor, editorDismissed, dismissEditor, openEditorPick, streak,
  nudge, dismissNudge,
  revisiting, followUpText, setFollowUpText, submitFollowUp, followUps, onExitRevisit }) {
  if (!pick) return <div className="empty-state" data-testid="roulette-loading">Opening the reading room…</div>;

  const drawNum = String(drawCount + 1).padStart(2, "0");
  const showEditor = editor && !editorDismissed && editor.pick.id !== pick.id;
  const badgeEarned = streak?.earned;
  const streakProgress = streak ? `${streak.count}/${streak.goal}` : null;

  return <section className="roulette-view" data-testid="roulette-view">
    {showEditor && (
      <div className="editor-ribbon" data-testid="editor-ribbon">
        <span className="editor-eyebrow"><Zap size={12} /> TODAY'S EDITOR PICK</span>
        <button className="editor-body" onClick={openEditorPick} data-testid="editor-open-button">
          <b>{editor.pick.title}</b>
          <span>By {editor.pick.author} · {editor.editor_note}</span>
        </button>
        <button className="editor-dismiss" onClick={dismissEditor} data-testid="editor-dismiss-button" aria-label="Dismiss">
          <X size={14} />
        </button>
      </div>
    )}

    <div className="roulette-intro">
      <div>
        <p className="eyebrow"><Sparkles size={14} /> THE NEXT DRAW</p>
        <h1>Find something<br /><i>worth keeping.</i></h1>
        <p className="intro-copy">A reading lottery for the beautifully curious. Every draw is a doorway into a different mind, place, or possibility.</p>
      </div>
      <div className="draw-note">
        <span>DRAW</span>
        <strong data-testid="draw-count">{drawNum}</strong>
        <small>reflection unlocks the next</small>
      </div>
    </div>

    {challenge && (
      <button className="challenge-strip" onClick={onOpenChallenge} data-testid="weekly-challenge-strip">
        <span className="challenge-eyebrow"><Trophy size={13} /> THIS WEEK</span>
        <span className="challenge-title">{challenge.theme.title}</span>
        <span className="challenge-sub">{challenge.theme.subtitle}</span>
        {streak && (
          <span className={badgeEarned ? "streak-badge earned" : "streak-badge"} data-testid="streak-badge">
            <Flame size={12} /> {badgeEarned ? "Earned" : streakProgress}
          </span>
        )}
        <span className="challenge-cta">Enter <ArrowRight size={14} /></span>
      </button>
    )}

    {nudge && (
      <div className="nudge-banner" data-testid="streak-nudge">
        <span className="nudge-eyebrow"><Flame size={12} /> STREAK ALERT</span>
        <span className="nudge-body">
          {nudge.remaining} more read{nudge.remaining === 1 ? "" : "s"} in <b>{nudge.theme}</b> to earn this week's badge — about {nudge.hoursLeft} hour{nudge.hoursLeft === 1 ? "" : "s"} left.
        </span>
        <button className="nudge-dismiss" onClick={dismissNudge} data-testid="nudge-dismiss-button" aria-label="Dismiss">
          <X size={14} />
        </button>
      </div>
    )}

    {revisiting && (
      <section className="revisit-panel" data-testid="revisit-panel">
        <div className="revisit-heading">
          <div>
            <p className="eyebrow">REVISITING · {revisiting.rating}/5 · <span data-testid="revisit-original-time">{relativeTime(revisiting.created_at)}</span></p>
            <h3>You wrote before:</h3>
          </div>
          <button className="revisit-close" onClick={onExitRevisit} data-testid="revisit-close-button" aria-label="Exit revisit">
            <X size={16} />
          </button>
        </div>
        <blockquote data-testid="revisit-original">&ldquo;{revisiting.reflection}&rdquo;</blockquote>
        {followUps && followUps.length > 0 && (
          <ul className="revisit-thread" data-testid="revisit-thread">
            {followUps.slice().reverse().map((fu) => (
              <li key={fu.id} data-testid={`revisit-followup-${fu.id}`}>
                <span className="revisit-arrow">↳</span> &ldquo;{fu.reflection}&rdquo;
                <span className="followup-time" data-testid={`revisit-followup-time-${fu.id}`}>{relativeTime(fu.created_at)}</span>
              </li>
            ))}
          </ul>
        )}
        <form onSubmit={submitFollowUp} className="revisit-form">
          <input
            value={followUpText}
            maxLength="200"
            onChange={(e) => setFollowUpText(e.target.value)}
            placeholder="Layer a fresh thought on top…"
            data-testid="followup-input"
          />
          <button type="submit" className="primary-button" disabled={!followUpText.trim()} data-testid="submit-followup-button">
            Add layer <Plus size={14} />
          </button>
        </form>
      </section>
    )}

    <div className="preference-strip" data-testid="preference-strip">
      <span className="strip-label">Nudge the odds</span>
      <label>Genre
        <select value={genres} onChange={(e) => setGenres(e.target.value)} data-testid="genre-select">
          {["All", "Philosophy", "Nature", "Essay", "Speculative", "Satire", "Fable", "Memoir", "Stoicism", "Absurdist"].map((g) => <option key={g}>{g}</option>)}
        </select>
      </label>
      <label>Mood
        <select value={mood} onChange={(e) => setMood(e.target.value)} data-testid="mood-select">
          {["All", "Contemplative", "Melancholic", "Serene", "Urgent", "Playful", "Wistful", "Bracing", "Chilling", "Curious"].map((m) => <option key={m}>{m}</option>)}
        </select>
      </label>
      <button
        type="button"
        className={strength === "bold" ? "strength-toggle bold" : "strength-toggle"}
        onClick={toggleStrength}
        data-testid="strength-toggle-button"
        title="Choose how much your ratings shape draws"
      >
        <Sparkles size={12} />
        {strength === "bold" ? "Bold" : "Gentle"}
      </button>
      {personalized && drawMode === "regular" && <span className="hint" data-testid="personalized-hint"><Sparkles size={12} /> shaped by your ratings</span>}
      {drawMode === "surprise" && <span className="hint surprise" data-testid="surprise-hint"><Shuffle size={12} /> variety guaranteed</span>}
      {drawMode === "challenge" && <span className="hint challenge" data-testid="challenge-hint"><Trophy size={12} /> weekly theme</span>}
    </div>

    <article className={`reading-sheet ${spinning ? "spinning" : ""}`} data-testid="reading-sheet">
      <div className="sheet-top">
        <span className="category-tag" data-testid="pick-category">{pick.category}</span>
        <span data-testid="pick-read-time">{pick.read_time}</span>
        <button onClick={toggleFavorite} className="icon-button" data-testid="favorite-toggle-button" aria-label="Save to shelf">
          <Heart size={18} fill={isFavorite ? "currentColor" : "none"} />
        </button>
      </div>
      <div className="sheet-body">
        <div className="pick-meta" data-testid="pick-meta">{pick.culture} <span>·</span> {pick.genre}</div>
        <h2 data-testid="pick-title">{pick.title}</h2>
        <p className="author" data-testid="pick-author">By {pick.author}</p>
        <blockquote data-testid="pick-excerpt">&ldquo;{pick.excerpt}&rdquo;</blockquote>
        <a href={pick.source_url} target="_blank" rel="noreferrer" className="source-link" data-testid="source-link">
          Read the full work <ExternalLink size={15} />
        </a>
      </div>
      <div className="ritual" data-testid="reflection-ritual">
        <div className="ritual-heading">
          <div>
            <p className="eyebrow">THE REFLECTION RITUAL</p>
            <h3>{unlocked ? "The next draw is unlocked." : "Leave a trace before you go."}</h3>
          </div>
          <span className={unlocked ? "status complete" : "status"} data-testid="unlock-status">
            {unlocked ? "READY" : "LOCKED"}
          </span>
        </div>
        {unlocked ? (
          <div className="unlock-row">
            <p data-testid="saved-reflection">
              {reflection ? <>&ldquo;{reflection}&rdquo; <span>· {rating}/5</span></> : <em>Or dive straight into the next draw.</em>}
            </p>
          </div>
        ) : (
          <form onSubmit={submitReflection}>
            <div className="rating-row">
              <span>How did it land?</span>
              <div className="stars" data-testid="rating-control">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button type="button" key={n} onClick={() => setRating(n)} data-testid={`rating-star-${n}`} aria-label={`${n} stars`}>
                    <Star size={20} fill={n <= rating ? "currentColor" : "none"} />
                  </button>
                ))}
              </div>
            </div>
            <div className="reflection-row">
              <input value={reflection} maxLength="180"
                onChange={(e) => setReflection(e.target.value)}
                placeholder="One line. A thought, a question, a feeling…"
                data-testid="reflection-input" />
              <button type="submit" className="primary-button" data-testid="submit-reflection-button">
                Unlock next <ArrowRight size={16} />
              </button>
            </div>
          </form>
        )}
      </div>
    </article>

    <div className="spin-area">
      <div className="spin-actions">
        <button className="secondary-button" onClick={() => spin("regular")} disabled={!unlocked || spinning} data-testid="spin-roulette-button">
          <Compass size={18} className={spinning ? "rotate" : ""} /> {spinning ? "Drawing…" : "Spin the roulette"}
        </button>
        <button className="tertiary-button" onClick={() => spin("surprise")} disabled={!unlocked || spinning} data-testid="surprise-me-button">
          <Shuffle size={16} /> Surprise me
        </button>
      </div>
      <small data-testid="spin-helper">
        {unlocked ? "Regular draw follows your nudges. Surprise me guarantees a wildly different pick." : "Complete the ritual to continue."}
      </small>
    </div>
  </section>;
}

function Challenge({ challenge, streak, streakHistory, calendar, recap, dismissRecap, onDraw, onOpen }) {
  if (!challenge) return <div className="empty-state" data-testid="challenge-loading">Loading this week&rsquo;s challenge…</div>;
  const { theme, picks, seconds_remaining } = challenge;
  const days = Math.floor((seconds_remaining || 0) / 86400);
  const hours = Math.floor(((seconds_remaining || 0) % 86400) / 3600);
  const streakCount = streak?.count ?? 0;
  const streakGoal = streak?.goal ?? 5;
  const streakEarned = streak?.earned;
  const pct = Math.min(100, Math.round((streakCount / streakGoal) * 100));

  const maxDayCount = Math.max(1, ...(calendar?.days || []).map((d) => d.count || 0));

  return <section className="page-view" data-testid="challenge-view">
    <div className="page-heading">
      <div>
        <p className="eyebrow"><Trophy size={13} /> WEEKLY CHALLENGE</p>
        <h1>{theme.title}<br /><i>{theme.subtitle}</i></h1>
      </div>
      <div className="draw-note">
        <span>ENDS IN</span>
        <strong data-testid="challenge-timer">{days}d {hours}h</strong>
        <small>a new theme every 7 days</small>
      </div>
    </div>

    <div className={streakEarned ? "streak-card earned" : "streak-card"} data-testid="streak-card">
      <div className="streak-heading">
        <span className="eyebrow"><Flame size={13} /> {streakEarned ? "BADGE EARNED" : "STREAK PROGRESS"}</span>
        <b data-testid="streak-count">{streakCount} / {streakGoal}</b>
      </div>
      <div className="streak-bar"><div className="streak-fill" style={{ width: pct + "%" }} /></div>
      <p>{streakEarned
        ? "You earned this week's badge. Keep going — the streak stays quiet, the reading stays loud."
        : `Reflect on ${streakGoal - streakCount} more read${streakGoal - streakCount === 1 ? "" : "s"} matching this theme to earn the weekly badge.`}
      </p>
    </div>

    {recap && <RecapCard recap={recap} onDismiss={dismissRecap} onOpen={onOpen} />}

    {streakHistory && streakHistory.length > 0 && (
      <div className="streak-history" data-testid="streak-history">
        <div className="streak-history-heading">
          <p className="eyebrow"><Flame size={12} /> RECENT WEEKS</p>
          <small>{streakHistory.filter((w) => w.earned).length} badge{streakHistory.filter((w) => w.earned).length === 1 ? "" : "s"} in the last {streakHistory.length}</small>
        </div>
        <div className="streak-history-row">
          {streakHistory.map((w) => (
            <div key={w.week_index}
              className={`streak-week ${w.earned ? "earned" : ""} ${w.is_current ? "current" : ""}`}
              data-testid={`streak-week-${w.week_index}`}
              title={`${w.theme_title} · ${w.start} → ${w.end} · ${w.count}/${w.goal}${w.earned ? " · badge earned" : ""}`}>
              <span className="streak-week-dot"><Flame size={10} /></span>
              <b>{w.theme_title}</b>
              <small>{w.start.slice(5)} · {w.count}/{w.goal}</small>
            </div>
          ))}
        </div>
      </div>
    )}

    {calendar?.days?.length > 0 && (
      <ReadingCalendar days={calendar.days} maxCount={maxDayCount} />
    )}

    <div className="challenge-action">
      <button className="primary-button" onClick={onDraw} data-testid="challenge-draw-button">
        Draw from this theme <ArrowRight size={16} />
      </button>
      <small>Or pick one below and reflect at your own pace.</small>
    </div>
    <div className="library-grid" data-testid="challenge-picks">
      {picks.map((item) => (
        <article className="library-item" key={item.id} data-testid={`challenge-item-${item.id}`}>
          <div className="item-top">
            <span className="category-tag">{item.category}</span>
            <span>{item.read_time}</span>
          </div>
          <h2>{item.title}</h2>
          <p className="item-author">{item.author}</p>
          <p className="item-excerpt">&ldquo;{item.excerpt}&rdquo;</p>
          <div className="item-bottom">
            <span>{item.culture}</span>
            <button onClick={() => onOpen(item)} data-testid={`challenge-open-${item.id}`}>Open <ArrowRight size={14} /></button>
          </div>
        </article>
      ))}
    </div>
  </section>;
}

function RecapCard({ recap, onDismiss, onOpen }) {
  const openTop = async () => {
    if (!recap.top_reflection) return;
    try {
      const data = await api(`/picks/${recap.top_reflection.pick_id}`);
      if (data.pick && onOpen) onOpen(data.pick);
    } catch { /* ignore */ }
  };
  return <div className={`recap-card ${recap.earned ? "earned" : ""}`} data-testid="recap-card">
    <div className="recap-heading">
      <div>
        <p className="eyebrow"><Trophy size={12} /> LAST WEEK · {recap.theme.title}</p>
        <h3 data-testid="recap-title">
          {recap.earned
            ? `You earned the ${recap.theme.title} badge`
            : recap.matching_count > 0
              ? `A quiet ${recap.theme.title} week`
              : `${recap.total_count} reflection${recap.total_count === 1 ? "" : "s"} outside the theme`}
        </h3>
        <p className="recap-copy" data-testid="recap-copy">
          {recap.earned
            ? `${recap.matching_count} reads inside the theme, ${recap.total_count} in total. That's how a rhythm starts.`
            : `You reflected on ${recap.total_count} read${recap.total_count === 1 ? "" : "s"} last week` +
              (recap.matching_count > 0 ? `, ${recap.matching_count} inside the theme.` : ".") +
              ` This week's a fresh page.`}
        </p>
      </div>
      <button className="recap-dismiss" onClick={onDismiss} data-testid="recap-dismiss-button" aria-label="Dismiss">
        <X size={16} />
      </button>
    </div>
    {recap.top_reflection && (
      <button className="recap-highlight" onClick={openTop} data-testid="recap-open-top-button">
        <span className="eyebrow">HIGHLIGHT · {recap.top_reflection.rating}/5</span>
        <b>{recap.top_reflection.pick_title}</b>
        <em>&ldquo;{recap.top_reflection.reflection}&rdquo;</em>
        <span className="recap-open">Reopen <ArrowRight size={13} /></span>
      </button>
    )}
  </div>;
}

function ReadingCalendar({ days, maxCount }) {
  // Chunk into weeks starting from the earliest day; each column is a week (Sun–Sat)
  // We display as a grid of 7 rows x N columns
  const firstDate = new Date(days[0].date + "T00:00:00Z");
  const firstDow = firstDate.getUTCDay();
  const cells = [];
  for (let i = 0; i < firstDow; i++) cells.push(null);
  days.forEach((d) => cells.push(d));
  const totalReflections = days.reduce((sum, d) => sum + (d.count || 0), 0);
  const activeDays = days.filter((d) => (d.count || 0) > 0).length;

  const monthLabels = [];
  let lastMonth = null;
  days.forEach((d) => {
    const dt = new Date(d.date + "T00:00:00Z");
    const m = dt.getUTCMonth();
    if (m !== lastMonth) {
      monthLabels.push({ date: d.date, month: dt.toLocaleString("en", { month: "short" }) });
      lastMonth = m;
    }
  });

  const level = (count) => {
    if (!count) return 0;
    const step = Math.max(1, Math.ceil(maxCount / 4));
    return Math.min(4, Math.ceil(count / step));
  };

  return <div className="reading-calendar" data-testid="reading-calendar">
    <div className="calendar-heading">
      <p className="eyebrow">READING RHYTHM</p>
      <small>{activeDays} day{activeDays === 1 ? "" : "s"} · {totalReflections} reflection{totalReflections === 1 ? "" : "s"} in the last {days.length} days</small>
    </div>
    <div className="calendar-months" data-testid="calendar-months">
      {monthLabels.map((m) => <span key={m.date}>{m.month}</span>)}
    </div>
    <div className="calendar-grid" data-testid="calendar-grid">
      {cells.map((cell, i) => cell === null
        ? <span key={`empty-${i}`} className="cal-cell empty" />
        : <span key={cell.date}
            className={`cal-cell level-${level(cell.count)}`}
            data-testid={`cal-cell-${cell.date}`}
            title={`${cell.date} · ${cell.count} reflection${cell.count === 1 ? "" : "s"}`} />)}
    </div>
    <div className="calendar-legend">
      <span>less</span>
      {[0, 1, 2, 3, 4].map((l) => <span key={l} className={`cal-cell level-${l}`} />)}
      <span>more</span>
    </div>
  </div>;
}

function Library({ picks, query, setQuery, category, setCategory, favorites, setPick }) {
  return <section className="page-view" data-testid="library-view">
    <div className="page-heading">
      <div>
        <p className="eyebrow">THE READING ROOM</p>
        <h1>A shelf of <i>surprises.</i></h1>
      </div>
      <p>Browse the whole pool when you want to wander without the wheel.</p>
    </div>
    <div className="library-tools">
      <label className="search-box">
        <Search size={16} />
        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search titles, authors, cultures, ideas" data-testid="library-search-input" />
      </label>
      <div className="category-tabs">
        {["All", "Short Story", "Essay", "Personal Essay", "Case Study", "Article"].map((item) => (
          <button className={category === item ? "selected" : ""} key={item}
            onClick={() => setCategory(item)}
            data-testid={`category-${item.toLowerCase().replaceAll(" ", "-")}-button`}>
            {item}
          </button>
        ))}
      </div>
    </div>
    <div className="library-grid">
      {picks.map((item) => (
        <article className="library-item" key={item.id} data-testid={`library-item-${item.id}`}>
          <div className="item-top">
            <span className="category-tag">{item.category}</span>
            <span>{item.read_time}</span>
          </div>
          <h2>{item.title}</h2>
          <p className="item-author">{item.author}</p>
          <p className="item-excerpt">&ldquo;{item.excerpt}&rdquo;</p>
          <div className="item-bottom">
            <span>{item.culture}{favorites.has(item.id) ? " · saved" : ""}</span>
            <button onClick={() => setPick(item)} data-testid={`library-open-${item.id}`}>Open <ArrowRight size={14} /></button>
          </div>
        </article>
      ))}
    </div>
    {!picks.length && <div className="empty-state" data-testid="library-empty-state">No readings match that search.</div>}
  </section>;
}

function HistoryView({ history, onReopen }) {
  // Group: originals in chronological order (newest first), each with its follow-ups (oldest first)
  const byId = new Map(history.map((h) => [h.id, h]));
  const originals = history.filter((h) => !h.follow_up_to || !byId.has(h.follow_up_to));
  const followUpsFor = (id) => history
    .filter((h) => h.follow_up_to === id)
    .sort((a, b) => (a.created_at || "").localeCompare(b.created_at || ""));

  return <section className="page-view narrow" data-testid="history-view">
    <div className="page-heading">
      <div>
        <p className="eyebrow">YOUR TRAIL</p>
        <h1>Thoughts <i>kept.</i></h1>
      </div>
      <p>A private, anonymous record of the ideas that stayed with you. Tap any card to reopen the pick and layer a follow-up thought.</p>
    </div>
    {originals.length ? (
      <div className="history-list">
        {originals.map((item) => {
          const ups = followUpsFor(item.id);
          return <button key={item.id} className="history-item" onClick={() => onReopen(item)} data-testid={`history-item-${item.id}`}>
            <div>
              <span className="category-tag">{item.rating}/5 stars</span>
              <h2>{item.pick_title}</h2>
              <p>By {item.author}</p>
              <span className="history-time" data-testid={`history-time-${item.id}`}>{relativeTime(item.created_at)}</span>
              <span className="history-reopen"><ArrowRight size={13} /> reopen and layer a thought</span>
            </div>
            <div className="history-thread">
              <blockquote>&ldquo;{item.reflection}&rdquo;</blockquote>
              {ups.map((fu) => (
                <p key={fu.id} className="followup-line" data-testid={`followup-line-${fu.id}`}>
                  <span className="revisit-arrow">↳</span> &ldquo;{fu.reflection}&rdquo;
                  <span className="followup-time" data-testid={`followup-time-${fu.id}`}>{relativeTime(fu.created_at)}</span>
                </p>
              ))}
            </div>
          </button>;
        })}
      </div>
    ) : (
      <div className="empty-state" data-testid="history-empty-state">Your first reflection will live here.</div>
    )}
  </section>;
}

function Favorites({ picks, setPick }) {
  return <section className="page-view narrow" data-testid="favorites-view">
    <div className="page-heading">
      <div>
        <p className="eyebrow">YOUR SHELF</p>
        <h1>Saved for <i>later.</i></h1>
      </div>
    </div>
    {picks.length ? (
      <div className="favorites-list">
        {picks.map((item) => (
          <button key={item.id} onClick={() => setPick(item)} className="favorite-item" data-testid={`favorite-item-${item.id}`}>
            <Heart size={16} fill="currentColor" />
            <span><b>{item.title}</b><small>{item.author}</small></span>
            <ArrowRight size={16} />
          </button>
        ))}
      </div>
    ) : (
      <div className="empty-state" data-testid="favorites-empty-state">Save a reading to build your shelf.</div>
    )}
  </section>;
}

function Passport({ passport, onOpen }) {
  if (!passport) return <div className="empty-state" data-testid="passport-loading">Preparing your passport…</div>;
  const stamps = passport.stamps || [];
  const openStampPick = async (id) => {
    try {
      const data = await api(`/picks/${id}`);
      if (data.pick && onOpen) onOpen(data.pick);
    } catch { /* ignore */ }
  };

  // Group stamps by continent
  const byContinent = {};
  for (const cont of [...CONTINENT_ORDER, "Elsewhere"]) byContinent[cont] = [];
  for (const s of stamps) {
    const cont = continentFor(s.culture);
    (byContinent[cont] || byContinent["Elsewhere"]).push(s);
  }
  const continentCounts = Object.fromEntries(
    Object.entries(byContinent).map(([k, v]) => [k, v.reduce((n, s) => n + s.count, 0)])
  );
  const totalContinentsHit = CONTINENT_ORDER.filter((c) => byContinent[c].length > 0).length;

  return <section className="page-view" data-testid="passport-view">
    <div className="page-heading">
      <div>
        <p className="eyebrow"><Globe size={13} /> READER PASSPORT</p>
        <h1>Places your <i>reading</i> has been.</h1>
      </div>
      <div className="draw-note">
        <span>STAMPS</span>
        <strong data-testid="passport-culture-count">{passport.total_cultures}</strong>
        <small>{passport.total_reads} read{passport.total_reads === 1 ? "" : "s"} · {totalContinentsHit}/6 continents</small>
      </div>
    </div>

    {stamps.length === 0 ? (
      <div className="empty-state" data-testid="passport-empty">
        Spin the roulette to earn your first stamp.
      </div>
    ) : (
      <>
        <ContinentMap counts={continentCounts} />

        {CONTINENT_ORDER.concat(["Elsewhere"]).map((cont) => {
          const list = byContinent[cont];
          if (!list.length) return null;
          return <div key={cont} className="continent-section" data-testid={`continent-section-${cont.replace(/\s+/g, "-")}`}>
            <div className="continent-heading">
              <h2>{cont}</h2>
              <small>{list.length} stamp{list.length === 1 ? "" : "s"} · {continentCounts[cont]} read{continentCounts[cont] === 1 ? "" : "s"}</small>
            </div>
            <div className="passport-grid">
              {list.map((s) => (
                <article key={s.culture} className="passport-stamp" data-testid={`passport-stamp-${s.culture}`}>
                  <div className="stamp-ring">
                    <span className="stamp-count">{s.count}</span>
                    <span className="stamp-culture">{s.culture}</span>
                    <span className="stamp-date">{s.latest_seen ? relativeTime(s.latest_seen) : ""}</span>
                  </div>
                  <div className="stamp-titles">
                    {s.titles.map((t) => (
                      <button key={t.id} className="stamp-title" onClick={() => openStampPick(t.id)}
                        data-testid={`passport-open-${t.id}`}>
                        <span>{t.title}</span>
                        <em>{t.author}</em>
                      </button>
                    ))}
                    {s.count > s.titles.length && (
                      <span className="stamp-more">and {s.count - s.titles.length} more…</span>
                    )}
                  </div>
                </article>
              ))}
            </div>
          </div>;
        })}
      </>
    )}
  </section>;
}

function ContinentMap({ counts }) {
  const layout = [
    { key: "North America", x: 8, y: 22, w: 24, h: 26 },
    { key: "South America", x: 20, y: 55, w: 16, h: 34 },
    { key: "Europe", x: 44, y: 18, w: 14, h: 20 },
    { key: "Africa", x: 44, y: 40, w: 18, h: 34 },
    { key: "Asia", x: 62, y: 14, w: 30, h: 34 },
    { key: "Oceania", x: 74, y: 60, w: 18, h: 18 },
  ];
  const hit = (k) => (counts[k] || 0) > 0;
  return <div className="continent-map" data-testid="continent-map">
    <div className="continent-map-heading">
      <p className="eyebrow"><Globe size={12} /> WORLD REACH</p>
      <small>{CONTINENT_ORDER.filter((c) => hit(c)).length} of 6 continents</small>
    </div>
    <div className="world-wrap">
      <svg viewBox="0 0 100 100" className="world-svg" preserveAspectRatio="none" aria-hidden="true">
        {layout.map((c) => (
          <rect key={c.key} x={c.x} y={c.y} width={c.w} height={c.h} rx="3" ry="3"
            className={hit(c.key) ? "cont-shape hit" : "cont-shape"} />
        ))}
      </svg>
      <div className="world-labels">
        {layout.map((c) => (
          <div key={c.key}
            className={hit(c.key) ? "cont-tile hit" : "cont-tile"}
            style={{ left: `${c.x + c.w / 2}%`, top: `${c.y + c.h / 2}%` }}
            data-testid={`cont-tile-${c.key.replace(/\s+/g, "-")}`}>
            <b>{counts[c.key] || 0}</b>
            <span>{c.key}</span>
          </div>
        ))}
      </div>
    </div>
  </div>;
}

function Contribute({ onAdded }) {
  const [form, setForm] = useState({
    title: "", author: "", category: "Short Story", genre: "General",
    culture: "Global", mood: "Contemplative", excerpt: "", source_url: "",
    read_time: "10 min", contributor: "Anonymous",
  });
  const update = (key, value) => setForm({ ...form, [key]: value });
  const submit = async (e) => {
    e.preventDefault();
    if (!form.title || !form.author || !form.excerpt || !form.source_url)
      return toast.error("Title, author, excerpt, and source are required.");
    try {
      const data = await api("/picks/custom", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      toast.success("Your reading has joined the pool.");
      onAdded(data.pick);
    } catch {
      toast.error("Could not add that reading.");
    }
  };
  return <section className="page-view narrow" data-testid="contribute-view">
    <div className="page-heading">
      <div>
        <p className="eyebrow">OPEN THE POOL</p>
        <h1>Share a <i>discovery.</i></h1>
      </div>
      <p>Know a work that deserves a stranger&rsquo;s afternoon? Put it in the draw.</p>
    </div>
    <form className="contribute-form" onSubmit={submit}>
      <div className="form-grid">
        <Field label="Title" value={form.title} onChange={(v) => update("title", v)} test="custom-title-input" required />
        <Field label="Author" value={form.author} onChange={(v) => update("author", v)} test="custom-author-input" required />
      </div>
      <div className="form-grid">
        <Field label="Category" value={form.category} onChange={(v) => update("category", v)} test="custom-category-input" required />
        <Field label="Genre" value={form.genre} onChange={(v) => update("genre", v)} test="custom-genre-input" required />
        <Field label="Culture / tradition" value={form.culture} onChange={(v) => update("culture", v)} test="custom-culture-input" required />
      </div>
      <Field label="Mood" value={form.mood} onChange={(v) => update("mood", v)} test="custom-mood-input" required />
      <label>Opening excerpt *
        <textarea required value={form.excerpt} onChange={(e) => update("excerpt", e.target.value)} data-testid="custom-excerpt-input" />
      </label>
      <Field label="Open-source link *" value={form.source_url} onChange={(v) => update("source_url", v)} test="custom-source-input" required />
      <button className="primary-button full" type="submit" data-testid="submit-custom-pick-button">
        Add to the roulette <Plus size={16} />
      </button>
    </form>
  </section>;
}

function Field({ label, value, onChange, test, required }) {
  return <label>
    {label}{required ? " *" : ""}
    <input required={required} value={value} onChange={(e) => onChange(e.target.value)} data-testid={test} />
  </label>;
}
