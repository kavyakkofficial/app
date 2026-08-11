import React, { useEffect, useMemo, useState } from "react";
import {
  ArrowRight, BookOpen, Compass, ExternalLink, Feather, Heart, History,
  Menu, Plus, Search, Sparkles, Star, X
} from "lucide-react";
import { toast, Toaster } from "sonner";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;
const navItems = [
  ["roulette", "Roulette", Compass],
  ["library", "Library", BookOpen],
  ["history", "History", History],
  ["contribute", "Contribute", Plus],
];

function api(path, options) {
  return fetch(`${API}${path}`, options).then(async (response) => {
    if (!response.ok) throw new Error("Request failed");
    return response.json();
  });
}

export default function App() {
  const [page, setPage] = useState("roulette");
  const [pick, setPick] = useState(null);
  const [picks, setPicks] = useState([]);
  const [history, setHistory] = useState(() => JSON.parse(localStorage.getItem("literary-history") || "[]"));
  const [favorites, setFavorites] = useState(() => JSON.parse(localStorage.getItem("literary-favorites") || "[]"));
  const [genres, setGenres] = useState("All");
  const [mood, setMood] = useState("All");
  const [reflection, setReflection] = useState("");
  const [rating, setRating] = useState(0);
  const [unlocked, setUnlocked] = useState(false);
  const [spinning, setSpinning] = useState(false);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("All");
  const [mobileNav, setMobileNav] = useState(false);

  useEffect(() => {
    api("/picks").then((data) => {
      setPicks(data.picks || []);
      if (data.picks?.length) setPick(data.picks[0]);
    }).catch(() => toast.error("The reading room is taking a quiet moment."));
  }, []);

  const saveLocal = (key, value) => localStorage.setItem(key, JSON.stringify(value));
  const isFavorite = pick && favorites.includes(pick.id);

  const spin = async () => {
    if (!unlocked && pick) return toast.error("Leave a reflection first to unlock the next draw.");
    setSpinning(true);
    try {
      const params = new URLSearchParams();
      if (genres !== "All") params.set("preferred_genre", genres);
      if (mood !== "All") params.set("preferred_mood", mood);
      if (pick) params.set("exclude_ids", pick.id);
      const data = await api(`/roulette/spin?${params.toString()}`);
      setTimeout(() => {
        setPick(data.pick); setReflection(""); setRating(0); setUnlocked(false); setSpinning(false);
        toast.success("A new reading has entered the room.");
      }, 650);
    } catch { setSpinning(false); toast.error("The roulette wheel stumbled. Try again."); }
  };

  const submitReflection = async (event) => {
    event.preventDefault();
    if (!reflection.trim() || !rating) return toast.error("Add one line and a rating before moving on.");
    try {
      const data = await api("/reflections", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({
        pick_id: pick.id, pick_title: pick.title, author: pick.author, rating, reflection: reflection.trim(), genre: pick.genre
      })});
      const item = { ...data.reflection, timestamp: "Just now" };
      const next = [item, ...history]; setHistory(next); saveLocal("literary-history", next); setUnlocked(true);
      toast.success("Reflection recorded. The next draw is yours.");
    } catch { toast.error("Your reflection could not be saved."); }
  };

  const toggleFavorite = () => {
    if (!pick) return;
    const next = isFavorite ? favorites.filter((id) => id !== pick.id) : [...favorites, pick.id];
    setFavorites(next); saveLocal("literary-favorites", next);
    toast.success(isFavorite ? "Removed from favorites." : "Saved to your shelf.");
  };

  const filtered = useMemo(() => picks.filter((item) => {
    const text = `${item.title} ${item.author} ${item.genre} ${item.category}`.toLowerCase();
    return (!query || text.includes(query.toLowerCase())) && (category === "All" || item.category.toLowerCase().includes(category.toLowerCase()));
  }), [picks, query, category]);

  const changePage = (next) => { setPage(next); setMobileNav(false); };

  return <div className="app-shell">
    <Toaster position="top-center" richColors />
    <header className="topbar" data-testid="site-header">
      <button className="brand" onClick={() => changePage("roulette")} data-testid="brand-home-button">
        <span className="brand-mark"><Feather size={19} /></span><span><b>The Literary Roulette</b><small>one curious read at a time</small></span>
      </button>
      <button className="mobile-menu" onClick={() => setMobileNav(!mobileNav)} data-testid="mobile-menu-button" aria-label="Open navigation">{mobileNav ? <X /> : <Menu />}</button>
      <nav className={`main-nav ${mobileNav ? "open" : ""}`} data-testid="main-navigation">
        {navItems.map(([id, label, Icon]) => <button key={id} className={page === id ? "nav-link active" : "nav-link"} onClick={() => changePage(id)} data-testid={`nav-${id}-button`}><Icon size={16} />{label}</button>)}
      </nav>
      <button className="shelf-link" onClick={() => changePage("favorites")} data-testid="favorites-button"><Heart size={17} fill={favorites.length ? "currentColor" : "none"} /><span>Shelf</span><em data-testid="favorites-count">{favorites.length}</em></button>
    </header>

    <main className="main-content">
      {page === "roulette" && <Roulette pick={pick} spinning={spinning} unlocked={unlocked} reflection={reflection} setReflection={setReflection} rating={rating} setRating={setRating} submitReflection={submitReflection} spin={spin} genres={genres} setGenres={setGenres} mood={mood} setMood={setMood} isFavorite={isFavorite} toggleFavorite={toggleFavorite} />}
      {page === "library" && <Library picks={filtered} query={query} setQuery={setQuery} category={category} setCategory={setCategory} favorites={favorites} setPick={(item) => { setPick(item); setUnlocked(true); changePage("roulette"); }} />}
      {page === "history" && <HistoryView history={history} />}
      {page === "favorites" && <Favorites picks={picks.filter((item) => favorites.includes(item.id))} setPick={(item) => { setPick(item); setUnlocked(true); changePage("roulette"); }} />}
      {page === "contribute" && <Contribute onAdded={(item) => { setPicks([...picks, item]); setPick(item); setUnlocked(true); changePage("roulette"); }} />}
    </main>
    <footer data-testid="site-footer"><span>© The Literary Roulette</span><span>Made for readers who like a little serendipity.</span></footer>
  </div>;
}

function Roulette({ pick, spinning, unlocked, reflection, setReflection, rating, setRating, submitReflection, spin, genres, setGenres, mood, setMood, isFavorite, toggleFavorite }) {
  if (!pick) return <div className="empty-state" data-testid="roulette-loading">Opening the reading room…</div>;
  return <section className="roulette-view" data-testid="roulette-view">
    <div className="roulette-intro"><div><p className="eyebrow"><Sparkles size={14} /> THE NEXT DRAW</p><h1>Find something<br /><i>worth keeping.</i></h1><p className="intro-copy">A reading lottery for the beautifully curious. Every draw is a doorway into a different mind, place, or possibility.</p></div><div className="draw-note"><span>DRAW</span><strong>0{unlocked ? 2 : 1}</strong><small>reflection unlocks the next</small></div></div>
    <div className="preference-strip" data-testid="preference-strip"><span className="strip-label">Nudge the odds</span><label>Genre<select value={genres} onChange={(e) => setGenres(e.target.value)} data-testid="genre-select"><option>All</option><option>Philosophy</option><option>Nature</option><option>Essay</option><option>Surrealism</option><option>Strategy</option></select></label><label>Mood<select value={mood} onChange={(e) => setMood(e.target.value)} data-testid="mood-select"><option>All</option><option>Contemplative</option><option>Bold</option><option>Mysterious</option><option>Serene</option></select></label><span className="wild-note">or leave it wild <span>↗</span></span></div>
    <article className={`reading-sheet ${spinning ? "spinning" : ""}`} data-testid="reading-sheet">
      <div className="sheet-top"><span className="category-tag" data-testid="pick-category">{pick.category}</span><span data-testid="pick-read-time">{pick.read_time}</span><button onClick={toggleFavorite} className="icon-button" data-testid="favorite-toggle-button" aria-label="Save to shelf"><Heart size={18} fill={isFavorite ? "currentColor" : "none"} /></button></div>
      <div className="sheet-body"><div className="pick-meta" data-testid="pick-meta">{pick.culture} <span>·</span> {pick.genre}</div><h2 data-testid="pick-title">{pick.title}</h2><p className="author" data-testid="pick-author">By {pick.author}</p><blockquote data-testid="pick-excerpt">“{pick.excerpt}”</blockquote><a href={pick.source_url} target="_blank" rel="noreferrer" className="source-link" data-testid="source-link">Read the full work <ExternalLink size={15} /></a></div>
      <div className="ritual" data-testid="reflection-ritual"><div className="ritual-heading"><div><p className="eyebrow">THE REFLECTION RITUAL</p><h3>{unlocked ? "The next draw is unlocked." : "Leave a trace before you go."}</h3></div><span className={unlocked ? "status complete" : "status"} data-testid="unlock-status">{unlocked ? "READY" : "LOCKED"}</span></div>{unlocked ? <div className="unlock-row"><p data-testid="saved-reflection">“{reflection}” <span>· {rating}/5</span></p><button onClick={spin} className="primary-button" data-testid="spin-next-button">Draw next <ArrowRight size={16} /></button></div> : <form onSubmit={submitReflection}><div className="rating-row"><span>How did it land?</span><div className="stars" data-testid="rating-control">{[1, 2, 3, 4, 5].map((n) => <button type="button" key={n} onClick={() => setRating(n)} data-testid={`rating-star-${n}`} aria-label={`${n} stars`}><Star size={20} fill={n <= rating ? "currentColor" : "none"} /></button>)}</div></div><div className="reflection-row"><input value={reflection} maxLength="160" onChange={(e) => setReflection(e.target.value)} placeholder="One line. A thought, a question, a feeling…" data-testid="reflection-input" /><button type="submit" className="primary-button" data-testid="submit-reflection-button">Unlock next <ArrowRight size={16} /></button></div></form>}</div>
    </article>
    <div className="spin-area"><button className="secondary-button" onClick={spin} disabled={!unlocked || spinning} data-testid="spin-roulette-button"><Compass size={18} className={spinning ? "rotate" : ""} /> {spinning ? "Drawing…" : "Spin the roulette"}</button><small data-testid="spin-helper">{unlocked ? "Your next surprise is ready." : "Complete the ritual to continue."}</small></div>
  </section>;
}

function Library({ picks, query, setQuery, category, setCategory, favorites, setPick }) { return <section className="page-view" data-testid="library-view"><div className="page-heading"><div><p className="eyebrow">THE READING ROOM</p><h1>A shelf of <i>surprises.</i></h1></div><p>Browse the whole pool when you want to wander without the wheel.</p></div><div className="library-tools"><label className="search-box"><Search size={16} /><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search titles, authors, ideas" data-testid="library-search-input" /></label><div className="category-tabs">{["All", "Short Story", "Essay", "Case Study", "Article"].map((item) => <button className={category === item ? "selected" : ""} key={item} onClick={() => setCategory(item)} data-testid={`category-${item.toLowerCase().replaceAll(" ", "-")}-button`}>{item}</button>)}</div></div><div className="library-grid">{picks.map((item) => <article className="library-item" key={item.id} data-testid={`library-item-${item.id}`}><div className="item-top"><span className="category-tag">{item.category}</span><span>{item.read_time}</span></div><h2>{item.title}</h2><p className="item-author">{item.author}</p><p className="item-excerpt">“{item.excerpt}”</p><div className="item-bottom"><span>{item.culture}</span><button onClick={() => setPick(item)} data-testid={`library-open-${item.id}`}>Open <ArrowRight size={14} /></button></div></article>)}</div>{!picks.length && <div className="empty-state" data-testid="library-empty-state">No readings match that search.</div>}</section>; }

function HistoryView({ history }) { return <section className="page-view narrow" data-testid="history-view"><div className="page-heading"><div><p className="eyebrow">YOUR TRAIL</p><h1>Thoughts <i>kept.</i></h1></div><p>A private, anonymous record of the ideas that stayed with you.</p></div>{history.length ? <div className="history-list">{history.map((item) => <article key={item.id} className="history-item" data-testid={`history-item-${item.id}`}><div><span className="category-tag">{item.rating}/5 stars</span><h2>{item.pick_title}</h2><p>By {item.author}</p></div><blockquote>“{item.reflection}”</blockquote></article>)}</div> : <div className="empty-state" data-testid="history-empty-state">Your first reflection will live here.</div>}</section>; }

function Favorites({ picks, setPick }) { return <section className="page-view narrow" data-testid="favorites-view"><div className="page-heading"><div><p className="eyebrow">YOUR SHELF</p><h1>Saved for <i>later.</i></h1></div></div>{picks.length ? <div className="favorites-list">{picks.map((item) => <button key={item.id} onClick={() => setPick(item)} className="favorite-item" data-testid={`favorite-item-${item.id}`}><Heart size={16} fill="currentColor" /><span><b>{item.title}</b><small>{item.author}</small></span><ArrowRight size={16} /></button>)}</div> : <div className="empty-state" data-testid="favorites-empty-state">Save a reading to build your shelf.</div>}</section>; }

function Contribute({ onAdded }) { const [form, setForm] = useState({ title: "", author: "", category: "Short Story", genre: "General", culture: "Global", mood: "Contemplative", excerpt: "", source_url: "" }); const update = (key, value) => setForm({ ...form, [key]: value }); const submit = async (e) => { e.preventDefault(); if (!form.title || !form.author || !form.excerpt || !form.source_url) return toast.error("Title, author, excerpt, and source are required."); try { const data = await api("/picks/custom", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(form) }); toast.success("Your reading has joined the pool."); onAdded(data.pick); } catch { toast.error("Could not add that reading."); } }; return <section className="page-view narrow" data-testid="contribute-view"><div className="page-heading"><div><p className="eyebrow">OPEN THE POOL</p><h1>Share a <i>discovery.</i></h1></div><p>Know a work that deserves a stranger’s afternoon? Put it in the draw.</p></div><form className="contribute-form" onSubmit={submit}><div className="form-grid"><Field label="Title" value={form.title} onChange={(v) => update("title", v)} test="custom-title-input" required /><Field label="Author" value={form.author} onChange={(v) => update("author", v)} test="custom-author-input" required /></div><div className="form-grid"><Field label="Category" value={form.category} onChange={(v) => update("category", v)} test="custom-category-input" required /><Field label="Genre" value={form.genre} onChange={(v) => update("genre", v)} test="custom-genre-input" required /><Field label="Culture / tradition" value={form.culture} onChange={(v) => update("culture", v)} test="custom-culture-input" required /></div><Field label="Mood" value={form.mood} onChange={(v) => update("mood", v)} test="custom-mood-input" required /><label>Opening excerpt *<textarea required value={form.excerpt} onChange={(e) => update("excerpt", e.target.value)} data-testid="custom-excerpt-input" /></label><Field label="Open source link *" value={form.source_url} onChange={(v) => update("source_url", v)} test="custom-source-input" required /><button className="primary-button full" type="submit" data-testid="submit-custom-pick-button">Add to the roulette <Plus size={16} /></button></form></section>; }
function Field({ label, value, onChange, test, required }) { return <label>{label}{required ? " *" : ""}<input required={required} value={value} onChange={(e) => onChange(e.target.value)} data-testid={test} /></label>; }