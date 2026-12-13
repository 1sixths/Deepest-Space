// usage: node force10.js RUNS [arch] [--mode turbo] [--cn '{...}'] -> forced-ownership impact (from M4) for every crew/tech/disc, procs=2 via child processes
// Standard mode skips the Turbo-only crews; Turbo mode scans all items (set ITEMS=crew:marathon,... to limit). CSV=/path writes category,id,mode,delta rows.
const cp=require('child_process'), path=require('path'), S=require('./sim10.js'), L=S.L;
const RUNS=process.argv[2]||600, arch=process.argv[3]||'generalist', extra=process.argv.slice(4);
const mi=extra.indexOf('--mode'), MODE=mi>=0?extra[mi+1]:'standard';
function win(force){ const f='/tmp/f_'+process.pid+'.json'; cp.execFileSync('node',[path.join(__dirname,'sim10.js'),'--runs',RUNS,'--procs','2','--arch',arch,'--quiet','--json',f,'--forceAt','4',...(force?['--force',force]:[]),...extra],{encoding:'utf8'}); const A=JSON.parse(require('fs').readFileSync(f,'utf8')); return 100*A.wins/A.runs; }
const base=win(null); console.log('base',MODE,base.toFixed(1));
const only=process.env.ITEMS?process.env.ITEMS.split(','):null;
const items=[...L.PATRONS.filter(p=>MODE==='turbo'||!p.turbo).map(p=>'crew:'+p.id),...Object.keys(L.UP_BY_ID).map(t=>'tech:'+t),...L.DISCOVERIES.map(d=>'disc:'+d.id)];
const res=[]; for(const it of items){ if(only&&!only.includes(it)) continue; const w=win(it); res.push([it,w-base]); console.log(it,(w-base).toFixed(1)); }
if(process.env.CSV) require('fs').appendFileSync(process.env.CSV,res.map(([it,d])=>{ const [k,id]=it.split(':'); return [k,id,MODE,d.toFixed(1)].join(','); }).join('\n')+'\n');
