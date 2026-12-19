# Deepest Space repo

- `index.html`: the whole game (source of truth for code). Live artifact: https://claude.ai/artifact/QQGfyrWbjddq7EFSHrwqe9 (slug bd81f443-098d-4f83-a7bd-b247d504b5ea, public).
- `tools/`: bot sim and rules tests (Node 18+, no packages). See `tools/README.md`.
- `worker/`: Cloudflare Worker API (accounts, cloud run, leaderboard, Send Log relay) + D1 `deepest-space`; config in `wrangler.jsonc`. Live at https://deepest-space.sixths.workers.dev; a push to main deploys it once the repo is connected in Cloudflare. Tests: `node tools/worker_test.mjs`, `node tools/browser_test.mjs` (needs playwright-core and gsap in /tmp/pw).
- The Discord webhook is a Worker secret (`DISCORD_WEBHOOK`). Never put a webhook URL in this public repo.
- `worker/season.js` and `SCORE_SEASON` in index.html reset the "Latest patch only" board: raise both only when Sam says so.
- Names: `worker/names.js` and the inline copy in index.html must match. New words must be school-safe in every pair.

## Build workflow (cheap: no file contents through chat context)
1. `git clone --depth 1` this repo to /home/claude/deepest-space (don't pull the game from the artifact).
2. Edit `index.html`; back it up first (`cp index.html /tmp/index.bak.html`).
3. `node tools/logic_test.js` and `node tools/sim10.js --runs 500 --procs 2`.
4. Commit and push (`git -c push.negotiate=true push`).
5. Publish with the artifact `publish_files` tool from the file on disk (as: index.html, path: /home/claude/deepest-space/index.html), not by pasting HTML.

Status (v0.10.23): the board lists every score while it has under 10 players (`ALL_SCORES_UNDER` in worker/index.js), then one row per player; `/api/player` gives a tapped player's top 5. logic_test passes 296; `node tools/ui_test.mjs` checks game screens in Chrome (same setup as browser_test); `node tools/fuzz_saves.js` checks that saves load at every step of bot runs. One mode: the multi-action (internal 'turbo') rules; `CFG.standardEnabled=false` keeps Standard's code and tests but hides it. `CFG.targetsTurbo` is the live target list (bots win about 43%). Crew carry `when:'play'|'end'`: On play = fixed when the card lands, shown live; Mission end = anything that can change later and every multiplier, shown only in scoring. Cards hold several Tech in `card.ups` (helpers `hasUp`, `upsOf`, `isBoost`; Wild, Shifter and Numberless exclude each other). Crew slots come from `crewSlots(R)`; ask `crewFits(R,id)` whether a crew can join (The Bosun fits even when full). A play's day cost is `playDays(card,ci,P)` (2 for an off-color Booster under Open Boosters). Music is fixed by `MUSIC_CFG.steady` (null = follow the action and the intense loop again). Use `isBoost(c)`, not `c.w`, when an effect counts Boosters. Before a build, `cp index.html tools/old/index.v<current>.html` if you want future save-migration tests.
