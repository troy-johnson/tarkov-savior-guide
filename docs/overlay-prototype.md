# Exfil overlay prototype · 2026-12-13

**Verdict:** Test browser interaction on Windows before changing the tray contract.
The existing tray executable can supply tracking and an interactive checklist to a browser window.
The unresolved question is whether you can reach that window during a borderless raid without a disruptive focus change.

## Feasibility and risk

| Approach | Decision |
| --- | --- |
| Native, always-on-top tray window | Stop here. [Tray contract](agents/tray-contract.md), rule 6, and [risk review](ban-risk-2026-12.md), rule 6, prohibit it. |
| Browser Picture-in-Picture | Prototype. The browser owns the floating window. A click opens it. Keep the source tab open. |
| Normal browser tab | Use this on a second monitor if focus changes interfere with play. |

The [BattlEye FAQ](https://www.battleye.com/support/faq/) says developers can disallow non-cheat overlays.
That statement does not grant permission for Exfil.
The [December review](ban-risk-2026-12.md) quotes BSG clause 4.3.4. It can cover log readers.
The [license endpoint](https://www.escapefromtarkov.com/site/api/v1/legals/type/license_agreement/en) returned HTTP 503 during this check.
I could not verify changes to the October text. The ban risk remains uncertain.
Exfil is not affiliated with or approved by Battlestate Games. Use it at your own risk.
If BattlEye blocks the application, stop the test.

The [browser API](https://developer.mozilla.org/en-US/docs/Web/API/Document_Picture-in-Picture_API) lets a page open an interactive window.
This prototype requires browser focus for keyboard input. View mode locks checks. It does not pass clicks through to the game.
There are no global shortcuts, game hooks, synthetic inputs or screenshot reads.

## Try the prototype

The `overlayprototype` build runs the existing tray command in isolation. It skips installation, saved settings and squad sync.
It starts the existing read-only log watcher at launch. The local server checks the host and token.
It only serves the prototype and a summary of parsed events. The default build excludes the preview assets.

1. Open the `tray/` directory on `main`. Quit your installed Exfil copy first.
2. From `tray/`, run `go run -tags overlayprototype ./cmd/exfil-tray` with the Go version in `go.mod`.
3. On Windows, the tray opens the preview in your default browser. On macOS, open the printed local URL.
4. Use desktop Chrome or Edge. Keep the local URL private. It contains a temporary access token.
5. Select **Open overlay**. Click **Start demo raid** in the original tab.
6. Select **Edit** in the overlay. Check an objective. Switch between Story and Quests.
7. Compare **A** (checklist), **B** (one objective) and **C** (grouped list) with the arrows.
8. Press **I** while the overlay has focus to lock or unlock checks. Close the overlay to return to the tab.
9. Select **Local tray events** before the next raid. Set `EXFIL_PROTOTYPE_LOGS` before launch if automatic folder selection fails.
10. On Windows, quit from the tray. On macOS, press Ctrl+C.

The demo uses sample objectives. Local mode shows the current map, raid state and latest recent trader quest event.
It only processes new events. The game does not report story completion in the logs.
Use **Edit** to add local objectives for each map and mode. Checks stay in memory until reload.
They do not update the game, Journal or squad.

## What the trial established

Headless Chrome opened the pop-out, showed all three layouts, filtered objectives and accepted edits.
Closing the window returned the checklist to the original tab.
Synthetic log entries produced **Woods → In raid → Ended** and **Quest finished: Pathfinder**.
The Windows build compiled. The Windows tray menu and borderless play remain untested.

On Windows, check whether the pointer can reach the checklist when the game has focus.
Check how many clicks it takes to return to play. If you need Alt+Tab, this design misses the main goal.
Keep the prototype out of standard Windows builds until the Windows trial is complete.
