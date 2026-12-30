// node tools/export_icons.mjs   -> icons/<player-facing name>.png (192x192, transparent; the specs sheet's Icon column loads them by name from GitHub) + icons/index.json, drawn from the game's own art.
// Needs playwright-core + gsap in /tmp/pw (PW_DIR) and /usr/bin/google-chrome. SHEET=/path.png also writes a contact sheet (default /tmp/shots/icons.png).
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const PW = process.env.PW_DIR || '/tmp/pw';
const require = createRequire(PW + '/');
const { chromium } = require('playwright-core');
const GSAP = fs.readFileSync(PW + '/node_modules/gsap/dist/gsap.min.js', 'utf8');
const HTML = fs.readFileSync(path.join(here, '..', 'index.html'), 'utf8');
const OUT = path.join(here, '..', 'icons'), SHEET = process.env.SHEET || '/tmp/shots/icons.png', SIZE = 192, MAX = 40 * 1024;
const server = http.createServer((req, res) => { res.writeHead(200, { 'Content-Type': 'text/html' }); res.end(HTML); });
await new Promise(r => server.listen(0, '127.0.0.1', r));
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const ctx = await browser.newContext(); await ctx.addInitScript('window.__skipTap=1');
await ctx.route('**/cdnjs.cloudflare.com/**', r => r.fulfill({ contentType: 'application/javascript', body: GSAP }));
await ctx.route(/fonts\.(googleapis|gstatic)\.com|\/api\//, r => r.abort());
const p = await ctx.newPage(); await p.goto('http://127.0.0.1:' + server.address().port + '/'); await p.waitForSelector('#overlay .big');
const list = await p.evaluate(async SIZE => {
  const png = async (src, pad) => { const img = new Image(); img.src = src; await img.decode(); const c = document.createElement('canvas'); c.width = c.height = SIZE; c.getContext('2d').drawImage(img, pad, pad, SIZE - 2 * pad, SIZE - 2 * pad); return c.toDataURL('image/png'); };
  // insignia: the standalone SVG (own gradient) with a little room round it for the glow
  const ins = async (id, cat, rarity) => { const svg = insignia(id, cat, rarity, true).replace('width="96" height="96"', `width="${SIZE}" height="${SIZE}"`).replace('viewBox="0 0 48 48"', 'viewBox="-2 -2 52 52"'); return png('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg), 0); };
  const out = [], add = async (name, cat, id, data) => out.push({ name, cat, id, file: name + '.png', data: await data });
  for (const x of PATRONS) await add(x.name, 'crew', x.id, ins(x.id, 'crew', x.rarity));
  for (const x of DISCOVERIES) await add(x.name, 'discovery', x.id, ins(x.id, 'disc'));
  for (const x of UPGRADES) await add(x.name, 'tech', x.id, ins(x.id, 'tech', x.rarity));
  for (const x of Object.values(BOSS_DEFS)) await add(x.name, 'hazard', x.id, ins(x.id, 'boss'));
  for (const [id, name] of [['s_tech', PACK_NAMES.tech], ['s_planet', PACK_NAMES.planet], ['s_recruit', PACK_NAMES.recruit], ['s_chart', PACK_NAMES.chart]]) await add(name, 'supply', id, ins(id, 'supply'));
  for (let i = 0; i < 4; i++) await add(COLORS[i].name, 'planet', COLORS[i].name.toLowerCase(), png(planetURL(i), 0));
  await add('System', 'system', 'system', png('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(SYS_ICON.replace('<svg ', `<svg xmlns="http://www.w3.org/2000/svg" width="${SIZE}" height="${SIZE}" `)), 8));
  return out;
}, SIZE);
fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(OUT, { recursive: true });
let total = 0, biggest = 0;
for (const x of list) {
  let buf = Buffer.from(x.data.split(',')[1], 'base64');
  if (buf.length > MAX) {   // too big: cut colour precision until it fits
    for (const step of [4, 8, 16, 32]) {
      const data = await p.evaluate(async ([src, step]) => { const img = new Image(); img.src = src; await img.decode(); const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const g = c.getContext('2d'); g.drawImage(img, 0, 0); const d = g.getImageData(0, 0, c.width, c.height); for (let i = 0; i < d.data.length; i++) d.data[i] = Math.min(255, Math.round(d.data[i] / step) * step); g.putImageData(d, 0, 0); return c.toDataURL('image/png'); }, [x.data, step]);
      buf = Buffer.from(data.split(',')[1], 'base64'); x.data = data; if (buf.length <= MAX) break;
    }
  }
  fs.writeFileSync(path.join(OUT, x.file), buf); total += buf.length; biggest = Math.max(biggest, buf.length);
}
fs.writeFileSync(path.join(OUT, 'index.json'), JSON.stringify(list.map(({ name, cat, id, file }) => ({ name, cat, id, file })), null, 1) + '\n');
fs.mkdirSync(path.dirname(SHEET), { recursive: true });
await p.setViewportSize({ width: 1100, height: 800 });
await p.setContent('<body style="margin:0;padding:10px;background:#141a2e;color:#fff;font:12px sans-serif;display:grid;grid-template-columns:repeat(10,1fr);gap:8px">' + list.map(x => `<div style="text-align:center"><img src="${x.data}" style="width:80px;height:80px"><div>${x.name}</div><div style="opacity:.5">${x.cat}</div></div>`).join('') + '</body>');
await p.screenshot({ path: SHEET, fullPage: true });
await browser.close(); server.close();
console.log(list.length + ' icons, ' + Math.round(total / 1024) + ' KB, biggest ' + Math.round(biggest / 1024) + ' KB -> ' + OUT + '; sheet ' + SHEET);
