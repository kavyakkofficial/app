import os
import requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL", "https://reflection-reads.preview.emergentagent.com").rstrip("/")

def test_health_and_picks():
    r = requests.get(f"{BASE_URL}/api/health", timeout=15)
    assert r.status_code == 200 and r.json()["total_picks"] >= 8
    p = requests.get(f"{BASE_URL}/api/picks", timeout=15)
    assert p.status_code == 200 and len(p.json()["picks"]) >= 8

def test_spin_and_reflection_validation():
    r = requests.get(f"{BASE_URL}/api/roulette/spin?exclude_ids=pick-1", timeout=15)
    assert r.status_code == 200 and r.json()["pick"]["id"] != "pick-1"
    bad = requests.post(f"{BASE_URL}/api/reflections", json={"pick_id":"pick-1","pick_title":"x","author":"x","rating":0,"reflection":"x"}, timeout=15)
    assert bad.status_code == 422

def test_custom_pick_and_reflection_persistence():
    payload = {"title":"TEST API Reading","author":"TEST Author","category":"Essay","genre":"Essay","culture":"Global","mood":"Reflective","excerpt":"TEST excerpt","source_url":"https://example.com"}
    r = requests.post(f"{BASE_URL}/api/picks/custom", json=payload, timeout=15)
    assert r.status_code == 200 and r.json()["pick"]["title"] == payload["title"]
    reflection = {"pick_id":"pick-1","pick_title":"The Library of Babel","author":"Jorge Luis Borges","rating":5,"reflection":"TEST reflection","genre":"Philosophy"}
    rr = requests.post(f"{BASE_URL}/api/reflections", json=reflection, timeout=15)
    assert rr.status_code == 200 and rr.json()["reflection"]["reflection"] == "TEST reflection"