# Current State

Last updated: 2026-12-08.

## Data

- `src/data/quests.json` holds 10 story chapters: Tour, Falling Skies, Accidental Witness, Batya, Blue Fire, Boreas, The Unheard, They Are Already Here, The Labyrinth, and The Ticket.
- The data was checked against the official EFT wiki on 2026-12-07, and against in-game chapter screens on 2026-12-08 (game patch 1.3.5.1). See `docs/quest-research-2026-12.md` for sources, patch history, and open questions.
- Step notes mark the major evidence items, the points of no return for Savior, and the PvP-only and PvE-only steps.
- Map telemetry and boss intel cards use static data in `src/components/dashboard/dashboardData.ts`. They are flavor text, not live game data.

## Storage

- Progress is local-only, in localStorage. There is no backend.
- The Supabase backend was removed in December 2026. The Supabase project no longer resolves in DNS.
- Progress that was saved under the old step IDs (before December 2026) does not carry over, because all step IDs changed.

## Views

- `PRIORITY_DEPLOYMENT`: next raid plan by map, with setup steps, required gear, and editable task cards.
- `STORYLINE_PROGRESS`: progress by chapter and by map, with dependency chains.
- `QUEST_INFORMATION`: per-step detail with requirements, items, time gates, notes, and status controls.
- Tabs use hash routes (`#/priority-deployment`, `#/storyline-progress`, `#/quest-information`).

## Known gaps

- The game does not write story progress to its log files. To update progress from the game, take screenshots of the story chapter screens and map them to steps by hand.
- The map panel is a CSS placeholder, not a real map.
- Wait times in the data are approximate. The wiki and the patch notes disagree on some values.
- The "Lightkeeper access" chain (reworked in patch 1.1.5.0) is a single step. Its new sub-steps are not in the data.
