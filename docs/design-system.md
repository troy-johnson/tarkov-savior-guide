# Exfil · C · Chosen design system

Use B’s thin frames and condensed headings with A’s softer panels and filled actions. Use raid images to identify the next place, person or item.
Open [the preview](design-system/preview-c.html) from a local checkout. Use Dark or Light to change the theme.
The planner, In raid list and item card use sample data. The map illustrates the colours, not a real route.

[Dark](design-system/preview-c-dark.png) · [Light](design-system/preview-c-light.png) · [Phone](design-system/preview-c-phone.png) · [CSS tokens](../src/design/tokens.css) · [Image credits](design-system/img/SOURCES.md)

## Decisions

1. **Start in the dark.** Use the charcoal square from the [logo](../public/favicon.svg) as the canvas. Put the off-white tags in the foreground as text.
2. **Show the squad first.** Put the two players side by side in a fixed order. Distinguish your tick from your teammate’s tick.
3. **Make the next action clear.** Green smoke means connected, available or go. Use a tick for done. Use an empty ring and a label for offline.
4. **Keep the map still.** Use smoke as a brief change of shade. Moving decoration competes with the game on a second monitor.
5. **Show what to recognise.** Lead with the photo. Put the task, key and player states beside it. Keep those facts readable if the photo fails.

## Colour and contrast

Dark is the default. Set `data-theme="light"` on the root of each window for light mode.
The canvas and text take their dark values from the logo. Orange and pink distinguish the two players.

**Green is a signal.** Reserve `--go` for Connected, In raid, available counts and one primary action per screen. Keep the smoke in the logo and tray icon.
Use neutral colours for selection, navigation, completion, filters, links and map pins. Keep the signed change separate from the price line.

The dark planner went from 3.72% to **0.71%** green. The full preview went from 1.65% to 0.34%.
I counted pixels with HSV hue 100–160°, saturation ≥25% and value ≥40%, including photos and the logo.
The planner covers the top 680 rows of the 1400 × 1950 screenshot. The full preview includes the palette.

| Surface | Dark | Light | Use |
|---|---|---|---|
| C · `--canvas` | #1c1f1c | #eef1ec | Page, app bar and map labels |
| P · `--panel` | #252a26 | #fcfdf9 | Cards, table groups, plot and tooltip |
| W · `--well` | #323a34 | #dfe6de | Hover, item tile and inactive control |

The cells give [WCAG 2.2 contrast](https://www.w3.org/TR/WCAG22/#dfn-contrast-ratio) to 1. I used linear sRGB luminance and `(lighter + 0.05) / (darker + 0.05)`.
I checked each pair before rounding. Use only these pairs at full opacity. The final row is for control edges, not text.

| Foreground | Dark hex | C | P | W | Light hex | C | P | W |
|---|---|---:|---:|---:|---|---:|---:|---:|
| `--text` | #f2efe6 | 14.47 | 12.70 | 10.20 | #1c1f1c | 14.60 | 16.29 | 13.08 |
| `--secondary` | #cdd4cc | 11.00 | 9.66 | 7.76 | #393e38 | 9.60 | 10.71 | 8.60 |
| `--quiet` | #b0bab1 | 8.32 | 7.31 | 5.87 | #525951 | 6.34 | 7.07 | 5.68 |
| `--go` | #83dea1 | 10.24 | 8.99 | 7.22 | #145332 | 7.97 | 8.89 | 7.14 |
| `--inactive` | #abb4ac | 7.81 | 6.85 | 5.50 | #545951 | 6.30 | 7.03 | 5.65 |
| `--complete` | #bec2b9 | 9.20 | 8.07 | 6.48 | #50544c | 6.79 | 7.58 | 6.08 |
| `--danger` | #ff9385 | 7.74 | 6.79 | 5.45 | #932c23 | 7.02 | 7.83 | 6.29 |
| `--warning` | #e8bf79 | 9.63 | 8.46 | 6.79 | #704602 | 7.18 | 8.01 | 6.43 |
| `--info` | #9bc6de | 9.13 | 8.02 | 6.44 | #224e69 | 7.80 | 8.70 | 6.99 |
| `--proof` | #c7b0df | 8.48 | 7.44 | 5.98 | #603d79 | 7.55 | 8.42 | 6.76 |
| `--quest` | #78c6bc | 8.40 | 7.37 | 5.92 | #07564f | 7.51 | 8.38 | 6.73 |
| `--self` | #eca56a | 8.05 | 7.06 | 5.67 | #863b10 | 6.96 | 7.77 | 6.24 |
| `--mate` | #e99dbb | 7.93 | 6.96 | 5.59 | #882549 | 7.65 | 8.54 | 6.86 |
| `--edge` | #89968b | 5.39 | 4.73 | 3.80 | #697064 | 4.49 | 5.01 | 4.02 |

All 78 text pairs pass AA for normal text. The minimum is **5.45:1** for danger on the dark well.
Control edges reach 3.80:1 and focus reaches 6.44:1 or more. Both exceed 3:1.
`--on-solid` equals canvas. Read C in reverse for filled controls. `--selected` equals `--text`, so selected labels reach 14.47:1 and 14.60:1.
Start raid uses `--on-solid` on `--go` at 10.24:1 and 7.97:1.
These checks cover tokens, not text over arbitrary images.

## Type, space and motion

| Token | Face and weight | Size / line in px | Use |
|---|---|---|---|
| `--title` | Barlow Condensed 700 | 36 / 38 | Page |
| `--heading` | Barlow Condensed 700 | 26 / 28 | Map, item or chapter |
| `--subhead` | Barlow Condensed 600 | 20 / 24 | Group |
| `--copy` | Barlow 400 | 16 / 22 | Instructions; use 17 px bold for task names |
| `--detail` | Barlow 500 | 14 / 18 | Notes and table headings |
| `--caption` | IBM Plex Mono 500 | 12 / 16 | Small capitals; use 13 / 18 for key names |
| `--amount` | IBM Plex Mono 500 | 15 / 20 | Tabular counts, prices and timers |

- Use uppercase headings. Use `--tracking` (0.09 em) for short labels. Number related panels in reading order. Keep instructions in sentence case.
- Use `--space-1/2/3/4/6` for 4, 8, 12, 16 and 24 px. Use 12 px between controls and 16 px inside panels.
- Use `--corner` (2 px) on controls and images, `--round` (3 px) on nested panels and `--badge` (4 px) on sheets.
- Use `--divider` for decorative 1 px frames. Use `--boundary` for controls. Only menus, sheets and floating cards use `--float`.
- Keep the 2 px focus ring outside the control with a clear 3 px gap (`--offset`). Keep it visible in scroll areas.
- Change the tick and label immediately. Fade only the background or indicator glow with `--fade` (110 ms). Reduced motion sets it to zero.

## Components

Use a 44 px target (`--control`) for actions, including the label around a small tick. Keep targets separate.
For all controls, use `--well` on hover, a 2 px inset `--edge` on press and `--ring` on keyboard focus.
Keep solid fills on hover and press. Underline their labels on hover. Use `--inactive` on `--well` for disabled controls and explain why.

| Part | Rest | State change |
|---|---|---|
| Button | `--text` on `--panel`, `--boundary` | Only Start raid gets a `--go` fill. Use `--danger` for destructive confirmation. Both use `--on-solid`. |
| Status tag | Use `--tag-end` (2 / 14 / 14 / 2 px) and a left hole. | Use a `--go` dot and label on `--well` for Connected, In raid and available counts. Use an empty ring and `--inactive` for offline. |
| Warning | Use `--warning` for caution, waits and keys. Use `--proof` for major evidence. | Label every point of no return with `--danger`. Keep the confirmation before completion. |
| Card | `--panel`, `--corner`, `--divider` | Fill the selected label with `--selected`. Use `--on-solid` for its text. Keep long descriptions on panel. |
| App bar | Logo, page, run counts and squad status on `--canvas` | Keep the current page beside the logo on phones. Show connecting in `--warning`, offline in `--inactive` and sync failure in `--danger`. |
| Page tabs | `--secondary` on canvas | Underline the current page with 2 px of `--selected`. Keep the underline when focus moves. |
| Rail tabs | To do, Prepare and Intel on `--panel` | Use `--well` and a 2 px `--selected` underline. Keep the label and count in `--text`. |
| Squad ticks | Show both names in fixed columns. | For available tasks, outline the open circle and name in `--self` or `--mate` on `--well`. Use a muted tick for done and a dash for locked. |
| Checkbox | Empty with `--edge` | Fill with `--complete` and use `--on-solid` for the tick. Strike through excluded branches. |
| Toggle | Left knob on `--well` with `--edge` | Move the knob right for on. Use `--text` for the knob and outline. Keep the label in place. |
| Input | `--text` on panel with a visible label and `--quiet` hint | Add `--ring` on focus. Pair a `--danger` edge with an error message. |
| Table | `--secondary` headings, `--divider` rows and right-aligned `--amount` | Mark sort direction with an arrow. Use signed gains (`--chart-up`) and losses (`--chart-down`). Stack by player on phones. |
| Pop out | Keep the map name, mode, sync and return action on `--canvas`. Use `--panel` for the list. | In narrow windows, split map and list 46:54. Scroll the list separately. Keep the last state visible offline. |

On the planner, put the map beside the rail on desktop. Show the rail first at 390 px.
In raid, keep the map above the list on phones. Keep the task name and required key visible together.

## Imagery

### Sources and rights

I checked the [public feeds](https://json.tarkov.dev/endpoints), sample files and wiki descriptions. See [the file register](design-system/img/SOURCES.md) for exact URLs, uploaders, changes and terms.

| Content | Source and fields | Current use |
|---|---|---|
| Items | [Items](https://json.tarkov.dev/regular/items): `iconLink`, `gridImageLink`, `image512pxLink`. I fetched [icon](https://assets.tarkov.dev/590a3efd86f77437d351a25b-icon.webp), [grid](https://assets.tarkov.dev/590a3efd86f77437d351a25b-grid-image.webp) and [512](https://assets.tarkov.dev/590a3efd86f77437d351a25b-512.webp) samples. | Items, Hideout, Profit and Don’t sell use CDN icons. Large renders are new. |
| Story items and objectives | [Accidental Witness](https://escapefromtarkov.fandom.com/wiki/Accidental_Witness), `guide.images` and item references in [field data](../src/data/fieldData.ts) | [ItemIcon and PhotoGrid](../src/components/ui.tsx) use wiki data from [the builder](../scripts/build_field_data.py). Row thumbnails are new. |
| Quests and traders | [Tasks](https://json.tarkov.dev/regular/tasks) `taskImageLink`; use the task’s trader ID to find [trader](https://json.tarkov.dev/regular/traders) `imageLink` | New paired images |
| Bosses | [Maps](https://json.tarkov.dev/regular/maps) `mobs` entries have `imagePortraitLink` and `imagePosterLink`. [Reshala](https://escapefromtarkov.fandom.com/wiki/Reshala) also has wiki art. | New portrait; prefer the published portrait link |
| Maps | The `maps` entries had no thumbnail field. [Map metadata](https://github.com/the-hideout/tarkov-dev/blob/main/src/data/maps.json) gives SVG and tile paths. [Customs](https://escapefromtarkov.fandom.com/wiki/Customs) has a separate banner. | Existing maps; new wiki banners |
| Keys and extracts | [Machinery key](https://escapefromtarkov.fandom.com/wiki/Machinery_key) and [Dorms V-Ex](https://escapefromtarkov.fandom.com/wiki/File:Dorms_V-Ex.png) show the location. | New detail photos; use item art for the key itself |

Use the URLs from the data. Do not assume that every record has art or that every image uses WebP.
The [SVG map project](https://github.com/the-hideout/tarkov-dev-svg-maps#%EF%B8%8F-license--use-restrictions) states CC BY-NC-SA 4.0 and prohibits use in cheating software.
Keep each map’s author and source. Do not apply that licence to other CDN files.

**Brand boundary (rule 18).** Keep game art out of the name, logo, header, app icon and tray icon.
Place it only next to the relevant raid content. State “Exfil is not affiliated with Battlestate Games.”
The [BSG rules](https://www.escapefromtarkov.com/legals/rules_of_the_game) also restrict website use. This separation does not grant permission.

Use one small credit line per source below each view. Link the detailed credits from the image viewer and Pop out.
Name the contributor, source, licence and changes where applicable. Keep the BSG copyright notice.
The [wiki notice](https://escapefromtarkov.fandom.com/api.php?action=query&meta=siteinfo&siprop=rightsinfo&format=json) says CC BY-NC-SA. Check individual file pages.
The wiki marks some game screenshots as copyrighted. Use the fallback if source rights remain unresolved for production.

### Image components

Sizes are CSS pixels. Square sizes give the length of one side. The phone column also applies to narrow windows.

| Slot | Desktop | Phone | What to show |
|---|---|---|---|
| Map chip | Full width, 3:1 | Two columns, 5:2 | Location banner. Put name and count below it. Fill the selected strip, not the photo. |
| Planner step | 96 × 54 | 64 × 36 | First relevant objective photo. Choose the door or landmark, not a duplicate map. |
| Pin detail | 16:9, 138 wide | Sheet, full width at 16:9 | Same photo and caption. Open the full view on request. |
| Quest | 128 × 72 and 40 square | 96 × 54 and 32 square | Task image first. Put the portrait beside the trader name. |
| Bring and Keys | 64 square | 56 square | One item per tile. Keep names visible. Show the door photo in details. |
| In raid and Pop out | 64 × 36 | 64 × 36 | One task or objective image per row. Omit the portrait. Keep the key beside the task. |
| Intel | 88 square; 88 × 50 | 72 square; 72 × 41 | Boss portrait and separate extract photo. Keep the chance beside the name. |
| Item card | 144 square | 96 square | Large item render beside verdict and prices. Keep the chart below. |
| Journal | Half width, 2:1 | Full width, 2:1 | Chapter location beside or above the title. Avoid revealing a later objective. |
| Profit | 40 square | 32 square | Show the output once. Keep the numeric columns aligned. |

### Loading and access

1. Reserve each slot before download with dimensions or `aspect-ratio`. Use `--photo-frame` and `--corner`. Keep labels outside the image on opaque surfaces.
2. Keep recognition photos and icons in full colour. Contain item art. Crop decorative banners only if the landmark remains visible. Mute decorative art only.
3. Load visible images first. Lazy-load later rows. Use thumbnails in lists. Fetch the full photo only when the viewer opens. Apply `no-referrer` to external images.
4. For missing art, show the step number or item initials on `--well`. For download errors, show grey Exfil tags in the same slot. Keep the task usable offline.
5. Describe useful visual details, for example “110 is painted to the right of the metal door.” Use empty alt text for decorative or repeated images.
6. Name the enlarge button. Open it with Enter or tap. Return focus on close. Repeat essential clues in the task text.

## Maps and data

Use `--map-land`, `--map-block`, `--map-road`, `--map-water` and `--map-park` for schematic terrain only.
Leave supplied tiles and SVG art intact. Put labels and outlined markers on opaque canvas. Use `--on-solid` for filled markers.
Show the same detail on focus and hover. Tap opens the detail sheet.

| Layer | Colour and second cue |
|---|---|
| Story | Numbered `--text` circle. Use a dashed panel with `--inactive` for locked and a `--complete` tick for done. Ring the active pin. |
| Trader quests and doors | Use `--on-solid` on a square `--text` pin for Q. Keep `--quest` teal in lists. Show a key glyph for doors. |
| Squad and route | Label `--self` and `--mate` with names and age. Use a dashed `--route` (`--text`) over a wider panel stroke. |
| Extracts | Use neutral pins with distinct letters for PMC, Scav, shared and transit. Add ! for a requirement and × for closed. |
| Spawn, BTR and callouts | Use a `--text` circle, `--info` bus and `--text` on panel for place names. |
| Boss and hazards | `--danger` boss label. Use solid danger for mines, short warning dashes for sniper zones and long warning dashes for artillery. Mark traps with ×. |
| Loot and documents | Use neutral symbols and type labels. Reserve orange and pink for player positions. Keep the type in the legend and detail. |

**Boss chance:** Show the exact percent or range. Below 50%, use `--text` on `--chance`.
When the upper bound reaches 50%, use `--on-solid` on `--chance-high`. This matches `IntelCards.tsx` and `IntelView.tsx`.
Show missing data as “Unknown”, never 0%.

**Price charts:** Use neutral `--chart-line-1` for the price. Show the signed percentage in blue (`--chart-up`) or red (`--chart-down`).
Inside `.profit__trend`, line 1 uses `--chart-gain` (teal). Line 2 shows value in blue. Line 3 shows cost in amber.
Keep the series names and values in the tooltip.
The area fades from 5% to zero. Use the opaque `--chart-label-halo` behind labels.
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
| avail | go for live labels, available counts and Start raid; selected for selection; text for pins and underlined links |
| avail-ink, locked, done | on-solid, inactive, complete |
| critical, critical-ink, caution, evidence | danger, on-solid, warning, proof |
| avail-soft | well with go for available counts; well with self or mate for squad ticks |
| locked-soft, done-soft, critical-soft, caution-soft, evidence-soft | well for all five; keep the state colour on the label |
| focus | info for the colour, or ring for the full outline |
| r-sm, r-md, r-lg, shadow | corner, round, badge, float |
| f-display, f-body, f-mono | display, body, mono |
| map-land, map-block, map-road, map-water, map-park | Keep each name. |
| chart-line-1 | Keep the name. Use text for prices and chart-gain inside `.profit__trend`. |
| Other chart-* names, including height and fonts | Keep each name. Keep the local legend variable `--key` and map scale `--inv`. |

The variable map alone cannot change literal colours. Make these selector changes in the same CSS pass:

1. Split `background: var(--ink)` from text. Use canvas for `.appbar` and `.raidbar`, panel for `.banner` and well for selected rows.
2. Replace cream and white labels on solid colours with `--on-solid`. Use `--text` for links and `--ring` for focus.
3. Give `.qzone` a neutral fill. Use the layer table for `.livepos`, hazards and extracts. Remove opacity from labels and locked rows.
4. Underline active tabs with `--selected`. Fill only the selected map label with `--selected` and `--on-solid`. Use `--tag-end` for chips.
5. Check the eight views at 1400 and 390 px in both themes. Check keyboard focus and Pop out separately.

CSS can switch the default theme. A saved user choice needs the same root attribute in the main window and Pop out.
New image slots need data and markup. Keep the preview assets out of the app bundle.

## Option A vs B

Appendices: [A · Smoke and tags](design-system/option-a.md) uses rounded panels and larger gaps. [B · Night ops](design-system/option-b.md) uses thin frames, condensed headings and small green signals.

| Where | A | B |
|---|---|---|
| Second monitor | Filled buttons and separate cards are easier to find from a distance. | Aligned numbers help you compare prices and timers. Fine dividers are harder to see from a distance. |
| Phone | More space separates adjacent tasks. | More rows fit above the fold. Keep the same 44 px touch targets. |
| Pop out beside the game | The panels separate the map from the list. | The near-black background emits less light. Small status labels need a closer look. |

Compare A in [dark](design-system/preview-dark.png) and [light](design-system/preview-light.png) with B in [dark](design-system/preview-b-dark.png) and [light](design-system/preview-b-light.png).
