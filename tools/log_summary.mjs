// Summary of the automatic run logs (tables run_logs and mission_builds, see worker/schema.sql). Node 18+, no packages.
//   node tools/log_summary.mjs --sql [--since <epoch ms>] [--logs]   print the SELECT statements to run (the output is small: no run text, no route cards)
//   node tools/log_summary.mjs data.json [--logs logs.json]          print the summary tables from the exported rows
// data.json: {"run_logs":[...rows...],"mission_builds":[...rows...]} ("runs" and "missions" work as the key names too)   (an array of rows under a "results" key, or a bare array per table, also works)
// logs.json (optional, only for the "refill after a single card" table): {"run_logs":[{"run":"...","log":"..."}]}   (run_logs.log can also sit in data.json)
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';

const SAM_ID = 1, SAM_NAME = 'Crimson Platypus 00', HINT_UNDER = 30;
const FINISHED = ['won', 'lost', 'abandoned'];

/* ---------- SQL for the connector ---------- */
export function sqlStatements(since = 0, withLogs = false) {
  const s = Math.max(0, Math.floor(+since || 0));
  const out = [
    ['run_logs (one row per run, no log text)',
      `SELECT run, device, player_id, version, status, reported, substr(COALESCE(note,''),1,200) AS note, created, updated FROM run_logs WHERE updated >= ${s} ORDER BY updated;`],
    ['mission_builds (one row per mission attempt, route cards left out)',
      `SELECT run, mission, attempt, player_id, device, version, score, target, cleared, created, json_extract(data,'$.crew') AS crew, json_extract(data,'$.so') AS so, json_extract(data,'$.sb') AS sb, json_extract(data,'$.sp') AS sp, json_extract(data,'$.hu') AS hu, json_extract(data,'$.hz') AS hz, json_extract(data,'$.fin') AS fin FROM mission_builds WHERE created >= ${s} ORDER BY run, mission, attempt;`],
  ];
  if (withLogs) out.push(['OPTIONAL run text, only for the refill table (large: save it to a file, do not paste it into a chat)',
    `SELECT run, log FROM run_logs WHERE updated >= ${s} ORDER BY updated;`]);
  return out;
}

/* ---------- reading rows ---------- */
const rowsOf = (x, key) => {
  if (!x) return [];
  if (Array.isArray(x)) return x.filter(r => r && typeof r === 'object' && !Array.isArray(r));
  if (Array.isArray(x[key])) return rowsOf(x[key], key);
  if (x.results && Array.isArray(x.results)) return rowsOf(x.results, key);
  return [];
};
const num = v => (v === null || v === undefined || v === '' || !isFinite(+v)) ? null : +v;
const str = v => (typeof v === 'string' ? v : (v == null ? '' : String(v)));
function jsonOf(v) { if (v == null) return null; if (typeof v === 'object') return v; try { return JSON.parse(v); } catch (e) { return null; } }
const idList = v => { const j = jsonOf(v); return Array.isArray(j) ? [...new Set(j.filter(x => typeof x === 'string'))] : []; };

export function normalize(data, logsData) {
  const runs = rowsOf(data && (data.run_logs || data.runs) ? (data.run_logs || data.runs) : data, 'run_logs').filter(r => r.run != null).map(r => ({
    run: str(r.run), device: str(r.device), pid: num(r.player_id), version: str(r.version) || '?', status: str(r.status) || '?', reported: num(r.reported) ? 1 : 0, note: str(r.note), created: num(r.created), updated: num(r.updated), log: typeof r.log === 'string' ? r.log : null,
  }));
  const byRun = new Map(runs.map(r => [r.run, r]));
  for (const l of rowsOf(logsData && (logsData.run_logs || logsData.runs) ? (logsData.run_logs || logsData.runs) : logsData, 'run_logs')) { const r = byRun.get(str(l.run)); if (r && typeof l.log === 'string') r.log = l.log; }
  const builds = rowsOf(data && (data.mission_builds || data.missions) ? (data.mission_builds || data.missions) : (Array.isArray(data) ? [] : null), 'mission_builds').filter(r => r.run != null).map(r => {
    const d = jsonOf(r.data) || {};
    const pick = (k, alt) => (r[k] !== undefined ? r[k] : d[alt || k]);
    return { run: str(r.run), m: num(r.mission), a: num(r.attempt), pid: num(r.player_id), device: str(r.device), version: str(r.version) || '?', score: num(r.score), target: num(r.target), cleared: num(r.cleared) ? 1 : 0,
      created: num(r.created), crew: idList(pick('crew')), so: idList(pick('so')), sb: idList(pick('sb')), sp: idList(pick('sp')), hu: num(pick('hu')), hz: pick('hz') == null ? null : str(pick('hz')), fin: num(pick('fin')) === 1 };
  });
  return { runs, builds };
}

/* ---------- small helpers ---------- */
const median = a => { const v = a.filter(x => x != null && isFinite(x)).sort((p, q) => p - q); if (!v.length) return null; const m = v.length >> 1; return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2; };
const pct = (a, b) => b ? Math.round(100 * a / b) + '%' : '-';
const fix = (x, d = 2) => x == null ? '-' : (+x).toFixed(d);
const verCmp = (a, b) => { const x = a.split('.').map(Number), y = b.split('.').map(Number); for (let i = 0; i < Math.max(x.length, y.length); i++) { const d = (x[i] || 0) - (y[i] || 0); if (d) return d; } return 0; };
export function table(head, rows) {
  if (!rows.length) return '  (no data)\n';
  const w = head.map((h, i) => Math.max(String(h).length, ...rows.map(r => String(r[i]).length)));
  const line = r => '  ' + r.map((c, i) => i === 0 ? String(c).padEnd(w[i]) : String(c).padStart(w[i])).join('  ');
  return [line(head), '  ' + w.map(n => '-'.repeat(n)).join('  '), ...rows.map(line)].join('\n') + '\n';
}

/* ---------- the refill table: needs the run text ---------- */
// every action is one line "M3 D4 [hand] <action>[ · tail]"; a refill is the action "refill". Count the actions between refills.
export function refillStats(logs) {
  let refills = 0, single = 0, runsWith = 0;
  for (const log of logs) {
    let n = 0, seen = false, cur = null;
    for (const raw of String(log).split('\n')) {
      const m = /^\s+M(\d+)(r\d+)? D\d+ \[[^\]]*\] (.*)$/.exec(raw); if (!m) continue;
      const key = m[1] + (m[2] || ''); if (key !== cur) { cur = key; n = 0; }
      if (/^refill\b/.test(m[3])) { refills++; if (n === 1) single++; n = 0; seen = true; } else n++;
    }
    if (seen) runsWith++;
  }
  return { refills, single, runsWith };
}

/* ---------- analysis of one group of runs ---------- */
export function analyze(runs, builds) {
  const A = {};
  const mb = builds.filter(b => !b.fin && (b.a || 0) >= 1 && b.m != null);
  A.total = runs.length;
  A.status = {}; runs.forEach(r => { A.status[r.status] = (A.status[r.status] || 0) + 1; });
  const fin = runs.filter(r => FINISHED.includes(r.status));
  A.finished = fin.length; A.won = fin.filter(r => r.status === 'won').length;
  const vs = [...new Set(runs.map(r => r.version))].sort(verCmp);
  A.versions = vs.map(v => { const g = runs.filter(r => r.version === v), f = g.filter(r => FINISHED.includes(r.status)), w = g.filter(r => r.status === 'won').length;
    return { v, runs: g.length, won: w, lost: g.filter(r => r.status === 'lost').length, abandoned: g.filter(r => r.status === 'abandoned').length, replaced: g.filter(r => r.status === 'replaced').length, active: g.filter(r => r.status === 'active').length, rate: f.length ? w / f.length : null }; });
  A.missions = [...new Set(mb.map(b => b.m))].sort((a, b) => a - b).map(m => { const g = mb.filter(b => b.m === m), cl = g.filter(b => b.cleared).length;
    return { m, attempts: g.length, runs: new Set(g.map(b => b.run)).size, cleared: cl, hullLost: g.length - cl, medScore: median(g.map(b => b.score)), medRatio: median(g.filter(b => b.target > 0).map(b => b.score / b.target)) }; });
  // crew
  const all = builds.filter(b => b.fin || (b.a || 0) >= 1);
  const ids = new Set(); all.forEach(b => [...b.crew, ...b.so, ...b.sb].forEach(x => ids.add(x)));
  A.crew = [...ids].map(id => {
    const offered = all.filter(b => b.so.includes(id)), bought = all.filter(b => b.sb.includes(id));
    const w = mb.filter(b => b.crew.includes(id)), wo = mb.filter(b => !b.crew.includes(id));
    const runsN = new Set([...offered, ...w].map(b => b.run)).size;
    const rate = g => g.length ? g.filter(b => b.cleared).length / g.length : null, med = g => median(g.filter(b => b.target > 0).map(b => b.score / b.target));
    return { id, offered: offered.length, bought: bought.length, pick: offered.length ? bought.length / offered.length : null, withN: w.length, withClear: rate(w), withMed: med(w), woN: wo.length, woClear: rate(wo), woMed: med(wo), runs: runsN, hint: runsN < HINT_UNDER };
  }).sort((a, b) => b.offered - a.offered || a.id.localeCompare(b.id));
  // abandoned by last mission
  const last = {}; for (const r of runs.filter(r => r.status === 'abandoned')) { const g = builds.filter(b => b.run === r.run && b.m != null); const m = g.length ? Math.max(...g.map(b => b.m)) : null; const k = m == null ? '?' : 'M' + m; last[k] = (last[k] || 0) + 1; }
  A.abandonedBy = last;
  A.reported = runs.filter(r => r.reported);
  const logs = runs.filter(r => typeof r.log === 'string' && r.log.length);
  A.refill = logs.length ? Object.assign({ logs: logs.length }, refillStats(logs.map(r => r.log))) : null;
  return A;
}

export function renderGroup(A, title) {
  const o = [];
  o.push(`== ${title} ==`);
  if (!A.total) { o.push('  (no runs)', ''); return o.join('\n'); }
  o.push(`Runs: ${A.total}   ` + Object.keys(A.status).sort().map(k => `${k} ${A.status[k]}`).join(', ') + `   win rate ${pct(A.won, A.finished)} (${A.won} of ${A.finished} finished: won, lost or abandoned)`);
  o.push('', 'By version', table(['version', 'runs', 'won', 'lost', 'aband.', 'replaced', 'active', 'win%'], A.versions.map(v => [v.v, v.runs, v.won, v.lost, v.abandoned, v.replaced, v.active, v.rate == null ? '-' : Math.round(100 * v.rate) + '%'])));
  o.push('By mission (each attempt counts; Hull lost = failed attempts, 1 Hull each)', table(['mission', 'attempts', 'runs', 'cleared', 'clear%', 'hull lost', 'med score', 'med score/target'], A.missions.map(m => ['M' + m.m, m.attempts, m.runs, m.cleared, pct(m.cleared, m.attempts), m.hullLost, m.medScore == null ? '-' : Math.round(m.medScore), fix(m.medRatio)])));
  o.push(`Crew (offered/bought from Starports; clear% and score/target are per mission attempt with the crew aboard vs without; "hint only" = under ${HINT_UNDER} runs)`,
    table(['crew', 'offered', 'bought', 'pick%', 'att with', 'clear% with', 'med s/t with', 'att w/o', 'clear% w/o', 'med s/t w/o', 'runs', ''], A.crew.map(c => [c.id, c.offered, c.bought, c.pick == null ? '-' : Math.round(100 * c.pick) + '%', c.withN, c.withClear == null ? '-' : Math.round(100 * c.withClear) + '%', fix(c.withMed), c.woN, c.woClear == null ? '-' : Math.round(100 * c.woClear) + '%', fix(c.woMed), c.runs, c.hint ? 'hint only' : ''])));
  if (A.refill) o.push('Refills after a single card (from run text)', `  ${A.refill.single} of ${A.refill.refills} refills (${pct(A.refill.single, A.refill.refills)}) came right after one action; ${A.refill.logs} logs read, ${A.refill.runsWith} with refills`, '');
  else o.push('Refills after a single card: no run text given (add --logs logs.json; see --sql --logs)', '');
  const ab = Object.keys(A.abandonedBy).sort((a, b) => (a === '?') - (b === '?') || parseInt(a.slice(1)) - parseInt(b.slice(1)));
  o.push('Abandoned runs by last mission reached', table(['last mission', 'runs'], ab.map(k => [k, A.abandonedBy[k]])));
  o.push('Reported runs (Report a problem)', A.reported.length ? A.reported.map(r => `  ${r.run}  v${r.version}  ${r.status}  ${r.note.replace(/\s+/g, ' ').slice(0, 100)}`).join('\n') + '\n' : '  (none)\n');
  return o.join('\n');
}

export function summarize(data, logsData) {
  const { runs, builds } = normalize(data, logsData);
  // Sam: player_id 1, plus rows with no player from any device id that player 1 used
  const dev = new Set([...runs, ...builds].filter(r => r.pid === SAM_ID && r.device).map(r => r.device));
  const isSam = r => r.pid === SAM_ID || (r.pid == null && r.device && dev.has(r.device));
  const samRuns = new Set(runs.filter(isSam).map(r => r.run)); builds.filter(isSam).forEach(b => samRuns.add(b.run));
  const R1 = runs.filter(r => !samRuns.has(r.run)), B1 = builds.filter(b => !samRuns.has(b.run));
  const R2 = runs.filter(r => samRuns.has(r.run)), B2 = builds.filter(b => samRuns.has(b.run));
  const head = `DEEPEST SPACE RUN LOG SUMMARY: ${runs.length} runs, ${builds.length} mission rows (${samRuns.size} runs are Sam's, ${R1.length} are everyone else's)\n`;
  return head + '\n' + renderGroup(analyze(R1, B1), 'Everyone except Sam') + '\n' + renderGroup(analyze(R2, B2), `Sam (player ${SAM_ID}, ${SAM_NAME}, and his logged-out runs on the same devices)`);
}

/* ---------- command line ---------- */
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const a = process.argv.slice(2), opt = n => { const i = a.indexOf(n); return i >= 0 ? a[i + 1] : null; };
  if (a.includes('--sql')) {
    for (const [t, q] of sqlStatements(opt('--since'), a.includes('--logs'))) console.log(`-- ${t}\n${q}\n`);
  } else {
    const f = a.find((x, i) => !x.startsWith('--') && a[i - 1] !== '--logs' && a[i - 1] !== '--since');
    if (!f) { console.log('usage: node tools/log_summary.mjs --sql [--since <epoch ms>] [--logs]\n       node tools/log_summary.mjs data.json [--logs logs.json]'); process.exit(1); }
    const read = p => JSON.parse(fs.readFileSync(p, 'utf8'));
    console.log(summarize(read(f), opt('--logs') ? read(opt('--logs')) : null));
  }
}
