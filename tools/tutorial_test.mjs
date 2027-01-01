// node tools/tutorial_test.mjs   v0.15.0 checks in Chrome: the tutorial (played through, guarded, kept apart from real runs) and the crew recap; v0.15.2 adds the retry suggestions.
// Same setup as ux_test.mjs (playwright-core + gsap in /tmp/pw, /usr/bin/google-chrome). Screenshots go to SHOTS (default /tmp/tutshots).
import fs from 'node:fs'; import path from 'node:path'; import http from 'node:http'; import assert from 'node:assert'; import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url)), PW = process.env.PW_DIR || '/tmp/pw', OUT = process.env.SHOTS || '/tmp/tutshots';
const { chromium } = createRequire(PW + '/')('playwright-core'); fs.mkdirSync(OUT, { recursive: true });
const HTML = fs.readFileSync(process.env.EXPEDITIONS_HTML || path.join(here, '..', 'index.html'), 'utf8'), GSAP = fs.readFileSync(PW + '/node_modules/gsap/dist/gsap.min.js', 'utf8');
let hits = [];
const srv = http.createServer((q, r) => {
  if (q.url.startsWith('/api/')) { hits.push(q.method + ' ' + q.url.split('?')[0]); r.writeHead(503); r.end('{}'); return; }
  r.writeHead(200, { 'Content-Type': 'text/html' }); r.end(HTML);
});
await new Promise(r => srv.listen(0, r)); const URL0 = 'http://localhost:' + srv.address().port + '/';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
let n = 0; const ok = (c, m) => { n++; assert(c, m); };
const errs = [];
const mk = async (w = 390, h = 844) => { const ctx = await b.newContext({ viewport: { width: w, height: h }, hasTouch: true, isMobile: true, reducedMotion: 'reduce' }); await ctx.addInitScript('window.__skipTap=1');
  await ctx.route('**/cdnjs.cloudflare.com/**', r => r.fulfill({ contentType: 'application/javascript', body: GSAP })); await ctx.route('**/fonts.googleapis.com/**', r => r.abort());
  const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message)); await p.goto(URL0); await p.waitForSelector('#overlay.ttl'); return { ctx, p }; };

const tap = async (p, sel) => { await p.click(sel, { timeout: 8000 }); await p.waitForTimeout(120); };
const step = p => p.evaluate(() => { const s = tutStep(); return s && s.key; });
const waitStep = (p, key) => p.waitForFunction(k => { const s = tutStep(); return s && s.key === k && !G.busy && document.querySelector('#coach.on'); }, key, { timeout: 30000 });
const next = p => tap(p, '#coachnext');
const cid = (p, k) => p.evaluate(k => tid(k), k);
const idle = p => p.waitForFunction(() => G.V && G.active && !G.busy, null, { timeout: 30000 });
const play = async (p, k, ci) => { await idle(p); await tap(p, `#hand [data-cid="${await cid(p, k)}"]`); await tap(p, `.col[data-ci="${ci}"]`); await p.waitForTimeout(150); };
const discard = async (p, k) => { await idle(p); await tap(p, `#hand [data-cid="${await cid(p, k)}"]`); await tap(p, '#pilezone'); await p.waitForTimeout(150); };
const result = p => p.waitForFunction(() => G.phase === 'result' && !G.busy && !G.tutRev && document.querySelector('#result .big'), null, { timeout: 90000 });
const reveal = async p => { await p.waitForFunction(() => G.tutRev && document.querySelector('#coach.on'), null, { timeout: 30000 }); const texts = []; while (await p.evaluate(() => !!G.tutRev)) { texts.push(await p.textContent('#coachtxt')); await next(p); await p.waitForTimeout(120); if (texts.length > 12) break; } return texts; };
// a simple sensible player: the smallest climb (a new route only with 3+ cards of its colour in hand), else refill, else any legal play, else discard the lowest card
const PLAYER = `window.tutPick=(V,P)=>{ let best=null; for(const c of V.hand) for(const ci of legalCols(V,P,c)){ const st=isStarted(V.cols[ci]), many=V.hand.filter(x=>x.c===ci&&!x.w).length>=3; let s=999; if(c.w){ if(st&&V.cols[ci].filter(x=>!x.w).length<2) s=0; } else if(st) s=c.v-colTop(V.cols[ci]); else if(many) s=c.v+1; if(s<999&&(!best||s<best.s)) best={t:'play',id:c.id,ci,s}; }
  if(best&&best.s<=3) return best; if(canRefill(V)) return {t:'refill'}; if(best) return best; const d=V.hand.slice().sort((a,b)=>a.v-b.v)[0]; return d?{t:'discard',id:d.id}:null; };`;
const freePlay = async p => {
  await p.evaluate(PLAYER);
  for (let i = 0; i < 90; i++) {
    const st = await p.evaluate(() => { if (!G.V || G.V.over || G.scoring || G.phase === 'result') return 'done'; if (G.busy) return 'wait'; if (document.querySelector('#dlg').style.display === 'flex') return 'dlg';
      const m = tutPick(G.V, PIDS()); if (!m) return 'done'; if (m.t === 'play') doPlay(m.id, m.ci); else if (m.t === 'refill') doRefill(); else doDiscard(m.id); return 'ok'; });
    if (st === 'done') return; if (st === 'dlg') await tap(p, '#dlgyes'); await p.waitForTimeout(st === 'wait' ? 300 : 120);
  }
};
const ls = (p, k) => p.evaluate(k => localStorage.getItem(k), k);
const SAVE = 'expeditions.save.v1', TUT = 'expeditions.tut.v1', BEST = 'expeditions.best.v1';
// seed a real run + a best score, and come back to the title
const seedReal = async p => { await p.evaluate(() => { localStorage.setItem('expeditions.tutseen.v1', '1'); }); await tap(p, '[data-act="mode"]'); await idle(p); await p.evaluate(() => { persist('voyage'); localStorage.setItem('expeditions.best.v1', '7'); });
  await p.reload(); await p.waitForSelector('[data-act="tut"]'); return ls(p, SAVE); };
const resume = async p => { await p.reload(); await p.waitForSelector('[data-act="tut"]'); ok((await p.textContent('[data-act="tut"]')) === 'CONTINUE TUTORIAL', 'title offers CONTINUE TUTORIAL'); await tap(p, '[data-act="tut"]'); await tap(p, '#tutaskgo'); };
// the Starport tour: NEXT through the given info steps
const tour = async (p, keys) => { for (const k of keys) { await waitStep(p, k); await next(p); } };
const TOUR1 = ['s1i1', 's1i2', 's1i3', 's1i4'];
// every ringed target is on screen and the bubble is clear of it
const clear = p => p.evaluate(() => { const c = document.querySelector('#coach').getBoundingClientRect(), r = [...document.querySelectorAll('#tdim .tring')].map(e => e.getBoundingClientRect()); return { n: r.length, on: r.every(x => x.top >= -6 && x.bottom <= innerHeight + 6), over: r.some(x => Math.min(x.right, c.right) - Math.max(x.left, c.left) > 1 && Math.min(x.bottom, c.bottom) - Math.max(x.top, c.top) > 1), bubble: c.top >= 0 && c.bottom <= innerHeight }; });
// forced openings
const shot = async (p, w, name) => { if (!w) return; await p.waitForTimeout(500); const c = await clear(p); ok(c.bubble && c.on && !c.over, `${name} at ${w}: ${JSON.stringify(c)}`); await p.screenshot({ path: OUT + '/v152_' + name + '_' + w + '.png' }); };
const m1Open = async (p, w) => { await waitStep(p, 'm1i'); await next(p); for (const k of ['C2', 'C4', 'C7', 'C9']) { await waitStep(p, 'p' + k); if (k === 'C7') await shot(p, w, 'streak'); await play(p, k, 0); if (k === 'C2') { await waitStep(p, 'm1f'); await shot(p, w, 'fuel'); await next(p); } } await waitStep(p, 'rf'); await tap(p, '#deck'); await waitStep(p, 'm1go'); await next(p); };

try {
  /* ---------- 1. logic: the fixed deals and the recap ---------- */
  { const { ctx, p } = await mk(); await p.evaluate(PLAYER);
    const L = await p.evaluate(() => {
      const mul = s => () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
      const finish = (R, V) => { const P = allPids(R); for (let i = 0; i < 90 && !V.over; i++) { const m = tutPick(V, P); if (!m) break; if (m.t === 'play') playCard(V, P, m.id, m.ci); else if (m.t === 'refill') refillHand(V, P); else discardCard(V, m.id, P); } return scoreVoyage(V, P).total; };
      const force = (R, V, list) => { const P = allPids(R); for (const [a, k] of list) { let r; if (a === 'p') r = playCard(V, P, tid(k), Math.floor(tid(k) / 11)); else if (a === 'd') r = discardCard(V, tid(k), P); else if (a === 'r') r = refillHand(V, P); else r = playFromPile(V, P, tid(k), Math.floor(tid(k) / 11)); if (!r.ok) throw new Error('forced ' + a + k + ': ' + r.reason); } };
      const opening = { 1: [['p', 'C2'], ['p', 'C4'], ['p', 'C7'], ['p', 'C9'], ['r']], 2: [['p', 'VB'], ['p', 'V5'], ['p', 'V8'], ['d', 'V3'], ['d', 'A9'], ['r'], ['p', 'A4'], ['x', 'A9']], 3: [['p', 'C4'], ['p', 'G3'], ['p', 'V2'], ['p', 'A5']] };
      const out = {};
      for (const m of [1, 2, 3]) for (const forced of [true, false]) {
        const R = tutRun(mul(5)); R.voyage = m - 1; if (m > 1) R.patrons = ['heavycargo'];
        const V = tutDeal(R, startMission(R, mul(9)));
        const hand = V.hand.map(c => c.id).join(), want = TUT_MISSIONS[m].hand.split(' ').map(tid).join();
        if (forced) force(R, V, opening[m]);
        out[m + (forced ? 'f' : '')] = { total: finish(R, V), target: V.target, boss: V.bossId, hs: V.hs, days: V.days0, handOk: hand === want };
      }
      // recap: one crew = the whole difference; nothing is mutated
      const R = tutRun(mul(3)); R.patrons = ['heavycargo']; R.voyage = 1; const V = tutDeal(R, startMission(R, mul(4))); force(R, V, opening[2]); const res = scoreVoyage(V, allPids(R));
      const before = JSON.stringify([R, V]); const rc = crewRecap(R, V, res); const after = JSON.stringify([R, V]);
      const diff = res.total - scoreVoyage(V, []).total;
      // a mix: Launch Chief's free Booster, The Showman's copy, a credit crew
      const R2 = tutRun(mul(6)); R2.patrons = ['launchchief', 'encore', 'tightship', 'researcher']; const V2 = startMission(R2, mul(8)); finish(R2, V2); finalizeMission(V2, allPids(R2));
      const res2 = scoreVoyage(V2, allPids(R2)), b2 = JSON.stringify([R2, V2]), rc2 = crewRecap(R2, V2, res2);
      return { out, rc, diff, same: before === after, rc2, same2: b2 === JSON.stringify([R2, V2]) };
    });
    for (const [k, r] of Object.entries(L.out)) ok(r.total >= r.target && r.handOk, `mission ${k}: a sensible player clears the fixed deal ${JSON.stringify(r)}`);
    ok(L.out['1'].target === 40 && L.out['2'].target === 60 && L.out['3'].target === 85, 'targets 40 / 60 / 85');
    ok(L.out['3'].boss === 'gravity' && L.out['3'].hs === 6 && L.out['1'].days === 10 && L.out['2'].days === 14 && L.out['3'].days === 18, 'days and the Gravity Well hand');
    ok(L.rc.length === 1 && L.rc[0].pts === L.diff && L.diff > 0, 'recap: one crew = total difference ' + L.diff);
    ok(L.same && L.same2, 'recap never mutates V or R');
    ok(L.rc2.length === 4 && L.rc2[0].pts !== 0 && L.rc2[3].pts === 0 && L.rc2[3].cred === 0, 'recap: Launch Chief measured, Researcher 0 ' + JSON.stringify(L.rc2));
    await ctx.close(); }

  /* ---------- 2. first launch ---------- */
  { const { ctx, p } = await mk(360, 640); await tap(p, '[data-act="mode"]'); ok(await p.locator('#tutask').isVisible(), 'fresh device: PLAY offers the tutorial'); ok((await p.textContent('#tutasktitle')) === 'FIRST FLIGHT?', 'title of the offer');
    await p.screenshot({ path: OUT + '/tut_first_360.png' }); await p.evaluate(() => backAction()); ok(!(await p.locator('#tutask').isVisible()) && !(await ls(p, 'expeditions.tutseen.v1')), 'Back closes the offer');
    await tap(p, '[data-act="mode"]'); await tap(p, '#tutaskno'); await idle(p); ok(await p.evaluate(() => !G.run.tut) && (await ls(p, 'expeditions.tutseen.v1')) === '1' && !!(await ls(p, SAVE)), 'SKIP starts a normal run and sets the flag'); await ctx.close(); }
  for (const [key, val] of [[BEST, '5'], ['expeditions.tutseen.v1', '1'], ['expeditions.acct.v1', '{"name":"A B 01","token":"x","rev":0,"sig":"x"}']]) { const { ctx, p } = await mk(); await p.evaluate(([k, v]) => localStorage.setItem(k, v), [key, val]); await p.reload(); await tap(p, '[data-act="mode"]'); await idle(p); ok(await p.evaluate(() => !G.run.tut), 'no offer with ' + key); await ctx.close(); }

  /* ---------- 3. a full tutorial, with a real save beside it ---------- */
  { const { ctx, p } = await mk(); const real = await seedReal(p);
    await p.evaluate(() => localStorage.setItem('expeditions.acct.v1', JSON.stringify({ name: 'A B 01', token: 'x', rev: 1, sig: 'x' }))); await p.reload(); await p.waitForSelector('[data-act="tut"]'); hits = [];
    await tap(p, '[data-act="tut"]'); await waitStep(p, 'm1i'); await p.screenshot({ path: OUT + '/tut_m1_info.png' });
    await next(p); await waitStep(p, 'pC2');
    // wrong actions do nothing: tap, drag, swipe up / down, the deck, End Mission, keys
    const state = () => p.evaluate(() => JSON.stringify([G.V.hand.map(c => c.id), G.V.cols.map(c => c.length), G.V.pile.length, G.V.days]));
    const s0 = await state();
    const box = async sel => { const q = await p.locator(sel).boundingBox(); return { x: q.x + q.width / 2, y: q.y + q.height / 2 }; };
    const drag = async (a, to) => { await p.mouse.move(a.x, a.y); await p.mouse.down(); await p.mouse.move((a.x + to.x) / 2, (a.y + to.y) / 2, { steps: 4 }); await p.mouse.move(to.x, to.y, { steps: 4 }); await p.mouse.up(); await p.waitForTimeout(350); };
    const c4 = `#hand [data-cid="${await cid(p, 'C4')}"]`, c2 = `#hand [data-cid="${await cid(p, 'C2')}"]`;
    await tap(p, c4); await tap(p, '.col[data-ci="0"] .cards'); ok(await state() === s0, 'tap: another card is blocked');
    await drag(await box(c4), await box('.col[data-ci="0"] .cards')); ok(await state() === s0, 'drag: another card onto its route is blocked');
    let a = await box(c4); await drag(a, { x: a.x, y: a.y - 120 }); ok(await state() === s0, 'swipe up: blocked');
    a = await box(c2); await drag(a, { x: a.x, y: a.y + 90 }); ok(await state() === s0, 'swipe down (discard) of the named card: blocked');
    await drag(await box(c2), await box('#pilezone')); ok(await state() === s0, 'drag to the pile: blocked');
    await tap(p, '#deck'); await p.evaluate(() => { askEnd(); doUndo(); doRefill(); doDiscard(tid('C2')); doDestroy(null); }); await p.keyboard.press('Space'); await p.keyboard.press('Enter'); await p.waitForTimeout(200);
    ok(await state() === s0 && !(await p.locator('#dlg').isVisible()), 'deck, End Mission, discard: blocked');
    ok(await p.evaluate(() => [...document.querySelectorAll('#hand .card')].every(c => !c.style.transform)), 'no card left dragged');
    await p.screenshot({ path: OUT + '/tut_m1_step.png' });
    await drag(await box(c2), await box('.col[data-ci="0"] .cards')); await waitStep(p, 'm1f'); ok(true, 'the named drag works');
    // v0.15.2: the Fuel step follows the first card, with the route showing the loss
    await p.waitForTimeout(400); ok((await p.textContent('#coachtxt')) === 'Starting a route costs 25 Fuel, so Cinder is at −15. Keep adding cards to pay it off.', 'Fuel step text');
    ok((await p.textContent('.col[data-ci="0"] .fs')) === '−15' && (await p.textContent('#coachnext')) === 'NEXT' && (await clear(p)).n === 1, 'Cinder shows −15, its foot is ringed');
    await next(p); await waitStep(p, 'pC4');
    // reload at a forced step
    await resume(p); await waitStep(p, 'pC4'); ok(true, 'reload at a forced step resumes it');
    for (const [k, t] of [['C4', 'Each number must be equal to or higher than the last.'], ['C7', 'Cards you play on any combination of routes without refilling your hand build a streak. Each one scores 1 more Point than the last.'], ['C9', 'Cinder has paid off its Fuel. Keep the streak going.']]) {
      await waitStep(p, 'p' + k); await p.waitForTimeout(150); ok((await p.textContent('#coachtxt')) === t, k + ' text');
      if (k === 'C9') ok((await p.textContent('.col[data-ci="0"] .fs')) === '+8', 'Cinder has paid off: +8');
      await play(p, k, 0); }
    ok(await p.evaluate(() => /without refilling your hand build a streak\. Each one scores 1 more Point than the last\. Destroying a card also ends the streak\. Discarding doesn't\./.test(howtoHTML())), 'How to Play streak text');
    await waitStep(p, 'rf'); await tap(p, '#deck'); await waitStep(p, 'm1go'); await next(p);
    await freePlay(p); const texts = await reveal(p); ok(texts.length >= 3 && /Points/.test(texts[0]) && /Fuel/.test(texts[1]) && /target of 40/.test(texts.at(-1)), 'slow reveal captions ' + texts.join(' | '));
    await result(p); ok(await p.evaluate(() => G.run.res.win && G.run.hull === 3), 'mission 1 cleared');
    await resume(p); await result(p); ok(true, 'reload at a result');
    // Starport 1
    await tap(p, '#result [data-act="shop"]'); await waitStep(p, 's1i1');
    ok(/This is the Starport\. You'll visit it after each mission attempt/.test(await p.textContent('#coachtxt')) && await p.locator('#tdim .tring').count() === 0, 'Starport intro, no target');
    await next(p); await waitStep(p, 's1i2'); await p.waitForTimeout(300); ok((await clear(p)).n === 1, 'credits ringed');
    await tap(p, '[data-act="continue"]'); await tap(p, '.tile[data-zone="crew"]'); await tap(p, '#sheet [data-sheet="buy"]'); await p.waitForTimeout(300); ok(await p.evaluate(() => !G.run.sp.crew[0].sold && G.where === 'shop'), 'launch and buy blocked during the tour'); await p.evaluate(() => hideSheet());
    await next(p); await waitStep(p, 's1i3'); await resume(p); await waitStep(p, 's1i3'); ok(true, 'reload resumes the tour');
    await next(p); await waitStep(p, 's1i4'); ok(/up to 5/.test(await p.textContent('#coachtxt')), 'crew row'); await next(p); await waitStep(p, 's1b');
    const shop = await p.evaluate(() => [...document.querySelectorAll('#overlay .tile[data-zone="crew"], #overlay .tile[data-zone="supply"], #overlay .rrb')].length); ok(shop === 1, 'shop 1: one tile, no reroll');
    await p.screenshot({ path: OUT + '/tut_shop1.png' });
    await tap(p, '[data-act="continue"]'); ok(await step(p) === 's1b', 'launch blocked before buying');
    await resume(p); await waitStep(p, 's1b'); ok(true, 'reload in shop 1');
    await tap(p, '.tile[data-zone="crew"]'); await tap(p, '#sheet [data-sheet="buy"]'); await waitStep(p, 's1r'); await tap(p, '.tile.slot[data-i="0"]'); await tap(p, '#sheet [data-sheet="close"]'); await waitStep(p, 's1l'); await tap(p, '[data-act="continue"]');
    // mission 2
    await waitStep(p, 'pVB'); await p.screenshot({ path: OUT + '/tut_m2_step.png' });
    for (const k of ['VB', 'V5', 'V8']) { await waitStep(p, 'p' + k); await play(p, k, 2); }
    await waitStep(p, 'm2x'); await next(p); await waitStep(p, 'dV3'); await discard(p, 'V3'); await waitStep(p, 'dA9'); await discard(p, 'A9'); await waitStep(p, 'rf'); await tap(p, '#deck'); await waitStep(p, 'pA4'); await play(p, 'A4', 3);
    await waitStep(p, 'plA9'); await tap(p, `#pilezone [data-cid="${await cid(p, 'A9')}"]`); await tap(p, '.col[data-ci="3"]'); await waitStep(p, 'm2go'); await next(p);
    await freePlay(p); await result(p); await waitStep(p, 'recap'); ok(await p.locator('#recap .rc').count() === 1 && /\+\d/.test(await p.textContent('#recap')), 'recap shows Cargo Master');
    await p.screenshot({ path: OUT + '/tut_recap1.png' }); await next(p); await tap(p, '#recap .rc'); ok(/Cargo Master/.test(await p.textContent('#tipl .tb2')), 'recap icon opens its details'); await p.evaluate(() => hideTip());
    // Starport 2
    await tap(p, '#result [data-act="shop"]'); await waitStep(p, 's2i');
    ok(/^Research:/.test(await p.textContent('#coachtxt')), 'Research step'); await tap(p, '.tile[data-zone="supply"][data-i="0"]'); await tap(p, '#sheet [data-sheet="buy"]'); ok(await p.evaluate(() => !G.run.sp.supply[0].sold), 'buy blocked during the Research step'); await p.evaluate(() => hideSheet());
    await next(p); await waitStep(p, 's2a');
    ok(await p.evaluate(() => document.querySelectorAll('#overlay .tile[data-zone="supply"]').length === 2 && !document.querySelector('#overlay .tile[data-zone="crew"], #overlay .rrb')), 'shop 2: two tiles, no reroll');
    await p.screenshot({ path: OUT + '/tut_shop2.png' });
    await tap(p, '.tile[data-zone="supply"][data-i="0"]'); await tap(p, '#sheet [data-sheet="buy"]'); await waitStep(p, 's2p');
    ok(await p.evaluate(() => G.run.pack.opts.join() === '2,1'), 'fixed Survey: Verdant and Glacia');
    await resume(p); await waitStep(p, 's2p'); ok(true, 'reload in shop 2 with the Survey open');
    await tap(p, '[data-act="packpick"][data-id="2"]'); await waitStep(p, 's2b'); await tap(p, '.tile[data-zone="supply"][data-i="1"]'); await tap(p, '#sheet [data-sheet="buy"]'); await waitStep(p, 's2t');
    ok(await p.evaluate(() => G.run.pack.opts.join() === 'overcharged,gilded,beacon,echo'), 'fixed Tech Crate');
    await tap(p, '[data-act="packpick"][data-id="gilded"]'); await waitStep(p, 's2c'); ok(await p.evaluate(() => G.run.pack.cards.join() === TUT_TECH_CARDS.map(tid).join()), 'card choices are early mission 3 cards');
    await resume(p); await waitStep(p, 's2c'); await tap(p, '[data-act="packcard"]'); await waitStep(p, 's2l'); await tap(p, '[data-act="continue"]');
    // mission 3
    await waitStep(p, 'm3i'); ok(await p.evaluate(() => G.V.hand.length === 6 && G.V.bossId === 'gravity'), 'Gravity Well, 6 cards'); await p.screenshot({ path: OUT + '/tut_m3_step.png' }); await next(p);
    for (const [k, ci] of [['C4', 0], ['G3', 1], ['V2', 2], ['A5', 3]]) { await waitStep(p, 'p' + k); await play(p, k, ci); }
    await waitStep(p, 'm3r'); ok(/A full row! That's a card on all 4 routes\. The numbers don't need to match\. From the 4th full row on, each one gives every route \+4 Points\./.test(await p.textContent('#coachtxt')), 'full row step'); await next(p); await waitStep(p, 'm3d'); ok((await p.textContent('#coachtxt')) === 'Or go deep: 7 cards on one route gives it +15 Points.', 'deep step'); await next(p); await waitStep(p, 'm3go'); await next(p);
    await freePlay(p); await result(p); ok(await p.evaluate(() => G.run.res.win), 'mission 3 cleared');
    await tap(p, '#result [data-act="shop"]'); await p.waitForSelector('[data-act="takedisc"]');
    ok(await p.evaluate(() => [...document.querySelectorAll('[data-act="takedisc"]')].map(e => e.dataset.id).join() === 'longvoyage,deeppockets,berth' && !document.querySelector('[data-act="takediscalt"]') && /Discoveries change the rules/.test(document.querySelector('#overlay').textContent)), 'fixed hazard reward');
    await p.screenshot({ path: OUT + '/tut_reward.png' });
    await tap(p, '[data-act="takedisc"]'); await p.waitForSelector('[data-act="tutkeep"]'); await p.screenshot({ path: OUT + '/tut_done.png' });
    await resume(p); await p.waitForSelector('[data-act="tutkeep"]'); ok(true, 'reload on TUTORIAL COMPLETE');
    ok((await ls(p, SAVE)) === real, 'real save byte-identical after a full tutorial');
    await tap(p, '[data-act="tutkeep"]'); await p.waitForSelector('[data-act="continue"]'); ok(await p.evaluate(() => G.run.tut.off && G.run.sp.crew.length > 1 && !document.querySelector('.tutbar button:not(#tbar button)')), 'KEEP FLYING: a normal Starport, no coach');
    await tap(p, '[data-act="continue"]'); await idle(p); ok(await p.evaluate(() => G.V.n === 4 && G.V.hand.length === G.V.hs && !tutStep() && !document.querySelector('#coach.on') && !document.querySelector('#tbar.on')), 'into mission 4');
    // a tutorial loss: hull costs as usual, only the tutorial save goes
    await p.evaluate(() => { G.run.hull = 1; askEnd(); }); await tap(p, '#dlgyes'); await result(p); ok(await p.evaluate(() => G.run.res.over), 'run lost after KEEP FLYING'); await tap(p, '#result [data-act="gameover"]');
    ok(!(await ls(p, TUT)) && (await ls(p, SAVE)) === real, 'loss: tutorial save deleted, real save byte-identical');
    ok((await ls(p, BEST)) === '7', 'best score unchanged');
    const bad = hits.filter(h => /\/api\/(scores|infinite|runlog)/.test(h) || (/^(PUT|POST|DELETE) \/api\/run/.test(h)));
    ok(bad.length === 0, 'no score, run log or cloud upload requests: ' + bad.join(', ')); ok(!(await ls(p, 'expeditions.scores.v1')) || (await ls(p, 'expeditions.scores.v1')) === '[]', 'no queued scores'); ok(!(await ls(p, 'expeditions.runlogs.v1')), 'no queued run logs');
    await ctx.close(); }

  /* ---------- 4. miss, try again, Back, skip ---------- */
  { const { ctx, p } = await mk(360, 640); const real = await seedReal(p); await tap(p, '[data-act="tut"]'); await m1Open(p);
    const gold = await p.evaluate(() => G.run.gold);
    await p.evaluate(() => askEnd()); await tap(p, '#dlgyes'); await reveal(p); await result(p);
    ok(/SO CLOSE/.test(await p.textContent('#result')) && /No hull lost/.test(await p.textContent('#result')), 'SO CLOSE panel'); ok(await p.evaluate(g => G.run.hull === 3 && G.run.gold === g && !G.run.log.voyages.length, gold), 'no hull, credits or settle');
    await resume(p); await result(p); ok(/SO CLOSE/.test(await p.textContent('#result')), 'reload on SO CLOSE');
    await tap(p, '[data-act="tutretry"]'); await waitStep(p, 'pC2');
    ok((await p.textContent('#coachtxt')) === 'Play Cinder 2.' && await p.evaluate(() => G.run.tut.retry === 1), 'TRY AGAIN: short step, no intro');
    ok(await p.evaluate(() => G.V.n === 1 && G.V.attempt === 1 && G.run.hull === 3 && G.V.hand.map(c => c.id).sort((a, b) => a - b).join() === TUT_MISSIONS[1].hand.split(' ').map(tid).sort((a, b) => a - b).join()), 'TRY AGAIN: same mission, same deal, hull 3');
    await p.evaluate(() => backAction()); await p.waitForSelector('#overlay.ttl'); ok((await p.textContent('[data-act="tut"]')) === 'CONTINUE TUTORIAL', 'Back leaves for the title, the tutorial stays');
    await tap(p, '[data-act="tut"]'); await tap(p, '#tutaskno'); await waitStep(p, 'm1i'); ok(true, 'START OVER');
    await tap(p, '#tbar [data-tutskip]'); ok(await p.locator('#dlg').isVisible(), 'skip asks first'); await tap(p, '#dlgyes'); await p.waitForSelector('#overlay.ttl');
    ok(!(await ls(p, TUT)) && (await ls(p, SAVE)) === real && (await ls(p, BEST)) === '7', 'skip: only the tutorial save goes');
    await tap(p, '[data-act="loadsave"]'); await idle(p); ok(await p.evaluate(() => !G.run.tut), 'the real CONTINUE still works'); await ctx.close(); }

  /* ---------- 4b. the Starport tour fits small screens; an old save that already bought Cargo Master skips it ---------- */
  for (const [w, h] of [[390, 844], [360, 640]]) { const { ctx, p } = await mk(w, h); await tap(p, '[data-act="mode"]'); await tap(p, '#tutaskgo'); await waitStep(p, 'm1i');
    await p.evaluate(() => { G.V.over = true; G.run.voyage = 1; hideScreen(); enterShop(); });
    for (const k of TOUR1) { await waitStep(p, k); await p.waitForTimeout(500); const c = await clear(p); ok(c.bubble && c.on && !c.over, `${k} at ${w}x${h}: ${JSON.stringify(c)}`); await p.screenshot({ path: OUT + '/tour_' + k + '_' + w + '.png' }); await next(p); }
    await waitStep(p, 's1b'); await p.evaluate(() => { G.run.voyage = 2; G.run.tut.ack = {}; enterShop(); }); await waitStep(p, 's2i'); await p.waitForTimeout(500); { const c = await clear(p); ok(c.n === 1 && c.bubble && c.on && !c.over, `s2i at ${w}x${h}: ${JSON.stringify(c)}`); } await p.screenshot({ path: OUT + '/tour_s2i_' + w + '.png' });
    await p.evaluate(() => { G.run.voyage = 1; G.run.tut.ack = {}; enterShop(); G.run.sp.crew[0].sold = true; G.run.patrons = ['heavycargo']; showShop(); }); await waitStep(p, 's1r'); ok(true, 'bought already: no tour'); await ctx.close(); }

  /* ---------- 4c. nothing fits (free play, missions 1-3) ---------- */
  for (const [w, h] of [[390, 844], [360, 640]]) { const { ctx, p } = await mk(w, h); await tap(p, '[data-act="mode"]'); await tap(p, '#tutaskgo'); await m1Open(p);
    // the reported board: Cinder 2 4 7 9 10, Glacia 3 5 6 8, a hand of green and yellow, 1 day left
    const sam = (o = {}) => p.evaluate(o => { const V = G.V; let id = 80000; const mk = (c, v) => ({ id: id++, c, v, w: false, ups: [], hist: [] });
      V.cols = [[2, 4, 7, 9, 10].map(v => mk(0, v)), [3, 5, 6, 8].map(v => mk(1, v)), [], []]; V.hand = [[2, 2], [2, 3], [2, 6], [2, 9], [3, 2], [3, 5], [3, 8]].slice(0, o.hand || 7).map(x => mk(x[0], x[1])); V.pile = [mk(0, 3), mk(1, 2), mk(2, 4)];
      if (o.none) { V.hand = [[0, 2], [0, 3], [0, 6], [1, 2], [1, 3], [1, 5], [0, 8]].slice(0, o.hand || 7).map(x => mk(x[0], x[1])); V.pile = [mk(0, 3), mk(1, 2)]; }
      V.days = o.days || 1; V.free = o.free || 0; V.phase = G.phase = 'play'; V.over = false; V.undo = null; G.busy = false; clearSel(); render(); }, o);
    const tip = async (k, re, rings) => { await p.waitForFunction(k => tutCur() && tutCur().key === k && document.querySelector('#coach.on'), k, { timeout: 8000 }); await p.waitForTimeout(250); const t = await p.textContent('#coachtxt'); ok(re.test(t) && !/score|target|total/i.test(t) && (await p.textContent('#coachnext')) === 'GOT IT', k + ': ' + t); const c = await clear(p); ok(c.n === rings && c.bubble && c.on && !c.over, k + ' rings ' + JSON.stringify(c)); ok(await p.evaluate(() => { const b = document.querySelector('#coach').getBoundingClientRect(); return [...document.querySelectorAll('#hand .card, #deck, #pilezone .card')].every(e => { const r = e.getBoundingClientRect(); return !r.width || Math.min(r.right, b.right) - Math.max(r.left, b.left) <= 1 || Math.min(r.bottom, b.bottom) - Math.max(r.top, b.top) <= 1; }); }), k + ': the tip leaves the hand, deck and pile free');
      ok(await p.evaluate(() => { const b = document.querySelector('#coach').getBoundingClientRect(), f = document.querySelector('.col .foot').getBoundingClientRect().top; return b.bottom <= f && f - b.bottom < 20 && document.querySelector('#endm').classList.contains('tutglow') === (G.V.days < 3); }), k + ': v0.15.3 the tip sits just above the route totals, End Mission lit under 3 days'); };
    const none = () => p.waitForTimeout(350).then(() => p.evaluate(() => !tutStuckTip()));
    await sam(); await tip('stuck3', /^You could start Verdant, but there aren't enough days left to pay off its Fuel\. Tap END MISSION to finish early\. Unused days cost nothing\.$/, 1);
    ok(await p.evaluate(() => document.querySelector('#endm').classList.contains('tutglow') && getComputedStyle(document.querySelector('#endm')).backgroundColor === 'rgb(255, 211, 90)'), 'End Mission lit while ringed');
    await p.screenshot({ path: OUT + '/stuck3_' + w + '.png' });
    // it goes when the situation changes, and never comes back
    await sam({ days: 9, hand: 7 }); ok(await none() && await p.evaluate(() => !/Nothing/.test(document.querySelector('#coach.on')?.textContent || '') && !document.querySelector('#endm.tutglow')), 'a payable new route: no tip');
    await sam({ days: 2 }); ok(await none(), 'once per mission');
    await p.evaluate(() => { G.run.tut.tips = {}; }); await sam({ hand: 6 }); await tip('stuck1', /^You could start Verdant, but a new route needs about 3 cards to pay off its Fuel\. Tap the deck to refill for free and look for a better play\. With 1 day left, you can also tap END MISSION to finish early\.$/, 2); await p.screenshot({ path: OUT + '/v152_stuck_' + w + '.png' });
    await next(p); ok(await none(), 'GOT IT dismisses tip 1');
    await sam({ free: 2 }); await tip('stuck2', /^You could start Verdant, but .* Or discard a card you don't need for free, then tap the deck for a new one\. With 1 day left, you can also tap END MISSION to finish early\.$/, 3); await p.screenshot({ path: OUT + '/stuck2_' + w + '.png' });
    // nothing anywhere (no started route fits, no new route either)
    for (const [o, k, re, rings] of [[{ hand: 6 }, 'stuck1', /^Nothing here fits your routes\. Tap the deck to refill your hand for free\. With 1 day left, you can also tap END MISSION to finish early\.$/, 2], [{ free: 2 }, 'stuck2', /^Nothing fits your routes\. Discard a card .* first 3 each mission are free.*END MISSION to finish early\.$/, 3], [{}, 'stuck3', /^Nothing fits\. Tap END MISSION to finish early\. Unused days cost nothing\.$/, 1]]) { await p.evaluate(() => { G.run.tut.tips = {}; }); await sam(Object.assign({ none: 1 }, o)); await tip(k, re, rings); }
    // the reported bug: Aurum 2 and 4 in hand, Aurum not started, 3 days left
    await p.evaluate(() => { G.run.tut.tips = {}; }); await sam({ none: 1, hand: 4, days: 3 }); await p.evaluate(() => { let id = 82000; const mk = v => ({ id: id++, c: 3, v, w: false, ups: [], hist: [] }); G.V.hand.push(mk(2), mk(4)); render(); });
    await tip('stuck1', /^You could start Aurum, but a new route needs about 3 cards/, 1); ok(!/Nothing/.test(await p.textContent('#coachtxt')), 'never says nothing fits when Aurum can start');
    await p.evaluate(() => { G.run.tut.tips = {}; }); await sam({ free: 2 });
    // never blocks input: discard with the tip up
    await discard(p, 'C2').catch(() => {}); await p.evaluate(() => doDiscard(G.V.hand[0].id)); await idle(p); ok(await p.evaluate(() => G.V.free === 1 && G.V.hand.length === 6), 'the tip never blocks input');
    // a playable pile top on a started route = not stuck
    await p.evaluate(() => { G.run.tut.tips = {}; }); await sam(); await p.evaluate(() => { G.V.pile.push({ id: 80999, c: 1, v: 9, w: false, ups: [], hist: [] }); render(); }); ok(await none(), 'a playable pile card: not stuck');
    // the dialog for a late route says there are other ways out
    await sam(); await p.evaluate(() => { G.run.tut.tips = {}; doPlay(G.V.hand[0].id, 2); }); ok(/You can also discard, or tap END MISSION to finish early\./.test(await p.textContent('#dlgtxt')), 'route tip text');
    // v0.15.3: END MISSION shows bright through a hole in the dimming, and tapping it asks to end the mission
    ok(await p.evaluate(() => { const e = document.querySelector('#endm').getBoundingClientRect(), h = document.querySelector('#dlgspot').getBoundingClientRect(), c = getComputedStyle(document.querySelector('#endm')); return e.width > 0 && h.left <= e.left && h.top <= e.top && h.right >= e.right && h.bottom >= e.bottom && c.backgroundColor === 'rgb(255, 211, 90)' && getComputedStyle(document.querySelector('#dlg')).backgroundColor === 'rgba(0, 0, 0, 0)'; }), 'End Mission stays visible and lit behind the popup');
    await p.waitForTimeout(350); await p.screenshot({ path: OUT + '/spot_' + w + '.png' });
    await tap(p, '#dlgspot'); ok(/^End the mission now\?/.test(await p.textContent('#dlgtxt')) && await p.evaluate(() => !document.querySelector('#dlg.spot') && !document.querySelector('#endm.dlgglow')), 'the lit button opens the End Mission confirm, no spotlight left'); await tap(p, '#dlgno');
    // retry keeps the tips seen
    ok(await p.evaluate(() => { G.run.tut.tips = { '1:stuck3': -1, '1:stuck1': 'x', '2:stuck3': -1 }; G.run.res = { tutMiss: true }; tutRetry(); return Object.keys(G.run.tut.tips).join() + '|' + G.run.tut.retry; }) === '1:stuck3,1:stuck1,2:stuck3|1', 'TRY AGAIN keeps one-time tips and marks the retry'); await ctx.close(); }

  /* ---------- 4d. a buried pile card never looks more playable than the top card ---------- */
  { const { ctx, p } = await mk(); await tap(p, '[data-act="mode"]'); await tap(p, '#tutaskgo'); await m1Open(p);
    const bright = () => p.evaluate(() => [...document.querySelectorAll('#pilezone .card')].map(e => { const m = /brightness\(([\d.]+)\)/.exec(getComputedStyle(e).filter); return { pz: e.dataset.pz, b: m ? +m[1] : 1, can: e.classList.contains('can'), stk: e.classList.contains('stk') }; }));
    const set = (top, n = 4, tz = false) => p.evaluate(([top, n, tz]) => { let id = 81000; const mk = (c, v, ups = []) => ({ id: id++, c, v, w: false, ups, hist: [] }); G.V.cols = [[mk(0, 7)], [], [], []]; G.V.pile = Array.from({ length: n }, (_, i) => mk(0, i === 0 && tz ? 9 : 2, i === 0 && tz ? ['tractor'] : [])).concat(mk(0, top)); G.busy = false; clearSel(); render(); }, [top, n, tz]);
    await set(3); await p.waitForTimeout(300); let r = await bright(); const top = a => a.find(x => x.pz === 'play' && x === a.at(-1)); ok(r.length === 5 && !top(r).can && top(r).b < 1 && r.slice(0, -1).every(x => x.b < 1 && x.b <= top(r).b), 'dead top: buried dimmer ' + JSON.stringify(r));
    await p.screenshot({ path: OUT + '/pile_dead.png' });
    await set(9); await p.waitForTimeout(300); r = await bright(); ok(top(r).can && top(r).b === 1 && r.slice(0, -1).every(x => x.b < .6), 'playable top bright, buried dimmed ' + JSON.stringify(r));
    await set(3, 4, true); await p.waitForTimeout(300); r = await bright(); ok(r[0].b === 1 && r.slice(1).every(x => x.b < 1), 'a playable Recyclable stays bright ' + JSON.stringify(r));
    await set(3, 40); await p.waitForTimeout(300); r = await bright(); ok(r.some(x => x.stk) && r.filter(x => x.stk).every(x => x.b < .6), 'the collapsed stack is dimmed ' + JSON.stringify(r)); await ctx.close(); }

  /* ---------- 4e. v0.15.2: a retried mission: short opening, then suggested plays ---------- */
  const miss = async p => { await p.evaluate(() => askEnd()); await tap(p, '#dlgyes'); if (await p.evaluate(() => G.V.n === 1 && G.run.tut.retry !== 1)) await reveal(p); await result(p); await tap(p, '[data-act="tutretry"]'); await idle(p); };
  const sug = p => p.waitForFunction(() => !G.busy && !G.fly.size && !tutStep() && tutCur() && tutCur().hint && document.querySelector('#coach.on.hint') && document.querySelector('#coachtxt').textContent === tutCur().text, null, { timeout: 30000 }).then(() => p.evaluate(() => { const s = tutCur(); return { text: s.text, move: s.move }; }));
  // the bubble never covers the hand, the deck, the pile or a card that can be played
  const free = p => p.evaluate(() => { const c = document.querySelector('#coach').getBoundingClientRect(), hit = e => { const r = e.getBoundingClientRect(); return r.width && Math.min(r.right, c.right) - Math.max(r.left, c.left) > 1 && Math.min(r.bottom, c.bottom) - Math.max(r.top, c.top) > 1; };
    const bad = [...document.querySelectorAll('#hand .card, #deck, #pilezone .card, #endm.tutglow')].filter(hit).map(e => e.id || e.className); return { bad, pe: getComputedStyle(document.querySelector('#coach')).pointerEvents, btn: getComputedStyle(document.querySelector('#coachnext')).display, dim: !!document.querySelector('#tdim mask'), rings: document.querySelectorAll('#tdim .tring').length, on: c.top >= 0 && c.bottom <= innerHeight && c.left >= 0 && c.right <= innerWidth, h: Math.round(c.height) }; });
  const doMove = (p, m) => p.evaluate(m => { if (m.t === 'play') doPlay(m.id, m.ci); else if (m.t === 'pile') doPilePlay(m.id, m.ci); else if (m.t === 'refill') doRefill(); else if (m.t === 'discard') doDiscard(m.id); else askEnd(); return document.querySelector('#dlg').style.display === 'flex' ? document.querySelector('#dlgtxt').textContent : ''; }, m);
  const follow = async (p, w, seen) => { for (let i = 0; i < 90; i++) {
      if (await p.evaluate(() => G.V.over || G.scoring || G.phase === 'result')) return;
      const s = await sug(p); await p.waitForTimeout(160); const f = await free(p); ok(!f.bad.length && f.pe === 'none' && f.btn === 'none' && !f.dim && f.rings >= 1 && f.on && f.h <= 80, `suggestion "${s.text}" at ${w}: ${JSON.stringify(f)}`);
      if (!seen[s.move.t]) { seen[s.move.t] = 1; await p.screenshot({ path: OUT + '/v152_sug_' + s.move.t + '_' + w + '.png' }); }
      const dlg = await doMove(p, s.move); if (s.move.t === 'end') { ok(/End the mission now/.test(dlg), 'end confirm'); await tap(p, '#dlgyes'); return; } ok(!dlg, 'following "' + s.text + '" opens no tip dialog: ' + dlg); await p.waitForTimeout(120); } };
  const retryOpen = async (p, m) => { const list = { 1: [['pC2', 'Play Cinder 2.'], ['pC4', 'Play Cinder 4.'], ['pC7', 'Play Cinder 7.'], ['pC9', 'Play Cinder 9.'], ['rf', 'Refill your hand.']],
      2: [['pVB', 'Play the Verdant Booster.'], ['pV5', 'Play Verdant 5.'], ['pV8', 'Play Verdant 8.'], ['dV3', 'Discard Verdant 3.'], ['dA9', 'Discard Aurum 9.'], ['rf', 'Refill your hand.'], ['pA4', 'Play Aurum 4.'], ['plA9', 'Play Aurum 9 from the pile.']],
      3: [['pC4', 'Play Cinder 4.'], ['pG3', 'Play Glacia 3.'], ['pV2', 'Play Verdant 2.'], ['pA5', 'Play Aurum 5.']] }[m];
    for (const [key, text] of list) { await waitStep(p, key); await p.waitForTimeout(150); ok((await p.textContent('#coachtxt')) === text && !(await p.locator('#coachnext').isVisible()), 'retry step ' + key + ': ' + text);
      const k = key.replace(/^(pl|p|d)/, '');
      if (key === 'rf') await tap(p, '#deck'); else if (key.startsWith('pl')) { await tap(p, `#pilezone [data-cid="${await cid(p, k)}"]`); await tap(p, '.col[data-ci="3"]'); } else if (key.startsWith('d')) await discard(p, k); else await play(p, k, await p.evaluate(k => Math.floor(tid(k) / 11), k)); } };
  for (const [w, h] of [[390, 844], [360, 640]]) { const { ctx, p } = await mk(w, h); await tap(p, '[data-act="mode"]'); await tap(p, '#tutaskgo'); await m1Open(p, w);
    await p.waitForTimeout(500); ok(await p.evaluate(() => !tutSuggest() && !document.querySelector('#coach.on')), 'first attempt: no suggestions');
    const seen = {};
    await miss(p); await retryOpen(p, 1); let s = await sug(p); ok(s.move.t === 'play' && s.text === 'Play Cinder 10: it climbs Cinder.', 'first suggestion: ' + s.text); await p.screenshot({ path: OUT + '/v152_sug_play_' + w + '.png' }); seen.play = 1;
    // ignoring it is fine
    const days = await p.evaluate(() => G.V.days); await discard(p, 'G3'); await idle(p); ok(await p.evaluate(d => G.V.pile.length === 1 && G.V.days === d, days), 'a suggestion can be ignored');
    const s2 = await sug(p); ok(await p.evaluate(() => !tutStep()), 'recomputed: ' + s2.text);
    // a card being dragged hides it
    const bx = await p.locator('#hand .card').first().boundingBox(); await p.mouse.move(bx.x + bx.width / 2, bx.y + bx.height / 2); await p.mouse.down(); await p.mouse.move(bx.x + bx.width / 2, bx.y - 60, { steps: 5 }); await p.waitForTimeout(300); ok(await p.evaluate(() => !document.querySelector('#coach.on')), 'hidden while dragging'); await p.mouse.move(bx.x + bx.width / 2, bx.y + bx.height / 2, { steps: 5 }); await p.mouse.up(); await sug(p);
    // a dialog hides it; a save keeps retry mode
    await p.evaluate(() => askEnd()); await p.waitForTimeout(300); ok(await p.evaluate(() => !document.querySelector('#coach.on')), 'hidden behind a dialog'); await tap(p, '#dlgno');
    await resume(p); await idle(p); await sug(p); ok(await p.evaluate(() => G.run.tut.retry === 1 && G.V.n === 1), 'resume keeps retry mode');
    // the whole retry, following every suggestion: mission 1 is cleared, with the normal reveal
    await miss(p); await retryOpen(p, 1); await follow(p, w, seen); await p.waitForFunction(() => G.phase === 'result' && !G.busy, null, { timeout: 90000 }); ok(await p.evaluate(() => G.run.res.win && !G.tutRev), 'retry 1: cleared, no captioned reveal');
    ok(seen.refill, 'a refill was suggested');
    // mission 2
    await p.evaluate(() => { G.run.patrons = ['heavycargo']; G.run.voyage = 1; G.run.res = null; nextVoyage(); }); await waitStep(p, 'pVB'); ok(await p.evaluate(() => G.run.tut.retry === 1), 'mission 2 is a first attempt');
    ok(/This is a Booster/.test(await p.textContent('#coachtxt')), 'mission 2 first attempt: full text'); await p.evaluate(() => { G.run.res = { tutMiss: true }; tutRetry(); }); await idle(p); await retryOpen(p, 2); await follow(p, w, seen); await result(p); ok(await p.evaluate(() => G.run.res.win), 'retry 2: cleared');
    // mission 3
    await p.evaluate(() => { G.run.voyage = 2; G.run.res = null; nextVoyage(); }); await waitStep(p, 'm3i'); await p.evaluate(() => { G.run.res = { tutMiss: true }; tutRetry(); }); await idle(p); await retryOpen(p, 3); await follow(p, w, seen); await result(p); ok(await p.evaluate(() => G.run.res.win), 'retry 3: cleared');
    await ctx.close(); }

  /* ---------- 4f. suggestions at the logic level: every Starport 2 pick clears, every suggestion is legal and pure ---------- */
  { const { ctx, p } = await mk();
    const L = await p.evaluate(() => {
      const mul = s => () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
      const act = (V, P, m) => m.t === 'play' ? playCard(V, P, m.id, m.ci) : m.t === 'pile' ? playFromPile(V, P, m.id, m.ci) : m.t === 'refill' ? refillHand(V, P) : m.t === 'discard' ? discardCard(V, m.id, P) : m.t === 'destroy' ? destroyTop(V, P) : endMissionEarly(V, P);
      const open = { 1: 'pC2 pC4 pC7 pC9 r', 2: 'pVB pV5 pV8 dV3 dA9 r pA4 xA9', 3: 'pC4 pG3 pV2' };
      const deal = (m, planet, tech, card, seed) => { const R = tutRun(mul(5)); if (m > 1) R.patrons = ['heavycargo'];
        if (m === 3) { R.voyage = 2; tutEnterShop(R); buyTile(R, 'supply', 0); tutPackFix(R); packPick(R, planet); buyTile(R, 'supply', 1); tutPackFix(R); packPick(R, tech); if (!packApply(R, tid(card), true).ok) throw new Error('tech ' + tech + card); }
        R.voyage = m - 1; const V = tutDeal(R, startMission(R, mul(seed || 9))), P = allPids(R);
        for (const s of open[m].split(' ')) { const id = s.length > 1 ? tid(s.slice(1)) : 0, t = { p: 'play', d: 'discard', r: 'refill', x: 'pile' }[s[0]]; if (!act(V, P, { t, id, ci: Math.floor(id / 11) }).ok) throw new Error('forced ' + s); }
        return { R, V, P }; };
      // a suggestion must also never walk into one of the confirm tips
      const tip = (V, m) => { if (m.t !== 'play' && m.t !== 'pile') return false; const c = V.hand.concat(V.pile).find(x => x.id === m.id), col = V.cols[m.ci]; return (c.w && (V.days <= 2 || col.filter(x => !x.w).length >= 3)) || (!isStarted(col) && V.days < 3); };
      let states = 0; const bad = [];
      const check = (R, V, P) => { const before = JSON.stringify([R, V]), a = tutMove(V, P), b2 = tutMove(V, P); states++;
        if (JSON.stringify([R, V]) !== before) bad.push('mutated'); if (JSON.stringify(a) !== JSON.stringify(b2)) bad.push('not deterministic');
        const V2 = jclone(V); V2.draw.reverse(); if (JSON.stringify(tutMove(V2, P)) !== JSON.stringify(a)) bad.push('reads the deck order');
        if (!a) { bad.push('no suggestion'); return a; } const r = act(jclone(V), P, a); if (!r.ok) bad.push('illegal ' + a.text + ' ' + r.reason); if (tip(V, a)) bad.push('tip ' + a.text); return a; };
      const follow = x => { for (let i = 0; i < 90 && !x.V.over; i++) { const m = check(x.R, x.V, x.P); if (!m || !act(x.V, x.P, m).ok) break; } return scoreVoyage(x.V, x.P).total; };
      const out = []; out.push({ m: 1, total: follow(deal(1)), target: 40 }); out.push({ m: 2, total: follow(deal(2)), target: 60 });
      for (const pl of TUT_PLANETS) for (const t of TUT_TECH) for (const c of TUT_TECH_CARDS) out.push({ m: 3, pl, t, c, total: follow(deal(3, pl, t, c)), target: 85 });
      // random play (ignoring the suggestions): every state still gets a legal one
      const rnd = mul(123); const before = states;
      for (let g = 0; g < 60; g++) { const m = 1 + g % 3, x = deal(m, 2, 'echo', 'G5', 11 + g);
        for (let i = 0; i < 60 && !x.V.over; i++) { check(x.R, x.V, x.P); const V = x.V, P = x.P, opts = [];
          for (const c of V.hand) { for (const ci of legalCols(V, P, c)) opts.push({ t: 'play', id: c.id, ci }); opts.push({ t: 'discard', id: c.id }); }
          for (const c of pileReach(V, P)) for (const ci of legalCols(V, P, c)) opts.push({ t: 'pile', id: c.id, ci });
          if (canRefill(V)) opts.push({ t: 'refill' }, { t: 'refill' }, { t: 'refill' }); if (V.pile.length) opts.push({ t: 'destroy' });
          act(V, P, opts[Math.floor(rnd() * opts.length)]); } }
      return { out, states, random: states - before, bad: [...new Set(bad)].slice(0, 8) };
    });
    const miss3 = L.out.filter(r => r.total < r.target); ok(L.out.length === 42 && !miss3.length, 'following suggestions clears all 3 missions with every Starport 2 pick: ' + JSON.stringify(miss3));
    ok(L.random >= 200 && !L.bad.length, `every suggestion legal and pure (${L.random} random states): ` + L.bad.join(' | '));
    console.log('suggestions: m1 ' + L.out[0].total + '/40, m2 ' + L.out[1].total + '/60, m3 ' + Math.min(...L.out.slice(2).map(r => r.total)) + '..' + Math.max(...L.out.slice(2).map(r => r.total)) + '/85 over 40 picks; ' + L.random + ' random states');
    await ctx.close(); }

  /* ---------- 5. free-play tips; the planet note and The Terraformer ---------- */
  { const { ctx, p } = await mk(); await tap(p, '[data-act="mode"]'); await tap(p, '#tutaskgo'); await m1Open(p);
    await p.evaluate(() => { G.V.days = 2; render(); doPlay(tid('G3'), 1); }); ok(/A new route needs 3 cards.*2 days left\..*discard, or tap END MISSION to finish early/.test(await p.textContent('#dlgtxt')), 'tip: late new route'); await tap(p, '#dlgno'); ok(await p.evaluate(() => G.V.days === 2 && !G.V.cols[1].length), 'CANCEL: nothing played');
    await p.evaluate(() => doPlay(tid('G3'), 1)); await idle(p); ok(await p.evaluate(() => G.V.cols[1].length === 1), 'the tip shows once');
    await p.evaluate(() => { const V = G.V; V.days = 6; V.hand = [{ id: tid('CB'), c: 0, w: true, v: 0, ups: [], hist: [] }]; render(); doPlay(tid('CB'), 0); }); ok(/Boosters only help/.test(await p.textContent('#dlgtxt')), 'tip: late Booster'); await tap(p, '#dlgno');
    await p.evaluate(() => { G.V.hand = [{ id: tid('C3'), c: 0, w: false, v: 3, ups: [], hist: [] }]; render(); }); await p.waitForTimeout(300); ok(await p.evaluate(() => document.querySelector('#deck').classList.contains('tutglow')), 'no playable card: the deck glows');
    await p.evaluate(() => { showStart(); G.run = newRun(Math.random, 'turbo'); G.dead = false; G.active = true; G.run.patrons = ['terraformer']; G.run.gold = 50; G.run.cs = { terraformer: 2 }; hideScreen(); enterShop(); G.run.sp.crew[3] = { k: 'up', kind: 'planet', planet: 0, sale: false, sold: false, base: 7, price: 7 }; showShop(); });
    await p.evaluate(() => doBuyTile('crew', 3, document.querySelector('.tile[data-zone="crew"][data-i="3"]'))); await p.waitForSelector('[data-act="packpick"]');
    ok(await p.evaluate(() => getComputedStyle(document.querySelector('#toastl')).display === 'none' && /is now Lv 1/.test(document.querySelector('#overlay .tnote').textContent)), 'the planet note moves under the Terraformer title'); await ctx.close(); }

  ok(errs.length === 0, 'no page errors: ' + errs.join(' | '));
  console.log('tutorial tests passed: ' + n);
} catch (e) { console.log('FAIL tutorial_test after ' + n + ' checks: ' + e.message.slice(0, 900) + (errs.length ? ' | page: ' + errs.join(' | ') : '')); process.exitCode = 1; }
await b.close(); srv.close();
