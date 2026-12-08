# Tarkov community tool survey and feature recommendations

Research date: 2026-12-08. Method: web search plus direct HTTP fetch of each site (no JavaScript execution). No personal data was sent to any service.

## 0. Key context found during research

- **Season timing.** Season 1 "Kord Breach" ran from 3 August 2026 and ended on 7 December 2026. Season 2 "UNTAR Control" is "planned for late December 2026. The exact start day has not been announced." PvP Season is unavailable until Season 2 starts. Seasonal characters start from zero. Source: https://tarkov-market.com/season-2/main and https://tarkov-market.com/season-1/main
- **Season 2 global modifiers (BSG preview 19 Nov 2026, may change):** "Tough Times: Fewer extracts; a much longer player Scav cooldown at season start." "Peace Market: The Flea Market opens to everyone after a new global task." "No Insurance." "Supply Shortage: Food, medicine, large backpacks and explosives are scarce." "Smart PMCs: Skills progress 25% faster." Also 31 positive and 25 negative personal modifiers with a point balance. Source: https://tarkov-market.com/season-2/main
- **Battle pass uses documents, not XP.** In Season 1, players carried TerraGroup documents out of raids. There were 8 document types, each map held two types, and the daily cap was 30 on a seasonal character. The Season 2 pass is free, but its rewards and caps are "not yet confirmed". Source: https://tarkov-market.com/season-1/main and https://tarkov-market.com/season-2/main
- **Effect on our plan.** Fewer extracts and no insurance make the extract data and the "spawn-to-extract route" more important. The extract data must be season-aware. A late flea market makes the FIR and item checklist more important in the first days.

## 1. Site-by-site survey

Legend: **Client** = runs in the browser with local storage. **Account** = login needed for sync. **Desktop** = Windows app that runs next to the game.

### tarkov.dev (the-hideout)
- **Offers:** items, prices, barters, crafts, hideout, maps, loot tiers, traders, quests, ammo, and a free GraphQL API. Source: https://tarkov.dev/ (meta description).
- **API:** GraphQL at https://api.tarkov.dev/graphql. The README says "Free", "Open source". Source: https://github.com/the-hideout/tarkov-api
- **Static JSON:** `https://json.tarkov.dev/regular/{tasks,items,maps,hideout,traders,barters,crafts}` and `/pve/tasks` returned 200 in my test. A task record has these fields: `id, name, trader, wikiLink, minPlayerLevel, taskRequirements, traderRequirements, objectives, failConditions, startRewards, finishRewards, failureOutcome, restartable, experience, factionName, neededKeys, availableDelaySecondsMin, availableDelaySecondsMax, otherRequirements, normalizedName, kappaRequired, lightkeeperRequired, taskImageLink, map`. The top level also has `translations`, `questItems`, `achievements`, `prestige`. Names are locale keys, which `translations` resolves.
- **Licence:** the API code is GPL-3.0 and the site code is MIT (GitHub API: `the-hideout/tarkov-api` and `the-hideout/tarkov-dev`). I found no separate **data** licence. The game data is BSG IP. robots.txt: `Content-Signal: search=yes,ai-train=no,use=reference`, `Allow: /` (https://tarkov.dev/robots.txt).
- **Client or account:** client-side site, no account.
- **Not verified:** the GraphQL endpoint returned `"GraphQL server unavailable. Try again later."` during my test, so I could not confirm the `goonReports` or `playerLevels` query names. I did not find a seasonal JSON path: `/seasonal/tasks` and `/season/tasks` returned 404.

### TarkovTracker.org
- **Offers:** "Track Escape from Tarkov tasks, hideout upgrades, Kappa requirements, storyline quests, and needed items across PvP, PvE, and Seasonal modes." Source: https://tarkovtracker.org/
- **Standout features:** team sync in real time, shareable profile, API tokens for reading progress, and an angled hideout map. You do not need an account; progress stays in local storage. Source: https://github.com/tarkovtracker-org/TarkovTracker (README).
- **Licence:** GPL-3.0, Nuxt 4 + Supabase. Active, last push 2026-12-08.
- **API:** API tokens are per user. https://tarkovtracker.org/api/docs returned 401 "Authentication required", so I could not read the API spec.
- **Risk:** none for the game. It is a website.

### TarkovMonitor (the-hideout)
- **Offers:** a desktop app. It plays audio alerts (match found, raid start, Scav cooldown) and auto-completes tasks on TarkovTracker through an API token. It can submit Goon sightings. It can open the tarkov.dev map for the current raid and show your position from a screenshot. Source: https://github.com/the-hideout/TarkovMonitor (README on the master branch).
- **Method:** it monitors log files ("Monitor Tarkov log files"). It does not read memory.
- **Licence:** GPL-3.0. **Desktop.**

### RatScanner
- **Offers:** item scanning from a screenshot, prices, quest and hideout needs, quests grouped by trader or map with needed keys, interactive maps, and sync with TarkovTracker. Source: https://github.com/RatScanner/RatScanner
- **Method:** "entirely external … not accessing any memory of the game". It reads the screen and, optionally, log files. Licence: NOASSERTION in the GitHub API. **Desktop.**

### Tarkov-Market.com and Tarkov Pilot (ggDiam)
- **Offers:** flea and trader prices, quest map and quest list, items tracker, hideout, crafts, barter and BTC calculators, season pages (modifier planner, battle pass, documents), and gun loadouts. Tarkov Pilot is a companion app that shows live position on the map. Sources: https://tarkov-market.com/season-1/main and https://tarkov-market.com/pilot
- **API:** https://api.tarkov-market.app/api/v1. It **requires PRO** ("To use the api you need Pro status"). Source: https://tarkov-market.com/dev/api
- **Terms (important):** "I do not authorize scraping, bulk extraction or automated collection of this site's data without my consent." The terms also forbid "overlays that reproduce paid features … such as the player direction arrow". Source: https://tarkov-market.com/legal/tos (updated 7 Oct 2026). robots.txt disallows `/api/be/` and `/widgets/`.
- **Use for us:** link out only. Copy season facts by hand from BSG announcements, not from this site.

### eftboss.com
- **Offers:** boss spawn chances per map for PvP, PvE and Season. Source: https://eftboss.com/
- **Not verified:** the tracker needs JavaScript. I found no API or licence. We already show spawn chances from tarkov.dev.

### Tarkov.Help
- **Offers:** maps, keys, exits, quests per trader, quest map, flea, item price per slot, hideout, bosses, ammo table, an in-game clock, and a "Goons are now on location …" banner. Premium tier. Source: https://tarkov.help/en
- A quest search on the quest map was added in April 2026: https://tarkov.help/pl/article/useful-update-quest-map (from search results).
- **Not verified:** API, licence, and terms.

### tarkovchanges.com
- DNS lookup failed (`ENOTFOUND`). `www.tarkov-changes.com` returned 404. I could not verify this site; it may be offline.

### Map Genie (Tarkov)
- **Not verified:** https://mapgenie.io/tarkov and its robots.txt returned a JavaScript "Client Challenge" page. Map Genie is a commercial site, so do not copy its data.

### EFT Wiki (escapefromtarkov.fandom.com)
- **Licence: CC BY-NC-SA.** I verified this through `api.php?action=query&meta=siteinfo&siprop=rightsinfo`. The **wiki photos** we use need attribution and non-commercial use, and derived content must keep the same licence.
- robots.txt allows `/api.php?action=` for generic agents and blocks many AI bots. Source: https://escapefromtarkov.fandom.com/robots.txt

### TarkovQuestie
- **Offers:** a Windows app with live position from screenshots, a GPS-tracker overlay, a minimap, a phone map, quest auto-sync from logs, and Shift+Click item ID. It claims "never reads game memory". It is paid after a 3-day trial (€3.75/month). Source: https://tarkovquestie.com/ (**Desktop**, account).

### tarkov.aquapado.com (Korean overlay)
- **Offers:** an F2 price lookup and a screenshot minimap. Squad position sharing uses a 6-digit party code, for up to 5 players. The method is screen capture plus OCR, and the site says the app does not read memory or modify files. MIT, open source. Source: https://tarkov.aquapado.com/ (**Desktop**).

### TarkovRaidCompass
- **Offers:** free. Live position from screenshot filenames, a minimap overlay, quest tracking from logs, and "which future quest wants that item". It also has a squad "what are we missing" list and squad position sharing. The site says it "never reads game memory". Source: https://tarkovraidcompass.com/ (**Desktop**, account).

### tarkovraiders.com
- Returned Cloudflare 502 Bad Gateway. **Not verified.**

### TarkovForge
- **Offers:** a free, no-ads tracker with quests (including a "Mark Mode" list of actionable quests), Kappa, hideout, task and story guides, live flea, ammo, maps, a Goon tracker that uses user reports and votes, a stream overlay, and a browser mini-game. No signup is needed; an account adds sync. Sources: https://tarkovforge.com/, https://tarkovforge.com/goons and https://tarkovforge.com/blog/best-tarkov-quest-order-2026 ("Batch by Map, Not by Trader").
- **Not verified:** the terms page returned no readable text. I found no API.

### Questberry
- A multi-game planner site ("Escape from Tarkov … saved to your account"). Source: https://questberry.app/
- **Not verified:** the content needs JavaScript, and `/escape-from-tarkov` returned 404.

### szepiz.github.io/tarkov-quest-data ("blended-tarky-api")
- **Offers:** quest data merged from tarkov.dev, the wiki, tarkov-data-overlay and SPT, with a date and source for each field. It has PvP, PvE and Seasonal switches. Source: https://szepiz.github.io/tarkov-quest-data/
- **Standout features:** 141 corrected pin positions, 38 hidden false markers, coordinates for story task locations, 216 BattlePass document pins, 223 map labels, game-worded objectives, 35 removed quests flagged, and loyalty gates on 185 quests.
- **Files:** static JSON on GitHub Pages, for example `api/quests.json` (~2.1 MB), `api/quests/core.json`, `requirements.json`, `objectives.json` and `api/maps.json`.
- **Licence:** **`api/firstparty/*.json` (quests, mapdata, battlepass) are CC0.** The repo has no LICENSE file (404; GitHub reports NOASSERTION). The README says merged data from other sources is not relicensed. Use only the `firstparty` files freely. For the rest, keep the source licence (for example, wiki = CC BY-NC-SA).
- **Risk:** it is a small project (2 stars, last push 2026-08-26). Data can go stale, so pin a copy.

### Ammo charts
- **eft-ammo.com** (NoFoodAfterMidnight): ammo table and graph, headsets, flea prices, a "KORD Builder". It says "Current Version 1.3.5 Updated Nov 27th 2026". Source: https://eft-ammo.com/
- Tarkov-Market also links "Ammo Chart (ascheron)" and "Ballistics (tarkov-ballistics)" as community tools.

### Other tools found
- **Tarkov Stammtisch** (German community): a quest tracker with teams, Goon tracker, trader resets, and a "best next step" panel. Login is through Discord. Source: https://dev.tarkov-stammtisch.de/en/quests/info
- **Guild Order:** a squad guide about quest gates (trader LL, hideout, map sequence) with Quest, Season and Squad boards. Source: https://guildorder.com/games/tarkov/guides/quest-gate-coordination
- **Awesome list:** https://github.com/uberswe/awesometarkov.com
- **Tarkov Companion:** an Overwolf overlay at https://overwolf.com/app/Treestn-Tarkov_Companion (not inspected).
- **Reddit:** search returned no r/EscapefromTarkov threads. **Not verified.**

### Anti-cheat risk: do NOT copy
- **Never copy** tools that read game memory, use DMA hardware, inject code, or inspect network traffic. Search results showed cheat sellers ("Chams Cheats", "Valkyrieee"). Nerdbot warns about ESP and DMA tools: https://nerdbot.com/2026/11/07/escape-from-tarkov-wipes-progression-and-understanding-third-party-tools/
- None of the sites I surveyed **say** they read memory. The desktop tools (TarkovMonitor, RatScanner, Questie, RaidCompass, aquapado, Tarkov Pilot) read screenshots, screen pixels, or log files. These are grey-area, desktop-only tools that BSG does not approve. aquapado says this itself: "BSG가 공식적으로 허용한 도구는 아니라 100%까지 장담할 수는 없으며" ("not officially allowed by BSG, so no 100% guarantee"). Our app is a website, so do not build any of them. To get automation, take it indirectly through the TarkovTracker API (see R9).
- **Do not reproduce** Tarkov-Market's paid features or scrape its data (terms §5.1).

## 2. Ranked recommendations

Focus: a casual 2-player squad, fast levelling in a new season, quests bunched per map, and low risk.

| # | Feature | Value | Effort | Data source (licence) | Risk |
|---|---|---|---|---|---|
| 1 | **Squad "Raid bundle" view.** Pick a map and see every quest that **either player can do now**. Mark the ones both share ("both" vs "only A/B"). Sort by XP. Each quest gets a pin in the existing raid planner. | Highest. It is the core of "batch by map" for two players and uses our existing squad sync. | M | json.tarkov.dev `tasks` (`map`, `objectives[].maps/zones`, `taskRequirements`, `traderRequirements`, `minPlayerLevel`, `experience`); no explicit data licence | Quests with "any map" objectives need their own bucket. |
| 2 | **Season mode and season rules panel.** Keep a separate progress profile per mode (PvP, PvE, Season 2). Toggle modifiers that change planning: fewer extracts, no insurance, flea locked until the global task, Supply Shortage. | High. Season 2 starts from zero in late December 2026. | S | Enter facts by hand from BSG announcements. Do not scrape Tarkov-Market (ToS §5.1). | The modifiers may change before launch, so mark them "unconfirmed". |
| 3 | **Levelling planner.** Show the XP to the next level and the quest XP available per map bundle. Suggest the "next 3 raids" that reach the next level or unlock gate fastest (Jaeger, Skier LL2, and so on). | High for fast levelling. | M | `tasks.experience`, `minPlayerLevel`; level XP table from tarkov.dev GraphQL `playerLevels` (**unverified**, endpoint down during test) or the wiki (CC BY-NC-SA) | XP from kills and survival is not modelled, so call it an estimate. |
| 4 | **Squad FIR and "don't sell" checklist.** Show the FIR items still needed by open quests for both players. Show "who keeps it". Warn about items needed by quests that are **not yet unlocked**. | High. RaidCompass users praise this the most. A late flea market in Season 2 raises the value. | M | `tasks.objectives` (giveItem, foundInRaid), `hideout` levels | Hideout scope can grow big; start with quests only. |
| 5 | **Keys per bundle.** List `neededKeys` for the chosen quests and map. Show "who owns it" and the trader or barter source. | Medium-high. It stops wasted raids. | S | `tasks.neededKeys`, `barters`, `items` | — |
| 6 | **Corrected pins and story locations from szepiz CC0 files.** Merge `firstparty/mapdata.json` (corrections, labels, hazards, interactables) into the raid planner. | Medium-high. It fixes wrong doors, and the story pins support the Savior tracker. | S–M | https://szepiz.github.io/tarkov-quest-data/api/firstparty/ (**CC0**) | Small, possibly stale project; pin the version and show `asOf`. |
| 7 | **Battle pass document spots layer.** Toggle document pins per map. Add a daily counter for both players, because there is a daily cap. | Medium. Documents drive the season pass. | S | `firstparty/battlepass.json` (**CC0**, Season 1 positions) | Season 2 document spots may differ, so check at launch. |
| 8 | **Quest gate and "blocker" view.** For each player, show the quests that unlock the most quests and the loyalty gates. Highlight the slower player's blockers so the squad stays in step. | Medium-high for squads. | M | `taskRequirements`, `traderRequirements`; loyalty gates from szepiz `requirements.json` (source licence varies; prefer tarkov.dev fields) | — |
| 9 | **Optional TarkovTracker bridge.** Read-only import of progress from a TarkovTracker API token. Users of TarkovMonitor or RatScanner then get auto-completion without our app touching the game. | Medium. It saves manual ticking. | M | TarkovTracker API (token per user; docs need login; GPL-3.0 code) | Store the token securely in the browser only. The API spec was not verified. |
| 10 | **Fail-condition and timer warnings.** Show "this quest fails if…" and "available in X h" (time-gated follow-ups) on the bundle card. | Medium. It prevents lost progress. | S | `failConditions`, `availableDelaySecondsMin/Max`, `restartable` | — |
| 11 | **Season-aware extract list.** Mark extracts as unconfirmed in Season 2 ("Tough Times"). Let a player confirm extracts after a raid, and sync that to the partner. | Medium. It is needed for the planned spawn-to-extract route. | S | tarkov.dev `maps` plus our own confirmations | BSG may change extracts at any time. |
| 12 | **Goon last-seen chip on the map page.** | Low-medium. | S | tarkov.dev Goon reports (GraphQL, **unverified**) or a link to tarkovforge.com/goons | User-reported data can be wrong. |
| 13 | **Spawn-to-extract route** (already planned). Keep it simple: ordered pins, not pathfinding. | Medium. | L | Our pins plus tarkov.dev spawns and extracts | It is a large effort. Do it after 1–5. |

## 3. Do NOT build: link out instead

| Need | Link to | Why |
|---|---|---|
| Flea prices, barter, craft and BTC profit | https://tarkov.dev/ (free, open source) and https://tarkov-market.com/ | Mature tools with live data. Tarkov-Market forbids scraping. |
| Ammo and armour charts | https://eft-ammo.com/ (updated for 1.3.5, Nov 2026) | It is the community standard. |
| Live position, overlays, item scanning | TarkovMonitor, RatScanner, TarkovRaidCompass, Tarkov Pilot | These are desktop and grey-area tools, so do not build them in a web app. |
| Full hideout planner and Kappa or Lightkeeper tracking | https://tarkovtracker.org/ (free, team sync, Seasonal mode) | It already does both well. We only need the quest subset. |
| Season personal-modifier point planner | https://tarkov-market.com/season-2/main | It is already built. Copying it breaks the ToS spirit. |
| Goon tracker (crowd reports) | https://tarkovforge.com/goons or tarkov.dev | Crowd data needs a large user base. |
| Boss spawn live chances | Already in our app from tarkov.dev; for more, https://eftboss.com/ | — |

## 4. What I could not verify

- **Map Genie:** JavaScript challenge blocked the fetch, so I could not read features, API or terms.
- **tarkovraiders.com:** 502 Bad Gateway.
- **tarkovchanges.com:** DNS lookup failed. **tarkov-changes.com:** 404.
- **eftboss.com, Questberry, TarkovForge terms:** these pages need JavaScript, so I could only read the meta text.
- **tarkov.dev GraphQL:** the endpoint was down during the test, so I could not confirm the `goonReports` or `playerLevels` names. I found no data licence beyond the code licences (GPL-3.0 and MIT).
- **Seasonal tasks on json.tarkov.dev:** I did not find the path. szepiz reports 490 Seasonal quests in tarkov.dev, so the data exists somewhere (possibly GraphQL `gameMode`).
- **TarkovTracker API spec:** the docs need login.
- **Reddit tool lists:** the search returned no Reddit threads.
- **Season 2 details:** modifiers come from the BSG preview of 19 Nov 2026, as reported by Tarkov-Market. The start date and the battle pass details are unconfirmed.
- **"No memory read" claims:** I took these from each vendor's own site and did not audit them.
