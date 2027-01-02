#!/usr/bin/env node
/* tools/release.js: bump the version (optionally reset the "Latest patch only" season) and run every test.
   node tools/release.js 0.11.10 [--season] [--no-bump] [--sim] [--serial] [--only=suite,suite]
   - checks the version first (x.y.z, strictly higher than the current VERSION) and refuses before changing anything
   - copies index.html to tools/old/index.v<current>.html, sets VERSION in index.html and version.json
   - --season: also SEASON in worker/season.js +1, SCORE_SEASON +1 and SCORE_SEASON_FROM = the new version
   - --no-bump: only run the tests (no version argument needed)
   - --sim: adds one bot win-rate line (sim10, 300 runs)
   Prints ONE line per passing suite and only the failing lines (capped) for a failing one. Exits 1 on any failure.
   Never commits, pushes or publishes. Browser suites need playwright-core and gsap in /tmp/pw (PW_DIR) or print SKIPPED. */
const fs = require('fs'), path = require('path'), { spawnSync, spawn } = require('child_process');
const ROOT = path.join(__dirname, '..'), HTML = path.join(ROOT, 'index.html'), VJSON = path.join(ROOT, 'version.json'), SEASONJS = path.join(ROOT, 'worker', 'season.js');
const args = process.argv.slice(2), flag = f => args.includes(f), ver = args.find(a => !a.startsWith('--'));
const PW = process.env.PW_DIR || '/tmp/pw';
const die = m => { console.error('release: ' + m); process.exit(1); };
const parse = v => { const m = /^(\d+)\.(\d+)\.(\d+)$/.exec(v || ''); return m ? [+m[1], +m[2], +m[3]] : null; };
const cmp = (a, b) => { for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] - b[i]; return 0; };

let html = fs.readFileSync(HTML, 'utf8');
const cur = (/const VERSION='([^']+)';/.exec(html) || [])[1]; if (!parse(cur)) die('cannot read the current VERSION from index.html');

if (!flag('--no-bump')) {
  if (!ver) die('usage: node tools/release.js <version> [--season] [--no-bump] [--sim]');
  const nv = parse(ver); if (!nv) die('bad version "' + ver + '" (use x.y.z)');
  if (cmp(nv, parse(cur)) <= 0) die('version ' + ver + ' is not higher than the current ' + cur);
  const sm = /const SCORE_SEASON=(\d+);/.exec(html), fm = /const SCORE_SEASON_FROM='[^']*';/.exec(html), sj = fs.readFileSync(SEASONJS, 'utf8'), sjm = /export const SEASON = (\d+);/.exec(sj);
  if (flag('--season') && !(sm && fm && sjm)) die('cannot find the season numbers (index.html SCORE_SEASON / SCORE_SEASON_FROM, worker/season.js SEASON)');
  if (flag('--season') && +sm[1] !== +sjm[1]) die('SCORE_SEASON (' + sm[1] + ') and worker SEASON (' + sjm[1] + ') differ already; fix that first');
  // everything is checked: now change files
  fs.mkdirSync(path.join(ROOT, 'tools', 'old'), { recursive: true });
  fs.copyFileSync(HTML, path.join(ROOT, 'tools', 'old', 'index.v' + cur + '.html'));
  html = html.replace(/const VERSION='[^']+';/, "const VERSION='" + ver + "';");
  if (flag('--season')) {
    const n = +sm[1] + 1;
    html = html.replace(/const SCORE_SEASON=\d+;/, 'const SCORE_SEASON=' + n + ';').replace(/const SCORE_SEASON_FROM='[^']*';/, "const SCORE_SEASON_FROM='" + ver + "';");
    fs.writeFileSync(SEASONJS, sj.replace(/export const SEASON = \d+;/, 'export const SEASON = ' + n + ';'));
  }
  fs.writeFileSync(HTML, html);
  fs.writeFileSync(VJSON, JSON.stringify({ version: ver }) + '\n');
  console.log('release: ' + cur + ' -> ' + ver + (flag('--season') ? ' (new season ' + (+sm[1] + 1) + ')' : ''));
}

let failed = 0;
const hasPW = fs.existsSync(path.join(PW, 'node_modules', 'playwright-core')) && fs.existsSync(path.join(PW, 'node_modules', 'gsap'));
const suites = [
  ['logic_test', 'logic_test.js'], ['worker_test', 'worker_test.mjs'], ['log_summary_test', 'log_summary_test.mjs'], ['fuzz_saves', 'fuzz_saves.js'],
  ['ui_test', 'ui_test.mjs', 1], ['ux_test', 'ux_test.mjs', 1], ['browser_test', 'browser_test.mjs', 1], ['title_test', 'title_test.mjs', 1], ['menu_test', 'menu_test.mjs', 1], ['tablet_test', 'tablet_test.mjs', 1], ['tutorial_test', 'tutorial_test.mjs', 1], ['news_test', 'news_test.mjs', 1],
];
// v0.16.0: suites run side by side (they mostly wait on animations), longest first. A suite that fails is run once more on its own, so a timeout under load is not a failure.
//   --serial: one at a time. --only=ui_test,tutorial_test: just those (for small fixes)
const only = (args.find(a => a.startsWith('--only=')) || '').slice(7).split(',').filter(Boolean), JOBS = flag('--serial') ? 1 : +process.env.JOBS || 4;
const unknown = only.filter(x => !suites.some(q => q[0] === x)); if (unknown.length) die('unknown suite: ' + unknown.join(', '));
const ORDER = ['ui_test', 'tutorial_test', 'browser_test', 'ux_test', 'tablet_test', 'fuzz_saves', 'title_test', 'news_test', 'logic_test'], rank = n => { const i = ORDER.indexOf(n); return i < 0 ? 99 : i; };
const runOne = (name, file) => new Promise(done => {
  const shots = path.join(process.env.SHOTS || '/home/claude/shots', name), t0 = Date.now(); fs.mkdirSync(shots, { recursive: true });
  const c = spawn('node', [path.join(__dirname, file)], { cwd: ROOT, env: Object.assign({}, process.env, { PW_DIR: PW, SHOTS: shots }) });
  let out = ''; c.stdout.on('data', d => { out += d; }); c.stderr.on('data', d => { out += d; });
  const kill = setTimeout(() => c.kill('SIGKILL'), 900000);
  c.on('close', status => { clearTimeout(kill); const lines = out.split('\n');
    const bad = lines.filter(l => /^(FAIL|UX FAIL|Error|AssertionError)|\bFAIL\b|not ok|SyntaxError|TypeError|ReferenceError/.test(l) && !/^\s*(RETIRED|SKIP)/.test(l));
    const nOk = lines.filter(l => /^ok /.test(l)).length;
    const okLine = name === 'logic_test' ? nOk + ' tests ok' : [...lines].reverse().find(l => /\d+ passed|tests? passed|checks? passed|passed: \d+|\d+ failures?/.test(l)) || '';
    const fail = status !== 0 || bad.length > 0 || (/ 0 failed/.test(okLine) ? false : / [1-9]\d* failed/.test(okLine));
    done({ name, file, status, lines, bad, okLine, fail, secs: Math.round((Date.now() - t0) / 1000) }); });
});
const report = (r, note = '') => {
  if (r.fail) { failed++; console.log('FAIL ' + r.name + (r.status == null ? ' (timeout/killed)' : ' (exit ' + r.status + ')')); (r.bad.length ? r.bad : r.lines.filter(Boolean).slice(-5)).slice(0, 8).forEach(l => console.log('   ' + l.slice(0, 300))); }
  else console.log('ok   ' + r.name + '  ' + r.secs + 's' + note + (r.okLine ? '  ' + r.okLine.trim().slice(0, 100) : ''));
};
(async () => {
  const t0 = Date.now(), retry = [];
  const todo = suites.filter(q => !only.length || only.includes(q[0])).filter(([name, , needsPW]) => { if (needsPW && !hasPW) { console.log('SKIPPED ' + name + ' (no playwright-core + gsap in ' + PW + ')'); return false; } return true; }).sort((a, b) => rank(a[0]) - rank(b[0]));
  await Promise.all(Array.from({ length: JOBS }, async () => { while (todo.length) { const q = todo.shift(), r = await runOne(q[0], q[1]); if (r.fail && JOBS > 1) retry.push(r); else report(r); } }));
  for (const r of retry) { const again = await runOne(r.name, r.file); report(again, ' (passed alone; side by side it failed: ' + (r.bad[0] || 'exit ' + r.status).slice(0, 120) + ')'); }
  console.log('tests took ' + Math.round((Date.now() - t0) / 1000) + 's');
  if (flag('--sim')) {
    const r = spawnSync('node', [path.join(__dirname, 'sim10.js'), '--runs', '300', '--procs', '2'], { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 28 });
    const l = (r.stdout || '').split('\n').find(x => /WIN RATE/.test(x));
    if (l) console.log('sim  ' + l.trim().replace(/\s+/g, ' ').slice(0, 120)); else { failed++; console.log('FAIL sim10 (no win-rate line)'); }
  }
  console.log(failed ? 'release: ' + failed + ' suite(s) FAILED' : 'release: all suites passed');
  process.exit(failed ? 1 : 0);
})();
