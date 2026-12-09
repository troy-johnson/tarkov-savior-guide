# Feature ideas from community sites (2026-12-09)

Follow-up to `community-survey-2026-12.md`. A helper agent read the sources below; it downloaded about 300 KB.
The api.tarkov.dev GraphQL server answered "GraphQL server unavailable" all day, so GraphQL fields come from the
schema file only (https://github.com/the-hideout/tarkov-api/blob/main/schema-static.mjs). json.tarkov.dev has no data
licence beyond the code licences (API GPL-3.0, site MIT); the game data is BSG property.

## Events (checked by hand)

- No live-event feed exists on json.tarkov.dev (`goonReports` returns 404 there; GraphQL was down).
- The wiki "Events" page keeps live events above a "This section describes past events" banner and moves them below
  it when they end (edit comment "End of Season event end", 2026-12-07). `scripts/build_events.py` reads this split.
- Event map versions on json.tarkov.dev: Infected Factory and Infected Lab (Halloween 2026, the wiki marks them
  historical), The Lab (Dark) (Blackout event, July 2026). Night Factory and Ground Zero 21+ are permanent.

## Ranked ideas

| # | Feature | Data (json.tarkov.dev unless noted) | Effort | Live server? |
|---|---|---|---|---|
| 1 | Item "needed for" lookup (quests, hideout, crafts, barters) with FIR flag | `tasks` objectives, `hideout` `levels[].itemRequirements`, `crafts`, `barters`; build a slim index (`items` is 17.4 MB) | M | No |
| 2 | Hideout upgrade tracker per player, squad totals | `hideout` (80 KB) | M | No (Worker sync) |
| 3 | Tarkov clock per map, countdown to night | Formula (UTC × 7 + 3 h) mod 24 h, other side +12 h: adamburgess/tarkov-time (MIT) | S | No |
| 4 | Trader reset timers | `traders` `resetTime` | S | No (stale between refreshes) |
| 5 | Keys per map: doors, power, quest use | `maps` `locks[]` (`key`, `needsPower`, `position`), `accessKeys` | M | No |
| 6 | Loot containers and loose loot layer | `maps` `lootContainers[]`, `lootLoose[]` (trim at build) | M | No |
| 7 | Goons last seen | GraphQL `goonReports` (live); community trackers need JavaScript, terms not read: do not scrape | S | Calls tarkov.dev from the browser |
| 8 | Craft helper for quest items | `crafts` (`taskUnlock`, `requiredItems`) | M | No |
| 9 | Barter finder for quest or hideout items | `barters` | S | No |
| 10 | Season 2 starter checklist | Write our own text from BSG news; third-party summaries only so far | S | No |
| 11 | Prestige and achievements | GraphQL `prestige`, `achievements` | M | No |

Not verified: live GraphQL output, whether `items` carries `usedInTasks`, goon data freshness, Lightkeeper service
data, a Scav cooldown formula, and Season 2 rule details.
Excluded: tarkov-map-companion (its README suggests it reads game state).
