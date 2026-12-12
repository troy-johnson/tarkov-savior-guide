# Shared brief for Tarkov Savior Guide workers (2026-12-09)

Project: `~/projects/tarkov-savior-guide` (React 19 + Vite + TypeScript, GitHub Pages). Site:
https://troy-johnson.github.io/tarkov-savior-guide/. For a 2-player squad (Troy + Brendan, USEC, PvP).
Read `AGENTS.md`, `CURRENT_STATE.md`, and `docs/HANDOFF.md` in the repo first.

## Rules

- Work ONLY in your own worktree. Create it from the repo:
  `git -C ~/projects/tarkov-savior-guide fetch -q && git -C ~/projects/tarkov-savior-guide worktree add ~/projects/tarkov-savior-guide-<NAME> -b <BRANCH> origin/main`,
  then `npm install --no-audit --no-fund` in it. Do not commit `package-lock.json` changes that npm install makes
  (`git checkout package-lock.json`). Never touch `~/projects/tarkov-savior-guide` (the main checkout) or other worktrees.
- Other workers run in parallel on other features. Keep your change focused. Edit shared files
  (`src/styles.css`, `src/App.tsx`, `src/hooks/useRoute.ts`, `src/components/AppHeader.tsx`, `CURRENT_STATE.md`) with small,
  appended or local edits so merges stay easy.
- Match the code style: small pure functions in `src/lib/*.ts` with tests in `tests/*.test.ts` (node:test, run with `npm test`),
  data built by Python scripts in `scripts/` (stdlib only, run from repo root as `python3 -I scripts/<x>.py`) writing
  `src/data/*.json`. If you add a build script, add it to `.github/workflows/refresh-data.yml` next to the others.
- Data sources: json.tarkov.dev (for example `https://json.tarkov.dev/regular/tasks`, `/pve/tasks`, `/regular/items_en`,
  `/regular/maps`, `/regular/hideout`, `/regular/crafts`, `/regular/barters`, `/regular/traders` — check what exists),
  api.tarkov.dev GraphQL (`https://api.tarkov.dev/graphql`), and the Escape from Tarkov Wiki API
  (`https://escapefromtarkov.fandom.com/api.php`). Wiki content is CC BY-NC-SA: show attribution in the UI.
- Do NOT read game memory, logs, or game traffic. Do not scrape sites whose terms you have not read.
- Never write to the real squad on the Worker (`wss://tarkov-savior-sync.troyjohnson.workers.dev`). Squad id
  `jplGldwJqcxxnwY8XveLnpCW` is the owner's real data: read-only at most.
- Progress record keys: PvP plain (`task-<id>`, `levels`, `hideout`, story ids); PvE / Seasonal use the `pve--` /
  `seasonal--` prefix (see `src/lib/playMode.ts`). Record keys must match `^[a-z0-9-]{1,160}$`.
- Before finishing: `npm run check`, `npm test`, `npm run build` must pass.
- Test in headless Chrome. Scratchpad with helper scripts:
  `docs/agents/ (and a scratch folder of your own for screenshots)/`.
  `docs/agents/headless-check.mjs` shows the method (CDP over WebSocket, fake squad cache from `docs/agents/test-squad-cache.json` put in localStorage keys
  `tarkov-savior-guide-squad` and `tarkov-savior-guide-squad-cache:<fake>`). COPY it to your own file name and change its
  ports to YOUR ports (given in your task) — other workers use other ports. Start: `npx vite preview --port <P> --strictPort`
  and `"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new --disable-gpu --remote-debugging-port=<D> --user-data-dir=<scratchpad>/<unique dir> about:blank`.
  Kill only your own processes afterwards (`pkill -f "port <P>"`, `pkill -f "remote-debugging-port=<D>"`).
  Take screenshots and look at them (read the png). Check a 390px phone width for overflow.
- Commit messages and PR text: Simplified Technical English (short sentences, active voice, plain words).
  Update `CURRENT_STATE.md` (Views / Known gaps) for what you add.
- Push your branch and open a PR against `main` with `gh pr create`. Do NOT merge.
- Final report to me: PR URL, what you built, what you checked, and what you did not check or could not do.
  Keep it short.
