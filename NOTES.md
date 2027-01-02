# Technical notes (read only when a task needs them; grep, don't read whole)

## v0.16.0 bot results
- Generalist (`sim10.js --runs 600`): 13.7% (v0.15.3: 14.5%); missions 1-3 first try 94 / 90 / 78% (was 93 / 90 / 77%), so targets were left alone. Smart bot (2 x 400 runs): 41% (v0.15.3: 44.7%).
- `force10.js 300 generalist --bot smart`, before tuning (base 43%): Drummer +25 (30 Points, +3), Broadcaster +21.7 (v0.15.3 version -0.3), Purist +20.7 (v0.15.3 version +2.7), Daredevil +16 (v0.15.3 +11.3), Choreographer +15, Completionist +11, Governor +10.3, Formation Lead +9.7, Recruiter +9.7, Collector +8.7, Drifter +6, Banker +5.7, Saboteur +5, Endurance +3.3, Long-Hauler +2.7, Loadmaster +2.7, Terraformer +2, Astronomer +2, Deep Ranger 0, Conductor -1, Safety Officer -1.7, Parade Marshal -5, High Roller -17.7 (-14.7 at 0.15; bots still play Boosters early).
- Tuned: The Drummer 20 Points, +2 (+9.7; 30 and +2 gave +17.3). The Purist is uncommon, 7 credits (at common the smart bot's base win rate leaned on it: 30% when it only echoed the highest single number). Choreographer at 0.15 growth: +5.3 (not shipped). Point Pilot is +29.7 (v0.15.3: +27.7), not changed.
- Forced from mission 4 (400 runs): wide with Parade Marshal + Choreographer + Conductor 50.5%, wide + Broadcaster 65.3%, deep + Daredevil 57%, no planets 45.5%, no planets + Drifter 48.8% (base about 45%).
- `release.js` runs the suites side by side (`--serial`, `--only=a,b`).

## v0.15.3 status
Status (v0.15.3): tutorial tips. GOT IT tips sit just above the route totals (`tutTipSpot`), name End Mission under 3 days left, and the "Play anyway" popup keeps END MISSION lit and tappable through a hole in the dimming (`confirmDlg(..., spotEnd)`, `#dlgspot`). No balance, rules or save-format change.

## v0.16.0 bot results (one pass, no tuning)
- `sim10.js --runs 300`: 17.3% (v0.15.3 game with its own sim10: 13.0%). Smart bot, 100 runs: 40.0% (no v0.15.3 comparison).

## v0.15.2 status
Status (v0.15.2): tutorial fixes. Streak wording; a Fuel step right after mission 1's first card (`m1f`); a "nothing fits" tip names a colour when a new route is possible; a retried mission (`R.tut.retry`) skips info steps and the mission 1 reveal, then hints the next play (`tutMove` pure, `tutSuggest`); free-play tips are placed off the hand and deck (`tutHintSpot`). No balance, rules or save-format change.

## v0.14.0 bot results (one pass, no tuning)
- Generalist (`sim10.js --runs 600 --procs 2`): 15.8% (v0.13.1: 19.5%).
- `force10.js 500 wide --bot smart`: base 46.6%, Conductor forced 57.6% (v0.13.1: 35.8% / about 67%).
- Two-route Daredevil (`--arch deep --force crew:daredevil --forceAt 4`, 600 runs): 54.8% (v0.13.1 page: 54.3%).
- Infinite, highest mission cleared (median / 90th / max), v0.14.0 then v0.13.1: wide + Conductor (smart, 500) 15/30/39 vs 15/21/27; two-route Daredevil (600) 13/15/33 vs 13/15/21.
- `force10.js 500 generalist --bot smart`, base 46.8%: Governor +34.8, Terraformer +16.6, Tinkerer +4.6, Supply Line +4.8, Gilded +3.2, Overcharged +3.2, Slipstream +0.6.
- v0.14.1: The Governor adds 50% (was double). Same test: +18.8 (base 44.0%); The Astronomer +4.4 in the same run.
- Crewless smart bot (no scoring crew; `crewless` / `wide` options of `runOne`), 600 runs, wide: v0.14.0 18.0% (crew allowed 42.0%), v0.13.1 16.7% (40.7%). Missions 7-12 targets +10/20/30%: crewless 13.0 / 8.3 / 6.3%, crew 32.0 / 25.0 / 20.0%.

## v0.13.1 bot results (one pass, no tuning)
- Generalist (`sim10.js --runs 600 --procs 2`, old bot, turbo): 19.5% (v0.13.0 game under its own sim10: 22.7%).
- `force10.js 500 generalist --bot smart` (from mission 4; win-rate points against base 36.2%): The Astronomer +7.2, The Space Hog +3.4 (the bot never sells it).
- `force10.js 500 wide --bot smart`, base 35.8%: The Conductor (growth 0.1) +31.0.

## Previous status (v0.15.1)

tap a route's cards = all four routes expand in place (`G.xr`, `#board.xr` is the one scroller, everything stays playable; the `#xp` view is gone); press and hold a route card for details. Tutorial (`R.tut={v,ack,tips,off,done}`): Starport tour (`TUT_SHOP1`, `s2i`), "nothing fits" tips (`tutStuckTip`, free play, missions 1-3). Unplayable buried pile cards are dimmed (`.bur`). No balance or save-format change.

## Previous status (v0.15.0)
tutorial (3 fixed missions, `R.tut={v,ack,tips,off,done}`, own keys `expeditions.tut.v1` / `expeditions.tutseen.v1`; script `TUT_SCRIPT`/`tutStep`, one input guard `tutAllow`; never touches the real save, best score, scores, run logs or cloud) and a crew score recap on every result (`crewRecap` = total minus the re-score without that crew; effects that only act in the Starport show 0). Browser tests set the seen flag so PLAY skips the first-launch offer. `R.rv=14`, `R.tut` is optional.

## Previous status (v0.14.1)
growing Tech (`card.gr={techId:count}`, value = base + step x count; `techAmt`, `commitGrowth`; copies use the start value, Echo grows twice); `TECH_GROUPS` (one per group), max 4 Tech, replace flow (`techResult`, `packApply(R,id,out)`); Supernova `retired`, Wild rare; Tech Crates show 4 / 5. Discovery `testlab` (one reroll of the Tech choices and of the cards). Crew `terraformer` (free planet pick, `R.pend` `{k:'terra'}`) and `governor` (+`CN.governor` 50% of the highest planet's own level bonus, whole Points; v0.14.0 doubled it). Restock: first reroll free (`rerollPrice`). `conductorGrow` 0.05. `R.rv=14`. Build records carry optional card `g` (needs the worker deployed).

## Previous status (v0.13.1)
System level = the lowest planet's level (`sysLv`; each gives every route +`CFG.sysChips` 1 Point per number card and +`CFG.sysWarp` 0.1 Mult, `sysGain` / `planetGain`; The Astronomer multiplies it, `astroF`; Deep Space and milestones use own level); chip `.syschip` in `#drow`, fifth Starport tile, `SYS_ICON`. Crossbeam: its card is wild for row matches (`rowGroups`; at most one base match per row; Mirror Pilot counts it for one number), no Mult. `conductorGrow` 0.1. New crew `astronomer`, `spacehog` (sell value in `R.cs.spacehog`; every sale goes through `sellOf`, a rehire resets via `hogReset`). Hidden tab: `audioHide` / `audioShow` (fade `OUT`, drop voices, suspend). Infinite board rows open `GET /api/infbuild?id=<rowid>` (worker, no schema change).

UI (v0.13.x): all four route stacks share one layout (nth cards level); tapping a route's cards with nothing selected opens the all-routes view `#xp`; `.fs`/`.fm` shrink to fit (MutationObserver). Lag fix: never `gsap.killTweensOf(el,'prop')` on a tween that may not have ticked (it stays in the timeline for ever and is retried every frame); kill the whole tween. Title canvas: `homeDraw` clears first and `homeRestore` rebuilds sprites on return (phones can drop offscreen canvases).

## Previous status (v0.13.0)
Row match (3 routes with the same number in a row: +`CFG.rowMatch3` 10 Points per card; 4 routes: `rowMatch4` 15; `rowMatches`, `rowPay`; pop animation `rowPops`) and the System bonus (every planet gets half the lowest planet's level, rounded down: `sysLv`, `effLv`; `lowLv` is the true lowest; Deep Space and milestones use own level). Meteor Shower: first number card per route loses Points = mission number. Clone can be skipped (SKIP button), Cartographer lets a copy go lower (orange glow, `cloneCartoCols`). Discovery / Star Chart alternative: free Tech Crate+ or Planet Survey+; Research Grant retired. Conductor is rare xMult; new crew `choreographer`, `repeater`. `R.rv=13` marks migrated saves. `CFG.targetsTurbo` = 40,60,85,120,165,250,385,520,760,1080,1450,2100; `CFG.infGrowth` 2.8.

UI (v0.13.0): all four route stacks share one layout (nth cards level); tapping a route's cards with nothing selected opens the all-routes view `#xp`; `.fs`/`.fm` shrink to fit (MutationObserver). Lag fix: never `gsap.killTweensOf(el,'prop')` on a tween that may not have ticked (it stays in the timeline for ever and is retried every frame); kill the whole tween. Title canvas: `homeDraw` clears first and `homeRestore` rebuilds sprites on return (phones can drop offscreen canvases).

- v0.13.0 balance (supersedes the Part A numbers): System bonus = floor(lowest planet / 2), targetsTurbo 40,60,85,120,165,250,385,520,760,1080,1450,2100, infGrowth 2.8. Lag cause found: `bump()` killed tweens by property, leaving zombie tweens (10 missions: script 40 -> 97 ms/s; after 40 missions on the title 238 ms/s vs 67 fresh; fixed: 6 live tweens, title 38 ms/s).
## Previous status (v0.12.1)
Starport top row = 3 crew + 1 specific upgrade (`k:'up'` in `R.sp.crew`: a planet level `CFG.upPrice.planet` 7 or a named Tech 8, straight to the card pick); research row (header RESEARCH) always 4 tiles: Tech Crate, Planet Survey, 2 random (`rollSupplyTile(R,rng,slot,others)`; at most one Recruit Call, always Plus). Mission-cleared credits are capped at `CFG.creditClearCap` 12. Discovery `restock` (rerolls refill bought slots). Aurum Lv 3 is a pending pick (`R.pend` `{k:'aurum',kind}`), not a tile. The Importer upgrades one basic research tile to Plus at the basic price (`t.imp`, `sp.imp` = uses). Training+ (13, two different crew; `pk.got`). `CFG.targetsTurbo` raised for missions 6-12.

## Previous status (v0.12.0)
Discarding no longer breaks the streak (destroying the pile top and refilling still do). Planets have no level cap; Deep Core is `retired` (never offered, still loads). Crew levels (`R.clv` / `V.clv`, key -> level) and Body Double: a double is the key `id_2` in `R.patrons`; effective numbers come only from `crewNow(p,cs)` / `crewSum` / `lvOf` (`baseId`, `NO_LEVEL`, `NO_COPY` via the `noLevel` / `noCopy` flags). Pending picks `R.pend` (`double`, `grant`, `level`) are taken in the Starport. Infinite (`R.infinite`, `R.cleared`, `continueInfinite`): missions 13+ with `targetFor` (`CFG.infGrowth`, `infSteep`, `infFrac`), hazards from a bag of 8 planned by `ensurePlan`, every 12th Tax Collector plus one (`boss.parts`, `bossDef`), Training supply tile. Numbers from 1,000,000 are shown short (`fmtBig`). Leaderboard tab INFINITE: table `infinite_scores` (additive; apply `worker/schema.sql` to D1), `POST /api/infinite`, `GET /api/infinite/board`; without the table the old board and posting still work. `CFG.targetsTurbo` retuned: hazards about 1.4x the mission before. Daredevil starts x1.2, grows 0.1.

## Previous status (v0.11.18)
Tech text rewritten (no "On play" / "Mission end"; effects and timing unchanged). Number Discoveries stack as repeated ids in `R.discoveries` (`stack` on the entry: Deep Pockets 2, Long Mission / Quartermaster / Escape Pod / Extra Berth unlimited; `discCount`, `discMax`, `discText`). New hazard Supergiant (`targetMult` 1.4; every target goes through `targetFor(mode,n,boss)`). Leaderboard week = rolling last 7 days (tab "7 DAYS"; param still `week`). Lone Wolf tooltip shows its current Mult (`stat(cs,V,R)`). `tools/export_icons.mjs` writes `icons/` (not served: `.assetsignore`).

## Previous status (v0.11.17)
crew text rewritten (no "On play" / "Mission end" in crew text; Tech and planet text keeps it). Reverse Course: equal numbers leave a route's direction open; the first different one sets it (`colDirection`). Solo Engineer +75% (`CN.loneBoost`), Steady Hand pays every run of 4+ (`unbrokenCards`), Tinkerer 0.4, Diplomat per number card, Surveyor pays number cards only, Mirror Pilot 0.3 to the matching routes only, Navigator counts any card and does not echo; Surveyor, Closer, Steady Hand and Diplomat repeat with Echo; Broker only on positive routes; Relay counts the cards on its own route. Crew `tag` in `CREW_TAGS` (7 tags removed from Deep / Wide).

## Previous status (v0.11.16)
Point Pilot echoes the first number card played on each ROUTE (`V.firstNums`; `V.firstNum` stays for Launch Chief). Echo texts read "+1 Echo" (counting unchanged). The Broadcaster is +0.25 per filled row (`CN.bcast`). New crew Launch Chief (`lc` free Booster card under the mission's first number card), Afterburn Engineer (double Booster Mult, +10 Fuel per Booster in `routeFuel`), Wing Commander. Crew have a `tag` (`CREW_TAGS`); Starport and Recruit Call show clash lines (`CREW_CLASHES` / `crewClashes`).

## Previous status (v0.11.15)
player words are Points and Mult (code ids, CN keys, save keys and log short codes keep dist/warp names). Tech only adds Points or Mult (repeats apply in full); only crew multiply (xMult). Supernova is +2 Mult (rare, Mission end); new Tech Slipstream (+0.3 Mult to every positive route), Supply Line (+10 Points to every route with 3+ cards), Crossbeam (+0.4 Mult to every route with a card in its row), gathered across routes by `techTriggers` in `scoreVoyage`. Description amounts are colored at render time by `amtText` / `amtHTML` (`.am-p` / `.am-m` / `.am-x`).

## v0.11.18 bot results
Generalist (old bot), 1,000 runs, seed 1, --procs 2: 16.6% (the v0.11.17 file under the same sim10: 15.9%). First-try clear % missions 1-12: 92.1 86.7 73.8 86.0 82.5 77.4 69.5 63.7 54.4 53.8 41.9 32.8.
Hazard check: `--bot smart --boss <id>` (that hazard at missions 3, 6, 9), 600 runs each, seed 1. Supergiant stays at targetMult 1.4 (inside the range of the others).

| hazard | win % | first-try M3 | M6 | M9 |
|---|---|---|---|---|
| solar | 55.2 | 89.7 | 96.1 | 89.8 |
| nebula | 54.7 | 85.0 | 93.7 | 84.6 |
| asteroid | 48.7 | 82.0 | 86.7 | 71.2 |
| blackhole | 54.3 | 89.7 | 92.5 | 85.0 |
| gravity | 51.2 | 85.8 | 94.5 | 83.4 |
| meteor | 44.0 | 59.0 | 83.1 | 70.0 |
| ion | 56.7 | 87.0 | 94.1 | 86.5 |
| supergiant 1.4 | 55.2 | 79.7 | 90.3 | 74.1 |

## v0.11.15 (Points and Mult)
Bot check, generalist, 1,000 runs each, seed 1, --procs 2, forced Tech from mission 4 (`--force tech:<id> --forceAt 4` puts it on ONE random number card without Tech). Nothing was tuned from this.

| run | win rate |
|---|---|
| v0.11.14 game, v0.11.14 bot | 18.2% |
| v0.11.15 game, v0.11.14 bot | 14.9% |
| v0.11.15 game, v0.11.15 bot | 13.9% |
| + forced Supernova | 19.7% |
| + forced Slipstream | 18.5% |
| + forced Supply Line | 21.9% |
| + forced Crossbeam | 18.0% |
| v0.11.14 game + forced Supernova (x1.8), old bot | 22.4% |

First-try clear % by mission 1-12 (unforced):
v0.11.14: 93.1 89.8 76.2 85.0 80.1 74.9 65.1 62.2 55.7 48.0 39.1 36.4
v0.11.15: 93.1 89.8 76.2 85.1 81.7 74.8 65.8 61.1 53.9 46.2 37.0 29.2
The gap is in the late missions (mostly 9-12); likely the loss of multiplying Supernovas, not isolated by a test.

## Previous status (v0.11.14)
signed-out players get a leaderboard prompt on the run-end screen (signing in from it keeps only that run's guest scores); the hazard Discovery picker can be minimized; Planet Survey+ is 1 of 3, Recruit Call+ 1 of 4 at 25/50/25; rare Survey option = +2 levels to the lowest planet (`pk.low`); buried Recyclables stack normally with a wider strip; new crew Dispatcher, Importer, Amplifier (appended at the end of PATRONS so log short names stay stable). Bot win-rate runs: only for bigger tuning/card batches or when Sam asks.

Previous status (v0.11.12): one portrait layout on every screen. Any window 600+ wide scales the column to its height (`tabScale()`, `--k` 0.6 to ~1.5; below 1 under 700px tall), starfield on `body` beside it; a sideways phone gets `#turnp` (`phoneSideways()` uses `SCR` = the real window.screen, because the game defines its own `screen()`); The Completionist's extra Fuel = `completeFuel` (1) x `V.n` (bots' preview boards carry `n`). Bot win-rate runs: only for bigger tuning/card batches or when Sam asks, not every build.

## Previous status (v0.11.13)
Tech looks = symbol badge (`TECH_SYM`, shared with the round insignia) + stackable effect layers (`TECH_FX`, only where the big number shows); border/color never changes except Wild. Tractor is shown as Recyclable (id `tractor`). How to Play ends in a GLOSSARY. Deck tab with no run shows the starting deck. Route headers carry color glyphs. Bot win-rate runs: only for bigger tuning/card batches or when Sam asks.

## v0.11.14 bot results (sim10 generalist, 1000 runs, seed 1, forced from mission 4)
Unforced 17.7% (v0.11.13 code: 13.5%); Amplifier 15.5%; Importer 22.9%; both 23.6%. Not tuned.

## Server and data
- Accounts: name from three wheels (168 x 178 approved words, 00-99 without 69; `worker/names.js`) plus a password of 4+ characters. The run follows the player between devices; if two differ, the game asks which to keep. Five wrong passwords lock a name for 10 minutes. No email reset.
- Leaderboard: every mission score while a board has under 10 players (`ALL_SCORES_UNDER` in worker/index.js), then best single mission per player. Daily (Utah calendar day), 7 days (rolling: the last 7 x 24 h; API param `week`), All-time. "Latest patch only" is on by default; season 2 began with v0.11.9, season 3 with v0.11.15 (reset Dec 26, set without a version bump).
- Build details: scores since v0.10.24 carry a build record (D1 `score_builds`, `GET /api/build`). From v0.10.26 also `cs` (scaling crew values, captured before `settleVoyage`) and `bd` per route. Both optional: dropped if bad or too big (cap 12 KB), the score stays.
- Run logs: D1 `run_logs` (one row per run, deleted after 60 days) and `mission_builds` (kept; crew offered, bought, passed on). Read through the Cloudflare connector only. Report a Problem posts to Discord and sets `reported=1`.
- Log summary: `node tools/log_summary.mjs --sql` prints the queries, `node tools/log_summary.mjs data.json` the tables. Sam's runs: player_id 1 (Crimson Platypus 00) plus signed-out runs on the same devices. Crew lines under 30 runs are hints only.
- Scores come from the phone, so they can be faked: `players.hidden = 1` in D1 hides someone.
- Old address deepest-space.sixths.workers.dev = separate Worker from `worker-forwarder/` (deployed by API, not Git).
- Music: `MUSIC_CFG.steady:1` = original track, 112 BPM, `base` .315; `steady:null` brings back the intense loop. Loop tool: https://claude.ai/artifact/WetiSDMJBWe9MYE9KKWfoT (`tools/music-loop-tool.html`).
- Code names: hazards are `boss`; crew ids keep old names (The Navigator = pathfinder). `disabled:true` crew still work for owners.

## Bot results
- Scale (win-rate points against the baseline): Broken 25+, Very overpowered 12+, Slightly overpowered 6+, About average above -4, Slightly underpowered above -8, Very underpowered above -12, then Useless. force10 `--bot smart`, 500-600 runs, forced from mission 4: about +/-3 noise; a full scan takes about 50 minutes.
- v0.11.11 status: crew retune (numbers in `CFG.cn`: saboGrow, divPer, trophyFrom, cometMax, completeFuel); Chief Engineer / Investor grow from positive routes with no Boosters; Point Pilot uses `V.firstNum` (undefined = old save, old rule); Demolitions Expert on (`demoCol`, `destroyTop` puts the card at index 0, `card.dm` is ignored by the climb, `V.dmUsed`); Tour Guide on; Hotshot and Escort disabled; Tax Collector = `perCard` 3 on `routeFuel`; Tractor discards free; Deep Salvage 3; Echo uncommon, Shifter common; `echoable` / `makesEcho` flags + `descHTML` add the echo icon (logic_test checks the flag against real scoring).
- v0.11.11 (600 runs, base 45.8%): Tinkerer +8, Purist +7, Investor +5, Chief Engineer +3, Chief Engineer + Investor +8, Tour Guide 0, Completionist -5. Generalist bot: 13.4% (v0.11.10: 15.0%). Mission 12 first-try clear: 32% with 3 routes, 32% with 4 (old Tax Collector 36% and 32%).
- v0.10.22 outliers: Planetary Alignment +22, Daredevil +20, Saboteur +17 (before its v0.11.11 nerf), The Closer +14, Open Boosters +14, Dark Star +14, Cartographer +13, Treasurer +12 (before its nerf). v0.11.8: Broker +19, Matchmaker +18, Conductor +15.
- Bots can't judge: Reverse Course (they only plan rising routes), 8+ card routes (Long-Hauler, The Collector), 5-card streaks (The Drummer), lined-up rows (Mirror Pilot, The Broadcaster).

## Older versions
Before that, v0.11.10: tablet layout (min-width 600 and min-height 700): #app and .layer widen to min(94vw,72vh,820px), `tabScale()` sets `--k` / `window.TABK` (1 on phones) that one CSS block at the end of the style and layoutMetrics / miniLayout / pileGeom use to scale cards, text and buttons; `placeSheetNear` now works in the .layer's coordinates (the Starport popup no longer clips on wide screens); `tools/tablet_test.mjs` covers it. v0.11.9: matching and row match are crew-only now (no baseline): The Matchmaker (`matchmaker`, On play, `CN.matchmaker` 3: a number on k>=2 routes gives each of its cards +3k Distance; `matchF(P)` is 0 without it, so no pops, hints or breakdown lines appear) and Mirror Pilot (`rowmatch`, rare, On play, `CN.rowmatch` 0.15: same number in the same row on m>=2 routes gives every started route +0.15m Warp, via its `addMult`; its old scores-twice effect is gone; row numbers show on cards while it or Formation Lead is owned). `CFG.match` / `CFG.rowMatch` and the How to Play lines are removed. `CFG.targetsTurbo` = [40,60,80,130,180,200,385,500,570,975,1275,1310] (generalist bot about 40% on the old list without the bonuses, about 15% on this one). "Latest patch only" board reset: SEASON 2 / SCORE_SEASON 2 / SCORE_SEASON_FROM '0.11.9'. New `tools/release.js` (bump + season + all tests). Before that, v0.11.8: new crew conductor (counter `cs.conductor`), broadcaster; Tech `clone` (phase 'clone', `V.clone`, `cloneCols`, `placeClone`; the copy costs no day and leaves the streak alone; bots place it but don't plan for it); Broker x1.15; End Mission button; Dark Star vs Open Boosters prompt (`offVias`, `resolveVia`, `#viap`); game-screen planets are cached stills of the title art (`planetURL(ci)`, `planetSVG` returns an <img>); the discard pile is always fanned (`FAN_MIN` 13, collapses only when it can't fit). logic_test and ui_test counts are printed by `node tools/release.js --no-bump`. v0.11.3: orbit planets spin prograde (surface moves toward +x on the near half, `off=-t*spd`); textures have stratified detail all round the strip (`sx`); button outline/glow scale with `--tgl` (fraction of the wordmark lit, set from the same value as `hrv0-3`). v0.11.2: orbit planets' equator/scroll follows the orbit tilt (`HERO_S.tilt`); Aurum has a ring (back half under the disc, front half over it, same canvas as the planet); the wordmark rim light is an offset copy (`#hrim`), never a stroke (a stroke drew Orbitron's overlapping contours: stray line on the R). v0.11.1: orbit planets: continuous terminator shading (live gradient, light from above the title, `HOME_LIGHT`), one alpha across the bg/fg handoff, steady spin (`homeTexExt` strip + `spd`), seamless texture window, soft wide atmosphere (`homeAtm`). v0.11.0: renamed to Zeno's Reach ("You'll never get there. Go anyway."); API at https://zenosreach.sixths.workers.dev (`wrangler.jsonc` name `zenosreach`; worker ORIGINS keeps the old host); `worker-forwarder/index.js` (own wrangler.jsonc, deploy as `deepest-space`, not part of the main config) proxies /api/* and version.json from the old host and hands localStorage (minus `expeditions.acct.v1` and `expeditions.runlogs.v1`) to the new one as `#handover=<base64url JSON>`, imported before saves load by `handoverApply` (adds missing keys only). Never rename the PBKDF2 salt `deepest-space|`, localStorage keys, D1 names or SCORE_SEASON. Title flow: full-screen tap screen once per page load (`TAPPED`, test hook `window.__skipTap`), first tap unlocks audio and starts music in MENU mode (pad + soft arp only; `m.bassG`/`m.drumG` fade in over one bar at the next bar line when a run starts, out when back at the menu, `musicMenuWanted()`); shared home art canvas `#homebg` (`HOME`, `homeSync`, 30 fps, stops when hidden, static under reduced motion). `HOME_CFG.style` picks the art: 'orbit' (default: stars, nebula, one huge dim corner planet; the four game planets follow the original hero orbit/tilt/swap maths (`HERO_ORB`, `HERO_SEEK` test hook): the far half is drawn on `#homebg` UNDER the opaque near-black wordmark, the near half on `#homefg` OVER it, fully opaque; the letters are lit in a planet's colour (`hrg0-3`/`hrv0-3`) only while it is on the near half, and the tap screen opens in the dark gap) or 'scene' (the first art: four big textured background planets + small SVG planets orbiting in front); change that one value to revert; menu buttons are dark glass glowing in the lit planet's colour (`--tg`, set by the hero). New test: `node tools/title_test.mjs` (also writes the title/menu/mission screenshots). Before that, v0.10.26: the first streak stage (2-3) is a wide blue glow that pulses ~1/s (flare at 2); The Wanderer's badge shows the last route played; Echo reads "Scores twice and triggers effects twice."; Forecast shows the next 2 deck cards (deck box 1.4x wide, `fc2`); the leaderboard Details open every tooltip with one tap, planets have tooltips, and the record carries `cs` (scaling crew values taken by `csCapture` BEFORE settleVoyage) and `rt[i].bd` (final route breakdown, tap the Distance x Warp line); the worker validates both strictly and drops them (never the build) when bad or too big (BUILD_MAX 12288); MAIN MENU on the win and loss screens. Before that, v0.10.25: streak effect = ONE canvas `#skfx` around the hand (`updateStreakFx`, `SKFX`; blue glow 2-3, plasma flames 4-5, warp streaks 6+; nothing on the cards). New versions: `version.json` at the repo root (must equal VERSION: logic_test checks; `.assetsignore` serves only it among json) is fetched same-origin (`updCheck`); notice `#updnote` at title/Starport; a new run reloads first when the live version is newer (`beginNewRun`, `?v=` cache-bust, one-shot `dsgo`, never loops). Back gesture guard: `BK`/`backAction` (closes the topmost panel, mid-run does nothing, title leaves). `tools/log_summary.mjs` summarises the run logs (see tools/README.md). Bump `version.json` with VERSION on every release. Tests also: `node tools/ux_test.mjs`, `node tools/log_summary_test.mjs`. Before v0.10.25: scores carry a `build` record (`buildRecord`, pure, v:1; the leaderboard DETAILS card draws it from the client's own tables) and every mission uploads the run log (`runLogUpload`, pending list `expeditions.runlogs.v1`, 5 runs max; SEND LOG shows only while a log is stuck; REPORT A PROBLEM marks the run). Hold on the add-Tech screen shows a card's Tech (`bindHold`). Before v0.10.24: the board lists every score while it has under 10 players (`ALL_SCORES_UNDER` in worker/index.js), then one row per player; `/api/player` gives a tapped player's top 5. logic_test passes 302; `node tools/ui_test.mjs` checks game screens in Chrome (same setup as browser_test); `node tools/fuzz_saves.js` checks that saves load at every step of bot runs. One mode: the multi-action (internal 'turbo') rules; `CFG.standardEnabled=false` keeps Standard's code and tests but hides it. `CFG.targetsTurbo` is the live target list (bots win about 43%). Crew carry `when:'play'|'end'`: On play = fixed when the card lands, shown live; Mission end = anything that can change later and every multiplier, shown only in scoring. Cards hold several Tech in `card.ups` (helpers `hasUp`, `upsOf`, `isBoost`; Wild, Shifter and Numberless exclude each other). Crew slots come from `crewSlots(R)`; ask `crewFits(R,id)` whether a crew can join (The Bosun fits even when full). A play's day cost is `playDays(card,ci,P)` (2 for an off-color Booster under Open Boosters). Music is fixed by `MUSIC_CFG.steady` (null = follow the action and the intense loop again). Use `isBoost(c)`, not `c.w`, when an effect counts Boosters. Before a build, `cp index.html tools/old/index.v<current>.html` if you want future save-migration tests.

## v0.12.1 bot results (shop overhaul)
Shipped targets (Sam's OK, Dec 29): 40, 60, 85, 120, 160, 235, 360, 480, 700, 990, 1320, 1880. Generalist 20.7% (2,000 runs, seed 2), smart bot 51.8% (400 runs, seed 1). Infinite (smart, 500 runs, seed 1000): 49.4% win; winners' highest mission: median 15, 90th 19, 99th 23, max 25. Also tried: 40 60 85 120 165 240 375 500 740 1060 1430 2050 = generalist 15.3%, smart 42.5%; old targets with upgrades 10/11 and crates 7 = 19.8% / 49.5%; only 3 research tiles, old targets = 30.1%.
The lines below are on the v0.12.0 targets.
Generalist, 2,000 runs, seed 2: 34.7% (v0.12.0 rerun today 15.8%, noted then 16.6%). First-try clear % missions 1-12: 92.5 88.5 71.3 88.7 86.2 72.2 82.6 80.6 65.5 76.8 73.3 44.7 (v0.12.0: 92.5 88.3 70.5 89.0 85.8 67.7 77.7 73.9 51.7 63.9 54.2 24.6). Credits at visit start 15.7 (19.7); packs per run 18.8 (15.0).
Smart bot, 600 runs: 71.5% (v0.12.0 rerun 56.7%).
Smart bot `--infinite --runs 700 --seed 1000`: 65.1% of runs win; highest mission cleared by winners: median 15, 90th 21, 99th 27, max 32 (v0.12.0: 15 / 20 / 24 / 36). Credits at visit start 16.5 (end credits are not reported).
Generalist, 1,000 runs, seed 1: unforced 32.6% (v0.12.0 16.2%); Restock forced from M4 34.9%; The Importer forced from M4 32.1% (v0.12.0: 22.4%).

## v0.12.0 bot results
Targets 40, 60, 85, 120, 160, 225, 340, 440, 615, 860, 1115, 1560. Generalist 16.6% (2,000 runs, seed 2; old targets 16.7%). Smart bot about 57% (old targets on this build 63%; v0.11.18 about 50%).
Daredevil forced from M4 (smart bot, 500 runs, unforced 54.6%): 82.4% at x1.15 +0.25, 64.8% at x1.2 +0.1 (shipped).
Infinite (smart bot, 700 runs, `--infinite --seed 1000`), highest mission cleared by winning runs: median 15, 90th 20, 99th 24, max 36. With the old Daredevil: 99th 39, max 42; every run past mission 24 had Daredevil. Forced Body Double + Extra Berth from M4 (old Daredevil): median 17, 90th 23.

## v0.16.2 status (moved from CLAUDE.md)
Status (v0.16.2; 0.16.1 deals four different numbers in the tutorial full row lesson, 0.16.2 resets the "Latest patch only" board: season 4): rules and crew overhaul. Full rows replace row match (from the 4th full row, +4 Points per route each); planet and System levels give Points only (4 / 2); Cinder Lv 3 deals a free Booster (`.card .frm` mark); 7 new crew, 15 disabled, Crossbeam retired (replaced on load); tutorial mission 3 updated; "Big changes" banner and panel (`NEWS`, `zr_news`), NEW/CHANGED pills. worker/index.js `CS_IDS` has the 4 new grown counters. Mission targets unchanged.

## Log check, Jan 1 2027 (v0.16.2; 10 runs: 7 by player 1, 3 by player 4)
- Method: rebuild each mission score from `mission_builds.data.rt[].bd`, drop one source, take the share of the score lost. Shares overlap and do not add to 100. Run it inside the Cloudflare connector's JS (the full rows are too long to return).
- Player 1: 5 won, 2 lost (missions 9, 11). Player 4: 2 won, 1 still active at mission 11.
- Missions 1-4 / 5-8 / 9-12, player 1: planets 9/35/52, Tech 3/6/24, crew Points 16/20/24, crew Mult 16/37/58, Boosters 19/26/17, streak 25/12/4, full rows 4/1/2, Deep Space 1/4/2. Player 4: planets 8/51/67, Tech 9/18/25, crew Points 0/1/2, crew Mult 17/29/31, Boosters 22/23/30, streak 22/10/6, full rows 3/2/2, Deep Space 0/3/3.
- First try at mission 12, score / target: 0.18, 0.77, 1.97, 2.46, 2.77, 3.79, 3.99.
- Crew share of score when owned, missions 5-12: The Choreographer 45% (3 runs, all won).

## v0.16.3 status (moved from CLAUDE.md)
Status (v0.16.3): SEND FEEDBACK (was Report a problem) is also on the title screen and works with no run (`feedbackRun`: saved run on the title, else the run in memory, else none). RETURN TO MENU in the in-game How to Play menu (`returnToMenu`): waits for a running move or score count, then shows the title; the run stays saved. Test: `tools/menu_test.mjs`. No rules or balance changes; rules are v0.16.0's (see NOTES.md).
