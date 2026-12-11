# Exfil · Smoke and tags

Open [the preview](design-system/preview.html) from a local checkout. Use Dark or Light to change the theme.
The planner, In raid list and item card use sample data. The map illustrates the colours, not a real route.

[Dark preview](design-system/preview-dark.png) · [Light preview](design-system/preview-light.png) · [CSS tokens](../src/design/tokens.css)

## Option A vs B

**A · Smoke and tags** uses rounded panels and larger gaps. **[B · Night ops](design-system/option-b.md)** uses thin frames, condensed headings and small green signals.

| Where | A | B |
|---|---|---|
| Second monitor | Filled buttons and separate cards are easier to find from a distance. | Aligned numbers help you compare prices and timers. Fine dividers are harder to see from a distance. |
| Phone | More space separates adjacent tasks. | More rows fit above the fold. Keep the same 44 px touch targets. |
| Pop out beside the game | The panels separate the map from the list. | The near-black background emits less light. Small status labels need a closer look. |

Compare B in [dark](design-system/preview-b-dark.png) and [light](design-system/preview-b-light.png). The rest of this page describes A.

## Decisions

1. **Start in the dark.** Use the charcoal square from the [logo](../public/favicon.svg) as the canvas. Put the off-white tags in the foreground as text.
2. **Show the squad first.** Put the two players side by side in a fixed order. Distinguish your tick from your teammate’s tick.
3. **Make the next action clear.** Green smoke means connected, available or go. Use a tick for done. Use an empty ring and a label for offline.
4. **Keep the map still.** Use smoke as a brief change of shade. Moving decoration competes with the game on a second monitor.

## Colour and contrast

Set `data-theme="light"` on `html` for light mode. Dark is the default.
The logo supplies charcoal `#1C1F1C`, tag `#F2EFE6` and smoke 300/500/700 `#83DEA1 / #3FBF6A / #236C44`.
The [offline icon](../tray/icon/exfil-grey.svg) supplies ash 300/500/700 `#A0A69F / #6E736E / #414641`.
Use these scales for artwork. Use the role tokens below for text. Light mode deepens the green for small labels.

| Background | Dark | Light | Use |
|---|---|---|---|
| `--canvas` | #1c1f1c | #eef1ec | Page and header |
| `--panel` | #252a26 | #fcfdf9 | Card, input, map label and tooltip |
| `--well` | #323a34 | #dfe6de | Chip, selected row and hover |

Each number is a contrast ratio to 1. C, P and W mean canvas, panel and well.
These are the permitted foreground and background pairs. Use solid colours at full opacity.

| Foreground | Dark hex | C | P | W | Light hex | C | P | W |
|---|---|---:|---:|---:|---|---:|---:|---:|
| `--text` | #f2efe6 | 14.47 | 12.70 | 10.20 | #1c1f1c | 14.60 | 16.29 | 13.08 |
| `--secondary` | #cdd4cc | 11.00 | 9.66 | 7.76 | #414641 | 8.46 | 9.44 | 7.58 |
| `--quiet` | #b0bab1 | 8.32 | 7.31 | 5.87 | #535f56 | 5.87 | 6.55 | 5.26 |
| `--go` | #83dea1 | 10.24 | 8.99 | 7.22 | #175b36 | 7.13 | 7.95 | 6.38 |
| `--inactive` | #b0bab1 | 8.32 | 7.31 | 5.87 | #535f56 | 5.87 | 6.55 | 5.26 |
| `--complete` | #afcfa1 | 9.72 | 8.53 | 6.85 | #435f37 | 6.29 | 7.01 | 5.63 |
| `--danger` | #ff9991 | 8.10 | 7.11 | 5.71 | #9e302e | 6.32 | 7.05 | 5.66 |
| `--warning` | #f5c471 | 10.31 | 9.05 | 7.27 | #764900 | 6.77 | 7.55 | 6.06 |
| `--info` | #94c8ff | 9.48 | 8.32 | 6.68 | #22578c | 6.56 | 7.32 | 5.88 |
| `--proof` | #cfb2ff | 9.08 | 7.97 | 6.40 | #643c95 | 7.03 | 7.84 | 6.30 |
| `--quest` | #70dacf | 10.00 | 8.78 | 7.05 | #00615e | 6.42 | 7.16 | 5.75 |
| `--self` | #ffae72 | 9.15 | 8.03 | 6.45 | #95400a | 6.11 | 6.82 | 5.48 |
| `--mate` | #ffa6ce | 9.19 | 8.07 | 6.48 | #95265d | 6.79 | 7.58 | 6.09 |
| `--edge` (non-text) | #89968b | 5.39 | 4.73 | 3.80 | #6e736e | 4.25 | 4.74 | 3.80 |

For solid buttons, ticks and markers, reverse the pair. `--on-solid` equals dark C or light P.
For example, `--on-solid` on `--go` gives 10.24:1 or 7.95:1. The same columns cover all other solid fills.

I calculated [WCAG 2.2 contrast](https://www.w3.org/TR/WCAG22/#dfn-contrast-ratio) from linear sRGB luminance: `(lighter + 0.05) / (darker + 0.05)`.
I checked the values before rounding. All 78 text pairs exceed AA for normal text (4.5:1). The minimum is 5.26:1.
Control edges reach at least 3.80:1 against each surface. Focus reaches at least 5.88:1. Both exceed 3:1.
These results cover the tokens, not the current app or text on images.

## Type, space and motion

| Token | Face and weight | Size / line in px | Use |
|---|---|---|---|
| `--title` | Barlow Condensed 700 | 40 / 44 | Page |
| `--heading` | Barlow Condensed 700 | 28 / 32 | Map or chapter |
| `--subhead` | Barlow Condensed 600 | 21 / 26 | Group or pin |
| `--copy` | Barlow 400 | 16 / 24 | Instructions and tasks |
| `--detail` | Barlow 500 | 14 / 20 | Notes |
| `--caption` | Barlow 600 | 13 / 18 | Status and axes |
| `--amount` | IBM Plex Mono 500 | 14 / 20 | Prices, counts and clocks |

- Use `--space-1/2/3/4/6/8` for 4, 8, 12, 16, 24 and 32 px. Leave 8 px between controls and 16 px inside cards.
- Use `--corner` (6 px) on controls and `--round` (10 px) on nested panels. The outer `--badge` (14 px) echoes the logo.
- Use `--capsule` for the rounded ends of a dog tag. Keep long warnings rectangular so the text can wrap.
- Separate flat cards with `--divider`. Its `--line` is decorative. Use `--boundary` for controls. Only floating cards, sheets and menus use `--float`.
- Apply `--ring` outside controls with `--offset`. Leave the 2 px gap clear. Keep focus visible above sticky bars and inside scroll areas.
- Change the label and tick immediately. Fade only the background between panel and well with `--fade` (180 ms, ease out). Reduced motion sets it to zero.

## Components

Use a 44 px target (`--control`) for actions, including the label around a small tick. Keep targets separate.
For all controls, use `--well` on hover, a 2 px inset `--edge` on press and `--ring` on keyboard focus.
Keep solid fills on hover and press. Underline their labels on hover. Use `--inactive` on `--well` for disabled controls and explain why.

| Part | Rest | State change |
|---|---|---|
| Button | `--text` on `--panel`, `--boundary` | Use `--go` for Start raid and `--danger` for destructive confirmation. Both use `--on-solid`. |
| Status tag | Put a ring at the left of a `--well` capsule. | Fill the ring for connected or available (`--go`). Use a dashed edge for locked and an empty ring for offline (`--inactive`). |
| Warning | Use `--warning` for caution, waits and keys. Use `--proof` for major evidence. | Label every point of no return with `--danger`. Keep the confirmation before completion. |
| Card | `--panel`, `--badge`, `--divider` | Give the selected card a `--go` edge. Show the expanded heading and a chevron. Float details above the map. |
| App bar | Logo, page, run counts and squad status on `--canvas` | Keep the current page beside the logo on phones. Show connecting in `--warning`, offline in `--inactive` and sync failure in `--danger`. |
| Page tabs | `--secondary` on canvas | Use `--text` and a 3 px `--go` underline for the current page. Keep the current state when focus moves. |
| Rail tabs | To do, Prepare and Intel on `--panel` | Underline the active tab in `--go`. Keep counts visible. Use a labelled dot for new intel. |
| Squad ticks | Show names in a fixed order. Use a thicker edge for you. | Open circle: `--go`. Tick: solid `--complete`. Dash: locked. Strike through excluded branches. Show both states after a change. |
| Toggle | Left knob on `--well` with `--edge` | Move the knob right for on. Use `--on-solid` on `--go`. Keep the label in place. |
| Input | `--text` on panel with a visible label and `--quiet` hint | Add `--ring` on focus. Pair a `--danger` edge with an error message. |
| Table | `--secondary` headings, `--divider` rows and right-aligned `--amount` | Mark sort direction with an arrow. Use signed gains (`--complete`) and losses (`--danger`). Stack by player on phones. |
| Pop out | Keep the map name, mode, sync and return action on `--canvas`. Use `--panel` for the list. | In narrow windows, split map and list 46:54. Scroll the list separately. Keep the last state visible offline. |

On the planner, put the map beside the rail on desktop. Show the rail first at 390 px.
In raid, keep the map above the list on phones. Keep the task name and required key visible together.

## Maps and data

Use `--map-land`, `--map-block`, `--map-road`, `--map-water` and `--map-park` for schematic terrain only.
Leave supplied tiles and SVG art intact. Put labels on opaque panels. Give markers a panel rim and an outer text rim.
Use `--on-solid` for glyphs. Show the same detail on focus and hover. Tap opens the detail sheet.

| Layer | Colour and second cue |
|---|---|
| Story | Numbered `--go` drop. Use a dashed panel with `--inactive` for locked and a `--complete` tick for done. Ring the active pin. |
| Trader quests and doors | Square `--quest` Q and `--warning` key. Show the floor when it differs. |
| Squad and route | Label `--self` and `--mate` with names and age. Use a dashed `--route` over a wider panel stroke. |
| Extracts | PMC `--go`, Scav `--warning`, shared `--quest`, transit `--proof`. Keep letters. Add ! for a requirement and × for closed. |
| Spawn, BTR and callouts | Use a `--text` circle, `--info` bus and `--text` on panel for place names. |
| Boss and hazards | `--danger` boss label. Use solid danger for mines, short warning dashes for sniper zones and long warning dashes for artillery. Mark traps with ×. |
| Loot and documents | In class order, t0–5 use warning, quest, self, proof, complete, danger. D0–8 use info, secondary, go, danger, proof, warning, quest, mate, inactive. Keep the type in the legend and detail. |

**Boss chance:** Show the exact percent or range. Below 50%, use `--text` on `--chance`.
When the upper bound reaches 50%, use `--on-solid` on `--chance-high`. This matches `IntelCards.tsx` and `IntelView.tsx`.
Show missing data as “Unknown”, never 0%.

**Price charts:** Recharts uses `--chart-line-1` for price or gain, `-2` for value and `-3` for cost.
Use green, blue and amber in that order. Keep the series names and values in the tooltip.
The area fades from 12% to zero. Use the opaque `--chart-label-halo` behind labels.
Keep axis text outside the plot. Use `--chart-high/up` for gains and `--chart-low/down` for losses.
Keep the zero line visible. Show one dot for one price and a message for no prices.

## CSS migration

The app still uses [Field map](design-brief.md). In the adoption PR, import `./design/tokens.css` first in `src/styles.css`.
Replace the old root declarations and remove the later chart block and its mobile override.
The table omits the `--` prefix. Names in each row correspond in order.

| Old | New |
|---|---|
| paper, paper-2, card | canvas, well, panel |
| ink, ink-2, ink-3 | text, secondary, quiet |
| rule, rule-strong | line, edge |
| avail, avail-ink, locked, done | go, on-solid, inactive, complete |
| critical, critical-ink, caution, evidence | danger, on-solid, warning, proof |
| avail-soft, locked-soft, done-soft, critical-soft, caution-soft, evidence-soft | well for all six; keep the state colour on the label |
| focus | info for the colour, or ring for the full outline |
| r-sm, r-md, r-lg, shadow | corner, round, badge, float |
| f-display, f-body, f-mono | display, body, mono |
| map-land, map-block, map-road, map-water, map-park | Keep each name. |
| All chart-* names, including height and fonts | Keep each name. Keep the local legend variable `--key` and map scale `--inv`. |

The variable map alone cannot change literal colours. Make these selector changes in the same CSS pass:

1. Split `background: var(--ink)` from text. Use canvas for `.appbar` and `.raidbar`, panel for `.banner` and well for selected rows.
2. Replace cream and white labels on solid colours with `--on-solid`. Replace old blue literals and translucent blue outlines with `--go` or `--ring`.
3. Replace `.qzone` teal, `.livepos` colours, hazard fills and extract colours from the layer table. Remove opacity from labels and locked rows.
4. Check the eight views at 1400 and 390 px in both themes. Check keyboard focus and Pop out separately.

CSS can switch the default theme. A saved user choice needs the same root attribute in the main window and Pop out.
