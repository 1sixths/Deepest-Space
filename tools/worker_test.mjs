// node tools/worker_test.mjs   (Node 22+): runs the Worker's fetch handler against a node:sqlite D1 shim.
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import worker, { cleanBuild } from '../worker/index.js';
import { NAME_A, NAME_B, NAME_SKIP } from '../worker/names.js';
import { SEASON } from '../worker/season.js';
import { denverDayStart, denverDayKey } from '../worker/time.js';
import { makeDB } from './d1shim.mjs';
const here = path.dirname(fileURLToPath(import.meta.url));
let pass = 0, failed = 0;
const tests = [];
const t = (n, f) => tests.push([n, f]);
const realNow = Date.now;
let env, base = Date.UTC(2026, 11, 18, 18, 0, 0);   // Fri 18 Dec 2026 11:00 MST
const setNow = ms => { Date.now = () => ms; };
const fresh = () => { env = { DB: makeDB() }; setNow(base); };
const key = s => crypto.createHash('sha256').update('k' + s).digest('hex');
async function call(method, url, body, { token, headers = {}, raw } = {}) {
  const h = { ...headers };
  if (token) h.Authorization = 'Bearer ' + token;
  let b = raw;
  if (body !== undefined && raw === undefined) { b = JSON.stringify(body); h['Content-Type'] = 'application/json'; }
  const res = await worker.fetch(new Request('https://deepest-space.sixths.workers.dev' + url, { method, headers: h, body: b }), env);
  let j = null; try { j = await res.json(); } catch (e) {}
  return { status: res.status, body: j, headers: res.headers };
}
const reg = async (name, pw = 'a') => call('POST', '/api/register', { name, key: key(pw) });
let seq = 0;
const newPlayer = async () => { const n = 'Amber Badger ' + String(seq++ % 99 + 1 === 69 ? 70 : seq % 99 + 1).padStart(2, '0'); let r = await reg(n); if (r.status === 409) r = await reg(r.body.suggest); assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
const post = (token, items) => call('POST', '/api/scores', { items }, { token });
const it = (k, score, o = {}) => ({ key: k, score, mission: 3, season: SEASON, version: '0.10.21', ...o });

t('health and unknown route', async () => { fresh(); const r = await call('GET', '/api/health'); assert.deepEqual(r.body, { ok: true, season: SEASON }); assert.equal((await call('GET', '/api/nope')).status, 404); });
t('register: ok, taken+suggest, bad name, 69, bad key', async () => {
  fresh();
  const r = await reg('Amber Badger 07'); assert.equal(r.status, 200); assert.equal(r.body.name, 'Amber Badger 07'); assert.equal(r.body.token.length, 64);
  const r2 = await reg('Amber Badger 07'); assert.equal(r2.status, 409); assert.equal(r2.body.error, 'taken'); assert.equal(r2.body.suggest, 'Amber Badger 08');
  await reg('Amber Badger 08'); assert.equal((await reg('Amber Badger 07')).body.suggest, 'Amber Badger 06');
  assert.equal((await reg('Amber Badger 69')).status, 400);
  assert.equal((await reg('Amber Zzz 10')).status, 400); assert.equal((await reg('amber badger 10')).status, 400); assert.equal((await reg('Amber Badger 7')).status, 400);
  assert.equal((await call('POST', '/api/register', { name: 'Amber Badger 11', key: 'nothex' })).status, 400);
  assert.equal(NAME_SKIP.includes(69), true);
  // password material is not stored in the clear
  const row = env.DB.raw.prepare('SELECT * FROM players WHERE name = ?').get('Amber Badger 07'); assert(row.hash !== key('a') && row.salt.length === 32);
});
t('register: suggestion skips 69 and edges', async () => {
  fresh(); await reg('Amber Badger 68'); const r = await reg('Amber Badger 68'); assert.equal(r.body.suggest, 'Amber Badger 67');
  await reg('Amber Badger 00'); assert.equal((await reg('Amber Badger 00')).body.suggest, 'Amber Badger 01');
  await reg('Amber Badger 70'); await reg('Amber Badger 67'); assert.equal((await reg('Amber Badger 68')).body.suggest, 'Amber Badger 66');
  assert.equal((await reg('Amber Badger 70')).body.suggest, 'Amber Badger 71');
});
t('register: 500 a day cap, resets next Denver day', async () => {
  fresh(); env.DB.raw.prepare("INSERT INTO counters(key,n) VALUES('reg:2026-12-18',499)").run();
  assert.equal((await reg('Amber Badger 01')).status, 200); const r = await reg('Amber Badger 02'); assert.equal(r.status, 429); assert.equal(r.body.error, 'busy');
  setNow(base + 24 * 3600000); assert.equal((await reg('Amber Badger 02')).status, 200);
});
t('login: ok, wrong, lockout after 5, minutes, reset, unknown', async () => {
  fresh(); await reg('Amber Badger 05', 'good');
  let r = await call('POST', '/api/login', { name: 'Amber Badger 05', key: key('good') }); assert.equal(r.status, 200); assert(r.body.token);
  r = await call('POST', '/api/login', { name: 'Amber Badger 05', key: key('bad') }); assert.equal(r.status, 401); assert.equal(r.body.error, 'wrong');
  r = await call('POST', '/api/login', { name: 'Amber Badger 05', key: key('good') });
  assert.equal(r.status, 200); assert.equal(env.DB.raw.prepare('SELECT fails FROM players').get().fails, 0);   // success resets
  for (let i = 0; i < 4; i++) assert.equal((await call('POST', '/api/login', { name: 'Amber Badger 05', key: key('bad') })).status, 401);
  r = await call('POST', '/api/login', { name: 'Amber Badger 05', key: key('bad') }); assert.equal(r.status, 429); assert.equal(r.body.error, 'locked'); assert.equal(r.body.minutes, 10);
  r = await call('POST', '/api/login', { name: 'Amber Badger 05', key: key('good') }); assert.equal(r.status, 429, 'even the right password is refused while locked');
  setNow(base + 4 * 60000); r = await call('POST', '/api/login', { name: 'Amber Badger 05', key: key('good') }); assert.equal(r.body.minutes, 6);
  setNow(base + 10 * 60000 + 1); r = await call('POST', '/api/login', { name: 'Amber Badger 05', key: key('good') }); assert.equal(r.status, 200);
  assert.equal((await call('POST', '/api/login', { name: 'Amber Badger 09', key: key('x') })).status, 404);
  assert.equal((await call('POST', '/api/login', { name: 'nonsense', key: key('x') })).status, 400);
});
t('logout kills the session; auth required', async () => {
  fresh(); const p = await newPlayer();
  assert.equal((await call('GET', '/api/run', undefined, { token: p.token })).status, 200);
  assert.equal((await call('GET', '/api/run')).status, 401);
  assert.equal((await call('POST', '/api/logout', {}, { token: p.token })).status, 200);
  assert.equal((await call('GET', '/api/run', undefined, { token: p.token })).status, 401);
});
t('sessions are capped per player', async () => {
  fresh(); await reg('Amber Badger 05', 'g'); for (let i = 0; i < 14; i++) await call('POST', '/api/login', { name: 'Amber Badger 05', key: key('g') });
  assert(env.DB.raw.prepare('SELECT COUNT(*) c FROM sessions').get().c <= 10);
});
t('run: save, rev, conflict, force, null, caps', async () => {
  fresh(); const p = await newPlayer(), T = { token: p.token };
  let r = await call('GET', '/api/run', undefined, T); assert.deepEqual(r.body, { rev: 0, data: null, updated: 0 });
  r = await call('PUT', '/api/run', { data: 'one', baseRev: 0 }, T); assert.equal(r.status, 200); assert.equal(r.body.rev, 1);
  r = await call('PUT', '/api/run', { data: 'two', baseRev: 1 }, T); assert.equal(r.body.rev, 2);
  r = await call('PUT', '/api/run', { data: 'stale', baseRev: 1 }, T); assert.equal(r.status, 409); assert.equal(r.body.rev, 2); assert.equal(r.body.data, 'two'); assert(r.body.updated > 0);
  r = await call('PUT', '/api/run', { data: 'forced', baseRev: 1, force: true }, T); assert.equal(r.status, 200); assert.equal(r.body.rev, 3);
  r = await call('PUT', '/api/run', { data: null, baseRev: 3 }, T); assert.equal(r.body.rev, 4);
  r = await call('GET', '/api/run', undefined, T); assert.equal(r.body.data, null); assert.equal(r.body.rev, 4);
  r = await call('PUT', '/api/run', { data: 'x', baseRev: 7 }, T); assert.equal(r.status, 409);
  r = await call('PUT', '/api/run', { data: 5, baseRev: 4 }, T); assert.equal(r.status, 400);
  r = await call('PUT', '/api/run', { data: 'x'.repeat(400 * 1024 + 10), baseRev: 4 }, T); assert.equal(r.status, 413);
  const p2 = await newPlayer(); r = await call('PUT', '/api/run', { data: 'a', baseRev: 5 }, { token: p2.token }); assert.equal(r.status, 409, 'new player, wrong rev'); assert.equal(r.body.rev, 0);
  assert.equal((await call('GET', '/api/run', undefined, { token: p2.token })).body.data, null, 'runs are per player');
});
t('scores: dedupe, limits, clamp, server time', async () => {
  fresh(); const p = await newPlayer(), T = p.token;
  let r = await post(T, [it('r:1:1', 500), it('r:1:1', 900)]); assert.equal(r.body.added, 1);
  r = await post(T, [it('r:1:1', 700)]); assert.equal(r.body.added, 0);
  assert.equal(env.DB.raw.prepare('SELECT score FROM scores').get().score, 500, 'first one wins; no overwrite');
  r = await post(T, [it('a', 0), it('b', -4), it('c', 9.1e15), it('d', 1.5), it('e', 5, { mission: 0 }), it('f', 5, { mission: 13 }), it('g', 5, { season: 'x' }), it('', 5), it('h', 5, { version: '' }), { key: 'z' }, null, it('ok', 10000000)]);
  assert.equal(r.body.added, 1); assert.equal(r.body.rejected, 11);
  await post(T, [it('hi', 8, { season: 99 }), it('lo', 9, { season: -5 })]);
  assert.deepEqual(env.DB.raw.prepare("SELECT key,season FROM scores WHERE key IN ('hi','lo') ORDER BY key").all().map(x => [x.key, x.season]), [['hi', SEASON], ['lo', 1]]);
  assert.equal(env.DB.raw.prepare("SELECT created FROM scores WHERE key='hi'").get().created, base, 'created = server time');
  r = await post(T, Array.from({ length: 61 }, (_, i) => it('m' + i, 5))); assert.equal(r.status, 400);
  r = await post(T, Array.from({ length: 60 }, (_, i) => it('n' + i, 5))); assert.equal(r.body.added, 60);
  assert.equal((await call('POST', '/api/scores', { items: [] })).status, 401);
  const q = await newPlayer(); r = await post(q.token, [it('r:1:1', 321)]); assert.equal(r.body.added, 1, 'same key under another player is fine');
});
const board = (q, token) => call('GET', '/api/board?' + q, undefined, { token });
const addPlayers = (n, score = 10) => { for (let i = 0; i < n; i++) { env.DB.raw.prepare('INSERT INTO players(id,name,salt,hash,created) VALUES(?,?,?,?,?)').run(700 + i, 'Extra ' + i, 's', 'h', base); env.DB.raw.prepare('INSERT INTO scores(player_id,key,score,mission,season,version,created) VALUES(?,?,?,?,?,?,?)').run(700 + i, 'x', score, 3, SEASON, 'v', base); } };
t('board: best per player, order, ties share rank, earlier first', async () => {
  fresh(); const ps = []; for (let i = 0; i < 4; i++) ps.push(await newPlayer());
  await post(ps[0].token, [it('a', 300), it('b', 700, { mission: 9 })]);
  setNow(base + 1000); await post(ps[1].token, [it('a', 700, { mission: 4 })]);
  setNow(base + 2000); await post(ps[2].token, [it('a', 500)]); await post(ps[3].token, [it('a', 500)]);
  addPlayers(10); const r = await board('period=all&patch=1'); assert.equal(r.body.rows.length, 14); assert.equal(r.status, 200);
  assert.deepEqual(r.body.rows.slice(0, 4).map(x => [x.rank, x.name, x.score, x.mission]), [[1, ps[0].name, 700, 9], [1, ps[1].name, 700, 4], [3, ps[2].name, 500, 3], [3, ps[3].name, 500, 3]]);
  assert.equal(r.body.me, null); assert.equal(r.body.season, SEASON);
});
t('board: day = the Denver day, week = the rolling last 7 days (DST-safe), all', async () => {
  fresh(); const p = await newPlayer(), q = await newPlayer();
  // 2026-12-18 is a Friday. Denver midnight (MST) = 07:00 UTC.
  const fri0 = Date.UTC(2026, 11, 18, 7, 0, 0); assert.equal(denverDayStart(base), fri0);
  setNow(fri0 - 1); await post(p.token, [it('late-thu', 400)]);          // 23:59:59.999 Thursday
  setNow(fri0); await post(q.token, [it('fri-first', 100)]);           // exactly midnight Friday
  setNow(base);
  let r = await board('period=day&patch=0'); assert.deepEqual(r.body.rows.map(x => x.score), [100]);
  // boundary: 7 days minus 1 ms old counts, 7 days plus 1 ms does not
  const WEEK = 7 * 86400000;
  fresh(); const a = await newPlayer(), b = await newPlayer(), c = await newPlayer();
  setNow(base - WEEK - 1); await post(c.token, [it('old', 900)]);
  setNow(base - WEEK + 1); await post(a.token, [it('in', 400)]);
  setNow(base); await post(b.token, [it('now', 100)]);
  r = await board('period=week&patch=0'); assert.deepEqual(r.body.rows.map(x => x.score), [400, 100]);
  r = await board('period=all&patch=0'); assert.deepEqual(r.body.rows.map(x => x.score), [900, 400, 100]);
  // DST: spring forward 8 Mar 2026 (Sunday 02:00 MST -> MDT). Monday 9 Mar midnight is UTC-6.
  assert.equal(denverDayStart(Date.UTC(2026, 2, 9, 18)), Date.UTC(2026, 2, 9, 6));
  assert.equal(denverDayStart(Date.UTC(2026, 2, 8, 12)), Date.UTC(2026, 2, 8, 7), 'the DST day itself starts at MST midnight');
  assert.equal(denverDayStart(Date.UTC(2026, 10, 2, 18)), Date.UTC(2026, 10, 2, 7));
  // live check around the 2026 fall-back with the real handler
  fresh(); const z = await newPlayer(); const nov2 = Date.UTC(2026, 10, 2, 7);
  setNow(nov2 - 1); await post(z.token, [it('a', 50)]); setNow(nov2 + 5); await post(z.token, [it('b', 60)]);
  setNow(nov2 + 3600000); r = await board('period=day&patch=0'); assert.deepEqual(r.body.rows.map(x => x.score), [60]);
  assert.equal(denverDayStart(nov2 - 1), Date.UTC(2026, 10, 1, 6), 'before the boundary the day is Sunday (MDT midnight, a 25-hour day)');
});
t('board: patch filter uses SEASON', async () => {
  fresh(); const p = await newPlayer(); env.DB.raw.prepare('INSERT INTO scores(player_id,key,score,mission,season,version,created) VALUES(?,?,?,?,?,?,?)').run(1, 'old', 999, 5, SEASON + 1, 'x', base);
  env.DB.raw.prepare('INSERT INTO scores(player_id,key,score,mission,season,version,created) VALUES(?,?,?,?,?,?,?)').run(1, 'old0', 800, 5, SEASON - 1, 'x', base);
  await post(p.token, [it('cur', 100)]);
  let r = await board('period=all&patch=1'); assert.deepEqual(r.body.rows.map(x => x.score), [100], 'only SEASON');
  r = await board('period=all&patch=0'); assert.deepEqual(r.body.rows.map(x => x.score), [999, 800, 100]);
  r = await board('period=bogus'); assert.equal(r.status, 200);
});
t('board: hidden players are excluded but still see their own me', async () => {
  fresh(); const a = await newPlayer(), b = await newPlayer(); await post(a.token, [it('a', 900)]); await post(b.token, [it('a', 500)]);
  env.DB.raw.prepare('UPDATE players SET hidden = 1 WHERE name = ?').run(a.name);
  let r = await board('period=all&patch=1'); assert.deepEqual(r.body.rows.map(x => x.name), [b.name]);
  r = await board('period=all&patch=1', a.token); assert.deepEqual(r.body.me, { rank: 1, score: 900, mission: 3 }); assert.deepEqual(r.body.rows.map(x => x.name), [b.name]);
  r = await board('period=all&patch=1', b.token); assert.equal(r.body.me.rank, 1, 'hidden player does not push others down');
});
t('board: me rank beyond the top 50, and ties in me', async () => {
  fresh(); const me = await newPlayer(); const db = env.DB.raw;
  for (let i = 0; i < 60; i++) { db.prepare('INSERT INTO players(id,name,salt,hash,created) VALUES(?,?,?,?,?)').run(100 + i, 'Bot ' + i, 's', 'h', base); db.prepare('INSERT INTO scores(player_id,key,score,mission,season,version,created) VALUES(?,?,?,?,?,?,?)').run(100 + i, 'k', 1000 + i, 3, SEASON, 'v', base); }
  db.prepare('UPDATE scores SET score = 1059 WHERE player_id = 101').run();   // tie at the top with player 159
  await post(me.token, [it('m', 1005)]);
  const r = await board('period=all&patch=1', me.token);
  assert.equal(r.body.rows.length, 50); assert.equal(r.body.rows[0].rank, 1); assert.equal(r.body.rows[1].rank, 1); assert.equal(r.body.rows[2].rank, 3);
  assert.equal(r.body.me.rank, 1 + db.prepare('SELECT COUNT(*) c FROM scores WHERE score > 1005 AND player_id != ?').get(1).c); assert(r.body.me.rank > 50);
  assert(!r.body.rows.some(x => x.name === me.name));
});
t('board: every score under 10 players, one per player from 10 on; hidden players do not count', async () => {
  fresh(); const p = await newPlayer(), q = await newPlayer(); await post(p.token, [it('a', 900), it('b', 800), it('c', 100)]); await post(q.token, [it('a', 850), it('b', 700)]);
  let r = await board('period=all&patch=1', q.token); assert.equal(r.body.all, true);
  assert.deepEqual(r.body.rows.map(x => [x.rank, x.name, x.score]), [[1, p.name, 900], [2, q.name, 850], [3, p.name, 800], [4, q.name, 700], [5, p.name, 100]]); assert.equal(r.body.me.rank, 2);
  addPlayers(7); r = await board('period=all&patch=1'); assert.equal(r.body.all, true, '9 players'); assert.equal(r.body.rows.length, 12);
  env.DB.raw.prepare("INSERT INTO players(id,name,salt,hash,created,hidden) VALUES(800,'Ghost','s','h',0,1)").run(); env.DB.raw.prepare("INSERT INTO scores(player_id,key,score,mission,season,version,created) VALUES(800,'x',5000,3,?,'v',?)").run(SEASON, base);
  r = await board('period=all&patch=1'); assert.equal(r.body.all, true, 'hidden player not counted'); assert(!r.body.rows.some(x => x.name === 'Ghost'));
  env.DB.raw.prepare('UPDATE players SET hidden = 0 WHERE id = 800').run();
  r = await board('period=all&patch=1', q.token); assert.equal(r.body.all, false, '10 players'); assert.equal(r.body.rows.length, 10); assert.equal(r.body.rows.filter(x => x.name === p.name).length, 1); assert.equal(r.body.me.rank, 3);
});
t('player: top 5 with the board filters; hidden and unknown are 404', async () => {
  fresh(); const p = await newPlayer(); setNow(base - 40 * 86400000); await post(p.token, [it('old', 999)]); setNow(base); await post(p.token, [1, 2, 3, 4, 5, 6].map(i => it('k' + i, i * 100)));
  env.DB.raw.prepare("UPDATE scores SET season = ? WHERE key = 'k6'").run(SEASON - 1);
  const pl = (qs, n = p.name) => call('GET', '/api/player?name=' + encodeURIComponent(n) + '&' + qs);
  let r = await pl('period=all&patch=0'); assert.equal(r.body.name, p.name); assert.deepEqual(r.body.top.map(x => x.score), [999, 600, 500, 400, 300]); assert.deepEqual(Object.keys(r.body.top[0]).sort(), ['created', 'hb', 'id', 'mission', 'score', 'version']);
  r = await pl('period=day&patch=0'); assert.deepEqual(r.body.top.map(x => x.score), [600, 500, 400, 300, 200]);
  r = await pl('period=day&patch=1'); assert.deepEqual(r.body.top.map(x => x.score), [500, 400, 300, 200, 100]);
  assert.equal((await pl('period=all', 'Nobody Here 11')).status, 404); env.DB.raw.prepare('UPDATE players SET hidden = 1').run(); assert.equal((await pl('period=all')).status, 404);
});
t('me: own top 5', async () => {
  fresh(); const p = await newPlayer(); await post(p.token, [1, 2, 3, 4, 5, 6, 7].map(i => it('k' + i, i * 100, { mission: i })));
  const r = await call('GET', '/api/me', undefined, { token: p.token }); assert.equal(r.body.name, p.name); assert.deepEqual(r.body.top.map(x => x.score), [700, 600, 500, 400, 300]); assert(r.body.top[0].version && r.body.top[0].created);
});
t('CORS: only the two sites and localhost', async () => {
  fresh();
  const o = async (origin, method = 'GET', path = '/api/health') => (await worker.fetch(new Request('https://x.workers.dev' + path, { method, headers: { Origin: origin, 'Access-Control-Request-Method': 'PUT' } }), env));
  for (const ok of ['https://deepest-space.sixths.workers.dev', 'https://zenosreach.sixths.workers.dev', 'https://1sixths.github.io', 'http://localhost:8080', 'http://localhost']) { const r = await o(ok); assert.equal(r.headers.get('Access-Control-Allow-Origin'), ok, ok); }
  for (const no of ['https://evil.example', 'https://1sixths.github.io.evil.com', 'http://localhost.evil.com', 'http://127.0.0.1:3000', 'null']) assert.equal((await o(no)).headers.get('Access-Control-Allow-Origin'), null, no);
  const pre = await o('https://1sixths.github.io', 'OPTIONS', '/api/run'); assert.equal(pre.status, 204); assert(/Authorization/.test(pre.headers.get('Access-Control-Allow-Headers'))); assert(/PUT/.test(pre.headers.get('Access-Control-Allow-Methods')));
  const bad = await o('https://evil.example', 'OPTIONS', '/api/run'); assert.equal(bad.headers.get('Access-Control-Allow-Origin'), null);
});
t('body caps', async () => {
  fresh(); const r = await call('POST', '/api/login', undefined, { raw: JSON.stringify({ name: 'a'.repeat(5000), key: 'x' }), headers: { 'Content-Type': 'application/json' } }); assert.equal(r.status, 413);
  assert.equal((await call('POST', '/api/login', undefined, { raw: 'not json', headers: { 'Content-Type': 'application/json' } })).status, 400);
});
const logForm = (content, extra = {}) => { const fd = new FormData(); fd.append('payload_json', JSON.stringify({ content, ...extra })); fd.append('files[0]', new Blob(['log text'], { type: 'text/plain' }), 'deepest space v1.txt'); return fd; };
t('log: 503 without secret; forwards with forced allowed_mentions, cut content, cap 300/day', async () => {
  fresh(); let r = await worker.fetch(new Request('https://x/api/log', { method: 'POST', body: logForm('hi') }), env); assert.equal(r.status, 503);
  env.DISCORD_WEBHOOK = 'https://discord.invalid/hook'; const sent = []; const realFetch = globalThis.fetch;
  globalThis.fetch = async (u, init) => { sent.push([u, init]); return new Response(null, { status: 204 }); };
  try {
    r = await worker.fetch(new Request('https://x/api/log', { method: 'POST', body: logForm('@everyone ' + 'x'.repeat(3000), { allowed_mentions: { parse: ['everyone'] } }) }), env); assert.equal(r.status, 200);
    assert.equal(sent.length, 1); assert.equal(sent[0][0], 'https://discord.invalid/hook'); const fd = sent[0][1].body; const pj = JSON.parse(fd.get('payload_json'));
    assert.deepEqual(pj.allowed_mentions, { parse: [] }); assert.equal(pj.content.length, 1900); const f = fd.get('files[0]'); assert.equal(await f.text(), 'log text'); assert.equal(f.name, 'deepest_space_v1.txt');
    env.DB.raw.prepare("UPDATE counters SET n = 300 WHERE key LIKE 'log:%'").run();
    r = await worker.fetch(new Request('https://x/api/log', { method: 'POST', body: logForm('again') }), env); assert.equal(r.status, 429); assert.equal(sent.length, 1);
    globalThis.fetch = async () => new Response('no', { status: 500 }); setNow(base + 86400000);
    r = await worker.fetch(new Request('https://x/api/log', { method: 'POST', body: logForm('again') }), env); assert.equal(r.status, 502);
    r = await worker.fetch(new Request('https://x/api/log', { method: 'POST', body: 'plain', headers: { 'Content-Type': 'text/plain' } }), env); assert.equal(r.status, 400);
  } finally { globalThis.fetch = realFetch; }
});

/* ---------- v0.10.24: builds, run logs ---------- */
const card = (n, o = {}) => ({ n, ...o });
const mkBuild = (o = {}) => ({ v: 1, gv: '0.10.24', m: 3, a: 1, hz: null, sc: 500, tg: 400, cl: 1, crew: ['rookie', 'pilot'], disc: ['recon'], pl: [1, 0, 2, 0], hu: 3, cr: 12, sv: 0,
  rt: [{ k: [card(3), { b: 1 }, card(5, { u: ['gilded'], p: 1 }), card(9, { c: 2 })], d: 40, w: 2.5, s: 100 }, { k: [], d: 0, w: 1, s: 0 }, { k: [card(1)], d: 10, w: 1, s: 10 }, { k: [], d: 0, w: 1, s: 0 }], ...o });
const rlBody = (o = {}) => ({ device: 'dev-aaaaaaaa', run: 'run1abcd', version: '0.10.24', ended: 'active', log: 'LOG TEXT', builds: [], ...o });
const rl = (body, token) => call('POST', '/api/runlog', body, { token });
t('build: stored with the score, shown on board/player/me, GET /api/build', async () => {
  fresh(); const p = await newPlayer();
  let r = await post(p.token, [it('b:1:1', 500, { build: mkBuild() }), it('b:2:1', 300, { build: mkBuild({ sc: 999 }) }), it('b:3:1', 200)]);
  assert.equal(r.body.added, 3, 'a mismatching build never costs the score');
  assert.equal(env.DB.raw.prepare('SELECT COUNT(*) AS c FROM score_builds').get().c, 1);
  r = await call('GET', '/api/board?period=all&patch=0'); const row = r.body.rows.find(x => x.score === 500); assert.equal(row.hb, true); assert(row.id > 0);
  assert.equal(r.body.rows.find(x => x.score === 300).hb, false);
  r = await call('GET', '/api/build?id=' + row.id); assert.equal(r.status, 200); assert.equal(r.body.name, p.name); assert.equal(r.body.score, 500); assert.deepEqual(r.body.build.crew, ['rookie', 'pilot']); assert.equal(r.body.build.rt[0].k[2].p, 1);
  r = await call('GET', '/api/me', undefined, { token: p.token }); assert.equal(r.body.top[0].hb, true); assert.equal(r.body.top[0].id, row.id);
  r = await call('GET', '/api/player?name=' + encodeURIComponent(p.name) + '&period=all&patch=0'); assert.equal(r.body.top[0].hb, true);
  assert.equal((await call('GET', '/api/build?id=99999')).status, 404); assert.equal((await call('GET', '/api/build?id=abc')).status, 404);
  env.DB.raw.prepare('UPDATE players SET hidden = 1').run(); assert.equal((await call('GET', '/api/build?id=' + row.id)).status, 404, 'hidden players have no builds');
});
t('build: validation, re-serialised known fields only, script injection', async () => {
  fresh(); const p = await newPlayer();
  const evil = mkBuild({ crew: ['<script>alert(1)</script>'] }); assert.equal(env.DB.raw.prepare('SELECT 1').get() && 1, 1);
  const bad = [evil, mkBuild({ hz: '"><img src=x onerror=alert(1)>' }), mkBuild({ gv: '<b>' }), mkBuild({ v: 2 }), mkBuild({ pl: [1, 2, 3] }), mkBuild({ rt: [] }), mkBuild({ sc: 1.5 }),
    mkBuild({ rt: [{ k: [{ n: 'x' }], d: 1, w: 1, s: 1 }, { k: [], d: 0, w: 1, s: 0 }, { k: [], d: 0, w: 1, s: 0 }, { k: [], d: 0, w: 1, s: 0 }] }),
    mkBuild({ rt: [{ k: [{ n: 1, u: ['a b'] }], d: 1, w: 1, s: 1 }, { k: [], d: 0, w: 1, s: 0 }, { k: [], d: 0, w: 1, s: 0 }, { k: [], d: 0, w: 1, s: 0 }] }),
    mkBuild({ crew: Array.from({ length: 41 }, (_, i) => 'c' + i) }), 'string', [], null];
  for (let i = 0; i < bad.length; i++) { const r = await post(p.token, [it('v:' + i + ':1', 500, { build: bad[i] })]); assert.equal(r.body.added, 1, 'score kept #' + i); }
  assert.equal(env.DB.raw.prepare('SELECT COUNT(*) AS c FROM score_builds').get().c, 0, 'no bad build stored');
  const sneaky = { ...mkBuild(), extra: '<script>', evil: { x: 1 } }; sneaky.rt[0].zzz = 'y'; sneaky.rt[0].k[0].onclick = 'z';
  await post(p.token, [it('ok:3:1', 500, { build: sneaky })]);
  const stored = JSON.parse(env.DB.raw.prepare("SELECT data FROM score_builds WHERE key = 'ok:3:1'").get().data);
  assert(!('extra' in stored) && !('evil' in stored) && !('zzz' in stored.rt[0]) && !('onclick' in stored.rt[0].k[0]), 'unknown fields dropped');
  assert(!/script/.test(JSON.stringify(stored)));
  const big = mkBuild(); big.rt[0].k = Array.from({ length: 61 }, () => card(1)); assert.equal((await post(p.token, [it('big:3:1', 500, { build: big })])).body.added, 1);
  assert.equal(env.DB.raw.prepare("SELECT COUNT(*) AS c FROM score_builds WHERE key = 'big:3:1'").get().c, 0);
});
// v0.10.26: optional crew values (cs) and per-route breakdowns (rt[i].bd): strict, and a bad one only loses itself
const mkBd = (o = {}) => ({ dp: [[-5, 'Fuel'], [12, '3 (again, streak +2, Lv 3 +1.5)']], de: [[4, 'Safety Officer (2 cards)']], wp: [['a', 'Gilded +1', 1], ['m', 'Endurance Pilot \u00d71.2', 1.2]], we: [['a', 'Chief Engineer +2.4', 2.4]], ...o });
t('build v0.10.26: cs and bd accepted, stored cleaned; old builds without them still accepted', async () => {
  fresh(); const p = await newPlayer(); const b = mkBuild({ cs: { odometer: 2.4, longhaul: 1.75, demolition: [1, 0, 2, 0] } }); b.rt[0].bd = mkBd(); b.rt[2].bd = mkBd({ ng: 1, nw: 1 });
  let r = await post(p.token, [it('n:3:1', 500, { build: b }), it('o:3:1', 500, { build: mkBuild() })]); assert.equal(r.body.added, 2);
  const st = JSON.parse(env.DB.raw.prepare("SELECT data FROM score_builds WHERE key = 'n:3:1'").get().data);
  assert.equal(st.v, 1); assert.deepEqual(st.cs, { odometer: 2.4, longhaul: 1.75, demolition: [1, 0, 2, 0] }); assert.deepEqual(st.rt[0].bd, mkBd()); assert.equal(st.rt[2].bd.ng, 1); assert.equal(st.rt[1].bd, undefined);
  const old = JSON.parse(env.DB.raw.prepare("SELECT data FROM score_builds WHERE key = 'o:3:1'").get().data); assert.equal(old.cs, undefined); assert.equal(old.rt[0].bd, undefined); assert.equal(old.rt[0].d, 40);
  const g = await call('GET', '/api/build?id=' + env.DB.raw.prepare("SELECT id FROM scores WHERE key = 'n:3:1'").get().id); assert.equal(g.status, 200); assert.equal(g.body.build.cs.odometer, 2.4);
});
t('build v0.11.8: the Conductor counter, Clone Tech, new crew ids and the Matching / Mirror Pilot breakdown lines are accepted', async () => {
  fresh(); const p = await newPlayer(); const b = mkBuild({ cs: { odometer: 1, conductor: 0.4 } }); b.crew = ['conductor', 'matchmaker', 'broadcaster']; b.rt[0].k = [card(5, { u: ['clone', 'gilded'] }), card(5, { p: 1 })];
  b.rt[0].bd = mkBd({ dp: [[-25, 'Fuel'], [12, '5 (Matching +2)']], wp: [['a', 'Mirror Pilot +0.3', 0.2], ['a', 'The Broadcaster +0.4', 0.4]], we: [['a', 'The Conductor +0.4', 0.4]] });
  const r = await post(p.token, [it('v:3:1', 500, { build: b })]); assert.equal(r.body.added, 1);
  const st = JSON.parse(env.DB.raw.prepare("SELECT data FROM score_builds WHERE key = 'v:3:1'").get().data);
  assert.equal(st.cs.conductor, 0.4); assert.deepEqual(st.crew, ['conductor', 'matchmaker', 'broadcaster']); assert.deepEqual(st.rt[0].k[0].u, ['clone', 'gilded']); assert.equal(st.rt[0].bd.wp[0][1], 'Mirror Pilot +0.3'); assert.equal(st.rt[0].bd.dp[1][1], '5 (Matching +2)');
});
t('build v0.10.26: a bad cs / bd is dropped, the build and the score are kept', async () => {
  fresh(); const p = await newPlayer(); let n = 0;
  const badCs = [{ nope: 1 }, { odometer: 'x' }, { odometer: Infinity }, { odometer: 1e13 }, { demolition: [1, 2] }, { demolition: 5 }, [1], 'x', { odometer: 1, __proto__x: 2 }];
  const badBd = [mkBd({ dp: [[1, '<script>alert(1)</script>']] }), mkBd({ dp: [[1, 'a&b']] }), mkBd({ dp: [[1, 'say "hi"']] }), mkBd({ dp: [[1, 'x`y']] }), mkBd({ dp: [[1, 'x'.repeat(81)]] }), mkBd({ dp: Array.from({ length: 65 }, () => [1, 'x']) }),
    mkBd({ wp: [['z', 'x', 1]] }), mkBd({ wp: [['a', 'x', NaN]] }), mkBd({ dp: [['1', 'x']] }), mkBd({ dp: [[1]] }), mkBd({ extra: 1 }), mkBd({ ng: 2 }), mkBd({ de: 'x' }), 'x', [1, 2], { dp: 1 }];
  for (const cs of badCs) { const b = mkBuild({ cs }); const key = 'c:' + (n++) + ':1'; assert.equal((await post(p.token, [it(key, 500, { build: b })])).body.added, 1, 'score kept'); const row = env.DB.raw.prepare('SELECT data FROM score_builds WHERE key = ?').get(key); assert(row, 'build kept for ' + JSON.stringify(cs)); assert.equal(JSON.parse(row.data).cs, undefined); }
  for (const bd of badBd) { const b = mkBuild(); b.rt[0].bd = bd; b.rt[2].bd = mkBd(); const key = 'd:' + (n++) + ':1'; assert.equal((await post(p.token, [it(key, 500, { build: b })])).body.added, 1); const row = env.DB.raw.prepare('SELECT data FROM score_builds WHERE key = ?').get(key); assert(row, 'build kept for ' + JSON.stringify(bd)); const st = JSON.parse(row.data); assert.equal(st.rt[0].bd, undefined, JSON.stringify(bd)); assert.deepEqual(st.rt[2].bd, mkBd(), 'the good route keeps its breakdown'); assert.equal(st.rt[0].d, 40); }
  const b = mkBuild(); b.rt[0].bd = mkBd({ dp: [[1, '<img src=x onerror=1>']] }); await post(p.token, [it('html:3:1', 500, { build: b })]); assert(!/[<>]|onerror/.test(env.DB.raw.prepare("SELECT data FROM score_builds WHERE key = 'html:3:1'").get().data));
});
t('build v0.10.26: too big with the extras -> they are dropped (breakdowns first), the build stays; run-log builds use the same cleaner', async () => {
  fresh(); const p = await newPlayer(); const b = mkBuild({ cs: { odometer: 1 } }); for (const i of [0, 2]) b.rt[i].bd = mkBd({ dp: Array.from({ length: 64 }, () => [1, 'x'.repeat(80)]) }); b.rt[0].k = Array.from({ length: 40 }, () => card(7, { u: ['gilded', 'echo'] }));
  assert(JSON.stringify(b).length > 12288);
  assert.equal((await post(p.token, [it('f:3:1', 500, { build: b })])).body.added, 1); const st = JSON.parse(env.DB.raw.prepare("SELECT data FROM score_builds WHERE key = 'f:3:1'").get().data);
  assert.equal(st.rt[0].bd, undefined); assert.equal(st.rt[2].bd, undefined); assert.equal(st.rt[0].k.length, 40);
  const b2 = mkBuild({ cs: { odometer: 1 } }); b2.rt[0].bd = mkBd({ dp: [[1, '<b>']] }); b2.rt[2].bd = mkBd();
  const r = await rl(rlBody({ run: 'run9abcd', builds: [b2] })); assert.equal(r.body.builds, 1); const m = JSON.parse(env.DB.raw.prepare('SELECT data FROM mission_builds').get().data); assert.equal(m.rt[0].bd, undefined); assert.deepEqual(m.rt[2].bd, mkBd()); assert.equal(m.cs.odometer, 1);
});
t('build: a batch of 60 scores with builds fits the body cap', async () => {
  fresh(); const p = await newPlayer();
  const items = Array.from({ length: 60 }, (_, i) => { const b = mkBuild({ sc: 100 + i }); b.rt[0].k = Array.from({ length: 40 }, () => card(7, { u: ['gilded', 'echo', 'twin'] })); return it('big' + i, 100 + i, { build: b }); });
  assert(JSON.stringify({ items }).length > 100000);
  const r = await post(p.token, items); assert.equal(r.status, 200); assert.equal(r.body.added, 60);
  assert.equal(env.DB.raw.prepare('SELECT COUNT(*) AS c FROM score_builds').get().c, 60);
});
t('runlog: upsert, builds, ownership, auth optional, never readable', async () => {
  fresh();
  let r = await rl(rlBody({ builds: [mkBuild({ so: ['a', 'b'], sb: ['a'], sp: ['b'] }), { bad: 1 }] })); assert.equal(r.status, 200); assert.equal(r.body.builds, 1); assert.equal(r.body.rejected, 1);
  r = await rl(rlBody({ log: 'LOG TEXT 2', ended: 'won', builds: [mkBuild(), mkBuild({ m: 4, a: 1 })] })); assert.equal(r.status, 200);
  assert.equal(env.DB.raw.prepare('SELECT COUNT(*) AS c FROM run_logs').get().c, 1); const row = env.DB.raw.prepare('SELECT * FROM run_logs').get();
  assert.equal(row.log, 'LOG TEXT 2'); assert.equal(row.status, 'won'); assert.equal(row.player_id, null); assert.equal(row.reported, 0);
  assert.equal(env.DB.raw.prepare('SELECT COUNT(*) AS c FROM mission_builds').get().c, 2, 'the same mission is not stored twice');
  assert.deepEqual(JSON.parse(env.DB.raw.prepare('SELECT data FROM mission_builds WHERE mission = 3').get().data).so, ['a', 'b']);
  r = await rl(rlBody({ log: 'late', ended: 'active' })); assert.equal(env.DB.raw.prepare('SELECT status FROM run_logs').get().status, 'won', 'a final status is not reverted');
  r = await rl(rlBody({ device: 'dev-bbbbbbbb' })); assert.equal(r.status, 403, 'another device cannot touch the run');
  const p = await newPlayer(); r = await rl(rlBody({ run: 'run2abcd' }), p.token); assert.equal(r.status, 200);
  assert.equal(env.DB.raw.prepare("SELECT player_id FROM run_logs WHERE run = 'run2abcd'").get().player_id > 0, true);
  r = await rl(rlBody({ run: 'run2abcd', device: 'dev-cccccccc', log: 'moved' }), p.token); assert.equal(r.status, 200, 'the same signed-in player may continue on another device');
  r = await rl(rlBody({ run: 'run2abcd', device: 'dev-dddddddd' })); assert.equal(r.status, 403);
  const q = await newPlayer(); r = await rl(rlBody({ run: 'run2abcd', device: 'dev-eeeeeeee' }), q.token); assert.equal(r.status, 403, 'another player cannot');
  r = await rl(rlBody({ run: 'run3abcd' }), 'f'.repeat(64)); assert.equal(r.status, 200, 'a bad token only means no player');
  for (const u of ['/api/runlog', '/api/run_logs', '/api/logs', '/api/board', '/api/me', '/api/player?name=x']) { const g = await call('GET', u, undefined, { token: p.token }); assert(!JSON.stringify(g.body || {}).includes('LOG TEXT'), u); }
});
t('runlog: validation, injection, caps, report', async () => {
  fresh();
  for (const o of [{ device: 'x' }, { device: '<script>alert(1)</script>' }, { run: 'a b' }, { run: 'x'.repeat(41) }, { version: '<x>' }, { ended: 'nope' }, { log: 5 }, { builds: 'x' }, { builds: Array.from({ length: 41 }, () => mkBuild()) }, { report: { note: 5 } }, { report: { fun: 9 } }])
    assert.equal((await rl(rlBody(o))).status, 400, JSON.stringify(o).slice(0, 40));
  assert.equal((await rl(rlBody({ builds: [mkBuild({ so: ['<script>'] })] }))).body.rejected, 1);
  assert.equal(env.DB.raw.prepare('SELECT COUNT(*) AS c FROM mission_builds').get().c, 0);
  const huge = 'a'.repeat(300000) + 'b'.repeat(300000); await rl(rlBody({ run: 'bigrun1', log: huge }));
  const l = env.DB.raw.prepare("SELECT log FROM run_logs WHERE run = 'bigrun1'").get().log; assert.equal(l.length, 400000); assert(l.endsWith('b') && l.startsWith('a'), 'keeps the newest part');
  assert.equal((await call('POST', '/api/runlog', undefined, { raw: 'x'.repeat(1600 * 1024), headers: { 'Content-Type': 'application/json' } })).status, 413);
  let r = await rl(rlBody({ run: 'rep1abcd', report: { note: 'It froze <b>x</b>', fun: 2, dif: 4 } })); assert.equal(r.status, 200);
  let row = env.DB.raw.prepare("SELECT reported, note FROM run_logs WHERE run = 'rep1abcd'").get(); assert.equal(row.reported, 1); assert(row.note.includes('It froze') && row.note.length < 700);
  await rl(rlBody({ run: 'rep1abcd', log: 'newer' })); row = env.DB.raw.prepare("SELECT reported, note FROM run_logs WHERE run = 'rep1abcd'").get(); assert.equal(row.reported, 1, 'stays reported'); assert(row.note);
  await rl(rlBody({ run: 'rep2abcd', report: { note: 'x'.repeat(5000) } })); assert(env.DB.raw.prepare("SELECT note FROM run_logs WHERE run = 'rep2abcd'").get().note.length <= 600);
  fresh(); for (let i = 0; i < 120; i++) assert.equal((await rl(rlBody({ run: 'cap' + String(i).padStart(4, '0') }))).status, 200);
  assert.equal((await rl(rlBody({ run: 'capzzzz1' }))).status, 429, 'per-device daily cap'); assert.equal((await rl(rlBody({ run: 'capzzzz2', device: 'dev-other999' }))).status, 200, 'other devices are fine');
  setNow(base + 86400000); assert.equal((await rl(rlBody({ run: 'capzzzz3' }))).status, 200, 'the cap resets the next day');
  fresh(); env.DB.raw.prepare("INSERT INTO counters(key,n) VALUES(?,?)").run('rl:' + denverDayKey(base), 20000); assert.equal((await rl(rlBody())).status, 429, 'global daily cap');
});
t('runlog: retention (60 days) keeps mission_builds; the scheduled handler runs it', async () => {
  fresh(); await rl(rlBody({ run: 'old1abcd', builds: [mkBuild()] })); setNow(base + 30 * 86400000); await rl(rlBody({ run: 'new1abcd', builds: [mkBuild({ m: 5 })] }));
  setNow(base + 61 * 86400000); let waited; await worker.scheduled({}, env, { waitUntil: p => { waited = p; } }); await waited;
  assert.deepEqual(env.DB.raw.prepare('SELECT run FROM run_logs').all().map(x => x.run), ['new1abcd'], 'only the log older than 60 days goes');
  assert.equal(env.DB.raw.prepare('SELECT COUNT(*) AS c FROM mission_builds').get().c, 2);
  assert.equal(env.DB.raw.prepare("SELECT COUNT(*) AS c FROM counters WHERE key LIKE 'rld:%' AND key NOT LIKE '%:' || ?").get(denverDayKey(base + 61 * 86400000)).c, 0, 'old device counters are cleaned');
  const cfg = fs.readFileSync(path.join(here, '..', 'wrangler.jsonc'), 'utf8'); assert(/"crons"\s*:\s*\[\s*"[^"]+"\s*\]/.test(cfg), 'daily cron trigger');
  const sql = fs.readFileSync(path.join(here, '..', 'worker', 'schema.sql'), 'utf8'); for (const l of sql.split('\n').filter(x => /^CREATE/.test(x))) assert(/IF NOT EXISTS/.test(l), 'additive: ' + l.slice(0, 50));
  env.DB.raw.exec(sql);   // running the whole schema again is harmless
});
t('build: repeated Discovery ids (stacked copies) are accepted and kept', async () => {
  fresh(); const p = await newPlayer(); const disc = ['deeppockets', 'deeppockets', 'longvoyage', 'longvoyage', 'longvoyage'];
  await post(p.token, [it('s:1:1', 500, { build: mkBuild({ disc }) })]);
  const row = (await call('GET', '/api/board?period=all&patch=0')).body.rows[0]; assert.equal(row.hb, true);
  assert.deepEqual((await call('GET', '/api/build?id=' + row.id)).body.build.disc, disc);
});
t('names and season match index.html', async () => {
  const html = fs.readFileSync(path.join(here, '..', 'index.html'), 'utf8');
  const grab = n => JSON.parse(html.match(new RegExp('const ' + n + '=(\\[[^\\]]*\\]);'))[1]);
  assert.deepEqual(grab('NAME_A'), NAME_A); assert.deepEqual(grab('NAME_B'), NAME_B); assert.deepEqual(grab('NAME_SKIP'), NAME_SKIP);
  assert.equal(+html.match(/const SCORE_SEASON=(\d+)/)[1], SEASON); assert(/SCORE_SEASON_FROM='\d+\.\d+\.\d+'/.test(html));
  assert(!/discord\.com\/api\/webhooks/.test(html), 'no webhook in the game'); assert(!/DISCORD_WEBHOOK/.test(html));
  assert.equal(new Set(NAME_A).size, NAME_A.length); assert.equal(new Set(NAME_B).size, NAME_B.length);
  for (const f of ['worker/index.js', 'wrangler.jsonc', 'worker/schema.sql']) assert(!/discord\.com\/api\/webhooks/.test(fs.readFileSync(path.join(here, '..', f), 'utf8')));
});

/* ---------- v0.12.0: the Infinite board ---------- */
const inf = (token, items) => call('POST', '/api/infinite', { items }, { token });
const inf1 = (run, mission, score) => ({ run, mission, score, season: SEASON, version: '0.12.0' });
t('infinite: one row per player, best mission then score then earliest; upsert keeps the best per run; own rank', async () => {
  fresh(); const a = (await newPlayer()).token, b = (await newPlayer()).token, c = (await newPlayer()).token;
  assert.equal((await inf(undefined, [])).status, 401);
  assert.equal((await inf(a, [inf1('runaaaa1', 15, 5000)])).body.added, 1);
  assert.equal((await inf(a, [inf1('runaaaa1', 14, 999999)])).body.added, 0, 'a lower mission never replaces');
  assert.equal((await inf(a, [inf1('runaaaa1', 15, 4000)])).body.added, 0);
  assert.equal((await inf(a, [inf1('runaaaa1', 16, 100), inf1('runaaaa2', 13, 9e15)])).body.added, 2);
  setNow(base + 1000); await inf(b, [inf1('runbbbb1', 16, 100)]); await inf(c, [inf1('runcccc1', 16, 200)]);
  const r = await call('GET', '/api/infinite/board?period=all', undefined, { token: b });
  assert.equal(r.status, 200); assert.deepEqual(r.body.rows.map(x => [x.mission, x.score, x.rank]), [[16, 200, 1], [16, 100, 2], [16, 100, 2]]);
  assert.deepEqual(r.body.me, { rank: 2, mission: 16, score: 100 });
  const bad = await inf(a, [inf1('runaaaa3', 12, 5), inf1('runaaaa3', 13, 0), inf1('runaaaa3', 13, 9.1e15), inf1('x', 13, 5), inf1('runaaaa3', 13, 1.5)]);
  assert.equal(bad.body.rejected, 5); assert.equal(bad.body.added, 0);
  assert.equal((await inf(a, Array.from({ length: 61 }, () => inf1('runaaaa1', 17, 1)))).status, 400);
  assert.equal((await post(a, [it('x:13:1', 100, { mission: 13 })])).body.rejected, 1, 'Infinite missions never reach the normal board');
  assert.equal((await call('GET', '/api/board?period=all')).body.rows.length, 0);
});
t('infinite: period and season filters', async () => {
  fresh(); const a = (await newPlayer()).token; await inf(a, [{ ...inf1('runaaaa1', 20, 7), season: Math.max(1, SEASON - 1) }]);
  assert.equal((await call('GET', '/api/infinite/board?period=all&patch=0')).body.rows.length, 1);
  if (SEASON > 1) assert.equal((await call('GET', '/api/infinite/board?period=all&patch=1')).body.rows.length, 0);
  setNow(base + 9 * 86400000); assert.equal((await call('GET', '/api/infinite/board?period=week&patch=0')).body.rows.length, 0);
});
t('infinite: GET /api/infbuild returns the run\'s cleared build of the best mission; no ids leak; hidden and missing are 404', async () => {
  fresh(); const a = (await newPlayer()).token;
  await inf(a, [inf1('runinf01', 15, 5000)]);
  const board = (await call('GET', '/api/infinite/board?period=all')).body.rows; const id = board[0].id; assert.ok(Number.isInteger(id));
  assert.deepEqual(Object.keys(board[0]).sort(), ['id', 'mission', 'name', 'rank', 'score']);
  let r = await call('GET', '/api/infbuild?id=' + id); assert.equal(r.status, 404); assert.equal(r.body.msg, 'No build saved for this run');
  const card = { n: 4 }, rt = { k: [card], d: 1, w: 1, s: 1 };
  const data = m => JSON.stringify({ v: 1, gv: '0.13.1', m, a: 1, hz: null, sc: 5000, tg: 100, cl: 1, crew: ['spacehog'], disc: [], pl: [1, 2, 3, 4], hu: 2, cr: 3, rt: [rt, rt, rt, rt], sv: 0, so: ['x'], sb: ['x'], sp: [], cs: { spacehog: 11 } });
  const ins = env.DB.raw.prepare('INSERT INTO mission_builds(run,mission,attempt,player_id,device,version,score,target,cleared,data,created) VALUES(?,?,?,?,?,?,?,?,?,?,?)');
  ins.run('runinf01', 14, 1, null, 'devicesecret', '0.13.1', 1, 1, 1, data(14), 1);
  ins.run('runinf01', 15, 1, null, 'devicesecret', '0.13.1', 1, 1, 0, data(15), 1);
  assert.equal((await call('GET', '/api/infbuild?id=' + id)).status, 404, 'only a cleared build of the board mission');
  ins.run('runinf01', 15, 2, null, 'devicesecret', '0.13.1', 1, 1, 1, data(15), 1);
  r = await call('GET', '/api/infbuild?id=' + id); assert.equal(r.status, 200); assert.equal(r.body.mission, 15); assert.equal(r.body.build.m, 15); assert.deepEqual(r.body.build.cs, { spacehog: 11 });
  const txt = JSON.stringify(r.body); for (const bad of ['devicesecret', 'runinf01', 'player_id', '"so"', '"sb"']) assert.ok(!txt.includes(bad), bad);
  env.DB.raw.prepare('UPDATE mission_builds SET player_id = 999999').run(); assert.equal((await call('GET', '/api/infbuild?id=' + id)).status, 404, 'another player\'s build is never shown');
  env.DB.raw.prepare('UPDATE mission_builds SET player_id = NULL').run();
  env.DB.raw.prepare('UPDATE players SET hidden = 1').run(); assert.equal((await call('GET', '/api/infbuild?id=' + id)).status, 404, 'hidden players have no builds');
  for (const q of ['99999', 'abc', '1%20OR%201=1', '']) assert.equal((await call('GET', '/api/infbuild?id=' + q)).status, 404);
});
t('infinite: without the table the normal board and score posting still work', async () => {
  fresh(); env.DB.raw.exec('DROP TABLE infinite_scores'); const a = (await newPlayer()).token;
  assert.equal((await post(a, [it('r:1:1', 500)])).body.added, 1);
  assert.equal((await call('GET', '/api/board?period=all', undefined, { token: a })).body.rows.length, 1);
  const p = await inf(a, [inf1('runaaaa1', 15, 5)]); assert.equal(p.status, 503); assert.equal(p.body.error, 'noinfinite');
  const g = await call('GET', '/api/infinite/board?period=all', undefined, { token: a }); assert.equal(g.status, 200); assert.deepEqual(g.body.rows, []);
});
t('infinite: builds and run logs take high missions, big numbers, doubles, levels and two hazards', async () => {
  const b = { v: 1, gv: '0.12.0', m: 36, a: 1, hz: 'tax+solar', sc: 48765432100, tg: 4700000, cl: 1, crew: ['saboteur', 'saboteur_2'], disc: ['bodydouble'], pl: [14, 0, 0, 7], hu: 2, cr: 90, sv: 0,
    cv: { saboteur: 3 }, cs: { saboteur: 1.2, saboteur_2: 0.9 }, rt: [0, 1, 2, 3].map(() => ({ k: [], d: 2e11, w: 5e6, s: 12000000000, bd: { dp: [[2e11, 'x']], de: [], wp: [['m', 'y', 2e6]], we: [] } })) };
  const c = cleanBuild(b); assert(c, 'clean'); assert.deepEqual(c.cv, { saboteur: 3 }); assert.deepEqual(c.cs, b.cs); assert(c.rt[0].bd);
  assert.equal(cleanBuild({ ...b, hz: 'a+b+c' }), null); assert.equal(cleanBuild({ ...b, sc: 1e16 }), null); assert.equal(cleanBuild({ ...b, cv: { saboteur: 'x' } }).cv, undefined);
});
for (const [n, f] of tests) { try { await f(); pass++; console.log('ok  ', n); } catch (e) { failed++; console.log('FAIL', n, '\n   ', (e.stack || e.message).split('\n').slice(0, 4).join('\n    ')); } finally { Date.now = realNow; } }
console.log(`worker tests: ${pass} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
