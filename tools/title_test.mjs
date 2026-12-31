// node tools/title_test.mjs   v0.11.0: tap screen, menu music mode, home art, glass buttons, save hand-over import, screenshots (SHOTS, default /home/claude/shots)
import fs from 'node:fs'; import path from 'node:path'; import http from 'node:http'; import assert from 'node:assert'; import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url)), PW = process.env.PW_DIR || '/tmp/pw', OUT = process.env.SHOTS || '/home/claude/shots';
const { chromium } = createRequire(PW + '/')('playwright-core'); fs.mkdirSync(OUT, { recursive: true });
const HTML = fs.readFileSync(process.env.EXPEDITIONS_HTML || path.join(here, '..', 'index.html'), 'utf8'), GSAP = fs.readFileSync(PW + '/node_modules/gsap/dist/gsap.min.js', 'utf8');
const srv = http.createServer((q, r) => { if (q.url.startsWith('/api/')) { r.writeHead(503); r.end('{}'); } else { r.writeHead(200, { 'Content-Type': 'text/html' }); r.end(HTML); } }); await new Promise(r => srv.listen(0, r));
const URL0 = 'http://localhost:' + srv.address().port + '/';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
let n = 0; const ok = (c, m) => { n++; assert(c, m); };
const mk = async (extra = {}) => { const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, ...extra }); await ctx.addInitScript('try{localStorage.setItem("expeditions.tutseen.v1","1")}catch(e){}'); await ctx.route('**/cdnjs.cloudflare.com/**', r => r.fulfill({ contentType: 'application/javascript', body: GSAP })); await ctx.route('**/fonts.googleapis.com/**', r => r.abort()); const p = await ctx.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message)); return { ctx, p }; };
try {
  const { ctx, p } = await mk(); await p.goto(URL0); await p.waitForSelector('#overlay.ttl.tapmode'); ok(await p.evaluate(() => [0, 1, 2, 3].every(i => +document.getElementById('hrv' + i).getAttribute('opacity') === 0)), 'the tap screen opens with the letters dark'); await p.waitForTimeout(150); await p.screenshot({ path: OUT + '/1-title.png' }); await p.waitForTimeout(750);
  ok(await p.evaluate(() => document.title) === "Zeno's Reach", 'title');
  ok((await p.evaluate(() => document.querySelector('.hti').getAttribute('aria-label'))) === "Zeno's Reach", 'wordmark label');
  ok(await p.evaluate(() => /ZENO'S/.test(document.querySelector('#htb').textContent) && /REACH/.test(document.querySelector('#htb').textContent)), 'wordmark text');
  ok(await p.locator('#taptxt').isVisible(), 'tap prompt shown'); ok(!(await p.locator('[data-act="mode"]').isVisible()), 'buttons hidden before the tap');
  ok(await p.evaluate(() => !M && !G.gesture), 'no music before the tap'); ok(await p.evaluate(() => HOME.on && document.getElementById('homebg').style.display === 'block'), 'home art canvas on');
  const px = await p.evaluate(() => { const c = document.getElementById('homebg'), x = c.getContext('2d'); const d = x.getImageData(0, 0, c.width, c.height).data; let lit = 0; for (let i = 0; i < d.length; i += 400) if (d[i] + d[i + 1] + d[i + 2] > 60) lit++; return lit; }); ok(px > 50, 'art drew something: ' + px);
  const f0 = await p.evaluate(() => HOME.frames); await p.waitForTimeout(1000); const f1 = await p.evaluate(() => HOME.frames); ok(f1 - f0 >= 10 && f1 - f0 <= 34, 'about 30 fps cap: ' + (f1 - f0));
  await p.touchscreen.tap(200, 400); await p.waitForTimeout(900);
  ok(await p.locator('[data-act="mode"]').isVisible(), 'menu after the tap'); ok(!(await p.locator('#taptxt').count()), 'prompt gone');
  const m = await p.evaluate(() => ({ gest: G.gesture, st: AC && AC.state, music: !!M, menu: M && M.menu, bass: M && M.bassG.gain.value, drum: M && M.drumG.gain.value }));
  ok(m.gest && m.music && m.menu === true && m.bass === 0 && m.drum === 0, 'music started in menu mode: ' + JSON.stringify(m));
  const col = await p.evaluate(() => { const e = document.querySelector('[data-act="mode"]'), cs = getComputedStyle(e); return [cs.borderTopColor, cs.boxShadow, cs.backdropFilter || cs.webkitBackdropFilter, e.getBoundingClientRect().height]; });
  ok(/rgba?\(/.test(col[0]) && col[2] && /blur/.test(col[2]) && col[3] >= 48, 'glass button: ' + col.join(' | '));
  const tg = await p.evaluate(() => document.getElementById('overlay').style.getPropertyValue('--tg')); ok(/^\d+,\d+,\d+$/.test(tg), '--tg set from the lit planet: ' + tg);
  ok(await p.evaluate(() => HOME_CFG.style === 'orbit' && HOME.lay.orb.length === 4 && HOME.lay.pl.length === 0 && !!HOME.lay.ghost && HERO_ORB.length > 0), 'orbit style: four orbiting planets, no named background planets');
  ok(await p.evaluate(() => document.querySelectorAll('#heroF > *, #heroB > *').length === 0), 'planets are canvas-drawn, nothing SVG over the wordmark');
  ok(await p.evaluate(() => +getComputedStyle(document.getElementById('homefg')).zIndex > +getComputedStyle(document.getElementById('overlay')).zIndex && +getComputedStyle(document.getElementById('homebg')).zIndex < +getComputedStyle(document.getElementById('overlay')).zIndex), 'near-half canvas is above the letters, far-half canvas below');
  ok(await p.evaluate(() => { const e = document.getElementById('htb'); return getComputedStyle(e).fillOpacity === '1' && e.getAttribute('fill') === '#02040a'; }), 'letters are opaque');
  // layering rules, scanned over one full orbit (synchronous draws through the test hooks)
  const L = await p.evaluate(() => {
    const out = { n: 0, badLight: 0, litNear: 0, farDark: 0, backOnFg: 0, frontNotOnFg: 0, frontSeeThrough: 0, tears: 0, swapUncovered: 0, swaps: 0, front: null, back: null }, M = () => HOME.map, px = (cx, X, Y) => { const m = M(), d = HOME.dpr; return cx.getImageData(Math.round((m.ox + X * m.k) * d), Math.round((m.oy + Y * m.k) * d), 1, 1).data[3]; };
    const fx = HOME.fx, hv = i => +document.getElementById('hrv' + i).getAttribute('opacity');
    for (let u = 0; u < HERO_S.dperiod; u += .05) {
      HERO_DRAW_T(u); homeDraw(HOME.t); const E = HERO_ORB; out.n++;
      const fronts = E.filter(e => e.front), backs = E.filter(e => !e.front), R = e => 22 * e.sc * HERO_BIG, cov = (b) => fronts.some(f => Math.hypot(f.X - b.X, f.Y - b.Y) < R(f) * 2.1);
      for (let i = 0; i < 4; i++) if (hv(i) > 0) { if (E.some(e => e.i === i && e.front)) out.litNear++; else out.badLight++; }
      if (!fronts.length && [0, 1, 2, 3].every(i => hv(i) === 0)) out.farDark++;
      fronts.forEach(f => { for (const [gx, gy] of [[-.6, 0], [.6, 0], [0, -.6], [0, .6], [-.4, -.4], [.4, .4], [-.4, .4], [.4, -.4]]) if (px(fx, f.X + gx * R(f), f.Y + gy * R(f)) < 250) out.tears++; });
      fronts.forEach(f => { const a = px(fx, f.X, f.Y); if (a === 0) out.frontNotOnFg++; else if (a < 250) out.frontSeeThrough++; });
      backs.forEach(b => { if (!cov(b) && px(fx, b.X, b.Y) > 0) out.backOnFg++; });
      backs.forEach(b => { const twin = backs.find(c => c !== b && c.i !== b.i && Math.hypot(c.X - b.X, c.Y - b.Y) < .5); if (twin && b.i < twin.i) { out.swaps++; if (!cov(b)) { out.swapUncovered++; (out.dbg = out.dbg || []).push([u.toFixed(2), fronts.map(f => [f.i, f.X.toFixed(0), f.Y.toFixed(0), R(f).toFixed(0)].join()), b.X.toFixed(0), b.Y.toFixed(0), R(b).toFixed(0)].join('|')); } } });
      if (fronts.some(f => f.sn > .9 && Math.abs(f.X - 180) < 70 && Math.abs(f.Y - 140) < 40) && out.front === null) out.front = u;
      if (!fronts.length) backs.forEach(b => { const dd = Math.hypot(b.X - 180, b.Y - 140); if (out.bd === undefined || dd < out.bd) { out.bd = dd; out.back = u; } });
    } return out; });
  ok(L.tears === 0, 'no holes or seams inside near-half planet discs: ' + L.tears);
  // v0.11.1: continuous shading, steady spin, seamless texture, soft glow
  const C = await p.evaluate(() => {
    const out = { badSpin: 0, prograde: 0, retro: 0, maxDAlpha: 0, maxDLight: 0, minSpin: 1e9, maxSpin: 0, spinOk: true, seam: true, frames: 0, handoffs: 0 }, prev = {};
    HOME.lay.orb.forEach(o => { const d = o.tex.height, x = o.tex.getContext('2d'), a = x.getImageData(0, 0, d, d).data, b = x.getImageData(o.tex.period, 0, d, d).data; for (let i = 0; i < a.length; i += 97) if (a[i] !== b[i]) out.seam = false; if (o.tex.width < o.tex.period + d) out.seam = false; });
    for (let k = 0; k < 360; k++) { const u = k / 30; HOME.t = u; HERO_DRAW_T(u); homeDraw(u);
      for (const e of HOME.orbLog) { const q = prev[e.i]; if (q) { out.frames++; out.maxDAlpha = Math.max(out.maxDAlpha, Math.abs(e.al - q.al)); out.maxDLight = Math.max(out.maxDLight, Math.abs(Math.atan2(e.ly, e.lx) - Math.atan2(q.ly, q.lx))); let dv = ((e.off - q.off) % e.W + e.W) % e.W; const sp = (out.sp = out.sp || {})[e.i] = (out.sp[e.i] || [1e9, 0]); sp[0] = Math.min(sp[0], dv); sp[1] = Math.max(sp[1], dv); if (e.front !== q.front) out.handoffs++; { const adv = ((q.off - e.off) % e.W + e.W) % e.W; if (!(adv > 0 && adv < e.W / 2)) out.badSpin++; if (e.front && q.front) { const al = (e.px - q.px) * Math.cos(e.tl) + (e.py - q.py) * Math.sin(e.tl); al > 0 ? out.prograde++ : out.retro++; } } } prev[e.i] = e; }
      for (const i of [0, 1, 2, 3]) if (!HOME.orbLog.some(e => e.i === i)) delete prev[i]; }
    return out; });
  ok(C.badSpin === 0 && C.prograde > 100 && C.retro === 0, 'spin is prograde: the surface moves the same way the planet moves along its orbit on the near half (' + C.prograde + ' frames, ' + C.retro + ' opposite)');
  // v0.11.7: one band of light crosses the whole button area bottom-left -> top-right (#hbsw canvas), so one button can be half lit
  const GL = await p.evaluate(() => { const ov = document.getElementById('overlay'), cv = document.getElementById('hbsw'); if (!cv) return null; const x = cv.getContext('2d'), d = cv.width / parseFloat(cv.style.width), orr = ov.getBoundingClientRect();
    const bs = [...ov.querySelectorAll('.big')].filter(b => b.offsetParent !== null), rows = [];
    const A = (px, py) => { const X = Math.round(px * d), Y = Math.round(py * d); return x.getImageData(X, Y, 1, 1).data[3]; };
    for (let u = 0; u < HERO_S.dperiod * 2; u += .05) { HERO_DRAW_T(u); const lit = Math.max(...[0, 1, 2, 3].map(i => +document.getElementById('hrv' + i).getAttribute('opacity'))), cs = cv.style.display !== 'none';
      rows.push({ lit, b: bs.map(b => { const r = b.getBoundingClientRect(), y = r.top - orr.top + r.height / 2; return { L: cs ? A(r.left - orr.left + 1, y) : 0, R: cs ? A(r.right - orr.left - 1, y) : 0, w: r.width }; }) }); }
    return { n: bs.length, rows }; });
  ok(GL && GL.n >= 2, 'sweep canvas and menu buttons found');
  ok(GL.rows[0].b.every((_, k) => GL.rows.some(r => Math.max(r.b[k].L, r.b[k].R) > 150)), 'every button edge gets fully lit during the sweep');
  const wide = GL.rows[0].b.reduce((m, q, k) => q.w > GL.rows[0].b[m].w ? k : m, 0), g0 = GL.rows.findIndex(r => r.b.every(q => q.L === 0 && q.R === 0)), tL = GL.rows.findIndex((r, t) => t > g0 && r.b[wide].L > 100), tR = GL.rows.findIndex((r, t) => t > g0 && r.b[wide].R > 100);
  ok(tL >= 0 && tR > tL && GL.rows.some(r => r.b[wide].L > 100 && r.b[wide].R < 30), 'the widest button lights from its left edge before its right (half-lit frames seen; frames ' + tL + ' vs ' + tR + ')');
  ok(GL.rows.some(r => r.lit === 0 && r.b.every(q => q.L === 0 && q.R === 0)), 'no button light in the dark gap');
  console.log('continuity', JSON.stringify(C));
  ok(C.frames > 500 && C.maxDAlpha < .2 && C.maxDLight < .1, 'shading and alpha change continuously between frames (a ' + C.maxDAlpha.toFixed(3) + ', light ' + C.maxDLight.toFixed(3) + ')'); ok(C.handoffs > 3, 'bg/fg handoffs were sampled');
  ok(Object.values(C.sp).length === 4 && Object.values(C.sp).every(([a, b]) => a > 0 && b - a < 1e-6), 'surface scrolls at a steady rate on both canvases'); ok(C.seam, 'texture strip wraps seamlessly');
  const RG = await p.evaluate(() => { const out = { n: 0, order: true, frontTipOn: 0, frontTipOff: 0, backTipOn: 0, otherRing: 0 };
    for (let u = 0; u < HERO_S.dperiod; u += .05) { HERO_DRAW_T(u); homeDraw(u); const E = HERO_ORB, fronts = E.filter(e => e.front);
      for (const l of HOME.orbLog) { if (l.i !== 3) { if (l.ops.some(o => o.startsWith('ring'))) out.otherRing++; continue; } out.n++; if (l.ops.join() !== 'ring-back,disc,ring-front') out.order = false;
        const tip = [l.px + Math.cos(l.tl) * 1.7 * l.R, l.py + Math.sin(l.tl) * 1.7 * l.R], d = HOME.dpr, a = HOME.fx.getImageData(Math.round(tip[0] * d), Math.round(tip[1] * d), 1, 1).data[3];
        const covered = fronts.some(f => f !== l && Math.hypot(HOME.map.ox + f.X * HOME.map.k - tip[0], HOME.map.oy + f.Y * HOME.map.k - tip[1]) < 2.2 * 22 * f.sc * HERO_BIG * HOME.map.k);
        if (l.front) { a > 0 ? out.frontTipOn++ : out.frontTipOff++; } else if (!covered && a > 0) out.backTipOn++; } }
    return out; });
  console.log('ring', JSON.stringify(RG));
  ok(RG.n > 20 && RG.order && RG.otherRing === 0, 'only Aurum has a ring, drawn back half, disc, front half'); ok(RG.frontTipOn > 5 && RG.frontTipOff === 0, 'the ring of a near-half Aurum is on the front canvas (over the letters)'); ok(RG.backTipOn === 0, 'the ring of a far-half Aurum is never on the front canvas');
  ok(await p.evaluate(() => [...document.querySelectorAll('.hti text, .hti g')].every(e => { const st = getComputedStyle(e).stroke; return st === 'none' || st === ''; })), 'wordmark has no stroke (a stroke draws the font\'s overlapping contours: stray line on the R)');
  // v0.11.2b: bands, scroll and ring share one tilt; discs are opaque (no letter colour through them), including just after the bg/fg handoff
  const TL = await p.evaluate(() => { let n = 0, bad = 0; const seen = new Set(); for (let u = 0; u < HERO_S.dperiod * 2; u += .1) { HERO_DRAW_T(u); homeDraw(u); for (const l of HOME.orbLog) { n++; seen.add(l.i); if (l.texTl !== l.tl || (l.i === 3 && l.ringTl !== l.tl) || (l.i !== 3 && l.ringTl !== null)) bad++; } } return { n, bad, planets: seen.size, tilt: HERO_S.tilt }; });
  ok(TL.bad === 0 && TL.planets === 4, 'surface, scroll and ring use exactly the orbit tilt on all four planets (' + JSON.stringify(TL) + ')');
  const { ctx: cq, p: q } = await mk(); await q.addInitScript('window.__skipTap=1;try{localStorage.setItem("expeditions.tutseen.v1","1")}catch(e){}'); await q.goto(URL0); await q.waitForSelector('#overlay.ttl'); await q.waitForTimeout(500); await q.evaluate(() => { window.requestAnimationFrame = () => 0; });
  const cases = await q.evaluate(() => { const c = []; for (let u = 0; u < HERO_S.dperiod * 2; u += .02) { HERO_DRAW_T(u); const e = HERO_ORB.find(e => e.front && e.sn > 0 && e.sn < .12); if (e && (!c.length || u - c[c.length - 1].u > 1.2)) c.push({ u, i: e.i, kind: 'handoff' }); } for (let u = 0; u < HERO_S.dperiod * 2; u += .02) { HERO_DRAW_T(u); const e = HERO_ORB.find(e => e.front && e.sn > .6 && Math.abs(e.X - 180) < 60 && Math.abs(e.Y - 140) < 40); if (e && (!c.some(x => x.kind === 'mid') || (u - c.filter(x => x.kind === 'mid').pop().u > 2))) c.push({ u, i: e.i, kind: 'mid' }); } return c; });
  ok(cases.length >= 3, 'composite cases found: ' + cases.map(c => c.kind + c.i).join());
  let bleed = 0, checked = 0;
  for (const c of cases.slice(0, 6)) {
    const box = await q.evaluate(({ u, i }) => { HERO_DRAW_T(u); homeDraw(u); const e = HERO_ORB.find(e => e.i === i && e.front), m = HOME.map; return { x: m.ox + e.X * m.k, y: m.oy + e.Y * m.k, R: 22 * e.sc * HERO_BIG * m.k }; }, c);
    const clip = { x: Math.max(0, box.x - box.R), y: Math.max(0, box.y - box.R), width: Math.min(2 * box.R, 389 - Math.max(0, box.x - box.R)), height: Math.min(2 * box.R, 843 - Math.max(0, box.y - box.R)) };
    const a = (await q.screenshot({ clip })).toString('base64'); await q.evaluate(() => { document.querySelector('.hti').style.visibility = 'hidden'; }); const b = (await q.screenshot({ clip })).toString('base64'); await q.evaluate(() => { document.querySelector('.hti').style.visibility = ''; });
    const r = await q.evaluate(async ({ a, b, bx, clip }) => { const ld = s => new Promise(r => { const im = new Image(); im.onload = () => r(im); im.src = 'data:image/png;base64,' + s; }); const [A, B] = await Promise.all([ld(a), ld(b)]); const mk = im => { const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const x = c.getContext('2d'); x.drawImage(im, 0, 0); return x.getImageData(0, 0, c.width, c.height); }; const da = mk(A), db = mk(B), k = da.width / clip.width; let n = 0, diff = 0;
      for (let y = 0; y < da.height; y++) for (let x = 0; x < da.width; x++) { const dx = (x / k + clip.x) - bx.x, dy = (y / k + clip.y) - bx.y; if (dx * dx + dy * dy < (bx.R * .9) ** 2) { n++; const o = (y * da.width + x) * 4; if (Math.abs(da.data[o] - db.data[o]) + Math.abs(da.data[o + 1] - db.data[o + 1]) + Math.abs(da.data[o + 2] - db.data[o + 2]) > 6) diff++; } } return { n, diff }; }, { a, b, bx: box, clip });
    checked += r.n; bleed += r.diff;
  }
  ok(checked > 2000 && bleed === 0, 'planet discs are opaque over the letters: ' + bleed + ' of ' + checked + ' disc pixels changed when the letters were hidden');
  await cq.close();
  console.log('layers', JSON.stringify(L));
  ok(L.badLight === 0 && L.litNear > 5, 'letters are lit only while a planet is on the near half'); ok(L.farDark > 3, 'letters fully dark in the gap with both planets on the far half');
  ok(L.frontNotOnFg === 0 && L.frontSeeThrough === 0, 'near-half planets are drawn opaque on the canvas over the letters'); ok(L.backOnFg === 0, 'far-half planets are drawn under the letters (never on the front canvas)');
  ok(L.swaps > 0 && L.swapUncovered === 0, 'the planet swaps while it is hidden behind the front planet (' + L.swaps + ' swaps seen)'); ok(L.front !== null && L.back !== null, 'a planet over the letters and one behind them both occur');
  await p.evaluate(u => HERO_SEEK(u), L.front); await p.waitForTimeout(120); await p.screenshot({ path: OUT + '/2-menu.png' });
  await p.evaluate(u => HERO_SEEK(u), L.back); await p.waitForTimeout(120); await p.screenshot({ path: OUT + '/2b-menu.png' });
  ok(await p.evaluate(() => { HOME_CFG.style = 'scene'; homeBuild(); const r = HOME.lay.pl.length === 4 && !HOME.lay.orb; HOME_CFG.style = 'orbit'; homeBuild(); return r && !!HOME.lay.orb; }), 'scene style still selectable');
  // run starts: the bass and drums fade in over a bar and stay; back at the menu they fade out; no restart
  const t0 = await p.evaluate(() => { window.__M = M; return AC.currentTime; });
  await p.click('[data-act="mode"]'); await p.waitForFunction(() => G.V && G.active && !G.busy, null, { timeout: 20000 });
  await p.waitForTimeout(4200); let r = await p.evaluate(() => ({ same: M === window.__M, menu: M.menu, bass: M.bassG.gain.value, drum: M.drumG.gain.value, bpm: M.bpm }));
  ok(r.same && r.menu === false && r.bass > .99 && r.drum > .99 && r.bpm === 112, 'bass and drums in during the run: ' + JSON.stringify(r));
  await p.screenshot({ path: OUT + '/3-mission.png' });
  await p.evaluate(() => { persist('voyage'); showStart(); }); await p.waitForTimeout(500);
  ok(!(await p.locator('#overlay.tapmode').count()), 'no tap screen again in this session'); await p.waitForTimeout(4500);
  r = await p.evaluate(() => ({ same: M === window.__M, menu: M.menu, bass: M.bassG.gain.value, drum: M.drumG.gain.value }));
  ok(r.same && r.menu === true && r.bass < .01 && r.drum < .01, 'faded out at the menu: ' + JSON.stringify(r));
  ok(await p.evaluate(() => { document.getElementById('homebg').style.display; return HOME.on; }), 'art on at the menu');
  await p.click('[data-act="loadsave"]'); await p.waitForTimeout(600); ok(await p.evaluate(() => !HOME.on && !HOME.raf && document.getElementById('homebg').style.display === 'none'), 'art stopped when the menu is hidden');
  ok(p.errs.length === 0, 'page errors: ' + p.errs.join('|')); await ctx.close();
  // reduced motion: art drawn once, no loop
  { const { ctx, p } = await mk({ reducedMotion: 'reduce' }); await p.goto(URL0); await p.waitForSelector('#overlay.tapmode'); await p.waitForTimeout(600); const f = await p.evaluate(() => [HOME.on, HOME.raf, HOME.frames]); ok(f[0] && !f[1] && f[2] === 0, 'reduced motion: static art ' + f); await ctx.close(); }
  // save hand-over: adds missing keys, keeps existing, never imports the token, bad data ignored
  { const enc = o => Buffer.from(JSON.stringify(o)).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    const { ctx, p } = await mk(); await p.addInitScript(() => { if (!sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', '1'); localStorage.setItem('expeditions.best.v1', 'LOCAL'); } });
    await p.goto(URL0 + '#handover=' + enc({ 'expeditions.best.v1': 'OLD', 'expeditions.lastname.v1': 'Amber Badger 07', 'expeditions.acct.v1': '{"t":"x"}' })); await p.waitForSelector('#overlay.ttl');
    const s = await p.evaluate(() => [localStorage.getItem('expeditions.best.v1'), localStorage.getItem('expeditions.lastname.v1'), localStorage.getItem('expeditions.acct.v1'), location.hash]);
    ok(s[0] === 'LOCAL' && s[1] === 'Amber Badger 07' && s[2] === null && s[3] === '', 'hand-over applied: ' + JSON.stringify(s));
    await p.goto('about:blank'); await p.goto(URL0 + '#handover=!!notbase64!!'); await p.waitForSelector('#overlay.ttl'); ok(await p.evaluate(() => location.hash === '' && !!document.querySelector('.hero')), 'bad hand-over ignored, hash removed'); await ctx.close(); }
  console.log('title tests passed: ' + n);
} catch (e) { console.error('FAIL', e.message); process.exitCode = 1; } finally { await b.close(); srv.close(); }
