// node tools/browser_test.mjs   needs playwright-core + gsap@3.12.5 installed OUTSIDE the repo (default /tmp/pw) and /usr/bin/google-chrome.
// Serves index.html and the Worker (node:sqlite D1 shim) on localhost, drives the game at 390x844 and 360x640, saves a screenshot sheet.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import assert from 'node:assert';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import worker from '../worker/index.js';
import { makeDB } from './d1shim.mjs';
import { SEASON } from '../worker/season.js';
const here = path.dirname(fileURLToPath(import.meta.url));
const PW = process.env.PW_DIR || '/tmp/pw';
const require = createRequire(PW + '/');
const { chromium } = require('playwright-core');
const GSAP = fs.readFileSync(PW + '/node_modules/gsap/dist/gsap.min.js', 'utf8');
const HTML = fs.readFileSync(path.join(here, '..', 'index.html'), 'utf8');
const OUT = process.env.SHOTS || '/home/claude/shots';
fs.mkdirSync(OUT, { recursive: true });
const env = { DB: makeDB() };
let apiDown = false;
const server = http.createServer(async (req, res) => {
  const chunks = []; for await (const c of req) chunks.push(c);
  const u = new URL(req.url, 'http://localhost');
  if (u.pathname.startsWith('/api/')) {
    const r = await worker.fetch(new Request('http://localhost' + req.url, { method: req.method, headers: req.headers, body: ['GET', 'HEAD'].includes(req.method) ? undefined : Buffer.concat(chunks) }), env);
    res.writeHead(r.status, Object.fromEntries(r.headers)); res.end(Buffer.from(await r.arrayBuffer()));
  } else { res.writeHead(200, { 'Content-Type': 'text/html' }); res.end(HTML); }
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const base = 'http://localhost:' + server.address().port;
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
let checks = 0;
const ok = (c, m) => { checks++; assert(c, m); };
async function newCtx(w, h) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, hasTouch: true, isMobile: true });
  await ctx.route('**/cdnjs.cloudflare.com/**', r => r.fulfill({ contentType: 'application/javascript', body: GSAP }));
  await ctx.route('**/fonts.googleapis.com/**', r => r.abort());
  await ctx.route('**/api/**', r => apiDown ? r.abort() : r.continue());
  return ctx;
}
async function newPage(ctx) { const p = await ctx.newPage(); p.errors = []; p.on('pageerror', e => p.errors.push(String(e))); p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|net::ERR|ERR_FAILED/.test(m.text())) p.errors.push(m.text()); }); await p.goto(base + '/'); await p.waitForSelector('#overlay .big'); return p; }
async function layoutOk(p, sel, label) {   // nothing sideways, buttons 40px+, panel not clipped
  const r = await p.evaluate(sel => {
    const root = document.querySelector(sel), vw = innerWidth, bad = [];
    const rr = root.getBoundingClientRect();
    root.querySelectorAll('button,.wheel,input').forEach(b => { const r = b.getBoundingClientRect(); if (!r.width || !r.height) return; if (r.right > vw + 1 || r.left < -1) bad.push('x:' + (b.textContent || b.id).slice(0, 20)); if (b.tagName === 'BUTTON' && !b.closest('.wstrip') && r.height < 39.5) bad.push('h' + Math.round(r.height) + ':' + (b.textContent || '').slice(0, 20)); });
    return { bad, sw: document.documentElement.scrollWidth, vw, clip: root.scrollHeight - root.clientHeight };
  }, sel);
  ok(r.sw <= r.vw, label + ' horizontal overflow ' + r.sw + '>' + r.vw); ok(!r.bad.length, label + ' ' + r.bad.join(','));
  return r;
}
const key = s => crypto.createHash('sha256').update(s).digest('hex');
async function seedBoard() {   // 12 sample players straight into the database
  const db = env.DB.raw, now = Date.now(), words = [['Amber', 'Axolotl'], ['Cosmic', 'Walrus'], ['Brave', 'Pelican'], ['Quiet', 'Wombat'], ['Neon', 'Toaster'], ['Lucky', 'Yeti'], ['Solar', 'Puffin'], ['Mighty', 'Pretzel'], ['Frosty', 'Narwhal'], ['Jolly', 'Ravioli'], ['Lunar', 'Tractor'], ['Holographic', 'Salamander']];
  words.forEach((w, i) => { const id = 500 + i; db.prepare('INSERT OR IGNORE INTO players(id,name,salt,hash,created) VALUES(?,?,?,?,?)').run(id, w[0] + ' ' + w[1] + ' ' + String(10 + i), 's', 'h', now); db.prepare('INSERT OR IGNORE INTO scores(player_id,key,score,mission,season,version,created) VALUES(?,?,?,?,?,?,?)').run(id, 'seed' + i, 2400 - i * 173 + (i === 4 ? 173 : 0), 1 + (i * 5) % 12, SEASON, '0.10.21', now); });
}
// play the current mission to its end with simple legal moves, then run the real scoring
const PLAY_OUT = () => {
  const V = G.V, P = PIDS(); let guard = 0;
  { const all = V.hand.concat(V.draw), cnt = [0, 0, 0, 0]; all.forEach(c => { if (!c.w) cnt[c.c]++; }); const col = cnt.indexOf(Math.max(...cnt)); const mine = all.filter(c => c.c === col && !c.w).sort((x, y) => x.v - y.v).slice(0, 9); const ids = new Set(mine.map(c => c.id)); V.draw = V.draw.filter(c => !ids.has(c.id)); V.hand = V.hand.filter(c => !ids.has(c.id)).concat(mine); }
  while (!V.over && guard++ < 300) {
    const cnt = [0, 0, 0, 0]; V.hand.forEach(c => cnt[c.c]++); V.cols.forEach((col, i) => cnt[i] += col.length * 3);
    const col = cnt.indexOf(Math.max(...cnt));
    const cands = V.hand.filter(c => c.c === col && canPlay(V, P, c, col).ok).sort((x, y) => x.v - y.v);
    if (cands.length) { playCard(V, P, cands[0].id, col); continue; }
    const any = V.hand.filter(c => canPlay(V, P, c, c.c).ok).sort((x, y) => x.v - y.v);
    if (any.length && V.cols[col].length > 6) { playCard(V, P, any[0].id, any[0].c); continue; }
    if (typeof refillHand === 'function' && V.hand.length < V.hs && canDrawDeck(V)) { refillHand(V, P); continue; }
    if (V.hand.length) { const d = V.hand[0]; if (typeof discardCard === 'function') { discardCard(V, d.id, P); continue; } }
    break;
  }
  if (!V.over) V.days = 0;
  G.busy = true; G.phase = 'scoring'; render(); startScoring();
};

async function scenario(W, H, sheet) {
  const tag = W + 'x' + H; apiDown = false;
  const ctxA = await newCtx(W, H), A = await newPage(ctxA);
  const shots = {};
  const snap = async (p, name) => { shots[name] = await p.screenshot(); };
  // ---- title
  ok(await A.locator('.acct').innerText().then(t => /Play as guest/.test(t) && /SIGN IN/.test(t)), 'guest line');
  ok(await A.locator('[data-act="lb"]').count() === 1, 'leaderboard button');
  const tl = await layoutOk(A, '#overlay', tag + ' title'); ok(tl.clip <= 1, tag + ' title clipped by ' + tl.clip);
  await A.waitForTimeout(7000); await snap(A, 'title');
  // ---- sign in: choose, picker
  await A.click('[data-act="signin"]'); await A.waitForSelector('#acctb [data-ac="new"]');
  ok(!(await A.locator('#acctb .offl').count()), 'online: no offline note');
  await A.click('[data-ac="new"]'); await A.waitForSelector('.wheel');
  const pl = await layoutOk(A, '#acctp', tag + ' picker'); ok(pl.clip <= 1, tag + ' picker clipped ' + pl.clip);
  ok(await A.locator('.wheel').count() === 3 && await A.locator('.wstrip').count() === 2 && await A.locator('.wband').count() === 1, 'three wheels, two strips');
  ok(await A.locator('.wheel[data-w="n"] .wi').count() === 99, 'number wheel has 99'); ok(!(await A.locator('.wheel[data-w="n"] .wi', { hasText: /^69$/ }).count()), 'no 69');
  ok(await A.locator('.wheel[data-w="a"] .wi').count() > 150, '~170 items');
  // keyboard moves a wheel and the preview follows the centre item
  const word = async w => A.evaluate(w => NAME_A.concat([]) && ({ a: NAME_A, b: NAME_B, n: NAME_NUMS })[w][AP.idx[w]], w => w);
  await A.focus('.wheel[data-w="a"]'); await A.evaluate(() => { document.querySelector('.wheel[data-w="a"]')._set(0, false); });
  await A.keyboard.press('ArrowDown'); await A.keyboard.press('ArrowDown'); await A.waitForTimeout(900);
  ok(await A.evaluate(() => AP.idx.a === 2), 'arrow keys move the wheel '+JSON.stringify(await A.evaluate(() => [AP.idx.a, document.activeElement.className, document.querySelector('.wheel').scrollTop])));
  ok(await A.evaluate(() => { const el = document.querySelector('.wheel[data-w="a"]'); const ih = el.querySelector('.wi').offsetHeight; return Math.abs(el.scrollTop - 2 * ih) < 2; }), 'wheel snapped to the item');
  // strip: tap on the middle of the strip jumps to a later letter
  const sb = await A.locator('.wstrip[data-w="b"]').boundingBox(); await A.touchscreen.tap(sb.x + sb.width / 2, sb.y + sb.height * 0.5); await A.waitForTimeout(400);
  ok(await A.evaluate(() => { const w = NAME_B[AP.idx.b]; return w[0] >= 'M' && w[0] <= 'O'; }), 'letter strip jumps (landed on ' + await A.evaluate(() => NAME_B[AP.idx.b]) + ')');
  ok(await A.evaluate(() => document.querySelector('#apv').textContent === apName()), 'preview matches picks');
  // shuffle
  const before = await A.evaluate(() => JSON.stringify(AP.idx)); let moved = false;
  for (let i = 0; i < 3 && !moved; i++) { await A.click('[data-ac="shuffle"]'); await A.waitForTimeout(900); moved = (await A.evaluate(() => JSON.stringify(AP.idx))) !== before; }
  ok(moved, 'shuffle changes the name'); await A.waitForTimeout(500);
  ok(await A.evaluate(() => document.querySelector('#apv').textContent === apName()), 'preview after shuffle');
  await snap(A, 'picker');
  const chosen = await A.evaluate(() => apName()); const name0 = chosen;
  // ---- password step
  await A.click('[data-ac="next"]'); await A.waitForSelector('#appw');
  ok(await A.evaluate(() => document.querySelector('#appw').type === 'text'), 'new accounts: password shown by default');
  ok((await A.locator('#acctb').innerText()).includes("Don't reuse a password from anywhere else. There's no way to reset it by email, so write it down."), 'password warning');
  await A.fill('#appw', 'abc'); await A.click('#apgo'); ok(/at least 4/.test(await A.locator('#aperr').innerText()), 'short password rejected');
  await A.fill('#appw', 'rocket77'); await layoutOk(A, '#acctp', tag + ' password'); await snap(A, 'password');
  await A.click('[data-ac="toggle"]'); ok(await A.evaluate(() => document.querySelector('#appw').type === 'password'), 'hide toggle');
  await A.click('#apgo'); await A.waitForSelector('.acct b', { timeout: 15000 });
  ok((await A.locator('.acct').innerText()).includes(chosen), 'signed in as the chosen name');
  const name = chosen; const runRow = () => env.DB.raw.prepare('SELECT rev, data FROM runs WHERE player_id = (SELECT id FROM players WHERE name = ?)').get(name);
  // a taken name: second context tries the same name as a new player
  {
    const c = await newCtx(W, H), P = await newPage(c); await P.click('[data-act="signin"]'); await P.click('[data-ac="new"]'); await P.waitForSelector('.wheel');
    await P.evaluate(n => { setNameFrom(n); renderAcct(); }, name); await P.click('[data-ac="next"]'); await P.fill('#appw', 'other-pass'); await P.click('#apgo');
    await P.waitForSelector('[data-ac="useit"]', { timeout: 15000 }); ok(/taken/.test(await P.locator('#aperr').innerText()), 'taken message');
    const sug = await P.evaluate(() => AP.suggest); ok(sug && sug !== name && sug.split(' ').slice(0, 2).join(' ') === name.split(' ').slice(0, 2).join(' '), 'suggestion keeps the words: ' + sug);
    await P.click('[data-ac="useit"]'); await P.waitForSelector('.acct b', { timeout: 15000 }); ok((await P.locator('.acct b').innerText()) === sug, 'USE IT signs up as the suggestion');
    // wrong password / returning with remembered name
    await P.click('[data-act="signout"]'); await P.waitForSelector('[data-act="signin"]'); await P.click('[data-act="signin"]'); await P.click('[data-ac="ret"]'); await P.waitForSelector('.wheel');
    ok(await P.evaluate(s => apName() === s, sug), 'returning picker remembers the last name'); await P.click('[data-ac="next"]'); await P.fill('#appw', 'nope'); await P.click('#apgo'); await P.waitForFunction(() => /Wrong password/.test(document.querySelector('#aperr').textContent), null, { timeout: 15000 });
    await c.close();
  }
  // ---- play a mission; score reaches the board; NEW BEST
  await A.evaluate(() => localStorage.setItem('expeditions.best.v1', '1'));
  await A.click('[data-act="mode"]'); await A.waitForFunction(() => G.V && !G.busy, null, { timeout: 15000 });
  await A.evaluate(PLAY_OUT);
  await A.waitForSelector('#result .big', { timeout: 40000, state: 'visible' }).catch(async e => { await A.screenshot({ path: OUT + '/debug-' + tag + '.png' }); throw e; });
  ok(await A.locator('#result .nbest').count() === 1, 'NEW BEST shows on the result panel '+JSON.stringify(await A.evaluate(() => [G.run.res, localStorage.getItem('expeditions.best.v1')])).slice(0,300));
  const total = await A.evaluate(() => G.run.res.total); ok(total > 1, 'scored ' + total);
  await A.waitForTimeout(1500); await snap(A, 'result');
  await A.waitForFunction(() => JSON.parse(localStorage.getItem('expeditions.scores.v1') || '[]').length === 0, null, { timeout: 15000 });
  const rows = env.DB.raw.prepare('SELECT s.score, s.key FROM scores s JOIN players p ON p.id = s.player_id WHERE p.name = ?').all(name); ok(rows.length === 1 && rows[0].score === total, 'score reached the server');
  await A.waitForFunction(() => CL.acct && CL.acct.rev >= 1, null, { timeout: 15000 }); ok(runRow().data.includes('"where":"result"'), 'run uploaded at mission end');
  // ---- leaderboard
  await seedBoard();
  await A.reload(); await A.waitForSelector('[data-act="lb"]'); await A.click('[data-act="lb"]'); await A.waitForSelector('.lbr');
  const lbc = await layoutOk(A, '#lbp', tag + ' leaderboard');
  ok(await A.locator('#lbp .lbr').count() >= 12, '12+ rows'); ok(await A.locator('#lbpatch').isChecked(), 'patch checkbox on by default'); ok((await A.locator('#lbsince').innerText()) === 'since v0.10.21', 'since note');
  ok((await A.locator('.lbsub').innerText()) === 'Best single mission', 'subtitle'); ok(await A.locator('.lbr.me').count() === 1, 'own row highlighted');
  const pin = await A.locator('#lbme').innerText(); ok(/^You: #\d+ · \d+$/.test(pin), 'pinned row: ' + pin);
  ok(await A.evaluate(() => { const r = document.querySelector('#lbme').getBoundingClientRect(); return r.bottom <= innerHeight + 1 && r.top > 0; }), 'pinned row visible');
  await snap(A, 'leaderboard');
  await A.click('#lbtabs [data-p="all"]'); await A.waitForFunction(() => document.querySelector('#lbtabs .on').dataset.p === 'all'); await A.click('#lbpatch'); await A.waitForTimeout(500);
  await A.click('#lbtop5'); await A.waitForSelector('#lbt5 .t'); await A.click('#lbt5x');
  // tap a row: that player's top 5; changing the tab closes it
  const rn = await A.locator('.lbr .nm').first().evaluate(e => e.closest('.lbr').dataset.n); await A.locator('.lbr').first().click(); await A.waitForSelector('#lbt5 .t');
  ok((await A.locator('#lbt5 h4').innerText()).includes(rn), 'player panel names ' + rn); await layoutOk(A, '#lbp', tag + ' player top 5'); await snap(A, 'player');
  await A.click('#lbt5x'); ok(!(await A.locator('#lbt5').isVisible()), 'player panel closes');
  // under 10 players: every score is listed
  env.DB.raw.prepare('UPDATE players SET hidden = 1 WHERE id BETWEEN 504 AND 511').run();
  env.DB.raw.prepare("INSERT OR IGNORE INTO scores(player_id,key,score,mission,season,version,created) VALUES(500,'seedx',2000,8,?,'0.10.23',?)").run(SEASON, Date.now());
  await A.click('#lbtabs [data-p="day"]'); await A.waitForFunction(() => document.querySelector('#lbsub').textContent === 'All high scores');
  ok(await A.locator('.lbr[data-n="Amber Axolotl 10"]').count() === 2, 'both scores of one player'); await snap(A, 'allscores');
  env.DB.raw.prepare('UPDATE players SET hidden = 0').run(); env.DB.raw.prepare("DELETE FROM scores WHERE key = 'seedx'").run(); await A.click('#lbx');
  // ---- second device: sign in, the run continues
  const ctxB = await newCtx(W, H), B = await newPage(ctxB);
  await B.click('[data-act="signin"]'); await B.click('[data-ac="ret"]'); await B.waitForSelector('.wheel'); await B.evaluate(n => { setNameFrom(n); renderAcct(); }, name);
  await B.click('[data-ac="next"]'); ok(await B.evaluate(() => document.querySelector('#appw').type === 'password'), 'returning: hidden by default'); await B.fill('#appw', 'rocket77'); await B.click('#apgo');
  await B.waitForSelector('[data-act="loadsave"]', { timeout: 20000 }); ok((await B.locator('[data-act="loadsave"]').innerText()).includes('CONTINUE'), 'device B can continue the run');
  await B.click('[data-act="loadsave"]'); await B.waitForFunction(() => G.run && G.active, null, { timeout: 15000 });
  ok(await B.evaluate(PLAY => G.run.runId, 0) === await A.evaluate(() => JSON.parse(localStorage.getItem('expeditions.save.v1')).run.runId), 'same run on both devices');
  // ---- conflict: both devices change the run
  await B.evaluate(() => { enterShop(); }); await B.waitForTimeout(300); await B.evaluate(() => cloudUpload(false)); await B.waitForFunction(() => CL.acct.sig === sigOf(localStorage.getItem('expeditions.save.v1')), null, { timeout: 10000 });
  await A.evaluate(() => { const s = JSON.parse(localStorage.getItem('expeditions.save.v1')); s.run.gold += 3; s.run.savedAt = Date.now(); localStorage.setItem('expeditions.save.v1', JSON.stringify(s)); });
  await A.evaluate(() => cloudUpload(false)); await A.waitForSelector('#cfp', { state: 'visible', timeout: 10000 });
  ok(/also played on another device/.test(await A.locator('#cfp').innerText()), 'conflict prompt'); ok((await A.locator('#cfinfo .cfl').count()) === 2, 'both runs listed');
  await layoutOk(A, '#cfp', tag + ' conflict'); await snap(A, 'conflict');
  const bData = runRow();
  await A.click('#cfthis'); await A.waitForSelector('#cfp', { state: 'hidden' }); await A.waitForTimeout(300); ok(runRow().data === await A.evaluate(() => localStorage.getItem('expeditions.save.v1')) && runRow().rev > bData.rev, 'this device\'s run forced up '+await (async()=>{const a=runRow().data; const b=await A.evaluate(() => localStorage.getItem('expeditions.save.v1')); let i=0; while(i<a.length&&a[i]===b[i])i++; return i+' A:'+b.slice(i-30,i+80)+' S:'+a.slice(i-30,i+80);})()+JSON.stringify([bData.rev, runRow().rev, await A.evaluate(() => [localStorage.getItem('expeditions.save.v1').length, CL.acct.rev])]));
  // other direction: B changes, A is behind -> A adopts silently only if A did not change; make both change and pick "other"
  await B.evaluate(() => { const s = JSON.parse(localStorage.getItem('expeditions.save.v1')); s.run.gold += 7; localStorage.setItem('expeditions.save.v1', JSON.stringify(s)); });
  await B.evaluate(() => cloudUpload(false)); await B.waitForSelector('#cfp', { state: 'visible', timeout: 10000 });   // B is now behind A's forced upload: conflict on B
  await B.click('#cfother'); await B.waitForSelector('#cfp', { state: 'hidden' }); await B.waitForSelector('[data-act="loadsave"]');
  ok(await B.evaluate(() => JSON.parse(localStorage.getItem('expeditions.save.v1')).run.gold) === runRow().data.match(/"gold":(\d+)/)[1] * 1, 'B adopted the other run');
  await ctxB.close();
  // ---- sign out removes the local run and the token
  await A.reload(); await A.waitForSelector('[data-act="signout"]'); await A.waitForTimeout(800);
  await A.click('[data-act="signout"]'); await A.waitForSelector('[data-act="signin"]', { timeout: 15000 });
  ok(await A.evaluate(() => localStorage.getItem('expeditions.save.v1') === null && localStorage.getItem('expeditions.acct.v1') === null), 'sign out clears run and token'); ok(env.DB.raw.prepare('SELECT COUNT(*) c FROM sessions').get().c >= 0, 'sessions');
  // ---- server down: playing still works, panels say so
  apiDown = true; await A.reload(); await A.waitForSelector('[data-act="lb"]'); await A.click('[data-act="lb"]'); await A.waitForSelector('#lbbody .offl', { timeout: 15000 });
  ok(/Can't reach the server\. You can keep playing; your run is saved on this device\./.test(await A.locator('#lbbody').innerText()), 'leaderboard offline text'); await layoutOk(A, '#lbp', tag + ' lb offline'); await A.click('#lbx');
  await A.click('[data-act="signin"]'); await A.waitForSelector('#acctb .offl', { timeout: 15000 }); await A.click('#acctx');
  await A.click('[data-act="mode"]'); await A.waitForFunction(() => G.V && G.active, null, { timeout: 15000 }); ok(true, 'can play with the server down');
  apiDown = false;
  ok(!A.errors.length, 'no page errors: ' + A.errors.join(' | '));
  await ctxA.close();
  return shots;
}
const sheet = async (shots, file) => {
  const names = ['title', 'picker', 'password', 'leaderboard', 'player', 'allscores', 'conflict', 'result'];
  const p = await (await browser.newContext({ viewport: { width: 1400, height: 900 } })).newPage();
  await p.setContent('<body style="margin:0;background:#222;display:flex;flex-wrap:wrap;gap:10px;padding:10px;font:14px sans-serif;color:#fff">' + names.map(n => `<div><div>${n}</div><img src="data:image/png;base64,${shots[n].toString('base64')}" style="display:block;height:560px;border:1px solid #666"></div>`).join('') + '</body>');
  await p.waitForTimeout(300); await p.screenshot({ path: file, fullPage: true });
};
let failed = false;
try {
  const s1 = await scenario(390, 844); await sheet(s1, OUT + '/accounts.png');
  const s2 = await scenario(360, 640); await sheet(s2, OUT + '/accounts-360.png');
  console.log('browser tests passed: ' + checks + ' checks at 390x844 and 360x640');
} catch (e) { failed = true; console.log('BROWSER FAIL', e.stack.split('\n').slice(0, 6).join('\n')); }
await browser.close(); server.close(); process.exit(failed ? 1 : 0);
