// node tools/ui_test.mjs   quick in-browser checks for game screens (same setup as browser_test.mjs: playwright-core + gsap in /tmp/pw, /usr/bin/google-chrome). Screenshots go to SHOTS (default /home/claude/shots).
import fs from 'node:fs'; import path from 'node:path'; import http from 'node:http'; import assert from 'node:assert'; import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url)), PW = process.env.PW_DIR || '/tmp/pw', OUT = process.env.SHOTS || '/home/claude/shots';
const { chromium } = createRequire(PW + '/')('playwright-core'); fs.mkdirSync(OUT, { recursive: true });
const HTML = fs.readFileSync(process.env.EXPEDITIONS_HTML || path.join(here, '..', 'index.html'), 'utf8'), GSAP = fs.readFileSync(PW + '/node_modules/gsap/dist/gsap.min.js', 'utf8');
const srv = http.createServer((q, r) => { if (q.url.startsWith('/api/')) { r.writeHead(503); r.end('{}'); } else { r.writeHead(200, { 'Content-Type': 'text/html' }); r.end(HTML); } }); await new Promise(r => srv.listen(0, '127.0.0.1', r));
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
const ctx = await b.newContext({ viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true });
await ctx.route('**/cdnjs.cloudflare.com/**', r => r.fulfill({ contentType: 'application/javascript', body: GSAP })); await ctx.route('**/fonts.googleapis.com/**', r => r.abort());
const p = await ctx.newPage(), errs = []; p.on('pageerror', e => errs.push(e.message)); let n = 0; const ok = (c, m) => { n++; assert(c, m); };
try {
  await p.goto('http://localhost:' + srv.address().port); await p.click('[data-act="mode"]'); await p.waitForFunction(() => G.V && G.active && !G.busy, null, { timeout: 20000 });
  // music: one fixed level through a streak, a Warp spike and scoring
  const m = await p.evaluate(async () => {
    G.music = true; G.gesture = true; ac(); await AC.resume(); if (!M) musicStart(); const seen = new Set(), an = AC.createAnalyser(); an.fftSize = 32768; MUSBUS.connect(an);
    const rms = [], buf = new Float32Array(an.fftSize); G.V.tb.streak = 6; G.scoring = true; let t0 = AC.currentTime, last = t0;
    while (AC.currentTime - t0 < 14) { await new Promise(r => setTimeout(r, 100)); musicBump(); seen.add([M.cur, M.bpm, !!M.ix, M.bus.gain.value.toFixed(2)].join()); if (AC.currentTime - last > .7 && AC.currentTime - t0 > 3) { last = AC.currentTime; an.getFloatTimeDomainData(buf); rms.push(Math.sqrt(buf.reduce((s, x) => s + x * x, 0) / buf.length)); } }
    G.V.tb.streak = 0; G.scoring = false; return { seen: [...seen], rms: rms.map(x => +x.toFixed(4)), bus: MUSBUS.gain.value };
  });
  console.log('music', JSON.stringify(m)); if (!process.env.SKIPMUSIC) ok(m.seen.length === 1 && m.seen[0].startsWith('1,112,false'), 'music steady');
  // Open Boosters: routes, hint, 2 days spent
  await p.evaluate(() => { G.run.discoveries = ['openinv']; const V = G.V, d = V.draw.concat(V.hand).filter(c => c.w); V.hand = V.hand.filter(c => !c.w).slice(0, 6); const x = d[0]; V.draw = V.draw.filter(c => c.id !== x.id); V.hand.push(x); window.__b = x; render(); setSel(x.id, 'hand'); });
  await p.waitForTimeout(500); const hint = await p.evaluate(() => document.querySelector('#hint').textContent); console.log('hint:', hint); ok(/off-color costs 2 days/.test(hint), 'hint'); await p.screenshot({ path: OUT + '/open.png' });
  const days = await p.evaluate(async () => { const d = G.V.days, c = window.__b, ci = (c.c + 1) % 4; const el = document.querySelector('.col[data-ci="' + ci + '"]'); window.__ci = ci; return d; });
  const bx = await p.locator('.col[data-ci="' + await p.evaluate(() => window.__ci) + '"]').boundingBox(); await p.touchscreen.tap(bx.x + bx.width / 2, bx.y + bx.height / 2); await p.waitForTimeout(1500);
  ok(await p.evaluate(() => G.V.days) === days - 2, 'off-color Booster spent 2 days'); console.log('days left text:', await p.locator('#daysleft').innerText());
  // deck view: whatever is under the sticky tabs, the tabs win
  await p.evaluate(() => { G.run.deck.forEach((c, i) => { if (!c.w && i % 3 === 0) c.ups = ['gilded']; }); openDeck('deck'); }); await p.waitForTimeout(500);
  const tabs = await p.locator('.dvtab').count();
  for (let i = 0; i < tabs; i++) { await p.locator('.dvtab').nth(i).click(); await p.waitForTimeout(150);
    const [bad, most] = await p.evaluate(() => { const sc = document.querySelector('#dvbody'); document.querySelectorAll('#dv .card, #dv .card *').forEach(e => e.style.pointerEvents = 'auto'); let bad = 0, most = 0; for (let y = 0; y < Math.min(900, sc.scrollHeight); y += 13) { sc.scrollTop = y; most = Math.max(most, sc.scrollTop); for (const t of document.querySelectorAll('.dvtab')) { const r = t.getBoundingClientRect(); for (const fx of [.1, .3, .5, .7, .9]) for (const fy of [.2, .5, .8]) { const e = document.elementFromPoint(r.left + r.width * fx, r.top + r.height * fy); if (e && e.closest('.card')) bad++; } } } sc.scrollTop = 110; return [bad, most]; });
    if (i === 0) ok(most > 100, 'the deck list scrolls (' + most + ')');
    ok(bad === 0, 'cards above the deck tabs on tab ' + i + ': ' + bad); if (i === 0) await p.screenshot({ path: OUT + '/deck.png' }); }
  await p.locator('.dvtab').nth(0).click(); await p.evaluate(() => { const d = document.querySelector('#dv'); if (d) d.style.display = 'none'; });
  // The Bosun with 5/5 crew
  await p.evaluate(() => { const R = G.run; R.patrons = ['investor', 'odometer', 'saboteur', 'sprinter', 'financier']; R.gold = 60; enterShop(); R.pack = null; Object.assign(R.sp.crew[0], { k: 'crew', id: 'bosun', price: 10, base: 10, sold: false, sale: false }); Object.assign(R.sp.crew[1], { k: 'crew', id: 'longhaul', price: 10, base: 10, sold: false, sale: false }); showShop(); }); await p.waitForTimeout(1200);
  await p.evaluate(() => openSheet('crew', 1)); ok(/CREW FULL/.test(await p.locator('#sheet').innerText()), 'other crew still blocked'); await p.evaluate(() => { hideSheet(); openSheet('crew', 0); }); await p.waitForTimeout(400);
  ok(/BUY/.test(await p.locator('[data-sheet="buy"]').innerText()), 'Bosun buyable'); await p.click('[data-sheet="buy"]'); await p.waitForTimeout(1800);
  ok(await p.evaluate(() => G.run.patrons.length === 6 && document.querySelectorAll('.slots > *').length === 7), '6 crew in 7 slots'); await p.screenshot({ path: OUT + '/bosun.png' });
  // v0.10.24: add-Tech screen: hold a card that has Tech = its Tech names and descriptions (no select, no text selection); tap still picks; no-Tech cards are plain
  await p.evaluate(() => { const R = G.run; R.gold = 50; enterShop(); const u = UPGRADES.find(x => !x.needs && !EXCL_UPS.includes(x.id)), v = UPGRADES.find(x => x.id !== u.id && !x.needs && !EXCL_UPS.includes(x.id)), w = UPGRADES.find(x => ![u.id, v.id].includes(x.id) && !x.needs && !EXCL_UPS.includes(x.id));
    const nums = R.deck.filter(c => !c.w && !c.ups.length).slice(0, 5); nums[0].ups = [v.id, w.id]; window.__t = { u: u.id, v: v.id, w: w.id, a: nums[0].id, b: nums[1].id };
    R.pack = { kind: 'tech', plus: false, stage: 2, opts: [u.id], tech: u.id, dealt: { [u.id]: nums.map(c => c.id) }, cards: nums.map(c => c.id), price: 0, ri: -1 }; showPack(); }); await p.waitForTimeout(500);
  const T = await p.evaluate(() => window.__t), box = async id => p.locator('#overlay .card[data-cid="' + id + '"]').boundingBox();
  ok(/\.decklist\.pk \.card[^{]*\{[^}]*-webkit-touch-callout:none/.test(HTML) && await p.locator('#overlay .decklist.pk .card').count() > 0, 'no iOS callout on the cards');
  { const bb = await box(T.b); await p.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2); await p.mouse.down(); await p.waitForTimeout(700); ok(await p.locator('#cardinfo').isHidden(), 'a card without Tech opens nothing'); await p.mouse.up(); await p.waitForTimeout(100); }
  ok(await p.evaluate(() => G.run.pack === null), 'a hold on a plain card is still a normal tap (it picks that card)');
  await p.evaluate((T) => { const R = G.run; R.deck.find(c => c.id === T.b).ups = []; const ids = R.deck.filter(c => !c.w && !c.ups.length || c.id === T.a).slice(0, 5).map(c => c.id); if (!ids.includes(T.a)) ids[0] = T.a; R.pack = { kind: 'tech', plus: false, stage: 2, opts: [T.u], tech: T.u, dealt: { [T.u]: ids }, cards: ids, price: 0, ri: -1 }; showPack(); }, T); await p.waitForTimeout(400);
  { const ba = await box(T.a); await p.mouse.move(ba.x + ba.width / 2, ba.y + ba.height / 2); await p.mouse.down(); await p.waitForTimeout(250); ok(await p.locator('#cardinfo').isHidden(), 'not yet at 250 ms'); await p.waitForTimeout(500);
    ok(await p.locator('#cardinfo').isVisible(), 'hold opens the popup'); const txt = await p.locator('#cardinfo').innerText(); const names = await p.evaluate(T => [UP_BY_ID[T.v].name, UP_BY_ID[T.w].name, UP_BY_ID[T.v].desc.slice(0, 12)], T);
    ok(names.every(n => txt.includes(n)), 'popup lists each Tech with its description: ' + names.join('|')); ok(!(await p.evaluate(() => String(getSelection()))), 'no text selected'); await p.mouse.up(); await p.waitForTimeout(300); }
  ok(await p.evaluate(T => G.run.pack && G.run.pack.stage === 2 && JSON.stringify(G.run.deck.find(c => c.id === T.a).ups) === JSON.stringify([T.v, T.w]), T), 'the hold did not select or apply'); await p.screenshot({ path: OUT + '/techhold.png' });
  await p.waitForTimeout(400); await p.mouse.click(8, 8); await p.waitForTimeout(300); if (await p.locator('#cardinfo').isVisible()) await p.evaluate(() => hideCardInfo());
  { const ids = await p.evaluate(() => G.run.pack.cards), other = ids.find(i => i !== T.a), bo = await box(other); await p.touchscreen.tap(bo.x + bo.width / 2, bo.y + bo.height / 2); await p.waitForTimeout(800); }
  ok(await p.evaluate(T => G.run.pack === null && G.run.deck.some(c => c.id !== T.a && c.ups.includes(T.u)), T), 'a normal tap still applies the Tech');
  ok(!errs.length, errs.join('|')); console.log('ui tests passed: ' + n);
} catch (e) { console.log('UI FAIL', e.message, errs.join('|')); await p.screenshot({ path: OUT + '/fail.png' }); process.exitCode = 1; }
await b.close(); srv.close();
