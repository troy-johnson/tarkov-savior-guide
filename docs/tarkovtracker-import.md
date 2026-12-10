# TarkovTracker import: permission and feasibility check (2026-12-09)

Result: **stopped before code.** The terms permit the use, but the TarkovTracker progress API
does not allow browser calls from this site's origin (CORS). The app is a static GitHub Pages
site, so it cannot read the API without a server proxy. The brief does not allow the token on the
squad Worker, so this project has no proxy for it.

Sources checked:

- TarkovTracker app repo `tarkovtracker-org/TarkovTracker` (GPL-3.0), commit `55dad119` (2026-12-08).
  The older `TarkovTracker/TarkovTracker` repo is the archived first version.
- TarkovTracker API repo `tarkovtracker-org/TarkovTracker-API` (GPL-3.0), commit `2cf5b340` (2026-12-08).
- Live API `https://api.tarkovtracker.org`, called with `curl` on 2026-12-09.
- BSG licence agreement, https://escapefromtarkov.com/legals/license_agreement (rendered in headless Chrome on 2026-12-09).

## 1. TarkovTracker terms and API docs

Terms of Service, "Last Updated: October 7, 2026"
([source](https://github.com/tarkovtracker-org/TarkovTracker/blob/main/app/pages/terms-of-service.vue),
live at https://tarkovtracker.org/terms-of-service). Section 5.1, "You agree NOT to":

> Use any robot, spider, scraper, or other automated means to access the Service without our express written permission

> Excessively burden the Service's infrastructure, including but not limited to spamming API requests, "scraping" data at a rate that exceeds reasonable human usage, or bypassing rate limits

The project publishes a token API for third parties. This is the permission for integrations.
From [`docs/api.md`](https://github.com/tarkovtracker-org/TarkovTracker/blob/main/docs/api.md):

> Third-party integrations call `api.tarkovtracker.org` directly

> Third-party clients should read game data from `json.tarkov.dev` directly, or use the progress API at `https://api.tarkovtracker.org`

> Polling integrators (TarkovMonitor, tarkov.dev, RatScanner) should poll read endpoints at **≥60-second intervals** and always send `If-None-Match`.

The player makes the token in Settings → API Tokens. Each token is for one game mode:

> Progress API tokens are prefixed `PVP_`, `PVE_`, or `SZN_`. The prefix declares the token's mode

Free accounts get 1,000 reads per day. A one-time import uses one read (`GET /progress`).
The OpenAPI spec is in [`src/openapi.ts`](https://github.com/tarkovtracker-org/TarkovTracker-API/blob/main/src/openapi.ts).
`GET /progress` returns `tasksProgress`, `taskObjectivesProgress`, `hideoutModulesProgress`,
`playerLevel` (1 to 79), and `pmcFaction`.

Conclusion: a one-time read of the player's own progress, with a token the player gives, is the
documented use of this API. It is not scraping and is far inside the rate limits.

## 2. BSG licence agreement

The licence controls use of "the Game". Clause 1.1 defines the Game as the game software and its
data. Clause 1.5 defines Game resources as BSG servers, software, websites, and databases. The
clauses closest to this feature:

> 4.2.10. To use automated scripts for collecting information or for any other type of action with the Game and its elements.

> d) any code and/or software not expressly permitted by Battlestate Games Limited that may be used in connection with the Game Launcher Application, the Game and/or any component or functions of the Game Launcher Application or the Game for changing the course of the game and/or making it easier.

> data retrieval: use of outside software that captures, collects, counts or otherwise "retrieves" information reproduced or stored by the Game Launcher Application or the Game

These clauses are about the game client, the launcher, and BSG resources. The import would call
only TarkovTracker's web API. It would not touch the game, the launcher, game memory, logs,
traffic, or any BSG server. The data in TarkovTracker is what the player typed or what their own
tools sent there. I found no clause about third-party websites that read another website's API.
I am not a lawyer; this is a reading of the text, not legal advice.

TarkovTracker's own terms (5.2 and 9.5) say that it does not promise BSG compliance and that the
player is responsible for it.

## 3. Task ids

TarkovTracker gets its task data from json.tarkov.dev ("TarkovTracker consumes the static JSON
endpoints at `json.tarkov.dev`", `docs/api.md`). The ids are the same game ids. The example id in
the TarkovTracker docs, `5936d90786f7742b1420ba5b` (Debut), is in `src/data/trader-tasks.json`.
The API also maps retired ids to new ones (`TASK_ID_ALIASES_ENABLED = "true"` in its
`wrangler.toml`), so an import would need to skip ids that this app does not know.

## 4. CORS: the blocker

The API sends `Access-Control-Allow-Origin` only for a fixed list of origins
([`wrangler.toml`](https://github.com/tarkovtracker-org/TarkovTracker-API/blob/main/wrangler.toml)):

```toml
ALLOWED_ORIGIN = "https://tarkovtracker.org,https://www.tarkovtracker.org,https://tarkov.dev,https://www.tarkov.dev,http://localhost:3000"
```

For any other origin, `resolveOrigin` in `src/responses.ts` returns the first list entry. The live
API does this. Preflight from this site's origin:

```
$ curl -i -X OPTIONS https://api.tarkovtracker.org/progress \
    -H "Origin: https://troy-johnson.github.io" \
    -H "Access-Control-Request-Method: GET" -H "Access-Control-Request-Headers: authorization"
HTTP/2 204
access-control-allow-origin: https://tarkovtracker.org
```

The origin does not match, so the browser blocks the response. A browser import from
`https://troy-johnson.github.io` cannot work today.

## Ways to continue (not done)

1. Ask the TarkovTracker maintainers to add `https://troy-johnson.github.io` to `ALLOWED_ORIGIN`
   (for example, an issue on `tarkovtracker-org/TarkovTracker-API`). Then build the dialog as
   planned: paste token, one `GET /progress`, preview, confirm, write records.
2. A small proxy that passes the token through without storing it. The brief does not allow the
   token on the squad Worker, so this needs a separate Worker and the owner's approval.
3. Manual path: the player copies the JSON from TarkovTracker (for example, with `curl`) and pastes
   it into the app. This works with no CORS change, but it is harder for players.
