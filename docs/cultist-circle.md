# Cultist Circle: research notes (2026-12-10)

Sources read on 2026-12-10:

- EFT Wiki, page "Hideout", revision 369934 (2026-12-07), section "Cultist Circle", the Cultist Circle module table,
  and the tables "Unique Sacrifices" and "Repeatable Sacrifices":
  https://escapefromtarkov.fandom.com/wiki/Hideout#Cultist_Circle (read with `api.php?action=parse&page=Hideout`).
  The page "Cultist Circle" is a redirect to this page. Wiki text is CC BY-NC-SA 3.0; the app shows the attribution.
- EFT Wiki revision history of the same section (27 different versions, 2024-08-21 to 2026-12-07).
- EFT Wiki, page "Sacred Amulet".
- json.tarkov.dev `regular/hideout` (station `cultist-circle`, area type 27) and `<mode>/items` (`basePrice`).
- tarkov-data-manager source (`src/tarkov-data-manager/jobs/update-item-cache.mjs`, commit 867f8d7), for what
  `basePrice` means.

## What the sources say

| Rule | Source |
| --- | --- |
| Up to 5 items, in a 9×6 grid. | Wiki, section text and module table |
| The game adds up the **base values** (₽) of the items. | Wiki, since revision 294327 (2024-10-22) |
| Sum ≥ 350,001 ₽: higher chance of rare, high-value items; the ritual takes **14 h**. | Wiki |
| Sum ≥ 400,000 ₽: **25%** chance of items for active quests and unfinished hideout modules; then the ritual takes **6 h**, otherwise **14 h**. | Wiki |
| The Sacred Amulet in the amulet slot adds 15% to the value; each sacrifice uses 1 of its 7 uses. The Hideout Management skill adds more to the amulet bonus (no number given). | Wiki, Hideout and Sacred Amulet |
| Build: level 1 Security, 1 WI-FI Camera, and FIR: 1 PAID AntiRoach spray, 5 Light bulbs, 3 Cans of white salt, 1 SurvL Survivor Lighter, 1 Construction measuring tape. "The Unheard" edition owners get it without these. Build time 1 h (tarkov.dev `constructionTime` 3600 s; the wiki table says 6 hours). | Wiki module table, tarkov.dev hideout |
| Some items start a **special ritual** with a fixed outcome (for example LEDX → TerraGroup "Blue Folders" materials, 11 h 6 min; Secure container Kappa → Kappa (Desecrated), 1 h 6 min; Lightkeeper figurine → Sacred Amulet). Most work once; a few repeat (bitcoin halves, Mazoni golden dumbbell, Gamma (Loui Peeton), PMC Origins figurine, 5 Ref figurines). | Wiki tables |

tarkov.dev `basePrice` is the game's base value: the `credits` table, with the handbook price as a fallback, plus
the base value of built-in armor plates (`setBaseValue` in tarkov-data-manager). The app uses it as the circle's base
value.

## How the app uses this

- Targets: 400,000 ₽ and 350,001 ₽ (`TARGETS` in `src/lib/circle.ts`).
- Slots: 5. Grid: 9×6. The search checks that each item fits the grid and that the total cell count is 54 or less.
  It does not check shapes.
- The amulet switch divides the target by 1.15. The Hideout Management bonus is not counted.
- Items with a special ritual (60 item IDs from the two wiki tables, `scripts/build_circle.py`) are left out of the
  automatic combination unless the user allows them. The builder shows a warning for them.
- Cost: the cheaper of the flea 24 h average and the cheapest trader cash price. A flea price counts only when the
  item had offers in the last 24 h and at least 3 offers at the last scan, because one odd offer (for example 111 ₽)
  made bad picks. The "No flea market" switch uses trader prices only (Season 2 starts with no flea).

## What is not clear

- **Lower tiers.** The wiki has never listed timers or rules for sums below 350,001 ₽ (checked all 27 versions of the
  section). Community sites list more tiers; this app shows none, because no primary source confirms them.
- **Found in raid.** Sacrificed items do not need to be found in raid (the owner confirmed this from play, 2026-12-11).
  The module build items must be FIR.
- **Items that cannot be sacrificed.** The wiki has no list. Quest items cannot leave the quest stash, so the data
  leaves them out. The wiki lists no other block.
- **Special rituals and other items.** The wiki does not say what happens when a ritual item is in the circle with
  other items, or how a "once only" item counts after its ritual is done.
- **Base value.** One wiki edit (2025-06-28) said that the base value is the Fence sell price. A later edit removed
  it. The app uses tarkov.dev `basePrice`. Nobody has checked a sum in game in this project.
- **Build time.** The wiki says 6 hours and tarkov.dev says 1 hour.
- "Secure container Gamma (The Unheard Edition)" has no matching tarkov.dev name; that ritual is not flagged.
