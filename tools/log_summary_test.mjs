// node tools/log_summary_test.mjs   fixture test for tools/log_summary.mjs
import assert from 'node:assert'; import { summarize, sqlStatements, normalize, analyze, refillStats } from './log_summary.mjs';
let n = 0; const ok = (c, m) => { n++; assert(c, m); };
const run = (run, pid, device, version, status, extra = {}) => ({ run, device, player_id: pid, version, status, reported: 0, note: null, created: 1, updated: 2, ...extra });
const bd = (run, m, a, pid, device, version, score, target, crew, extra = {}) => ({ run, mission: m, attempt: a, player_id: pid, device, version, score, target, cleared: score >= target ? 1 : 0, created: 3, data: JSON.stringify({ v: 1, gv: version, m, a, crew, hu: 3, ...extra }) });
const runs = [
  run('samA', 1, 'devSam001', '0.10.24', 'won'), run('samB', null, 'devSam001', '0.10.24', 'abandoned'),   // logged out on Sam's device
  run('othA', null, 'devOth001', '0.10.24', 'lost', { reported: 1, note: 'too   hard\nplease' }), run('othB', 7, 'devOth002', '0.10.23', 'active'),
  run('weird', null, '', '', ''),
];
const builds = [
  bd('samA', 1, 1, 1, 'devSam001', '0.10.24', 50, 40, ['wanderer'], { so: ['wanderer', 'purist'], sb: ['wanderer'], sp: ['purist'] }),
  bd('samA', 2, 1, 1, 'devSam001', '0.10.24', 30, 60, ['wanderer']), bd('samA', 2, 2, 1, 'devSam001', '0.10.24', 90, 60, ['wanderer', 'purist']),
  bd('samB', 1, 1, null, 'devSam001', '0.10.24', 45, 40, []), bd('samB', 2, 1, null, 'devSam001', '0.10.24', 10, 60, [], { so: ['purist'] }),
  bd('othA', 1, 1, null, 'devOth001', '0.10.24', 20, 40, [], { so: ['wanderer'], sb: [] }), bd('othA', 1, 2, null, 'devOth001', '0.10.24', 25, 40, []), bd('othA', 1, 0, null, 'devOth001', '0.10.24', 0, 0, [], { fin: 1, so: ['wanderer'] }),
  { run: 'othB', mission: 1, attempt: 1, player_id: 7, device: 'devOth002', version: '0.10.23', score: 41, target: 40, cleared: 1, crew: '["purist"]', so: '["purist"]', sb: '["purist"]', hu: 3 },   // already-extracted columns, as --sql returns them
  { run: 'bad', mission: null, attempt: 'x', device: null, score: 'abc' },
];
const txt = summarize({ run_logs: runs, mission_builds: builds });
console.log(txt);
const [others, sam] = txt.split('== Sam');
ok(/Runs: 3/.test(others) && /Runs: 2/.test(sam), 'groups split: 3 others (incl. the empty-field run), 2 Sam (player 1 + same-device logged-out)');
ok(/0\.10\.23/.test(others) && /0\.10\.24/.test(others), 'version rows');
ok(/hint only/.test(others) && /hint only/.test(sam), 'crew under 30 runs marked hint only');
ok(/too hard please/.test(others), 'reported run listed with the note collapsed');
ok(/M2\s+1\s+/.test(sam) && /last mission/.test(sam) && /M2\s+1/.test(sam.split('Abandoned runs')[1]), 'abandoned by last mission');
ok(/no run text given/.test(txt), 'refill table says it needs logs');
// attempt rows: M2 had two attempts for samA (one failed): hull lost 1
const an = analyze(...Object.values(normalize({ run_logs: runs, mission_builds: builds })).map((x, i) => i ? x.filter(b => ['samA', 'samB'].includes(b.run)) : x.filter(r => ['samA', 'samB'].includes(r.run))));
const m2 = an.missions.find(x => x.m === 2); ok(m2.attempts === 3 && m2.hullLost === 2 && m2.cleared === 1, 'mission 2 counts ' + JSON.stringify(m2));
const w = an.crew.find(c => c.id === 'wanderer'); ok(w.offered === 1 && w.bought === 1 && w.withN === 3 && w.woN === 2, 'wanderer ' + JSON.stringify(w));
// refills from run text
const log = ['  M1 D1 [a b] play A · x', '  M1 D2 [a b] refill · drew c', '  M1 D2 [a b] play A', '  M1 D3 [a] play B', '  M1 D4 [] refill · drew d', '  M2 D1 [a] discard', '  M2 D1 [a] refill · drew e', '  M2r2 D1 [a] refill · drew e'].join('\n');
const rs = refillStats([log]); ok(rs.refills === 4 && rs.single === 2 && rs.runsWith === 1, JSON.stringify(rs));   // M1: play,refill (single) / play,play,refill / M2: discard,refill (single) / M2r2: refill with no action
const withLogs = summarize({ run_logs: runs, mission_builds: builds }, { run_logs: [{ run: 'samA', log }] }); ok(/Refills after a single card \(from run text\)/.test(withLogs) && /2 of 4 refills/.test(withLogs), 'refill section with logs');
// odd input never throws
for (const x of [null, {}, [], { run_logs: 'x', mission_builds: 5 }, { run_logs: [null, 3, { run: 'z' }], mission_builds: [{}] }]) { assert.doesNotThrow(() => summarize(x)); n++; }
// v0.10.26: the key names "runs" and "missions" work as well
{ const alt = normalize({ runs, missions: builds }); ok(alt.builds.length === builds.length && alt.runs.length === runs.length && alt.builds.length > 0, '"missions" key accepted'); }
// sql
const q = sqlStatements(1700000000000).map(x => x[1]).join('\n'); ok(/updated >= 1700000000000/.test(q) && /created >= 1700000000000/.test(q) && !/SELECT[^;]*\blog\b/.test(q) && !/SELECT run, mission, attempt, player_id, device, version, score, target, cleared, data/.test(q), 'sql: since, no log text, no route cards');
ok(sqlStatements(0, true).length === 3 && /SELECT run, log FROM run_logs/.test(sqlStatements(0, true)[2][1]), 'optional logs query');
console.log('log_summary tests passed: ' + n);
