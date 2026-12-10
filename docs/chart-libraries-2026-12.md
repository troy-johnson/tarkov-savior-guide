# Chart libraries for the price-trend charts (2026-12-09)

Research date: 2026-12-09. Question: should `src/components/PriceChart.tsx` (hand-written SVG, no library) change to a chart library?
Method: npm registry metadata (`curl https://registry.npmjs.org/<pkg>`), GitHub API (`gh api repos/<owner>/<repo>` and
`/releases/latest`), installed type definitions, Context7 docs, and official licence files. Bundle sizes are my own builds (see §2).
Theming is judged on how far you can theme the chart, not on how close the defaults are to the current look. The owner will probably change the theme.

## 0. Use case and the current chart

- **Charts:** daily price trends, 1 to 12 weeks (7 to 84 points), 1 to 3 lines (flea price; or craft profit, sell value, input cost).
- **Where:** item cards (Items tab), craft rows (Profit tab); desktop, a 390 px phone, maybe a Document Picture-in-Picture window.
- **Needs:** hover and touch tooltip with crosshair, area fill, responsive width, dates on x, rouble labels, negative values, themable.
- **Nice to have:** zoom and pan, markers (high, low, today).
- **Today:** `PriceChart.tsx` is 76 lines. It draws an SVG `viewBox` (so the width is responsive), 3 y labels, the first and last date,
  a zero line when the range crosses 0, a cursor line, and a text tooltip under the chart. All colours come from CSS classes
  (`pchart__line`, `pchart__grid`, `pchart__axis`, `pchart__cursor`). It has no area fill and no markers. It uses `onPointerMove`,
  so a touch drag moves the cursor, but a tap shows nothing until the finger moves. Measured added cost: 0.7 KB gzip (with an area fill added).

## 1. Comparison table

"Added gzip" = gzip -9 size of all JS that the page loads at start, minus the no-chart baseline (67.7 KB). "React 19 OK" = from `peerDependencies`.
"Theming" ratings: **A** = every part themable from CSS variables, changes at run time with no remount, ships themes;
**B** = every part themable from code, run-time change without remount, theme API or shipped themes; **C** = themable from code, but
a theme change rebuilds the chart, or there is no theme API; CSS variables must be read with `getComputedStyle` for canvas libraries.

| Library | Version | Licence | Last release | Renderer | React 19 OK | Added gzip KB | Tooltip / crosshair | Touch | Zoom | Theming | Notes |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Hand-written SVG (today) | – | – | – | SVG | yes | 0.7 | own text tip, cursor line | pointer events (drag) | no | **A** – CSS classes already; any change is ours | No markers or fill today |
| TradingView Lightweight Charts | 5.4.0 | Apache-2.0 + NOTICE | 2026-12-09 | canvas | no React dep | 54.9 | crosshair + axis labels built in; tooltip box is your DOM via `subscribeCrosshairMove` | yes (built-in pan, pinch) | yes, built-in pan and zoom | **B−** – `chart.applyOptions({ layout: { background, textColor, fontFamily }, grid, crosshair })` at run time, no remount; canvas, so read CSS variables in JS; no shipped themes | Attribution link required (§3). `BaselineSeries` (above/below 0) and `createSeriesMarkers` exist in v5 typings |
| uPlot (+ uplot-react 1.2.4) | 1.6.32 | MIT | 2025-03-14 (repo push 2026-12-09) | canvas | uplot-react `>=16.8.6` | 25.1 (+0.7 CSS) | cursor + live legend; tooltip box is a plugin you write | partial (cursor follows touch; no pinch) | drag-to-zoom x built in | **C** – axis/grid/series colours and fonts in options; legend is CSS; uplot-react destroys and recreates the chart when any non-size option changes (`optionsUpdateState` → `'create'`); no theme API | Smallest library; needs own ResizeObserver |
| visx (`@visx/xychart`) | 4.0.0 | MIT | 2026-06-11 | SVG | `^18 \|\| ^19` | 38.3 | `Tooltip` with `showVerticalCrosshair`, `snapTooltipToDatumX` | yes (pointer events) | no (build with `@visx/zoom`) | **B** – `theme` prop on `XYChart`, `buildChartTheme`, ships `lightTheme` and `darkTheme`; change the prop at run time; SVG/DOM so CSS works on parts | Needs `@react-spring/web` peer. Last push 2026-06-22 |
| Chart.js + react-chartjs-2 6.0.0 | 4.6.3 | MIT | 2026-12-06 | canvas | wrapper `^16.8…^19` | 56.8 | tooltip `mode: 'index'`; no vertical crosshair line without a plugin | yes | via chartjs-plugin-zoom 3.0.2 (not measured) | **B−** – `Chart.defaults.color`, `.font`, `.borderColor` plus per-chart options; react-chartjs-2 updates options in place (`redraw = false` default); canvas, so read CSS variables in JS; no shipped themes | Time axis needs a date adapter; I used category labels instead |
| Apache ECharts (+ echarts-for-react 3.1.0) | 6.1.0 | Apache-2.0 | 2026-05-19 | canvas or SVG | wrapper `>=16` | 178.1 (tree-shaken core, SVG renderer) | `tooltip.trigger: 'axis'`, `axisPointer` | yes | `dataZoom` built in (wheel, pinch, slider) | **B** – `registerTheme`, ships a dark theme, `chart.setTheme()` in v6 typings repaints in place; but echarts-for-react disposes and re-inits on a `theme` prop change (lib/core.js) | Largest free option that tree-shakes well |
| Nivo (`@nivo/line`) | 0.99.0 | MIT | 2025-05-23 (push 2026-07-21) | SVG (canvas variant exists) | `^16.14…^19` | 107.0 | `enableSlices="x"` gives crosshair + tooltip | yes | no | **B** – `theme` prop with `background`, `axis`, `grid`, `crosshair`, `tooltip` (from `@nivo/theming` types); change at run time | Slow release pace |
| Victory | 38.1.1 | MIT | 2026-11-20 | SVG | `>=18` | 90.9 | `VictoryVoronoiContainer` + `VictoryTooltip`; cursor line needs `VictoryCursorContainer` | yes | `VictoryZoomContainer` | **B** – `theme` prop; ships `material`, `grayscale`, `clean` themes; style objects per part | GitHub licence shows NOASSERTION; the file is MIT (Nearform) |
| Observable Plot | 0.6.19 | ISC | 2026-11-05 | SVG | no React dep | 92.7 | `Plot.tip` + `Plot.pointerX` + `ruleX` | yes (pointer) | no | **C** – `style`, `className`, colours per mark; a theme change re-runs `Plot.plot` and replaces the SVG; no theme API | Imperative; needs own ResizeObserver |
| MUI X Charts (`LineChart`) | 9.19.0 | MIT (zoom in paid `@mui/x-charts-pro`) | 2026-12-03 | SVG | `^17…^19` | 144.3 | axis tooltip, `axisHighlight` | yes | Pro only (paid) | **A−** – uses the MUI theme (`ThemeProvider`, `colorSchemes` light/dark, CSS variables mode), `sx` and slot classes; `colors` can be a function of light/dark mode | Pulls `@mui/material` + Emotion as peers |
| ApexCharts (+ react-apexcharts 2.2.1) | 8.10.0 | Community licence (free under US$2M revenue) | 2026-11-30 | SVG | wrapper `>=16.8` | 292.9 | shared tooltip + x crosshair | yes | built-in toolbar zoom | **B** – `theme.mode: 'light' \| 'dark'`, `theme.palette`, `chart.foreColor`, `fontFamily`; wrapper calls `updateOptions` on prop change; tooltip has CSS classes | Not open source any more (§3) |
| Unovis (`@unovis/react`) | 1.8.1 | Apache-2.0 | 2026-11-10 | SVG | `>=16.8 … ^19` | 54.3 (start); 188.6 incl. a lazy MapLibre worker | `VisCrosshair` + `VisTooltip` | yes | no built-in zoom found | **A** – every component reads `--vis-*` CSS variables (axis, grid, area, line, crosshair, tooltip, font); dark theme by `body.theme-dark` with `--vis-dark-*`; CSS-only switch | 61 dependencies in `@unovis/ts` |
| Highcharts (+ `@highcharts/react` 5.5.0) | 13.1.1 | Proprietary; free personal-use EULA | npm 2026-09-20 (no GitHub release) | SVG | wrapper `>=18` | 111.7 (start); 334.3 incl. 100 lazy chunks | tooltip + `xAxis.crosshair` | yes | built in | **A** – `styledMode` with 195 `--highcharts-*` CSS variables in `css/highcharts.css`, `light-dark()` dual mode; ships themes (`adaptive`, `dark-unica`, `grid-light`, `high-contrast`, …); `chart.update()` at run time | Strongest accessibility module; licence risk (§3) |
| AG Charts Community (+ ag-charts-react) | 15.0.0 | MIT (Enterprise paid) | 2026-12-09 | canvas | `^18 \|\| ^19` | 369.3 | tooltip yes; crosshair is Enterprise only (no `CrosshairModule` in community exports) | yes | Enterprise only | **B** – `theme` option: 16 base themes (light/dark pairs), `params` (`backgroundColor`, `foregroundColor`, `accentColor`, `fontFamily`), palette, overrides; update by new options | Largest bundle measured |
| Recharts | 3.11.3 | MIT | 2026-11-29 | SVG | `^16.8…^19` | 120.2 | `Tooltip` with cursor line | yes | `Brush` only (no wheel/pinch) | **A** – since 3.11: `RechartsThemeProvider`, `lightTheme`, `darkTheme`, `autoTheme` (CSS `light-dark()`, switches with `color-scheme`, no re-render); theme colours accept `var()` (Context7: `src/theme/autoTheme.ts`) | Most used React chart library; 505 open issues |

Activity (GitHub API, 2026-12-09): stars / open issues / last push. Lightweight Charts 18.2k / 118 / 12-09. uPlot 10.7k / 137 / 12-09.
Recharts 27.9k / 505 / 12-09. visx 21.1k / 170 / 06-22. Chart.js 67.9k / 512 / 12-06. ECharts 67.9k / 1485 / 12-09. Nivo 14.2k / 76 / 07-21.
Victory 11.3k / 94 / 12-08. Plot 5.5k / 359 / 12-05. MUI X 5.9k / 1227 / 12-09. ApexCharts 15.2k / 264 / 12-08. Unovis 2.9k / 104 / 12-08.
Highcharts 12.5k / 755 / 12-09. AG Charts 0.5k / 54 / 12-09. No repo is archived. All packages ship their own TypeScript types.

## 2. How I measured the bundle cost

- One Vite 7.3.8 + React 19.3.1 + TypeScript 5.9 project in `$TMPDIR/opencode/charts/`, with one entry file per library in `src/libs/`.
  A `@chart` alias in `vite.config.ts` picks the file from `LIB=<name>`. `main.tsx` renders the chart in `<StrictMode>`.
- Each entry draws one 28-day line with an area fill and a tooltip (plus a crosshair where the library has one), with rouble y labels and
  date x labels, from the documented API. Tree-shakable imports where the library offers them: ECharts `echarts/core` + `LineChart` +
  `GridComponent` + `TooltipComponent` + `SVGRenderer`; Chart.js registers only the controllers it needs; AG Charts registers
  `AreaSeriesModule`, `TimeAxisModule`, `NumberAxisModule`; `@mui/x-charts/LineChart`.
- `tsc --noEmit` passed for all entries. Then `vite build` per library, and gzip -9 (Node `zlib`) of the JS in `dist/<lib>/assets`.
- For Highcharts and Unovis the build has lazy chunks. I counted only the JS that `index.html` loads at start, and give the total too.
- Baseline (React + react-dom + the page): 217.6 KB minified, 67.7 KB gzip.

## 3. Licences and attribution

- **Lightweight Charts:** Apache-2.0 with a NOTICE file ("TradingView Lightweight Charts™ Copyright (с) 2025 TradingView, Inc.
  https://www.tradingview.com/"). The README says: "You shall add the 'attribution notice' from the NOTICE file and a link to
  <https://www.tradingview.com/> to the page of your website…". The `attributionLogo` chart option (in v5 typings) "will satisfy the link requirement".
  Source: https://github.com/tradingview/lightweight-charts (README, NOTICE).
- **Highcharts:** the EULA 1.0 (20 January 2026) grants a free Personal Use licence to "natural persons for strictly non-professional purposes",
  including "personal websites/webapps without an income stream". It prohibits a "monetized blog … or any platform from which the Licensee
  derives direct or indirect revenue", and "use in the operations of a … non-profit organization". So this site qualifies only while it has no ads,
  donations, or sponsorship. The licence is "revocable". Source: https://shop.highcharts.com/license-eula-1.0.pdf
- **ApexCharts:** dual licence since v4. The Community Licence is free for individuals and organisations under US$2M revenue, "with attribution"
  for shared modifications. Source: `LICENSE.md` in apexcharts/apexcharts.js.
- **MUI X:** `@mui/x-charts` is MIT; zoom and pan are in `@mui/x-charts-pro` (licence "SEE LICENSE IN LICENSE", paid).
- **AG Charts:** community package MIT; crosshair and zoom need the paid Enterprise package.
- All others: MIT, ISC, or Apache-2.0, with no attribution on the page.

## 4. Recommendation

- **Stay hand-written for now.** The need is small: 7 to 84 points, 1 to 3 lines. The current chart costs 0.7 KB and is already fully themable by CSS.
  Add the missing parts by hand: an area `<polygon>`, a tap handler (`onPointerDown`) for touch, and high/low/today dots. That is less work than adopting a library.
- **Top library pick, if zoom and pan become a need: TradingView Lightweight Charts.** It is made for daily price series. It has crosshair, touch pan,
  pinch zoom, `priceFormatter` for ₽, `BaselineSeries` for profit above and below 0, and `createSeriesMarkers` for high/low/today. Cost: 54.9 KB.
  Theme changes need no remount (`applyOptions`). It is canvas, so read the CSS variables with `getComputedStyle` and apply them on a theme switch.
- **Runner-up: visx `@visx/xychart`.** It is SVG and React-native, and costs 38.3 KB. It has a real theme API (`buildChartTheme`, `lightTheme`, `darkTheme`)
  that changes by prop. It has no built-in zoom. Its last release was 2026-06-11.
- **If theming from CSS variables matters most:** Recharts 3.11 (`autoTheme`, `var()` colours, 120.2 KB) or Unovis (`--vis-*` variables, 54.3 KB) are the best fits.

Risks:
- Lightweight Charts needs the TradingView attribution link on the page, and its canvas has no text alternative: keep our own `aria-label` and text summary.
- Canvas libraries (Lightweight Charts, uPlot, Chart.js, AG Charts) do not read CSS variables. A theme switch must re-read them in JS.
- Document Picture-in-Picture: the chart lives in a second `document`. Libraries that attach tooltips or listeners to the main `document.body`
  or `window` (for example portal tooltips, Unovis `body.theme-dark`) can break there. Test the chosen library in the PiP window first.
- Bundle growth: every library except uPlot adds more than the whole chart code today. Load the chart with `React.lazy` if one is adopted.
- Highcharts free use ends if the site ever earns money. ApexCharts is no longer open source.

## 5. Not verified

- I did not run any chart in a browser. Touch, crosshair, and PiP behaviour come from docs and typings, not from tests.
- I did not check whether Nivo, Victory, Observable Plot, ECharts, or AG Charts accept `var(--x)` colour strings. Recharts states it; Unovis and Highcharts use CSS variables natively.
- I did not confirm that Highcharts loads none of its 100 lazy chunks for an area chart. If it does, its cost is higher than 111.7 KB.
- Accessibility was not tested. Highcharts has an accessibility module; canvas libraries need our own text alternative.
- chartjs-plugin-zoom and the Chart.js date adapter were not in the measured Chart.js build.
