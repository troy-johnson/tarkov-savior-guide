# Exfil tray app ↔ site contract (2026-12-10)

Two workers build against this. Do not change it without telling the coordinator.

## Rules (from the ban-risk review — MUST follow)
Full review: /Users/troyjohnson/orca/workspaces/projects/blobfish/reports/Tarkov tools ban risk.md (read the "Concrete design
rules for the tray app" table). In short:
1. Never open a handle to EscapeFromTarkov.exe (no OpenProcess, ReadProcessMemory, module/process enumeration of the game).
   Detect "game running" only from new activity in the Logs folder.
2. No DLL injection, hooks (SetWindowsHookEx), DirectX hooks; put nothing in the game folder.
3. No synthetic input (SendInput, auto-screenshots, macros, AutoHotkey/AutoIt).
4. Open files read-only with shared access (FILE_SHARE_READ|FILE_SHARE_WRITE|FILE_SHARE_DELETE). Never write, rename, move,
   or delete game logs or screenshots.
5. Screenshots: read FILE NAMES only, never pixels. Opt-in, OFF by default, only from the player's own key press.
6. Tray icon only; no topmost/overlay window. Settings open in the user's browser (localhost page) or a normal window.
7. Normal user, no admin manifest, no driver/service, no WinRing0/Npcap.
8. Installs/runs from %LocalAppData%\Programs\Exfil (the app may copy itself there on first run; or ship an installer zip
   with clear instructions). Plain names: process "exfil-tray.exe", window titles "Exfil". No packers (no UPX/VMProtect).
9. Send only parsed events (below). Never upload raw log lines, profile IDs, account IDs, tokens.
10. Send progress only to the squad Worker. For user-requested updates, read public Exfil releases from GitHub over HTTPS.
    Ask before downloading. Verify the ZIP against the release digest before replacing the installed program.
11. Fail safely on unknown formats; never work around a BattlEye block; tell the user.
12. No BSG login; no trader/flea/hideout automation. App name "Exfil", no "Tarkov" in the binary name. Safety note in
    README: what it reads, what it never does, "not affiliated with or approved by Battlestate Games; use at your own risk";
    never claim "BattlEye-safe".
13. Licence: TarkovMonitor is GPL-3.0. You may read its source to learn log line formats, but do NOT copy its code.

## Transport
Existing squad Worker WebSocket: `wss://tarkov-savior-sync.troyjohnson.workers.dev/api/squads/<squadId>/ws`.
Native clients send no Origin header; the Worker accepts that (see worker/src/index.ts). On connect the server sends
`{t:'state', players:[{id,name}], progress:{<playerId>:{<recordId>:Rec}}}`. Client sends
`{t:'set', player:<playerId>, records:{<recordId>:Rec}}` (max 20 records per message; record ids `^[a-z0-9-]{1,160}$`).
Rec = `{status:'not_started'|'in_progress'|'done'|'blocked'|..., current_note:string, updated_at:ISO string}` — check
`cleanRec` in worker/src/index.ts for the exact allowed statuses and note length, and keep within it.
Server pings: send text `ping` every ~30 s (auto `pong`).
Squad id + player id come from the user: they paste the squad invite link (`.../#/join/<squadId>`) into the tray app's
settings page, the app connects, lists players from the `state` snapshot, and the user picks themselves.

## Game mode → record key prefix (src/lib/playMode.ts)
Log `Session mode: Regular` → PvP: plain keys. `PvpSeason` (or similar seasonal value) → `seasonal--` prefix. PvE → `pve--`
prefix (find the PvE log value; if not found, the app does nothing for PvE and says so). Unknown → send nothing but live-raid.

## Records the tray app writes (for the chosen player only)
1. Trader quests: key `task-<taskId>` (with mode prefix). Log ChatMessageReceived message.type 10 = started → `in_progress`,
   11 = failed → `failed` (if the Worker allows it; else skip), 12 = finished → `done`. NEVER downgrade: read the current
   status from the snapshot/broadcasts first; only write if it moves forward (not_started → in_progress → done; failed only
   from in_progress). Skip task ids not in the app's task list (the site ignores unknown ids anyway).
2. Player level: record `levels` (with mode prefix) holds JSON `{level, ll:{...}, side}` in current_note. Merge: read the
   existing note, change only `level` (only upward), keep `ll` and `side`. Source: GroupMatchRaidReady / profile info.
3. Live raid: record `live-raid` (NO mode prefix; one per player), status `in_progress` while queuing/loading/in raid,
   `done` when the raid is over / back in menu. current_note = JSON:
   `{"v":1,"state":"matching"|"loading"|"in_raid"|"ended","map":"<tarkov.dev map normalizedName or game location id>",
     "mode":"regular"|"pve"|"seasonal","raidStartedAt":ISO|null,"endedAt":ISO|null,"exit":"survived"|"killed"|...|null,
     "pos":{"x":n,"y":n,"z":n,"at":ISO}|null}`
   Keep it under the Worker's note length limit. Update at most every few seconds. `pos` only when the player turned on
   screenshot positions and took a screenshot in raid; cleared at raid end.
   Map ids: the log gives game location ids (e.g. bigmap, Woods, factory4_day, RezervBase, laboratory, Shoreline,
   Interchange, Lighthouse, TarkovStreets, Sandbox / Sandbox_high, Labyrinth, icebreaker?). Send the raw id; the SITE maps it to its
   map names (use json.tarkov.dev regular/maps `nameId`/`normalizedName` to build the table).
4. Do not write anything else.

## Site behaviour (worker A)
- Reads every player's `live-raid` record. Shows a small "In raid: Woods · 12 min" / "Queuing for Customs" chip per player in
  the squad panel and the raid planner/In raid header; stale (> 3 h without update, or state ended) → hidden.
- "Follow my raid" toggle (saved in localStorage, default on): when MY live-raid goes to loading/in_raid on map M, the In
  raid screen (and the planner, if open) switches to M automatically (do not interrupt an open dialog). Works in the Pop
  out too.
- If `pos` present: show "you" (and the squadmate, if theirs is present) as a marker on the map with "N min ago".
- A "Tray app" section (profile menu or a small page `#/tray`) with download link (GitHub Releases latest), setup steps,
  the safety note (what it reads / never does / not approved by BSG), and the status: "Last event from tray app: …".
- Tests for map-id mapping, staleness, and the follow logic.
