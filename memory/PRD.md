# The Literary Roulette — Product Requirements

## Original problem statement
Build The Literary Roulette, a playful game-like responsive website for anyone who enjoys reading. The core loop is a literary lottery: give the user one surprising, high-quality reading pick at a time from short stories, books, articles, personal essays, and case studies, then require a short one-line reflection and rating before unlocking the next pick. Picks should feel random yet profound, curated for curious minds, sometimes following genres or emerging interests while deliberately introducing diverse cultures, perspectives, emotions, fictional characters, and real-world situations.

## Architecture
- React frontend (playful roulette + elegant reading surface, DM Sans + Fraunces typography).
- FastAPI backend with async Motor MongoDB driver.
- All session-scoped data (reflections, favorites, history) keyed off a `session_id` stored in `localStorage` — anonymous by design.
- Curated pool seeded on backend startup (idempotent upsert by pick id).

## Personas
- Curious readers seeking a meaningful surprise without recommendation fatigue.
- Book clubs, writers, and friends sharing open-source discoveries.

## Core requirements
- One pick at a time from diverse literary and real-world categories.
- Required one-line reflection and 1–5 rating before the next draw.
- Genre and mood nudges with random fallback.
- Anonymous session history, saved shelf, source links, and community submissions.

## Implemented (2026-08-11 — session 4)
- **Follow-Up Reflections**: Tapping any history item opens the pick on the Roulette view with a "REVISITING" panel showing the original reflection, any prior follow-ups (indented with ↳), and an input to layer a fresh thought. Backend accepts `follow_up_to` on `/api/reflections`; history now renders originals with their follow-ups nested underneath.

## Implemented (2026-08-11 — session 3)
- **Reflection Deep-Dive**: History cards are now clickable; tapping any past reflection re-opens the pick via `/api/picks/{pick_id}`.
- **Personalization Toggle**: Preference strip includes a Gentle / Bold switch (persisted in localStorage) that increases the ratings-based nudge coefficient from 0.15 → 0.4.
- **Streak Badges**: New `/api/streak` endpoint counts theme-matching reflections in the current 7-day window; a badge is earned at 5. Progress bar surfaces on the Weekly page and a compact badge sits inside the weekly-challenge strip on Roulette.
- **Editor Pick Ribbon**: New `/api/picks/editor-daily` returns a deterministic per-day pick with a rotating editor's note; a dismissable ribbon appears at the top of Roulette until the user dismisses it (per-day dismissal in localStorage).

## Implemented (2026-08-11 — session 2)
- Migrated all persistence from in-memory lists to MongoDB (`picks`, `reflections`, `favorites`, `session_history`).
- Expanded curated library to 52 diverse open-source picks across Argentine, Russian, Japanese, Chinese, Bengali, Nigerian, Iranian-American, Brazilian, Sri Lankan, Caribbean-American and more.
- Added **Surprise Me** endpoint (`/api/roulette/surprise`) with progressive variety guarantees (avoids recent category / culture / genre).
- Added **Weekly Themed Challenges** (`/api/challenges/weekly`, `/api/challenges/draw`) — 8-theme rotation on a deterministic 7-day cycle, each theme surfacing matching picks and a countdown.
- Added reflection-driven **personalization**: recent ratings gently bias future draws by ~15% per matching facet (genre/culture/category/mood), preserving serendipity.
- Frontend: added Surprise Me button, weekly-challenge strip on Roulette, dedicated Weekly page with theme card + timer + curated set, hints for personalized/surprise/challenge draws, session-based persistence.

## Implemented (session 1)
- Rebuilt the roulette view with a locked reflection ritual, rating stars, animated draw state, mood/genre controls, and open-source links.
- Added responsive library search/filtering, anonymous history, favorites shelf, and contribution form.

## Prioritized backlog
- P1: Optional pick_id existence validation in favorites/reflections to prevent orphan data.
- P1: Stronger personalization option (toggle: gentle vs. bold).
- P2: Shareable reflection cards.
- P2: Weekly-challenge streak badge or "5 in a week" reward moment.
- P2: Editorial/moderation flow for community submissions.

## Next tasks
1. (Optional) Add pick_id validation on write endpoints.
2. Optional: Split App.js into smaller module files for maintainability.
3. Editorial/moderation flow for community picks.
