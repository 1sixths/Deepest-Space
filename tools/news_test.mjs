// node tools/news_test.mjs   v0.16.0: the Big changes note, NEW / CHANGED crew pills, the free Cinder Booster in hand, Broadcaster copies on screen.
// Same setup as the other browser suites (playwright-core + gsap in /tmp/pw, /usr/bin/google-chrome). Screenshots go to SHOTS (default /home/claude/shots).
import fs from 'node:fs'; import path from 'node:path'; import http from 'node:http'; import assert from 'node:assert'; import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url)), PW = process.env.PW_DIR || '/tmp/pw', OUT = process.env.SHOTS || '/home/claude/shots';
const { chromium } = createRequire(PW + '/')('playwright-core'); fs.mkdirSync(OUT, { recursive: true });
const HTML = fs.readFileSync(process.env.EXPEDITIONS_HTML || path.join(here, '..', 'index.html'), 'utf8'), GSAP = fs.readFileSync(PW + '/node_modules/gsap/dist/gsap.min.js', 'utf8');
const VER = HTML.match(/const VERSION='([\d.]+)'/)[1];
const srv = http.createServer((q, r) => { if (q.url.startsWith('/api/')) { r.writeHead(503); r.end('{}'); } else if (q.url.startsWith('/version.json')) { r.writeHead(200, { 'Content-Type': 'application/json' }); r.end(JSON.stringify({ version: VER })); } else { r.writeHead(200, { 'Content-Type': 'text/html' }); r.end(HTML); } });
await new Promise(r => srv.listen(0, r)); const URL0 = 'http://localhost:' + srv.address().port + '/';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
let n = 0; const ok = (c, m) => { n++; assert(c, m); };
const errs = [];
const mk = async (w = 390, h = 844, ls = {}) => { const ctx = await b.newContext({ viewport: { width: w, height: h }, hasTouch: true, isMobile: true, reducedMotion: 'reduce' });
  await ctx.addInitScript(`window.__skipTap=1;try{if(!sessionStorage.getItem('seeded')){sessionStorage.setItem('seeded','1');for(const [k,v] of Object.entries(${JSON.stringify(ls)}))localStorage.setItem(k,v);}}catch(e){}`);
  await ctx.route('**/cdnjs.cloudflare.com/**', r => r.fulfill({ contentType: 'application/javascript', body: GSAP })); await ctx.route('**/fonts.googleapis.com/**', r => r.abort());
  const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message)); await p.goto(URL0); await p.waitForSelector('#overlay.ttl .big'); await p.waitForTimeout(300); return { ctx, p }; };
const inRun = p => p.waitForFunction(() => G.V && G.active && !G.busy, null, { timeout: 20000 });
const banner = p => p.locator('#overlay .newsbanner'), link = p => p.locator('#overlay .newslnk');
const OLDPLAYER = { 'expeditions.tutseen.v1': '1' };
try {
  { const { ctx, p } = await mk();   // a new player: no banner, only the small button, and the first-launch tutorial offer is not covered
    ok(await banner(p).count() === 0 && await link(p).isVisible(), 'new player: small button only');
    ok(await p.evaluate(() => localStorage.getItem('zr_news') === '0.16.0'), 'new player: counted as read');
    await p.click('[data-act="mode"]'); await p.waitForTimeout(300); ok(await p.locator('#tutask').isVisible(), 'tutorial offer'); await p.reload(); await p.waitForSelector('#overlay.ttl .big'); ok(await banner(p).count() === 0, 'no banner later');
    await ctx.close(); }
  for (const key of ['expeditions.tutseen.v1', 'expeditions.best.v1', 'expeditions.acct.v1']) { const { ctx, p } = await mk(390, 844, { [key]: key.includes('tutseen') ? '1' : '{}' });
    ok(await banner(p).isVisible(), 'returning player (' + key + ') sees the banner'); await ctx.close(); }
  { const { ctx, p } = await mk(390, 844, OLDPLAYER);
    ok(await banner(p).isVisible() && await link(p).count() === 0, 'returning: banner, no small button');
    ok((await banner(p).innerText()).replace(/\s+/g, ' ') === "BIG CHANGES! See what's new", 'banner text');
    await p.screenshot({ path: OUT + '/title_390x844.png' });
    await banner(p).click(); ok(await p.locator('#help').isVisible(), 'panel open');
    const t = await p.locator('#help').innerText();
    for (const s of ['BIG CHANGES', 'CREW OVERHAUL', 'PLANETS', 'FULL ROWS', 'CINDER LV 3', 'SEE ALL CREW', 'Planet levels now give only Points: +4 per number card on that route.', 'Runs in progress keep their crew and switch to the new rules.']) ok(t.includes(s), 'panel says ' + s);
    ok(!/[—–]|Distance|Warp/.test(t), 'plain words');
    await p.screenshot({ path: OUT + '/news_panel.png' });
    await p.click('[data-act="newscrew"]'); await p.waitForTimeout(200); ok(await p.locator('#dv').isVisible() && await p.evaluate(() => document.querySelector('#dv').dataset.tab === 'crew'), 'crew browser');
    const pills = await p.evaluate(() => { const rows = [...document.querySelectorAll('#dvbody .bi')], by = c => rows.filter(r => r.querySelector('.npill.' + c)).map(r => r.querySelector('.bt b').textContent);
      return { nw: by('new'), chg: by('chg'), want: [NEWS.newCrew, NEWS.changedCrew].map(l => l.map(id => PATRON_BY_ID[id].name)), dis: rows.map(r => r.querySelector('.bt b').textContent).filter(nm => PATRONS.some(x => x.disabled && x.name === nm)) }; });
    ok(pills.nw.length === 7 && pills.want[0].every(x => pills.nw.includes(x)), '7 NEW pills: ' + pills.nw);
    ok(pills.chg.length === pills.want[1].length && pills.want[1].every(x => pills.chg.includes(x)), 'CHANGED pills: ' + pills.chg);
    ok(pills.dis.length === 0, 'disabled crew stay hidden: ' + pills.dis);
    ok(await p.evaluate(() => document.elementFromPoint(innerWidth / 2, innerHeight / 2).closest('#dv') !== null), 'browser is on top of the panel');
    await p.evaluate(() => document.querySelector('#dvbody .npill').scrollIntoView({ block: 'center' })); await p.screenshot({ path: OUT + '/crew_pills.png' });
    await p.click('#dvclose'); ok(await p.locator('#help').isVisible() && !(await p.locator('#dv').isVisible()), 'closing returns to the panel');
    await p.click('#helpclose'); ok(await banner(p).count() === 0 && await link(p).isVisible(), 'after opening: only the small button');
    await p.reload(); await p.waitForSelector('#overlay.ttl .big'); ok(await banner(p).count() === 0 && await link(p).isVisible(), 'stays read after a reload');
    await link(p).click(); ok((await p.locator('#help .hh b').innerText()) === 'BIG CHANGES', 'button reopens it'); await p.click('#helpclose');
    await p.click('[data-act="howto"]'); ok((await p.locator('#help .hh b').innerText()) === 'HOW TO PLAY', 'How to Play keeps its own title');
    await ctx.close(); }
  for (const withRun of [false, true]) { const { ctx, p } = await mk(360, 640, OLDPLAYER);
    if (withRun) { await p.click('[data-act="mode"]'); await inRun(p); await p.evaluate(() => persist('voyage')); await p.reload(); await p.waitForSelector('#overlay.ttl .big'); await p.waitForTimeout(600); }
    ok(await banner(p).isVisible(), '360x640 banner');
    const r = await p.evaluate(() => [...document.querySelectorAll('#overlay.ttl .big, #overlay .newsbanner')].filter(e => !e.hidden && e.offsetParent).map(e => { const q = e.getBoundingClientRect(); return { a: e.dataset.act, t: q.top, b: q.bottom }; }));
    ok(r.every(x => x.t >= 0 && x.b <= 640), '360x640' + (withRun ? ' with a run' : '') + ': every main button is on screen ' + JSON.stringify(r));
    await p.screenshot({ path: OUT + '/title_360x640' + (withRun ? '' : '_norun') + '.png' }); await ctx.close(); }

  /* ---------- the free Cinder Booster and the Broadcaster ---------- */
  for (const [w, h] of [[360, 640], [390, 844]]) { const { ctx, p } = await mk(w, h, OLDPLAYER);
    await p.evaluate(() => { startRun('turbo'); }); await inRun(p);
    await p.evaluate(() => { const R = G.run; R.planets = [3, 0, 0, 0]; R.patrons = ['broadcaster']; R.voyage = 0; R.attempts = {}; hideScreen(); nextVoyage(); }); await inRun(p); await p.waitForTimeout(1200);
    const s = await p.evaluate(() => { const els = [...document.querySelectorAll('#hand .card.hand')], fr = G.V.hand.find(c => c.fr); return { n: G.V.hand.length, held: heldN(G.V), hs: G.V.hs, first: +els[0].dataset.cid === fr.id, mark: !!els[0].querySelector('.frm'), off: els.filter(e => { const r = e.getBoundingClientRect(); return r.left < -1 || r.right > innerWidth + 1; }).length, id: fr.id, days: G.V.days }; });
    ok(s.n === s.hs + 1 && s.held === s.hs, 'the free Booster takes no hand space ' + JSON.stringify(s)); ok(s.first && s.mark && s.off === 0, 'first in hand, marked FREE, all cards on screen');
    await p.screenshot({ path: OUT + '/free_booster_' + w + '.png' });
    await p.evaluate(id => doDiscard(id), s.id); await p.waitForTimeout(300); ok(await p.evaluate(() => G.V.hand.some(c => c.fr) && G.V.pile.length === 0), 'cannot be discarded'); ok(await p.evaluate(() => document.body.innerText.includes("The free Booster can't be discarded")), 'says so');
    await p.waitForTimeout(1500); await p.locator('#hand .card[data-cid="' + s.id + '"]').tap({ force: true }); await p.waitForTimeout(300);
    ok(await p.evaluate(id => G.sel === id, s.id), 'selected');
    const box = await p.locator('.col[data-ci="0"] .stack').boundingBox(); await p.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2); await p.waitForTimeout(1500); await inRun(p);
    const a = await p.evaluate(() => ({ cols: G.V.cols.map(c => c.filter(x => x.w).length), dom: [0, 1, 2, 3].map(i => document.querySelectorAll('.col[data-ci="' + i + '"] .stack .card').length), days: G.V.days, fr: G.V.hand.some(c => c.fr) }));
    ok(a.cols.every(x => x === 1) && a.dom.every(x => x === 1), 'the Broadcaster copies it to every route ' + JSON.stringify(a)); ok(!a.fr, 'played');
    ok(a.days === s.days, 'the free Booster on its own route costs one day less: free play ' + [s.days, a.days]);
    await ctx.close(); }
  ok(errs.length === 0, errs.join(' | '));
  console.log(n + ' passed');
} catch (e) { console.log('FAIL', e.message, errs.join(' | ')); process.exitCode = 1; }
await b.close(); srv.close();
