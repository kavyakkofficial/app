import os
import random
import hashlib
from datetime import datetime, timezone, timedelta
from typing import List, Optional, Dict, Any

from fastapi import FastAPI, HTTPException, Query, Header
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from dotenv import load_dotenv
from motor.motor_asyncio import AsyncIOMotorClient

from picks_seed import CURATED_PICKS, WEEKLY_THEMES

load_dotenv()

MONGO_URL = os.environ.get("MONGO_URL")
DB_NAME = os.environ.get("DB_NAME", "test_database")

client = AsyncIOMotorClient(MONGO_URL)
db = client[DB_NAME]

picks_col = db["picks"]
reflections_col = db["reflections"]
favorites_col = db["favorites"]
history_col = db["session_history"]

app = FastAPI(title="The Literary Roulette API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ---------- Helpers ----------

def strip_id(doc: Dict[str, Any]) -> Dict[str, Any]:
    """Remove Mongo _id and return a plain JSON-safe dict."""
    if not doc:
        return doc
    doc = dict(doc)
    doc.pop("_id", None)
    return doc


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def compute_week_index() -> int:
    """Deterministic weekly index used to rotate themes."""
    epoch = datetime(2026, 1, 5, tzinfo=timezone.utc)  # any Monday reference
    delta = datetime.now(timezone.utc) - epoch
    return max(0, delta.days // 7)


# ---------- Models ----------

class ReflectionRequest(BaseModel):
    session_id: str = Field(..., min_length=1)
    pick_id: str
    pick_title: str
    author: str
    rating: int = Field(..., ge=1, le=5)
    reflection: str = Field(..., min_length=1)
    genre: Optional[str] = "General"
    culture: Optional[str] = None
    category: Optional[str] = None
    mood: Optional[str] = None
    follow_up_to: Optional[str] = None


class CustomPickRequest(BaseModel):
    title: str = Field(..., min_length=1)
    author: str = Field(..., min_length=1)
    category: str = Field(..., min_length=1)
    genre: str = Field(..., min_length=1)
    culture: str = Field(..., min_length=1)
    mood: str = Field(..., min_length=1)
    excerpt: str = Field(..., min_length=1)
    source_url: str = Field(..., min_length=1)
    read_time: Optional[str] = "10 min read"
    contributor: Optional[str] = "Anonymous"


# ---------- Startup: seed curated picks (idempotent) ----------

@app.on_event("startup")
async def seed_picks():
    for pick in CURATED_PICKS:
        await picks_col.update_one(
            {"id": pick["id"]},
            {"$set": {**pick, "source": "curated"}},
            upsert=True,
        )
    # Indexes
    await picks_col.create_index("id", unique=True)
    await reflections_col.create_index([("session_id", 1), ("created_at", -1)])
    await favorites_col.create_index([("session_id", 1), ("pick_id", 1)], unique=True)
    await history_col.create_index([("session_id", 1), ("seen_at", -1)])


# ---------- Basic ----------

@app.get("/api/health")
async def health_check():
    total = await picks_col.count_documents({})
    return {"status": "healthy", "total_picks": total, "week_index": compute_week_index()}


# ---------- Picks browsing ----------

@app.get("/api/picks")
async def get_picks(
    category: Optional[str] = None,
    genre: Optional[str] = None,
    mood: Optional[str] = None,
    limit: int = 500,
):
    q: Dict[str, Any] = {}
    if category and category != "All":
        q["category"] = {"$regex": category, "$options": "i"}
    if genre and genre != "All":
        q["genre"] = {"$regex": genre, "$options": "i"}
    if mood and mood != "All":
        q["mood"] = {"$regex": mood, "$options": "i"}

    cursor = picks_col.find(q).limit(limit)
    results = [strip_id(doc) async for doc in cursor]
    return {"picks": results, "count": len(results)}


@app.get("/api/picks/editor-daily")
async def editor_daily():
    """Deterministic hand-picked daily read — same for everyone that day."""
    all_picks = [strip_id(doc) async for doc in picks_col.find({"source": "curated"}).sort("id", 1).limit(2000)]
    if not all_picks:
        raise HTTPException(status_code=404, detail="No curated picks yet")
    now = datetime.now(timezone.utc)
    day_of_year = int(now.strftime("%j"))
    year = now.year
    idx = (year * 366 + day_of_year) % len(all_picks)
    pick = all_picks[idx]
    notes = [
        "Slow down and start here.",
        "Perfect for a fifteen-minute window.",
        "A stranger's afternoon, kindly.",
        "Read it once. Then read it again.",
        "Today's doorway.",
        "A quiet detonation.",
        "Bring a cup of something warm.",
    ]
    return {"pick": pick, "editor_note": notes[day_of_year % len(notes)], "date": now.date().isoformat()}


@app.get("/api/picks/{pick_id}")
async def get_pick(pick_id: str):
    doc = await picks_col.find_one({"id": pick_id})
    if not doc:
        raise HTTPException(status_code=404, detail="Pick not found")
    return {"pick": strip_id(doc)}


# ---------- Roulette: personalized draw ----------

async def _seen_pick_ids(session_id: str, limit: int = 40) -> List[str]:
    cursor = history_col.find({"session_id": session_id}).sort("seen_at", -1).limit(limit)
    return [doc["pick_id"] async for doc in cursor]


async def _preference_signal(session_id: str) -> Dict[str, Dict[str, float]]:
    """Build a weighted preference profile from the user's reflections.

    Returns weight maps for genre, culture, category, mood. A rating >= 4
    is a positive signal; <= 2 is negative; 3 is neutral.
    """
    weights = {"genre": {}, "culture": {}, "category": {}, "mood": {}}
    cursor = reflections_col.find({"session_id": session_id}).sort("created_at", -1).limit(30)
    async for ref in cursor:
        rating = ref.get("rating", 3)
        boost = 0.0
        if rating >= 5:
            boost = 1.0
        elif rating == 4:
            boost = 0.6
        elif rating == 3:
            boost = 0.1
        elif rating == 2:
            boost = -0.4
        else:
            boost = -0.8
        for facet in ("genre", "culture", "category", "mood"):
            value = ref.get(facet)
            if value:
                weights[facet][value] = weights[facet].get(value, 0.0) + boost
    return weights


def _pick_weight(pick: Dict[str, Any], prefs: Dict[str, Dict[str, float]], coeff: float = 0.15) -> float:
    """Base weight 1.0 plus small nudges from prefs. `coeff` controls strength
    (0.15 for gentle serendipity, 0.4 for bold personalization)."""
    score = 1.0
    for facet in ("genre", "culture", "category", "mood"):
        value = pick.get(facet)
        if not value:
            continue
        for pref_value, w in prefs[facet].items():
            if pref_value and pref_value.lower() in value.lower():
                score += coeff * w
    return max(0.1, score)


def _weighted_choice(picks: List[Dict[str, Any]], weights: List[float]) -> Dict[str, Any]:
    total = sum(weights)
    r = random.random() * total
    upto = 0.0
    for pick, w in zip(picks, weights):
        upto += w
        if upto >= r:
            return pick
    return picks[-1]


async def _record_seen(session_id: str, pick_id: str):
    await history_col.insert_one({
        "session_id": session_id,
        "pick_id": pick_id,
        "seen_at": now_iso(),
    })


@app.get("/api/roulette/spin")
async def spin_roulette(
    session_id: str = Query(...),
    preferred_genre: Optional[str] = None,
    preferred_mood: Optional[str] = None,
    exclude_ids: Optional[str] = None,
    strength: Optional[str] = "gentle",
):
    excluded = set(exclude_ids.split(",")) if exclude_ids else set()
    seen = set(await _seen_pick_ids(session_id, limit=20))
    excluded |= seen

    all_picks = [strip_id(doc) async for doc in picks_col.find({}).limit(2000)]
    available = [p for p in all_picks if p["id"] not in excluded]
    if not available:
        available = all_picks

    # Nudge with preferences
    matched = available
    if preferred_genre and preferred_genre != "All":
        m = [p for p in matched if preferred_genre.lower() in p.get("genre", "").lower()]
        if m:
            matched = m
    if preferred_mood and preferred_mood != "All":
        m = [p for p in matched if preferred_mood.lower() in p.get("mood", "").lower()]
        if m:
            matched = m

    prefs = await _preference_signal(session_id)
    coeff = 0.4 if (strength or "").lower() == "bold" else 0.15
    weights = [_pick_weight(p, prefs, coeff=coeff) for p in matched]
    selected = _weighted_choice(matched, weights)

    await _record_seen(session_id, selected["id"])
    return {
        "pick": selected,
        "personalized": any(prefs[k] for k in prefs),
        "strength": "bold" if coeff > 0.2 else "gentle",
    }


@app.get("/api/roulette/surprise")
async def surprise_me(session_id: str = Query(...)):
    """Stronger variety guarantee: avoid recent categories, cultures, and genres."""
    all_picks = [strip_id(doc) async for doc in picks_col.find({}).limit(2000)]
    seen_ids = set(await _seen_pick_ids(session_id, limit=40))

    # Track recently seen facets to actively diversify
    recent_cursor = history_col.find({"session_id": session_id}).sort("seen_at", -1).limit(10)
    recent_ids = [doc["pick_id"] async for doc in recent_cursor]
    recent_docs = [p for p in all_picks if p["id"] in recent_ids]
    recent_categories = {p.get("category") for p in recent_docs}
    recent_cultures = {p.get("culture") for p in recent_docs}
    recent_genres = {p.get("genre") for p in recent_docs}

    # Progressive relaxation
    tiers = [
        lambda p: p["id"] not in seen_ids
                  and p.get("category") not in recent_categories
                  and p.get("culture") not in recent_cultures
                  and p.get("genre") not in recent_genres,
        lambda p: p["id"] not in seen_ids
                  and (p.get("category") not in recent_categories or p.get("culture") not in recent_cultures),
        lambda p: p["id"] not in seen_ids,
        lambda p: True,
    ]

    pool: List[Dict[str, Any]] = []
    for tier in tiers:
        pool = [p for p in all_picks if tier(p)]
        if pool:
            break

    selected = random.choice(pool)
    await _record_seen(session_id, selected["id"])
    return {"pick": selected, "mode": "surprise"}


# ---------- Reflections ----------

@app.post("/api/reflections")
async def save_reflection(req: ReflectionRequest):
    ref = {
        "id": hashlib.sha1(f"{req.session_id}{req.pick_id}{now_iso()}".encode()).hexdigest()[:16],
        "session_id": req.session_id,
        "pick_id": req.pick_id,
        "pick_title": req.pick_title,
        "author": req.author,
        "rating": req.rating,
        "reflection": req.reflection,
        "genre": req.genre,
        "culture": req.culture,
        "category": req.category,
        "mood": req.mood,
        "follow_up_to": req.follow_up_to,
        "created_at": now_iso(),
    }
    await reflections_col.insert_one(ref)
    total = await reflections_col.count_documents({"session_id": req.session_id})
    return {"status": "success", "reflection": strip_id(ref), "total_reflections": total}


@app.get("/api/reflections")
async def get_reflections(session_id: str = Query(...)):
    cursor = reflections_col.find({"session_id": session_id}).sort("created_at", -1).limit(200)
    items = [strip_id(doc) async for doc in cursor]
    return {"reflections": items}


# ---------- Custom picks ----------

@app.post("/api/picks/custom")
async def add_custom_pick(req: CustomPickRequest):
    pick_id = f"custom-{hashlib.sha1((req.title + req.author + now_iso()).encode()).hexdigest()[:10]}"
    pick = {
        "id": pick_id,
        "title": req.title,
        "author": req.author,
        "category": req.category,
        "genre": req.genre,
        "culture": req.culture,
        "mood": req.mood,
        "excerpt": req.excerpt,
        "source_url": req.source_url,
        "read_time": req.read_time or "10 min read",
        "contributor": req.contributor or "Anonymous",
        "source": "community",
        "created_at": now_iso(),
    }
    await picks_col.insert_one(pick)
    return {"status": "success", "pick": strip_id(pick)}


# ---------- Favorites ----------

@app.get("/api/favorites")
async def get_favorites(session_id: str = Query(...)):
    cursor = favorites_col.find({"session_id": session_id})
    fav_ids = [doc["pick_id"] async for doc in cursor]
    if not fav_ids:
        return {"favorites": []}
    picks = [strip_id(doc) async for doc in picks_col.find({"id": {"$in": fav_ids}})]
    return {"favorites": picks}


@app.post("/api/favorites/toggle/{pick_id}")
async def toggle_favorite(pick_id: str, session_id: str = Query(...)):
    existing = await favorites_col.find_one({"session_id": session_id, "pick_id": pick_id})
    if existing:
        await favorites_col.delete_one({"session_id": session_id, "pick_id": pick_id})
        return {"status": "removed", "pick_id": pick_id}
    await favorites_col.insert_one({
        "session_id": session_id,
        "pick_id": pick_id,
        "created_at": now_iso(),
    })
    return {"status": "added", "pick_id": pick_id}


# ---------- Weekly challenge ----------

@app.get("/api/challenges/weekly")
async def weekly_challenge():
    week = compute_week_index()
    theme = WEEKLY_THEMES[week % len(WEEKLY_THEMES)]

    # Match picks by tags/culture/genre keywords declared in the theme
    or_clauses = []
    for kw in theme["match_any"]:
        for field in ("genre", "culture", "category", "mood"):
            or_clauses.append({field: {"$regex": kw, "$options": "i"}})
    cursor = picks_col.find({"$or": or_clauses}).limit(60) if or_clauses else picks_col.find({}).limit(60)
    picks = [strip_id(doc) async for doc in cursor]
    # Cap the featured list, deterministically shuffled by week
    rng = random.Random(week)
    rng.shuffle(picks)
    picks = picks[:8]

    # Compute time remaining in the current 7-day window
    epoch = datetime(2026, 1, 5, tzinfo=timezone.utc)
    now = datetime.now(timezone.utc)
    week_start = epoch + timedelta(days=week * 7)
    week_end = week_start + timedelta(days=7)
    remaining = int((week_end - now).total_seconds())

    return {
        "week_index": week,
        "theme": theme,
        "picks": picks,
        "seconds_remaining": max(0, remaining),
    }


@app.get("/api/challenges/draw")
async def challenge_draw(session_id: str = Query(...)):
    """Draw a pick from the current weekly challenge pool with variety guarantees."""
    data = await weekly_challenge()
    theme_picks = data["picks"]
    if not theme_picks:
        raise HTTPException(status_code=404, detail="No picks available for this theme")

    seen_ids = set(await _seen_pick_ids(session_id, limit=40))
    pool = [p for p in theme_picks if p["id"] not in seen_ids] or theme_picks
    selected = random.choice(pool)
    await _record_seen(session_id, selected["id"])
    return {"pick": selected, "theme": data["theme"]}


# ---------- Stats (used for UI hints) ----------

@app.get("/api/stats")
async def stats(session_id: str = Query(...)):
    total = await picks_col.count_documents({})
    reflections = await reflections_col.count_documents({"session_id": session_id})
    seen = await history_col.count_documents({"session_id": session_id})
    favorites = await favorites_col.count_documents({"session_id": session_id})
    return {
        "total_picks": total,
        "reflections": reflections,
        "seen": seen,
        "favorites": favorites,
    }


# ---------- Streak ----------

def _current_week_window():
    epoch = datetime(2026, 1, 5, tzinfo=timezone.utc)
    week = compute_week_index()
    start = epoch + timedelta(days=week * 7)
    end = start + timedelta(days=7)
    return start, end, week


@app.get("/api/streak")
async def streak(session_id: str = Query(...)):
    """Count reflections this week that match the current weekly theme.
    Badge is awarded once >= 5 matching reflections in the 7-day window."""
    start, end, week = _current_week_window()
    theme = WEEKLY_THEMES[week % len(WEEKLY_THEMES)]
    match_keywords = [kw.lower() for kw in theme["match_any"]]

    cursor = reflections_col.find({
        "session_id": session_id,
        "created_at": {"$gte": start.isoformat(), "$lt": end.isoformat()},
    })

    total_this_week = 0
    matches = 0
    async for ref in cursor:
        total_this_week += 1
        blob = " ".join(str(ref.get(f, "") or "").lower() for f in ("genre", "culture", "category", "mood"))
        if any(kw in blob for kw in match_keywords):
            matches += 1

    goal = 5
    return {
        "week_index": week,
        "theme": theme,
        "count": matches,
        "total_this_week": total_this_week,
        "goal": goal,
        "earned": matches >= goal,
        "seconds_remaining": max(0, int((end - datetime.now(timezone.utc)).total_seconds())),
    }


@app.get("/api/streak/history")
async def streak_history(session_id: str = Query(...), weeks: int = 12):
    """Return per-week streak status for the last N weeks (default 12)."""
    epoch = datetime(2026, 1, 5, tzinfo=timezone.utc)
    current = compute_week_index()
    goal = 5
    weeks = max(1, min(52, weeks))

    oldest_start = epoch + timedelta(days=max(0, (current - weeks + 1)) * 7)
    cursor = reflections_col.find({
        "session_id": session_id,
        "created_at": {"$gte": oldest_start.isoformat()},
    })
    all_refs = [ref async for ref in cursor]

    result = []
    for offset in range(weeks):
        w = current - (weeks - 1 - offset)  # oldest → newest
        if w < 0:
            continue
        w_start = epoch + timedelta(days=w * 7)
        w_end = w_start + timedelta(days=7)
        theme = WEEKLY_THEMES[w % len(WEEKLY_THEMES)]
        kws = [kw.lower() for kw in theme["match_any"]]

        matches = 0
        total = 0
        for ref in all_refs:
            ts = ref.get("created_at", "")
            if ts < w_start.isoformat() or ts >= w_end.isoformat():
                continue
            total += 1
            blob = " ".join(str(ref.get(f, "") or "").lower() for f in ("genre", "culture", "category", "mood"))
            if any(kw in blob for kw in kws):
                matches += 1

        result.append({
            "week_index": w,
            "theme_slug": theme["slug"],
            "theme_title": theme["title"],
            "start": w_start.date().isoformat(),
            "end": (w_end - timedelta(days=1)).date().isoformat(),
            "count": matches,
            "total": total,
            "goal": goal,
            "earned": matches >= goal,
            "is_current": w == current,
        })
    return {"weeks": result}


@app.get("/api/reflections/calendar")
async def reflections_calendar(session_id: str = Query(...), days: int = 90):
    """Return per-day reflection counts for the last N days."""
    days = max(7, min(365, days))
    now = datetime.now(timezone.utc)
    start = (now - timedelta(days=days - 1)).replace(hour=0, minute=0, second=0, microsecond=0)

    cursor = reflections_col.find({
        "session_id": session_id,
        "created_at": {"$gte": start.isoformat()},
    })
    counts: Dict[str, int] = {}
    async for ref in cursor:
        ts = ref.get("created_at", "")
        if not ts:
            continue
        day = ts[:10]  # YYYY-MM-DD
        counts[day] = counts.get(day, 0) + 1

    entries = []
    for i in range(days):
        d = (start + timedelta(days=i)).date().isoformat()
        entries.append({"date": d, "count": counts.get(d, 0)})
    return {"days": entries, "start": start.date().isoformat(), "end": now.date().isoformat()}


@app.get("/api/challenges/recap")
async def theme_recap(session_id: str = Query(...), week_index: Optional[int] = None):
    """Return a short recap of a completed week's reading + reflections
    inside that week's theme. Defaults to the immediately-previous week."""
    epoch = datetime(2026, 1, 5, tzinfo=timezone.utc)
    current = compute_week_index()
    target = current - 1 if week_index is None else int(week_index)
    if target < 0:
        return {"available": False, "reason": "no previous week"}

    theme = WEEKLY_THEMES[target % len(WEEKLY_THEMES)]
    kws = [kw.lower() for kw in theme["match_any"]]
    w_start = epoch + timedelta(days=target * 7)
    w_end = w_start + timedelta(days=7)

    cursor = reflections_col.find({
        "session_id": session_id,
        "created_at": {"$gte": w_start.isoformat(), "$lt": w_end.isoformat()},
        "follow_up_to": None,
    })

    matches: List[Dict[str, Any]] = []
    total = 0
    async for ref in cursor:
        total += 1
        blob = " ".join(str(ref.get(f, "") or "").lower() for f in ("genre", "culture", "category", "mood"))
        if any(kw in blob for kw in kws):
            matches.append(strip_id(ref))

    if not matches and total == 0:
        return {"available": False, "week_index": target, "theme": theme}

    matches.sort(key=lambda r: (r.get("rating", 0), r.get("created_at", "")), reverse=True)
    top = matches[0] if matches else None
    unique_picks = []
    seen_ids = set()
    for r in matches:
        pid = r.get("pick_id")
        if pid and pid not in seen_ids:
            unique_picks.append({"pick_id": pid, "title": r.get("pick_title"), "author": r.get("author"), "rating": r.get("rating")})
            seen_ids.add(pid)

    return {
        "available": True,
        "week_index": target,
        "theme": theme,
        "start": w_start.date().isoformat(),
        "end": (w_end - timedelta(days=1)).date().isoformat(),
        "matching_count": len(matches),
        "total_count": total,
        "goal": 5,
        "earned": len(matches) >= 5,
        "top_reflection": top,
        "picks": unique_picks[:6],
        "is_current": target == current,
    }


@app.get("/api/passport")
async def reader_passport(session_id: str = Query(...)):
    """Return a passport-style grouping of every culture the reader has opened."""
    cursor = history_col.find({"session_id": session_id}).sort("seen_at", -1).limit(1000)
    seen: Dict[str, str] = {}
    order: List[str] = []
    async for doc in cursor:
        pid = doc.get("pick_id")
        if not pid:
            continue
        if pid not in seen:
            seen[pid] = doc.get("seen_at", "")
            order.append(pid)

    if not seen:
        return {"stamps": [], "total_reads": 0, "total_cultures": 0, "first_seen": None, "latest_seen": None}

    picks = [strip_id(p) async for p in picks_col.find({"id": {"$in": list(seen.keys())}})]
    pick_by_id = {p["id"]: p for p in picks}

    by_culture: Dict[str, Dict[str, Any]] = {}
    for pid in order:
        p = pick_by_id.get(pid)
        if not p:
            continue
        culture = (p.get("culture") or "Unknown").strip() or "Unknown"
        entry = by_culture.setdefault(culture, {
            "culture": culture,
            "count": 0,
            "titles": [],
            "latest_seen": "",
            "first_seen": "",
        })
        entry["count"] += 1
        if len(entry["titles"]) < 4:
            entry["titles"].append({
                "id": p["id"],
                "title": p.get("title"),
                "author": p.get("author"),
                "category": p.get("category"),
            })
        ts = seen.get(pid, "")
        if ts and ts > entry["latest_seen"]:
            entry["latest_seen"] = ts
        if ts and (not entry["first_seen"] or ts < entry["first_seen"]):
            entry["first_seen"] = ts

    stamps = sorted(by_culture.values(), key=lambda s: (-s["count"], s["culture"]))
    all_ts = [s["latest_seen"] for s in stamps if s["latest_seen"]]
    all_first = [s["first_seen"] for s in stamps if s["first_seen"]]
    return {
        "stamps": stamps,
        "total_reads": sum(s["count"] for s in stamps),
        "total_cultures": len(stamps),
        "first_seen": min(all_first) if all_first else None,
        "latest_seen": max(all_ts) if all_ts else None,
    }


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("server:app", host="0.0.0.0", port=8001, reload=True)
