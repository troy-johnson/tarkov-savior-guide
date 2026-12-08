# Escape from Tarkov story chapters: current requirements (research as of 2026-12-07)

## Sources and method

- **Primary source:** the official EFT wiki (escapefromtarkov.fandom.com). I read the raw wikitext through the MediaWiki API, because normal page fetches return HTTP 403. The page URLs are:
  - Chapter list: https://escapefromtarkov.fandom.com/wiki/Story_chapters
  - Endings: https://escapefromtarkov.fandom.com/wiki/Endings
  - Chapters: `/wiki/Tour`, `/wiki/Falling_Skies`, `/wiki/Accidental_Witness`, `/wiki/Batya`, `/wiki/Blue_Fire`, `/wiki/Boreas`, `/wiki/The_Unheard`, `/wiki/They_Are_Already_Here`, `/wiki/The_Labyrinth_(story_chapter)`, `/wiki/The_Ticket`
  - Savior step guide (embedded in The Ticket): https://escapefromtarkov.fandom.com/wiki/Template:The_Ticket_Section_Savior_Guide
  - Changelog (copies of the official BSG patch notes): https://escapefromtarkov.fandom.com/wiki/Changelog
- **Page freshness:** The Ticket was last edited 2026-12-06. The Savior guide template was last edited 2026-12-06. Boreas was last edited 2026-11-09.
- **tarkov.dev API:** https://api.tarkov.dev/graphql returned `{"errors":["GraphQL server unavailable. Try again later."]}`. I got no data from it.
- **Official news site:** https://www.escapefromtarkov.com/news renders with JavaScript, so the fetch returned only the page title. For patch notes I used the wiki Changelog, which copies the BSG notes. I did not compare it line by line with BSG's own posts.
- **Secondary sources:** I used search results only for cross-checks. These include the IGN Endings Guide (https://ign.com/wikis/escape-from-tarkov/Escape_From_Tarkov_Endings_Guide), tarkovforge.com, and lfcarry.com. I did not use them as the basis for any claim.

---

## 1. Current list of story chapters

The wiki chapter list (https://escapefromtarkov.fandom.com/wiki/Story_chapters) shows **10 chapters**:

| Chapter | Status vs. tracker (March 2026) |
|---|---|
| Tour | unchanged name |
| Falling Skies | unchanged |
| Accidental Witness | unchanged |
| Batya | unchanged |
| Blue Fire | unchanged |
| **Boreas** | **NEW**, added in patch 1.0.5.0 on 25 May 2026, together with the new "Icebreaker" location |
| The Unheard | unchanged |
| They Are Already Here | unchanged |
| The Labyrinth | unchanged. The wiki page is "The Labyrinth (story chapter)" |
| The Ticket | unchanged. This chapter is the final chapter, with the 4 endings |

No chapter was removed or renamed. Source: Changelog, entry 1.0.5.0.45272 (25 May 2026), "In-game event 'Icebreaker' and story chapter 'Boreas'".

---

## 2. Savior ending: what is required and what locks you out

Sources: The Ticket page, the Savior guide template, and the Endings page.

### 2a. Required chapters and evidence

- Savior requires delivery of **8 of the 9 "major TerraGroup evidence" items** to Mr. Kerman. You must have Intelligence Center level 3 to do this.
- Before Boreas came out, 8 major items existed, and you had to deliver all 8. Evidence: the template revision of 2026-05-05 lists 8 items. Boreas added a 9th item, the Icebreaker archive data, and the requirement stayed at 8. Evidence: the wiki edit of 2026-06-05, "Boreas gives on major evidence".
- **Effect:** you can skip one major item. This makes Boreas optional for Savior, if you get the other 8. Reddit threads in the search results agree ("all story chapters except for Boreas"), but this is community opinion, not a primary source.

| # | Major evidence | From chapter | Where |
|---|---|---|---|
| 1 | Audio tape with incriminating evidence | Accidental Witness | Shoreline, flower bed at Kozlov's hideout (west village house 3) |
| 2 | Agent network deployment report | Batya | Lighthouse, Lightkeeper's locked area, on a red crate. The objective completes after a 6 h wait |
| 3 | Item #1156 specification | Blue Fire | Streets, back of the Rus Post car. Needs the Rus Post car key, which always spawns by the back-right wheel |
| 4 | Icebreaker archive data | **Boreas** | Comes by mail after Mechanic decodes the hard drives |
| 5 | Labyrinth facility research report | The Labyrinth | Shoreline, drain pipe next to the pier |
| 6 | Document mentioning the Warden | The Unheard | Streets, hidden room in A.P.'s apartment (Cardinal). Needs the TerraGroup corporate apartment key and the Reprogrammed keycard (Green) |
| 7 | Fuel catalyst test report | The Unheard | Factory, TerraGroup storage room (needs the storage room keycard) |
| 8 | ARRS system specifications | They Are Already Here | Comes by mail when the chapter is complete. **See the warning in 2b** |
| 9 | Transcript of conversation with Ms. A. | none (not tied to a chapter) | Streets, bedroom safe in the Cardinal apartment. Needs a TerraGroup Labs keycard (Black), but no use is consumed |

There are also 36 optional "minor evidence" items. Delivering all of them gives the "Little Triumphs" achievement. **After you confirm the major evidence with Kerman, you cannot hand in minor evidence any more.**

### 2b. Choices and actions that affect Savior

| Point | Effect on Savior |
|---|---|
| **Falling Skies: you keep the armored case, or you give it to Prapor** | **Neither choice locks you out.** If you gave the case to Prapor, The Ticket adds a recovery path: <br>1. Find Prapor's camp on Lighthouse and get the FIR Note from Prapor's men. <br>2. Talk to Kerman. <br>3. Gain access to Lightkeeper and stay on good terms with him. <br>4. Bring 3 TerraGroup "Blue Folders" materials (not FIR) to Lightkeeper. <br>5. Fire a yellow flare in front of the ULTRA main entrance on Interchange. <br>6. Get 15 kills on Interchange in one raid. <br>7. Lightkeeper returns the case. You need an empty special slot. <br>The choice also changes Boreas: kept case = Prapor asks for 3 FIR Military power filters plus the AMG-10 fluid; gave case = only the AMG-10 fluid. Keeping the case costs −0.7 Prapor rep. |
| **Blue Fire: you keep the Item 1156 fragment, or you hand it to Mechanic** | The wiki shows **no effect on the endings**. Keeping it gives the "Better Served" achievement. Handing it over gives 1,500,000 RUB. Neither The Ticket nor the Endings page mentions this choice. |
| **They Are Already Here: you must complete "Restore the ARRS station to backup settings" BEFORE "Collect the flash drive"** | The wiki marks this with a red warning: this order is required to get the ARRS system specifications major evidence. If you miss it, The Ticket gives a "Don't waste the second chance from Mr. Kerman" step. The wiki does not describe what that second chance needs. |
| **The Ticket, "Contact Mr. Kerman" after you read the RFID card manual** | **Point of no return.** You must ACCEPT Kerman's offer. If you refuse, you go to the Survivor route. |
| **The Ticket, "Talk to Mr. Kerman" after you swipe the activated keycard at the Terminal intercom** | **Point of no return.** You must AGREE to find dirt on TerraGroup. If you refuse, you go to the Fallen route. |
| **The Ticket, evidence hand-in** | If you hand in no more than 2 major evidence items and then stop, you go to the **Debtor** route (Lightkeeper: flash drive, 100 dogtags, 6 amulets). |
| **BTR Driver quests: "The Price of Independence" vs. "Choose Your Friends Wisely"** | Savior needs 0.4 standing with the BTR Driver, which you get by completing **The Price of Independence**. If you complete **Choose Your Friends Wisely**, the objective fails and **the Savior route ends**. |
| **Fence** | You must reach Fence (Scav karma) 4.0 and keep it above 4.0 during all of Fence's assignments. During the co-op extract tasks, do not kill Scavs or the Goons. |
| **Lightkeeper / Batya** | Batya needs access to Lightkeeper for "Bring the Bogatyr items" and the Agent network report. The "To the Light" access chain was reworked in 1.1.5.0 (see section 4). The wiki shows no Batya choice that locks you out of Savior. The Debtor route is a Lightkeeper path in The Ticket, not a Batya choice. |

### 2c. Savior route in The Ticket, in order

Sources: The Ticket page and the Savior guide template. The wait times are the current values on the wiki template. See section 5 for a conflict about these values.

1. Have Intelligence Center level 1. Talk to Mr. Kerman (Intelligence Center laptop).
2. Wait for Kerman to reach out: **2–6 h**.
3. Talk to Prapor, then talk to Kerman.
4. *(Only if you gave the case to Prapor in Falling Skies)* Do the Lighthouse and Lightkeeper recovery path in the table in 2b.
5. Ask Mechanic for help. Get the **FIR Experimental signal jammer** from The Lab (TerraGroup Labs access keycard needed).
6. Unlock the armored case with the Workbench level 1 craft. Unpack it to get **Kruglov's RFID keycard** and the RFID card manual. Read the manual in the Handbook.
7. **Contact Mr. Kerman: ACCEPT his offer.** This unlocks the Activated Kruglov's RFID keycard craft (Intelligence Center level 1).
8. Get the **TerraGroup Labs master keycard (FIR)** from the safe in Kruglov's office (R22) in The Lab. The safe needs a TerraGroup Labs keycard (Black) with at least 2 uses. Move the master keycard to the off-raid quest inventory.
9. "Obtain an RFID card encryption device": this objective is **designed to fail**. Survive a total of 30 min or more in The Lab, over any number of raids. Then Kerman contacts you.
10. Talk to Mechanic. Wait **6–12 h**.
11. Hand over **40 Physical Bitcoins** (not FIR). The reward is Elektronik's key.
12. In Elektronik's apartment on Streets, get the **FIR RFID keycard encryption device** from under the coffee table in the living room.
13. Craft the **Activated Kruglov's RFID keycard** at Intelligence Center level 1.
14. Go to Shoreline. Swipe the card at the Terminal intercom (watchtower, south-east). Then talk to Kerman again.
15. **AGREE to find dirt on TerraGroup.**
16. Have **Intelligence Center level 3**. Deliver **8 of the 9 major evidence items**. Minor evidence is optional.
17. Negotiate with Kerman, then confirm the delivery. You receive the **Secure container Alpha-1 with TerraGroup evidence** in your task inventory.
18. Wait **12–24 h** for Kerman's trusted contact (Fence).
19. Complete Fence's assignments:
    - Reach Fence 4.0 and keep it above 4.0.
    - **PvP:** extract through Friendship Bridge (Co-Op) on Woods, and extract through Scav Lands (Co-Op) on Reserve. Kill no Scavs and no Goons.
    - **PvE:** instead, kill 5 PMCs on Interchange in one raid without killing Scavs, and kill 5 PMCs on Shoreline in one raid without killing Scavs.
    - Reach **0.4 standing with the BTR Driver** (complete The Price of Independence).
    - Tell Fence that the assignment is complete. Fence mails the Flash drive with Mr. Kerman's hash codes.
20. Build **Solar Power level 1**. This unlocks the craft for the **Reprogrammed RFID keycard with Mr. Kerman's hash codes** (Intelligence Center level 1).
21. Final raid:
    - Go to the Shoreline Terminal intercom between **21:00 and 06:00**.
    - Swipe the Reprogrammed RFID keycard (Kerman's hash codes). You must have the Alpha-1 container in your task inventory.
    - Take the left road to the transit. Your weapon is lowered automatically. If you leave the road or draw a weapon, the guards kill you.
    - On Terminal, find the armory key and get your gear and the Alpha-1 container from the armory.
    - Get the Black Division keycard from the weapon box in the seaport building (MS) and open the service passage in the admin building (D3).
    - Open the fuel depot gate. Use the SZ-1 charge found on the map, Elite Strength, or push it with another player.
    - Repair electrical panels. A Toolset gives a guaranteed repair, and 3 Toolsets spawn on the map. The number of panels depends on the number of players.
    - Drain the pumping station and get the Pier door key from the safe.
    - Open the pier door. You then have **3 min** to reach the **Zubr Boat** extract.
    - If you die, your state reverts to what it was before Terminal. Only the access item is consumed. If you die with the Alpha-1 container, Kerman mails a new one.

Savior reward: +320,000 EXP, $200,000 ($40,000 in PvE), and cases, weapons, ammo, the Savior dogtag, armband, and Hideout styles (https://escapefromtarkov.fandom.com/wiki/Endings).

### 2d. The other endings, for reference

- **Survivor:**
  1. Refuse Kerman's offer.
  2. Swipe the activated keycard at the intercom. Talk to Prapor.
  3. Pay Prapor **300,000,000 RUB** (if you gave him the case) or **500,000,000 RUB** (if you kept it).
  4. Complete Prapor's timed tasks: put 4 evidence folders on an SSD, kill 50 targets on Streets, and kill 4 PMCs in one raid.
  5. If you miss the time limit, hand over a Kappa container.
  6. Final access item: Prapor's letter for the port checkpoint. You can also buy it from Prapor for 5,000,000 RUB, 2 per reset.
- **Debtor:**
  1. Accept Kerman's offer and agree to find dirt, then hand in no more than 2 major evidence items.
  2. Give Lightkeeper the topographic intel flash drive.
  3. Kill 30 PMCs on Woods.
  4. Hand over 100 PMC dogtags.
  5. Stash 6 marked-room amulets.
  6. Final access item: RFID keycard with unknown name. You can also buy it from Lightkeeper for 1 Blue Folders, once per raid.
- **Fallen:**
  1. Accept Kerman's offer, then refuse to find dirt.
  2. If you kept the case, complete Prapor's tasks: 50 electronics, a Theta, Epsilon, or Kappa container, and 40 repair kits.
  3. Hand over the Case with dangerous cargo.
  4. Pay **$1,000,000**.
  5. Collect Prapor's hash codes and build Solar Power level 1.
  6. Final access item: Reprogrammed RFID keycard with Prapor's hash codes.

---

## 3. Chapter details

"FIR" means found in raid. Wait times are the values on the wiki now. Patch 1.0.4.0 (27 March 2026) reduced trader wait timers by 40% in Falling Skies, The Ticket, The Unheard, The Labyrinth, and Batya. It also reduced most story Hideout craft durations by 40%. The wiki pages may not all show the reduced values.

### Tour (https://escapefromtarkov.fandom.com/wiki/Tour)
- **Start:** automatic.
- **Steps:**
  1. Escape Ground Zero through the Klimov Street extract.
  2. Pay Therapist **250,000 RUB** to unlock Streets.
  3. Ragman: survive/extract from Interchange **or visit it 3 times**. This unlocks Skier and Customs.
  4. Skier: survive/extract from Customs or visit it 3 times. Hand over **5 FIR building materials or tools**, all at once. This unlocks Mechanic and Factory.
  5. Mechanic: survive/extract from Factory or visit it 3 times. Hand over **2 FIR weapons**. This unlocks Prapor and Woods.
  6. Skier: kill **3 targets on Woods**, and survive/extract from Woods or visit it 3 times. This unlocks Peacekeeper and Shoreline.
  7. Find the Terminal entrance on Shoreline and use the intercom. Learn how to escape Tarkov.
  8. Reserve: survive/extract from Shoreline or visit it 3 times, and give Prapor **5 PMC dogtags** (FIR not required in the guide table).
  9. Lighthouse: give Mechanic **$8,000**.
  10. The Lab: get access through the Streets or Factory transit (TerraGroup Labs access keycard). Search the top management office (O21), the server room, and the drainage escape path (Sewage Conduit).
- **Reward:** The Lab is unlocked and the "Pathfinder" achievement.
- **Changes:** The "or visit 3 times" options came in 1.0.4.0 (27 March 2026). A Tour progression bug was fixed in 1.0.4.0.44026 (29 March 2026).

### Falling Skies (https://escapefromtarkov.fandom.com/wiki/Falling_Skies)
- **Start:** ask Mechanic about the downed plane during Tour.
- **Steps:**
  1. Find the plane (east Woods).
  2. Reach **Prapor LL2**.
  3. Ask Prapor, Therapist, Skier, Mechanic, and Jaeger about the plane.
  4. *(Optional)* Pay Therapist **$2,000** for the location of the SUV.
  5. Get the **FIR G-Wagon flash drive** (Shoreline, the G-Wagon near the Tunnel extract) and give it to Prapor.
  6. Wait **30 min**.
  7. Get the **FIR flight recorder** from the plane on Woods. Stash it in the destroyed room of the island house on Shoreline.
  8. Hand over to Prapor **3 FIR Rechargeable batteries**, **5 FIR Printed circuit boards**, and **2 FIR Toolsets**.
  9. Wait **3–5 h**.
  10. Hand over the **FIR Plane crew transcript** and the **FIR Elektronik's flash drive**. Both are in the chairman's house on Shoreline. Reward: 300k RUB.
  11. Wait **1–3 h**. Prapor asks if you read the transcript; answer "yes" for another 300k RUB.
  12. Get the **FIR Armored case** from behind the plane's cockpit. *(Optional)* Get the Note from Mr. Kerman.
- **Branch:** keep the case or give it to Prapor (see 2b).
- **Reward:** +80,000 EXP for each branch.

### Accidental Witness (https://escapefromtarkov.fandom.com/wiki/Accidental_Witness)
- **Start:** find the white car with writing on it in the dorm courtyard on Customs.
- **Steps:**
  1. Pick up the FIR Note for Kozlov at room 110.
  2. Enter room 110 with the **Dorm room 110 key**. Read the FIR Letter from Kozlov's room.
  3. Ask Skier about Anastasia.
  4. Enter the Zmeisky 3 apartment on Streets with the **Zmeisky 3 apartment key**. Read 4 FIR items: FSB report, Ninth Circle #14 and #19, and the Tarkov Herald summary.
  5. **Survive and extract from Streets.** Report to Skier, then talk to Ragman.
  6. Chekannaya 13, 2nd floor: read the FIR letter and newspaper in the mailbox.
  7. Customs: read the FIR Unsealed envelope at the bicycle next to the dorms. Talk to Skier.
  8. Enter Reshala's bunkhouse with **Reshala's bunkhouse key**. Read 3 FIR notes.
  9. Shoreline, Kozlov's hideout (west village house 3): get the **FIR Audio tape with incriminating evidence** (major evidence).
- **Reward:** +64,000 EXP and the "Pay Your Debt" achievement.

### Batya (https://escapefromtarkov.fandom.com/wiki/Batya)
- **Start:** visit one of these places: the mattress at the Customs Scav base, the Reserve radome, the bunker on Shoreline, or the rock at the Woods USEC camp.
- **Steps:**
  1. Get the **FIR Bogatyrs patch** (Customs, Woods, Reserve, or Lighthouse). Ask Jaeger about it.
  2. Ryabina outpost (Woods): get the FIR Strelets' amulet and the FIR Hostage evacuation report.
  3. Carousel outpost (ULTRA mall on Interchange, across from the IDEA checkout): get 7 FIR items (personnel files, a note, Taran's postcard, Voevoda's recorder, and a tape).
  4. Gnezdo outpost (east of ULTRA): get 6 FIR items.
  5. Ambush spot (Woods, near the ZB-016 extract): get the FIR Second code note, Moreman's phone, and Moreman's dogtag.
  6. Craft Moreman's audio tapes #1 and #2 (Workbench level 1).
  7. Build **Intelligence Center level 3**. Use the radio: frequency **35.70**, code **27.893.2000**.
  8. **Gain access to Lightkeeper** and stay on good terms with him.
  9. Give Lightkeeper 5 FIR items: postcard, recorder, amulet, dogtag, and patch.
  10. Wait **6–12 h** for Voevoda.
  11. Voevoda's tasks: LMG skill 5, Assault Rifles skill 10, Stress Resistance 10, Strength 15, 15 kills without dying, and 4 PMC kills without dying.
  12. Contact Voevoda. Find the FIR Note mentioning Prapor at the Lighthouse BEAR camp. Interrogate Prapor.
  13. Read the FIR Voevoda's photo (Shoreline island house). Read the FIR Note mentioning General (Woods circle, or Customs room 314 with the marked key).
  14. Talk to Lightkeeper. In a new raid, pick up the **Agent network deployment report** (major evidence). The objective completes after **6 h**.
- **Reward:** +144,000 EXP, Voevoda's audio recorder, and an achievement.

### Blue Fire (https://escapefromtarkov.fandom.com/wiki/Blue_Fire)
- **Start:** read the EMERCOM leaflet or the Note by Item #1156. Places: Woods EMERCOM container, Interchange tents, the ULTRA EMERCOM unit, or The Labyrinth.
- **Steps:**
  1. Talk to Mechanic.
  2. Get the **FIR Unknown device fragment** on Streets: the LexOs closed section (Car dealership closed section key; claymores) or the Chekannaya 13 marked room (Mysterious room marked key).
  3. Give the fragment to Mechanic.
  4. Stash the **Local network hacking device** in the server room of The Lab. Mechanic mails one. This step completes automatically if you already did it in Boreas.
  5. **Choice:** keep the fragment or hand it to Mechanic (no effect on endings; see 2b).
  6. Read the FIR Note mentioning Item #1156 (Ground Zero level 21+ office 4 with the science office key, the Lighthouse north chalet, or Lab O22).
  7. Listen to 3 FIR Rus Post tapes in the Streets post office.
  8. Use the Rus Post car key to get the **FIR Item #1156 specification** (major evidence).
- **Reward:** +112,000 EXP.

### Boreas (NEW) (https://escapefromtarkov.fandom.com/wiki/Boreas)
- **Start:** get a Paradigm Shipping poster, or check the distress signal on the radio at **Intelligence Center level 3**.
- **Location:** Icebreaker is a separate PvE location for 1–3 players. Its transits are from Shoreline and Lighthouse. Since 1.1.5.0, boarding needs a one-use **Sudak-Tudak marine repair kit**. To leave, you need a green flare and about €2,400–2,500 (the page gives both values).
- **Steps:**
  1. Ask Mechanic. Repair the equipment at the Woods cell tower with a Toolset (consumed). Report to Mechanic.
  2. Read the FIR Paradigm Shipping directive (Lighthouse freight yard warehouse). Tell Mechanic.
  3. Arrange transport with Prapor:
     - Gave the case: give him the FIR **AMG-10 fluid (quest item)** from Reserve.
     - Kept the case: give him **3 FIR Military power filters** and the AMG-10.
     - Falling Skies not done: kill 30 targets on Reserve, fire a yellow flare at the Woods transit on Reserve, and give the AMG-10.
  4. Alternative transport with the BTR Driver:
     - The Price of Independence done: return to the Hideout, then to the BTR.
     - Choose Your Friends Wisely done: give **200 7.62x54R BT gzh**, burn Skier's docs on Customs, and kill 15 targets at the smuggler bases.
     - Neither done: kill 10 targets at the smuggler bases.
  5. On Icebreaker:
     - Talk to the scientist. Get the engine room keycard (medical room, level 1).
     - Find the chained door. Buy the SZ-1 charge from Prapor LL1 and break the chain.
     - Fight the Wedge's squad in the crew quarters.
     - Ask Mechanic for help with the code. Stash the Lab hacking device (completes automatically if done in Blue Fire).
     - The door code is **3-1-2-2-2-0**. Use the C-1 keycard.
     - Thaw the bridge hatch with the BBQ-S43 gas torch (kitchen, level 3).
     - Get 3 FIR hard drives from C-1.
  6. Mechanic: hand over **3 FIR Ultralink satellite modules**, **4 FIR Memento server RAM modules**, and **2 FIR IBX Gigachad crypto processors**. You receive the **Icebreaker archive data** (major evidence).
  7. Evacuate the scientist:
     - Complete the "Hangover" quest. Kill 20 targets on Icebreaker.
     - Give the BTR Driver 5 respirators or gas masks, 2 class 5+ plates for the Kirasa-N, and 1 Kirasa-N.
     - Talk to the scientist and the BTR Driver.
  8. Side quests that unlock during the chapter: Stick to It, A Bitter Victory, A Wedge Between Us, Fresh Stock, Oil Change, War Never Changes.
- **Reward:** +160,000 EXP and the Compartment C-3 keycard.

### The Unheard (https://escapefromtarkov.fandom.com/wiki/The_Unheard)
- **Start:** read the Note with ramblings about the Purification (Streets TerraGroup security post or office, or Ground Zero level 21+ office 4).
- **Steps:**
  1. The Lab: read 2 FIR notes (Document on changes in enterprise interactions, Cargo transport fax O23).
  2. Factory: read the FIR Transport log.
  3. Streets, near LexOs: get the FIR Hard drive from Rzhevsky's car. Craft the Hard drive printout (Intelligence Center level 1).
  4. Factory, TerraGroup storage room (**TerraGroup storage room keycard**): get the **FIR Fuel catalyst test report** (major evidence) and the FIR Burnt document.
  5. The Lab: whiteboard, then 2 FIR A.P. meeting tapes.
  6. Shoreline resort, east wing room 305: get the FIR Sliderkey flash drive (A.P.) and the TerraGroup corporate apartment key.
  7. Craft the decrypted flash drive (Intelligence Center level 1).
  8. Ask Mechanic. Hand over **5,000,000 RUB** and the decrypted drive.
  9. Wait **6–12 h**. If you already met Kerman, this is about 1.5 h.
  10. Craft the **Reprogrammed keycard (Green)** (Intelligence Center level 1). The Blue and Red versions are decoys.
  11. Streets, Cardinal apartment 1: read 4 FIR documents in the hidden room, including the **Document mentioning the Warden** (major evidence).
- **Reward:** +128,000 EXP.

### They Are Already Here (https://escapefromtarkov.fandom.com/wiki/They_Are_Already_Here)
- **Start:** read the Note about the Eye of the World (Customs 314 marked room, Reserve marked rooms, the Woods marked circle, or the Shoreline island house).
- **Steps:**
  1. Lighthouse torture house: get the FIR Cult victim tape #2 and the Cult victim's apartment key.
  2. Streets apartment behind Klimov mall: breach the door, then read and listen to 3 FIR items.
  3. Ask Mechanic. **Kill 1 Cultist priest** (reduced to 1 in 1.0.4.0).
  4. Read the FIR Cultist priest's note in a marked room (Customs 314, the Streets abandoned factory, or Reserve RB-BK, RB-PKPM, or RB-VO).
  5. Lighthouse north chalet: read the FIR Victim's note. Get the FIR damaged KORD Arshavin pass from the ATV.
  6. Woods, dilapidated village: read the FIR newspaper clipping.
  7. Shoreline Sordi tower: read the FIR Programmer's note. Repair the tower with a Toolset (consumed).
  8. Ask Mechanic. Craft the restored Arshavin pass (Intelligence Center level 1).
  9. Interchange power station basement:
     - Restore power and turn on the cooling.
     - Stash the **Secure Flash drive**.
     - Get the FIR Mysterious audio tape from the safe.
     - Survive and extract.
  10. Return to the station:
      - Read the FIR mechanic's notes.
      - **Restore the station to backup settings (button under the table). Only 1 player per raid can do this.**
      - THEN collect the FIR Flash drive for ARRS station.
      - Survive and extract.
  11. Give the drive to Mechanic. Read the **ARRS system specifications** (major evidence) in the Handbook.
- **Reward:** +128,000 EXP.

### The Labyrinth (https://escapefromtarkov.fandom.com/wiki/The_Labyrinth_(story_chapter))
- **Start:** find the Labyrinth transit in the basement of the Shoreline resort west wing. It needs the **Knossos LLC facility key**.
- **Steps:**
  1. Ask Jaeger (Therapist is optional).
  2. Wait **12–24 h**. Jaeger mails **2 Labrys access keycards**; more are available by barter.
  3. In The Labyrinth: find Leshy's orders, Leshy's diary, and 5 scientist notes. One note is behind the **Observation room key** door.
  4. Listen to the FIR Deceased scientist's audio tape. Give it to Jaeger. Reward: 500k RUB and an AXMC.
  5. Read the **Labyrinth facility research report** at the Shoreline pier drain pipe (major evidence).
- **Reward:** +160,000 EXP.

### The Ticket
See section 2c. You need Intelligence Center level 1 to start, Intelligence Center level 3 for the evidence, and Solar Power level 1 for the final card craft. Workbench level 1 is used for the case unlock.

---

## 4. Story-related patch changes, Dec 2025 – Dec 2026

Source: https://escapefromtarkov.fandom.com/wiki/Changelog, which copies the BSG notes.

| Patch | Date | Change |
|---|---|---|
| 1.0.1.0 | 24 Dec 2025 | Fixed errors in several story task notes. Fixed bot behavior during the Terminal armory assault. Added the "Kolotun" event (not story). |
| 1.0.1.0 | 14 Jan 2026 | Zubr spots on Terminal changed: 3 PMCs → 3 spots, 4 → 3–4, 5 → 4–5. Groups can now transit to Terminal together. |
| 1.0.2.0 | 10 Feb 2026 | Prestige level requirement went from 55 to 47. Chapter-switch sound added. No story objective changes listed. |
| 1.0.2.5 | 5 Mar 2026 | Permanent Zubr departure timer on Terminal. Fixes: Priest kill progress reset (TAAH); Kerman not contacting after the failed RFID encryption device search; Lightkeeper dialogue freezes that blocked the Armored case and the RFID card. |
| **1.0.4.0** | **27 Mar 2026** | **Balance changes:** longer Shoreline → Terminal transit window. TAAH Priest kills reduced to **1**. **Trader wait timers −40%** in Falling Skies, The Ticket, The Unheard, The Labyrinth, and Batya. **Tour** got "visit N times or survive once" options. **Most story Hideout crafts −40% duration.** Fixes: money transfer to Mechanic (Unheard); Error 228 when handing multiple documents to Kerman. |
| 1.0.4.0 | 29 Mar 2026 | Fixed Tour not progressing. Re-complete the final requirement if it is stuck. |
| 1.0.4.1 | 3 Apr 2026 | Fixed Kerman not re-sending the **Secure container Alpha-1** after a death on Terminal. |
| 1.0.4.5 | 20 Apr 2026 | Fixed a softlock in The Labyrinth (burner-tool room spawn). |
| **1.0.5.0** | **25 May 2026** | **New chapter Boreas and new location Icebreaker** (PvE, 1–3 players). This added the 9th major evidence item; Savior still needs 8. New in-raid indicator for nearby task items. |
| 1.0.5.0 hotfixes | 29 May – 10 Jun 2026 | Icebreaker AI and geometry tuning. Icebreaker transit moved (4 Jun). |
| 1.1.0.0 | 3 Aug 2026 | Seasons, with a separate Seasonal character that resets every 4–6 months. **Group-shared task progression** (some story objectives can be helped by squadmates). **XP rewards added for completing story chapters.** Side-task distribution reworked by trader LL. |
| 1.1.0.0 | 7 Aug 2026 | Fixed being unable to enter Lightkeeper's chamber. |
| **1.1.5.0** | **8 Sep 2026** | **Lighthouse rework:** **Prapor's camp relocated** (affects The Ticket when the case was given to Prapor). The marked room moved off the peninsula. Rogues moved to the chalets. Icebreaker transit added on Lighthouse. **"To the Light" (Lightkeeper access) chain fully reworked.** New start conditions: Lighthouse unlocked through Tour; **LL3 with all traders except Fence and Ref**; Fence rep ≥ 2.0; ask Mechanic. **Icebreaker access:** from Shoreline or Lighthouse, no rouble fee, needs a one-use Sudak-Tudak kit. The first kit comes from Ragman's "Pay the Fare!" quest; operational tasks give more. |
| 1.2.0.0 | 6 Oct 2026 | **Prestige in PvE Zone**. One of its requirements is "Completion of the main storyline". Players can choose which ending to show on their profile. Fixed being unable to leave the Terminal start area. |
| 1.2.0.0 | 9 Oct 2026 | Fixed the ending not being registered if another ending was obtained earlier. Fixed the ending display. |
| 1.3.0.1 | 11 Nov 2026 | Black Division and the Wedge were nerfed (they appear on Terminal and Icebreaker). More Sudak-Tudak kits from operational tasks. |
| 1.3.5.0 | 24 Nov 2026 | Fixed the **armored case disappearing after completing The Ticket task**. Unity 6 update. |
| 1.3.5.1 | 27 Nov 2026 | Fixed **using Kruglov's keycard on the Terminal intercom not progressing the story task**. Fixed blank RFID cards not listable on the Flea Market. |
| 1.3.5.1 | 7 Dec 2026 | Technical update. PvP Season mode is no longer available. |

**Wipes:** the changelog does not say "wipe" for the main PvP or PvE profiles in this period. The resets I found are these:
- Seasonal characters reset with each season (1.1.0.0).
- Prestige is a voluntary reset (PvP before this period; PvE added in 1.2.0.0).
- From 1.2.0.0, PvE players who have not reset since release "unlock the release content, storyline, Icebreaker chapter" through Prestige.

I did not verify whether BSG did a forced PvP wipe.

---

## 5. What I could not verify, and conflicts

- **tarkov.dev:** the API was unavailable, so I could not cross-check story task data there.
- **Official BSG news pages** did not render without JavaScript. The patch notes above come from the wiki Changelog, not directly from escapefromtarkov.com.
- **Wait times conflict:** the official 1.0.4.0 note says story trader timers were cut by **40%**. A wiki edit on 2026-06-14 ("−50% timegate") changed The Ticket values from 4–12 h → 2–6 h, 12–24 h → 6–12 h, and 24–48 h → 12–24 h. That is a 50% cut, and I found no patch note for a second reduction. Other chapter pages still show values that may be the pre-reduction values, for example Labyrinth 12–24 h and Batya 6–12 h. **Treat all wait times as approximate.**
- **Exit fee:** the Icebreaker exit fee is €2,500 in the objective list and €2,400 in the guide text on the same Boreas page.
- **"Second chance from Mr. Kerman":** the wiki gives no detail on what this step needs if you missed the ARRS evidence.
- **Blue Fire fragment choice:** "no effect on endings" means only that the wiki lists no effect. No source says this outright.
- **Lightkeeper chain:** I did not open the "To the Light" quest pages to list the new steps after 1.1.5.0. Only the start conditions above are verified.
- **Batya requirements:** I found nothing that says Batya changed after 1.1.5.0, but Batya needs Lightkeeper access, so the new access chain affects it.
- **FIR status for some hand-ins** was not stated on the wiki. Examples: the Tour dogtags table says FIR "No", but the objective text says "Find 5 PMC dogtags in raid". Respirators, plates, and Kirasa for the BTR are marked "No".
- **Secondary guides disagree:** tarkovforge.com and questberry.app say "9 major evidence items" in their snippets. The wiki says 9 exist but only 8 are required.
