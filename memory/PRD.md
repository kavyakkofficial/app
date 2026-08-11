# The Literary Roulette — Product Requirements

## Original problem statement
Build The Literary Roulette, a playful game-like responsive website for anyone who enjoys reading. The core loop is a literary lottery: give the user one surprising, high-quality reading pick at a time from short stories, books, articles, personal essays, and case studies, then require a short one-line reflection and rating before unlocking the next pick. Picks should feel random yet profound, curated for curious minds, sometimes following genres or emerging interests while deliberately introducing diverse cultures, perspectives, emotions, fictional characters, and real-world situations.

## Architecture decisions
- React frontend with FastAPI JSON endpoints and environment-based API URL.
- Curated picks and community contributions are served by the backend; anonymous history and shelf are stored in browser local storage.
- The main flow is a single responsive reading surface with separate Library, History, Shelf, and Contribute views.

## Personas
- Curious readers seeking a meaningful surprise without recommendation fatigue.
- Book clubs, writers, and friends sharing open-source discoveries.

## Core requirements
- One pick at a time from diverse literary and real-world categories.
- Required one-line reflection and 1–5 rating before the next draw.
- Genre and mood nudges with random fallback.
- Anonymous session history, saved shelf, source links, and community submissions.

## Implemented (2026-08-11)
- Rebuilt the roulette view with a locked reflection ritual, rating stars, animated draw state, mood/genre controls, and open-source links.
- Added responsive library search/filtering, anonymous history, favorites shelf, and contribution form.
- Connected frontend requests to REACT_APP_BACKEND_URL and verified production build plus API health.
- Fixed Shelf → Library navigation and contribution validation/default metadata.

## Prioritized backlog
- P0: Add durable session-scoped storage if cross-refresh server persistence becomes necessary.
- P1: Add richer category coverage for articles and personal essays.
- P1: Add a subtle “why this pick” thread based on previous reflections.
- P2: Add shareable reflection cards and weekly reading challenges.

## Next tasks
1. Expand the curated pool with more regions and contemporary open-access writing.
2. Add source validation and moderation for community submissions.
3. Introduce gentle interest trails without removing serendipity.
