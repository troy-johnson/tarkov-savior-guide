# Option B · Night ops / Field paper

[Compare with A](../design-system.md#option-a-vs-b) · [Night ops](preview-b-dark.png) · [Field paper](preview-b-light.png) · [Tokens](../../src/design/tokens-b.css)

Open [the preview](preview-b.html) locally. Select Dark or Light. The planner, In raid list and item card use the same sample data as A.

## Principles

1. **Use light as a signal.** The [logo](../../public/favicon.svg) puts green smoke behind two tags. Light the small indicator when the squad connects. Keep the rest of the screen still.
2. **Use one surface.** Draw a thin frame around each group. Mark opposite corners. Reserve filled surfaces for controls, floating details and text over maps.
3. **Give each player a column.** Keep each name in the same position. Read down to check one player or across to compare both.
4. **Make numbers easy to find.** Use equal-width digits for prices, timers and counts. Use short capital labels above mixed-case instructions.

## Palette

Night ops deepens the charcoal to a near-black olive. The signal uses the brightest green from the logo.
The offline state uses the light grey from the [tray icon](../../tray/icon/exfil-grey.svg).
Field paper uses the tag colour for the page and the logo charcoal for text.
Set `data-theme="light"` on `html` for Field paper. Night ops is the default.

| Surface | Night ops | Field paper | Use |
|---|---|---|---|
| `--canvas` | #0e1211 | #f2efe6 | Page, frames, map labels and chart |
| `--panel` | #171d1b | #e9e7dd | Input, menu and tooltip |
| `--well` | #242d29 | #ddddd1 | Hover, pressed row and disabled control |
| `--line` | #39443e | #b7baac | Decorative divider only |

### WCAG 2.2 AA

C, P and W mean canvas, panel and well. Each cell gives the ratio to 1.
Use only these text pairs. Use `--edge` for control boundaries, never for text.

| Foreground | Night hex | C | P | W | Paper hex | C | P | W |
|---|---|---:|---:|---:|---|---:|---:|---:|
| `--text` | #e6e5d9 | 14.89 | 13.50 | 11.18 | #1c1f1c | 14.47 | 13.42 | 12.15 |
| `--secondary` | #c0c6bb | 10.81 | 9.80 | 8.12 | #393e38 | 9.51 | 8.82 | 7.99 |
| `--quiet` | #a2aca4 | 8.06 | 7.31 | 6.05 | #525951 | 6.28 | 5.83 | 5.28 |
| `--go` | #83dea1 | 11.61 | 10.53 | 8.72 | #145332 | 7.90 | 7.32 | 6.63 |
| `--inactive` | #a0a69f | 7.59 | 6.88 | 5.70 | #545951 | 6.24 | 5.79 | 5.24 |
| `--complete` | #b8c79e | 10.51 | 9.53 | 7.89 | #465331 | 7.18 | 6.66 | 6.03 |
| `--danger` | #ff9385 | 8.77 | 7.95 | 6.59 | #932c23 | 6.96 | 6.45 | 5.84 |
| `--warning` | #e8bf79 | 10.92 | 9.90 | 8.20 | #704602 | 7.12 | 6.60 | 5.98 |
| `--info` | #9bc6de | 10.35 | 9.39 | 7.78 | #224e69 | 7.73 | 7.17 | 6.49 |
| `--proof` | #c7b0df | 9.61 | 8.72 | 7.22 | #603d79 | 7.48 | 6.94 | 6.28 |
| `--quest` | #78c6bc | 9.52 | 8.63 | 7.15 | #07564f | 7.45 | 6.91 | 6.25 |
| `--self` | #eca56a | 9.12 | 8.27 | 6.85 | #863b10 | 6.90 | 6.40 | 5.79 |
| `--mate` | #e99dbb | 8.99 | 8.15 | 6.75 | #882549 | 7.59 | 7.04 | 6.37 |
| `--edge` | #7e8b80 | 5.29 | 4.80 | 3.97 | #697064 | 4.45 | 4.13 | 3.74 |

For a filled control, `--on-solid` equals `--canvas` in both themes. Read the C column in reverse.
For example, the tick on `--complete` gives 10.51:1 and 7.18:1. Keep labels opaque. Never place text directly on map art.

I used [WCAG relative luminance](https://www.w3.org/TR/WCAG22/#dfn-relative-luminance) and divided `(lighter + 0.05)` by `(darker + 0.05)`.
All 78 text pairs passed 4.5:1 before rounding. The minimum is 5.24:1 for inactive text on the light well.
Control boundaries reach 3.74:1 and focus reaches 6.49:1 or more. Both pass 3:1.
This checks the proposed colours only.

## Type and geometry

| Token | Face and weight | Size / line in px | Use |
|---|---|---|---|
| `--title` | Barlow Condensed 700 | 36 / 38 | Name or page |
| `--heading` | Barlow Condensed 700 | 26 / 28 | Map or item |
| `--subhead` | Barlow Condensed 600 | 20 / 24 | Group |
| `--copy` | Barlow 400 | 16 / 22 | Task text, 17 px bold for a raid objective |
| `--detail` | Barlow 500 | 14 / 18 | Table heading and hint |
| `--caption` | IBM Plex Mono 500 | 12 / 16 | Short labels, 13 / 18 for player names and keys |
| `--amount` | IBM Plex Mono 500 | 15 / 20 | Tabular counts, prices and timers |

- Use `--tracking` (0.09 em) for short capital labels. Keep tasks in sentence case. Allow names to wrap.
- Use `--space-1/2/3/4/6` for 4, 8, 12, 16 and 24 px. Use 12 px between controls and 16 px inside frames.
- Use `--corner` (2 px) for controls, `--round` (3 px) for nested details and `--badge` (4 px) for sheets.
- Use `--tag-end` (2 / 14 / 14 / 2 px) only for status tags. The ring represents the hole in a dog tag.
- Use `--divider` for 1 px frames and `--boundary` for interactive edges. Use `--float` only under a floating panel.
- Apply `--ring` outside controls with `--offset` (3 px). Leave the gap clear. Keep the entire ring visible when scrolling.
- Change text immediately. Fade the indicator glow with `--fade` (110 ms). Reduced motion sets it to zero. Never pulse the signal.

## Components

Keep a 44 px target (`--control`) around small marks. Use `--well` on hover and an inset `--edge` on press.
Use `--inactive` on well for disabled controls. Explain the reason in text.

| Part | Rest | State change |
|---|---|---|
| App bar | Logo, condensed page names and run counts on canvas | Underline the current page in `--text`. Show the menu and current page on phones. |
| Button | Outline in `--edge` with `--text` | Give Start raid a thicker left edge and `--go` arrow. Use `--danger` for confirmation. |
| Status tag | Outline and empty hole in `--inactive` for offline | Fill the hole in `--go` for connected or available. Use `--warning` for connecting and `--danger` for failure. |
| Warnings | Use `--warning` for caution and keys. Mark major evidence with `--proof`. | Spell out “Point of no return” in `--danger`. Keep the confirmation. |
| Card | Thin frame with corner marks on canvas | Use `--edge` and a chevron when open. Float the detail on `--panel` above the map. |
| Rail tabs | Use `--secondary` and an aligned count | Underline the current tab in `--text`. Keep the underline when focus moves. |
| Squad ticks | Use a column for each player and a thin separator | Show an open circle in `--go`, a tick in `--complete` or a dash and “Locked” in `--inactive`. Strike out excluded branches. |
| Toggle | Square knob on the left with `--edge` | Move the knob right and use `--go` for on. Keep the label visible. |
| Input | Use `--text` on panel with a visible label | Show the focus ring. Pair a `--danger` edge with an error message. |
| Table | Use hairlines and right-aligned `--amount` values | Add an arrow for sort order. Show signed gains in `--complete` and losses in `--danger`. Stack columns on phones. |
| Pop out | Put the map name, mode, timer, sync and return action on canvas | In narrow windows, keep the map above the list at 46:54. Scroll tasks independently. Label stale status offline. |

## Map and charts

Use these fills for the schematic map. Keep supplied map art intact.

| Token | Night ops | Field paper |
|---|---|---|
| `--map-land` | #1a2220 | #d8d9cc |
| `--map-block` | #4a534b | #a7ac9e |
| `--map-road` | #6a736b | #fbfaf3 |
| `--map-water` | #21383f | #adc5c7 |
| `--map-park` | #303e30 | #bdc9ae |

- Put numbered `--go` circles and square `--quest` Q pins on opaque canvas discs. Use a dashed inactive edge for locked pins and a tick for done.
- Show the same details on focus and hover. Open a sheet on tap. Ring the active pin.
- Label `--self` and `--mate` with names and ages. Draw `--route` as dashes over a wider panel stroke.
- Use letters for extracts: PMC `--go`, Scav `--warning`, shared `--quest` and transit `--proof`. Add ! for a requirement and × for closed.
- Keep the [layer assignments from A](../design-system.md#maps-and-data) for hazards, doors, spawn, BTR, loot and documents. Use B’s values for each role.
- Show the exact boss chance or range in `--text` on `--chance`. At an upper bound of 50% or more, use `--on-solid` on `--chance-high`. Show “Unknown” for missing data.

| Recharts token | Series | Night ops | Field paper |
|---|---|---|---|
| `--chart-line-1` | Price or gain | #e6e5d9 | #1c1f1c |
| `--chart-line-2` | Value | #9bc6de | #224e69 |
| `--chart-line-3` | Cost | #e8bf79 | #704602 |
| `--chart-high`, `--chart-up` | High or gain | #b8c79e | #465331 |
| `--chart-low`, `--chart-down` | Low or loss | #ff9385 | #932c23 |

Keep the price line neutral so green still means go. Fade the area from 5% to zero.
Use `--chart-label-halo` behind labels and `--chart-axis-text` outside the plot.
Name each series in the tooltip. Keep the zero line visible. Show one dot for one value and a message for missing data.

## CSS migration

Import `./design/tokens-b.css` alone at the start of `src/styles.css` when adopting B.
Remove the old root tokens, chart block and mobile chart override. The table omits `--`. Names correspond in order.

| Old | New |
|---|---|
| paper, paper-2, card | canvas, well, canvas for frames or panel for floating cards |
| ink, ink-2, ink-3 | text, secondary, quiet |
| rule, rule-strong | line, edge |
| avail, avail-ink, locked, done | go, on-solid, inactive, complete |
| critical, critical-ink, caution, evidence | danger, on-solid, warning, proof |
| avail-soft, locked-soft, done-soft, critical-soft, caution-soft, evidence-soft | canvas for all six; put the state colour on the edge and text |
| focus | info for colour or ring for the full outline |
| r-sm, r-md, r-lg, shadow | corner, round, badge, float |
| f-display, f-body, f-mono | display, body, mono |
| map-land, map-block, map-road, map-water, map-park | Keep each name. |
| All chart-* names, including height and fonts | Keep each name. Keep local `--key` and map scale `--inv`. |

Replace `background: var(--ink)` on bars with canvas. Remove the filled backgrounds on `.card`, `.railtabs button.on` and `.tab[aria-current]`.
Use `--tag-end` for `.chip` and `.livechip`. Replace literal white pin labels and blue highlights with the roles above.
Keep text opaque. Check both themes at 1400 and 390 px, including focus and Pop out. Apply the same root theme in both windows.
