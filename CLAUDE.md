# Deepest Space repo

- `index.html`: the whole game (source of truth for code). Live artifact: https://claude.ai/artifact/QQGfyrWbjddq7EFSHrwqe9 (slug bd81f443-098d-4f83-a7bd-b247d504b5ea, public).
- `tools/`: bot sim and rules tests (Node 18+, no packages). See `tools/README.md`.

## Build workflow (cheap: no file contents through chat context)
1. `git clone --depth 1` this repo to /home/claude/deepest-space (don't pull the game from the artifact).
2. Edit `index.html`; back it up first (`cp index.html /tmp/index.bak.html`).
3. `node tools/logic_test.js` and `node tools/sim10.js --runs 500 --procs 2`.
4. Commit and push (`git -c push.negotiate=true push`).
5. Publish with the artifact `publish_files` tool from the file on disk (as: index.html, path: /home/claude/deepest-space/index.html), not by pasting HTML.

Status (v0.10.3): logic_test passes 233 (3 save-migration tests retired: old versions were never kept in `tools/old/`). Bots support `--mode standard|turbo`; Standard and Turbo have separate targets (`CFG.targets`, `CFG.targetsTurbo`). Before a build, `cp index.html tools/old/index.v<current>.html` if you want future save-migration tests.
