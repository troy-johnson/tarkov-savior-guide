# Tarkov Savior Guide

A dashboard that tracks progress through the Escape from Tarkov story chapters toward the Savior ending.

## What the app does

- Loads the quest data from `src/data/quests.json`. This file is the only source of quest data.
- Saves step status and notes in the browser's localStorage. Progress is not shared between browsers or devices.
- Keeps a separate progress profile for each run ID that you enter in the RUN PROFILE field.
- Plans the next raid: it ranks maps by the number of active story steps on each map.
- Exports and imports progress as a JSON file (EXPORT PROGRESS and IMPORT PROGRESS). Use this to move progress between browsers. An import replaces all progress in the current run profile.

## Setup

1. Install dependencies with `npm install`.
2. Start the dev server with `npm run dev`.
3. Run the type check with `npm run check`.

## Updating quest data

- Edit `src/data/quests.json`. Update `verified_on` and `game_patch` at the top of the file.
- Do not change an existing step `id`. Saved progress uses the step ID as its key. If you change an ID, the saved progress for that step is lost.
- Give each new step a new, unique ID in the form `<quest-id>--<short-slug>`.
- `sort_order` sets the step order within a chapter.
- Steps whose title starts with `(Optional)` should have `is_required: false`.
- Sources and the research behind the current data are in `docs/quest-research-2026-12.md`.

## Deploy

A push to `main` builds the site and deploys it to GitHub Pages (`.github/workflows/deploy-pages.yml`). The build needs no secrets.
