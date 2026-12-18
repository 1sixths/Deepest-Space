# Deepest Space: sim and test tools (updated for v0.10.20)

All four scripts run with Node.js 18 or newer and need no packages. They load the game's real rules from the `<script id="logic">` block inside the game's HTML file, so put them next to a copy of the game.

## Where the game file goes

The scripts read `../index.html` (the game at the repo root) by default. To use another copy, set `EXPEDITIONS_HTML=/path/to/index.html`.

`logic_test.js` also loads old game versions for the save-migration tests from `tools/old/` (`index.v0.6.html`, `index.v0.7.html`, `index.v0.9.1.html`). Those backups were not saved, so those save-migration tests are retired (they print RETIRED). The harness resets CFG after a failed test so one failure no longer cascades.

## fuzz_saves.js
`node fuzz_saves.js [runs=60]`: plays bot runs (odd ones with forced new crew and Discoveries) and saves + parses after every action; exits 1 if any state is unloadable.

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
- `--cfg '{"targets":[...]}'`: override CFG values for this run only.
- `--cn '{"caravan":0.2}'`: override crew numbers (CFG.cn) for this run only.
- `--noplanet`: the bot never buys Planet Surveys.
- `--json out.json`: also save the results as JSON.
- `--quiet`: print less.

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
