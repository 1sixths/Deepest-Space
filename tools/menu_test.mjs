// node tools/menu_test.mjs   v0.16.3: SEND FEEDBACK on the title (with and without a run) and RETURN TO MENU from a mission, a score count, a result, the Starport and the tutorial. Same setup as ui_test.
import fs from 'node:fs'; import path from 'node:path'; import http from 'node:http'; import assert from 'node:assert'; import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url)), PW = process.env.PW_DIR || '/tmp/pw', OUT = process.env.SHOTS || '/home/claude/shots';
const { chromium } = createRequire(PW + '/')('playwright-core'); fs.mkdirSync(OUT, { recursive: true });
const HTML = fs.readFileSync(path.join(here, '..', 'index.html'), 'utf8'), GSAP = fs.readFileSync(PW + '/node_modules/gsap/dist/gsap.min.js', 'utf8'), sent = [];
const srv = http.createServer((q, r) => { let b = ''; q.on('data', d => b += d); q.on('end', () => { if (q.url === '/api/log') { sent.push(b); r.writeHead(200); r.end('{"ok":true}'); } else if (q.url.startsWith('/api/')) { r.writeHead(503); r.end('{}'); } else { r.writeHead(200, { 'Content-Type': 'text/html' }); r.end(HTML); } }); });
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const ctx = await b.newContext({ viewport: { width: 360, height: 640 }, hasTouch: true, isMobile: true }); await ctx.addInitScript('window.__skipTap=1;try{localStorage.setItem("expeditions.tutseen.v1","1")}catch(e){}');
await ctx.route('**/cdnjs.cloudflare.com/**', r => r.fulfill({ contentType: 'application/javascript', body: GSAP })); await ctx.route('**/fonts.googleapis.com/**', r => r.abort());
const p = await ctx.newPage(), errs = []; p.on('pageerror', e => errs.push(e.message)); let n = 0; const ok = (c, m) => { n++; assert(c, m); };
const idle = () => p.waitForFunction(() => G.active && !G.busy && !G.pbusy && getComputedStyle(document.querySelector('#banner')).display === 'none', null, { timeout: 30000 });
const snap = () => p.evaluate(() => JSON.stringify([G.where, G.V.n, G.V.days, G.V.hand.map(c => c.id), G.V.draw.map(c => c.id), G.V.cols.map(c => c.map(x => x.id)), G.run.gold, G.run.hull, G.run.patrons, JSON.stringify(G.run.sp || null).replaceAll(',"free":false', ''), G.run.log.voyages.length]));
const title = () => p.waitForFunction(() => titleShowing(), null, { timeout: 60000 });
const leave = async () => { await p.click('#helpbtn', { force: true }); await p.click('#help [data-act="tomenu"]'); await title(); };
const fits = () => p.evaluate(() => { const o = document.querySelector('#overlay'); return o.scrollHeight <= o.clientHeight + 1; });
const feedback = async txt => { const k = sent.length; await p.click('#overlay [data-act="report"]'); await p.fill('#sendcm', txt); await p.click('#sendgo'); await p.waitForFunction(() => getComputedStyle(document.querySelector('#sendp')).display === 'none'); ok(sent.length === k + 1 && sent[k].includes(txt), 'sent: ' + txt); return sent[k]; };
try {
  await p.goto('http://localhost:' + srv.address().port); await title(); await p.waitForTimeout(500); await p.screenshot({ path: OUT + '/title_new.png' }); ok(await fits(), 'new-player title fits 360x640');
  ok(/no run/.test(await feedback('no run yet')), 'works without a run');
  await p.click('[data-act="mode"]'); await idle();
  // mid-mission, after a play
  let a = await snap(); await p.click('#helpbtn'); await p.waitForTimeout(200); await p.screenshot({ path: OUT + '/help.png' }); await p.click('#help [data-act="tomenu"]'); await title(); await p.waitForTimeout(500); await p.screenshot({ path: OUT + '/title_saved.png' }); ok(await fits(), 'title with a saved run fits 360x640');
  ok(/FULL LOG/.test(await feedback('with a saved run')) && !/\(no run\)/.test(sent[sent.length - 1]), 'the saved run log goes along');
  await p.click('[data-act="loadsave"]'); await idle(); ok(await snap() === a, 'same mission state after CONTINUE');
  // during the score count: it finishes first, pays once
  await p.evaluate(() => { G.V.cols = G.V.cols.map((c, i) => G.run.deck.filter(x => x.c === i && !x.w).sort((x, y) => x.n - y.n).slice(0, 6)); G.V.over = true; startScoring(); }); await p.waitForTimeout(600);
  await leave(); ok(await p.evaluate(() => { const s = readSave(); return s.where === 'result' && s.run.log.voyages.length === 1; }), 'the count finished and was logged once');
  const gold = await p.evaluate(() => readSave().run.gold); await p.click('[data-act="loadsave"]'); await p.waitForFunction(() => G.phase === 'result'); ok(await p.evaluate(() => G.run.gold) === gold, 'not paid twice');
  // from the result screen, then the Starport
  await leave(); await p.click('[data-act="loadsave"]'); await p.waitForFunction(() => G.phase === 'result' && G.active); await p.evaluate(() => enterShop()); await idle(); await p.waitForTimeout(800);
  a = await snap(); await leave(); await p.click('[data-act="loadsave"]'); await idle(); await p.waitForTimeout(300); { const z = await snap(); ok(z === a, 'same Starport after CONTINUE: ' + JSON.stringify(JSON.parse(a).map((x, i) => JSON.stringify(x) === JSON.stringify(JSON.parse(z)[i]) ? 0 : [x, JSON.parse(z)[i]]))); }; await p.screenshot({ path: OUT + '/starport.png' });
  // Starport -> next mission still works, and leaving during its banner waits
  await p.evaluate(() => { leaveTradingPost(G.run); nextVoyage(); }); await p.waitForTimeout(300); await p.evaluate(() => { openHelp(); document.querySelector('#help [data-act="tomenu"]').click(); }); ok(await p.evaluate(() => G.active), 'waits for the banner'); await title(); await p.click('[data-act="loadsave"]'); await idle(); ok(await p.evaluate(() => G.V.n === 2 && G.where === 'voyage'), 'mission 2 resumes');
  // the tutorial keeps its own save
  await leave(); const real = await p.evaluate(() => localStorage.getItem('expeditions.save.v1')); await p.evaluate(() => startTutorial()); await idle(); await p.waitForTimeout(500); await leave();
  ok(/CONTINUE TUTORIAL/.test(await p.locator('#overlay').innerText()), 'tutorial can be continued'); ok(await p.evaluate(() => localStorage.getItem('expeditions.save.v1')) === real, 'the real run is untouched');
  ok(!errs.length, 'page errors: ' + errs.join(' | ')); console.log(n + ' checks passed');
} catch (e) { console.log('FAIL ' + e.message + ' ' + errs.join(' | ')); await p.screenshot({ path: OUT + '/fail.png' }); process.exitCode = 1; } finally { await b.close(); srv.close(); }
