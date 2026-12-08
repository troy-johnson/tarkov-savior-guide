# Current State

Last updated: 2026-12-08.

## Data

- `src/data/quests.json` holds 10 story chapters: Tour, Falling Skies, Accidental Witness, Batya, Blue Fire, Boreas, The Unheard, They Are Already Here, The Labyrinth, and The Ticket.
- The data was checked against the official EFT wiki on 2026-12-07, and against in-game chapter screens on 2026-12-08 (game patch 1.3.5.1). See `docs/quest-research-2026-12.md` for sources, patch history, and open questions.
- Steps have dependency links. A step is "available" when all its requirements are done, so several steps in one chapter can be active at the same time.
  - Steps in one game sub-task are grouped. The grouping comes from the game's sub-task IDs in szepiz/tarkov-quest-data (matched by title). The Ticket has no IDs in that source, so its groups were set by hand from the wiki and in-game screens.
  - Two groups run in parallel because the in-game screens on 2026-12-08 showed them open together: the They Are Already Here Eye marks, and The Unheard apartment steps.
  - Cross-chapter links: Falling Skies needs Tour, The Ticket needs the Falling Skies case choice, evidence delivery needs any 8 of the 9 major evidence steps, and the Lab hacking device is shared by Blue Fire and Boreas.
- Step notes mark the major evidence items, the points of no return for Savior, and the PvP-only and PvE-only steps.
- Map telemetry and boss intel cards use static data in `src/components/dashboard/dashboardData.ts`. They are flavor text, not live game data.

## Storage

- Progress is local-only, in localStorage. There is no backend.
- The Supabase backend was removed in December 2026. The Supabase project no longer resolves in DNS.
- Progress that was saved under the old step IDs (before December 2026) does not carry over, because all step IDs changed.

## Views

- `FIELD_MAP` (default): a map for each raid map with pins for the story steps, tooltips with location images and items, a step list with checkboxes, a special-equipment list from the steps, and a baseline loadout suggestion. You can switch to any map; the best raid has a star.
- `JOURNAL` (`#/quest-information`): each chapter as the game shows it: earlier entries, current objectives, and later locked steps. Each step and each item to bring or pick up has a checkbox.

- `PRIORITY_DEPLOYMENT`: next raid plan by map, with setup steps, required gear, and editable task cards.
- `STORYLINE_PROGRESS`: progress by chapter and by map, with dependency chains.
- `QUEST_INFORMATION`: per-step detail with requirements, items, time gates, notes, and status controls.
- Tabs use hash routes (`#/priority-deployment`, `#/storyline-progress`, `#/quest-information`).

## Known gaps

- The game does not write story progress to its log files. To update progress from the game, take screenshots of the story chapter screens and map them to steps by hand.
- The map panel on PRIORITY_DEPLOYMENT is still a CSS placeholder. The FIELD_MAP view has the real maps.
- 84 of 321 steps have a map pin. The other steps show "no map pin" in the list.
- Pins are drawn on the ground-floor map. The tooltip shows the floor when it is not the ground floor.
- Icebreaker, The Lab, and The Labyrinth use map tiles. Their map bounds include empty space.
- Wait times in the data are approximate. The wiki and the patch notes disagree on some values.
- Requirements outside the story chapters are notes only, not links: Intelligence Center level 3, Solar Power, Lightkeeper access, Fence 4.0, and the BTR Driver quest "The Price of Independence".
- The order between game sub-tasks is assumed to be sequential unless an in-game screen showed otherwise. Some later steps may open earlier in the game.
- The "Lightkeeper access" chain (reworked in patch 1.1.5.0) is a single step. Its new sub-steps are not in the data.
