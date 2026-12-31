// node tools/tablet_test.mjs   v0.11.10 checks in Chrome: tablet sizing (wider column, bigger cards and text), popups and tooltips fully on screen with the caret on the tapped tile,
// no horizontal overflow, drag from hand to a route at iPad size, rotate mid-game, phone layout unchanged. Same setup as ux_test.mjs (playwright-core + gsap in /tmp/pw, /usr/bin/google-chrome).
import fs from 'node:fs'; import path from 'node:path'; import http from 'node:http'; import assert from 'node:assert'; import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url)), PW = process.env.PW_DIR || '/tmp/pw';
const { chromium } = createRequire(PW + '/')('playwright-core');
const HTML = fs.readFileSync(process.env.EXPEDITIONS_HTML || path.join(here, '..', 'index.html'), 'utf8'), GSAP = fs.readFileSync(PW + '/node_modules/gsap/dist/gsap.min.js', 'utf8');
const srv = http.createServer((q, r) => { if (q.url.startsWith('/api/') || q.url.startsWith('/version.json')) { r.writeHead(503); r.end('{}'); return; } r.writeHead(200, { 'Content-Type': 'text/html' }); r.end(HTML); });
await new Promise(r => srv.listen(0, r)); const URL0 = 'http://localhost:' + srv.address().port + '/';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
let n = 0; const ok = (c, m) => { n++; assert(c, m); };
const mk = async (w, h) => { const ctx = await b.newContext({ viewport: { width: w, height: h }, hasTouch: true, isMobile: true }); await ctx.addInitScript('window.__skipTap=1;try{localStorage.setItem("expeditions.tutseen.v1","1")}catch(e){}');
  await ctx.route('**/cdnjs.cloudflare.com/**', r => r.fulfill({ contentType: 'application/javascript', body: GSAP })); await ctx.route('**/fonts.googleapis.com/**', r => r.abort());
  const p = await ctx.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message)); return { ctx, p }; };
const inRun = p => p.waitForFunction(() => typeof G !== 'undefined' && G.V && G.active && !G.busy, null, { timeout: 20000 });
const SIZES = [[744, 1133], [1133, 744], [810, 1080], [1080, 810], [1024, 1366], [1366, 1024], [390, 844]];
const expectApp = (w, h) => (w >= 600 && h >= 700) ? Math.min(.94 * w, .72 * h, 820) : Math.min(w, 480);
// every box is inside the viewport AND inside the centred column (.layer / #app)
const inside = (r, w, h, col, tol = 1) => r.left >= col.left - tol && r.right <= col.right + tol && r.top >= -tol && r.bottom <= h + tol && r.left >= -tol && r.right <= w + tol;
try {
  for (const [w, h] of SIZES) {
    const tab = w >= 600 && h >= 700, tag = `${w}x${h}`; const { ctx, p } = await mk(w, h); await p.goto(URL0); await p.click('[data-act="mode"]'); await inRun(p); await p.waitForTimeout(500);
    const ex = expectApp(w, h);
    const m = await p.evaluate(() => { const a = document.querySelector('#app'), r = el => { const q = document.querySelector(el).getBoundingClientRect(); return { left: q.left, right: q.right, top: q.top, bottom: q.bottom }; };
      const hc = document.querySelector('#hand .card'); return { app: a.getBoundingClientRect().width, left: a.getBoundingClientRect().left, cw: G.cw, hcw: hc.getBoundingClientRect().width, sw: document.documentElement.scrollWidth, asw: a.scrollWidth, iw: innerWidth, ih: innerHeight, k: window.TABK, hand: r('#hand'), deck: r('#deck'), pile: r('#pilezone'), cols: [...document.querySelectorAll('.col')].map(c => c.getBoundingClientRect().width) }; });
    ok(Math.abs(m.app - ex) <= 1.5, `${tag}: column ${m.app} expected ~${Math.round(ex)}`);
    ok(m.sw <= m.iw && m.asw <= Math.ceil(m.app), `${tag}: no horizontal overflow (${m.sw}/${m.iw}, app ${m.asw}/${m.app})`);
    if (tab) { ok(m.k > 1, `${tag}: scale ${m.k}`); ok(m.cw >= (h > w ? 90 : 64) && m.cw <= 100, `${tag}: hand card ${m.cw}px`); } else ok(m.k === 1 && m.cw <= 58 && m.cw >= 44, `${tag}: phone card ${m.cw}px`);
    ok(Math.abs(m.hcw - m.cw) <= 1, `${tag}: hand card width ${m.hcw} = ${m.cw}`);
    const col = { left: m.left, right: m.left + m.app };
    for (const k of ['hand', 'deck', 'pile']) ok(inside(m[k], w, h, col, 2), `${tag}: ${k} on screen ${JSON.stringify(m[k])}`);
    ok(Math.max(...m.cols) - Math.min(...m.cols) <= 1 && m.cols[0] > (tab ? 120 : 70), `${tag}: route columns ${m.cols.map(Math.round)}`);
    // mission tooltips: crew badge, route footer, hazard, days
    await p.evaluate(() => { G.run.patrons = ['investor', 'odometer', 'saboteur', 'sprinter', 'financier']; render(); }); await p.waitForTimeout(300);
    for (const [name, fn] of [['crew badge', () => showTip(document.querySelector('#patrons .badge:last-child') || document.querySelector('#patrons .badge'), G.run.patrons[4])], ['first crew badge', () => showTip(document.querySelector('#patrons .badge'), G.run.patrons[0])],
      ['route', () => showRouteTip(document.querySelector('.col[data-ci="3"] .foot'), 3)], ['hazard', () => { const e = document.querySelector('#boss'); if (e && e.offsetParent) showBossTip(e); else showMissionTip(document.querySelector('#infobox')); }], ['days', () => showDaysTip(document.querySelector('#daybox'))]]) {
      await p.evaluate(fn); await p.waitForTimeout(150);
      const t = await p.evaluate(() => { const q = document.querySelector('#tipl .tb2').getBoundingClientRect(), l = document.querySelector('#tipl').getBoundingClientRect(); return { r: { left: q.left, right: q.right, top: q.top, bottom: q.bottom }, col: { left: l.left, right: l.right }, vis: getComputedStyle(document.querySelector('#tipl')).display }; });
      ok(t.vis !== 'none' && inside(t.r, w, h, t.col), `${tag}: tooltip "${name}" on screen ${JSON.stringify(t.r)}`); await p.evaluate(() => hideTip()); }
    // drag a hand card to a route (iPad portrait only)
    if (w === 810 && h === 1080) {
      const pick = await p.evaluate(() => { const V = G.V, P = PIDS(); for (const c of V.hand) { const cols = legalCols(V, P, c); if (cols.length) { const q = document.querySelector(`#hand .card[data-cid="${c.id}"]`).getBoundingClientRect(), t = document.querySelector(`.col[data-ci="${cols[0]}"] .cards`).getBoundingClientRect(); return { id: c.id, ci: cols[0], x: q.left + q.width / 2, y: q.top + q.height / 2, tx: t.left + t.width / 2, ty: t.top + t.height / 2 }; } } });
      ok(!!pick, 'a playable card'); await p.mouse.move(pick.x, pick.y); await p.mouse.down(); for (let i = 1; i <= 8; i++) { await p.mouse.move(pick.x + (pick.tx - pick.x) * i / 8, pick.y + (pick.ty - pick.y) * i / 8); await p.waitForTimeout(25); } await p.mouse.up(); await p.waitForTimeout(900);
      const pl = await p.evaluate(({ id, ci }) => ({ inCol: G.V.cols[ci].some(c => c.id === id), inHand: G.V.hand.some(c => c.id === id) }), pick);
      ok(pl.inCol && !pl.inHand, `${tag}: dragging the card onto route ${pick.ci} plays that card there ${JSON.stringify(pl)}`); }
    // rotate mid-game: the layout follows
    if (w !== 390) { await p.setViewportSize({ width: h, height: w }); await p.waitForTimeout(600); const r2 = await p.evaluate(() => ({ app: document.querySelector('#app').getBoundingClientRect().width, cw: G.cw, hcw: document.querySelector('#hand .card').getBoundingClientRect().width, sw: document.documentElement.scrollWidth, iw: innerWidth, h: document.querySelector('#hand').getBoundingClientRect().right, k: window.TABK }));
      ok(Math.abs(r2.app - expectApp(h, w)) <= 1.5 && r2.sw <= r2.iw && Math.abs(r2.hcw - r2.cw) <= 1 && r2.h <= r2.iw, `${tag}: rotated mid-game ${JSON.stringify(r2)}`); }
    ok(p.errs.length === 0, `${tag}: ${p.errs.join('|')}`); await ctx.close(); }

  // v0.11.12: short PC windows scale the whole column down (nothing overlaps, everything on screen); a phone on its side gets the "turn upright" note and the game is untouched
  for (const [w, h] of [[1920, 950], [1366, 650], [1280, 560]]) { const tag = `PC ${w}x${h}`; const ctx = await b.newContext({ viewport: { width: w, height: h } }); await ctx.addInitScript('window.__skipTap=1;try{localStorage.setItem("expeditions.tutseen.v1","1")}catch(e){}');
    await ctx.route('**/cdnjs.cloudflare.com/**', r => r.fulfill({ contentType: 'application/javascript', body: GSAP })); await ctx.route('**/fonts.googleapis.com/**', r => r.abort()); const p = await ctx.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message));
    await p.goto(URL0); await p.click('[data-act="mode"]'); await inRun(p); await p.waitForTimeout(400);
    const m = await p.evaluate(() => { const r = q => document.querySelector(q).getBoundingClientRect(); return { k: TABK, stack: r('.col .cards').height, hand: [r('#hand').top, r('#hand').bottom], board: r('#board').bottom, deck: [r('#deck').top, r('#deck').bottom], left: r('#app').left, right: innerWidth - r('#app').right, note: getComputedStyle(document.querySelector('#turnp')).display }; });
    ok(m.stack >= 120 && m.board <= m.hand[0] + 1 && m.deck[1] <= h + 1, `${tag}: board, hand and deck fit ${JSON.stringify(m)}`); ok(h >= 700 ? m.k > 1 : m.k < 1, `${tag}: scale ${m.k}`); ok(Math.abs(m.left - m.right) <= 1, `${tag}: centred`); ok(m.note === 'none', `${tag}: no turn note on a PC`);
    await p.evaluate(() => { enterShop(); G.run.pack = null; showShop(); }); await p.waitForTimeout(500); const lb = await p.evaluate(() => document.querySelector('.launch').getBoundingClientRect().bottom); ok(lb <= h + 1, `${tag}: Launch on screen ${lb}`); ok(!p.errs.length, `${tag}: ${p.errs.join('|')}`); await ctx.close(); }
  { const { ctx, p } = await mk(390, 844); await p.goto(URL0); await p.click('[data-act="mode"]'); await inRun(p); const c = await ctx.newCDPSession(p), rot = (w, h, type, angle) => c.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, screenWidth: w, screenHeight: h, deviceScaleFactor: 1, mobile: true, screenOrientation: { type, angle } }).then(() => p.waitForTimeout(400));
    const st = () => p.evaluate(() => ({ note: getComputedStyle(document.querySelector('#turnp')).display, hand: G.V.hand.map(c => c.id).join(), cw: G.cw })); const a = await st(); ok(a.note === 'none', 'upright phone: no note');
    await rot(844, 390, 'landscapePrimary', 90); const s1 = await st(); ok(s1.note === 'flex' && s1.hand === a.hand, `sideways phone: note ${JSON.stringify(s1)}`); await rot(390, 844, 'portraitPrimary', 0); const s2 = await st(); ok(s2.note === 'none' && s2.hand === a.hand && s2.cw === a.cw, `upright again ${JSON.stringify([a, s2])}`);
    await rot(390, 330, 'portraitPrimary', 0); ok((await st()).note === 'none', 'open keyboard: no note'); await ctx.close(); }

  // Starport: every popup is fully on screen and its caret points at the tapped tile
  for (const [w, h] of SIZES) { const tag = `${w}x${h}`; const { ctx, p } = await mk(w, h); await p.goto(URL0); await p.click('[data-act="mode"]'); await inRun(p);
    await p.evaluate(() => { G.run.patrons = ['investor', 'odometer', 'saboteur', 'sprinter', 'financier']; G.run.gold = 60; enterShop(); G.run.pack = null; showShop(); }); await p.waitForTimeout(900);
    const tiles = await p.$$eval('.tile[data-zone]', a => a.map(e => [e.dataset.zone, +e.dataset.i])); ok(tiles.length >= 11, `${tag}: ${tiles.length} Starport tiles`);
    const probe = () => p.evaluate(() => { const q = document.querySelector('#sheet .box'), b = q.getBoundingClientRect(), l = document.querySelector('#sheet').getBoundingClientRect(), c = q.querySelector('.car').getBoundingClientRect();
      return { b: { left: b.left, right: b.right, top: b.top, bottom: b.bottom }, col: { left: l.left, right: l.right }, cx: c.left + c.width / 2, shown: getComputedStyle(q.querySelector('.car')).display !== 'none' }; });
    const caretOk = (s, tcx) => { const near = Math.abs(s.cx - tcx) <= 2.5, clamped = s.cx - s.b.left <= 14 + 7 + 2.5 || s.b.right - s.cx <= 28 - 7 + 2.5 + 7; return near || clamped; };
    for (const [z, i] of tiles) { const tcx = await p.evaluate(([z, i]) => { const e = document.querySelector(`.tile[data-zone="${z}"][data-i="${i}"]`), r = e.getBoundingClientRect(); openSheet(z, i); return r.left + r.width / 2; }, [z, i]); await p.waitForTimeout(60);
      const s = await probe(); ok(inside(s.b, w, h, s.col), `${tag}: ${z}${i} popup on screen ${JSON.stringify(s.b)}`); ok(s.shown && caretOk(s, tcx), `${tag}: ${z}${i} caret ${Math.round(s.cx)} vs tile ${Math.round(tcx)}`); await p.evaluate(() => hideSheet()); }
    // the right-most tile of each row is the case that used to clip: open it by a real tap too
    { const last = p.locator('.tile[data-zone="slot"]:not(.empty)').last(); await last.tap(); await p.waitForTimeout(250); const s = await probe(); ok(inside(s.b, w, h, s.col), `${tag}: tapped right-most crew popup on screen`); await p.evaluate(() => hideSheet()); }
    await p.evaluate(() => openBossSheet && G.run && nextBossInfo(G.run) && openBossSheet()); await p.waitForTimeout(100);
    if (await p.evaluate(() => getComputedStyle(document.querySelector('#sheet')).display !== 'none')) { const tcx = await p.evaluate(() => { const r = document.querySelector('.pboss').getBoundingClientRect(); return r.left + r.width / 2; }), s = await probe(); ok(inside(s.b, w, h, s.col), `${tag}: hazard popup on screen`); ok(caretOk(s, tcx), `${tag}: hazard caret`); await p.evaluate(() => hideSheet()); }
    const o = await p.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: innerWidth, ov: document.querySelector('#overlay').scrollWidth <= document.querySelector('#overlay').clientWidth + 1, tl: [...document.querySelectorAll('.tile')].every(e => { const q = e.getBoundingClientRect(); return q.right <= innerWidth + 1 && q.left >= -1; }) }));
    ok(o.sw <= o.iw && o.ov && o.tl, `${tag}: Starport fits ${JSON.stringify(o)}`); ok(p.errs.length === 0, `${tag}: ${p.errs.join('|')}`); await ctx.close(); }

  // other screens fit at iPad size: title, How to Play, card browser, pack opening, result (nothing wider than the screen, nothing off the side)
  for (const [w, h] of [[810, 1080], [1080, 810], [390, 844]]) { const tag = `${w}x${h}`; const { ctx, p } = await mk(w, h); await p.goto(URL0); await p.waitForTimeout(700);
    const fit = async what => { const r = await p.evaluate(() => { const bad = []; document.querySelectorAll('#app *,.layer *').forEach(e => { const q = e.getBoundingClientRect(); if (q.width && (q.right > innerWidth + 2 || q.left < -2) && getComputedStyle(e).position !== 'fixed' && !e.closest('#stars,canvas,.hero,#homebg,#homefg,#hbsw,.card,#hand,#pilezone')) bad.push((e.id || e.className || e.tagName).toString().slice(0, 24)); }); return { sw: document.documentElement.scrollWidth, iw: innerWidth, bad: bad.slice(0, 4) }; });
      ok(r.sw <= r.iw && !r.bad.length, `${tag}: ${what} fits ${JSON.stringify(r)}`); };
    await fit('title'); await p.evaluate(() => openHelp()); await p.waitForTimeout(300); await fit('How to Play'); await p.evaluate(() => { document.querySelector('#helpclose').click(); });
    await p.click('[data-act="mode"]'); await inRun(p); await p.evaluate(() => openDeck('deck')); await p.waitForTimeout(300); await fit('card browser'); await p.evaluate(() => document.querySelector('#dvclose').click());
    await p.evaluate(() => { const R = G.run; R.gold = 50; enterShop(); const u = UPGRADES.find(x => !x.needs && !x.retired&&!TECH_GROUPS.flat().includes(x.id)); const nums = R.deck.filter(c => !c.w && !c.ups.length).slice(0, 5);
      R.pack = { kind: 'tech', plus: false, stage: 2, opts: [u.id], tech: u.id, dealt: { [u.id]: nums.map(c => c.id) }, cards: nums.map(c => c.id), price: 0, ri: -1 }; showPack(); }); await p.waitForTimeout(500); await fit('pack opening');
    if (w === 390) { ok(p.errs.length === 0, `${tag}: ${p.errs.join('|')}`); await ctx.close(); continue; }   // the phone result screen is covered by the other suites
    await p.evaluate(() => { G.run.pack = null; showShop(); }); await p.waitForTimeout(300); await p.evaluate(() => { nextVoyage(); }); await inRun(p); await p.waitForTimeout(400);
    await p.evaluate(async () => { const wt = ms => new Promise(r => setTimeout(r, ms)); for (let i = 0; i < 6; i++) { const V = G.V, P = PIDS(); while (G.busy || G.scoring) await wt(50); for (const c of V.hand) { const cols = legalCols(V, P, c); if (cols.length) { await doPlay(c.id, cols[0]); break; } } } startScoring(); });
    await p.waitForFunction(() => G.phase === 'result', null, { timeout: 40000 }); await p.waitForTimeout(600); await fit('result');
    ok(p.errs.length === 0, `${tag}: ${p.errs.join('|')}`); await ctx.close(); }
  console.log('tablet tests passed: ' + n);
} catch (e) { console.log('TABLET FAIL (after ' + n + ' checks)', e.message.split('\n')[0], (e.stack.match(/tablet_test.mjs:\d+/g) || []).join(' ')); process.exitCode = 1; }
await b.close(); srv.close();
