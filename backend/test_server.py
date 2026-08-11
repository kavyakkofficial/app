from fastapi.testclient import TestClient
from server import app

client = TestClient(app)

def test_health():
    response = client.get("/api/health")
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "healthy"
    assert data["total_picks"] > 0

def test_get_picks():
    response = client.get("/api/picks")
    assert response.status_code == 200
    data = response.json()
    assert "picks" in data
    assert len(data["picks"]) > 0

def test_spin_roulette():
    response = client.get("/api/roulette/spin?preferred_genre=Philosophy")
    assert response.status_code == 200
    data = response.json()
    assert "pick" in data
    assert "title" in data["pick"]
    assert "author" in data["pick"]

def test_save_reflection():
    payload = {
        "pick_id": "pick-1",
        "pick_title": "The Library of Babel",
        "author": "Jorge Luis Borges",
        "rating": 5,
        "reflection": "A mesmerizing exploration of infinity and human limitation.",
        "genre": "Philosophy"
    }
    response = client.post("/api/reflections", json=payload)
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "success"
    assert data["reflection"]["rating"] == 5

def test_add_custom_pick():
    payload = {
        "title": "Test Custom Literary Work",
        "author": "Test Author",
        "category": "Short Story",
        "genre": "Experimental",
        "culture": "Universal",
        "mood": "Playful",
        "excerpt": "This is a test excerpt for custom pick submission.",
        "source_url": "https://example.com/test",
        "read_time": "5 min read"
    }
    response = client.post("/api/picks/custom", json=payload)
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "success"
    assert data["pick"]["title"] == "Test Custom Literary Work"
