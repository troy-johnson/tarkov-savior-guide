# Current State

New session? Read `docs/HANDOFF.md` first.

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

- **Solo** (default): progress is saved in this browser's localStorage, per run profile.
- **Squad**: progress is saved in a Cloudflare Durable Object (`worker/`), per player, and pushed live to every open browser over a WebSocket. Each browser keeps a cached copy so a reload shows the last state at once.


- The Supabase backend was removed in December 2026. The Supabase project no longer resolves in DNS.
- Progress that was saved under the old step IDs (before December 2026) does not carry over, because all step IDs changed.

## Views

The UI follows the Claude Design canvas in `docs/design/` (redesign of 2026-12-08: light "field map" style, Barlow fonts).

- **Raid planner** (`#/planner/<map>/<step>`): map chips with the best raid marked (each chip shows its story steps and side quests, and locked story steps), both raid clocks beside **Pick a raid**, a pan-and-zoom tarkov.dev map with numbered pins, cluster pins, and hover cards, and a rail with three tabs: **To do** (story steps, trader quests), **Prepare** (Bring list, keys when Locked doors is on, off-raid steps), and **Intel** (only the bosses that can spawn and the live events on the map, with a link to the Intel page). Clicking a pin opens the step in a side sheet. **Start raid** opens the raid screen.
- **In raid** (`#/raid/<map>/<step>`): for a second monitor, a phone, or alt-tab. One map and one list: active trader quests, then story steps, with the key each one needs. Map layers are behind one button. It keeps the screen on. **Pop out** (Chrome and Edge on desktop) opens the same screen in an always-on-top browser window (Document Picture-in-Picture); it never touches the game and needs Borderless mode to show over it. The pop-out has its own saved layers: only story step pins and active quest markers are on at first, and each layer can be turned on under **Layers**.
- **Bring** (`src/lib/bring.ts`): keys and special equipment only, from story steps and trader quests marked Active (keys, markers, items to plant, flares). There is no loadout suggestion. Chips filter the list by **Story**, **Side quests** (trader quests), and **Extracts**; the choice is saved in this browser. Extract lines list what each PMC extract needs: car (V-Ex) fees from tarkov.dev, flares, keys, code-word notes, minefield maps, paracord and ice pick (wiki Extractions tables). Each extract line also shows the extract's conditions (no armor vest, no backpack, co-op with a player Scav, pull a lever, turn on power). Extracts that have conditions but nothing to bring show in their own block under the **Extracts** chip.
- **Extract needs on the map and the map chips**: with the Extracts layer on, a PMC or shared extract marker that needs something has a yellow "!" dot, and its hover shows the items and conditions (planner map and In raid map). In **Pick a raid**, a mouse hover on a map chip shows a card with what that map's extracts need. The card is mouse only, so a tap on a phone still opens the map.
- **Keys on <map>** (Prepare tab): every key on the map, tagged **Needed now** (this raid's story steps and active quests), **Extract**, **Quest**, and **Loot**, with what is behind the lock (wiki key pages). When a key page has no "Behind the Lock" section, the card shows the page's lock location or notes. Chips filter by use.
- Map overlays also include **Hazards** (minefields, Scav sniper zones, artillery zones, Labyrinth traps) and **BTR stops**, from tarkov.dev. An **Events** card shows live events that touch the map (from the wiki Events page, `scripts/build_events.py`, refreshed nightly), bosses that always spawn, and the permanent map versions (Night Factory, Ground Zero 21+) with their bosses. Event versions (Infected Factory, Infected Lab, The Lab (Dark)) show only while a live event names them.
- Raid planner also has: **Locked doors** (each lock with its key, floor, and the trader quests that list the key) and **Loot** (containers by type, with type chips) map layers, loaded on demand from `src/data/map-loot.json`; and a **Keys on <map>** card.
- **Intel** (`#/intel`): both raid clocks; every boss, with its spawn chance and locations on each map and map version (Night Factory) in the current game mode; game-wide events (live and recent) from the wiki; and trader restock times (fetched from json.tarkov.dev every 15 minutes).
- Raid planner **Trader quests** layer (on by default): Q markers at the objective zones of trader quests that someone in the squad can do now on the map (each player's own progress and levels); click opens the quest. A card lists those quests, active first, then by XP.
- **Journal** (`#/journal/<chapter>/<step>`): chapter rail, chapter banner, earlier entries (collapsed), current objectives (expand a step for items, guide, photos, status, and note), and later locked stages with "Waiting for". In a squad, the chapter rail shows **Δ N** (required steps where the players' marks differ), the banner lists the steps each player has done that the other has not (each one links to the step), and each step or stage where marks differ is marked. Steps that apply to only one player (a different branch choice) do not count.
- **Quests** (`#/quests/<map>/<task>`): every trader quest (506, PvP data from tarkov.dev) grouped by raid map, with an "Any map" group. Map chips show the quests available now, their XP, and the quests to check in game. A "Your levels" panel holds your player level and your loyalty level with each trader; they sync with the squad, and each player's levels gate only that player's marks. Filters: trader, side (USEC or BEAR), search, Kappa only, Arena and prestige quests. A card shows the objectives (with the floor when the zone is in a multi-level building), keys, prerequisites, loyalty gates, and a status (Not taken, Active, Done, Failed). Progress syncs with the squad.
- **Quick quest import**: on the Quests tab, search a quest (searches all maps), set it Active (or tick it done), and accept "Mark N earlier quests done": an active quest means every quest before it is complete. Entering the in-game active task list this way fills in most of a run.
- **Game mode switch** (header: PvP, PvE, Seasonal): story steps, trader quests, levels, and hideout are kept separately per mode (`src/lib/playMode.ts`: PvP keys are plain, so older progress is PvP; PvE and Seasonal keys get a `pve--` or `seasonal--` prefix). Boss chances, restocks, and prices follow the switch (Seasonal uses PvP data). The record `play-mode` shares each player's current mode; the squad panel shows it. Export and import act on the current mode only.
- **Levelling plan** (Quests tab): XP to the next level, trader loyalty levels within reach by player level, and the next 3 raids by quest XP (greedy: best map, then assume those quests done and recount; at most 6 quests per player per raid). Squad-aware. Side (USEC or BEAR) is part of Your levels and hides the other faction's quests.
- **Hideout** (`#/hideout`): each player sets their built level per station (synced, progress record `hideout`). An "Items to collect" table lists what the next levels need, FIR first, with each squad member's count and the squad total (scope: can build now, next level, or all levels). Station cards show the next level's items, build time, unlocked crafts, and what must be built first. Data: `scripts/build_hideout.py` (nightly).
- **How to get**: quest objectives that name 3 items or fewer, and non-FIR hideout items, show the trader barters and hideout crafts that give the item (`scripts/build_sources.py`, nightly). Trader cash prices and flea prices are not shown yet.
- **Items** (`#/items`): search any item for keep-or-sell advice: which open quests and unbuilt hideout levels still need it (per squad member), flea 24 h average and last low, best trader price, price per slot, and How to get. With no search, a **Don't sell** list shows every item the squad still needs. PvP and PvE prices. Data: `scripts/build_items.py` (nightly, so prices are up to a day old).
- **Run overview** (`#/overview`): required steps, chapters, major evidence (need 8 of 9), available steps, and the points of no return still ahead.
- The header shows the run stats on every screen. The profile menu has the run name, export, and import.
- Ticking a step with a point of no return asks for confirmation once.
- Catching up: ticking a story step or a trader quest whose earlier steps or quests are not done offers to mark the whole chain done ("Mark N steps done" or "Only this step"). It follows plain requirements only: branch choices (the Falling Skies case) and "any 8 of 9" evidence stay manual. A new squad member can set up a run this way: tick the last finished step of each chapter and the last finished quest of each chain.

## Known gaps

- Trader quests: 168 quests open after N quests on one loyalty tab of their trader are done (the wiki shows "LL<n> quests completed: N"). The feed gives only a counter ID. The build matches each counter to a tab, and the app counts your done quests of that trader on that tab. On 2026-12-08 the wiki's "LL requirement" and "LL quests" fields matched the worked-out tab and count for 167 of the 168 gated quests (the other quest has no wiki value), and szepiz's in-game tab readings (game 1.1.0) matched the wiki for all 225 quests that both cover. Nobody has tested the rule in game in this project yet. If the game offers a quest that the app shows as locked, mark it Active: an active quest is always available. A counter that cannot be matched shows its quests under "Check in game".
- Trader quests: 12 quests need a talk with a trader first. They show as available with a "Talk first" chip.
- Trader quests: levels are entered by hand. A level that is not set does not hide any quest. Trader reputation and money spent are not tracked.
- Trader quests: the data is PvP only. PvE has about 50 different quests. Quest zones are not drawn on the map yet.

- The game does not write story progress to its log files. To update progress from the game, take screenshots of the story chapter screens and map them to steps by hand.
- 84 of 321 steps have a map pin. The other steps show "no map pin" in the list.
- Pins are drawn on the ground-floor map. The tooltip shows the floor when it is not the ground floor.
- Icebreaker, The Lab, and The Labyrinth use map tiles. Their map bounds include empty space.
- Wait times in the data are approximate. The wiki and the patch notes disagree on some values.
- Requirements outside the story chapters are notes only, not links: Intelligence Center level 3, Solar Power, Lightkeeper access, Fence 4.0, and the BTR Driver quest "The Price of Independence".
- The order between game sub-tasks is assumed to be sequential unless an in-game screen showed otherwise. Some later steps may open earlier in the game.
- Extract needs: tarkov.dev has no fee for the Lighthouse car extract (Road to Military Base V-Ex) and no map position for it. The app uses the wiki's fee, 5,000 roubles per player. The wiki shows the same 5,000-rouble icon for every car extract, but tarkov.dev gives 20,000 roubles for the other cars in PvP (5,000 for some in PvE), so the Lighthouse fee is not verified in game.
- Keys: 4 keys on the maps have no page on the wiki, so they have no note: Horse restaurant toilet key (Ground Zero), Cold storage room key (Lighthouse), Labyrinth key, and Torture room key (The Labyrinth).
- The "Lightkeeper access" chain (reworked in patch 1.1.5.0) is a single step. Its new sub-steps are not in the data.
