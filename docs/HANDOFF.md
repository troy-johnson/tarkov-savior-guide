# Session handoff (2026-12-08)

Read this first in a new session, then `CURRENT_STATE.md` and `README.md`.

## Live now

- Site: https://troy-johnson.github.io/tarkov-savior-guide/ (GitHub Pages, deploys on push to `main`).
- Squad sync Worker: https://tarkov-savior-sync.troyjohnson.workers.dev (`worker/`, deploy with `cd worker && npx wrangler deploy`).
- Nightly data refresh: `.github/workflows/refresh-data.yml`, 09:23 UTC. The first scheduled run (2026-12-09, 10:00 UTC) did not start, so check the Actions tab.
- Owner's progress file (story, 2026-12-08): `~/Downloads/tarkov-savior-progress-2026-12-08.json` on the Mac, and
  `C:\Users\troyj\Downloads\` on the PC. Import it from the profile menu, or create a squad with "upload my progress".

## How the data is made

- `src/data/quests.json`: built once by `scripts/legacy/build_quests.py` (from the March 2026 data in
  `scripts/legacy/tarkov_savior_quests.2026-03.json`), then `scripts/legacy/add_requires.py` added the dependency links
  using `scripts/legacy/step-groups.json` (from `match_groups.py`). These scripts are kept for reference. Edit
  `quests.json` directly from now on, and run `npm test`.
- `src/data/field-data.json`: `python3 -I scripts/build_field_data.py` (pins, wiki guide text, photos, item icons).
- `src/data/map-intel.json`: `python3 -I scripts/build_map_intel.py` (floors, callouts, bosses, extracts, spawns).
- Design source (Claude Design canvas export): `docs/design/`. Brief: `docs/design-brief.md`.

## Merged on 2026-12-09

PRs #33, #34, #36, #37, #38, and #39 (which replaced #35) are on `main`: catch-up, map fixes, hazards and events,
clock and restocks, locks and loot, the Hideout tab, and How to get.

Market prices: done (Items tab, nightly price files). If a day is too old, move the price build to the Worker
(hourly). Deferred from `docs/feature-ideas-2026-12.md`: goon last-seen panel (tarkov.dev GraphQL was down), Season 2 checklist (wait for BSG's confirmed rules),
prestige and achievements.

## Target ending (2026-12-09)

Each player picks a target ending (Savior, Fallen, Debtor, Survivor) on the Run overview or The Ticket banner. The
Ticket's steps carry an `endings` field; research and the open questions are in `docs/story-endings.md`. Next: check
the Fallen, Debtor, and Survivor steps in game, and add map pins for them when szepiz or the wiki has positions.

## Open work, in order

1. **Community survey: done.** Report: `docs/community-survey-2026-12.md`. Top picks: squad raid bundle by map and
   XP, Season 2 mode and rules panel (Season 2 "UNTAR Control", late Dec 2026), levelling planner, squad FIR
   "don't sell" list, keys per bundle. Link out (do not build): flea prices, ammo charts, overlays, hideout/Kappa.
2. **Trader quest log by map: first version done** (branch `trader-quest-log`). Quests tab, `scripts/build_trader_tasks.py`,
   `src/lib/traderTasks.ts`, `src/views/QuestsView.tsx`, `tests/trader-tasks.test.ts`. Still open:
   - Quest zones on the raid planner map: done (Trader quests layer and card).
   - Loyalty-tab gates: the wiki confirms the tab and count for 167 of 168 gates (see `scripts/build_trader_tasks.py`).
     Still to test in game: a gated quest opens after N quests of that trader on that tab are done.
   - PvE quest list: done (`src/data/trader-tasks-pve.json`, a difference from the PvP file).
   Feature ideas from community sites, ranked: `docs/feature-ideas-2026-12.md`.
3. **Levelling planner: done** (Quests tab, `src/lib/levelling.ts`). Possible next: count XP from kills and survival,
   and a "current XP" field for a more exact level forecast.
4. FIR item checklist, keys needed, spawn-to-extract route (shortest order, avoid high-chance boss zones).
5. Planned move to a private repo: GitHub Free cannot serve Pages from a private repo. Move hosting to Cloudflare
   Pages, then add the new site origin to `ALLOWED_ORIGINS` in `worker/src/index.ts`.

## Things to know

- The owner asked to use Orca tab `web-terminal-d956ec8c-6085-4fa0-a170-b1d22b9e5a6e` for UX changes. It was not in
  `orca terminal list` at handoff. Check what runs in it before sending anything.
- The raid screen's Pop out is an ordinary always-on-top browser window. It does not inject into or read the game. No
  BSG statement about such windows was found or checked; keep it a plain window.
- Do not read game memory or intercept game traffic (BSG licence 4.3.4; ban risk). Logs hold no story progress.
- Log import was checked and skipped on 2026-12-08 (reconsider when Season 2 starts). Findings from the PC
  (`C:\Battlestate Games\Escape from Tarkov\Logs`, read-only): `*notifications*.log` has "Got notification |
  ChatMessageReceived" entries with `message.type` 10/11/12 (quest started/failed/finished) and `templateId`
  "<task id> …"; the `text` field is wrong ("quest started" on finished quests). "GroupMatchRaidReady" holds
  `extendedProfile.Info.Level`. `application` logs have "Session mode: Regular|PvpSeason". Only 9 log folders since
  2026-08-05 and 6 quest events in total, so the logs are not a progress history. No trader loyalty data.
- Story pins have no height; quest-zone data from json.tarkov.dev does.
- Wiki content is CC BY-NC-SA (checked with the wiki API): keep attribution and do not use it commercially.
- Throwaway test squads exist on the Worker from testing. They hold only test data.
