# Design brief: Tarkov Savior Guide (full redesign)

Paste this whole file into Claude Design. The sample data is in `docs/design-sample.json`; paste it after the brief, or attach it.

## 1. What to design

An all-new design for a personal web app that tracks progress through the Escape from Tarkov story chapters toward the **Savior** ending. Do not reuse the current look (amber "terminal" dashboard, dense panels, uppercase labels everywhere). Start from a blank page.

The user plays PvP, usually with friends. They use the app on a second monitor during and between raids, and on a laptop to plan. They want to know, at a glance:

1. **What can I do now?** Which steps are unlocked.
2. **Where is it?** A map with every step location.
3. **What do I need?** Items to bring, items to pick up, and special equipment.
4. **What happened so far?** A game-like journal of each chapter.

## 2. Screens

### 2.1 Raid planner (home screen)

- **Map switcher.** One entry for each map that has story steps: Streets of Tarkov, Woods, Shoreline, Lighthouse, Reserve, Customs, Interchange, Icebreaker, Terminal, The Lab (and Factory, Ground Zero, The Labyrinth when they have steps). Each entry shows the number of steps available now and the number locked. The **best raid** (most available steps) is marked and selected by default. The user can switch to any map.
- **Map.** A large, zoomable, pannable map image with pins.
  - Pin states: available, locked, done. Show locked and done only when the user turns them on.
  - Several steps at one spot share one pin (a cluster) with a count.
  - **Hover** a pin: a card with the step title, chapter, floor (if not ground floor), a location photo, and the items to bring or pick up (with icons). For a cluster, list every step.
  - **Click** a pin: open that step in the step detail (2.3).
- **Step list for the map.** Every step on this map, available first, then locked (on request). Each row: checkbox, number that matches the pin, title, chapter. Some steps have no map pin; show "no pin" for them.
- **Raid kit.**
  - **Special equipment** (most important): items the steps on this map need, such as a toolset, a signal flare, keys, keycards, an SZ-1 charge, night vision for night objectives, and money for transits. Show each item with its icon and the step that needs it. Each item has a "packed" checkbox.
  - **Baseline loadout** (secondary): primary weapon, ammo, armor, helmet, rig, backpack, meds, stims, secure container slot. This changes with the map type (close range, mixed, long range). Label it as a suggestion.
- **Off-raid steps**: steps at traders or the Hideout that are available now, such as "Report to Mechanic" or "Craft a keycard at the Intelligence Center".

### 2.2 Journal (one chapter at a time)

Make this feel like the game's task screen. The game shows, for each chapter: a banner, the latest journal entry text, the current objectives with checkboxes, optional objectives, and related items.

- **Chapter rail**: 10 chapters with progress (done / required). Complete chapters are muted.
- **Chapter header**: title, one-line summary, state (Complete or Active), progress.
- **Earlier entries**: completed stages, collapsed. The user can open one to read it again (guide text, images, their own note).
- **Current objectives**: the stages available now, open.
- **Later**: locked stages, collapsed, each with "Waiting for: …".
- The in-game story text is **not available**. Use the step's guide text (from the wiki) as the readable text of each entry.

### 2.3 Step detail (inside the journal, and opened from the map)

For one step:

- Checkbox and title. Chips: map, "major evidence", wait time, "in progress", "does not apply (branch choice)".
- **Optional sub-objectives**, nested under the step, each with a checkbox.
- **Bring**: items with icon and checkbox each.
- **Pick up / read**: items with icon and checkbox each.
- **Notes**: warnings in the notes must stand out. Some notes are critical: "POINT OF NO RETURN", "WARNING", "ENDS the Savior route".
- **Guide**: text, plus location photos (click to enlarge).
- **Waiting for**: the steps that block it, if locked.
- **Status** (Pending, In progress, Blocked, Done) and a free-text note.

### 2.4 Run overview (small, always visible, or a header)

- Required steps done (%), chapters complete (5 of 10), **major evidence (4 of 9, need 8)**, steps available now (21).
- Savior warnings still ahead (3 points of no return).
- Run profile name, Export progress, Import progress. Text: "Progress is saved in this browser only."

## 3. Interaction rules

- Every step and every sub-step has a checkbox. A tick saves at once. No save button.
- Ticking a step can unlock others. The map, lists, and counts update at once.
- "Available" means all its requirements are done. Several steps in one chapter can be available at the same time.
- Two steps are the same in-game action (Blue Fire and Boreas "stash the hacking device in the Lab server room"). Ticking one ticks the other.
- Branch choice: in Falling Skies, "Keep the armored case" and "Give the armored case to Prapor" exclude each other. Steps for the other branch show as "does not apply".
- Navigation: hash routes (for example `#/planner`, `#/journal/batya`). Browser back and forward must work.
- Works at 1440 px (main use), 1024 px, and 390 px (phone, list first, map second).
- Keyboard: all checkboxes and pins reachable with Tab. Pin cards also open on focus.

## 4. Content facts for the design

- 10 chapters: Tour, Falling Skies, Accidental Witness, Batya, Blue Fire, Boreas, The Unheard, They Are Already Here, The Labyrinth, The Ticket. 321 steps in total, about 245 required.
- Maps are top-down images from tarkov.dev (SVG for most maps, image tiles for The Lab, The Labyrinth, Icebreaker). They are large and wide or tall. Design the map area for both shapes.
- Location photos and item icons come from the wiki at runtime. About 1 in 4 items has no icon: design a fallback.
- 84 of 321 steps have a map pin.
- Sample data: `docs/design-sample.json` (the user's real state on 2026-12-08: chapter progress and all 21 available steps with items, icons, pins, guide text, and photos).

## 5. Visual direction

- New, not the current dark amber terminal style.
- Readable during play on a second monitor: high contrast, large touch targets, clear state colours for available, locked, and done.
- The map is the hero on the planner screen.
- Critical warnings (points of no return) must be impossible to miss.
- Tarkov mood is fine (field notebook, military map, intel folder), but put readability first.

## 6. Constraints for the build (handoff)

- Output: React 19 + TypeScript components and plain CSS (or CSS modules). No new runtime dependencies unless essential; if a map library is essential, say which and why.
- The app already has the data and logic: `src/hooks/useProgress.ts` (progress, available steps, map plans), `src/lib/dependencies.ts`, `src/lib/mapProjection.ts` (game coordinates to map image position), `src/data/fieldData.ts`, `src/data/kit.ts`. The design only needs to replace the views and styles.
- Credits must appear somewhere on the page: map images from tarkov.dev (CC BY-NC-SA 4.0), pins from szepiz/tarkov-quest-data (CC0), guide text, photos, and icons from the Escape from Tarkov Wiki (CC BY-SA 3.0).

## 7. Deliverables

1. The 4 screens in 2.1 to 2.4 at 1440 px, plus the planner and journal at 390 px.
2. States: pin hover card, cluster card, locked step, done step, "does not apply" step, critical warning, missing icon, empty map (no steps on this map).
3. A short component list and colour and type tokens, so the build can match the design.
