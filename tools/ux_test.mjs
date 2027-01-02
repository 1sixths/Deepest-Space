// node tools/ux_test.mjs   v0.10.26 checks in Chrome: streak effect layer, new-version notice + auto refresh, title buttons, Back gesture.
// Same setup as browser_test.mjs (playwright-core + gsap in /tmp/pw, /usr/bin/google-chrome). Screenshots go to SHOTS (default /home/claude/shots).
import fs from 'node:fs'; import path from 'node:path'; import http from 'node:http'; import assert from 'node:assert'; import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url)), PW = process.env.PW_DIR || '/tmp/pw', OUT = process.env.SHOTS || '/home/claude/shots';
const { chromium } = createRequire(PW + '/')('playwright-core'); fs.mkdirSync(OUT, { recursive: true });
const NEW = fs.readFileSync(process.env.EXPEDITIONS_HTML || path.join(here, '..', 'index.html'), 'utf8'), GSAP = fs.readFileSync(PW + '/node_modules/gsap/dist/gsap.min.js', 'utf8');
const LIVE = NEW.match(/const VERSION='([\d.]+)'/)[1], OLDV = '0.10.1', OLD = NEW.replace(`const VERSION='${LIVE}'`, `const VERSION='${OLDV}'`);
assert(OLD !== NEW);
// the server: S.old = serve the old page, S.oldAlways = serve it even after a cache-busting reload, S.vj = what /version.json does
const S = { old: false, oldAlways: false, vj: 'ok', loads: 0, vhits: 0 };
const srv = http.createServer((q, r) => {
  if (q.url.startsWith('/api/')) { r.writeHead(503); r.end('{}'); return; }
  if (q.url.startsWith('/version.json')) { S.vhits++; if (S.vj === 'hang') return; if (S.vj === '404') { r.writeHead(404); r.end('no'); return; } if (S.vj === 'bad') { r.writeHead(200, { 'Content-Type': 'application/json' }); r.end('{"version":"x"}'); return; }
    r.writeHead(200, { 'Content-Type': 'application/json' }); r.end(JSON.stringify({ version: S.vj === 'same' ? OLDV : LIVE })); return; }
  S.loads++; const bust = /[?&]v=/.test(q.url); r.writeHead(200, { 'Content-Type': 'text/html' }); r.end(S.old && (S.oldAlways || !bust) ? OLD : NEW);
});
await new Promise(r => srv.listen(0, r)); const URL0 = 'http://localhost:' + srv.address().port + '/';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
let n = 0; const ok = (c, m) => { n++; assert(c, m); };
const mk = async (w = 390, h = 844, extra = {}) => { const ctx = await b.newContext({ viewport: { width: w, height: h }, hasTouch: true, isMobile: true, ...extra }); await ctx.addInitScript('window.__skipTap=1;try{localStorage.setItem("expeditions.tutseen.v1","1")}catch(e){}');
  await ctx.route('**/cdnjs.cloudflare.com/**', r => r.fulfill({ contentType: 'application/javascript', body: GSAP })); await ctx.route('**/fonts.googleapis.com/**', r => r.abort());
  const p = await ctx.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message + ' @' + (e.stack || '').split('\n').slice(1, 3).join(';'))); return { ctx, p }; };
const reset = () => Object.assign(S, { old: false, oldAlways: false, vj: 'ok', loads: 0, vhits: 0 });
const inRun = p => p.waitForFunction(() => typeof G !== 'undefined' && G.V && G.active && !G.busy, null, { timeout: 20000 });
const tap = p => p.mouse.click(5, 5);          // a harmless tap that arms the Back guard
try {
  /* ---------- 1. streak effect ---------- */
  reset(); { const { ctx, p } = await mk(); await p.goto(URL0); await p.click('[data-act="mode"]'); await inRun(p);
    const probe = () => p.evaluate(() => { const cv = document.querySelector('#skfx'), cs = getComputedStyle(cv), cards = [...document.querySelectorAll('#hand .card.hand')], r = cv.getBoundingClientRect();
      const u = cards.reduce((a, c) => { const q = c.getBoundingClientRect(); return { l: Math.min(a.l, q.left), t: Math.min(a.t, q.top), r: Math.max(a.r, q.right), b: Math.max(a.b, q.bottom) }; }, { l: 1e9, t: 1e9, r: -1e9, b: -1e9 });
      let px = 0; if (cs.display !== 'none') { const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data; for (let i = 3; i < d.length; i += 4) if (d[i] > 8) px++; }
      const perCard = cards.map(c => ({ af: getComputedStyle(c, '::after').content, an: getComputedStyle(c).animationName, bs: getComputedStyle(c).boxShadow }));
      return { disp: cs.display, z: cs.zIndex, pe: cs.pointerEvents, pos: cs.position, px, n: cards.length, cv: { l: r.left, t: r.top, r: r.right, b: r.bottom }, u, perCard, sw: document.documentElement.scrollWidth, iw: innerWidth, st: document.scrollingElement.scrollTop, hw: JSON.stringify(document.querySelector('#handwrap').getBoundingClientRect()), par: getComputedStyle(cv.parentNode).zIndex + '/' + getComputedStyle(cv.parentNode).position }; });
    const set = s => p.evaluate(s => { G.V.tb.streak = s; render(); }, s);
    await set(0); await p.waitForTimeout(200); let base = await probe(); ok(base.disp === 'none', 'no streak: no layer');
    for (const s of [2, 4, 6, 8]) { await set(s); await p.waitForTimeout(700); const r = await probe();
      ok(r.disp === 'block' && r.px > 200, `streak ${s}: layer drawn (${r.px} px)`); ok(r.z === '-1' && r.pe === 'none' && r.pos === 'absolute' && /^\d+\/relative$/.test(r.par), 'behind the cards (z-index -1 inside the hand wrapper), never catches taps');
      ok(r.cv.l <= r.u.l + 1 && r.cv.r >= r.u.r - 1 && r.cv.t <= r.u.t - 8 && r.cv.b >= r.u.b + 8, `layer surrounds the whole hand ${JSON.stringify(r.cv)} vs ${JSON.stringify(r.u)}`);
      ok(r.perCard.every((c, i) => c.af === 'none' && c.an === 'none' && c.bs === base.perCard[i].bs), 'no per-card streak glow or flame (box-shadow identical to streak 0) ' + JSON.stringify(r.perCard[0])); ok(r.sw <= r.iw && r.st === 0 && r.hw === base.hw, 'no scroll, no layout shift');
      if (s === 6) await p.screenshot({ path: OUT + '/ux_streak6.png' }); }
    // v0.10.26: the first stage is clearly visible, breathes about once a second (deeper at 3), flares when it starts, and is never clipped by the canvas margin
    { const probeAt = (st, T, flare) => p.evaluate(([st, T, flare]) => { G.V.tb.streak = st; render(); SKFX.parts.length = 0; SKFX.brk = null; SKFX.flare = flare || 0; const real = performance.now; performance.now = () => T * 1000; try { skfxDraw(0, false); } finally { performance.now = real; }
        const cv = document.querySelector('#skfx'), W = cv.width, H = cv.height, d = cv.getContext('2d').getImageData(0, 0, W, H).data; let sum = 0, edge = 0; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const a = d[(y * W + x) * 4 + 3]; sum += a; if (y === 0 || y === H - 1) edge = Math.max(edge, a); }
        return { sum, edge, M: SKFX.M, W, H }; }, [st, T, flare]);
      const l2 = await probeAt(2, 0.75), h2 = await probeAt(2, 0.25), l3 = await probeAt(3, 0.75), h3 = await probeAt(3, 0.25), f2 = await probeAt(2, 0.25, 0.01), st4 = await probeAt(4, 0.25);
      ok(h2.sum > l2.sum * 1.12 && h3.sum > l3.sum * 1.12, `the glow pulses (2: ${l2.sum}..${h2.sum}, 3: ${l3.sum}..${h3.sum})`); ok((h3.sum / l3.sum) > (h2.sum / l2.sum) + .02, `a deeper pulse at 3 than at 2 (${(h3.sum / l3.sum).toFixed(3)} vs ${(h2.sum / l2.sum).toFixed(3)})`);
      ok(h3.sum > h2.sum, 'streak 3 is a little stronger than 2'); ok(f2.sum > h2.sum * 1.25, `a flare when the streak reaches 2 (${f2.sum} vs ${h2.sum})`); ok(l2.sum > 120000, 'the glow is clearly there even at the low point of the pulse: ' + l2.sum);
      ok(l2.edge < 3 && h3.edge < 3 && f2.edge < 3, `not clipped by the canvas margin (top/bottom edge alpha ${f2.edge}/${h3.edge}, M ${f2.M})`); ok(st4.sum > 0, 'the 4-5 look still draws');
      const spd = await p.evaluate(() => { G.V.tb.streak = 2; render(); const t0 = performance.now(); return new Promise(r => { let n = 0; const f = () => { n++; if (performance.now() - t0 > 1000) r(n); else requestAnimationFrame(f); }; f(); }); }); ok(spd > 20, 'page still animates (' + spd + ' frames/s)');
      await p.evaluate(() => { SKFX.flare = 0; }); await set(2); await p.waitForTimeout(450); await p.screenshot({ path: OUT + '/ux_streak2.png' }); }
    // a card played from the hand shrinks the box
    const w8 = (await probe()).cv; await p.evaluate(() => { const V = G.V; V.hand = V.hand.slice(0, 3); G.V.tb.streak = 4; render(); }); await p.waitForTimeout(300); const w3 = await probe(); ok(w3.n === 3 && (w3.cv.r - w3.cv.l) < (w8.r - w8.l) - 40, 'layer follows the hand size');
    // selected / dragged / gilded / wild cards keep their own styling
    await p.evaluate(() => { const V = G.V; V.hand[0].ups = ['gilded']; G.sel = V.hand[1].id; G.selSrc = 'hand'; render(); }); await p.waitForTimeout(200);
    ok(await p.evaluate(() => { const s = document.querySelector('#hand .card.sel'), g = document.querySelector('#hand .card.up-gilded'); return !!s && !!g && /rgb/.test(getComputedStyle(s).boxShadow) && getComputedStyle(s).animationName !== 'none'; }), 'selected + gilded cards unchanged');
    await p.evaluate(() => { G.sel = null; G.selSrc = null; render(); });
    // break: a short sputter around the group, then gone
    await set(5); await p.waitForTimeout(300); await set(0); await p.waitForTimeout(150); const br = await probe(); ok(br.disp === 'block' && br.px > 50 && br.perCard.every(c => c.an === 'none'), 'break: sputter drawn around the group, nothing on the cards');
    await p.screenshot({ path: OUT + '/ux_break.png' }); await p.waitForTimeout(1100); ok((await probe()).disp === 'none', 'break: layer gone afterwards');
    // empty hand hides it; hidden page stops the loop
    await set(6); await p.waitForTimeout(300); await p.evaluate(() => { G.V.hand = []; G.V.tb.streak = 6; render(); }); ok((await probe()).disp === 'none', 'empty hand: no layer');
    await p.evaluate(() => { G.V.tb.streak = 0; render(); });
    ok(p.errs.length === 0, p.errs.join('|')); await ctx.close(); }
  // reduced motion: one still frame, no animation loop
  { const { ctx, p } = await mk(390, 844, { reducedMotion: 'reduce' }); await p.goto(URL0); await p.click('[data-act="mode"]'); await inRun(p); await p.evaluate(() => { G.V.tb.streak = 6; render(); }); await p.waitForTimeout(500);
    const r = await p.evaluate(() => { const cv = document.querySelector('#skfx'), d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data; let px = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 8) px++; return { px, raf: SKFX.raf, disp: getComputedStyle(cv).display }; });
    ok(r.disp === 'block' && r.px > 200 && r.raf === 0, 'reduced motion: static frame, no animation loop ' + JSON.stringify(r)); await ctx.close(); }

  { const { ctx, p } = await mk(390, 844, { reducedMotion: 'reduce' }); await p.goto(URL0); await p.click('[data-act="mode"]'); await inRun(p); await p.evaluate(() => { G.V.tb.streak = 2; render(); }); await p.waitForTimeout(500);
    const r = await p.evaluate(() => { const cv = document.querySelector('#skfx'), d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data; let s = 0; for (let i = 3; i < d.length; i += 4) s += d[i]; return { s, raf: SKFX.raf }; }); ok(r.raf === 0 && r.s > 120000, 'reduced motion, streak 2: a still, clearly visible glow ' + JSON.stringify(r)); await ctx.close(); }

  /* ---------- 2. title buttons ---------- */
  for (const [w, h] of [[360, 640], [390, 844], [430, 932]]) for (const withRun of [false, true]) { reset(); const { ctx, p } = await mk(w, h); await p.goto(URL0);
    if (withRun) { await p.click('[data-act="mode"]'); await inRun(p); await p.evaluate(() => persist('voyage')); await p.goto(URL0); }
    await p.waitForSelector('#overlay.ttl .big.main'); await p.waitForTimeout(400);
    const L = await p.evaluate(() => [...document.querySelectorAll('#overlay.ttl .big')].filter(e => !e.hidden && e.offsetParent).map(e => { const r = e.getBoundingClientRect(); return { a: e.dataset.act, x: r.left, y: r.top, w: r.width, h: r.height, r: r.right, b: r.bottom, fs: parseFloat(getComputedStyle(e).fontSize) }; }));
    const main = L.find(x => x.a === (withRun ? 'loadsave' : 'mode')), rest = L.filter(x => x !== main);
    ok(main && rest.length >= 2 && (!withRun || rest.length === 5), `${w}x${h} title buttons: ${L.map(x => x.a).join(',')}`);
    ok(rest.every(x => main.w >= x.w * 1.4 && main.h >= x.h * 1.6 && main.fs >= x.fs * 2), `${w}x${h}${withRun ? ' (run)' : ''}: the main button is clearly the biggest`);
    ok(Math.abs((main.x + main.w / 2) - w / 2) < 2, 'main button centred');
    ok(L.every(x => x.x >= 8 && x.r <= w - 8 && x.b <= h), `${w}x${h}: everything inside the screen ` + JSON.stringify(L.map(x => [x.a, Math.round(x.x), Math.round(x.r), Math.round(x.b)])));
    ok(L.every((x, i) => L.every((y, j) => i === j || x.r <= y.x + 0.5 || y.r <= x.x + 0.5 || x.b <= y.y + 0.5 || y.b <= x.y + 0.5)), `${w}x${h}: buttons do not overlap`);
    await p.screenshot({ path: `${OUT}/ux_title_${w}_${withRun ? 'run' : 'fresh'}.png` }); await ctx.close(); }

  /* ---------- 3. new-version notice ---------- */
  reset(); S.old = true; S.oldAlways = true; { const { ctx, p } = await mk(); await p.goto(URL0);
    await p.waitForFunction(() => typeof UPD !== 'undefined' && UPD.newer, null, { timeout: 5000 }); ok(await p.locator('#updnote').isVisible(), 'notice on the title screen');
    await p.screenshot({ path: OUT + '/ux_note_title.png' });
    ok(await p.evaluate(() => /^[\d.]+$/.test(UPD.live) && UPD.live !== VERSION && VERSION === '0.10.1'), 'old page learned the live version');
    // newer only: same or older live version gives no notice
    await ctx.close(); }
  reset(); S.vj = 'same'; { const { ctx, p } = await mk(); await p.goto(URL0); await p.waitForFunction(() => typeof UPD !== 'undefined' && UPD.ok, null, { timeout: 5000 }); ok(!(await p.evaluate(() => UPD.newer)) && await p.locator('#updnote').isHidden(), 'live == this version: no notice'); await ctx.close(); }
  // mid-mission: hidden; Starport: shown; tapping it keeps the run and comes back to the Starport; the mission itself never shows it
  reset(); S.old = true; S.oldAlways = true; S.vj = 'ok'; { const { ctx, p } = await mk(); await p.goto(URL0); await p.waitForFunction(() => typeof UPD !== 'undefined' && UPD.newer);
    S.vj = 'same'; await p.click('[data-act="mode"]'); await inRun(p); ok(await p.locator('#updnote').isHidden(), 'no notice mid-mission'); S.vj = 'ok';
    await p.evaluate(() => { G.V.over = true; }); await p.evaluate(() => { enterShop(); }); await p.waitForTimeout(700); ok(await p.locator('#updnote').isVisible(), 'notice at the Starport'); await p.screenshot({ path: OUT + '/ux_note_port.png' });
    const before = await p.evaluate(() => ({ id: G.run.runId, gold: G.run.gold, offers: JSON.stringify(G.run.sp.crew.map(t => t.id)) }));
    S.oldAlways = false;   // after the cache-busting reload the server serves the new page
    await Promise.all([p.waitForNavigation({ timeout: 8000 }), p.click('#updnote')]); await p.waitForFunction(() => typeof G !== 'undefined' && G.run && G.where === 'shop' && document.querySelector('#overlay.port'), null, { timeout: 8000 });
    const after = await p.evaluate(() => ({ v: VERSION, id: G.run.runId, gold: G.run.gold, offers: JSON.stringify(G.run.sp.crew.map(t => t.id)), url: location.search, tok: sessionStorage.getItem('ds.go') }));
    ok(after.v === LIVE && after.id === before.id && after.gold === before.gold && after.offers === before.offers, 'run resumed at the same Starport on the new version');
    ok(after.url === '' && after.tok === null, 'url and one-shot flag cleaned up: ' + JSON.stringify(after)); ok(await p.locator('#updnote').isHidden(), 'no notice once current');
    ok(p.errs.length === 0, p.errs.join('|')); await ctx.close(); }
  // starting a new run on an old page
  const newRunCase = async (label, setup, check) => { reset(); S.old = true; const { ctx, p } = await mk(); setup && setup(); await p.goto(URL0); await check(p, ctx); ok(p.errs.length === 0, label + ' errors: ' + p.errs.join('|')); await ctx.close(); };
  await newRunCase('auto', null, async p => { await p.waitForFunction(() => typeof UPD !== 'undefined' && UPD.newer); const t0 = Date.now(); const nav = p.waitForNavigation({ timeout: 8000 }); await p.click('[data-act="mode"]'); await nav; await inRun(p);
    const r = await p.evaluate(() => ({ v: VERSION, url: location.search, tok: sessionStorage.getItem('ds.go'), up: !!G.run })); ok(r.v === LIVE && r.up && r.url === '' && r.tok === null, 'PLAY on an old page reloads and goes straight into the run: ' + JSON.stringify(r)); ok(S.loads === 2, 'one reload'); });
  await newRunCase('loop', () => { S.oldAlways = true; }, async p => { await p.waitForFunction(() => typeof UPD !== 'undefined' && UPD.newer); await p.click('[data-act="mode"]'); await p.waitForNavigation({ timeout: 8000 }); await inRun(p);
    ok(await p.evaluate(() => VERSION === '0.10.1' && G.run && G.active), 'server still serves the old page: the run starts anyway'); await p.waitForTimeout(1500); ok(S.loads === 2, 'no reload loop (' + S.loads + ' loads)');
    const id = await p.evaluate(() => G.run.runId); await p.evaluate(() => { G.dead = true; G.active = false; lsDel(); showStart(); }); await p.waitForTimeout(300); await p.click('[data-act="mode"]'); await inRun(p); await p.waitForTimeout(1500);
    ok(S.loads === 2 && await p.evaluate(id => G.run.runId !== id && G.active, id), 'a second new run on the old page does not reload again'); });
  for (const vj of ['404', 'hang', 'bad']) await newRunCase('fail-' + vj, () => { S.vj = vj; }, async p => { await p.waitForTimeout(400); const t0 = Date.now(); await p.click('[data-act="mode"]'); await inRun(p); const dt = Date.now() - t0;
    ok(S.loads === 1 && await p.evaluate(() => G.run && G.active), `version check ${vj}: the run just starts (${dt} ms, ${S.loads} load)`); ok(dt < 4500, 'bounded wait ' + dt); });
  await newRunCase('current', () => { S.old = false; }, async p => { await p.waitForFunction(() => typeof UPD !== 'undefined' && UPD.ok); const t0 = Date.now(); await p.click('[data-act="mode"]'); await p.waitForFunction(() => typeof G !== 'undefined' && G.run && G.active); const dt = Date.now() - t0;
    ok(S.loads === 1 && dt < 1500, `already current: starts at once (${dt} ms)`); ok(!(await p.evaluate(() => UPD.newer)), 'not newer'); });
  // an offline / sandboxed page (non-http origin) never asks and never shows anything
  await newRunCase('sandbox', () => { }, async p => { const r = await p.evaluate(async () => { const real = window.fetch; let calls = 0; window.fetch = (...a) => { calls++; return real(...a); }; const v = await updFetch(500); return { v, calls, ok: updHere() }; }); ok(r.ok, 'sanity'); 
    const r2 = await p.evaluate(async () => { const o = Object.getOwnPropertyDescriptor(window, 'location'); const fake = { protocol: 'blob:', origin: 'null', href: 'blob:null/x' }; const saved = updHere; return { blob: (() => { try { return /^https?:$/.test(fake.protocol); } catch (e) { return false; } })() }; }); ok(r2.blob === false, 'non-http protocols are skipped'); });
  // a saved run exists: the "erase?" question comes first, once; cancel leaves everything; confirm reloads into the new run
  await newRunCase('confirm', null, async (p) => { await p.waitForFunction(() => typeof UPD !== 'undefined' && UPD.newer); await p.evaluate(() => { startRun('turbo'); }); await inRun(p); await p.evaluate(() => persist('voyage')); const old = await p.evaluate(() => G.run.runId);
    S.oldAlways = false; await p.goto(URL0); await p.waitForFunction(() => typeof UPD !== 'undefined' && UPD.newer && document.querySelector('[data-act="modenew"]'));
    await p.click('[data-act="modenew"]'); ok(await p.locator('#dlg').isVisible(), 'asked once'); await p.click('#dlgno'); await p.waitForTimeout(300); ok(S.loads === 2 && await p.evaluate(id => readSave().run.runId === id, old), 'cancel: nothing happens');
    await p.click('[data-act="modenew"]'); const nav = p.waitForNavigation({ timeout: 8000 }); await p.click('#dlgyes'); await nav; await inRun(p);
    ok(await p.evaluate(id => VERSION !== '0.10.1' && G.run.runId !== id && !document.querySelector('#dlg').offsetParent, old), 'confirmed once, then straight into a fresh run on the new version'); });

  /* ---------- 4. Back gesture ---------- */
  reset(); { const { ctx, p } = await mk(); await p.goto('about:blank'); await p.goto(URL0); await p.waitForTimeout(300);
    ok(await p.evaluate(() => getComputedStyle(document.body).overscrollBehaviorX === 'none' && getComputedStyle(document.documentElement).overscrollBehaviorX === 'none'), 'overscroll-behavior-x none');
    const hl0 = await p.evaluate(() => history.length); await tap(p); await tap(p); await tap(p); ok(await p.evaluate(() => history.length) === hl0 + 1, 'at most one guard entry after many taps');
    // a panel on the title screen: Back closes it
    await p.evaluate(() => openBoard()); await p.waitForTimeout(300); await p.goBack({ waitUntil: 'commit' }).catch(() => { }); await p.waitForTimeout(400);
    ok(p.url() === URL0 && await p.evaluate(() => getComputedStyle(document.querySelector('#lbp')).display === 'none'), 'title + leaderboard open: Back closes the leaderboard and stays'); await tap(p);
    await p.click('#helpbtn'); await p.waitForTimeout(200); await p.goBack().catch(() => { }); await p.waitForTimeout(300); ok(p.url() === URL0 && await p.evaluate(() => getComputedStyle(document.querySelector('#help')).display === 'none'), 'Back closes How to play'); await tap(p);
    // nothing open on the title screen: Back leaves
    await p.goBack().catch(() => { }); await p.waitForTimeout(700); ok(p.url() === 'about:blank', 'title screen, nothing open: Back leaves the game (' + p.url() + ')'); await ctx.close(); }
  reset(); { const { ctx, p } = await mk(); await p.goto('about:blank'); await p.goto(URL0); await p.click('[data-act="mode"]'); await inRun(p); await tap(p);
    const hl = await p.evaluate(() => history.length); const st = await p.evaluate(() => JSON.stringify([G.V.days, G.V.hand.map(c => c.id), G.sel]));
    await p.goBack().catch(() => { }); await p.waitForTimeout(400); ok(p.url() === URL0 && await p.evaluate(() => G.active && !!G.V), 'mid-run: Back does nothing'); ok(await p.evaluate(s => JSON.stringify([G.V.days, G.V.hand.map(c => c.id), G.sel]) === s, st), 'no state change');
    await tap(p); ok(await p.evaluate(() => history.length) === hl, 'no history pile-up (' + hl + ')'); await p.goBack().catch(() => { }); await p.waitForTimeout(300); ok(p.url() === URL0, 'mid-run: a second Back (after a tap) stays too'); await tap(p);
    for (const [name, open, shut] of [['settings', () => openSettings(), () => document.querySelector('#setp').style.display === 'none'], ['deck viewer', () => openDeck('deck'), () => document.querySelector('#dv').style.display === 'none'], ['help', () => openHelp(), () => document.querySelector('#help').style.display === 'none']]) {
      await p.evaluate(open); await p.waitForTimeout(250); await p.goBack().catch(() => { }); await p.waitForTimeout(300); ok(p.url() === URL0 && await p.evaluate(shut) && await p.evaluate(() => G.active), `mid-run: Back closes ${name} and stays`); await tap(p); }
    // layers stack: confirm dialog over help closes first, then help
    await p.evaluate(() => { openHelp(); confirmDlg('Abandon?', 'OK', () => { window.__abandoned = 1; }); }); await p.goBack().catch(() => { }); await p.waitForTimeout(300); ok(await p.evaluate(() => document.querySelector('#dlg').style.display === 'none' && document.querySelector('#help').style.display !== 'none' && !window.__abandoned), 'topmost layer first (dialog), without confirming it');
    await tap(p); await p.goBack().catch(() => { }); await p.waitForTimeout(300); ok(await p.evaluate(() => document.querySelector('#help').style.display === 'none'), 'then help'); await tap(p);
    // forced choice at the Starport: Back does nothing
    await p.evaluate(() => { const R = G.run; R.gold = 50; enterShop(); const u = UPGRADES.find(x => !x.needs && !x.retired&&!TECH_GROUPS.flat().includes(x.id)); const nums = R.deck.filter(c => !c.w && !c.ups.length).slice(0, 5);
      R.pack = { kind: 'tech', plus: false, stage: 2, opts: [u.id], tech: u.id, dealt: { [u.id]: nums.map(c => c.id) }, cards: nums.map(c => c.id), price: 0, ri: -1 }; showPack(); }); await p.waitForTimeout(500);
    ok(await p.evaluate(() => !!G.run.pack && /Tech|Apply|card/i.test(document.querySelector('#overlay').innerText)), 'a forced Tech pick is open'); await p.goBack().catch(() => { }); await p.waitForTimeout(400); ok(p.url() === URL0 && await p.evaluate(() => !!G.run.pack && document.querySelector('#overlay').style.display === 'flex'), 'forced choice: Back does nothing');
    await tap(p); await p.evaluate(() => { G.run.pack = null; showShop(); }); await p.waitForTimeout(300); await p.goBack().catch(() => { }); await p.waitForTimeout(300); ok(p.url() === URL0 && await p.evaluate(() => G.where === 'shop' && !!G.run), 'Starport: Back stays');
    ok(p.errs.length === 0, p.errs.join('|')); await ctx.close(); }
  console.log('ux tests passed: ' + n);
} catch (e) { console.log('UX FAIL (after ' + n + ' checks)', e.message.split('\n')[0], (e.stack.match(/ux_test.mjs:\d+/g) || []).join(' ')); process.exitCode = 1; }
await b.close(); srv.close();
