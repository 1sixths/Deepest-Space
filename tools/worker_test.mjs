// node tools/worker_test.mjs   (Node 22+): runs the Worker's fetch handler against a node:sqlite D1 shim.
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import worker from '../worker/index.js';
import { NAME_A, NAME_B, NAME_SKIP } from '../worker/names.js';
import { SEASON } from '../worker/season.js';
import { denverDayStart, denverWeekStart } from '../worker/time.js';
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
  r = await post(T, [it('a', 0), it('b', -4), it('c', 10000001), it('d', 1.5), it('e', 5, { mission: 0 }), it('f', 5, { mission: 13 }), it('g', 5, { season: 'x' }), it('', 5), it('h', 5, { version: '' }), { key: 'z' }, null, it('ok', 10000000)]);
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
t('board: day / week / all across a Denver midnight, Monday and DST', async () => {
  fresh(); const p = await newPlayer(), q = await newPlayer();
  // 2026-12-18 is a Friday. Denver midnight (MST) = 07:00 UTC.
  const fri0 = Date.UTC(2026, 11, 18, 7, 0, 0); assert.equal(denverDayStart(base), fri0);
  const mon0 = Date.UTC(2026, 11, 14, 7, 0, 0); assert.equal(denverWeekStart(base), mon0);
  setNow(fri0 - 1); await post(p.token, [it('late-thu', 400)]);          // 23:59:59.999 Thursday
  setNow(fri0); await post(q.token, [it('fri-first', 100)]);           // exactly midnight Friday
  setNow(mon0 - 1); await post(p.token, [it('sun', 900)]);             // Sunday night: previous week
  setNow(mon0); await post(q.token, [it('mon', 250)]);
  setNow(base);
  let r = await board('period=day&patch=0'); assert.deepEqual(r.body.rows.map(x => x.score), [100]);
  r = await board('period=week&patch=0'); assert.deepEqual(r.body.rows.map(x => x.score), [400, 250, 100]);   // p: 400 (Thu), q: 250 (Mon), 100 (Fri)
  r = await board('period=all&patch=0'); assert.deepEqual(r.body.rows.map(x => x.score), [900, 400, 250, 100]);
  // DST: spring forward 8 Mar 2026 (Sunday 02:00 MST -> MDT). Monday 9 Mar midnight is UTC-6.
  assert.equal(denverDayStart(Date.UTC(2026, 2, 9, 18)), Date.UTC(2026, 2, 9, 6));
  assert.equal(denverDayStart(Date.UTC(2026, 2, 8, 12)), Date.UTC(2026, 2, 8, 7), 'the DST day itself starts at MST midnight');
  assert.equal(denverWeekStart(Date.UTC(2026, 2, 12, 18)), Date.UTC(2026, 2, 9, 6));
  assert.equal(denverWeekStart(Date.UTC(2026, 2, 8, 12)), Date.UTC(2026, 2, 2, 7), 'Sunday 8 Mar belongs to the week of Mon 2 Mar');
  // fall back 1 Nov 2026 (MDT -> MST): Monday 2 Nov is UTC-7; the week starting Mon 26 Oct is UTC-6
  assert.equal(denverWeekStart(Date.UTC(2026, 10, 1, 18)), Date.UTC(2026, 9, 26, 6));
  assert.equal(denverDayStart(Date.UTC(2026, 10, 2, 18)), Date.UTC(2026, 10, 2, 7));
  // live check around the 2026 fall-back with the real handler
  fresh(); const z = await newPlayer(); const nov2 = Date.UTC(2026, 10, 2, 7);
  setNow(nov2 - 1); await post(z.token, [it('a', 50)]); setNow(nov2 + 5); await post(z.token, [it('b', 60)]);
  setNow(nov2 + 3600000); r = await board('period=day&patch=0'); assert.deepEqual(r.body.rows.map(x => x.score), [60]);
  r = await board('period=week&patch=0'); assert.deepEqual(r.body.rows.map(x => x.score), [60]);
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
  let r = await pl('period=all&patch=0'); assert.equal(r.body.name, p.name); assert.deepEqual(r.body.top.map(x => x.score), [999, 600, 500, 400, 300]); assert.deepEqual(Object.keys(r.body.top[0]).sort(), ['created', 'mission', 'score', 'version']);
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
  for (const ok of ['https://deepest-space.sixths.workers.dev', 'https://1sixths.github.io', 'http://localhost:8080', 'http://localhost']) { const r = await o(ok); assert.equal(r.headers.get('Access-Control-Allow-Origin'), ok, ok); }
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
t('names and season match index.html', async () => {
  const html = fs.readFileSync(path.join(here, '..', 'index.html'), 'utf8');
  const grab = n => JSON.parse(html.match(new RegExp('const ' + n + '=(\\[[^\\]]*\\]);'))[1]);
  assert.deepEqual(grab('NAME_A'), NAME_A); assert.deepEqual(grab('NAME_B'), NAME_B); assert.deepEqual(grab('NAME_SKIP'), NAME_SKIP);
  assert.equal(+html.match(/const SCORE_SEASON=(\d+)/)[1], SEASON); assert(/SCORE_SEASON_FROM='0\.10\.21'/.test(html));
  assert(!/discord\.com\/api\/webhooks/.test(html), 'no webhook in the game'); assert(!/DISCORD_WEBHOOK/.test(html));
  assert.equal(new Set(NAME_A).size, NAME_A.length); assert.equal(new Set(NAME_B).size, NAME_B.length);
  for (const f of ['worker/index.js', 'wrangler.jsonc', 'worker/schema.sql']) assert(!/discord\.com\/api\/webhooks/.test(fs.readFileSync(path.join(here, '..', f), 'utf8')));
});
for (const [n, f] of tests) { try { await f(); pass++; console.log('ok  ', n); } catch (e) { failed++; console.log('FAIL', n, '\n   ', (e.stack || e.message).split('\n').slice(0, 4).join('\n    ')); } finally { Date.now = realNow; } }
console.log(`worker tests: ${pass} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
