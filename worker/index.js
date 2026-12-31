// Deepest Space API: accounts, cloud run, leaderboard, playtest log relay. Cloudflare Worker + D1. Plain JS, no packages, parameterised SQL only.
// The slow password stretch (PBKDF2) runs in the browser (free-plan CPU limit): the server only ever sees the derived key.
import { NAME_A, NAME_B, NAME_SKIP } from './names.js';
import { SEASON } from './season.js';
import { denverDayStart, denverDayKey } from './time.js';

const ORIGINS = ['https://zenosreach.sixths.workers.dev', 'https://deepest-space.sixths.workers.dev', 'https://1sixths.github.io'];
const SET_A = new Set(NAME_A), SET_B = new Set(NAME_B), SKIP = new Set(NAME_SKIP);
const CAP_RUN = 400 * 1024, CAP_LOG = 2 * 1024 * 1024, CAP_OTHER = 4 * 1024;
const CAP_SCORES = 512 * 1024, CAP_RUNLOG = 1536 * 1024, LOG_MAX = 400000, BUILD_MAX = 12288, RETAIN_DAYS = 60;
const DAILY_RUNLOGS = 20000, DEVICE_RUNLOGS = 120;
const DAILY_ACCOUNTS = 500, DAILY_LOGS = 300, MAX_SESSIONS = 10, LOCK_MS = 10 * 60 * 1000, MAX_FAILS = 5;
const HEX64 = /^[0-9a-f]{64}$/;
// v0.12.0 (Infinite mode, uncapped planets): scores are integers up to 9e15, missions go past 12 everywhere but the normal board
const BIG = 9e15, MAX_MISSION = 9999;

class HttpError extends Error { constructor(status, code, msg, extra) { super(msg); this.status = status; this.code = code; this.extra = extra; } }
const fail = (status, code, msg, extra) => { throw new HttpError(status, code, msg, extra); };

function corsHeaders(request) {
  const o = request.headers.get('Origin');
  if (!o) return {};
  let ok = ORIGINS.includes(o);
  if (!ok) { try { const u = new URL(o); ok = u.hostname === 'localhost' && (u.protocol === 'http:' || u.protocol === 'https:'); } catch (e) { ok = false; } }
  if (!ok) return {};
  return { 'Access-Control-Allow-Origin': o, 'Access-Control-Allow-Headers': 'Authorization, Content-Type', 'Access-Control-Allow-Methods': 'GET, POST, PUT, OPTIONS', 'Access-Control-Max-Age': '600', 'Vary': 'Origin' };
}
function reply(request, status, body) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...corsHeaders(request) } });
}

/* ---------- helpers ---------- */
const enc = new TextEncoder();
const toHex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
async function sha256Hex(s) { return toHex(await crypto.subtle.digest('SHA-256', enc.encode(s))); }
function randomHex(n) { const a = new Uint8Array(n); crypto.getRandomValues(a); return toHex(a); }
function safeEqual(a, b) { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; }
const pad2 = n => String(n).padStart(2, '0');

async function readBytes(request, cap) {
  const cl = request.headers.get('Content-Length');
  if (cl && +cl > cap) fail(413, 'toolarge', 'Request too large');
  const buf = await request.arrayBuffer();
  if (buf.byteLength > cap) fail(413, 'toolarge', 'Request too large');
  return buf;
}
async function readJson(request, cap = CAP_OTHER) {
  const buf = await readBytes(request, cap);
  try { const v = JSON.parse(new TextDecoder().decode(buf)); if (!v || typeof v !== 'object' || Array.isArray(v)) throw 0; return v; }
  catch (e) { fail(400, 'badjson', 'Bad JSON'); }
}

// 'Amber Axolotl 07' -> {a,b,n} or null
export function parseName(name) {
  if (typeof name !== 'string' || name.length > 60) return null;
  const p = name.split(' ');
  if (p.length !== 3 || !SET_A.has(p[0]) || !SET_B.has(p[1]) || !/^\d\d$/.test(p[2])) return null;
  const n = +p[2];
  return SKIP.has(n) ? null : { a: p[0], b: p[1], n };
}
async function suggestName(db, pn) {
  const prefix = pn.a + ' ' + pn.b + ' ';
  const rows = await db.prepare('SELECT name FROM players WHERE name >= ? AND name <= ?').bind(prefix + '00', prefix + '99').all();
  const taken = new Set((rows.results || []).map(r => r.name));
  for (let d = 1; d <= 99; d++) {
    for (const n of [pn.n + d, pn.n - d]) {
      if (n < 0 || n > 99 || SKIP.has(n)) continue;
      const cand = prefix + pad2(n);
      if (!taken.has(cand)) return cand;
    }
  }
  return null;
}
async function bump(db, key, cap) {   // atomic daily counter: true while still under the cap
  const r = await db.prepare('INSERT INTO counters(key,n) VALUES(?,1) ON CONFLICT(key) DO UPDATE SET n=n+1 RETURNING n').bind(key).first();
  return !!r && r.n <= cap;
}
async function auth(request, env, optional) {
  const h = request.headers.get('Authorization') || '';
  const m = /^Bearer ([0-9a-f]{64})$/.exec(h);
  if (!m) { if (optional) return null; fail(401, 'auth', 'Sign in first'); }
  const th = await sha256Hex(m[1]);
  const row = await env.DB.prepare('SELECT p.id, p.name, p.hidden, s.token_hash FROM sessions s JOIN players p ON p.id = s.player_id WHERE s.token_hash = ?').bind(th).first();
  if (!row) { if (optional) return null; fail(401, 'auth', 'Session expired. Sign in again.'); }
  return row;
}
async function newSession(db, playerId, now) {
  const token = randomHex(32);
  await db.prepare('INSERT INTO sessions(token_hash,player_id,created) VALUES(?,?,?)').bind(await sha256Hex(token), playerId, now).run();
  await db.prepare('DELETE FROM sessions WHERE player_id = ? AND token_hash NOT IN (SELECT token_hash FROM sessions WHERE player_id = ? ORDER BY created DESC, rowid DESC LIMIT ?)').bind(playerId, playerId, MAX_SESSIONS).run();
  return token;
}


/* ---------- build records (v0.10.24). Clients write them and everybody reads them: every field is checked and the object is rebuilt from known fields only ---------- */
const HZ_RE = /^[A-Za-z0-9_-]{1,40}(\+[A-Za-z0-9_-]{1,40})?$/;   // two hazards at once: 'tax+solar'
const ID_RE = /^[A-Za-z0-9_-]{1,40}$/, DEV_RE = /^[A-Za-z0-9_-]{8,64}$/, RUN_RE = /^[A-Za-z0-9_-]{4,40}$/, VER_RE = /^[0-9A-Za-z._-]{1,16}$/;
const isObj = x => !!x && typeof x === 'object' && !Array.isArray(x);
const isInt = (x, lo, hi) => Number.isInteger(x) && x >= lo && x <= hi;
const isNum = (x, lo, hi) => typeof x === 'number' && Number.isFinite(x) && x >= lo && x <= hi;
const r3 = x => Math.round(x * 1000) / 1000;
function idList(a, max) { if (!Array.isArray(a) || a.length > max) return null; for (const x of a) if (typeof x !== 'string' || !ID_RE.test(x)) return null; return a.slice(); }
function cleanCard(c) {
  if (!isObj(c)) return null;
  const o = {};
  if (c.b === 1) o.b = 1; else if (c.b !== undefined) return null;
  if (c.n !== undefined) { if (!isInt(c.n, 0, 99)) return null; o.n = c.n; } else if (!o.b) return null;
  if (c.c !== undefined) { if (!isInt(c.c, 0, 3)) return null; o.c = c.c; }
  if (c.u !== undefined) { const u = idList(c.u, 12); if (!u) return null; if (u.length) o.u = u; }
  // v0.14.0: optional growth counts, one per Tech (dropped when bad, never the build)
  if (o.u && Array.isArray(c.g) && c.g.length === o.u.length && c.g.every(x => isInt(x, 0, 99999))) o.g = c.g.slice();
  if (c.p === 1) o.p = 1; else if (c.p !== undefined) return null;
  return o;
}
// -> a clean build object, or null. opt.sx: the Starport fields are allowed (run logs).
export function cleanBuild(b, opt = {}) {
  if (!isObj(b) || b.v !== 1) return null;
  if (typeof b.gv !== 'string' || !VER_RE.test(b.gv) || !isInt(b.m, 1, MAX_MISSION)) return null;
  const out = { v: 1, gv: b.gv, m: b.m };
  if (opt.sx) { for (const k of ['so', 'sb', 'sp']) if (b[k] !== undefined) { const l = idList(b[k], 60); if (!l) return null; out[k] = l; } }
  if (b.fin === 1) {                         // the last Starport of an abandoned run: no mission was played
    if (!opt.sx || b.a !== 0) return null;
    out.a = 0; out.fin = 1; return out;
  }
  if (!isInt(b.a, 1, 50) || !(b.hz === null || (typeof b.hz === 'string' && HZ_RE.test(b.hz)))) return null;
  if (!isInt(b.sc, 0, BIG) || !isInt(b.tg, 0, BIG) || (b.cl !== 0 && b.cl !== 1)) return null;
  const crew = idList(b.crew, 40), disc = idList(b.disc, 200);
  if (!crew || !disc || !Array.isArray(b.pl) || b.pl.length !== 4 || !b.pl.every(x => isInt(x, 0, 999))) return null;
  if (!isInt(b.hu, 0, 999) || !isInt(b.cr, -1e9, 1e9) || !isInt(b.sv, -BIG, BIG)) return null;
  if (!Array.isArray(b.rt) || b.rt.length !== 4) return null;
  const rt = [];
  for (const r of b.rt) {
    if (!isObj(r) || !Array.isArray(r.k) || r.k.length > 60 || !isNum(r.d, -BIG, BIG) || !isNum(r.w, -1e12, 1e12) || !isInt(r.s, -BIG, BIG)) return null;
    const k = []; for (const c of r.k) { const cc = cleanCard(c); if (!cc) return null; k.push(cc); }
    const e = { k, d: r3(r.d), w: r3(r.w), s: r.s };
    const bd = cleanBd(r.bd); if (bd) e.bd = bd;   // v0.10.26: optional; a bad one is dropped, never the build
    rt.push(e);
  }
  Object.assign(out, { a: b.a, hz: b.hz, sc: b.sc, tg: b.tg, cl: b.cl, crew, disc, pl: b.pl.slice(), hu: b.hu, cr: b.cr, rt, sv: b.sv });
  if (b.ls !== undefined) { if (!isInt(b.ls, 0, 99)) return null; if (b.ls >= 2) out.ls = b.ls; }
  const cv = cleanCv(b.cv); if (cv) out.cv = cv;   // v0.12.0: optional crew levels
  const cs = cleanCs(b.cs); if (cs) out.cs = cs;   // v0.10.26: optional, dropped when bad
  return out;
}
// v0.10.26: the scaling crew values at that score: known crew ids -> a finite number (demolition: 4 numbers). Anything off drops the whole field.
const CS_IDS = ['odometer', 'saboteur', 'investor', 'trophycase', 'reservetank', 'burnout', 'rationer', 'longhaul', 'daredevil', 'conductor', 'choreographer', 'spacehog', 'marathon', 'grandtour', 'luckynumber', 'demolition', 'drummer', 'parade', 'deepranger', 'recruiter'];
function cleanCs(c) {
  if (!isObj(c)) return null;
  const o = {}; let n = 0;
  for (const k of Object.keys(c)) {
    const id = k.replace(/_2$/, '');   // a Body Double's own value
    if (!CS_IDS.includes(id)) return null;
    if (id === 'demolition') { if (!Array.isArray(c[k]) || c[k].length !== 4 || !c[k].every(x => isNum(x, -1e6, 1e6))) return null; o[k] = c[k].map(r3); }
    else { if (!isNum(c[k], -1e12, 1e12)) return null; o[k] = r3(c[k]); }
    n++;
  }
  return n ? o : null;
}
function cleanCv(c) {
  if (!isObj(c)) return null;
  const keys = Object.keys(c); if (!keys.length || keys.length > 40) return null;
  const o = {};
  for (const k of keys) { if (!ID_RE.test(k) || !isInt(c[k], 2, 999)) return null; o[k] = c[k]; }
  return o;
}
// v0.10.26: one route's final breakdown {dp,de:[[amount,text]], wp,we:[[k,text,value]], ng?, nw?}. Text: short, and only the characters the breakdown lines use (no < > & " or backtick).
const BD_LINES = 64, BD_TXT = /^[A-Za-z0-9 (),+\u2212\u00d7.\u2019':\/%!?;=*#-]{0,80}$/;
function cleanBd(q) {
  if (!isObj(q)) return null;
  const okKeys = ['dp', 'de', 'wp', 'we', 'ng', 'nw']; for (const k of Object.keys(q)) if (!okKeys.includes(k)) return null;
  const dl = a => { if (!Array.isArray(a) || a.length > BD_LINES) return null; const o = []; for (const x of a) { if (!Array.isArray(x) || x.length !== 2 || !isNum(x[0], -BIG, BIG) || typeof x[1] !== 'string' || !BD_TXT.test(x[1])) return null; o.push([r3(x[0]), x[1]]); } return o; };
  const wl = a => { if (!Array.isArray(a) || a.length > BD_LINES) return null; const o = []; for (const x of a) { if (!Array.isArray(x) || x.length !== 3 || (x[0] !== 'a' && x[0] !== 'm') || typeof x[1] !== 'string' || !BD_TXT.test(x[1]) || !isNum(x[2], -1e12, 1e12)) return null; o.push([x[0], x[1], r3(x[2])]); } return o; };
  const dp = dl(q.dp), de = dl(q.de), wp = wl(q.wp), we = wl(q.we); if (!dp || !de || !wp || !we) return null;
  const o = { dp, de, wp, we };
  if (q.ng === 1) o.ng = 1; else if (q.ng !== undefined) return null;
  if (q.nw === 1) o.nw = 1; else if (q.nw !== undefined) return null;
  return o;
}
// the build as stored: too big -> the optional extras go first (breakdowns, then crew values); the rest is kept
function buildJson(b, opt) {
  const c = cleanBuild(b, opt); if (!c) return null;
  let j = JSON.stringify(c); if (j.length <= BUILD_MAX) return j;
  if (Array.isArray(c.rt)) { c.rt = c.rt.map(r => { const y = Object.assign({}, r); delete y.bd; return y; }); j = JSON.stringify(c); if (j.length <= BUILD_MAX) return j; }
  delete c.cs; delete c.cv; j = JSON.stringify(c); return j.length <= BUILD_MAX ? j : null;
}

/* ---------- routes ---------- */
async function register(request, env) {
  const b = await readJson(request), now = Date.now();
  const pn = parseName(b.name);
  if (!pn) fail(400, 'badname', 'Pick a name from the lists');
  if (typeof b.key !== 'string' || !HEX64.test(b.key)) fail(400, 'badkey', 'Bad password data');
  const name = pn.a + ' ' + pn.b + ' ' + pad2(pn.n);
  if (await env.DB.prepare('SELECT 1 AS x FROM players WHERE name = ?').bind(name).first()) fail(409, 'taken', 'That name is taken', { suggest: await suggestName(env.DB, pn) });
  if (!(await bump(env.DB, 'reg:' + denverDayKey(now), DAILY_ACCOUNTS))) fail(429, 'busy', 'Too many new accounts today. Try again tomorrow.');
  const salt = randomHex(16), hash = await sha256Hex(salt + b.key);
  let id;
  try { id = (await env.DB.prepare('INSERT INTO players(name,salt,hash,created) VALUES(?,?,?,?) RETURNING id').bind(name, salt, hash, now).first()).id; }
  catch (e) { fail(409, 'taken', 'That name is taken', { suggest: await suggestName(env.DB, pn) }); }
  return { token: await newSession(env.DB, id, now), name };
}
async function login(request, env) {
  const b = await readJson(request), now = Date.now();
  const pn = parseName(b.name);
  if (!pn) fail(400, 'badname', 'Pick a name from the lists');
  if (typeof b.key !== 'string' || !HEX64.test(b.key)) fail(400, 'badkey', 'Bad password data');
  const name = pn.a + ' ' + pn.b + ' ' + pad2(pn.n);
  const p = await env.DB.prepare('SELECT id, salt, hash, locked_until FROM players WHERE name = ?').bind(name).first();
  if (!p) fail(404, 'notfound', 'No account with that name');
  if (p.locked_until > now) { const minutes = Math.ceil((p.locked_until - now) / 60000); fail(429, 'locked', 'Too many wrong passwords. Try again in ' + minutes + ' min.', { minutes }); }
  if (!safeEqual(await sha256Hex(p.salt + b.key), p.hash)) {
    const r = await env.DB.prepare('UPDATE players SET fails = fails + 1 WHERE id = ? RETURNING fails').bind(p.id).first();
    if (r && r.fails >= MAX_FAILS) {
      await env.DB.prepare('UPDATE players SET fails = 0, locked_until = ? WHERE id = ?').bind(now + LOCK_MS, p.id).run();
      fail(429, 'locked', 'Too many wrong passwords. Try again in 10 min.', { minutes: 10 });
    }
    fail(401, 'wrong', 'Wrong password', { left: Math.max(0, MAX_FAILS - (r ? r.fails : 0)) });
  }
  await env.DB.prepare('UPDATE players SET fails = 0, locked_until = 0 WHERE id = ?').bind(p.id).run();
  return { token: await newSession(env.DB, p.id, now), name };
}
async function logout(request, env) {
  const u = await auth(request, env);
  await env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(u.token_hash).run();
  return { ok: true };
}
async function getRun(request, env) {
  const u = await auth(request, env);
  const r = await env.DB.prepare('SELECT rev, data, updated FROM runs WHERE player_id = ?').bind(u.id).first();
  return r ? { rev: r.rev, data: r.data, updated: r.updated } : { rev: 0, data: null, updated: 0 };
}
async function putRun(request, env) {
  const u = await auth(request, env), now = Date.now();
  const b = await readJson(request, CAP_RUN);
  if (b.data !== null && typeof b.data !== 'string') fail(400, 'baddata', 'data must be a string or null');
  if (b.data && b.data.length > CAP_RUN) fail(413, 'toolarge', 'Run too large');
  const force = b.force === true, base = Number.isInteger(b.baseRev) && b.baseRev >= 0 ? b.baseRev : -1;
  const cur = await env.DB.prepare('SELECT rev, data, updated FROM runs WHERE player_id = ?').bind(u.id).first();
  const curRev = cur ? cur.rev : 0;
  const conflict = () => ({ error: 'conflict', msg: 'This run was also played on another device.', rev: curRev, data: cur ? cur.data : null, updated: cur ? cur.updated : 0 });
  if (!force && base !== curRev) return [409, conflict()];
  // one statement: insert, or bump the rev only if it is still the rev we read (atomic)
  const r = await env.DB.prepare('INSERT INTO runs(player_id,rev,data,updated) VALUES(?,1,?,?) ON CONFLICT(player_id) DO UPDATE SET rev = rev + 1, data = excluded.data, updated = excluded.updated WHERE ? = 1 OR runs.rev = ? RETURNING rev')
    .bind(u.id, b.data, now, force ? 1 : 0, base).first();
  if (!r) {   // somebody else got in between: report the stored run
    const c2 = await env.DB.prepare('SELECT rev, data, updated FROM runs WHERE player_id = ?').bind(u.id).first();
    return [409, { error: 'conflict', msg: 'This run was also played on another device.', rev: c2 ? c2.rev : 0, data: c2 ? c2.data : null, updated: c2 ? c2.updated : 0 }];
  }
  return { rev: r.rev, updated: now };
}
async function postScores(request, env) {
  const u = await auth(request, env), now = Date.now();
  const b = await readJson(request, CAP_SCORES);
  if (!Array.isArray(b.items) || b.items.length > 60) fail(400, 'baditems', 'Send up to 60 scores at a time');
  const stmts = [], isScore = []; let rejected = 0;
  for (const it of b.items) {
    const ok = it && typeof it.key === 'string' && it.key.length >= 1 && it.key.length <= 64 && typeof it.version === 'string' && it.version.length >= 1 && it.version.length <= 16
      && Number.isInteger(it.score) && it.score >= 1 && it.score <= BIG && Number.isInteger(it.mission) && it.mission >= 1 && it.mission <= 12 && Number.isInteger(it.season);
    if (!ok) { rejected++; continue; }
    const season = Math.min(SEASON, Math.max(1, it.season));
    stmts.push(env.DB.prepare('INSERT OR IGNORE INTO scores(player_id,key,score,mission,season,version,created) VALUES(?,?,?,?,?,?,?)').bind(u.id, it.key, it.score, it.mission, season, it.version, now)); isScore.push(true);
    // a bad or mismatching build never costs the score: it is just not stored
    if (it.build !== undefined) {
      const j = buildJson(it.build), c = j && JSON.parse(j);
      if (c && c.sc === it.score && c.m === it.mission) { stmts.push(env.DB.prepare('INSERT OR IGNORE INTO score_builds(player_id,key,data,created) VALUES(?,?,?,?)').bind(u.id, it.key, j, now)); isScore.push(false); }
    }
  }
  let added = 0;
  if (stmts.length) (await env.DB.batch(stmts)).forEach((r, i) => { if (isScore[i]) added += (r.meta && r.meta.changes) || 0; });
  return { ok: true, added, rejected };
}
/* ---------- v0.12.0: the Infinite board (table infinite_scores, additive). One row per player and run; the upsert keeps the best mission, then score.
   If the table is missing (schema not applied yet) only these two endpoints are affected. ---------- */
const noTable = e => /no such table/i.test(String(e && (e.message || e)));
async function postInfinite(request, env) {
  const u = await auth(request, env), now = Date.now();
  const b = await readJson(request, CAP_SCORES);
  if (!Array.isArray(b.items) || b.items.length > 60) fail(400, 'baditems', 'Send up to 60 scores at a time');
  const good = []; let rejected = 0;
  for (const it of b.items) {
    const ok = it && typeof it.run === 'string' && RUN_RE.test(it.run) && typeof it.version === 'string' && VER_RE.test(it.version)
      && isInt(it.score, 1, BIG) && isInt(it.mission, 13, MAX_MISSION) && Number.isInteger(it.season);
    if (ok) good.push(it); else rejected++;
  }
  let added = 0;
  try {
    const stmts = good.map(it => env.DB.prepare('INSERT INTO infinite_scores(player_id,run,mission,score,season,version,created) VALUES(?,?,?,?,?,?,?) ON CONFLICT(player_id,run) DO UPDATE SET mission = excluded.mission, score = excluded.score, season = excluded.season, version = excluded.version, created = excluded.created '
      + 'WHERE excluded.mission > infinite_scores.mission OR (excluded.mission = infinite_scores.mission AND excluded.score > infinite_scores.score)')
      .bind(u.id, it.run, it.mission, it.score, Math.min(SEASON, Math.max(1, it.season)), it.version, now));
    if (stmts.length) (await env.DB.batch(stmts)).forEach(r => { added += (r.meta && r.meta.changes) || 0; });
  } catch (e) { if (noTable(e)) fail(503, 'noinfinite', 'The Infinite board is not set up yet'); throw e; }
  return { ok: true, added, rejected };
}
async function getInfiniteBoard(request, env, url) {
  const me = await auth(request, env, true), { filt, fb } = boardFilter(url, Date.now());
  const best = 'SELECT s.rowid AS sid, s.player_id AS pid, p.name AS name, s.mission AS mission, s.score AS score, s.created AS created, ROW_NUMBER() OVER (PARTITION BY s.player_id ORDER BY s.mission DESC, s.score DESC, s.created ASC) AS rn FROM infinite_scores s JOIN players p ON p.id = s.player_id WHERE p.hidden = 0 AND' + filt;
  try {
    const top = await env.DB.prepare('SELECT sid, name, mission, score FROM (' + best + ') WHERE rn = 1 ORDER BY mission DESC, score DESC, created ASC, pid ASC LIMIT 50').bind(...fb).all();
    const rows = []; let prev = null, prevRank = 0;
    (top.results || []).forEach((r, i) => { const k = r.mission + ':' + r.score, rank = k === prev ? prevRank : i + 1; prev = k; prevRank = rank; rows.push({ rank, name: r.name, mission: r.mission, score: r.score, id: r.sid }); });
    let mine = null;
    if (me) {
      const m = await env.DB.prepare('SELECT s.mission AS mission, s.score AS score FROM infinite_scores s WHERE s.player_id = ? AND' + filt + 'ORDER BY s.mission DESC, s.score DESC, s.created ASC LIMIT 1').bind(me.id, ...fb).first();
      if (m) {
        const c = await env.DB.prepare('SELECT COUNT(*) AS c FROM (' + best + ') WHERE rn = 1 AND (mission > ? OR (mission = ? AND score > ?))').bind(...fb, m.mission, m.mission, m.score).first();
        mine = { rank: (c ? c.c : 0) + 1, mission: m.mission, score: m.score };
      }
    }
    return { rows, me: mine, season: SEASON };
  } catch (e) { if (noTable(e)) return { rows: [], me: null, season: SEASON }; throw e; }
}
// v0.13.1: the build of an Infinite board row: that run's cleared build on the row's mission (its best). id = the row's rowid; the run id and player id never leave the server.
async function getInfiniteBuild(env, url) {
  const id = String(url.searchParams.get('id') || '');
  if (!/^\d{1,12}$/.test(id)) fail(404, 'nobuild', 'No such build');
  let r = null;
  try {
    r = await env.DB.prepare('SELECT s.mission AS mission, s.score AS score, s.version AS version, s.created AS created, p.name AS name, b.data AS data FROM infinite_scores s JOIN players p ON p.id = s.player_id '
      + 'JOIN mission_builds b ON b.run = s.run AND b.mission = s.mission AND b.cleared = 1 AND (b.player_id IS NULL OR b.player_id = s.player_id) WHERE s.rowid = ? AND p.hidden = 0 ORDER BY b.attempt DESC LIMIT 1').bind(+id).first();
  } catch (e) { if (!noTable(e)) throw e; }
  let build = null; try { build = r && cleanBuild(JSON.parse(r.data)); } catch (e) {}   // no `sx`: the Starport fields are dropped
  if (!build) fail(404, 'nobuild', 'No build saved for this run');
  return { id: +id, name: r.name, score: r.score, mission: r.mission, version: r.version, created: r.created, build };
}
const HAS_BUILD = '(EXISTS(SELECT 1 FROM score_builds b WHERE b.player_id = s.player_id AND b.key = s.key))';
// Fewer players than this on a board: it lists every score. From this many on: one row (the best) per player.
const ALL_SCORES_UNDER = 10;
// period + patch filters, shared by the board and the player view
function boardFilter(url, now) {
  const period = ['day', 'week', 'all'].includes(url.searchParams.get('period')) ? url.searchParams.get('period') : 'day';
  const patch = url.searchParams.get('patch') !== '0';
  // week = the rolling last 7 days (the param keeps its name for old clients); day = the Denver calendar day
  const since = period === 'day' ? denverDayStart(now) : period === 'week' ? now - 7 * 86400000 : 0;
  const filt = ' s.created >= ? AND (? = 0 OR s.season = ?) ';
  const fb = [since, patch ? 1 : 0, SEASON];
  return { filt, fb };
}
async function getBoard(request, env, url) {
  const me = await auth(request, env, true), { filt, fb } = boardFilter(url, Date.now());
  const pc = await env.DB.prepare('SELECT COUNT(DISTINCT s.player_id) AS c FROM scores s JOIN players p ON p.id = s.player_id WHERE p.hidden = 0 AND' + filt).bind(...fb).first();
  const all = (pc ? pc.c : 0) < ALL_SCORES_UNDER;
  const best = 'SELECT p.id AS pid, p.name AS name, s.score AS score, s.mission AS mission, s.created AS created, s.id AS sid, ' + HAS_BUILD + ' AS hb, ROW_NUMBER() OVER (PARTITION BY s.player_id ORDER BY s.score DESC, s.created ASC, s.id ASC) AS rn FROM scores s JOIN players p ON p.id = s.player_id WHERE p.hidden = 0 AND' + filt;
  const top = await env.DB.prepare('SELECT name, score, mission, sid, hb FROM (' + best + ')' + (all ? '' : ' WHERE rn = 1') + ' ORDER BY score DESC, created ASC, pid ASC, rn ASC LIMIT 50').bind(...fb).all();
  const rows = []; let prev = null, prevRank = 0;
  (top.results || []).forEach((r, i) => { const rank = prev !== null && r.score === prev ? prevRank : i + 1; prev = r.score; prevRank = rank; rows.push({ rank, name: r.name, score: r.score, mission: r.mission, id: r.sid, hb: !!r.hb }); });
  let mine = null;
  if (me) {
    const m = await env.DB.prepare('SELECT s.score AS score, s.mission AS mission FROM scores s WHERE s.player_id = ? AND' + filt + 'ORDER BY s.score DESC, s.created ASC, s.id ASC LIMIT 1').bind(me.id, ...fb).first();
    if (m) {
      // the rank counts rows above mine: every better score while all are listed, else every player with a better best
      const c = await env.DB.prepare(all ? 'SELECT COUNT(*) AS c FROM scores s JOIN players p ON p.id = s.player_id WHERE p.hidden = 0 AND' + filt + 'AND s.score > ?'
        : 'SELECT COUNT(*) AS c FROM (SELECT s.player_id AS pid, MAX(s.score) AS mx FROM scores s JOIN players p ON p.id = s.player_id WHERE p.hidden = 0 AND' + filt + 'GROUP BY s.player_id) WHERE mx > ?').bind(...fb, m.score).first();
      mine = { rank: (c ? c.c : 0) + 1, score: m.score, mission: m.mission };
    }
  }
  return { rows, me: mine, season: SEASON, all };
}
// a player's top 5 under the same filters as the board (hidden players answer like unknown ones)
async function getPlayer(env, url) {
  const name = String(url.searchParams.get('name') || '').slice(0, 64), { filt, fb } = boardFilter(url, Date.now());
  const p = await env.DB.prepare('SELECT id, name FROM players WHERE name = ? AND hidden = 0').bind(name).first();
  if (!p) fail(404, 'noplayer', 'No such player');
  const t = await env.DB.prepare('SELECT s.id AS id, s.score AS score, s.mission AS mission, s.version AS version, s.created AS created, ' + HAS_BUILD + ' AS hb FROM scores s WHERE s.player_id = ? AND' + filt + 'ORDER BY s.score DESC, s.created ASC, s.id ASC LIMIT 5').bind(p.id, ...fb).all();
  return { name: p.name, top: topRows(t.results) };
}
const topRows = rs => (rs || []).map(r => ({ id: r.id, score: r.score, mission: r.mission, version: r.version, created: r.created, hb: !!r.hb }));
async function getMe(request, env) {
  const u = await auth(request, env);
  const t = await env.DB.prepare('SELECT s.id AS id, s.score AS score, s.mission AS mission, s.version AS version, s.created AS created, ' + HAS_BUILD + ' AS hb FROM scores s WHERE s.player_id = ? ORDER BY score DESC, created ASC, id ASC LIMIT 5').bind(u.id).all();
  return { name: u.name, top: topRows(t.results) };
}
async function getBuild(env, url) {
  const id = String(url.searchParams.get('id') || '');
  if (!/^\d{1,12}$/.test(id)) fail(404, 'nobuild', 'No such build');
  const r = await env.DB.prepare('SELECT s.id AS id, s.score AS score, s.mission AS mission, s.version AS version, s.created AS created, p.name AS name, b.data AS data FROM scores s JOIN players p ON p.id = s.player_id JOIN score_builds b ON b.player_id = s.player_id AND b.key = s.key WHERE s.id = ? AND p.hidden = 0').bind(+id).first();
  if (!r) fail(404, 'nobuild', 'No such build');
  let build = null; try { build = JSON.parse(r.data); } catch (e) {}
  if (!build) fail(404, 'nobuild', 'No such build');
  return { id: r.id, name: r.name, score: r.score, mission: r.mission, version: r.version, created: r.created, build };
}
/* Automatic run logs (v0.10.24). Never readable through any public endpoint. A run can only be updated by the device that created it, or by the same signed-in player. */
const ENDED = ['active', 'won', 'lost', 'abandoned', 'replaced'];
async function postRunlog(request, env) {
  const me = await auth(request, env, true), now = Date.now();
  const b = await readJson(request, CAP_RUNLOG);
  if (typeof b.device !== 'string' || !DEV_RE.test(b.device) || typeof b.run !== 'string' || !RUN_RE.test(b.run) || typeof b.version !== 'string' || !VER_RE.test(b.version)
    || !ENDED.includes(b.ended) || typeof b.log !== 'string') fail(400, 'badrun', 'Bad run log');
  if (b.builds !== undefined && (!Array.isArray(b.builds) || b.builds.length > 40)) fail(400, 'badrun', 'Bad run log');
  let rep = null;
  if (b.report !== undefined && b.report !== null) {
    const r = b.report;
    if (!isObj(r) || (r.note !== undefined && typeof r.note !== 'string') || (r.fun !== undefined && !isInt(r.fun, 0, 5)) || (r.dif !== undefined && !isInt(r.dif, 0, 5))) fail(400, 'badrun', 'Bad run log');
    rep = { note: String(r.note || '').slice(0, 500), fun: r.fun | 0, dif: r.dif | 0 };
  }
  const old = await env.DB.prepare('SELECT device, player_id FROM run_logs WHERE run = ?').bind(b.run).first();
  if (old && !(old.device === b.device || (me && old.player_id != null && old.player_id === me.id))) fail(403, 'notyours', 'Not your run');
  const day = denverDayKey(now);
  if (!(await bump(env.DB, 'rl:' + day, DAILY_RUNLOGS))) fail(429, 'busy', 'Too many logs today');
  if (!(await bump(env.DB, 'rld:' + b.device + ':' + day, DEVICE_RUNLOGS))) fail(429, 'busy', 'Too many logs from this device today');
  const log = b.log.length > LOG_MAX ? b.log.slice(b.log.length - LOG_MAX) : b.log;   // keep the newest part
  const note = rep ? ('Fun ' + (rep.fun || '-') + '/5, difficulty ' + (rep.dif || '-') + '/5: ' + rep.note).slice(0, 600) : null;
  await env.DB.prepare('INSERT INTO run_logs(run,device,player_id,version,status,log,reported,note,created,updated) VALUES(?,?,?,?,?,?,?,?,?,?) ON CONFLICT(run) DO UPDATE SET version = excluded.version, '
    + "status = CASE WHEN run_logs.status != 'active' AND excluded.status = 'active' THEN run_logs.status ELSE excluded.status END, log = excluded.log, updated = excluded.updated, "
    + 'player_id = COALESCE(run_logs.player_id, excluded.player_id), reported = MAX(run_logs.reported, excluded.reported), note = COALESCE(excluded.note, run_logs.note)')
    .bind(b.run, b.device, me ? me.id : null, b.version, b.ended, log, rep ? 1 : 0, note, now, now).run();
  const stmts = []; let rejected = 0;
  for (const x of (b.builds || [])) {
    const j = buildJson(x, { sx: true }), c = j && JSON.parse(j);
    if (!c) { rejected++; continue; }
    stmts.push(env.DB.prepare('INSERT OR IGNORE INTO mission_builds(run,mission,attempt,player_id,device,version,score,target,cleared,data,created) VALUES(?,?,?,?,?,?,?,?,?,?,?)')
      .bind(b.run, c.m, c.a, me ? me.id : null, b.device, c.gv, c.sc || 0, c.tg || 0, c.cl || 0, j, now));
  }
  if (stmts.length) await env.DB.batch(stmts);
  return { ok: true, builds: stmts.length, rejected };
}
// Daily clean-up: run logs not updated for 60 days go (mission_builds stay), and old per-device counters
export async function purge(env, now = Date.now()) {
  const r = await env.DB.prepare('DELETE FROM run_logs WHERE updated < ?').bind(now - RETAIN_DAYS * 86400000).run();
  await env.DB.prepare("DELETE FROM counters WHERE key LIKE 'rld:%' AND key NOT LIKE ?").bind('%:' + denverDayKey(now)).run();
  return (r.meta && r.meta.changes) || 0;
}
async function postLog(request, env) {
  if (!env.DISCORD_WEBHOOK) fail(503, 'nolog', 'Log sending is not set up');
  const ct = request.headers.get('Content-Type') || '';
  if (!/^multipart\/form-data/i.test(ct)) fail(400, 'badform', 'Expected a form');
  const buf = await readBytes(request, CAP_LOG);
  let form;
  try { form = await new Response(buf, { headers: { 'Content-Type': ct } }).formData(); } catch (e) { fail(400, 'badform', 'Bad form'); }
  let content = '';
  try { const pj = JSON.parse(String(form.get('payload_json') || '{}')); if (pj && typeof pj.content === 'string') content = pj.content; } catch (e) { fail(400, 'badform', 'Bad form'); }
  const file = form.get('files[0]');
  if (!(await bump(env.DB, 'log:' + denverDayKey(Date.now()), DAILY_LOGS))) fail(429, 'busy', 'Too many logs today');
  const out = new FormData();
  out.append('payload_json', JSON.stringify({ content: content.slice(0, 1900), allowed_mentions: { parse: [] } }));
  if (file && typeof file !== 'string') out.append('files[0]', file, String(file.name || 'log.txt').replace(/[^\w.\-]/g, '_').slice(0, 80));
  let res;
  try { res = await fetch(env.DISCORD_WEBHOOK, { method: 'POST', body: out }); } catch (e) { fail(502, 'upstream', 'Could not reach the log channel'); }
  if (!res.ok) fail(502, 'upstream', 'The log channel refused it');
  return { ok: true };
}

export default {
  async scheduled(event, env, ctx) { ctx.waitUntil(purge(env)); },
  async fetch(request, env) {
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: corsHeaders(request) });
    try {
      const url = new URL(request.url), path = url.pathname.replace(/\/+$/, ''), m = request.method;
      let out;
      if (path === '/api/health' && m === 'GET') out = { ok: true, season: SEASON };
      else if (path === '/api/register' && m === 'POST') out = await register(request, env);
      else if (path === '/api/login' && m === 'POST') out = await login(request, env);
      else if (path === '/api/logout' && m === 'POST') out = await logout(request, env);
      else if (path === '/api/run' && m === 'GET') out = await getRun(request, env);
      else if (path === '/api/run' && m === 'PUT') out = await putRun(request, env);
      else if (path === '/api/scores' && m === 'POST') out = await postScores(request, env);
      else if (path === '/api/infinite' && m === 'POST') out = await postInfinite(request, env);
      else if (path === '/api/infinite/board' && m === 'GET') out = await getInfiniteBoard(request, env, url);
      else if (path === '/api/infbuild' && m === 'GET') out = await getInfiniteBuild(env, url);
      else if (path === '/api/board' && m === 'GET') out = await getBoard(request, env, url);
      else if (path === '/api/player' && m === 'GET') out = await getPlayer(env, url);
      else if (path === '/api/me' && m === 'GET') out = await getMe(request, env);
      else if (path === '/api/build' && m === 'GET') out = await getBuild(env, url);
      else if (path === '/api/runlog' && m === 'POST') out = await postRunlog(request, env);
      else if (path === '/api/log' && m === 'POST') out = await postLog(request, env);
      else return reply(request, 404, { error: 'notfound', msg: 'Not found' });
      if (Array.isArray(out)) return reply(request, out[0], out[1]);
      return reply(request, 200, out);
    } catch (e) {
      if (e instanceof HttpError) return reply(request, e.status, { error: e.code, msg: e.message, ...(e.extra || {}) });
      console.error(request.method, new URL(request.url).pathname, e && e.stack || e);
      return reply(request, 500, { error: 'server', msg: 'Something went wrong' });
    }
  },
};
