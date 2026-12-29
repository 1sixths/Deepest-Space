# Zeno's Reach repo (formerly Deepest Space)

- `index.html`: the whole game (source of truth for code). Live artifact: https://claude.ai/artifact/QQGfyrWbjddq7EFSHrwqe9 (slug bd81f443-098d-4f83-a7bd-b247d504b5ea, public).
- `tools/`: bot sim and rules tests (Node 18+, no packages). See `tools/README.md`.
- `worker/`: Cloudflare Worker API (accounts, cloud run, leaderboard, Send Log relay) + D1 `deepest-space`; config in `wrangler.jsonc`. Live at https://deepest-space.sixths.workers.dev; a push to main deploys it once the repo is connected in Cloudflare. New D1 tables for v0.10.24 (additive, in `worker/schema.sql`): `score_builds`, `run_logs`, `mission_builds`; `POST /api/runlog` (never readable back), `GET /api/build?id=`, a daily cron (`scheduled`) deletes run_logs not updated for 60 days. Tests: `node tools/worker_test.mjs`, `node tools/browser_test.mjs` (needs playwright-core and gsap in /tmp/pw).
- The Discord webhook is a Worker secret (`DISCORD_WEBHOOK`). Never put a webhook URL in this public repo.
- `worker/season.js` and `SCORE_SEASON` / `SCORE_SEASON_FROM` in index.html (use `release.js --season`) reset the "Latest patch only" board: raise both only when Sam says so.
- Names: `worker/names.js` and the inline copy in index.html must match. New words must be school-safe in every pair.

## Build workflow (cheap: no file contents through chat context)
1. `git clone --depth 1` this repo to /home/claude/deepest-space (don't pull the game from the artifact).
2. Edit `index.html`; back it up first (`cp index.html /tmp/index.bak.html`).
3. `node tools/release.js <new version> [--season] [--sim]` bumps VERSION and version.json (and the season numbers with `--season`, only when Sam says), saves the old index.html to tools/old and runs every test (one line per suite; `--no-bump` just tests). Or run `node tools/logic_test.js` and `node tools/sim10.js --runs 500 --procs 2` by hand.
4. Commit and push (`git -c push.negotiate=true push`).
5. Publish with the artifact `publish_files` tool from the file on disk (as: index.html, path: /home/claude/deepest-space/index.html), not by pasting HTML.

Status (v0.12.0): Discarding no longer breaks the streak (destroying the pile top and refilling still do). Planets have no level cap; Deep Core is `retired` (never offered, still loads). Crew levels (`R.clv` / `V.clv`, key -> level) and Body Double: a double is the key `id_2` in `R.patrons`; effective numbers come only from `crewNow(p,cs)` / `crewSum` / `lvOf` (`baseId`, `NO_LEVEL`, `NO_COPY` via the `noLevel` / `noCopy` flags). Pending picks `R.pend` (`double`, `grant`, `level`) are taken in the Starport. Infinite (`R.infinite`, `R.cleared`, `continueInfinite`): missions 13+ with `targetFor` (`CFG.infGrowth`, `infSteep`, `infFrac`), hazards from a bag of 8 planned by `ensurePlan`, every 12th Tax Collector plus one (`boss.parts`, `bossDef`), Training supply tile. Numbers from 1,000,000 are shown short (`fmtBig`). Leaderboard tab INFINITE: table `infinite_scores` (additive; apply `worker/schema.sql` to D1), `POST /api/infinite`, `GET /api/infinite/board`; without the table the old board and posting still work. `CFG.targetsTurbo` retuned: hazards about 1.4x the mission before. Daredevil starts x1.2, grows 0.1.

Older versions, server and data details, bot results: `NOTES.md` (grep it, don't read it whole). Never rename the PBKDF2 salt `deepest-space|`, localStorage keys, D1 names or SCORE_SEASON. After each release, keep only the current version here and move the previous status to NOTES.md.
