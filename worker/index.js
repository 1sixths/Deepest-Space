// Deepest Space API: accounts, cloud run, leaderboard, playtest log relay. Cloudflare Worker + D1. Plain JS, no packages, parameterised SQL only.
// The slow password stretch (PBKDF2) runs in the browser (free-plan CPU limit): the server only ever sees the derived key.
import { NAME_A, NAME_B, NAME_SKIP } from './names.js';
import { SEASON } from './season.js';
import { denverDayStart, denverWeekStart, denverDayKey } from './time.js';

const ORIGINS = ['https://deepest-space.sixths.workers.dev', 'https://1sixths.github.io'];
const SET_A = new Set(NAME_A), SET_B = new Set(NAME_B), SKIP = new Set(NAME_SKIP);
const CAP_RUN = 400 * 1024, CAP_LOG = 2 * 1024 * 1024, CAP_OTHER = 4 * 1024;
const DAILY_ACCOUNTS = 500, DAILY_LOGS = 300, MAX_SESSIONS = 10, LOCK_MS = 10 * 60 * 1000, MAX_FAILS = 5;
const HEX64 = /^[0-9a-f]{64}$/;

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
  const b = await readJson(request, 16 * 1024);
  if (!Array.isArray(b.items) || b.items.length > 60) fail(400, 'baditems', 'Send up to 60 scores at a time');
  const stmts = []; let rejected = 0;
  for (const it of b.items) {
    const ok = it && typeof it.key === 'string' && it.key.length >= 1 && it.key.length <= 64 && typeof it.version === 'string' && it.version.length >= 1 && it.version.length <= 16
      && Number.isInteger(it.score) && it.score >= 1 && it.score <= 10000000 && Number.isInteger(it.mission) && it.mission >= 1 && it.mission <= 12 && Number.isInteger(it.season);
    if (!ok) { rejected++; continue; }
    const season = Math.min(SEASON, Math.max(1, it.season));
    stmts.push(env.DB.prepare('INSERT OR IGNORE INTO scores(player_id,key,score,mission,season,version,created) VALUES(?,?,?,?,?,?,?)').bind(u.id, it.key, it.score, it.mission, season, it.version, now));
  }
  let added = 0;
  if (stmts.length) for (const r of await env.DB.batch(stmts)) added += (r.meta && r.meta.changes) || 0;
  return { ok: true, added, rejected };
}
// Fewer players than this on a board: it lists every score. From this many on: one row (the best) per player.
const ALL_SCORES_UNDER = 10;
// period + patch filters, shared by the board and the player view
function boardFilter(url, now) {
  const period = ['day', 'week', 'all'].includes(url.searchParams.get('period')) ? url.searchParams.get('period') : 'day';
  const patch = url.searchParams.get('patch') !== '0';
  const since = period === 'day' ? denverDayStart(now) : period === 'week' ? denverWeekStart(now) : 0;
  const filt = ' s.created >= ? AND (? = 0 OR s.season = ?) ';
  const fb = [since, patch ? 1 : 0, SEASON];
  return { filt, fb };
}
async function getBoard(request, env, url) {
  const me = await auth(request, env, true), { filt, fb } = boardFilter(url, Date.now());
  const pc = await env.DB.prepare('SELECT COUNT(DISTINCT s.player_id) AS c FROM scores s JOIN players p ON p.id = s.player_id WHERE p.hidden = 0 AND' + filt).bind(...fb).first();
  const all = (pc ? pc.c : 0) < ALL_SCORES_UNDER;
  const best = 'SELECT p.id AS pid, p.name AS name, s.score AS score, s.mission AS mission, s.created AS created, ROW_NUMBER() OVER (PARTITION BY s.player_id ORDER BY s.score DESC, s.created ASC, s.id ASC) AS rn FROM scores s JOIN players p ON p.id = s.player_id WHERE p.hidden = 0 AND' + filt;
  const top = await env.DB.prepare('SELECT name, score, mission FROM (' + best + ')' + (all ? '' : ' WHERE rn = 1') + ' ORDER BY score DESC, created ASC, pid ASC, rn ASC LIMIT 50').bind(...fb).all();
  const rows = []; let prev = null, prevRank = 0;
  (top.results || []).forEach((r, i) => { const rank = prev !== null && r.score === prev ? prevRank : i + 1; prev = r.score; prevRank = rank; rows.push({ rank, name: r.name, score: r.score, mission: r.mission }); });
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
  const t = await env.DB.prepare('SELECT s.score AS score, s.mission AS mission, s.version AS version, s.created AS created FROM scores s WHERE s.player_id = ? AND' + filt + 'ORDER BY s.score DESC, s.created ASC, s.id ASC LIMIT 5').bind(p.id, ...fb).all();
  return { name: p.name, top: t.results || [] };
}
async function getMe(request, env) {
  const u = await auth(request, env);
  const t = await env.DB.prepare('SELECT score, mission, version, created FROM scores WHERE player_id = ? ORDER BY score DESC, created ASC, id ASC LIMIT 5').bind(u.id).all();
  return { name: u.name, top: t.results || [] };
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
      else if (path === '/api/board' && m === 'GET') out = await getBoard(request, env, url);
      else if (path === '/api/player' && m === 'GET') out = await getPlayer(env, url);
      else if (path === '/api/me' && m === 'GET') out = await getMe(request, env);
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
