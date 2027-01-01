# Deepest Space: sim and test tools (updated for v0.12.0)

These scripts run with Node.js 18 or newer and need no packages. They load the game's real rules from the `<script id="logic">` block inside the game's HTML file, so put them next to a copy of the game.

## Where the game file goes

The scripts read `../index.html` (the game at the repo root) by default. To use another copy, set `EXPEDITIONS_HTML=/path/to/index.html`.

`logic_test.js` also loads old game versions for the save-migration tests from `tools/old/` (`index.v0.6.html`, `index.v0.7.html`, `index.v0.9.1.html`). Those backups were not saved, so those save-migration tests are retired (they print RETIRED). The harness resets CFG after a failed test so one failure no longer cascades.

## fuzz_saves.js
`node fuzz_saves.js [runs=60]`: plays bot runs (odd ones with forced new crew and Discoveries) and saves + parses after every action; exits 1 if any state is unloadable. v0.12.0: a second set (runs/2) continues into Infinite with Body Doubles, crew levels, Research Grants and Training (deep runs are forced by winning the early missions) and also checks that crew order, levels, pending picks and the hazard plan round-trip.

## ui_test.mjs
`node ui_test.mjs`: in-browser checks of game screens (steady music, Open Boosters, deck view tabs, The Bosun, hold on the add-Tech screen). `browser_test.mjs` also covers builds/Details, run-log upload, stuck logs and Report a problem (screenshots go to SHOTS). Needs playwright-core and gsap in /tmp/pw.

v0.12.1: the last block plays the new Starport at 360x640 and 390x844 (4 + 4 tiles fit, the upgrade tile, Training+, the Aurum pick, the Restock card) and writes `v0121.png` to SHOTS. The fuzz has a third set (RUNS/3) with Restock, The Dispatcher and The Importer that buys and rerolls both rows every visit. Both bots buy the upgrade tile, take the Aurum pick and reroll to refill with Restock (at most 3 rerolls a visit).

v0.12.0: a block runs at 390x844 and 360x640 (win screen Continue / End Run and reload, pending picks and their chips, Body Double with full crew, Training, Research Grant, Infinite labels, the mission 24 double hazard, short big numbers, the Infinite board with a mocked API, sideways fit) and writes the combined sheet `v012.png` to SHOTS.

## news_test.mjs
`node news_test.mjs`: v0.16.0 checks in Chrome (same setup as ux_test): the "Big changes" banner, button and panel, `zr_news` for new and returning players, NEW/CHANGED pills.

## tutorial_test.mjs
`node tutorial_test.mjs`: v0.15.0 checks in Chrome (same setup as ux_test). v0.15.2 adds the Fuel step, the new-route tip and retried missions (suggestions followed to a clear, random states). The whole tutorial into mission 4, forced steps blocking other input, miss and retry, reloads, the real save / best score / network kept untouched, the first-launch offer, a simple player clearing the three fixed deals, and the crew recap.

## tablet_test.mjs
`node tablet_test.mjs`: v0.11.10 checks in Chrome (same setup as ux_test). Tablet layout (min-width 600 and min-height 700): column width, hand card size, no horizontal overflow, hand / deck / discard on screen at 744x1133, 810x1080, 1024x1366 and rotated, 390x844 unchanged; every Starport popup and mission tooltip fully on screen with the caret on the tapped tile; a hand-to-route drag at 810x1080; rotating mid-game; title, How to Play, card browser, pack opening and result fit.

## ux_test.mjs
`node ux_test.mjs`: v0.10.25 checks in Chrome (same setup as ui_test: playwright-core and gsap in /tmp/pw). The streak effect (one canvas `#skfx` behind the hand: layer at streak 2/4/6/8, nothing on the cards, break sputter, empty hand, reduced motion), the title buttons at 360x640 / 390x844 / 430x932 (fresh and with a run), the new-version notice (title and Starport, never mid-mission, tap keeps the run), a new run on an old page (reload then straight into the run, no loop, failed/slow/odd version.json just starts, confirm asked once) and the Back gesture (panel, layers, mid-run, forced choice, title). Its server serves an old copy of the game plus a `version.json` it can break.

## export_icons.mjs: icons as PNG files
`node export_icons.mjs` (same setup as ui_test) renders every insignia from `../index.html` to transparent 192x192 PNGs in `../icons/` (crew incl. disabled, Discoveries, Tech, hazards, supplies, the four planets), named by player-facing name (`The Gambler.png`; the specs sheet Icon column loads them from raw.githubusercontent.com by the name in column A, so a rename needs a new export), plus `icons/index.json` (`[{name, cat, id, file}]`). The folder is rebuilt each run; files over 40 KB are reduced in colour precision. Also writes a contact sheet to `/tmp/shots/icons.png` (`SHEET=` to change). Run it again after adding or redrawing an icon.

## log_summary.mjs: automatic run log summary
No packages, no D1 login needed: it works on rows exported by any SQL connector.
```
node log_summary.mjs --sql [--since <epoch ms>] [--logs]   # prints the SELECT statements to run
node log_summary.mjs data.json [--logs logs.json]          # prints the tables
```
`data.json` is `{"run_logs":[...rows...],"mission_builds":[...rows...]}` (the rows the two SELECTs return; the SELECTs leave out the run text and the route cards, so the output is small enough to paste). Tables, first for everyone except Sam and then for Sam (player_id 1, Crimson Platypus 00, plus rows with no player on any device id player 1 used): runs, win rate and version split; by mission (attempts, clear rate, Hull lost = failed attempts, median score and score/target); crew (offered, bought, pick rate, clear rate and median score/target with and without it; under 30 runs is marked "hint only"); abandoned runs by last mission; reported runs. The "refills after a single card" table needs the run text, which is large: it is only filled when you also pass `--logs logs.json` (`{"run_logs":[{"run":"..","log":".."}]}`, from `--sql --logs`; save that export to a file instead of pasting it into a chat). `node log_summary_test.mjs` is the fixture test.

## sim10.js: the bot simulator

Plays full 12-mission runs with a bot and prints the win rate, clear rates and other stats.

```
node sim10.js --runs 1000 --seed 1 --arch wide
```

Options:
- `--runs N`: number of runs.
- `--seed N`: starting random seed. The same seed gives the same runs.
- `--arch NAME`: strategy bot: `generalist` (default), `deep`, `wide`, `balanced`, `planet`, `tech`, `booster` or `economy`.
- `--mode turbo|standard`: rules (default turbo since v0.10.19: the multi-action rules are the only mode players see; `--mode standard` still runs the old Standard rules, switched off in the game by `CFG.standardEnabled=false`). Turbo uses a Turbo bot (chains good plays from hand and the pile top, refills when nothing worthwhile is left, plays for the streak, and aims for Marathon's 5th play and Grand Tour's 4 routes when it owns them).
- `--procs N`: number of processes to use (2 is a good default).
- `--force crew:ID,tech:ID,disc:ID`: always give the bot these items.
- `--forceAt N`: start forcing them from mission N (e.g. 4).
- `--boss ID`: that hazard (e.g. `supergiant`) at missions 3, 6 and 9, to compare hazards.
- `--cfg '{"targets":[...]}'`: override CFG values for this run only.
- `--cn '{"caravan":0.2}'`: override crew numbers (CFG.cn) for this run only.
- `--noplanet`: the bot never buys Planet Surveys.
- `--json out.json`: also save the results as JSON.
- `--quiet`: print less.
- `--infinite` (v0.12.0, with `--mode turbo`): a run that wins mission 12 continues into Infinite until the hull is gone, buys Training, and the report adds the distribution of the highest mission cleared. Both bots take pending picks (free level, Body Double, Research Grant) in every run. `runOne(seed,{infinite:true})` returns `cleared`.
- `--bot smart`: use the smart bot (smart10.js) instead of the old one (default `old`, still the one used to fit targets).
- `--x`: also record final crew counters (growers) and shop offered/bought per item in the result (`A.x`, in the `--json` file).

## tune10.js: target fitter

Adjusts the 12 mission targets so the bot's first-try clear rate falls smoothly from about 95% (mission 1) to about 60% (mission 12). It prints the win rate, clear rates and suggested targets after each round. Copy the last `targets` line into `CFG.targets` in the game (by default it tunes and prints `targetsTurbo`, which goes into `CFG.targetsTurbo`).

```
node tune10.js generalist 800 4
```
Arguments: strategy, runs per round, rounds. The default is `--mode turbo` (fits `CFG.targetsTurbo`); `--mode standard` fits the old `CFG.targets`. Set `T0='[45,65,...]'` to start from your own targets.

## force10.js: item impact scan

Gives the bot each crew, Tech and Discovery in turn, from mission 4, and prints how much each one changes the win rate compared with not forcing anything. Items beyond about ±15 points are the ones to look at.

```
node force10.js 500 generalist
```
Arguments: runs per item, strategy, then any extra sim10 options (e.g. `--mode turbo`, `--cn '{"marathon":0.2}'`). Standard skips the Turbo-only crews; with `--mode turbo` every item is scanned. Set `CSV=/path` to append `category,id,mode,delta` rows. Set `ITEMS=crew:sprinter,disc:darkstar` to test only those. A full scan takes a while (one sim per item).

## logic_test.js: rules tests

Checks every rule, crew, Tech, Discovery, save migration and tuned number (217 tests at v0.10.1).

```
node logic_test.js
```
Each test prints `ok`, or FAIL with the reason. It stops at the first failure. Some older tests deliberately pin older numbers, and one test checks the numbers that actually shipped.

## Turbo hooks (v0.10.3)

`newRun(rng,'turbo')` / `newVoyage(deck,n,rng,pids,{mode:'turbo'})`. Turbo actions: `playCard`, `playFromPile`, `discardCard`, `destroyTop(V,pids)`, `refillHand(V,pids)` (all keep `V.phase==='play'`); `canRefill(V)`, `turboCanAct(V,pids)`. Counters live in `V.tb`. Numbers: `CFG.turboStreak`, `CFG.cn.chainreaction / marathon / marathonEvery / grandtour / demolition`. sim10, tune10 and force10 take `--mode turbo` (Turbo bot in sim10.js: `playMissionTurbo`). Env `NODESTROY=1` stops the Turbo bot from ever destroying (to test Demolition).

## smart10.js: the smart bot (`--bot smart`, for rating cards)

Plays toward its crew. Every action is scored by projecting the finished board (hand cards that still fit + an expected share of the unseen deck, limited by the days left) and running the game's real `L.scoreVoyage` on it (owned crew, planets, Tech, counters). It compares plans (which routes keep growing), and only uses what a player sees (hand, pile, unseen counts, never the deck order; `SMART_PEEK=1` re-decides with a shuffled deck and throws if the decision changes). Value J = 3 x target x P(clear) + 0.4 x projected score + growth, so points past a safe finish are worth little and growth takes over. Growth is one table (`GROW` in the file): investor (Boosters in the pile at mission end), saboteur (negative routes), trophycase / longhaul (8+ card routes), daredevil (clears with 2 or fewer routes), odometer (clears), and protection for burnout (2s and 10s), reservetank (per discard) and rationer (per refill). Value = permanent gain x future targets x missions left (0 on mission 12), x0.5.
Shop: each offer is valued on the last 2 final boards re-scored with the offer applied (+ growth); pick = softmax over the top 3 and 10% fully random buys; it may sell a non-forced crew for a better one (never a forced one). Per item offered/bought counts are in `A.x.items` (with `--x`).
Tuning knobs: env `SMART='{"q":0.75,"gDisc":0.5,...}'` (see `PARAM`). Cost about 9x the old bot's CPU per run (about 0.4 s). Its base win rate is far above the old bot's (about 75% vs 44%), so for crew deltas scale the targets for this bot only: `--cfg '{"targetsTurbo":[...x1.3...]}'` gives about 43%.
Trial script idea: `--runs 500 --procs 2 --x --bot smart --force crew:ID --forceAt 4 --cfg ...`. Note: the game itself still uses Math.random in a few places (Planetary Alignment, Wild/Dark choices), so runs repeat exactly only with a seeded Math.random (`node -r seedrand.js`); the old bot's default output is byte-identical with it.

## v0.11.8 notes
- v0.16.0: row match is gone (full rows are a base rule, the bots' `rowValue` counts them); the bots play the free Booster and never discard it.
- v0.11.9 (superseded by v0.16.0 for row match): matching and row match are crew-only (The Matchmaker, `CN.matchmaker` 3 Distance per route; Mirror Pilot id `rowmatch`, `CN.rowmatch` 0.15 Warp per matching route in a row). There is no `CFG.match` / `CFG.rowMatch` any more; try values with `--cn '{"matchmaker":4}'`.
- The bots handle Clone's pending placement (`botClone` in sim10.js: the copy goes where the finished board scores most) and never use End Mission. The smart bot's look-ahead does not model Clone's copy (it only sees the real result after the copy is placed).
- `ui_test.mjs` ends with the v0.11.8 checks (End Mission confirm, Dark Star prompt, Clone choice incl. reload and undo, match popups) and writes four 390x844 shots plus the combined `/tmp/shots/partA.png`. `SKIPMUSIC=1` skips the 14 s music check.
- `CFG.targetsTurbo` is [40,60,80,130,180,200,385,500,570,975,1275,1310] since v0.11.9 (deliberately harder from mission 4; the old list [58,88,85,...] gave the generalist bot about 40% without the baseline bonuses).

## v0.11.11 notes
- The bots count Tax Collector per-card Fuel and The Completionist's extra Fuel in their estimates, and use the Demolitions Expert through `L.demoCol`. The smart bot's growth table follows the new Chief Engineer / Investor / Collector rules.

## release.js: bump the version and run every test
```
node release.js 0.11.10 [--season] [--no-bump] [--sim]
```
Refuses a bad or non-increasing version before changing anything. Otherwise it copies `index.html` to `tools/old/index.v<current>.html`, sets `VERSION` in `index.html` and `version.json`, and with `--season` raises `SEASON` (worker/season.js), `SCORE_SEASON` and sets `SCORE_SEASON_FROM` to the new version (the tests read the season values from the files, nothing to hand-edit). Then it runs logic_test, worker_test, log_summary_test, fuzz_saves and (if playwright-core and gsap are in /tmp/pw, or `PW_DIR`) ui_test, ux_test, browser_test, title_test and news_test, printing one line per passing suite and only the failing lines for a failure; exit code 1 if anything failed. `--no-bump` only runs the tests; `--sim` adds one sim10 win-rate line (300 runs). It never commits, pushes or publishes.
