from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from typing import List, Optional
import random

app = FastAPI(title="The Literary Roulette API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Initial Curated Library of High-Quality Literary Picks
INITIAL_PICKS = [
    {
        "id": "pick-1",
        "title": "The Library of Babel",
        "author": "Jorge Luis Borges",
        "category": "Short Story",
        "genre": "Philosophy / Surrealism",
        "culture": "Argentine / Latin American",
        "mood": "Contemplative & Mysterious",
        "excerpt": "The universe (which others call the Library) is composed of an indefinite, perhaps infinite number of hexagonal galleries, with vast ventilation shafts in the middle, bounded by very low railings...",
        "source_url": "https://ia800300.us.archive.org/15/items/LabyrinthsJorgeLuisBorges/Labyrinths%20-%20Jorge%20Luis%20Borges.pdf",
        "read_time": "12 min read"
    },
    {
        "id": "pick-2",
        "title": "Walking",
        "author": "Henry David Thoreau",
        "category": "Essay",
        "genre": "Nature / Transcendentalism",
        "culture": "American 19th Century",
        "mood": "Free-spirited & Grounded",
        "excerpt": "I wish to speak a word for Nature, for absolute freedom and wildness, as contrasted with a freedom and culture merely civil—to regard man as an inhabitant, or a part and parcel of Nature, rather than a member of society.",
        "source_url": "https://www.gutenberg.org/files/1022/1022-h/1022-h.htm",
        "read_time": "25 min read"
    },
    {
        "id": "pick-3",
        "title": "A Room of One's Own",
        "author": "Virginia Woolf",
        "category": "Essay",
        "genre": "Feminism / Literary Criticism",
        "culture": "British Modernist",
        "mood": "Intellectual & Bold",
        "excerpt": "A woman must have money and a room of her own if she is to write fiction; and that, as you will see, leaves the great problem of the true nature of woman and the true nature of fiction unsolved.",
        "source_url": "http://gutenberg.net.au/ebooks02/0200791h.html",
        "read_time": "30 min read"
    },
    {
        "id": "pick-4",
        "title": "The Overcoat",
        "author": "Nikolai Gogol",
        "category": "Short Story",
        "genre": "Realism / Satire",
        "culture": "Russian 19th Century",
        "mood": "Melancholic & Wry",
        "excerpt": "In a certain department there was a certain official—not a very high one, it must be said—short of stature, somewhat pockmarked, somewhat red-haired, and even somewhat blind in one eye...",
        "source_url": "https://www.gutenberg.org/files/1342/1342-h/1342-h.htm",
        "read_time": "35 min read"
    },
    {
        "id": "pick-5",
        "title": "Self-Reliance",
        "author": "Ralph Waldo Emerson",
        "category": "Essay",
        "genre": "Philosophy / Individualism",
        "culture": "American Transcendentalist",
        "mood": "Inspiring & Provocative",
        "excerpt": "To believe your own thought, to believe that what is true for you in your private heart is true for all men—that is genius. Speak what you think now in hard words and tomorrow speak what tomorrow thinks in hard words...",
        "source_url": "https://www.gutenberg.org/ebooks/16643",
        "read_time": "20 min read"
    },
    {
        "id": "pick-6",
        "title": "The Metamorphosis",
        "author": "Franz Kafka",
        "category": "Short Story",
        "genre": "Absurdism / Psychological",
        "culture": "Czech / European Modernist",
        "mood": "Surreal & Unsettling",
        "excerpt": "One morning, when Gregor Samsa woke from troubled dreams, he found himself transformed in his bed into a horrible vermin. He lay on his armour-like back, and if he lifted his head a little he could see his brown belly...",
        "source_url": "https://www.gutenberg.org/files/5200/5200-h/5200-h.htm",
        "read_time": "45 min read"
    },
    {
        "id": "pick-7",
        "title": "Meditations",
        "author": "Marcus Aurelius",
        "category": "Case Study / Philosophy",
        "genre": "Stoicism / Ancient Wisdom",
        "culture": "Roman Greco-Roman",
        "mood": "Wise & Serene",
        "excerpt": "When you wake up in the morning, tell yourself: The people I deal with today will be meddling, ungrateful, arrogant, dishonest, jealous, and surly. They are like this because they cannot distinguish good from evil...",
        "source_url": "https://classics.mit.edu/Antoninus/meditations.html",
        "read_time": "15 min read"
    },
    {
        "id": "pick-8",
        "title": "The Art of War",
        "author": "Sun Tzu",
        "category": "Case Study",
        "genre": "Strategy / Philosophy",
        "culture": "Ancient Chinese",
        "mood": "Strategic & Disciplined",
        "excerpt": "All warfare is based on deception. Hence, when able to attack, we must seem unable; when using our forces, we must seem inactive; when we are near, we must make the enemy believe we are far away...",
        "source_url": "https://gutenberg.org/ebooks/132",
        "read_time": "30 min read"
    }
]

# In-memory storage for session data, user library, reflections, and favorites
picks_db = list(INITIAL_PICKS)
reflections_db = []
favorites_db = []

class ReflectionRequest(BaseModel):
    pick_id: str
    pick_title: str
    author: str
    rating: int = Field(..., ge=1, le=5)
    reflection: str = Field(..., min_length=1)
    genre: Optional[str] = "General"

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

@app.get("/api/health")
def health_check():
    return {"status": "healthy", "total_picks": len(picks_db)}

@app.get("/api/picks")
def get_picks(category: Optional[str] = None, genre: Optional[str] = None, mood: Optional[str] = None):
    results = picks_db
    if category and category != "All":
        results = [p for p in results if category.lower() in p["category"].lower()]
    if genre and genre != "All":
        results = [p for p in results if genre.lower() in p["genre"].lower()]
    if mood and mood != "All":
        results = [p for p in results if mood.lower() in p["mood"].lower()]
    return {"picks": results, "count": len(results)}

@app.get("/api/roulette/spin")
def spin_roulette(preferred_genre: Optional[str] = None, preferred_mood: Optional[str] = None, exclude_ids: Optional[str] = None):
    excluded = exclude_ids.split(",") if exclude_ids else []
    available = [p for p in picks_db if p["id"] not in excluded]
    
    if not available:
        # Reset if all excluded
        available = picks_db

    # Weighted random if preferences provided
    matched = available
    if preferred_genre and preferred_genre != "All":
        genre_matches = [p for p in available if preferred_genre.lower() in p["genre"].lower()]
        if genre_matches:
            matched = genre_matches

    if preferred_mood and preferred_mood != "All":
        mood_matches = [p for p in matched if preferred_mood.lower() in p["mood"].lower()]
        if mood_matches:
            matched = mood_matches

    selected = random.choice(matched)
    return {"pick": selected}

@app.post("/api/reflections")
def save_reflection(req: ReflectionRequest):
    new_ref = {
        "id": f"ref-{len(reflections_db) + 1}",
        "pick_id": req.pick_id,
        "pick_title": req.pick_title,
        "author": req.author,
        "rating": req.rating,
        "reflection": req.reflection,
        "genre": req.genre,
        "timestamp": "Just now"
    }
    reflections_db.insert(0, new_ref)
    return {"status": "success", "reflection": new_ref, "total_reflections": len(reflections_db)}

@app.get("/api/reflections")
def get_reflections():
    return {"reflections": reflections_db}

@app.post("/api/picks/custom")
def add_custom_pick(req: CustomPickRequest):
    new_pick = {
        "id": f"custom-{len(picks_db) + 1}",
        "title": req.title,
        "author": req.author,
        "category": req.category,
        "genre": req.genre,
        "culture": req.culture,
        "mood": req.mood,
        "excerpt": req.excerpt,
        "source_url": req.source_url,
        "read_time": req.read_time or "10 min read"
    }
    picks_db.append(new_pick)
    return {"status": "success", "pick": new_pick}

@app.get("/api/favorites")
def get_favorites():
    fav_items = [p for p in picks_db if p["id"] in favorites_db]
    return {"favorites": fav_items}

@app.post("/api/favorites/toggle/{pick_id}")
def toggle_favorite(pick_id: str):
    if pick_id in favorites_db:
        favorites_db.remove(pick_id)
        status = "removed"
    else:
        favorites_db.append(pick_id)
        status = "added"
    return {"status": status, "pick_id": pick_id, "favorites": favorites_db}

if __name__ == "__main__":
    import uvicorn
    uvicorn.run("server:app", host="0.0.0.0", port=8000, reload=True)
