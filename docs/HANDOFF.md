# Session handoff (2026-12-12)

Read this first in a new session, then `CURRENT_STATE.md` and `README.md`.

## Live now

- Site ("Exfil"): https://troy-johnson.github.io/tarkov-savior-guide/ (GitHub Pages, deploys on push to `main`). The repo
  and the address keep the old name `tarkov-savior-guide`; localStorage keys keep the old prefix.
- Squad sync Worker: https://tarkov-savior-sync.troyjohnson.workers.dev (`worker/`, deploy with `cd worker && npx wrangler deploy`).
  Native clients (the tray app) connect with no Origin header; the Worker accepts that.
- Owner's real squad: `jplGldwJqcxxnwY8XveLnpCW` (Troy and Brendan). Never write to it from tests or workers.
- Nightly data refresh: `.github/workflows/refresh-data.yml`, 09:23 UTC. It also saves daily flea prices in
  `public/history/` (price charts); check the first runs with the history step.
- Tray app: `tray/` (Go, Windows, no cgo). Releases on tags `tray-v*` (`.github/workflows/tray-release.yml`). Latest:
  `tray-v0.2.0` (settings window, folder picker, Start Menu, uninstall, new logo). NOT yet run on Windows.

## Working method (used all session)

- Feature branch → PR → the owner says "merge" → `gh pr merge <n> --merge --delete-branch` → check the Pages deploy.
- Parallel workers: one git worktree per feature (`~/projects/tarkov-savior-guide-<name>`), own vite/Chrome ports.
  Brief for workers: `docs/agents/worker-brief.md`. Headless browser check: `docs/agents/headless-check.mjs` with the
  fake two-player squad `docs/agents/test-squad-cache.json` (players "aaa" Troy, "bbb" Brendan).
- Deleting a PR's base branch closes stacked PRs on GitHub: retarget them to `main` first.
- Go 1.27 is installed on the Mac (Homebrew) to build the Windows exe.
- Design work: the owner asked for an OpenAI GPT-6.3 Astra agent (`openai/gpt-6.3-astra`) for logo and design system.

## Decisions to keep

- Ban risk: `docs/ban-risk-2026-12.md` (full report). The tray app must stay a passive file reader: no handle to the
  game process, no input automation, read-only shared file access, tray icon only, opt-in screenshot positions,
  "not affiliated / not approved by BSG", never claim "BattlEye-safe". Contract: `docs/agents/tray-contract.md`.
- Game art: Rules of the Game 2.6.7.8 forbids using Content on user websites without written permission; tarkov.dev,
  the wiki, and Tarkov-Market do it anyway. The owner chose to show game images with safeguards: no money, no game art
  in our branding, credit lines + `#/credits`, and the "Show game images" switch.
- Design system C ("field kit"): `docs/design-system.md`, `src/design/tokens.css`. Green is a signal only; each part
  of the app has a field-kit hue. Dark by default; Dark/Light/System switch.
- Logo: dog tags in front of drifting smoke (green = connected, grey = offline). Source art and the icon pipeline:
  `tray/icon/` (`go run ./gen -from <folder> && go generate`). Link preview `public/og.png` is rendered by hand from
  `scripts/og/og.html`.
- TarkovTracker import: blocked by their CORS allow-list (`docs/tarkovtracker-import.md`); the owner chose our own tray
  app instead.

## Waiting on the owner (or Brendan)

1. First Windows run of the tray app (`#/tray` page → download → SmartScreen "More info → Run anyway" → paste the squad
   invite link → pick the player). Check: tray icon green/grey, settings window, Browse, Start Menu, uninstall, follow
   my raid, quest ticks. Log formats come from TarkovMonitor's source, not from real logs: fix the parser from what
   the Status page shows.
2. Brendan's progress: import from his screenshots, with the owner's OK before writing.
3. Lighthouse car extract fee (seen in game; the app says "amount not known").
4. Troy's 3 unsaved trader quests (Collector, Kind of Sabotage need screenshots; "To the Light - Getting Acquainted" is
   not in tarkov.dev data).
5. Check the Fallen/Debtor/Survivor steps in game (5 marked NOT VERIFIED).

## Next work (suggested order)

1. Fix what the first tray app run shows (parser, paths, icon states).
2. Real-device check of design C and images: iPhone Safari, Firefox, and the Pop out over the game. The CSS uses
   `color-mix` and `:has`.
3. Season 2 launch (late December 2026): re-check perk values and the point rule against the patch notes
   (`scripts/build_season2.py` warns on changes), Season 2 extracts, battle pass documents and the daily cap
   (30 vs 40), the reset rule.
4. Item images: 66 of 372 Bring/Keys names have no item match (initials shown).
5. PvE data for Hideout and How to get (still PvP crafts and barters).
6. Profit: fuel cost and the Bitcoin Farm card count.
7. Map pins for the Fallen, Debtor, and Survivor steps when a source has positions.
8. Later: the private repo and a move to Cloudflare Pages (then add the new origin to `ALLOWED_ORIGINS` in
   `worker/src/index.ts`).

## Merged on 2026-12-09 to 2026-12-12

PRs #52–#85: extracts and key notes, the Intel page, PvE quests, the Don't sell list, the route, crafts and the Profit
page, Goons last seen, the Season 2 perk planner and creator builds, the Journal squad delta, the Exfil name and phone
menu, target endings, quest blockers, szepiz pin fixes, Season 2 rules, battle pass documents, Goals, the Circle page,
price history with Recharts charts, pinch zoom, follow my raid, the tray app, the logo, design system C, and game
images. Details: `CURRENT_STATE.md`.
