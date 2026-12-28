# Exfil handoff (2026-12-26)

Read this first in a new session, then `CURRENT_STATE.md` and `README.md`.

## Resume here

Season 2 (patch 1.4.0.0) started on 26 December 2026. PRs #98 to #109 are merged and live, and no PR is open. All 218 tests passed.

**Season 2 facts to keep**

- Perk points must be even (net exactly 0) and there is no cap. Troy confirmed this.
- BSG changed seven point values at launch. The sheet of 25 December is out of date; `season2.json` has the launch values.
- Official patch notes: https://telegra.ph/Patch-1400-12-26-2 (the escapefromtarkov.com page returns no text to scripts).
- Extract rules changed on seven maps (`CHANGED_MAPS`). In Seasonal, car extracts cost euros. BSG gave no fees and named no extracts.

**Season 2 data still missing:** a map image for End of the Line, the goals of 19 UNTAR Control quests (`src/lib/untarQuests.ts`), full goals for four End of the Line quests (`src/lib/patchQuests.ts`), Season 2 document spots, car fees in euros, and the Street Tax amount. Check tarkov.dev, the wiki and tarkov.help again.

**Suggested next check:** Verify raid history after a real squad raid. Desktop and 390px Chrome checks used simulated tray reports.

1. Keep Exfil open with the regular tray running for each player.
2. Open **Pick a raid → Raid history** after extraction or death. Compare each player's map, outcome and duration with the game.
3. Reload the page. Verify one result per player and check the player and mode filters.
4. Toggle Story steps and Trader quests separately. Compare the recommended map and player counts with the active objectives.

The browser keeps 100 results per squad. Each tray shares only its latest report. Closed browsers can miss raids.
For missing results, check `src/lib/liveRaid.ts`, `src/lib/raidHistory.ts` and `tests/raidPlanning.test.ts`.
For rankings, check `src/lib/raidPicks.ts` and `src/hooks/useRaid.ts`. Preserve separate Story and Quests filters.

**Optional Windows trial:** Troy plays borderless and wants one Exfil tray executable. Exclude Overwolf and separate companion apps.
Read [the prototype instructions](overlay-prototype.md) before packaging or testing. The standard release excludes the prototype.
The isolated prototype skips squad sync. Test it separately from raid history.
Check whether clicking the browser checklist interrupts game input. Stop if BattlEye blocks the app. Ban risk remains uncertain.

## Live now

- Site ("Exfil"): https://troy-johnson.github.io/tarkov-savior-guide/ (GitHub Pages, deploys on push to `main`). The repo
  and the address keep the old name `tarkov-savior-guide`; localStorage keys keep the old prefix.
- Squad sync Worker: https://tarkov-savior-sync.troyjohnson.workers.dev (`worker/`, deploy with `cd worker && npx wrangler deploy`).
  Native clients (the tray app) connect with no Origin header; the Worker accepts that.
- Owner's real squad (Troy and Brendan): its ID works like a password, and this repo is public. Never write the ID in a
  file, commit, PR or log. Never write to the squad from tests or workers. Troy keeps the invite link outside the repo.
  `scripts/check-squad-ids.mjs` blocks squad IDs in commits (hook in `.githooks/`, set by `npm install`) and in `npm test`.
- To move a squad to a new ID, see "Move a squad" in `worker/README.md`.
- Nightly data refresh: `.github/workflows/refresh-data.yml`, 09:23 UTC. It also saves daily flea prices in
  `public/history/` (price charts); check the first runs with the history step.
- Tray app: `tray/` (Go, Windows, no cgo). Releases on tags `tray-v*` (`.github/workflows/tray-release.yml`).
  Troy used the regular tray during Windows raids. The overlay still needs a Windows trial.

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

1. Verify Prapor LL3 and Fence +2 in game. Sources disagree. Lightkeeper uses manual milestones because the quest feed omits the reworked chain.
2. Brendan's progress: import from his screenshots, with the owner's OK before writing.
3. Lighthouse car extract fee (seen in game; the app says "amount not known").
4. Troy's 3 unsaved trader quests (Collector, Kind of Sabotage need screenshots; "To the Light - Getting Acquainted" is
   not in tarkov.dev data).
5. Check the Fallen/Debtor/Survivor steps in game (5 marked NOT VERIFIED).

## Earlier backlog (recheck before starting)

1. Investigate raid clock drift if it recurs after a server restart. Manual corrections apply only to the current tab.
2. Real-device check of design C and images: iPhone Safari, Firefox, and the Pop out over the game. The CSS uses
   `color-mix` and `:has`.
3. Season 2: add the missing data above. Also check the document daily cap (30 vs 40) and its reset rule in game.
4. Item images: 66 of 372 Bring/Keys names have no item match (initials shown).
5. PvE data for Hideout and How to get (still PvP crafts and barters).
6. Profit: fuel cost and the Bitcoin Farm card count.
7. Map pins for the Fallen, Debtor, and Survivor steps when a source has positions.
8. Later: the private repo and a move to Cloudflare Pages (then add the new origin to `ALLOWED_ORIGINS` in
   `worker/src/index.ts`).

## Merged since the previous handoff

- #87–90: Follow my raid status, separate Story and Quests controls, optional overlay prototype and manual raid clock corrections.
- #91–94: Post-raid review, universal search, shared wishlist and chapter completion with undo. Game logs omit story completion.
- #95–97: Kappa and Lightkeeper plans, hideout timers, raid history and squad recommendations. Timer reminders appear only inside Exfil.

## Merged after #97, up to 2026-12-26

- #98–100: BTR quest plan, direct tray downloads, and quest progress catch-up from logs, screenshots and required quests.
- #101: "Check for updates" in the tray app. Released in `tray-v0.3.0` on 26 December. The replace and restart steps still
  need a test on Windows, from v0.3.0 to the next release.
- #102–103: Season 2 official sheet, rules banner and starter checklist.
- #104–105: usability fixes, and the Loot button in the raid bar.
- #106–108: patch 1.4.0.0 rules, the even-points rule, and the launch perk values.
- #109: squad move tool. The squad moved to a new secret ID, and the old public ID is shut off.

Possible next work from the usability review: larger squad badges, stacked phone tables, and a fresh-wipe quest level preset.
Rejected there: hiding Scav extracts on phones, A/B/C quest pin labels, and one combined planner and raid page.

## Merged on 2026-12-09 to 2026-12-12

PRs #52–#85: extracts and key notes, the Intel page, PvE quests, the Don't sell list, the route, crafts and the Profit
page, Goons last seen, the Season 2 perk planner and creator builds, the Journal squad delta, the Exfil name and phone
menu, target endings, quest blockers, szepiz pin fixes, Season 2 rules, battle pass documents, Goals, the Circle page,
price history with Recharts charts, pinch zoom, follow my raid, the tray app, the logo, design system C, and game
images. Details: `CURRENT_STATE.md`.
