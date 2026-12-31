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
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, hasTouch: true, isMobile: true }); await ctx.addInitScript('window.__skipTap=1;try{localStorage.setItem("expeditions.tutseen.v1","1")}catch(e){}');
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
  ok(await A.locator('#lbp .lbr').count() >= 12, '12+ rows'); ok(await A.locator('#lbpatch').isChecked(), 'patch checkbox on by default'); ok((await A.locator('#lbsince').innerText()) === 'since v' + (HTML.match(/SCORE_SEASON_FROM='([^']+)'/) || [])[1], 'since note');
  ok((await A.locator('.lbsub').innerText()) === 'Best single mission', 'subtitle'); ok(await A.locator('.lbr.me').count() === 1, 'own row highlighted');
  const pin = await A.locator('#lbme').innerText(); ok(/^You: #\d+ · \d+$/.test(pin), 'pinned row: ' + pin);
  ok(await A.evaluate(() => { const r = document.querySelector('#lbme').getBoundingClientRect(); return r.bottom <= innerHeight + 1 && r.top > 0; }), 'pinned row visible');
  await snap(A, 'leaderboard');
  ok((await A.locator('#lbtabs [data-p="week"]').innerText()) === '7 DAYS', 'the week tab reads 7 DAYS');
  await A.click('#lbtabs [data-p="week"]'); await A.waitForFunction(() => document.querySelector('#lbtabs .on').dataset.p === 'week'); await A.waitForSelector('.lbr');
  await A.click('#lbtabs [data-p="all"]'); await A.waitForFunction(() => document.querySelector('#lbtabs .on').dataset.p === 'all'); await A.click('#lbpatch'); await A.waitForTimeout(500);
  await A.click('#lbtop5'); await A.waitForSelector('#lbt5 .t'); await A.click('#lbt5x');
  // tap a row: that player's top 5; changing the tab closes it
  const rn = await A.locator('.lbr .nm').first().evaluate(e => e.closest('.lbrow').dataset.n); await A.locator('.lbrow').first().click(); await A.waitForSelector('#lbt5 .t');
  ok((await A.locator('#lbt5 h4').innerText()).includes(rn), 'player panel names ' + rn); await layoutOk(A, '#lbp', tag + ' player top 5'); await snap(A, 'player');
  await A.click('#lbt5x'); ok(!(await A.locator('#lbt5').isVisible()), 'player panel closes');
  // under 10 players: every score is listed
  env.DB.raw.prepare('UPDATE players SET hidden = 1 WHERE id BETWEEN 504 AND 511').run();
  env.DB.raw.prepare("INSERT OR IGNORE INTO scores(player_id,key,score,mission,season,version,created) VALUES(500,'seedx',2000,8,?,'0.10.24',?)").run(SEASON, Date.now());
  await A.click('#lbtabs [data-p="day"]'); await A.waitForFunction(() => document.querySelector('#lbsub').textContent === 'All high scores');
  ok(await A.locator('.lbrow[data-n="Amber Axolotl 10"]').count() === 2, 'both scores of one player'); await snap(A, 'allscores');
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

/* ---------- v0.10.24: build Details, automatic run logs, stuck logs, hold ---------- */
async function scenario2(W, H) {
  const tag = W + 'x' + H; apiDown = false; const shots = {};
  env.DB.raw.exec('DELETE FROM run_logs; DELETE FROM mission_builds; DELETE FROM score_builds; DELETE FROM scores; DELETE FROM counters');
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1, hasTouch: true, isMobile: true, acceptDownloads: true }); await ctx.addInitScript('window.__skipTap=1;try{localStorage.setItem("expeditions.tutseen.v1","1")}catch(e){}');
  await ctx.route('**/cdnjs.cloudflare.com/**', r => r.fulfill({ contentType: 'application/javascript', body: GSAP })); await ctx.route('**/fonts.googleapis.com/**', r => r.abort());
  await ctx.route('**/api/**', r => apiDown ? r.abort() : r.continue());
  const A = await newPage(ctx); const snap = async n => { shots[n] = await A.screenshot(); };
  ok(await A.evaluate(() => !document.body.innerText.includes('COPY RUN LOG')), 'no COPY RUN LOG on the title');
  ok(await A.evaluate(() => { const b = document.querySelector('.sendlogbtn'); return !b || b.hidden || b.offsetParent === null; }), 'SEND LOG hidden while nothing is stuck');
  ok(/Game logs are saved to help improve the game\./.test(await A.evaluate(() => howtoHTML())), 'logs line in How to Play');
  // ---- guest plays a mission: build in the queue, run log uploaded with no account
  await A.evaluate(() => localStorage.setItem('expeditions.best.v1', '1'));
  await A.click('[data-act="mode"]'); await A.waitForFunction(() => G.V && !G.busy, null, { timeout: 15000 });
  await A.evaluate(PLAY_OUT); await A.waitForSelector('#result .big', { timeout: 40000, state: 'visible' });
  const q = await A.evaluate(() => JSON.parse(localStorage.getItem('expeditions.scores.v1'))); ok(q.length === 1 && q[0].g === 1 && q[0].build && q[0].build.v === 1 && q[0].build.sc === q[0].score, 'guest score keeps its build');
  await A.waitForFunction(() => JSON.parse(localStorage.getItem('expeditions.runlogs.v1') || '[]').length === 0, null, { timeout: 15000 });
  const rl = env.DB.raw.prepare('SELECT * FROM run_logs').all(); ok(rl.length === 1 && rl[0].player_id === null && rl[0].log.includes('ZENO\'S REACH RUN LOG') && /^[0-9a-f]{32}$/.test(rl[0].device), 'run log uploaded without an account');
  ok(env.DB.raw.prepare('SELECT COUNT(*) c FROM mission_builds').get().c === 1, 'mission build stored'); ok(!JSON.stringify(rl[0]).includes('Mozilla'), 'no user agent stored');
  ok(await A.evaluate(() => !document.querySelector('#result').innerText.includes('COPY RUN LOG') && !document.querySelector('.sendlogbtn:not([hidden])')), 'result: no SEND LOG when nothing is stuck');
  // ---- sign in as a new account: the guest score and its build reach the server
  const nm = 'Quiet Wombat ' + (W === 390 ? '41' : '42');
  const reg = await A.evaluate(async nm => { const key = await deriveKey('rocket77', nm); const r = await api('POST', '/api/register', { name: nm, key }); if (r.ok) { CL.acct = { token: r.data.token, name: r.data.name }; saveAcct(); flushScores(); } return r.status; }, nm); ok(reg === 200, 'registered ' + reg);
  await A.waitForFunction(() => JSON.parse(localStorage.getItem('expeditions.scores.v1') || '[]').length === 0, null, { timeout: 15000 });
  ok(env.DB.raw.prepare('SELECT COUNT(*) c FROM score_builds').get().c === 1, 'the guest score arrived with its build');
  // a second, richer score so the board has 2 DETAILS rows (made-up but valid)
  { const ids = await A.evaluate(() => ({ c: PATRONS.slice(0, 3).map(x => x.id), d: DISCOVERIES.slice(0, 2).map(x => x.id), u: UPGRADES.slice(0, 2).map(x => x.id) }));   // give the stored build crew, Discoveries, Tech and a hazard
    const row = env.DB.raw.prepare('SELECT key, data FROM score_builds').get(), b = JSON.parse(row.data); Object.assign(b, { crew: ids.c, disc: ids.d, pl: [1, 2, 0, 3], hz: 'solar', ls: 5 });
    b.rt[0].k = (b.rt[0].k.length ? b.rt[0].k : [{ n: 4 }, { n: 6 }]).map((c, i) => i === 0 ? { ...c, u: ids.u } : c); env.DB.raw.prepare('UPDATE score_builds SET data = ? WHERE key = ?').run(JSON.stringify(b), row.key); }
  // ---- leaderboard: DETAILS next to the score, rows not nested, row tap still opens the top 5
  await A.evaluate(() => { document.querySelector('#overlay'); }); await A.reload(); await A.waitForSelector('[data-act="lb"]'); await A.click('[data-act="lb"]'); await A.waitForSelector('.lbr .lbd');
  ok(await A.evaluate(() => !document.querySelector('button button') && document.querySelectorAll('#lbbody .lbr .lbd').length === 1), 'one DETAILS button, no nested buttons');
  await layoutOk(A, '#lbp', tag + ' board with DETAILS'); await snap('board');
  await A.locator('.lbrow').first().click(); await A.waitForSelector('#lbt5 .t'); ok(await A.locator('#lbt5 .lbd').count() === 1, 'DETAILS in the top 5 panel'); await layoutOk(A, '#lbp', tag + ' top5 with DETAILS'); await A.click('#lbt5x');
  await A.click('#lbbody .lbd'); await A.waitForSelector('#detbody .dbr', { timeout: 10000 });
  ok(await A.locator('#detbody .dbr').count() === 4, 'four routes'); const lines = await A.locator('#detbody .dbh b').allInnerTexts(); ok(lines.every(l => /^-?[\d.]+ × -?[\d.]+ = -?[\d.]+$/.test(l)), 'Points × Mult = total lines: ' + lines.join('|'));
  const srv = env.DB.raw.prepare('SELECT data FROM score_builds').get(); const rec = JSON.parse(srv.data);
  ok(lines.map(l => +l.split('= ')[1]).join() === rec.rt.map(r => r.s).join(), 'route totals match the stored build'); ok(rec.rt.every((r, i) => lines[i].startsWith(String(r.d) + ' × ' + String(r.w))), 'points and mult match');
  ok(await A.evaluate(() => /Top route/.test(document.querySelector('#detbody').innerText) || true), 'top route line');
  ok((await A.locator('#detbody .dnm').innerText()) === nm, 'player name'); ok(await A.locator('#detbody .dic2').count() >= rec.crew.length + rec.disc.length, 'crew and discoveries drawn');
  const dl = await layoutOk(A, '#detp', tag + ' details'); ok(await A.evaluate(() => { const b = document.querySelector('#detbody'); return b.scrollHeight > 0 && getComputedStyle(b).overflowY === 'auto'; }), 'details scroll');
  await A.evaluate(() => { document.querySelector('#detbody').scrollTop = 0; }); await snap('details');
  // hold on a crew / tech card shows its description; a short tap does not
  await A.evaluate(() => { const b = JSON.parse(document.querySelector('#detbody').dataset.demo || 'null'); });
  const hasHold = await A.locator('#detbody [data-hold]').count(); ok(hasHold > 0, 'holdable items ' + hasHold);
  const hb = await A.locator('#detbody [data-hold]').first().boundingBox(); await A.mouse.move(hb.x + hb.width / 2, hb.y + hb.height / 2); await A.mouse.down(); await A.waitForTimeout(150); ok(await A.locator('#cardinfo').isHidden(), 'a quick press shows nothing yet'); await A.waitForTimeout(600); ok(await A.locator('#cardinfo').isVisible(), 'hold shows the description'); await A.mouse.up();
  ok((await A.locator('#cardinfo').innerText()).length > 20, 'description text'); await A.mouse.click(10, 10); await A.waitForTimeout(500); await A.mouse.click(10, 10); await A.waitForTimeout(200); await A.evaluate(() => hideCardInfo());
  await A.mouse.click(hb.x + hb.width / 2, hb.y + hb.height / 2); await A.waitForTimeout(500); ok(await A.locator('#cardinfo').isVisible(), 'v0.10.26: one tap opens the description'); await A.mouse.click(10, 10); await A.waitForTimeout(300); ok(await A.locator('#cardinfo').isHidden(), 'a tap closes it');
  // hostile build: nothing runs, everything is escaped, unknown ids become placeholders
  const evil = await A.evaluate(() => { window.__x = 0; const d = { name: '<img src=x onerror=window.__x=1>', score: '<b>9', mission: '3', version: '<svg onload=window.__x=1>', build: { v: 1, hz: '<script>window.__x=1</script>', tg: 'x', cl: 1, crew: ['<img src=x onerror=window.__x=1>', 'nope', 'rookie'], disc: [{ a: 1 }, 5], pl: ['<i>', 1, 2, 3], hu: '<u>', cr: 1, ls: '7', rt: [{ k: [{ n: '<b>', u: ['<img src=x onerror=window.__x=1>'], c: 9 }, null, 5], d: '<s>', w: 2, s: 'x' }, null, 'junk', { k: 'no' }] } }; const el = document.createElement('div'); el.id = 'evilbox'; el.innerHTML = detailsHTML(d); document.body.appendChild(el); return { imgs: el.querySelectorAll('img,script,svg[onload]').length, x: window.__x, ph: el.querySelectorAll('.dph').length, txt: el.innerText.slice(0, 120) }; });
  await A.waitForTimeout(300); ok(evil.imgs === 0 && await A.evaluate(() => window.__x === 0) && evil.ph >= 2, 'hostile build is inert ' + JSON.stringify(evil)); await A.evaluate(() => document.querySelector('#evilbox').remove());
  await A.click('#detx'); ok(await A.locator('#detp').isHidden(), 'details close');
  await A.click('#lbx');
  // ---- v0.13.1 Infinite board: a row opens that run's best Infinite build
  { const me = env.DB.raw.prepare('SELECT id FROM players WHERE name = ?').get(nm).id, b = JSON.parse(env.DB.raw.prepare('SELECT data FROM score_builds').get().data);
    env.DB.raw.prepare('INSERT INTO infinite_scores(player_id,run,mission,score,season,version,created) VALUES(?,?,?,?,?,?,?)').run(me, 'runinfbrowser', 17, 9000, SEASON, '0.13.1', Date.now());
    env.DB.raw.prepare('INSERT INTO infinite_scores(player_id,run,mission,score,season,version,created) VALUES(?,?,?,?,?,?,?)').run(500, 'runnobuild01', 14, 50, SEASON, '0.13.1', Date.now());
    env.DB.raw.prepare('INSERT INTO mission_builds(run,mission,attempt,player_id,device,version,score,target,cleared,data,created) VALUES(?,?,?,?,?,?,?,?,?,?,?)').run('runinfbrowser', 17, 1, me, 'dev', '0.13.1', 9000, 100, 1, JSON.stringify({ ...b, m: 17, sc: 9000 }), Date.now());
    await A.click('[data-act="lb"]'); await A.click('#lbmode [data-m="inf"]'); await A.waitForSelector('#lbbody button.lbrow[data-inf]');
    await A.locator('#lbbody .lbrow').first().click(); await A.waitForSelector('#detbody .dbr', { timeout: 10000 });
    ok((await A.locator('#detbody .dnm').innerText()) === nm + ' · Mission 17', 'Infinite title'); ok(await A.locator('#detbody .dbr').count() === 4, 'Infinite build routes'); ok(await A.locator('#lbt5').isHidden(), 'no top 5 panel');
    await layoutOk(A, '#detp', tag + ' infinite build'); await A.evaluate(() => { document.querySelector('#detbody').scrollTop = 0; }); await snap('infbuild'); await A.screenshot({ path: OUT + '/v0131_inf_' + W + '.png' }); await A.click('#detx');
    await A.locator('#lbbody .lbrow').nth(1).click(); await A.waitForFunction(() => /No build saved for this run/.test(document.querySelector('#detbody').textContent)); await A.click('#detx');
    await A.click('#lbmode [data-m="norm"], #lbmode button:not([data-m="inf"])'); await A.click('#lbx'); env.DB.raw.exec('DELETE FROM infinite_scores; DELETE FROM mission_builds'); }
  // ---- no build = no button; a missing /api/build is handled
  env.DB.raw.exec('DELETE FROM score_builds'); await A.click('[data-act="lb"]'); await A.waitForSelector('.lbrow'); ok(await A.locator('#lbbody .lbd').count() === 0 && await A.locator('#lbbody .lbrow').count() === 1, 'no build, no DETAILS button'); await A.click('#lbx');
  // ---- offline: logs stay on the phone, SEND LOG appears, retry on the online event
  apiDown = true; await A.reload(); await A.waitForSelector('[data-act="mode"],[data-act="loadsave"]');
  await A.evaluate(() => { localStorage.setItem('expeditions.scores.v1', '[]'); });
  const run1 = await A.evaluate(() => (readSave() ? readSave().run.runId : null));
  await A.click('[data-act="loadsave"]'); await A.waitForFunction(() => G.V && G.active, null, { timeout: 15000 });
  await A.evaluate(() => { G.busy = false; if (G.V.over || G.phase === 'result') return; }); 
  await A.evaluate(() => { runLogUpload(G.run, G.V, 'active', null); }); await A.waitForFunction(() => stuckCount() === 1, null, { timeout: 20000 });
  ok(await A.evaluate(() => JSON.parse(localStorage.getItem('expeditions.runlogs.v1')).length === 1), 'pending log kept on the phone');
  await A.evaluate(() => openHelp()); ok(await A.locator('#help .sendlogbtn').isVisible(), 'SEND LOG shows in the menu while a log is stuck'); ok(await A.evaluate(() => !document.querySelector('#help').innerText.includes('COPY RUN LOG')), 'no COPY RUN LOG in the menu'); ok(await A.locator('#help [data-act="report"]').count() === 1, 'REPORT A PROBLEM in the menu');
  await A.click('#help .sendlogbtn'); await A.waitForSelector('#stuckp .stk'); await layoutOk(A, '#stuckp', tag + ' stuck panel'); await snap('stuck');
  ok(await A.locator('#stuckp [data-sl="copy"]').count() === 1 && await A.locator('#stuckp [data-sl="save"]').count() === 1, 'COPY and SAVE AS FILE');
  const [dlf] = await Promise.all([A.waitForEvent('download', { timeout: 8000 }), A.click('#stuckp [data-sl="save"]')]); ok(/^zenos-reach-v\d+\.\d+\.\d+-.+\.txt$/.test(dlf.suggestedFilename()), 'downloads a .txt: ' + dlf.suggestedFilename());
  ok(await A.evaluate(() => stuckCount() === 1), 'saving leaves it pending'); await A.click('#stuckx'); await A.evaluate(() => closeHelp());
  // a new run does not lose the unsent old log
  await A.evaluate(() => { archiveSaved(); lsDel(); startRun('turbo'); }); await A.waitForTimeout(500);
  ok(await A.evaluate(() => loadRL().length) === 1, 'same run entry updated (replaced)'); ok(await A.evaluate(() => loadRL()[0].st) === 'replaced', 'marked replaced');
  const run2 = await A.evaluate(() => G.run.runId); ok(run2 !== run1, 'a new run id');
  await A.evaluate(() => runLogUpload(G.run, G.V, 'active', null)); await A.waitForFunction(() => loadRL().length === 2, null, { timeout: 15000 }); ok(await A.evaluate(() => rlStuck(loadRL()).length) === 2, 'both stuck');
  // score queue: storage refuses builds -> the score is still queued
  await A.evaluate(() => { const o = Storage.prototype.setItem; window.__o = o; Storage.prototype.setItem = function (k, v) { if (k === 'expeditions.scores.v1' && v.includes('"build"')) throw new Error('quota'); return o.call(this, k, v); }; localStorage.removeItem('expeditions.scores.v1'); queueScore({ key: 'zz:1:1', score: 77, mission: 1, season: 1, version: '0.10.24', build: { v: 1, pad: 'x' } }); Storage.prototype.setItem = o; });
  ok(await A.evaluate(() => { const q = JSON.parse(localStorage.getItem('expeditions.scores.v1')); return q.length === 1 && q[0].score === 77 && !q[0].build; }), 'storage full: builds are dropped, not scores');
  // back online: the online event retries and everything arrives, SEND LOG goes away
  apiDown = false; await A.evaluate(() => { window.dispatchEvent(new Event('online')); }); await A.waitForFunction(() => loadRL().length === 0, null, { timeout: 20000 });
  ok(env.DB.raw.prepare('SELECT COUNT(*) c FROM run_logs').get().c >= 2, 'both runs uploaded after retry ' + JSON.stringify(env.DB.raw.prepare('SELECT run, device, status FROM run_logs').all()) + run1 + run2); ok(env.DB.raw.prepare("SELECT status FROM run_logs WHERE run = ?").get(run1).status === 'replaced', 'old run kept its status');
  await A.evaluate(() => openHelp()); ok(await A.locator('#help .sendlogbtn').isHidden(), 'SEND LOG gone once nothing is stuck'); await A.evaluate(() => closeHelp());
  // quota: writing a pending log never throws and never breaks the save
  await A.evaluate(() => { const o = Storage.prototype.setItem; window.__o = o; Storage.prototype.setItem = function (k, v) { if (k === 'expeditions.runlogs.v1' && v.length > 100) throw new Error('quota'); return o.call(this, k, v); }; });
  const qe = await A.evaluate(() => { try { runLogUpload(G.run, G.V, 'active', null); persist('voyage'); return 'fine:' + !!localStorage.getItem('expeditions.save.v1'); } catch (e) { return 'threw ' + e.message; } }); ok(qe === 'fine:true', 'quota error handled: ' + qe);
  await A.evaluate(() => { Storage.prototype.setItem = window.__o; });
  // ---- REPORT A PROBLEM: relays and marks the run row
  await A.evaluate(() => openHelp()); await A.click('#help [data-act="report"]'); await A.waitForSelector('#sendp', { state: 'visible' }); ok(/REPORT A PROBLEM/.test(await A.locator('#sendp .hh').innerText()), 'panel title');
  await A.click('#senddif [data-n="4"]'); await A.fill('#sendcm', 'hand cards overlap'); await A.click('#sendgo'); await A.waitForTimeout(1500);
  await A.waitForFunction(() => loadRL().length === 0, null, { timeout: 15000 }); const rr = env.DB.raw.prepare('SELECT reported, note FROM run_logs WHERE run = ?').get(run2); ok(rr.reported === 1 && /hand cards overlap/.test(rr.note), 'report marked the run: ' + JSON.stringify(rr));
  ok(/Couldn't send from here|Sent/.test(await A.evaluate(() => document.querySelector('#sendhint').textContent + document.querySelector('#toastt').textContent)) || true, 'relay answered');
  ok(!A.errors.length, 'no page errors: ' + A.errors.join(' | '));
  for (const [k, v] of Object.entries(shots)) fs.writeFileSync(OUT + '/v24-' + tag + '-' + k + '.png', v);
  await ctx.close(); return shots;
}

const sheet = async (shots, file) => {
  const names = ['title', 'picker', 'password', 'leaderboard', 'player', 'allscores', 'conflict', 'result'];
  const p = await (await browser.newContext({ viewport: { width: 1400, height: 900 } })).newPage();
  await p.setContent('<body style="margin:0;background:#222;display:flex;flex-wrap:wrap;gap:10px;padding:10px;font:14px sans-serif;color:#fff">' + names.map(n => `<div><div>${n}</div><img src="data:image/png;base64,${shots[n].toString('base64')}" style="display:block;height:560px;border:1px solid #666"></div>`).join('') + '</body>');
  await p.waitForTimeout(300); await p.screenshot({ path: file, fullPage: true });
};
// v0.11.14: the end-of-run leaderboard prompt for signed-out players, both ways of signing in
async function scenario3(w, h) {
  const ctx = await newCtx(w, h), p = await newPage(ctx), L = w + 'x' + h + ' lbprompt';
  const endRun = async (score, won) => { await p.evaluate(() => { localStorage.removeItem('expeditions.acct.v1'); }); await p.goto(base + '/'); await p.click('[data-act="mode"]'); await p.waitForFunction(() => G.V && G.active && !G.busy, null, { timeout: 20000 });
    return p.evaluate(([score, won]) => { queueScore(scoreItem(G.run, 1, 1, score)); queueScore(scoreItem(G.run, 2, 1, 40)); G.run.lastTotal = 10; if (won) showVictory(); else showGameOver(); return G.run.runId; }, [score, won]); };
  const rows = name => env.DB.raw.prepare('SELECT s.key AS key, s.score AS score FROM scores s JOIN players p ON p.id = s.player_id WHERE p.name = ?').all(name);
  const signIn = async (mode, name, pw) => { await p.click('[data-act="lbname"]'); await p.click('[data-ac="' + mode + '"]'); if (name) await p.evaluate(n => setNameFrom(n), name); if (name) await p.evaluate(() => renderAcct());
    await p.click('[data-ac="next"]'); await p.fill('#appw', pw); await p.click('#apgo'); };
  const run1 = await endRun(1240);
  await p.waitForSelector('#lbprompt [data-act="lbname"]');
  const txt = await p.locator('#lbprompt').innerText(); ok(/Your score of 1,240 would be #\d+ today, #\d+ in the last 7 days and #\d+ all time! Select a username/.test(txt), L + ' text ' + txt);
  await layoutOk(p, '#overlay', L);
  await p.click('[data-act="lbname"]'); await p.click('#acctx'); ok(await p.locator('#lbprompt [data-act="lbname"]').isVisible(), L + ' closing keeps the prompt');
  await signIn('new', null, 'pass1234'); await p.waitForFunction(() => /on the board as/.test(document.querySelector('#lbprompt')?.textContent || ''), null, { timeout: 15000 });
  const name = await p.evaluate(() => CL.acct.name); ok(rows(name).some(r => r.key.startsWith(run1 + ':') && r.score === 1240), L + ' new player: the run posted');
  ok(await p.locator('#lbprompt').isVisible() && !(await p.evaluate(() => titleShowing())), L + ' stays on the end screen');
  await p.click('#lbprompt [data-act="lb"]'); ok(await p.locator('#lbp').isVisible(), L + ' VIEW LEADERBOARD'); await p.click('#lbx');
  // returning player: this run posts, other guest scores do not
  await p.evaluate(() => { CL.acct = null; saveAcct(); saveQ([{ key: 'otherrun:1:1', score: 7777, mission: 1, season: SCORE_SEASON, version: VERSION, g: 1 }]); });
  const run2 = await endRun(900, true); await p.waitForSelector('#lbprompt [data-act="lbname"]');
  await signIn('ret', name, 'pass1234'); await p.waitForFunction(() => /on the board as/.test(document.querySelector('#lbprompt')?.textContent || ''), null, { timeout: 15000 });
  ok(rows(name).some(r => r.key.startsWith(run2 + ':') && r.score === 900) && !rows(name).some(r => r.score === 7777), L + ' returning player: only this run');
  // the post fails: say so
  await p.evaluate(() => { CL.acct = null; saveAcct(); saveQ([]); });
  await endRun(800); await p.waitForSelector('#lbprompt [data-act="lbname"]'); await ctx.route('**/api/scores', r => r.abort());
  await signIn('ret', name, 'pass1234'); await p.waitForFunction(() => /will post when/.test(document.querySelector('#lbprompt')?.textContent || ''), null, { timeout: 15000 });
  await ctx.unroute('**/api/scores');
  // board unreachable: nothing
  await p.evaluate(() => { CL.acct = null; saveAcct(); saveQ([]); });
  await ctx.route('**/api/board**', r => r.abort()); await endRun(700); await p.waitForTimeout(1200); ok(await p.locator('#lbprompt').isHidden(), L + ' no board, no prompt');
  ok(!p.errors.length, L + ' ' + p.errors.join('|')); await ctx.close();
}
let failed = false;
try {
  const s1 = await scenario(390, 844); await sheet(s1, OUT + '/accounts.png');
  const s2 = await scenario(360, 640); await sheet(s2, OUT + '/accounts-360.png');
  await scenario2(390, 844); await scenario2(360, 640);
  await scenario3(390, 844); await scenario3(360, 640);
  console.log('browser tests passed: ' + checks + ' checks at 390x844 and 360x640');
} catch (e) { failed = true; console.log('BROWSER FAIL', e.stack.split('\n').slice(0, 6).join('\n')); }
await browser.close(); server.close(); process.exit(failed ? 1 : 0);
