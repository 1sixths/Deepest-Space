# Deepest Space repo

- `index.html`: the whole game (source of truth for code). Live artifact: https://claude.ai/artifact/QQGfyrWbjddq7EFSHrwqe9 (slug bd81f443-098d-4f83-a7bd-b247d504b5ea, public).
- `tools/`: bot sim and rules tests (Node 18+, no packages). See `tools/README.md`.

## Build workflow (cheap: no file contents through chat context)
1. `git clone --depth 1` this repo to /home/claude/deepest-space (don't pull the game from the artifact).
2. Edit `index.html`; back it up first (`cp index.html /tmp/index.bak.html`).
3. `node tools/logic_test.js` and `node tools/sim10.js --runs 500 --procs 2`.
4. Commit and push (`git -c push.negotiate=true push`).
5. Publish with the artifact `publish_files` tool from the file on disk (as: index.html, path: /home/claude/deepest-space/index.html), not by pasting HTML.

Status (v0.10.20): logic_test passes 280; `node tools/fuzz_saves.js` checks that saves load at every step of bot runs. One mode: the multi-action (internal 'turbo') rules; `CFG.standardEnabled=false` keeps Standard's code and tests but hides it. `CFG.targetsTurbo` is the live target list (bots win about 43%). Crew carry `when:'play'|'end'`: On play = fixed when the card lands, shown live; Mission end = anything that can change later and every multiplier, shown only in scoring. Cards hold several Tech in `card.ups` (helpers `hasUp`, `upsOf`, `isBoost`; Wild, Shifter and Numberless exclude each other). Crew slots come from `crewSlots(R)`. Use `isBoost(c)`, not `c.w`, when an effect counts Boosters. Before a build, `cp index.html tools/old/index.v<current>.html` if you want future save-migration tests.
