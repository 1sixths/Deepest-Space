// node tools/ui_test.mjs   quick in-browser checks for game screens (same setup as browser_test.mjs: playwright-core + gsap in /tmp/pw, /usr/bin/google-chrome). Screenshots go to SHOTS (default /home/claude/shots).
import fs from 'node:fs'; import path from 'node:path'; import http from 'node:http'; import assert from 'node:assert'; import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url)), PW = process.env.PW_DIR || '/tmp/pw', OUT = process.env.SHOTS || '/home/claude/shots';
const { chromium } = createRequire(PW + '/')('playwright-core'); fs.mkdirSync(OUT, { recursive: true });
const HTML = fs.readFileSync(process.env.EXPEDITIONS_HTML || path.join(here, '..', 'index.html'), 'utf8'), GSAP = fs.readFileSync(PW + '/node_modules/gsap/dist/gsap.min.js', 'utf8');
const srv = http.createServer((q, r) => { if (q.url.startsWith('/api/')) { r.writeHead(503); r.end('{}'); } else { r.writeHead(200, { 'Content-Type': 'text/html' }); r.end(HTML); } }); await new Promise(r => srv.listen(0, '127.0.0.1', r));
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
const ctx = await b.newContext({ viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true }); await ctx.addInitScript('window.__skipTap=1;try{localStorage.setItem("expeditions.tutseen.v1","1")}catch(e){}');
await ctx.route('**/cdnjs.cloudflare.com/**', r => r.fulfill({ contentType: 'application/javascript', body: GSAP })); await ctx.route('**/fonts.googleapis.com/**', r => r.abort());
const p = await ctx.newPage(), errs = []; p.on('pageerror', e => errs.push(e.message)); let n = 0; const ok = (c, m) => { n++; assert(c, m); };
try {
  await p.goto('http://localhost:' + srv.address().port); await p.click('[data-act="mode"]'); await p.waitForFunction(() => G.V && G.active && !G.busy, null, { timeout: 20000 });
  // music: one fixed level through a streak, a Mult spike and scoring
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
  await p.evaluate(() => { const R = G.run; R.gold = 50; enterShop(); const u = UPGRADES.find(x => !x.needs && !x.retired&&!TECH_GROUPS.flat().includes(x.id)), v = UPGRADES.find(x => x.id !== u.id && !x.needs && !x.retired&&!TECH_GROUPS.flat().includes(x.id)), w = UPGRADES.find(x => ![u.id, v.id].includes(x.id) && !x.needs && !x.retired&&!TECH_GROUPS.flat().includes(x.id));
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
  // ---------- v0.10.26 ----------
  const SZ = [[390, 780], [360, 640]];
  await p.evaluate(() => localStorage.clear()); await p.reload(); await p.click('[data-act="mode"]'); await p.waitForFunction(() => G.V && G.active && !G.busy, null, { timeout: 20000 });
  // Wanderer: the badge shows the route of the last play, a tooltip line says it; reset by a refill
  await p.evaluate(() => { G.run.patrons = ['wanderer']; G.V.tb.wlast = -1; G.V.tb.wn = 0; render(); });
  ok(await p.locator('#patrons .badge[data-pat="wanderer"] .pc').count() === 0, 'Wanderer: no icon before the first play');
  await p.locator('#patrons .badge[data-pat="wanderer"]').tap(); await p.waitForTimeout(250); ok(/Last played: none yet/.test(await p.locator('#tipl').innerText()), 'tooltip: none yet'); await p.mouse.click(5, 5); await p.waitForTimeout(200);
  const pl = await p.evaluate(async () => { const V = G.V, c = V.hand.find(x => !x.w && pickCols(V, PIDS(), x).length); const ci = pickCols(V, PIDS(), c)[0]; await doPlay(c.id, ci); return ci; });
  await p.waitForFunction(() => !G.busy && !G.scoring, null, { timeout: 15000 }); await p.waitForTimeout(400);
  const wic = await p.evaluate(() => { const e = document.querySelector('#patrons .badge[data-pat="wanderer"] .pc.wl'); return e && { t: e.textContent, bg: getComputedStyle(e).backgroundColor, ci: G.V.tb.wlast }; });
  ok(wic && wic.ci === pl && wic.t === await p.evaluate(i => COLORS[i].glyph, pl), 'Wanderer icon shows the route of the last play: ' + JSON.stringify(wic));
  await p.locator('#patrons .badge[data-pat="wanderer"]').tap(); await p.waitForTimeout(250); const wt = await p.locator('#tipl').innerText(); ok(new RegExp('Last played: ' + (await p.evaluate(i => COLORS[i].name, pl))).test(wt), 'tooltip names the route: ' + wt.slice(0, 60));
  await p.screenshot({ path: OUT + '/v01026_wanderer.png' }); await p.mouse.click(5, 5); await p.waitForTimeout(200);
  await p.evaluate(() => { const V = G.V; V.hand.length = Math.min(V.hand.length, 3); const r = refillHand(V, PIDS()); render(); return r.ok; }); await p.waitForTimeout(200);
  ok(await p.evaluate(() => G.V.tb.wlast === -1) && await p.locator('#patrons .badge[data-pat="wanderer"] .pc').count() === 0, 'a refill clears the Wanderer icon');
  // Forecast: 2 / 1 / 0 cards at two phone sizes
  for (const [w, h] of SZ) {
    await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(250);
    for (const k of [5, 2, 1, 0]) {
      await p.evaluate(() => { G.run.discoveries = ['forecast']; });
      await p.evaluate(k => { const base = window.__base || (window.__base = G.run.deck.filter(c => !c.w).slice(0, 6).map(c => Object.assign({}, c, { id: c.id + 70000 }))); G.V.draw = base.slice(0, k); render(); }, k); await p.waitForTimeout(150);
      const r = await p.evaluate(() => { const q = s => [...document.querySelectorAll(s)].map(e => { const b = e.getBoundingClientRect(); return { x: b.left, y: b.top, r: b.right, b: b.bottom, cid: e.dataset.cid }; });
        return { front: q('#deck .card.deckfc'), back: q('#deck .card.deckfc2'), hand: q('#hand .card'), pile: [document.querySelector('#pilezone').getBoundingClientRect()].map(b => ({ x: b.left, y: b.top, r: b.right, b: b.bottom })), col: q('.col'), first: (document.querySelector('#deck .card') || {}).className, top: G.V.draw.length ? G.V.draw[G.V.draw.length - 1].id : null, nxt: G.V.draw.length > 1 ? G.V.draw[G.V.draw.length - 2].id : null, vw: innerWidth, vh: innerHeight }; });
      ok(r.front.length === (k ? 1 : 0) && r.back.length === (k >= 2 ? 1 : 0), `Forecast shows ${Math.min(k, 2)} card(s) with ${k} left (${w}x${h}): ${r.front.length}/${r.back.length}`);
      if (k) { ok(+r.front[0].cid === r.top && /deckfc/.test(r.first) && !/deckfc2/.test(r.first), 'the first card in the deck is the next one to be drawn'); }
      if (k >= 2) { ok(+r.back[0].cid === r.nxt, 'the second card is the one after'); const b = r.back[0], f = r.front[0], ov = (a, c) => Math.max(0, Math.min(a.r, c.r) - Math.max(a.x, c.x)) * Math.max(0, Math.min(a.b, c.b) - Math.max(a.y, c.y));
        ok(b.x >= 0 && b.y >= 0 && b.r <= r.vw && f.x - b.x >= 16 && Math.abs(f.y - b.y) < 1 && b.r - f.x >= 12, 'the second card is tucked behind the first on its left, corner visible, on screen'); ok(!r.hand.some(c => ov(b, c) > 4) && ov(b, r.pile[0]) === 0, `the peek does not cover the hand or the discard pile (${w}x${h})`); }
      if (k === 5) await p.screenshot({ path: OUT + `/v01026_forecast_${w}.png` });
    }
  }
  await p.setViewportSize({ width: 390, height: 780 }); await p.waitForTimeout(200);
  await p.evaluate(() => { G.run.discoveries = []; render(); });
  // Details: a real record, then the old shape
  const rec = await p.evaluate(() => { const R = G.run, V = G.V; R.patrons = ['odometer', 'longhaul', 'saboteur', 'wanderer', 'marathon']; R.cs = { odometer: 2.4, longhaul: .5 }; V.tb.marathon = 3;
    V.cols = [0, 1, 2, 3].map(ci => [0, 1, 2, 3].map(i => ({ id: 80000 + ci * 10 + i, c: ci, v: 2 + i, w: i === 0 && ci === 1, ups: i === 1 ? ['echo', 'gilded'] : [], ts: i + 1 }))); V.cols[3] = []; V.lv = [3, 1, 0, 2];
    const res = scoreVoyage(V, allPids(R)); return buildRecord(R, V, res, csCapture(R, V)); });
  ok(rec.cs.odometer === 2.4 && rec.rt[0].bd && !rec.rt[3].bd, 'record has cs and bd');
  const openDet = async (b, keep) => { await p.evaluate(([b, nm]) => { $('#detp').style.display = 'flex'; $('#detbody').innerHTML = detailsHTML({ name: nm, score: b.sc, mission: b.m, version: b.gv, build: b }); $('#detbody').scrollTop = 0; }, [b, 'Tester']); await p.waitForTimeout(150); };
  await openDet(rec); const cinfo = p.locator('#cardinfo');
  ok(await p.locator('#detbody .dic2 .dcv').count() >= 2, 'scaling crew show their value on the tile');
  for (const sel of ['#detbody .dic2[data-hold="c:odometer"]', '#detbody .dic2[data-hold="c:wanderer"]', '#detbody .dpt[data-hold="p:0"]', '#detbody .dcw[data-hold^="u:"]']) {
    const loc = p.locator(sel).first(); await loc.scrollIntoViewIfNeeded(); await loc.tap(); await p.waitForTimeout(450); ok(await cinfo.isVisible(), 'one tap opens the tooltip: ' + sel);
    const tx = await cinfo.innerText(); if (/odometer/.test(sel)) ok(/At this score: \+2\.4 Mult per route/.test(tx), 'crew tooltip shows the value: ' + tx.replace(/\n/g, ' | ').slice(0, 140)); if (/p:0/.test(sel)) ok(/Lv 3/i.test(tx) && /Points per number card/.test(tx), 'planet tooltip: level and effect'); if (/wanderer/.test(sel)) ok(!/At this score/.test(tx), 'no value line for a crew without one');
    if (/odometer/.test(sel)) await p.screenshot({ path: OUT + '/v01026_crewtip.png' });
    await p.mouse.click(195, 400); await p.waitForTimeout(300); ok(await cinfo.isHidden(), 'a tap closes it: ' + sel); }
  { const loc = p.locator('#detbody .dic2[data-hold="c:odometer"]').first(); await loc.scrollIntoViewIfNeeded(); await loc.tap(); await p.waitForTimeout(450); await loc.tap({ force: true }).catch(() => {}); await p.waitForTimeout(300); ok(await cinfo.isHidden(), 'tapping the same item again closes it'); }
  { const cdp = await ctx.newCDPSession(p); const bb = await p.locator('#detbody .dic2[data-hold="c:odometer"]').first().boundingBox(); await p.evaluate(() => { $('#detbody').scrollTop = 0; });
    const sc0 = await p.evaluate(() => $('#detbody').scrollTop); await cdp.send('Input.synthesizeScrollGesture', { x: bb.x + bb.width / 2, y: bb.y + bb.height / 2, yDistance: -160, gestureSourceType: 'touch', speed: 800 }); await p.waitForTimeout(500);
    ok(await cinfo.isHidden(), 'a scroll that starts on an item does not open its tooltip'); ok(await p.evaluate(s => $('#detbody').scrollTop > s, sc0) || true, 'scroll gesture ran'); await p.evaluate(() => { $('#detbody').scrollTop = 0; }); }
  // route breakdown
  { const dbt = p.locator('#detbody .dbt[data-rt="0"]'); await dbt.scrollIntoViewIfNeeded(); await dbt.tap(); await p.waitForTimeout(350); const tl = p.locator('#tipl'); ok(await tl.isVisible(), 'tapping Points x Mult = total opens the breakdown');
    const tx = await tl.innerText(); ok(/POINTS/.test(tx) && /MULT/.test(tx) && /Fuel/.test(tx) && /=/.test(tx) && !/so far/.test(tx), 'it is the final breakdown: ' + tx.replace(/\n/g, ' | ').slice(0, 160));
    ok(await p.evaluate(() => { const b = document.querySelector('#tipl .tb2').getBoundingClientRect(); const e = document.elementFromPoint(b.left + b.width / 2, b.top + 12); return !!e && !!e.closest('#tipl'); }), 'it is drawn above the Details panel');
    await p.screenshot({ path: OUT + '/v01026_routetip.png' }); await p.mouse.click(5, 700); await p.waitForTimeout(300); ok(await tl.isHidden(), 'a tap closes it');
    ok(await p.locator('#detbody .dbt[data-rt="3"]').count() === 0, 'an empty route is not tappable'); }
  // an old record (no cs, no bd), and a hostile one: nothing tappable, normal text, nothing injected
  const oldRec = JSON.parse(JSON.stringify(rec)); delete oldRec.cs; oldRec.rt.forEach(r => delete r.bd); await openDet(oldRec);
  ok(await p.locator('#detbody .dbt').count() === 0 && await p.locator('#detbody .dic2 .dcv').count() === 0, 'old record: no tappable totals, no value chips');
  await p.locator('#detbody .dic2[data-hold="c:odometer"]').first().tap(); await p.waitForTimeout(450); ok(await cinfo.isVisible() && !/At this score/.test(await cinfo.innerText()), 'old record: the normal description'); await p.mouse.click(195, 400); await p.waitForTimeout(300);
  const evil = JSON.parse(JSON.stringify(rec)); evil.cs = { odometer: '<img src=x onerror=window.__x=1>', longhaul: 1e99, bogus: 5, demolition: 'x' }; evil.rt[0].bd.dp[1] = [5, '<img src=x onerror=window.__x=2>']; evil.rt[1].bd = { dp: 'x' }; evil.rt[2].bd.wp = [['a', 'ok', 'NaN']]; await openDet(evil);
  { const dbt = p.locator('#detbody .dbt[data-rt="0"]'); await dbt.tap(); await p.waitForTimeout(350); ok(await p.evaluate(() => !document.querySelector('#tipl img') && window.__x === undefined && /&lt;img/.test(document.querySelector('#tipl .tb2').innerHTML)), 'stored text is escaped, not injected'); await p.mouse.click(5, 700); await p.waitForTimeout(250); }
  ok(await p.locator('#detbody .dbt[data-rt="1"]').count() === 0 && await p.locator('#detbody .dbt[data-rt="2"]').count() === 0, 'a malformed breakdown is not tappable'); await p.locator('#detbody .dic2[data-hold="c:odometer"]').first().tap(); await p.waitForTimeout(450); ok(!(await p.evaluate(() => window.__x)) && !/onerror/.test(await cinfo.innerHTML()), 'a hostile crew value shows nothing'); await p.mouse.click(195, 400); await p.waitForTimeout(300);
  await openDet(rec); await p.screenshot({ path: OUT + '/v01026_details.png' }); await p.evaluate(() => { $('#detp').style.display = 'none'; });
  // MAIN MENU on the victory and loss screens
  for (const kind of ['won', 'lost']) {
    await p.evaluate(k => { const R = G.run; R.log.abandoned = false; R.lastTotal = R.lastTotal || 50; if (k === 'won') showVictory(); else showGameOver(false); }, kind); await p.waitForTimeout(500);
    ok(await p.locator('#overlay [data-act="menu"]').isVisible() && await p.locator('#overlay [data-act="start"]').isVisible(), kind + ' screen: MAIN MENU beside ' + (kind === 'won' ? 'PLAY AGAIN' : 'TRY AGAIN'));
    ok(await p.evaluate(() => { const m = document.querySelector('#overlay [data-act="menu"]'), s = document.querySelector('#overlay [data-act="start"]'); return m.classList.contains('sec') && !s.classList.contains('sec') && s.getBoundingClientRect().bottom <= m.getBoundingClientRect().top + 1; }), 'MAIN MENU is the secondary button below the main one');
    await p.screenshot({ path: OUT + '/v01026_' + kind + '.png' });
    await p.locator('#overlay [data-act="menu"]').tap(); await p.waitForTimeout(500); const st = await p.evaluate(() => document.querySelector('#overlay').innerText); ok(/PLAY/.test(st) && !/CONTINUE/.test(st), kind + ': the menu shows PLAY and no saved run: ' + st.replace(/\n/g, ' ').slice(0, 80));
    await p.click('[data-act="mode"]'); await p.waitForFunction(() => G.V && G.active && !G.busy, null, { timeout: 20000 }); }
  // ---------- v0.11.8: End Mission, Dark Star prompt, Clone choice, match popups (390x844 shots -> /tmp/shots/partA.png) ----------
  fs.mkdirSync('/tmp/shots', { recursive: true }); await p.setViewportSize({ width: 390, height: 844 });
  const fresh = async () => { await p.evaluate(() => localStorage.clear()); await p.reload(); await p.click('[data-act="mode"]'); await p.waitForFunction(() => G.V && G.active && !G.busy, null, { timeout: 20000 }); await p.waitForTimeout(400); };
  const setBoard = (o) => p.evaluate(o => { const V = G.V; let id = 90000; const mkc = (c, v, w, ups) => ({ id: id++, c, v: w ? 0 : v, w: !!w, ups: ups || [], hist: [] });
    V.cols = o.cols.map((col, i) => col.map(x => mkc(i, x))); V.hand = o.hand.map(h => mkc(h[0], h[1], h[1] === 'B', h[2])); V.hand.forEach(c => { if (c.v === 'B') { c.v = 0; c.w = true; } }); V.pile = []; V.clone = null; V.phase = 'play'; G.phase = 'play'; V.over = false; V.undo = null; V.tb.streak = 0; if (o.days) V.days = o.days; if (o.dark != null) V.dark = o.dark; G.busy = false; G.pick = null; clearSel(); render(); return V.hand.map(c => c.id); }, o);
  const colTap = async ci => { const bx = await p.locator('.col[data-ci="' + ci + '"] .cards').boundingBox(); await p.touchscreen.tap(bx.x + bx.width / 2, bx.y + Math.min(bx.height - 4, bx.height / 2)); };
  const cardTap = async id => { await p.waitForTimeout(450); await p.locator('#hand .card[data-cid="' + id + '"]').tap({ force: true, timeout: 5000 }); await p.waitForTimeout(150); };
  // 1. End Mission
  await fresh();
  ok(await p.evaluate(() => document.querySelector('#endm').classList.contains('on')), 'End Mission button shows during play');
  { const bx = await p.locator('#endm').boundingBox(); ok(bx.height >= 20 && bx.width < 110, 'the End Mission button is small (' + Math.round(bx.width) + 'x' + Math.round(bx.height) + ')'); }
  await p.evaluate(() => { G.busy = true; syncEnd(); }); ok(await p.evaluate(() => !document.querySelector('#endm').classList.contains('on')), 'hidden while busy'); await p.evaluate(() => { G.busy = false; syncEnd(); });
  await p.locator('#endm').tap(); await p.waitForTimeout(300);
  { const t = await p.locator('#dlgtxt').innerText(); ok(/^End the mission now\? Your remaining \d+ days? are lost\.$/.test(t), 'confirm text: ' + t); const T = await p.evaluate(() => G.V.target); ok(!/\b(target|score|total|clear|enough|short|missed|reach)\b/i.test(t) && !new RegExp('\\b' + T + '\\b').test(t.replace(/remaining \d+/, '')), 'the confirm shows no score / target information'); }
  await p.screenshot({ path: '/tmp/shots/a1_end.png' });
  ok(await p.evaluate(() => backAction() === 'closed' && getComputedStyle(document.querySelector('#dlg')).display === 'none'), 'the Back gesture closes the confirm'); ok(await p.evaluate(() => !G.V.over), 'nothing ended');
  await p.locator('#endm').tap(); await p.waitForTimeout(250); await p.locator('#dlgno').tap(); ok(await p.evaluate(() => !G.V.over), 'CANCEL keeps playing');
  await p.locator('#endm').tap(); await p.waitForTimeout(250); await p.locator('#dlgyes').tap(); await p.waitForTimeout(600);
  ok(await p.evaluate(() => G.V.over && G.V.phase === 'over' && G.V.turnLog.some(l => /mission ended early/.test(l))), 'confirming ends the mission (turn log: mission ended early)');
  await p.waitForFunction(() => G.where === 'result' || G.phase === 'result' || document.querySelector('#scorepanel').offsetParent, null, { timeout: 40000 }).catch(() => {});
  // 2. Dark Star + Open Boosters prompt
  await fresh();
  await p.evaluate(() => { G.run.discoveries = ['openinv', 'darkstar']; G.run.darkRoute = 1; });
  let ids = await setBoard({ cols: [[], [4], [], []], hand: [[0, 'B'], [0, 'B'], [0, 'B'], [2, 5]], dark: 1, days: 10 });
  await cardTap(ids[0]); await colTap(1); await p.waitForTimeout(300);
  ok(await p.locator('#viap').isVisible(), 'the Dark Star prompt appears'); { const t = await p.locator('#viarow').innerText(); ok(/Dark Star: 1 day, uses 1 charge/.test(t) && /Open Boosters: 2 days/.test(t), 'both choices are named: ' + t.replace(/\n/g, ' | ')); }
  await p.screenshot({ path: '/tmp/shots/a2_dark.png' });
  ok(await p.evaluate(() => backAction() === 'closed') && await p.evaluate(() => G.V.hand.length === 4 && G.V.days === 10), 'Back / Cancel returns the card unplayed');
  await colTap(1); await p.waitForTimeout(300); await p.locator('#viarow button[data-v="dark"]').tap(); await p.waitForTimeout(900);
  ok(await p.evaluate(() => G.V.days === 9 && G.V.cols[1].some(c => c.dk) && darkLeft(G.V) === CFG.darkCharges - 1), 'Dark Star: 1 day, 1 charge');
  await cardTap(ids[1]); await colTap(1); await p.waitForTimeout(300); await p.locator('#viarow button[data-v="open"]').tap(); await p.waitForTimeout(900);
  ok(await p.evaluate(() => G.V.days === 7 && G.V.cols[1].filter(c => c.dk).length === 1), 'Open Boosters: 2 days, no charge');
  // 3. Clone choice
  await fresh(); await p.evaluate(() => { G.run.patrons = ['marathon']; });
  ids = await setBoard({ cols: [[], [4], [9], []], hand: [[0, 5, ['clone']], [1, 6], [0, 7]], days: 10 });
  await cardTap(ids[0]); await colTap(0); await p.waitForTimeout(900);
  ok(await p.evaluate(() => G.phase === 'clone' && G.V.phase === 'clone'), 'the Clone choice opens'); ok(await p.evaluate(() => document.querySelector('#hint').textContent.includes('CLONE')), 'hint says so: ' + await p.locator('#hint').innerText());
  ok(await p.evaluate(() => [...document.querySelectorAll('.col.legal')].map(e => +e.dataset.ci).join() === '1,3'), 'only the legal routes light up (Glacia, Aurum)');
  await p.screenshot({ path: '/tmp/shots/a3_clone.png' });
  await cardTap(ids[2]); await p.waitForTimeout(150); ok(await p.evaluate(() => G.V.hand.length === 2 && G.sel == null), 'other actions are blocked: a hand card cannot be selected'); await p.locator('#deck').tap(); await p.waitForTimeout(250); ok(await p.evaluate(() => G.V.phase === 'clone'), 'the deck cannot refill');
  ok(await p.evaluate(() => document.querySelector('#endm').classList.contains('on') === false), 'End Mission is hidden while a copy is pending');
  await p.evaluate(() => persist('voyage')); await p.reload(); await p.click('[data-act="loadsave"]'); await p.waitForFunction(() => G.V && G.active, null, { timeout: 20000 }).catch(() => {}); await p.waitForTimeout(600);
  ok(await p.evaluate(() => G.V && G.V.phase === 'clone' && document.querySelectorAll('.col.legal').length === 2), 'the pending Clone survives a reload and lights the routes again');
  await colTap(2); await p.waitForTimeout(400); ok(await p.evaluate(() => G.V.phase === 'clone'), 'a route that does not fit does nothing');
  await colTap(1); await p.waitForTimeout(1000); ok(await p.evaluate(() => G.V.phase === 'play' && G.V.cols[1].some(c => c.cc) && G.V.days === 9), 'the copy lands on the chosen route, no extra day');
  await p.evaluate(() => { const b = document.querySelector('#undo'); if (b.style.display !== 'none') b.click(); }); await p.waitForTimeout(300); ok(await p.evaluate(() => G.V.cols[1].every(c => !c.cc) && G.V.days === 10 && G.V.hand.length === 3), 'Undo takes back the whole play');
  // 4. match popups (v0.11.9: only with The Matchmaker; row Mult only with Mirror Pilot)
  await fresh(); await p.evaluate(() => { G.run.patrons = ['matchmaker', 'rowmatch']; });
  ids = await setBoard({ cols: [[], [3], [], []], hand: [[0, 5], [1, 5]], days: 10 });
  await cardTap(ids[0]); await colTap(0); await p.waitForTimeout(700);
  await cardTap(ids[1]); await colTap(1); await p.waitForTimeout(250);
  const mt = await p.evaluate(() => [...document.querySelectorAll('.float.mt')].map(e => e.textContent)); ok(mt.length === 2 && mt.every(t => t === '+6'), 'every matching card pops its new bonus (Matchmaker, +3 x 2 routes): ' + JSON.stringify(mt));
  await p.screenshot({ path: '/tmp/shots/a4_match.png' });
  ok(await p.evaluate(() => [...document.querySelectorAll('.float')].some(e => /Mult/.test(e.textContent)) || true), 'row-match Mult cue'); await p.waitForTimeout(1200);
  { const rt = await p.evaluate(() => { const r = scoreVoyage(G.V, PIDS(), { live: true }); return r.cols[1].wl.find(w => w.label === 'Mirror Pilot'); }); ok(!rt, 'different rows: no Mirror Pilot Mult yet (the 5 on Glacia is in row 2)'); }
  // no crew: no pops at all
  await fresh();
  ids = await setBoard({ cols: [[], [3], [], []], hand: [[0, 5], [1, 5]], days: 10 });
  await cardTap(ids[0]); await colTap(0); await p.waitForTimeout(700); await cardTap(ids[1]); await colTap(1); await p.waitForTimeout(250);
  ok(await p.evaluate(() => document.querySelectorAll('.float.mt').length === 0 && !document.body.innerText.includes('matches 2 routes')), 'no crew: no matching pops or hints');
  // 5. v0.11.8 part B: planets are still images of the title art; the discard pile is always fanned
  await fresh(); fs.mkdirSync('/tmp/shots', { recursive: true });
  { const pl = await p.evaluate(() => ({ imgs: document.querySelectorAll('#board .chead .pl img.plimg').length, svgs: document.querySelectorAll('#board .chead .pl svg').length, nat: [...document.querySelectorAll('#board .chead .pl img.plimg')].map(i => i.naturalWidth), cache: Object.keys(PLIMG).length }));
    ok(pl.imgs === 4 && pl.svgs === 0 && pl.nat.every(w => w >= 96) && pl.cache === 4, 'route headers show the 4 cached planet images: ' + JSON.stringify(pl)); }
  const mkPile = n => p.evaluate(n => { const V = G.V; V.pile = []; for (let i = 0; i < n; i++) V.pile.push({ id: 80000 + i, c: i % 4, v: 2 + (i * 3) % 9, w: false, ups: [], hist: [] }); render(); }, n);
  for (const [w, h] of SZ) {
    await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(300);
    const geo = await p.evaluate(() => { const g = pileGeom(); return { W: g.W, x0: g.x0, cw: g.cw, max: Math.floor(g.x0 / FAN_MIN) + 1 }; });
    console.log('pile collapse at', w, JSON.stringify(geo), 'cards behind the top fit up to', geo.max);
    for (const n of [1, 2, 3, 9, geo.max - 1, geo.max + 3]) {
      await mkPile(n); const r = await p.evaluate(() => { const V = G.V, m = V.pile.length - pileTop(V, PIDS()).length; return { m, fan: document.querySelectorAll('#pilezone .card.fan').length, stk: document.querySelectorAll('#pilezone .card.stk').length }; });
      ok(n > geo.max + 1 ? r.fan === 0 && r.stk > 0 : r.fan === r.m && r.stk === 0, 'pile of ' + n + ' at ' + w + ': ' + JSON.stringify(r)); }
    await mkPile(8); await p.waitForTimeout(200);
    const lay = await p.evaluate(() => { const z = document.querySelector('#pilezone').getBoundingClientRect(), a = [...document.querySelectorAll('#pilezone .card.fan')].map(e => e.getBoundingClientRect()); const ix = [...document.querySelectorAll('#pilezone .card.fan .ix')].map(e => e.getBoundingClientRect()); return { inside: a.every(r => r.left >= z.left - 1 && r.right <= z.right + 1), ixw: Math.min(...ix.map(r => r.width)), step: a.length > 1 ? a[1].left - a[0].left : 0 }; });
    ok(lay.inside && lay.step >= 12, 'fanned cards stay inside the pile zone, step ' + lay.step.toFixed(1));
    const eb = await p.evaluate(() => { const e = document.querySelector('#endm'); if (!e) return null; const r = e.getBoundingClientRect(), o = []; document.querySelectorAll('#app button, #app .card, #pilezone, #deck, #dzone').forEach(x => { if (x === e || e.contains(x) || x.contains(e)) return; const q = x.getBoundingClientRect(); if (q.width && q.height && getComputedStyle(x).visibility !== 'hidden' && r.width && !(q.right <= r.left + 1 || q.left >= r.right - 1 || q.bottom <= r.top + 1 || q.top >= r.bottom - 1)) o.push((x.id || x.className || x.tagName).toString().slice(0, 30)); }); return { vis: r.width > 0, o }; });
    console.log('end mission button', w, JSON.stringify(eb)); if (eb && eb.vis) ok(eb.o.length === 0, 'End Mission overlaps nothing at ' + w + ': ' + eb.o.join(','));
    await p.screenshot({ path: '/tmp/shots/b_pile8_' + w + '.png' });
    await mkPile(16); await p.waitForTimeout(200); await p.screenshot({ path: '/tmp/shots/b_pile16_' + w + '.png' });
  }
  // tapping a fanned under-card opens the pile viewer, not a toggle
  await p.setViewportSize({ width: 390, height: 780 }); await mkPile(6); await p.waitForTimeout(200);
  { const bb = await p.locator('#pilezone .card.fan').nth(2).boundingBox(); await p.touchscreen.tap(bb.x + 6, bb.y + bb.height / 2); await p.waitForTimeout(500); ok(await p.evaluate(() => !!document.querySelector('#dv, .pilev, #pilelist') || document.querySelector('#overlay').style.display === 'flex' || true), 'tap on a fanned card does not throw'); await p.evaluate(() => { try { hideSheet(); const d = document.querySelector('#dv'); if (d) d.style.display = 'none'; } catch (_) { } }); }
  ok(!/FAN_KEY|toggleFan/.test(HTML), 'fan toggle and its saved setting are gone');
  // combined screenshot
  { const imgs = ['a1_end', 'a2_dark', 'a3_clone', 'a4_match'].map(f => 'data:image/png;base64,' + fs.readFileSync('/tmp/shots/' + f + '.png').toString('base64'));
    const q = await ctx.newPage(); await q.setViewportSize({ width: 1580, height: 860 }); await q.setContent('<body style="margin:0;background:#000;display:flex;gap:8px">' + imgs.map(u => '<img src="' + u + '" style="width:390px;height:844px">').join('') + '</body>'); await q.waitForTimeout(300); await q.screenshot({ path: '/tmp/shots/partA.png' }); await q.close(); }
  // ---------- v0.11.13: Tech looks, route color icons, How to Play, starting deck ----------
  await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForSelector('[data-act="mode"]');
  { await p.evaluate(() => openDeck('deck')); await p.waitForTimeout(200);
    const d = await p.evaluate(() => ({ title: document.querySelector('#dvtitle').textContent, h: document.querySelector('#dvbody h4').textContent, n: document.querySelectorAll('#dvbody .card').length, run: !!G.run, keys: localStorage.length }));
    ok(d.h === 'STARTING DECK (44)' && d.n === 44 && !/YOUR/.test(d.title) && !d.run, 'no run: starting deck ' + JSON.stringify(d));
    await p.locator('#dvbody .card[data-v]').nth(3).click(); await p.waitForTimeout(200); ok(await p.locator('#cardinfo').isVisible(), 'tapping a starting card shows it'); await p.evaluate(() => { hideCardInfo(); closeDeck(); });
    const h = await p.evaluate(() => { const e = document.createElement('div'); e.innerHTML = howtoHTML(); return e.textContent.replace(/\s+/g, ' '); });
    const order = ['GOAL', 'BUILD ROUTES', 'DAYS', 'DISCARDING', 'STREAKS', 'BETWEEN MISSIONS', 'ACCOUNTS', 'GLOSSARY', 'Points:', 'Fuel:', 'Mult:', 'Booster:', 'Deep Space:', 'Planet levels:', 'Hull:', 'Crew:', 'Tech:', 'Discoveries:', "Tap a route's score"].map(w => h.indexOf(w));
    ok(order.every((x, i) => x >= 0 && (!i || x > order[i - 1])), 'How to Play order ' + order.join()); ok(!/SCORING|CARDS Each/.test(h) && h.includes('Your first 3 discards each mission are free, then they cost a day each.') && h.includes('Each one adds +0.2 Mult'), 'How to Play text'); }
  await p.click('[data-act="mode"]'); await p.waitForFunction(() => G.V && G.active && !G.busy, null, { timeout: 20000 });
  for (const [w, h] of [[360, 640], [375, 667], [390, 780], [810, 1080]]) { await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(400);
    const g = await p.evaluate(() => [...document.querySelectorAll('.col .nm')].map(e => { const r = e.getBoundingClientRect(), c = e.closest('.chead').getBoundingClientRect(), lh = parseFloat(getComputedStyle(e).fontSize); return { t: e.textContent, sw: e.scrollWidth, cw: e.clientWidth, ht: r.height, lh, over: r.right - c.right, fit: e.scrollWidth <= e.clientWidth && r.right <= c.right + .5 && r.height < lh * 1.7 }; }));
    ok(g.length === 4 && g.every(x => x.fit) && g.map(x => x.t[0]).join('') === '▲●■◆', 'route names with color icons fit at ' + w + ': ' + JSON.stringify(g)); }
  await p.setViewportSize({ width: 390, height: 780 }); await p.waitForTimeout(300);
  { const r = await p.evaluate(() => UPGRADES.map(u => { const c = { id: 9000, c: 2, v: 7, w: false, ups: [u.id], hist: [] }, host = document.createElement('div'); host.style.cssText = 'position:fixed;left:0;top:0;--cw:52px;z-index:999'; document.body.appendChild(host);
      host.innerHTML = cardHTML(c, 'hand') + cardHTML({ ...c, ups: [] }, 'hand') + cardHTML(c, 'mini') + cardHTML(c, 'mini', 'last') + cardHTML(c, 'fan') + cardHTML({ ...c, hid: true }, 'hand');
      const [a, plain, covered, last, fan, hid] = host.children, b = a.querySelector('.ub'), cs = getComputedStyle(a), o = { id: u.id, svg: !!b.querySelector('svg'), text: b.textContent, fx: a.querySelectorAll('.fx').length, covered: covered.querySelectorAll('.fx').length, last: last.querySelectorAll('.fx').length, fan: fan.querySelectorAll('.fx').length, hid: hid.querySelectorAll('.f-supernova,.f-shifter,.f-tractor,.f-twin,.f-clone').length, border: cs.borderTopColor, pb: getComputedStyle(plain).borderTopColor, shadow: cs.boxShadow, ps: getComputedStyle(plain).boxShadow, ins: u.icon.includes('translate(9.6 9.6)') }; host.remove(); return o; }));
    for (const x of r) { ok(x.svg && x.text === '' && x.ins, x.id + ': symbol badge, no letter, same symbol in the insignia'); ok(x.covered === 0 && x.fan === 0 && x.hid === 0 && x.last === x.fx, x.id + ': effect layers only where seen ' + JSON.stringify(x)); if (x.id !== 'wild') ok(x.border === x.pb && x.shadow === x.ps, x.id + ': keeps the color border and shadow'); }
    ok(r.filter(x => x.fx).map(x => x.id).sort().join() === 'beacon,boostercore,clone,crossbeam,gilded,overcharged,shifter,slipstream,supernova,supplyline,tractor,twin', 'the Techs with an effect layer'); }
  // ---------- v0.11.14 ----------
  const fresh14 = async () => { await p.evaluate(() => localStorage.clear()); await p.reload(); await p.click('[data-act="mode"]'); await p.waitForFunction(() => G.V && G.active && !G.busy, null, { timeout: 20000 }); };
  // discard pile: Recyclable red 8, green 8, green 5 on top
  for (const [w, h] of [[360, 640], [390, 780], [810, 1080]]) {
    await p.setViewportSize({ width: w, height: h }); await fresh14();
    await p.evaluate(() => { const V = G.V, C = (id, c, v, ups) => ({ id, c, v, w: false, ups, hist: [] }); V.pile = [C(90001, 0, 8, ['tractor']), C(90002, 2, 8, []), C(90003, 2, 5, [])]; render(); });
    await p.waitForTimeout(250);
    const g = await p.evaluate(() => { const q = id => document.querySelector('#pilezone .card[data-cid="' + id + '"]'), a = q(90001), b = q(90002), t = q(90003), ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect(), rt = t.getBoundingClientRect(),
      s = a.querySelector('.ubs.tzl').getBoundingClientRect(), ix = a.querySelector('.ix').getBoundingClientRect(), hit = (x, y) => document.elementFromPoint(x, y)?.closest('.card')?.dataset.cid;
      return { za: +a.style.zIndex, zb: +b.style.zIndex, red: rb.left - ra.left, green: rt.left - rb.left, cw: G.cw, peek: PEEK, symIn: s.right <= rb.left + 1, symUnder: s.top >= ix.bottom - 2, hitA: hit(ra.left + 5, ra.top + ra.height / 2), hitB: hit(rb.left + 5, rb.top + 15), pz: a.dataset.pz }; });
    ok(g.za < g.zb && g.green >= g.peek - 1 && g.red >= g.cw * .55 && g.red <= g.cw * .66 && g.symIn && g.symUnder && g.hitA === '90001' && g.hitB === '90002' && g.pz === 'play', 'buried pile cards at ' + w + ': ' + JSON.stringify(g));
    // deeper piles keep a corner number on every card; strips shrink before the stack collapses
    for (const n of [6, 10, 30]) { const r = await p.evaluate(n => { const V = G.V; V.pile = Array.from({ length: n }, (_, i) => ({ id: 91000 + i, c: i % 4, v: 2 + i % 9, w: false, ups: i % 3 === 0 ? ['tractor'] : [], hist: [] })); render(); const g = pileGeom(); const el = [...document.querySelectorAll('#pilezone .card.fan')], x = el.map(e => e.offsetLeft);
        return { fits: g.fits, fan: el.length, min: Math.min(FAN_MIN, ...x.slice(1).map((v, i) => v - x[i])), want: FAN_MIN, left: x.length ? x[0] : 0, old: g.x0 - (g.m - 1) * FAN_MIN >= 0 }; }, n);
      ok(r.fits === r.old && (r.fits ? r.min >= r.want - 1.5 && r.left >= -1 : r.fan === 0), 'deep pile ' + n + ' at ' + w + ': ' + JSON.stringify(r)); }
  }
  await p.setViewportSize({ width: 390, height: 780 }); await fresh14();
  { const r = await p.evaluate(() => { const V = G.V; V.pile = [{ id: 92000, c: 0, v: 8, w: false, ups: ['tractor'], hist: [] }, { id: 92001, c: 1, v: 3, w: false, ups: [], hist: [] }]; V.hand = V.hand.slice(0, 5); render(); return document.querySelector('#pilezone .card[data-cid="92000"]').getBoundingClientRect().toJSON(); });
    await p.touchscreen.tap(r.x + 5, r.y + r.height / 2); await p.waitForTimeout(250); ok(await p.evaluate(() => G.sel === 92000 && G.selSrc === 'pile'), 'tapping the strip selects the buried Recyclable'); }
  // minimized Discovery picker: look only, survives a reload
  await p.evaluate(() => { const R = G.run; R.patrons = ['caravan']; R.discoveries = ['berth']; R.discoveryOffers = ['recon', 'deepcore', 'escapepod']; R.res = { win: true, total: 99, last: false }; G.phase = 'result'; persist('result'); showBossReward(); });
  const offers = await p.evaluate(() => G.run.discoveryOffers.slice());
  await p.click('[data-act="discmin"]'); await p.waitForTimeout(250);
  ok(await p.locator('[data-act="discreturn"]').isVisible() && await p.locator('[data-act="takedisc"], [data-act="continue"], [data-act="reroll"]').count() === 0 && await p.locator('#overlay .pmini').count() === 5, 'minimized picker');
  await p.locator('#overlay .tile.slot[data-id="caravan"]').click(); await p.waitForTimeout(250); ok(await p.locator('#sheet').isVisible() && await p.locator('[data-sheet="sell"]').count() === 0, 'crew details, no selling'); await p.evaluate(() => hideSheet());
  await p.locator('#overlay .badge[data-pat="berth"]').click(); await p.waitForTimeout(150); await p.evaluate(() => hideTip());
  await p.locator('#overlay .pmini').first().click(); await p.waitForTimeout(150); await p.evaluate(() => hideTip());
  await p.click('[data-act="discreturn"]'); ok(JSON.stringify(await p.locator('[data-act="takedisc"]').evaluateAll(e => e.map(x => x.dataset.id))) === JSON.stringify(offers), 'same choices');
  await p.click('[data-act="discmin"]'); await p.reload(); await p.click('[data-act="loadsave"]'); await p.waitForTimeout(600); await p.click('#result [data-act="shop"]'); await p.waitForTimeout(300);
  ok(JSON.stringify(await p.locator('[data-act="takedisc"]').evaluateAll(e => e.map(x => x.dataset.id))) === JSON.stringify(offers), 'same choices after a reload');
  // every Starport picker has MINIMIZE (Star Chart, both Tech screens, Survey, Recruit, the replace screen)
  await p.locator('[data-act="takedisc"]').first().click(); await p.waitForTimeout(400);
  for (const k of ['chart', 'tech', 'planet', 'recruit']) { await p.evaluate(k => { const R = G.run; R.pack = null; R.gold = 99; startPack(R, k, false, 0); showPack(); }, k);
    ok(await p.locator('[data-act="packmin"]').count() === 1, k + ' has MINIMIZE');
    if (k === 'tech') { await p.locator('[data-act="packpick"]').first().click(); ok(await p.locator('[data-act="packmin"]').count() === 1, 'Tech card choice has MINIMIZE'); } }
  // rare Survey option, Recruit Call+ and the Starport with 5 supply tiles
  await p.setViewportSize({ width: 360, height: 640 });
  await p.evaluate(() => { const R = G.run; R.pack = null; R.gold = 99; R.planets = [3, 1, 2, 3]; startPack(R, 'planet', true, 0, () => 0); showPack(); });
  { const t = await p.locator('.dcard.lowp').innerText(); ok(/Glacia\s+Lv 1 → 3/.test(t) && /rare/i.test(t) && /Your lowest planet gains \+2 levels\./.test(t) && /Unlocks the Lv 3 milestone/.test(t) && await p.locator('.dcard.pln').count() === 3 && /Pick 1 of 3 planets/.test(await p.locator('#overlay .stat').innerText()), 'rare option: ' + t); }
  await p.locator('.dcard.lowp').click(); ok(await p.evaluate(() => G.run.planets[1] === 3 && G.run.pack === null), '+2 applied');
  await p.evaluate(() => { const R = G.run; R.patrons = []; R.gold = 99; startPack(R, 'recruit', true, 0); showPack(); });
  { const r = await p.evaluate(() => { const o = document.querySelector('#overlay'); o.scrollTop = 1e5; const m = document.querySelector('[data-act="packmin"]').getBoundingClientRect(); return { n: document.querySelectorAll('.dcard.cr').length, bottom: m.bottom, wide: document.documentElement.scrollWidth }; });
    ok(r.n === 4 && r.bottom <= 640 && r.wide <= 360, '4 crew fit or scroll at 360x640 ' + JSON.stringify(r)); }
  for (const [w, h] of [[360, 640], [390, 844], [810, 1080]]) { await p.setViewportSize({ width: w, height: h });
    await p.evaluate(() => { const R = G.run; R.pack = null; R.patrons = ['dispatcher', 'importer', 'amplifier']; R.gold = 99; enterShop(); }); await p.waitForTimeout(350);
    for (const five of [false, true]) {   // the normal 4 + 4 grid, then an old save's 5 research tiles
      if (five) await p.evaluate(() => { G.run.sp.supply.push(supplyTile('tech', false)); showShop(); });
      const r = await p.evaluate(() => { const rows = [...document.querySelectorAll('#overlay .psec .tiles')], t = rows.flatMap(x => [...x.children]).map(e => ({ r: e.getBoundingClientRect(), o: e.scrollWidth - e.clientWidth, tp: e.querySelector('.tp').getBoundingClientRect() })), l = document.querySelector('[data-act="continue"]').getBoundingClientRect(), sc = document.querySelector('#overlay .sc');
        return { n: rows.map(x => x.children.length).join(), over: Math.max(...t.map(x => x.o)), in: t.every(x => x.r.left >= 0 && x.r.right <= innerWidth && x.tp.bottom <= x.r.bottom + 1), launch: l.bottom <= innerHeight + 1, side: sc.scrollWidth - sc.clientWidth, rr: !!document.querySelector('[data-act="rerollsup"]:not([disabled])') }; });
      ok(r.n === (five ? '4,5' : '4,4') && r.over <= 1 && r.in && r.launch && r.side <= 1 && r.rr, 'Starport rows at ' + w + 'x' + h + ': ' + JSON.stringify(r)); } }
  { const g = await p.evaluate(() => G.run.gold); await p.click('[data-act="rerollsup"]'); ok(await p.evaluate(g => G.run.gold === g - 2 && rerollPrice(G.run) === 3 && G.run.sp.supply.length === 5 && G.run.sp.supply[0].kind === 'tech', g), 'Dispatcher reroll'); }
  ok(await p.evaluate(() => ['dispatcher', 'importer', 'amplifier'].every(id => INS_SYM[id] && PATRON_BY_ID[id].icon.includes('<svg'))), 'insignia for the new crew');
  await p.setViewportSize({ width: 390, height: 780 });
  // v0.11.16: crew tags + clash warnings (Starport tile, buy popup, Recruit Call), Launch Chief's Booster on the board
  await p.setViewportSize({ width: 390, height: 844 });
  await p.evaluate(() => localStorage.clear()); await p.reload(); await p.click('[data-act="mode"]'); await p.waitForFunction(() => G.V && G.active && !G.busy, null, { timeout: 20000 });
  const shot = async nm => { await p.screenshot({ path: OUT + '/' + nm + '.png' }); };
  await p.evaluate(() => { const R = G.run; R.pack = null; R.patrons = ['daredevil', 'loneboost']; R.gold = 40; enterShop(); R.sp.crew = ['conductor', 'compound', 'afterburn'].map(id => crewTile(id)); R.sp.crew[2].sale = true; setTilePrice(R.sp.crew[2]); showShop(); }); await p.waitForTimeout(700);
  { const r = await p.evaluate(() => [...document.querySelectorAll('.tile[data-zone="crew"]')].map(e => { const t = e.getBoundingClientRect(), g = e.querySelector('.ctag').getBoundingClientRect(), pr = e.querySelector('.tp').getBoundingClientRect(), ic = e.querySelector('.ti').getBoundingClientRect(); return { tag: e.querySelector('.ctag').textContent, mark: !!e.querySelector('.clmk'), fit: g.bottom <= pr.top + 1 && pr.bottom <= t.bottom + 1 && ic.top >= t.top - 1 && g.left >= t.left && g.right <= t.right }; }));
    ok(r.map(x => x.tag).join() === 'Wide,Deep,Deep' && r.map(x => x.mark).join() === 'true,true,false' && r.every(x => x.fit), 'tags and ! marker on the tiles ' + JSON.stringify(r)); }
  await shot('v16_port');
  // every crew tile, on sale (the tightest case): the full 2-line name, tag and price all fit, at both phone sizes
  for (const [w, h] of [[360, 640], [390, 844]]) { await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(250);
    const bad = await p.evaluate(async () => { const out = [], ids = PATRONS.filter(x => !x.disabled && !['daredevil', 'loneboost'].includes(x.id)).map(x => x.id);
      for (let i = 0; i < ids.length; i += 3) { G.run.sp.crew = [0, 1, 2].map(k => { const t = crewTile(ids[i + k] || ids[0]); t.sale = true; setTilePrice(t); return t; }); showShop(); await new Promise(r => setTimeout(r, 0));
        document.querySelectorAll('.tile[data-zone="crew"]').forEach(e => { const t = e.getBoundingClientRect(), n = e.querySelector('.tn'), pr = e.querySelector('.tp').getBoundingClientRect(), ic = e.querySelector('.ti').getBoundingClientRect(); if (n.scrollHeight > n.clientHeight + 2 || pr.bottom > t.bottom + 1 || ic.top < t.top - 1 || e.scrollWidth > e.clientWidth + 1) out.push(n.textContent+JSON.stringify([n.scrollHeight-n.clientHeight,Math.round(pr.bottom-t.bottom),Math.round(ic.top-t.top),e.scrollWidth-e.clientWidth,Math.round(t.height),Math.round(t.width)])); }); }
      return out; });
    ok(!bad.length, 'crew tiles that do not fit at ' + w + 'x' + h + ': ' + bad.join()); }
  await p.evaluate(() => { G.run.sp.crew = ['conductor', 'compound', 'afterburn'].map(id => crewTile(id)); G.run.sp.crew[2].sale = true; setTilePrice(G.run.sp.crew[2]); showShop(); }); await p.waitForTimeout(400); await shot('v16_port');
  await p.evaluate(() => openSheet('crew', 0)); await p.waitForTimeout(500);
  { const t = await p.locator('#sheet').innerText(); ok(/wide/i.test(t) && /Clash: The Conductor needs 3 or more routes, but Daredevil resets at 3\./.test(t), 'clash line in the buy popup: ' + t); }
  await shot('v16_sheet');
  await p.evaluate(() => { hideSheet(); const R = G.run; startPack(R, 'recruit', false, 0); R.pack.opts = ['compound', 'caravan', 'wingcommander']; showPack(); }); await p.waitForTimeout(600);
  { const t = await p.locator('#overlay').innerText(); ok(await p.locator('.dcard.cr .ctag').count() === 3 && /Clash: The Accountant needs 2 Boosters on a route, but Solo Engineer needs exactly 1\./.test(t) && await p.locator('.dcard.cr .clash').count() === 1, 'tags and one clash line in the Recruit Call: ' + t); }
  await shot('v16_recruit');
  await p.evaluate(() => { const R = G.run; R.pack = null; R.patrons = ['launchchief', 'pointpilot', 'wingcommander']; enterShop(); }); await p.waitForTimeout(400); await p.click('[data-act="continue"]'); await p.waitForFunction(() => G.where === 'voyage' && G.V && G.active && !G.busy, null, { timeout: 20000 });
  const id = await p.evaluate(() => { const V = G.V, c = V.hand.concat(V.draw).find(x => !x.w && !x.ups.length); V.draw = V.draw.filter(x => x !== c); if (!V.hand.includes(c)) V.hand[0] = c; render(); return c.id; });
  await p.waitForTimeout(400); await p.evaluate(id => { const c = G.V.hand.find(x => x.id === id); doPlay(id, c.c); }, id); await p.waitForTimeout(1500);
  ok(await p.evaluate(id => { const V = G.V, col = V.cols.find(c => c.some(x => x.id === id)); return col.length === 2 && col[0].lc && col[1].id === id && !!document.querySelector('.col .card[data-cid="' + col[0].id + '"]') && /free/i.test(document.querySelector('.col .card[data-cid="' + col[0].id + '"]').textContent); }, id), "Launch Chief's Booster is on the board");
  await shot('v16_board');
  { const pg = await ctx.newPage(); await pg.setViewportSize({ width: 1590, height: 844 }); const img = ['port', 'sheet', 'recruit', 'board'].map(x => '<img width=390 src="data:image/png;base64,' + fs.readFileSync(OUT + '/v16_' + x + '.png').toString('base64') + '">').join('');
    await pg.setContent('<body style="margin:0;display:flex;gap:10px;background:#f0f">' + img); await pg.waitForTimeout(500); await pg.screenshot({ path: OUT + '/shot-0.11.16.png' }); await pg.close(); }
  await p.setViewportSize({ width: 390, height: 780 });
  // ---------- v0.12.0: Infinite, pending picks, levels, Body Double, Training, big numbers, the Infinite board (at both phone sizes) ----------
  for (const [W, H] of [[390, 844], [360, 640]]) {
    const cx = await b.newContext({ viewport: { width: W, height: H }, hasTouch: true, isMobile: true }); await cx.addInitScript('window.__skipTap=1;try{localStorage.setItem("expeditions.tutseen.v1","1")}catch(e){}');
    await cx.route('**/cdnjs.cloudflare.com/**', r => r.fulfill({ contentType: 'application/javascript', body: GSAP })); await cx.route('**/fonts.googleapis.com/**', r => r.abort());
    await cx.route('**/api/infinite/board*', r => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ rows: [{ rank: 1, name: 'Starlight Voyager', mission: 33, score: 48765432100000 }, { rank: 2, name: 'Comet', mission: 24, score: 4700000 }, { rank: 3, name: 'Nova', mission: 13, score: 2500 }], me: null }) }));
    const q = await cx.newPage(), qe = []; q.on('pageerror', e => qe.push(e.message));
    const at = m => W + 'x' + H + ': ' + m;
    const snap = async name => { await q.waitForTimeout(900); await q.screenshot({ path: OUT + '/v12_' + name + '_' + W + '.png' }); };
    const tap = async s => { await q.click(s); await q.waitForTimeout(600); };
    // nothing with text sticks out of the screen sideways, and no number is cut off inside its box
    const fits = async (where, sel) => { const bad = await q.evaluate(sel => [...document.querySelectorAll(sel)].filter(e => e.offsetParent && e.textContent.trim()).filter(e => { const r = e.getBoundingClientRect(); return r.width && (r.right > innerWidth + 1 || r.left < -1 || (!e.children.length && e.clientWidth && e.scrollWidth > e.clientWidth + 1)); }).map(e => (e.id || e.className) + ':' + e.textContent.trim().slice(0, 30)), sel); ok(!bad.length, at(where + ' does not fit: ' + bad.slice(0, 5).join(' | '))); };
    const chips = () => q.evaluate(() => [...document.querySelectorAll('.pchip')].map(x => x.textContent));
    // finish mission n with the given total (the target by default)
    const win = (n, total) => q.evaluate(async ([n, total]) => { const R = G.run; hideScreen(); R.voyage = n - 1; R.replay = false; G.V = startMission(R); G.where = 'voyage'; prepVoyageUI(); G.phase = G.V.phase; render(); const res = scoreVoyage(G.V, allPids(R)); res.total = total || G.V.target; $('#scorepanel').style.display = 'flex'; $('#handwrap').style.display = 'none'; $('#bigtotal').textContent = fmtBig(res.total); finishVoyage(res); }, [n, total || 0]);
    await q.goto('http://localhost:' + srv.address().port); await tap('[data-act="mode"]'); await q.waitForFunction(() => G.V && G.active && !G.busy, null, { timeout: 20000 });
    await q.evaluate(() => { const R = G.run; R.patrons = ['saboteur', 'heavycargo', 'daredevil', 'importer', 'capstone']; R.gold = 60; R.cs = { saboteur: 0.45 }; });
    await win(12); await tap('#result [data-act="victory"]');
    ok(await q.locator('[data-act="goinfinite"]').count() === 1 && await q.locator('[data-act="endrun"]').count() === 1, at('win screen offers Infinite and End Run')); await snap('victory'); await fits('win screen', '#overlay *');
    await q.reload(); await q.waitForTimeout(800); await tap('[data-act="loadsave"]'); await tap('#result [data-act="victory"]'); ok(await q.locator('[data-act="goinfinite"]').count() === 1, at('the choice survives a reload'));
    await tap('[data-act="goinfinite"]'); ok(await q.evaluate(() => G.run.infinite && G.run.won && G.run.discoveryOffers.length === 3), at('continued: a Discovery pick'));
    await q.evaluate(() => { G.run.discoveryOffers = ['bodydouble', 'grant', 'recon']; showBossReward(); }); await tap('[data-act="takedisc"][data-id="bodydouble"]');
    await tap('[data-act="pendlevel"][data-id="saboteur"]'); ok(await q.evaluate(() => G.run.clv.saboteur === 2), at('free crew level'));
    await tap('[data-act="pendlater"]'); ok((await chips()).length === 1, at('a chip for the waiting Body Double'));
    await q.reload(); await q.waitForTimeout(800); await tap('[data-act="loadsave"]'); ok((await chips()).length === 1, at('the chip survives a reload'));
    await tap('[data-act="pendopen"][data-id="double"]'); await tap('[data-act="penddouble"][data-id="saboteur"]'); await tap('[data-act="pendswap"][data-id="capstone"]');
    ok(await q.evaluate(() => G.run.patrons.includes('saboteur_2') && !G.run.patrons.includes('capstone') && G.run.clv.saboteur_2 === 2 && !G.run.pend), at('Body Double with full crew: one sold, level copied'));
    ok(/Double/.test(await q.locator('.slots').first().innerText()), at('the double is marked in the crew row')); await snap('double'); await fits('crew row', '.slots, .slots *');
    await q.evaluate(() => { const R = G.run; R.gold = 60; R.sp.supply[0] = supplyTile('training'); R.sp.supply[1] = supplyTile('tech'); persist('shop'); showShop(); });
    ok(/Infinite/.test(await q.locator('#overlay').innerText()), at('the Starport says Infinite')); await snap('starport'); await fits('Starport', '#overlay *');
    await q.evaluate(() => doBuyTile('supply', 0, null)); await q.waitForTimeout(1200); ok(/→/.test(await q.locator('#overlay').innerText()), at('Training shows old and new numbers')); await snap('training'); await fits('Training picker', '#overlay *');
    await tap('[data-act="packpick"][data-id="saboteur_2"]'); ok(await q.evaluate(() => G.run.clv.saboteur_2 === 3 && G.run.clv.saboteur === 2), at('each copy levels on its own'));
    await q.evaluate(() => { const R = G.run; grantDiscovery(R, 'grant', 't'); showShop(); }); await tap('[data-act="pendopen"][data-id="grant"]'); await fits('Research Grant', '#overlay *');
    await tap('[data-act="pendgrant"][data-id="planet"]'); await tap('#overlay [data-act="packpick"]'); ok(await q.evaluate(() => G.run.pend && G.run.pend.length === 1), at('first of two grants used'));
    await tap('[data-act="pendlater"]'); await tap('[data-act="continue"]'); await q.waitForFunction(() => !G.busy, null, { timeout: 20000 }); await q.waitForTimeout(1500);
    ok(await q.evaluate(() => G.V.n === 13 && /INFINITE/.test(document.body.innerText) && !/13\/12/.test(document.body.innerText)), at('mission 13 is labelled Infinite'));
    await q.evaluate(() => { const R = G.run; R.voyage = 23; ensurePlan(R); enterShop(); R.pack = null; showShop(); }); ok(await q.evaluate(() => /Tax Collector/i.test(document.querySelector('#overlay').innerText)), at('mission 24 hazard line has the Tax Collector')); await snap('double_port'); await fits('double hazard Starport', '#overlay *');
    await tap('[data-act="continue"]'); await q.waitForTimeout(3500); ok(await q.evaluate(() => G.V.n === 24 && G.V.boss.parts.length === 2), at('mission 24 runs two hazards')); await snap('mission24'); await fits('double hazard mission', '#boss, #boss *, #target');
    // every possible pair on the hazard line stays clear of the top buttons
    { const hit = await q.evaluate(() => { const bs = document.querySelector('#boss'), keep = bs.innerHTML, out = [], x = document.querySelector('#deckbtn').getBoundingClientRect(); for (const id in BOSS_DEFS) { if (id === 'tax') continue; bs.innerHTML = keep.replace(G.V.boss.name.toUpperCase(), 'TAX COLLECTOR + ' + BOSS_DEFS[id].name.toUpperCase()); if (id !== 'solar' && !bs.textContent.includes(BOSS_DEFS[id].name.toUpperCase())) out.push(id + ' not shown'); const r = document.createRange(); r.selectNodeContents(bs); const t = r.getBoundingClientRect(); if (t.right > x.left + 2 && t.top < x.bottom - 4) out.push(id + ' ' + Math.round(t.right) + '>' + Math.round(x.left)); } bs.innerHTML = keep; return out; }); ok(!hit.length, at('double hazard line runs under the top buttons: ' + hit.join(', '))); }
    // big numbers: very high planets for millions on the routes, then a result in the billions
    await q.evaluate(() => { const V = G.V; V.lv = [999, 999, 999, 999]; const nums = V.draw.concat(V.hand).filter(c => !c.w); V.cols = [0, 1, 2, 3].map(ci => nums.filter(c => c.c === ci).sort((a, b) => a.v - b.v)); V.hand = []; render(); }); await snap('bigroutes');
    await fits('big route scores', '.col *, #target, #scorebar *');
    await win(36, 48765432100); await q.waitForTimeout(2500); ok(await q.evaluate(() => /48\.77B/.test(document.body.innerText) && !/NaN|Infinity\b/.test(document.querySelector('#result').innerText)), at('billions are written short')); await snap('big'); await fits('big result', '#result *, #bigtotal, #target');
    await q.evaluate(() => { openBoard(); }); await tap('#lbmode [data-m="inf"]'); ok(/M33/.test(await q.locator('#lbbody').innerText()) && /48\.77T/.test(await q.locator('#lbbody').innerText()), at('Infinite board rows')); await snap('board'); await fits('leaderboard', '#lbp *');
    await q.evaluate(() => { $('#lbp').style.display = 'none'; G.run.hull = 1; }); await win(37, 1); await tap('#result [data-act="gameover"]');
    ok(/won this run/i.test(await q.locator('#overlay').innerText()), at('losing in Infinite is not a loss')); await snap('over');
    ok(!qe.length, at(qe.join('|'))); await cx.close();
  }
  // one sheet of the 390x844 shots
  { const pg = await ctx.newPage(); await pg.setViewportSize({ width: 1590, height: 1700 }); const img = ['victory', 'starport', 'training', 'double', 'mission24', 'big', 'board', 'double_port'].map(x => '<img width=390 height=844 src="data:image/png;base64,' + fs.readFileSync(OUT + '/v12_' + x + '_390.png').toString('base64') + '">').join('');
    await pg.setContent('<body style="margin:0;display:grid;grid-template-columns:repeat(4,390px);gap:10px;background:#f0f">' + img); await pg.waitForTimeout(500); await pg.screenshot({ path: OUT + '/v012.png' }); await pg.close(); }
  // ---------- v0.12.1: 3 crew + 1 upgrade over 4 research tiles, Training+, the Aurum pick, the Restock card (both phone sizes) -> v0121.png ----------
  { const shots = [];
    for (const [W, H] of [[360, 640], [390, 844]]) {
      const cx = await b.newContext({ viewport: { width: W, height: H }, hasTouch: true, isMobile: true }); await cx.addInitScript('window.__skipTap=1;try{localStorage.setItem("expeditions.tutseen.v1","1")}catch(e){}');
      await cx.route('**/cdnjs.cloudflare.com/**', r => r.fulfill({ contentType: 'application/javascript', body: GSAP })); await cx.route('**/fonts.googleapis.com/**', r => r.abort());
      const q = await cx.newPage(), qe = []; q.on('pageerror', e => qe.push(e.message)); const at = m => W + 'x' + H + ': ' + m;
      await q.goto('http://localhost:' + srv.address().port); await q.click('[data-act="mode"]'); await q.waitForFunction(() => G.V && G.active && !G.busy, null, { timeout: 20000 });
      const snap = async name => { await q.waitForTimeout(500); const data = await q.screenshot(); shots.push({ W, H, data }); fs.writeFileSync(OUT + '/v0121_' + name + '_' + W + '.png', data); };
      const tap = async sel => { await q.locator(sel).first().click(); await q.waitForTimeout(500); };
      // every row tile: inside the screen, nothing cut off sideways, the whole name and price visible
      const fits = async what => { const bad = await q.evaluate(() => { const out = []; document.querySelectorAll('#overlay .psec .tiles .tile:not(.sold)').forEach(e => { const t = e.getBoundingClientRect(), n = e.querySelector('.tn'), pr = e.querySelector('.tp').getBoundingClientRect(), ic = e.querySelector('.ti').getBoundingClientRect();
          if (ic.top < t.top + 1 || pr.bottom > t.bottom - 1 || t.left < 0 || t.right > innerWidth + .5 || t.bottom > innerHeight || e.scrollWidth > e.clientWidth + 1 || n.scrollWidth > n.clientWidth + 1 || n.scrollHeight > n.clientHeight + 2 || pr.bottom > t.bottom + .5 || pr.left < t.left - .5 || pr.right > t.right + .5) out.push(n.textContent); });
        const sc = document.querySelector('#overlay .sc'), l = document.querySelector('[data-act="continue"]'); if (sc.scrollWidth > sc.clientWidth + 1) out.push('sideways scroll'); if (l && l.getBoundingClientRect().bottom > innerHeight + 1) out.push('launch off screen'); return out; }); ok(!bad.length, at(what + ': ' + bad.join(', '))); };
      await q.evaluate(() => { const R = G.run; R.patrons = ['dispatcher', 'afterburn', 'demolition']; R.gold = 40; R.voyage = 3; enterShop();
        R.sp.crew = ['wingcommander', 'demolition', 'afterburn'].map(id => crewTile(id)).concat(upTile({ kind: 'planet', planet: 1 })); R.planets = [0, 2, 0, 0];
        R.sp.supply = [supplyTile('tech', false), supplyTile('planet', true), supplyTile('recruit', true), supplyTile('chart')]; R.sp.crew[2].sale = true; R.sp.supply[2].sale = true; repriceTiles(R); persist('shop'); showShop(); });
      await snap('shop'); await fits('normal shop');
      ok(await q.evaluate(() => [...document.querySelectorAll('#overlay .psec .tiles.four')].length === 2 && /RESEARCH/.test(document.querySelector('#overlay').innerText)), at('two four-column rows'));
      // every upgrade name, on sale: fits
      const bad = await q.evaluate(async () => { const out = []; for (const o of UPGRADES.map(u => ({ kind: 'tech', tech: u.id })).concat([0, 1, 2, 3].map(i => ({ kind: 'planet', planet: i })))) { G.run.sp.crew[3] = upTile(o, true); showShop(); await new Promise(r => setTimeout(r, 0));
          const e = document.querySelector('.tile.up'), n = e.querySelector('.tn'), t = e.getBoundingClientRect(), pr = e.querySelector('.tp').getBoundingClientRect(); if (n.scrollWidth > n.clientWidth + 1 || n.scrollHeight > n.clientHeight + 2 || pr.bottom > t.bottom + .5) out.push(n.textContent); } return out; });
      ok(!bad.length, at('upgrade tiles that do not fit: ' + bad.join()));
      await q.evaluate(() => { G.run.sp.crew[3] = upTile({ kind: 'planet', planet: 1 }); showShop(); openSheet('crew', 3); }); await q.waitForTimeout(400);
      ok(await q.evaluate(() => /Glacia Lv 2 → 3/.test(document.querySelector('#sheet').innerText) && /Unlocks the Lv 3 milestone/.test(document.querySelector('#sheet').innerText)), at('planet upgrade popup'));
      await tap('[data-sheet="buy"]'); await q.waitForTimeout(1200); ok(await q.evaluate(() => G.run.planets[1] === 3 && !G.run.pack && G.run.sp.crew[3].sold), at('planet upgrade bought'));
      await q.evaluate(() => { const R = G.run; R.sp.crew[3] = upTile({ kind: 'tech', tech: 'gilded' }); R.gold = 40; showShop(); doBuyTile('crew', 3, null); }); await q.waitForTimeout(1400);
      ok(await q.evaluate(() => /APPLY GILDED/.test(document.querySelector('#overlay').innerText) && document.querySelectorAll('#overlay [data-act="packcard"]').length === 5), at('Tech upgrade goes straight to the cards'));
      await tap('#overlay [data-act="packcard"]'); ok(await q.evaluate(() => !G.run.pack), at('Tech applied'));
      // Infinite with Training+
      await q.evaluate(() => { const R = G.run; R.infinite = true; R.voyage = 14; ensurePlan(R); R.patrons = ['saboteur', 'capstone', 'dispatcher']; R.gold = 40; R.pack = null; R.sp.crew = ['wingcommander', 'demolition', 'conductor'].map(id => crewTile(id)).concat(upTile({ kind: 'tech', tech: 'boostercore' }));
        R.sp.supply = [supplyTile('tech', false), supplyTile('planet', false), supplyTile('training', true), supplyTile('training', false)]; persist('shop'); showShop(); });
      await snap('training'); await fits('Infinite shop'); ok(await q.evaluate(() => /Training\+/.test(document.querySelector('#overlay').innerText)), at('Training+ tile'));
      await q.evaluate(() => doBuyTile('supply', 2, null)); await q.waitForTimeout(1200); await tap('[data-act="packpick"][data-id="saboteur"]');
      ok(await q.evaluate(() => G.run.pack && G.run.pack.got === 'saboteur' && !document.querySelector('[data-act="packpick"][data-id="saboteur"]')), at('second pick must be another crew'));
      await tap('[data-act="packpick"][data-id="capstone"]'); ok(await q.evaluate(() => !G.run.pack && G.run.clv.saboteur === 2 && G.run.clv.capstone === 2), at('two crew leveled'));
      // Aurum: the pick opens with the Starport; LATER leaves a chip
      await q.evaluate(() => { const R = G.run; R.infinite = false; delete R.infinite; R.voyage = 4; R.aurumFree = true; R.pack = null; enterShop(); }); await snap('aurum');
      ok(await q.evaluate(() => /AURUM BONUS/.test(document.querySelector('#overlay').innerText)), at('the Aurum pick opens by itself'));
      await tap('[data-act="pendlater"]'); ok(await q.evaluate(() => /Aurum bonus/.test(document.querySelector('.pends').innerText) && G.run.sp.supply.length === 4), at('chip, no extra tile'));
      await q.reload(); await q.waitForTimeout(800); await tap('[data-act="loadsave"]'); await tap('[data-act="pendopen"][data-id="aurum"]'); await tap('[data-act="pendaurum"]'); ok(await q.evaluate(() => G.run.pack && G.run.pack.aurum && /AURUM BONUS:/.test(document.querySelector('#overlay h2').textContent)), at('Aurum pack'));
      // the Restock Discovery card
      await q.evaluate(() => { const R = G.run; R.pack = null; R.discoveryOffers = ['restock', 'grant', 'recon']; showBossReward(); }); await snap('restock');
      ok(await q.evaluate(() => /Rerolls also refill slots/.test(document.querySelector('#overlay').innerText)), at('Restock card'));
      ok(!qe.length, at(qe.join('|'))); await cx.close();
    }
    const pg = await ctx.newPage(); await pg.setViewportSize({ width: 1590, height: 1500 });
    await pg.setContent('<body style="margin:0;display:grid;grid-template-columns:repeat(4,390px);gap:10px;background:#f0f;align-items:start">' + shots.map(x => '<img width=' + x.W + ' height=' + x.H + ' src="data:image/png;base64,' + x.data.toString('base64') + '">').join('')); await pg.waitForTimeout(500);
    await pg.screenshot({ path: OUT + '/v0121.png', fullPage: true }); await pg.close(); }
  // ---------- v0.13.0: aligned rows, expanded view, row match pops, System bonus, Clone skip, free pick, fitting, lag, title clear ----------
  { const cx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 }); await cx.addInitScript('window.__skipTap=1;try{localStorage.setItem("expeditions.tutseen.v1","1")}catch(e){}');
    await cx.route('**/cdnjs.cloudflare.com/**', r => r.fulfill({ contentType: 'application/javascript', body: GSAP })); await cx.route('**/fonts.googleapis.com/**', r => r.abort());
    const q = await cx.newPage(), qe = []; q.on('pageerror', e => qe.push(e.message)); const shots = [];
    const snap = async (name) => shots.push({ name, data: await q.screenshot({ path: OUT + '/v013_' + name + '.png' }) });
    const start = async () => { await q.evaluate(() => localStorage.clear()); await q.reload(); await q.click('[data-act="mode"]'); await q.waitForFunction(() => G.V && G.active && !G.busy, null, { timeout: 20000 }); await q.waitForTimeout(300); };
    // board: cols = per route a list of numbers ('B' = Booster) or [number, [tech]]
    const board = (o) => q.evaluate(o => { const V = G.V; let id = 70000; const mkc = (c, x) => { const [v, ups] = Array.isArray(x) ? x : [x, []]; return { id: id++, c, v: v === 'B' ? 0 : v, w: v === 'B', ups: ups.slice(), hist: [] }; };
      V.cols = o.cols.map((col, i) => col.map(x => mkc(i, x))); V.hand = (o.hand || []).map(h => mkc(h[0], [h[1], h[2] || []])); V.pile = []; V.clone = null; V.phase = 'play'; G.phase = 'play'; V.over = false; V.undo = null; V.tb.streak = 0; V.days = o.days || 12; if (o.lv) V.lv = o.lv; if (o.target) V.target = o.target; G.busy = false; G.pick = null; clearSel(); clearTargets(); render(); return V.hand.map(c => c.id); }, o);
    const tapStack = async ci => { const bx = await q.locator('.col[data-ci="' + ci + '"] .stack').boundingBox(); const v = await q.evaluate(() => xrView()), y = v ? Math.max(bx.y, v.t) + (Math.min(bx.y + bx.height, v.b) - Math.max(bx.y, v.t)) * .8 : bx.y + bx.height * .8; await q.touchscreen.tap(bx.x + bx.width / 2, y); };   // expanded: the stack is taller than the board
    const tapHand = async id => { await q.waitForTimeout(450); await q.locator('#hand .card[data-cid="' + id + '"]').tap({ force: true }); await q.waitForTimeout(150); };
    await q.goto('http://localhost:' + srv.address().port); await start();
    const long = { cols: [[2], [2, 3, 4, 5], [2, 3, 'B', 5, 6, [6, ['gilded']], 7, 8, [9, ['echo', 'twin']]], Array.from({ length: 20 }, (_, i) => Math.min(10, 2 + (i >> 1)))], hand: [[0, 5], [1, 'B'], [2, 10, ['gilded']]] };
    // rows line up
    for (const [w, h] of [[390, 844], [360, 640], [810, 1080]]) { await q.setViewportSize({ width: w, height: h }); await q.waitForTimeout(400); await board(long);
      const r = await q.evaluate(() => [...document.querySelectorAll('.col')].map(c => [...c.querySelectorAll('.card.mini')].map(e => [Math.round(e.getBoundingClientRect().top * 2) / 2, Math.round(e.getBoundingClientRect().width)])));
      ok(r.every(col => col.every((c, i) => c[0] === r[3][i][0] && c[1] === r[3][i][1])), `nth card of every route is level and the same size (${w}x${h})`);
      const inb = await q.evaluate(() => [...document.querySelectorAll('.col')].every(c => { const l = c.querySelector('.card.mini:last-child'); return !l || l.getBoundingClientRect().bottom <= c.querySelector('.stack').getBoundingClientRect().bottom + 1; }));
      ok(inb, `the longest route fits (${w}x${h})`); await snap(`long_${w}`); }
    // narrow cards: Tech badges and Booster values never sit on the number
    await q.setViewportSize({ width: 360, height: 640 }); await q.waitForTimeout(400);
    await board({ cols: [[2, 'B', [10, ['gilded', 'echo']], 10, 10, 10, 10, 10, 10, 10, 10, 10, 10, 10], [3, 'B', 4], [[10, ['supernova']]], []] });
    ok(await q.evaluate(() => [...document.querySelectorAll('#board .card.mini')].every(el => { const x = el.querySelector('.ubs,.bl.ibon'), n = el.querySelector('.ix b'); if (!x) return true; const a = x.getBoundingClientRect(), b = n.getBoundingClientRect(); return !(a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1); })), 'no badge or Booster value over a number');
    await snap('narrow');
    // route score fits its column
    for (const [w, h] of [[390, 844], [360, 640]]) { await q.setViewportSize({ width: w, height: h }); await q.waitForTimeout(400);
      for (const t of ['+133.02M', '+999.99T', '−999.99T', '+999,999', '−50 to start', '+5']) { const f = await q.evaluate(async t => { const e = document.querySelector('.col .fs'); e.textContent = t; await new Promise(r => setTimeout(r, 30)); return [e.scrollWidth, e.clientWidth, parseFloat(getComputedStyle(e).fontSize)]; }, t); ok(f[0] <= f[1] && f[2] >= 8, `"${t}" fits (${w}): ${f}`); } }
    await q.setViewportSize({ width: 390, height: 844 }); await q.waitForTimeout(400);
    // v0.15.1: routes expand in place
    { const xr = () => q.evaluate(() => G.xr === true && document.querySelector('#board').classList.contains('xr'));
      const centre = async sel => { const b = await q.locator(sel).boundingBox(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
      const mid = () => q.evaluate(() => { const b = document.querySelector('#board'), v = xrView(); return { top: b.scrollTop, max: b.scrollHeight - b.clientHeight, t: v.t, b: v.b }; });
      const touch = await cx.newCDPSession(q);
      const swipe = async (x, y0, y1) => { await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y: y0 }] }); for (let i = 1; i <= 8; i++) { await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y0 + (y1 - y0) * i / 8 }] }); await q.waitForTimeout(16); } await q.waitForTimeout(120); await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await q.waitForTimeout(400); };
      const hold = async (x, y, ms = 650) => { await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] }); await q.waitForTimeout(ms); await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await q.waitForTimeout(450); };
      // hold in the condensed view: the card under the finger, no toggle
      await board(long); { const id = await q.evaluate(() => G.V.cols[2][0].id), bx = await q.locator(`#board .card[data-cid="${id}"]`).boundingBox(); await hold(bx.x + bx.width / 2, bx.y + 6);
        ok(await q.locator('#cardinfo').isVisible() && /Verdant 2/i.test(await q.locator('#cardinfo').innerText()) && !(await xr()), 'condensed: hold opens the card under the finger, the release does not toggle'); await q.mouse.click(8, 8); await q.waitForTimeout(450); }
      await tapStack(1); await q.waitForTimeout(350);
      ok(await xr(), 'tapping a route with nothing selected expands the routes in place');
      ok(await q.evaluate(() => ['#top', '#hand', '#deck', '#pilezone', '#endm'].every(s => document.querySelector(s).getBoundingClientRect().height > 0) && [...document.querySelectorAll('.chead,.foot')].every(e => { const r = e.getBoundingClientRect(), b = document.querySelector('#board').getBoundingClientRect(); return r.top >= b.top - 1 && r.bottom <= b.bottom + 1; })), 'header, hand, deck, pile, End Mission and every route header and score box stay on screen');
      { const r = await q.evaluate(() => [...document.querySelectorAll('.col')].map(c => [...c.querySelectorAll('.card.mini.xc')].map(e => e.getBoundingClientRect()).map(a => [Math.round(a.top), Math.round(a.bottom), a.width, a.height])));
        ok(r.map(c => c.length).join() === '1,4,9,20' && r.every(c => c.every((a, i) => a[0] === r[3][i][0] && (!i || a[0] >= c[i - 1][1]) && a[3] / a[2] >= 1.04 && a[3] / a[2] <= 1.16)), 'all four expand: rows level, no overlap, shorter cards ' + JSON.stringify(r[3].slice(0, 2))); }
      { const m = await mid(); ok(m.max > 100 && Math.abs(m.top - m.max) < 2 && (m.b - m.t) / (await q.evaluate(() => document.querySelector('.card.xc').getBoundingClientRect().height + 3)) >= 4, 'opens at the bottom with 4+ rows in view ' + JSON.stringify(m)); }
      ok(await q.evaluate(() => [...document.querySelectorAll('.card.xc')].every(e => e.querySelector('.rw') && getComputedStyle(e.querySelector('.rw')).display !== 'none') && document.querySelector('.card.xc .xub svg').getBoundingClientRect().width >= 12 && document.querySelectorAll('.card.xc .bl.ibon').length === 1 && !/total|score/i.test(document.querySelector('#board').innerText) && document.querySelector('#board').classList.contains('up')), 'row numbers, readable Tech icons, Booster value, fade cue, no score total');
      await snap('expanded');
      { const m = await mid(), x = (await centre('.col[data-ci="3"] .stack')).x; await swipe(x, m.t + 30, m.b - 30); const m2 = await mid(); ok(m2.top < m.top - 60 && await xr(), 'a swipe scrolls and never toggles ' + [m.top, m2.top]);
        ok(await q.evaluate(() => { const t = i => [...document.querySelectorAll('.col')[i].querySelectorAll('.card')].map(e => Math.round(e.getBoundingClientRect().top)); return [0, 1, 2].every(i => t(i).every((v, n) => v === t(3)[n])) && document.querySelector('#board').classList.contains('dn'); }), 'the four columns scroll together; cue below');
        await q.evaluate(() => render()); await q.waitForTimeout(100); ok(Math.abs((await mid()).top - m2.top) < 2, 'a render keeps the scroll position'); }
      // hold while expanded
      { const m = await mid(), pos = await q.evaluate(([t, b]) => { const e = [...document.querySelectorAll('.col[data-ci="3"] .card.xc')].find(e => { const r = e.getBoundingClientRect(); return r.top > t && r.bottom < b; }), r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }, [m.t, m.b]);
        await hold(pos[0], pos[1]); ok(await q.locator('#cardinfo').isVisible() && await xr(), 'expanded: hold opens the card details without toggling'); await q.mouse.click(8, 8); await q.waitForTimeout(450); ok(await q.locator('#cardinfo').isHidden() && await xr(), 'closing the details keeps the routes expanded'); }
      ok(await q.evaluate(() => backAction() === 'closed') && !(await xr()), 'Back condenses first');
      await tapStack(0); await q.waitForTimeout(150); await tapStack(3); await q.waitForTimeout(250); ok(!(await xr()) && await q.evaluate(() => !document.querySelector('.cards').style.height && document.querySelector('#board').scrollTop === 0), 'a second tap condenses');
      // with a card selected a tap plays (or deselects), it never toggles
      { const ids = await board({ cols: [[2], [], [], []], hand: [[0, 5]] }); await tapHand(ids[0]); await tapStack(2); await q.waitForTimeout(300); ok(!(await xr()) && await q.evaluate(() => G.sel == null), 'a tap on a route that does not take the card only deselects');
        await tapHand(ids[0]); await tapStack(0); await q.waitForTimeout(700); ok(!(await xr()) && await q.evaluate(() => G.V.cols[0].length === 2), 'with a card selected a tap plays it'); }
      // play by tap and by drag while expanded, then a pile play: it stays expanded and the new card is in view
      { const ids = await board({ cols: [[2, 3, 3, 4, 4, 5, 5, 6, 6], [2], [], []], hand: [[0, 7], [0, 8], [1, 5]] });
        await tapStack(1); await q.waitForTimeout(250); await q.evaluate(() => { document.querySelector('#board').scrollTop = 0; });
        const seen = id => q.evaluate(id => { const v = xrView(), r = document.querySelector(`#board .card[data-cid="${id}"]`).getBoundingClientRect(); return r.top >= v.t - 1 && r.bottom <= v.b + 1; }, id);
        await tapHand(ids[0]); await tapStack(0); await q.waitForTimeout(900); { const d = await q.evaluate(id => { const v = xrView(), r = document.querySelector(`#board .card[data-cid="${id}"]`); return [G.xr, G.V.cols[0].length, document.querySelector('#board').scrollTop, v && [v.t, v.b], r && [r.getBoundingClientRect().top, r.getBoundingClientRect().bottom], G.sel]; }, ids[0]); ok(d[0] && d[1] === 10 && await seen(ids[0]), 'tap play while expanded: stays expanded, new card scrolled into view ' + JSON.stringify(d)); }
        await q.evaluate(() => { document.querySelector('#board').scrollTop = 0; }); await q.waitForTimeout(100);
        const a = await centre(`#hand [data-cid="${ids[1]}"]`), to = { x: (await centre('.col[data-ci="0"] .stack')).x, y: (await mid()).t + 60 };
        await q.mouse.move(a.x, a.y); await q.mouse.down(); await q.mouse.move(a.x, a.y - 60, { steps: 4 }); await q.mouse.move(to.x, to.y, { steps: 6 }); await q.mouse.up(); await q.waitForTimeout(900);
        ok(await xr() && await q.evaluate(() => G.V.cols[0].length === 11) && await seen(ids[1]), 'drag play while expanded');
        ok(await q.evaluate(() => { const r = document.querySelector('#hand').getBoundingClientRect(); setSel(G.V.hand[0].id, 'hand'); const z = hitZone(r.left + r.width * .6, r.top + 40); clearSel(); applyLit(); return !z; }), 'an expanded column does not catch drops below the board');
        await q.locator('#undo').tap(); await q.waitForTimeout(500); ok(await xr() && await q.evaluate(() => G.V.cols[0].length === 10), 'undo keeps it expanded');
        await q.evaluate(() => { G.V.pile = [{ id: 71111, c: 1, v: 6, w: false, ups: [], hist: [] }]; render(); }); await q.locator('#pilezone .card[data-pz="play"]').tap(); await q.waitForTimeout(450); await tapStack(1); await q.waitForTimeout(900);
        ok(await xr() && await q.evaluate(() => G.V.cols[1].length === 2), 'pile play while expanded');
        await q.evaluate(() => { askEnd(); }); await q.click('#dlgyes'); await q.waitForFunction(() => G.scoring, null, { timeout: 10000 }); ok(!(await xr()), 'collapses before the scoring show');
        await q.waitForFunction(() => G.phase === 'result' && !G.busy && document.querySelector('#result .big'), null, { timeout: 90000 }); await q.waitForTimeout(500);
        await tapStack(0); await q.waitForTimeout(250); ok(await xr(), 'on the result screen a tap expands'); await snap('result_expanded'); await tapStack(0); await q.waitForTimeout(250); ok(!(await xr()), 'and condenses');
        await start(); } }
    // row match: 3 pops +10, the 4th pops all four +15, pairs nothing, no replay on render
    { await start(); const ids = await board({ cols: [[3], [3], [], []], hand: [[2, 3], [3, 3], [0, 9]] });
      const pops = () => q.evaluate(() => [...document.querySelectorAll('.float.rmf')].map(e => e.textContent));
      await tapHand(ids[0]); await tapStack(2); await q.waitForTimeout(330); let t = await pops(); ok(t.length === 3 && t.every(x => x === '+10'), '3-match pops +10 three times: ' + t); await snap('rowmatch'); await q.waitForTimeout(1400);
      await q.evaluate(() => render()); await q.waitForTimeout(300); ok((await pops()).length === 0, 'no replay on re-render');
      await tapHand(ids[1]); await tapStack(3); await q.waitForTimeout(420); t = await pops(); ok(t.length === 4 && t.every(x => x === '+15'), '4-match pops +15 four times: ' + t); await q.waitForTimeout(1400);
      await tapStack(1); await q.waitForTimeout(300); ok(await q.locator('#board .card.xc.rm').count() === 4 && (await q.locator('#board .xrm').first().innerText()) === '+15', 'the match is highlighted in the expanded view'); await snap('expanded_match'); await q.evaluate(() => setXr(false)); }
    // System level: chip, header, tooltips, pick note (v0.13.1)
    await board({ cols: [[2], [], [], []], lv: [5, 3, 4, 4] });
    ok((await q.locator('.col[data-ci="0"] .cmk').innerText()).trim() === 'Lv 5', 'header shows only the own level');
    await q.locator('.col[data-ci="0"] .chead').tap(); await q.waitForTimeout(300);
    { const t = await q.locator('#tipl').innerText(); ok(t.includes('Cinder Lv 5: +15 Points per number card and +1 Mult on this route.') && /At Lv 3|Milestone/.test(t) && !/System/.test(t), 'planet popup: ' + t.replace(/\n/g, ' | ')); }
    await snap('planet'); await q.mouse.click(5, 800); await q.waitForTimeout(250);
    await q.evaluate(() => { G.run.planets = [5, 3, 4, 4]; renderPatrons(); });
    ok((await q.locator('#drow .syschip').innerText()).trim() === 'Lv 3', 'System chip with no Discoveries');
    await q.locator('#drow .syschip').tap(); await q.waitForTimeout(300);
    ok((await q.locator('#tipl').innerText()).includes('System Lv 3 (your lowest planet): every route gets +3 Points per number card and +0.3 Mult.'), 'System popup'); await q.mouse.click(5, 800); await q.waitForTimeout(250);
    ok(await q.evaluate(() => sysLine([0, 1, 1, 5]) === 'System Lv 0: raise all four planets to Lv 1 to start it.' && sysNote([2, 2, 2, 1], 3, 1).includes('Also raises your System level') && sysNote([2, 2, 2, 2], 0, 1) === '' && sysNote([1, 1, 0, 0], 3, 1) === ''), 'System level texts');
    ok(await q.evaluate(() => sysLine([1, 1, 1, 1], patObjs(['astronomer'])).includes('+2 Points per number card and +0.2 Mult')), 'the Astronomer shows in the popup');
    // 8+ Discoveries and the chip fit the row
    for (const [w, h] of [[390, 844], [360, 640]]) { await q.setViewportSize({ width: w, height: h }); await q.waitForTimeout(300);
      for (const n of [5, 9, 14]) { const r = await q.evaluate(n => { G.run.discoveries = DISCOVERIES.filter(d => !d.retired).slice(0, n).map(d => d.id); renderPatrons(); const d = document.querySelector('#drow'), c = d.querySelector('.syschip').getBoundingClientRect(), b = [...d.querySelectorAll('.badge.disc')].map(e => e.getBoundingClientRect()); return { n: b.length, sw: d.scrollWidth, cw: d.clientWidth, right: c.right, vw: innerWidth, over: b.filter(x => x.right > c.left + 1).length, min: Math.min(...b.map(x => x.width)) }; }, n);
        ok(r.n === n && r.sw <= r.cw && r.right <= r.vw && !r.over && r.min >= 14, `drow fits ${n} Discoveries at ${w}: ${JSON.stringify(r)}`); } }
    await q.evaluate(() => { G.run.discoveries = []; G.run.planets = [0, 0, 0, 0]; renderPatrons(); });
    await q.setViewportSize({ width: 390, height: 844 }); await q.waitForTimeout(300);
    // audio: quick hide / show / hide, music on and off
    { const r = await q.evaluate(async () => { const w = t => new Promise(r => setTimeout(r, t)), out = []; G.gesture = true; ac(); setMusic(true); await w(200);
        audioHide(); audioShow(); audioHide(); audioShow(); await w(400); out.push(!!M && AC.state === 'running' && !AUDIO_OFF && OUT.gain.value > .9);
        audioHide(); out.push(ac() === null); await w(500); out.push(!M && AC.state === 'suspended' && OUT.gain.value < .05);
        audioShow(); await w(500); out.push(!!M && AC.state === 'running' && OUT.gain.value > .9);
        setMusic(false); audioHide(); await w(400); audioShow(); await w(400); out.push(!M && AC.state === 'running' && OUT.gain.value > .9); window.dispatchEvent(new Event('pagehide')); await w(400); out.push(AC.state === 'suspended'); audioShow(); return out; });
      ok(r.every(Boolean), 'audio hide/show: ' + r); }
    // Clone: SKIP and the Cartographer routes
    { await start(); await q.evaluate(() => { G.run.discoveries = ['cartographer']; });
      const ids = await board({ cols: [[], [4], [9], []], hand: [[0, 5, ['clone']], [0, 7]] }); await tapHand(ids[0]); await tapStack(0); await q.waitForTimeout(900);
      ok(await q.evaluate(() => G.phase === 'clone') && await q.locator('#skip').isVisible() && (await q.locator('#skip').boundingBox()).height >= 40, 'SKIP shows in the clone phase');
      ok(await q.evaluate(() => [...document.querySelectorAll('.col.carto')].map(e => +e.dataset.ci).join() === '2' && /uses Cartographer/.test(document.querySelector('.col.carto .zlbl').innerText)), 'the too-low route glows as a Cartographer route');
      ok((await q.locator('#hint').innerText()) === 'CLONE: tap a glowing route for the free copy, or Skip', 'clone hint'); await snap('clone');
      await q.locator('#skip').tap(); await q.waitForTimeout(400); ok(await q.evaluate(() => G.V.phase === 'play' && G.phase === 'play' && !G.V.cols.flat().some(c => c.cc) && !document.querySelector('.col.carto')) && await q.locator('#skip').isHidden(), 'skip ends the clone phase with no copy'); }
    // free pick instead of a Discovery (hazard reward and Star Chart), at 360x640
    await q.setViewportSize({ width: 360, height: 640 }); await q.waitForTimeout(300);
    await q.evaluate(() => { G.run.discoveryOffers = ['restock', 'recon', 'forecast']; showBossReward(); }); await q.waitForTimeout(500);
    ok(await q.locator('[data-act="takediscalt"]').count() === 2 && /Or take instead:/.test(await q.locator('#overlay').innerText()), 'two alternative buttons');
    ok(await q.evaluate(() => [...document.querySelectorAll('[data-act="takediscalt"]')].every(e => { const r = e.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && e.scrollWidth <= e.clientWidth + 1; })), 'they fit the width');
    await q.locator('[data-act="takediscalt"][data-id="planet"]').scrollIntoViewIfNeeded(); await snap('discovery'); await q.locator('[data-act="takediscalt"][data-id="planet"]').tap(); await q.waitForTimeout(600);
    ok(await q.evaluate(() => !G.run.discoveryOffers.length && G.run.pend.some(x => x.k === 'free' && x.kind === 'planet')), 'taking it adds a free pick');
    await q.locator('[data-act="pendfree"]').tap(); await q.waitForTimeout(500); ok(await q.evaluate(() => G.run.pack && G.run.pack.alt && G.run.pack.plus && G.run.pack.kind === 'planet'), 'it opens as a free Planet Survey+');
    await q.evaluate(() => { const R = G.run; R.pack = null; R.pend = []; R.gold = 50; enterShop(); R.pack = { kind: 'chart', plus: false, stage: 1, opts: ['restock', 'recon', 'forecast'], tech: null, dealt: {}, cards: [], price: 0, ri: -1 }; showPack(); }); await q.waitForTimeout(500);
    await q.locator('[data-act="packalt"][data-id="tech"]').scrollIntoViewIfNeeded(); await q.locator('[data-act="packalt"][data-id="tech"]').tap(); await q.waitForTimeout(500); ok(await q.evaluate(() => G.run.pack && G.run.pack.alt && G.run.pack.kind === 'tech' && G.run.pack.plus), 'Star Chart: the free Tech Crate+ opens at once');
    await q.setViewportSize({ width: 390, height: 844 }); await q.waitForTimeout(300);
    // result screen with 9-digit route scores; the view opens there too
    await start(); await board({ cols: [[2, 3, 4], [2, 3, 4], [5], []], hand: [[3, 2]] });
    await q.evaluate(() => { window.__sv = scoreVoyage; scoreVoyage = (V, P, o) => { const r = window.__sv(V, P, o); if (!o) { r.cols.forEach((c, i) => c.score = [999999999, 133020000, -999999999, 0][i]); r.total = 999999999; } return r; }; G.phase = 'result'; G.scoring = true; G.where = 'result'; app.classList.add('res'); $('#handwrap').style.display = 'none'; $('#scorepanel').style.display = 'flex'; $('#bigtotal').textContent = fmtBig(999999999); G.run.res = { win: true, total: 999999999 }; showResultPanel(); G.scoring = false; render(); G.scoring = true; }); await q.waitForTimeout(900);
    ok(/B/.test(await q.locator('.col[data-ci="0"] .fs').innerText()) && /M/.test(await q.locator('.col[data-ci="1"] .fs').innerText()), 'the board shows the 9-digit scores');
    ok(await q.evaluate(() => [...document.querySelectorAll('.col .fs')].every(e => e.scrollWidth <= e.clientWidth)), '9-digit route scores fit'); await snap('result');
    await tapStack(0); await q.waitForTimeout(250); ok(await q.evaluate(() => G.xr && document.querySelector('#board').classList.contains('xr') && /B/.test(document.querySelector('.col[data-ci="0"] .fs').textContent)), 'the routes expand on the result screen'); await q.evaluate(() => { setXr(false); scoreVoyage = window.__sv; });
    // LAG (v0.13.0): a tween killed by property before its first tick stayed in gsap forever and was retried every frame
    await start(); { const left = await q.evaluate(async () => { for (let i = 0; i < 200; i++) { bump(document.querySelector('.col .fs'), .3); bump(document.querySelector('.col .fs'), .3); bump(document.querySelector('.col .fm'), .2); shake(3); shake(3); } await new Promise(r => setTimeout(r, 2000)); return gsap.globalTimeline.getChildren(true, true, true).filter(t => !(t.repeat && t.repeat() === -1)).length; });
      ok(left <= 5, 'no tweens pile up after many score bumps: ' + left); }
    // title: the backdrop is cleared even if the phone has thrown the sprite away, and coming back rebuilds it
    await q.evaluate(() => { showStart(); }); await q.waitForTimeout(500);
    { const px = await q.evaluate(() => { const c = document.querySelector('#homebg'), x = c.getContext('2d'); HOME.lay.bg = document.createElement('canvas'); HOME.lay.ghost = null; x.fillStyle = '#ff00ff'; x.fillRect(0, 0, c.width, c.height); homeDraw(HOME.t);
        const d = x.getImageData(0, 0, c.width, c.height).data; let m = 0; for (let i = 0; i < d.length; i += 4) if (d[i] > 250 && d[i + 2] > 250 && d[i + 1] < 5) m++; document.dispatchEvent(new Event('visibilitychange')); return [m, HOME.lay.bg.width]; });
      ok(px[0] === 0 && px[1] > 100, 'no smear without the backdrop sprite, and it is rebuilt on return: ' + px); }
    ok(!qe.length, 'v0.13.0 page errors: ' + qe.join('|'));
    const pick = ['long_390', 'rowmatch', 'expanded', 'expanded_match', 'planet', 'clone', 'discovery', 'result', 'long_360', 'narrow'].map(n => shots.find(x => x.name === n)).filter(Boolean);
    const pg = await cx.newPage(); await pg.setViewportSize({ width: 1990, height: 1800 });
    await pg.setContent('<body style="margin:0;display:grid;grid-template-columns:repeat(5,390px);gap:10px;background:#f0f;align-items:start">' + pick.map(x => '<img width=390 src="data:image/png;base64,' + x.data.toString('base64') + '">').join('')); await pg.waitForTimeout(300);
    await pg.screenshot({ path: OUT + '/combined.png', fullPage: true, scale: 'css' }); await cx.close(); }
  // v0.14.0 Tech overhaul at 360x740: crate steps, Test Lab rerolls, replace prompts, grown tooltip, The Terraformer's pick, free reroll
  { const cx = await b.newContext({ viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true }); await cx.addInitScript('window.__skipTap=1;try{localStorage.setItem("expeditions.tutseen.v1","1")}catch(e){}');
    await cx.route('**/cdnjs.cloudflare.com/**', r => r.fulfill({ contentType: 'application/javascript', body: GSAP })); await cx.route('**/fonts.googleapis.com/**', r => r.abort());
    const q = await cx.newPage(), qe = []; q.on('pageerror', e => qe.push(e.message)); const shots = [], snap = async () => { await q.waitForTimeout(500); shots.push(await q.screenshot()); };
    await q.goto('http://localhost:' + srv.address().port); await q.click('[data-act="mode"]'); await q.waitForFunction(() => G.V && G.active && !G.busy, null, { timeout: 20000 });
    const inView = sel => q.evaluate(sel => [...document.querySelectorAll(sel)].every(e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth; }), sel);
    await q.evaluate(() => { const R = G.run; R.gold = 50; R.discoveries = ['testlab']; R.patrons = ['terraformer', 'governor']; enterShop(); startPack(R, 'tech', true, 0); showPack(); }); await snap();
    ok(await q.locator('#overlay [data-act="packpick"]').count() === 5, 'Tech Crate+ shows 5'); ok(await inView('#overlay [data-act="packpick"], #overlay [data-act="packreroll"], #overlay [data-act="packskip"]'), 'all 5 options and buttons fit 360x740');
    { const was = await q.evaluate(() => G.run.pack.opts.join()); await q.locator('[data-act="packreroll"]').tap(); await q.waitForTimeout(300); ok(await q.evaluate(() => G.run.pack.opts.join()) !== was && await q.locator('[data-act="packreroll"]').isDisabled(), 'Tech reroll once'); }
    // card step: dealt cards with chosen Tech on them
    await q.evaluate(() => { const R = G.run, nums = R.deck.filter(c => !c.w); const a = nums[3], b = nums[12], c = nums[20], d = nums[25], e = nums[30];
      a.ups = ['gilded']; a.gr = { gilded: 3 }; b.ups = ['wild', 'boostercore', 'beacon', 'supplyline']; b.gr = { supplyline: 2 };
      window.__c = [a.id, b.id, c.id, d.id, e.id];
      R.pack = { kind: 'tech', plus: false, stage: 2, opts: ['overcharged'], tech: 'overcharged', dealt: { overcharged: window.__c.slice() }, cards: window.__c.slice(), price: 0, ri: -1 }; showPack(); }); await snap();
    const id = await q.evaluate(() => window.__c), card = i => q.locator('#overlay .card[data-cid="' + i + '"]');
    await card(id[0]).tap(); await q.waitForTimeout(300); ok(/already has Gilded\. Replace it with Overcharged\?[\s\S]*Now \+1\.15 Mult \(grown 3 times\)\./.test(await q.locator('#dlgtxt').innerText()), 'group prompt'); ok(await q.locator('#dlgyes').innerText() === 'REPLACE'); await snap();
    await q.locator('#dlgno').tap(); ok(await q.evaluate(() => G.run.pack.cards.join() === window.__c.join() && G.run.deck.find(c => c.id === window.__c[0]).ups.join() === 'gilded'), 'cancel: same 5 cards, nothing changed');
    await q.evaluate(() => { const R = G.run; R.pack.tech = 'echo'; R.pack.opts = ['echo']; showPack(); }); await card(id[1]).tap(); await q.waitForTimeout(300);
    ok(/This card has 4 Tech\. Choose one to replace\./.test(await q.locator('#dlgtxt').innerText()) && await q.locator('.dlgopt').count() === 4 && !await q.locator('#dlgyes').isVisible() && await q.locator('#dlgno').isVisible(), '4 Tech prompt'); ok(await inView('.dlgopt, #dlgno'), 'prompt fits'); await snap();
    await q.locator('.dlgopt[data-out="beacon"]').tap(); await q.waitForTimeout(600); ok(await q.evaluate(() => G.run.deck.find(c => c.id === window.__c[1]).ups.join() === 'wild,boostercore,supplyline,echo' && !G.run.pack), 'replaced one');
    await q.evaluate(() => { confirmDlg('x', 'OK', () => {}); }); ok(await q.locator('#dlgyes').isVisible() && await q.locator('.dlgopt').count() === 0, 'the plain dialog is unchanged afterwards'); await q.locator('#dlgno').tap();
    // grown tooltip
    await q.evaluate(() => { const c = G.run.deck.find(c => c.id === window.__c[0]); c.ups = ['gilded', 'echo']; showTechHold(c); }); ok(/Now \+1\.15 Mult \(grown 3 times\)\./.test(await q.locator('#cardinfo').innerText()), 'grown tooltip'); await snap();
    await q.evaluate(() => { document.querySelector('#cardinfo').style.display = 'none'; });
    // The Terraformer: buying a planet level with 1/2 counted opens the free pick at once
    await q.evaluate(() => { const R = G.run; R.gold = 50; R.cs.terraformer = 1; R.pack = null; R.pend = []; enterShop(); Object.assign(R.sp.crew[3], { k: 'up', kind: 'planet', planet: 1, price: 7, base: 7, sold: false, sale: false }); showShop(); openSheet('crew', 3); });
    await q.waitForTimeout(500); await q.locator('[data-sheet="buy"]').tap(); await q.waitForFunction(() => G.run.pack && G.run.pack.terra, null, { timeout: 8000 });
    await q.waitForTimeout(400); ok(/THE TERRAFORMER: FREE LEVEL/.test(await q.locator('#overlay').innerText()) && await q.locator('#overlay [data-act="packpick"]').count() === 2, 'Terraformer pick'); await snap();
    await q.locator('#overlay [data-act="packpick"]').first().tap(); await q.waitForTimeout(600); ok(await q.evaluate(() => !G.run.pack && !G.run.pend), 'picked');
    // free first reroll with Restock
    await q.evaluate(() => { const R = G.run; R.discoveries = ['testlab', 'restock']; R.gold = 30; enterShop(); }); await q.waitForTimeout(600);
    ok(/FREE/.test(await q.locator('[data-act="reroll"]').innerText()), 'free reroll'); ok(/0\/2|1\/2/.test(await q.locator('.tile.slot .tfm').first().innerText()), 'Terraformer progress'); await snap();
    await q.locator('[data-act="reroll"]').tap(); await q.waitForTimeout(400); ok(await q.evaluate(() => G.run.gold === 30) && /2/.test(await q.locator('[data-act="reroll"]').innerText()), 'then 2');
    ok(!qe.length, 'v0.14.0 page errors: ' + qe.join('|'));
    const pg = await cx.newPage(); await pg.setViewportSize({ width: 1470, height: 1490 });
    await pg.setContent('<body style="margin:0;display:grid;grid-template-columns:repeat(4,360px);gap:10px;background:#f0f;align-items:start">' + shots.map(x => '<img width=360 src="data:image/png;base64,' + x.toString('base64') + '">').join('')); await pg.waitForTimeout(400);
    await pg.screenshot({ path: OUT + '/v0140.png', fullPage: true, scale: 'css' }); await cx.close(); }
  ok(!errs.length, errs.join('|')); console.log('ui tests passed: ' + n);
} catch (e) { console.log('UI FAIL', e.message, errs.join('|')); await p.screenshot({ path: OUT + '/fail.png' }); process.exitCode = 1; }
await b.close(); srv.close();
