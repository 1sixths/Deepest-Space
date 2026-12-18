// America/Denver day and week boundaries (DST-safe through Intl). All times are ms since the epoch.
const FMT = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Denver', hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric', weekday: 'short' });
const WD = { Mon: 0, Tue: 1, Wed: 2, Thu: 3, Fri: 4, Sat: 5, Sun: 6 };
export function denverParts(ms) {
  const o = {};
  for (const p of FMT.formatToParts(new Date(ms))) o[p.type] = p.value;
  return { y: +o.year, m: +o.month, d: +o.day, h: +o.hour % 24, mi: +o.minute, s: +o.second, wd: WD[o.weekday] };
}
// the instant of 00:00 Denver time on calendar date y-m-d (d may overflow: Date.UTC normalises it)
export function denverMidnight(y, m, d) {
  const base = Date.UTC(y, m - 1, d);
  for (const off of [6, 7]) {            // MDT = UTC-6, MST = UTC-7
    const t = base + off * 3600000, p = denverParts(t), n = new Date(base);
    if (p.h === 0 && p.mi === 0 && p.d === n.getUTCDate() && p.m === n.getUTCMonth() + 1) return t;
  }
  return base + 7 * 3600000;
}
export function denverDayStart(ms) { const p = denverParts(ms); return denverMidnight(p.y, p.m, p.d); }
export function denverWeekStart(ms) { const p = denverParts(ms); return denverMidnight(p.y, p.m, p.d - p.wd); }   // weeks start on Monday
export function denverDayKey(ms) { const p = denverParts(ms); return p.y + '-' + String(p.m).padStart(2, '0') + '-' + String(p.d).padStart(2, '0'); }
