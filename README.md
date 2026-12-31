# Exfil

A squad planner for Escape from Tarkov: the story chapters, trader quests, raid planning, hideout, items, crafts, intel,
and Season 2 perks. The repo and site address keep the old name, `tarkov-savior-guide`.

## What the app does

- Loads the story quest data from `src/data/quests.json`. This file is the only source of story quest data.
- Lists every trader quest by raid map (Quests tab, `#/quests/<map>`), from `src/data/trader-tasks.json`.
- Shows which quests each player still needs in **Squad catch-up**. Filter by map to plan the next raid.
- Saves step status and notes in the browser's localStorage. Progress is not shared between browsers or devices.
- Keeps a separate progress profile for each run ID that you enter in the RUN PROFILE field.
- Ranks maps by shared objectives, then by the total number of available Story steps and active Quests.
- Keeps the last 100 squad results in this browser. Keep Exfil open to capture each tray report.
- Catches up a run: ticking a step or quest whose earlier steps are open offers to mark the whole chain done.
- Exports and imports progress as a JSON file (EXPORT PROGRESS and IMPORT PROGRESS). Use this to move progress between browsers. An import replaces all progress in the current run profile.
- Shows game images (item art, task images, portraits, map and chapter banners, photos) from tarkov.dev and the EFT Wiki, with a credit line and one off switch ("Show game images" in the profile menu). `scripts/build_images.py` writes only the URLs and credits to `src/data/images.json`.
- Uses the Exfil C "field kit" design system (`docs/design-system.md`, tokens in `src/design/tokens.css`). Dark is the default. The profile menu has Dark, Light, and System.

## Setup

1. Install dependencies with `npm install`.
2. Start the dev server with `npm run dev`.
3. Run the type check with `npm run check` and the data tests with `npm test` (Node 24 or later).

## Updating quest data

- Edit `src/data/quests.json`. Update `verified_on` and `game_patch` at the top of the file.
- Do not change an existing step `id`. Saved progress uses the step ID as its key. If you change an ID, the saved progress for that step is lost.
- Give each new step a new, unique ID in the form `<quest-id>--<short-slug>`.
- `sort_order` sets the step order within a chapter.
- Steps whose title starts with `(Optional)` should have `is_required: false`.
- Dependency links (see `src/types.ts` and `src/lib/dependencies.ts`):
  - `requires`: step IDs that must be done first. A step that does not apply counts as done.
  - `requires_min`: at least `min` of `step_ids` must be done (used for 8 of 9 major evidence).
  - `skip_if_done` and `only_if_done`: branch choices (used for the Falling Skies armored case).
  - `linked_step_ids`: steps that the game completes together (the Lab hacking device in Blue Fire and Boreas).
  - `major_evidence`: the step gives a major evidence item for The Ticket.
- Steps in one game sub-task share the same `requires`, so you can do them in any order.
- Run `npm test` after a data change. It checks that every link points to a real step and that no required step is stuck.
- Sources and the research behind the current data are in `docs/quest-research-2026-12.md`.

## Field map and journal data

`src/data/field-data.json` holds map projections, story pins, guide text, location images, and item icons.
Rebuild it after a change to `src/data/quests.json`:

```bash
python3 -I scripts/build_field_data.py
```

`src/data/map-intel.json` holds floor layers, callouts, bosses (PvP and PvE), extracts, transits, and PMC spawns. Rebuild it after a game patch:

```bash
python3 -I scripts/build_map_intel.py
```

`src/data/trader-tasks.json` holds every PvP trader quest with its maps, XP, level, prerequisites, keys, gates, and
objectives (with zone positions, which give the floor). Rebuild it after a game patch:

```bash
python3 -I scripts/build_trader_tasks.py
```

Trader quest progress is saved with the story progress, under the key `task-<game task ID>`. Status meaning for a
trader quest: `not_started` = not taken, `in_progress` = active, `done` = complete, `blocked` = failed.

Sources and licences:

- Map images and projections: [tarkov.dev](https://github.com/the-hideout/tarkov-dev) (map images CC BY-NC-SA 4.0, code MIT). The app loads the map images from `assets.tarkov.dev`.
- Bosses, extracts, transits, and spawns: [json.tarkov.dev](https://json.tarkov.dev) (tarkov.dev's data files; the same data [eftboss.com](https://eftboss.com) shows).
- Floor layers and callouts: tarkov.dev `maps.json` (MIT) and szepiz/tarkov-quest-data (CC0).
- Trader quests (Quests tab): [json.tarkov.dev](https://json.tarkov.dev) `tasks`, `tasks_en`, `maps`, `traders`, `items_en`. Loyalty tab per quest: Escape from Tarkov Wiki quest infoboxes (CC BY-NC-SA) and szepiz/tarkov-quest-data `api/firstparty/quests.json` (CC0).
- Story pin positions: [szepiz/tarkov-quest-data](https://github.com/szepiz/tarkov-quest-data) (CC0).
- Guide text, location images, and item icons: [Escape from Tarkov Wiki](https://escapefromtarkov.fandom.com) contributors, CC BY-NC-SA (non-commercial use only). The app loads the images from the wiki.
- The in-game journal text (dialog) is not available from any of these sources, so the journal shows guide text instead.

## Game modes

Progress is kept separately for PvP, PvE, and Seasonal (switch in the header). PvP records use plain keys
(`tour--…`, `task-<id>`, `levels`, `hideout`), so progress saved before the switch existed is PvP. PvE and Seasonal
records use the same keys with a `pve--` or `seasonal--` prefix. See `src/lib/playMode.ts`.

## Squad sync (Cloudflare)

Two or more players can share one plan, live:

- Profile menu → **Create a squad** → **Copy invite link** → send it to your buddy. They open it and pick **Join**.
- Each step has a tick for each player. Anyone in the squad can tick for anyone.
- The planner, map, and kit count a step when **any** player still needs it. A step is complete when **every** player has done it. The header stats are for your own player.
- The invite link is the only key: anyone with it can see and edit the squad.

The server is a Cloudflare Worker with one Durable Object per squad, in `worker/`:

```bash
cd worker && npm install && npx wrangler deploy
```

It is deployed at `https://tarkov-savior-sync.troyjohnson.workers.dev` (set in `src/lib/squad.ts`). Allowed browser origins are listed in `worker/src/index.ts`.

## Nightly data refresh

`.github/workflows/refresh-data.yml` runs daily at 09:23 UTC (and on demand from the Actions tab). It rebuilds
every built file in `src/data/` (all except `quests.json`, which is edited by hand). If the data changed (ignoring the build date), it runs the
tests and the build, commits the data to `main`, and starts the Pages deploy.

- Cost: free while the repo is public (standard GitHub-hosted runners). In a private repo it uses the account's
  included Actions minutes (about 1 to 2 minutes per run).
- GitHub turns off scheduled workflows in a public repo after 60 days without repo activity. Re-enable it in the
  Actions tab if that happens.

## Deploy

A push to `main` builds the site and deploys it to GitHub Pages (`.github/workflows/deploy-pages.yml`). The build needs no secrets.
