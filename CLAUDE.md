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

Status (v0.13.0, not pushed or published yet): Row match (3 routes with the same number in a row: +`CFG.rowMatch3` 10 Points per card; 4 routes: `rowMatch4` 15; `rowMatches`, `rowPay`; pop animation `rowPops`) and the System bonus (every planet gets half the lowest planet's level, rounded down: `sysLv`, `effLv`; `lowLv` is the true lowest; Deep Space and milestones use own level). Meteor Shower: first number card per route loses Points = mission number. Clone can be skipped (SKIP button), Cartographer lets a copy go lower (orange glow, `cloneCartoCols`). Discovery / Star Chart alternative: free Tech Crate+ or Planet Survey+; Research Grant retired. Conductor is rare xMult; new crew `choreographer`, `repeater`. `R.rv=13` marks migrated saves. `CFG.targetsTurbo` = 40,60,85,120,165,250,385,520,760,1080,1450,2100; `CFG.infGrowth` 2.8.

UI (v0.13.0): all four route stacks share one layout (nth cards level); tapping a route's cards with nothing selected opens the all-routes view `#xp`; `.fs`/`.fm` shrink to fit (MutationObserver). Lag fix: never `gsap.killTweensOf(el,'prop')` on a tween that may not have ticked (it stays in the timeline for ever and is retried every frame); kill the whole tween. Title canvas: `homeDraw` clears first and `homeRestore` rebuilds sprites on return (phones can drop offscreen canvases).

Older versions, server and data details, bot results: `NOTES.md` (grep it, don't read it whole). Never rename the PBKDF2 salt `deepest-space|`, localStorage keys, D1 names or SCORE_SEASON. After each release, keep only the current version here and move the previous status to NOTES.md.
