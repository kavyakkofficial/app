import os
import uuid
import time
import pytest
import requests
from dotenv import dotenv_values

frontend_env = dotenv_values("/app/frontend/.env")
BASE_URL = (os.environ.get("REACT_APP_BACKEND_URL") or frontend_env.get("REACT_APP_BACKEND_URL")).rstrip("/")
API = f"{BASE_URL}/api"


@pytest.fixture(scope="session")
def session_id():
    return f"TEST-{uuid.uuid4().hex[:12]}"


# ---------- Health & picks ----------

def test_health_returns_50_plus():
    r = requests.get(f"{API}/health", timeout=15)
    assert r.status_code == 200
    body = r.json()
    assert body["status"] == "healthy"
    assert body["total_picks"] >= 50, f"expected >=50 picks, got {body['total_picks']}"


def test_picks_diverse_cultures():
    r = requests.get(f"{API}/picks", timeout=15)
    assert r.status_code == 200
    picks = r.json()["picks"]
    assert len(picks) >= 50
    cultures = {p.get("culture") for p in picks}
    # Sanity check some of the expected diverse cultures from the seed
    expected_any = {"Nigerian", "Japanese", "Argentine", "Argentinian"}
    assert cultures & expected_any, f"no diverse culture match found in {cultures}"
    assert len(cultures) >= 8, f"expected at least 8 unique cultures, got {len(cultures)}"


# ---------- Weekly challenge ----------

def test_weekly_challenge_shape():
    r = requests.get(f"{API}/challenges/weekly", timeout=15)
    assert r.status_code == 200
    b = r.json()
    theme = b["theme"]
    for k in ("slug", "title", "subtitle"):
        assert k in theme and theme[k], f"theme missing {k}"
    assert 1 <= len(b["picks"]) <= 8
    assert isinstance(b["seconds_remaining"], int) and b["seconds_remaining"] >= 0


def test_challenge_draw_from_theme(session_id):
    weekly = requests.get(f"{API}/challenges/weekly", timeout=15).json()
    theme_ids = {p["id"] for p in weekly["picks"]}
    r = requests.get(f"{API}/challenges/draw", params={"session_id": session_id}, timeout=15)
    assert r.status_code == 200
    pick = r.json()["pick"]
    assert pick["id"] in theme_ids


# ---------- Spin ----------

def test_spin_marks_seen(session_id):
    sid = f"{session_id}-spin"
    r = requests.get(f"{API}/roulette/spin", params={"session_id": sid}, timeout=15)
    assert r.status_code == 200
    pick_id = r.json()["pick"]["id"]
    stats = requests.get(f"{API}/stats", params={"session_id": sid}, timeout=15).json()
    assert stats["seen"] >= 1
    # Follow up spin should typically avoid the same one (given >50 picks)
    r2 = requests.get(f"{API}/roulette/spin", params={"session_id": sid}, timeout=15).json()
    assert r2["pick"]["id"] != pick_id


def test_surprise_variety(session_id):
    sid = f"{session_id}-surprise"
    seen_ids = []
    for _ in range(5):
        r = requests.get(f"{API}/roulette/surprise", params={"session_id": sid}, timeout=15)
        assert r.status_code == 200
        seen_ids.append(r.json()["pick"]["id"])
    # All 5 should be unique because pool>>5
    assert len(set(seen_ids)) == 5, f"duplicates in surprise draws: {seen_ids}"


# ---------- Reflections ----------

def test_reflection_persist_and_fetch(session_id):
    sid = f"{session_id}-refl"
    payload = {
        "session_id": sid,
        "pick_id": "pick-1",
        "pick_title": "TEST Title",
        "author": "TEST Author",
        "rating": 5,
        "reflection": "TEST reflection line",
        "genre": "Essay",
    }
    r = requests.post(f"{API}/reflections", json=payload, timeout=15)
    assert r.status_code == 200
    got = requests.get(f"{API}/reflections", params={"session_id": sid}, timeout=15).json()
    ids = [x["reflection"] for x in got["reflections"]]
    assert "TEST reflection line" in ids


def test_reflection_rating_validation():
    bad = requests.post(f"{API}/reflections", json={
        "session_id": "x", "pick_id": "pick-1", "pick_title": "x",
        "author": "x", "rating": 0, "reflection": "x"
    }, timeout=15)
    assert bad.status_code == 422


# ---------- Favorites ----------

def test_favorite_toggle(session_id):
    sid = f"{session_id}-fav"
    real_id = requests.get(f"{API}/picks", timeout=15).json()["picks"][0]["id"]
    # add
    r = requests.post(f"{API}/favorites/toggle/{real_id}", params={"session_id": sid}, timeout=15)
    assert r.status_code == 200 and r.json()["status"] == "added"
    got = requests.get(f"{API}/favorites", params={"session_id": sid}, timeout=15).json()
    assert any(p["id"] == real_id for p in got["favorites"])
    # remove
    r = requests.post(f"{API}/favorites/toggle/{real_id}", params={"session_id": sid}, timeout=15)
    assert r.json()["status"] == "removed"
    got = requests.get(f"{API}/favorites", params={"session_id": sid}, timeout=15).json()
    assert not any(p["id"] == real_id for p in got["favorites"])


# ---------- Custom picks ----------

def test_custom_pick_appears_in_list():
    title = f"TEST Custom {uuid.uuid4().hex[:6]}"
    payload = {
        "title": title, "author": "TEST Author",
        "category": "Essay", "genre": "Essay",
        "culture": "Global", "mood": "Reflective",
        "excerpt": "TEST excerpt", "source_url": "https://example.com",
    }
    r = requests.post(f"{API}/picks/custom", json=payload, timeout=15)
    assert r.status_code == 200
    new_id = r.json()["pick"]["id"]
    all_picks = requests.get(f"{API}/picks", timeout=15).json()["picks"]
    assert any(p["id"] == new_id and p["title"] == title for p in all_picks)


# ---------- Personalization ----------

def test_personalization_biases_spin():
    """After 3 rating=5 reflections on genre=Poetry culture=Japanese,
    spin should return matching picks > 25% over 20 calls (baseline random is ~ pool fraction).
    """
    sid = f"TEST-perso-{uuid.uuid4().hex[:8]}"
    target_culture = "American"
    for i in range(3):
        p = requests.post(f"{API}/reflections", json={
            "session_id": sid,
            "pick_id": f"seed-{i}",
            "pick_title": "seed",
            "author": "seed",
            "rating": 5,
            "reflection": f"seed reflection {i}",
            "culture": target_culture,
        }, timeout=15)
        assert p.status_code == 200

    all_picks = requests.get(f"{API}/picks", timeout=15).json()["picks"]
    matching_ids = {p["id"] for p in all_picks if target_culture.lower() in (p.get("culture", "").lower())}
    assert matching_ids, "no matching picks in the seed"

    hits = 0
    trials = 20
    # Use fresh session per spin so history exclusion doesn't dominate
    for _ in range(trials):
        spin_sid = sid  # keep same session so preference kicks in
        r = requests.get(f"{API}/roulette/spin", params={"session_id": spin_sid}, timeout=15).json()
        if r["pick"]["id"] in matching_ids:
            hits += 1
    rate = hits / trials
    assert rate > 0.25, f"personalization match rate only {rate:.2f} (hits={hits}/{trials})"


# ---------- Persistence across restart ----------

def test_persistence_after_restart():
    sid = f"TEST-persist-{uuid.uuid4().hex[:8]}"
    real_id = requests.get(f"{API}/picks", timeout=15).json()["picks"][0]["id"]
    # write reflection + favorite + custom
    requests.post(f"{API}/reflections", json={
        "session_id": sid, "pick_id": real_id, "pick_title": "T", "author": "A",
        "rating": 4, "reflection": "TEST persistence", "genre": "Essay",
    }, timeout=15).raise_for_status()
    requests.post(f"{API}/favorites/toggle/{real_id}", params={"session_id": sid}, timeout=15).raise_for_status()
    title = f"TEST Persist {uuid.uuid4().hex[:6]}"
    cp = requests.post(f"{API}/picks/custom", json={
        "title": title, "author": "A", "category": "Essay", "genre": "Essay",
        "culture": "Global", "mood": "Reflective", "excerpt": "e",
        "source_url": "https://example.com",
    }, timeout=15).json()
    custom_id = cp["pick"]["id"]

    # restart backend
    import subprocess
    subprocess.run(["sudo", "supervisorctl", "restart", "backend"], check=True)
    # poll health
    for _ in range(30):
        try:
            hr = requests.get(f"{API}/health", timeout=5)
            if hr.status_code == 200:
                break
        except Exception:
            pass
        time.sleep(1)

    refl = requests.get(f"{API}/reflections", params={"session_id": sid}, timeout=15).json()
    assert any(r["reflection"] == "TEST persistence" for r in refl["reflections"])
    fav = requests.get(f"{API}/favorites", params={"session_id": sid}, timeout=15).json()
    assert any(p["id"] == real_id for p in fav["favorites"])
    all_picks = requests.get(f"{API}/picks", timeout=15).json()["picks"]
    assert any(p["id"] == custom_id for p in all_picks)
