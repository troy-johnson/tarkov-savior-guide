# Story endings: where the paths split (research of 2026-12-09)

This note supports the "target ending" feature. Each player picks Savior, Fallen, Debtor, or Survivor, and the app
shows the steps of that path in The Ticket (`endings` field in `src/data/quests.json`, logic in `src/lib/endings.ts`).

## Sources

Text from the Escape from Tarkov Wiki is CC BY-NC-SA 3.0 (non-commercial, share alike). The step text in the app
paraphrases these pages. I read the raw wikitext through the MediaWiki API
(`api.php?action=parse&page=<title>&prop=wikitext`).

| Key | Page | Revision |
|---|---|---|
| [T] | https://escapefromtarkov.fandom.com/wiki/The_Ticket (objective list) | 369861, 2026-12-06 |
| [E] | https://escapefromtarkov.fandom.com/wiki/Endings (rewards, short texts) | 368767, 2026-11-24 |
| [GS] | https://escapefromtarkov.fandom.com/wiki/Template:The_Ticket_Section_Savior_Guide | 369894, 2026-12-06 |
| [GF] | https://escapefromtarkov.fandom.com/wiki/Template:The_Ticket_Section_Fallen_Guide | 369893, 2026-12-06 |
| [GD] | https://escapefromtarkov.fandom.com/wiki/Template:The_Ticket_Section_Debtor_Guide | 369892, 2026-12-06 |
| [GV] | https://escapefromtarkov.fandom.com/wiki/Template:The_Ticket_Section_Survivor_Guide | 369895, 2026-12-06 |
| [FC] | https://escapefromtarkov.fandom.com/wiki/File:The_Ticket_Flowchart_by_Callsign_Smokey.png (community flowchart, version 1.7.6, "best guess", last edited 2026-10-12) | file of 2026-11-30 |

I also checked szepiz/tarkov-quest-data (https://github.com/szepiz/tarkov-quest-data). Its CC0 part
(`api/firstparty/story-marks.json`) has map pins for only 5 objectives of The Ticket, none of them on the Fallen,
Debtor, or Survivor paths. Its chapter text (`mapdata/story.json`) comes from tarkov-data-overlay and is not CC0, so I
used it only as a cross-check of the objective list. It lists the same branch sections as [T].

## Shared steps (all four endings)

- The Ticket start: Intelligence Center level 1, talk to Kerman, wait, talk to Prapor, talk to Kerman. [T]
- If you gave the armored case to Prapor in Falling Skies: the Lighthouse camp, Lightkeeper access, 3 Blue Folders,
  the yellow flare at ULTRA, 15 kills on Interchange, and Lightkeeper returns the case. All four guides have this
  block. [T] [GS] [GF] [GD] [GV]
- Open the case: ask Mechanic, the Experimental signal jammer from The Lab, the Workbench craft, read the RFID card
  manual, contact Kerman. [T] [GV]
- The final raid: arrive at the Terminal entrance path, use the access item at the intercom between 21:00 and 06:00,
  access the port Terminal, pass the security check, escape (Zubr Boat). [T, "Identical for all endings"]
- Access item per ending: Savior, Reprogrammed RFID keycard with Mr. Kerman's hash codes plus the Secure container
  Alpha-1; Debtor, RFID keycard with unknown name; Survivor, Prapor's letter for the port checkpoint (the intercom call
  button); Fallen, Reprogrammed RFID keycard with Prapor's hash codes. [T, Terminal Guide]
- The other nine chapters are the same for every ending. No wiki page names a choice outside The Ticket and the
  Falling Skies case that changes the ending. [T] [E]

## Where the paths split

1. **Contact Mr. Kerman** (after the RFID card manual). Accept: Savior, Debtor, Fallen. Refuse: Survivor. Point of no
   return. [T] [GS] [GV]
2. **Talk to Mr. Kerman** (after the first intercom swipe with the Activated Kruglov's RFID keycard). Agree to find dirt
   on TerraGroup: Savior, Debtor. Say no: Fallen. Point of no return. [T] [GS] [GF]
3. **Deliver major evidence** (Intelligence Center level 3). After 2 major evidence, Kerman asks whether you continue.
   Continue to 8 of 9: Savior. Refuse: Debtor. Point of no return. [GD] [T, Debtor section title]

The Falling Skies case choice does not pick an ending. It changes the Survivor price and adds Prapor's tasks to
Survivor and Fallen (below). [T] [GF] [GV]

## Savior

- Path: accept, agree, Intelligence Center level 3, 8 of 9 major evidence, negotiate and confirm, Fence's assignments
  (Fence 4.0, two co-op extracts or the PvE kills, BTR Driver 0.4), Solar Power level 1, the keycard craft. [T] [GS]
- The data was already in the app; see `docs/quest-research-2026-12.md`.
- Rewards: +320,000 EXP, $200,000 ($40,000 in PvE), cases, weapons, ammo. [E]

## Fallen

- Accept Kerman's offer, then say no to finding dirt. Achievement "Enough of Your Games!". [GF]
- Ask the traders how to leave Tarkov: talk to Prapor. [T] [GF]
- Only if you kept the case: Prapor's tasks. Hand over 50 military or advanced electronics (any mix of 12 listed items,
  not FIR), a Secure container Theta, Epsilon or Kappa, and 40 armor or weapon repair kits (not FIR; the wiki says full
  durability is not needed). [T] [GF]
- Hand over the Case with dangerous cargo (FIR, room RB-PKPTS on Reserve, RB-PKPTS key). [T] [GF]
- Report to Prapor. Hand over $1,000,000 (achievement "Will It Blow?"). Wait 18-24 hours. Collect the updated hash
  codes (unlocks the Reprogrammed RFID keycard with Prapor's hash codes craft, Intelligence Center level 1). Solar Power
  level 1. [T] [GF]
- Rewards: +272,000 EXP, 10,000,000 RUB (3,000,000 in PvE), 1 Money case. [E]

## Debtor

- Accept, agree, Intelligence Center level 3, hand in 2 major evidence, then refuse to hand in more. Achievement
  "U-Turn"; unlocks the quest "To the Light - Getting Acquainted". One major evidence (Ms. A. transcript) needs no
  chapter. [GD]
- Ask every trader how to leave Tarkov, Lightkeeper last (unlocks the Military flash drive with topographic intel craft,
  Intelligence Center level 1). [GD]
- The craft needs a Military flash drive and 5 FIR topographic intel maps: Lighthouse (chalets), Woods (black SUVs),
  Customs (Company director's room key), Ground Zero (TerraGroup science office key), Factory (TerraGroup storage room
  keycard). Hand the flash drive to Lightkeeper. [T] [GD]
- Eliminate 30 PMCs on Woods. Hand over 100 PMC dogtags to Lightkeeper (not FIR, all at once). [T] [GD]
- Six FIR Sacred Amulets from marked rooms: Customs dorm 314; Streets abandoned factory and mysterious room; Reserve
  RB-VO, RB-PKPM, RB-BK. Stash each in Lightkeeper's stash room on Lighthouse (2nd floor, Lighthouse island stash
  key). [T] [GD]
- Report to Lightkeeper: RFID keycard with unknown name. Lightkeeper sells more for 1 Blue Folders, once per raid. [GD] [T]
- Rewards: +224,000 EXP, 120,000 EUR (30,000 in PvE), cases, weapons, ammo. [E]

## Survivor

- Refuse Kerman's offer. [GV] [T]
- Arrive at the Terminal entrance path and swipe the keycard at the intercom; it is refused. Talk to Prapor
  (achievement "Easy Way"). [T] [GV] [FC]
- Hand over 300,000,000 RUB if you gave the case to Prapor, or 500,000,000 RUB if you kept it. [T] [GV]
- Only if you kept the case: Prapor's tasks, in order, within 72 hours: the 4 TerraGroup evidence folders from The Lab
  saved to an SSD (Intelligence Center level 1 craft), 50 kills on Streets of Tarkov, 4 PMC kills in one raid. In time:
  achievement "I am Speed". Late: hand over a Secure container Kappa. [T] [GV] [FC]
- Report to Prapor: Prapor's letter for the port checkpoint. Prapor sells more for 5,000,000 RUB, 2 per reset. [GV] [T]
- Rewards: +192,000 EXP. [E]

## How the app models it

- `endings` on a step lists the endings whose path has it; no field means all endings. A step that is not on a
  player's target path does not apply to that player, so it counts as satisfied for later steps.
- The Terminal steps require the last step of every path; only the player's own path is open, so the others count as
  satisfied.
- The case choice still uses `only_if_done` (Survivor price, Prapor's tasks).
- `notes_by_ending` replaces a step's notes for one target (for example "Say NO" before the Fallen choice).
- Item pickups that the next step needs (amulets, topographic maps, evidence folders, the dangerous cargo case) are
  required steps here, so the raid planner shows them. The game shows them as optional objectives.
- Two steps are not separate objectives in the wiki list: "Refuse to find dirt" (Fallen; the wiki has only "Talk to
  Mr. Kerman") and the Fallen keycard craft. Both say NOT VERIFIED in their notes.

## What the wiki does not say

- Whether the game shows "Refuse to find dirt" as its own objective, or only the dialogue in "Talk to Mr. Kerman".
- Which card the Survivor path swipes: the objective list says the Activated Kruglov's RFID keycard, the Survivor
  guide says Kruglov's RFID keycard, and [FC] shows no craft. The Survivor guide also says that refusing unlocks the
  Activated keycard craft, but not what the craft needs.
- The in-game order of Debtor's objectives after the flash drive (30 PMCs, 100 dogtags, 6 amulets). The app assumes
  this order and opens the 6 amulets together.
- Whether the Survivor evidence folders must be found in raid, and whether the Fallen 50 electronics or the 40 repair
  kits can be partly handed over.
- Whether Debtor can hand in minor evidence, and what "Don't waste the second chance from Mr. Kerman" needs.
- What happens on the BTR Driver failure. The Savior guide says completing "Choose Your Friends Wisely" ends the Savior
  route; only [FC] says it sends you to the Survivor path.
- Map positions for the Fallen, Debtor, and Survivor objectives. Neither the wiki text nor szepiz has pins for them.
- Wait times other than Fallen's 18-24 hours. Patch 1.0.4.0 cut story timers by 40%, and the wiki may show the old
  values.
- Nothing here was checked in game.
