// usage: node force10.js RUNS [arch] -> forced-ownership impact (from M4) for every crew/tech/disc, procs=2 via child processes
const cp=require('child_process'), S=require('./sim10.js'), L=S.L;
const RUNS=process.argv[2]||600, arch=process.argv[3]||'generalist', extra=process.argv.slice(4);
function win(force){ const out=cp.execFileSync('node',['sim10.js','--runs',RUNS,'--procs','2','--arch',arch,'--quiet','--json','/tmp/f_'+process.pid+'.json','--forceAt','4',...(force?['--force',force]:[]),...extra],{encoding:'utf8'}); const A=JSON.parse(require('fs').readFileSync('/tmp/f_'+process.pid+'.json','utf8')); return 100*A.wins/A.runs; }
const base=win(null); console.log('base',base.toFixed(1));
const only=process.env.ITEMS?process.env.ITEMS.split(','):null; const items0=[...L.PATRONS.filter(p=>!/relay$/.test(p.id)||true).map(p=>'crew:'+p.id),...Object.keys(L.UP_BY_ID).map(t=>'tech:'+t),...L.DISCOVERIES.map(d=>'disc:'+d.id)]; const items=items0;
const res=[]; for(const it of items){ if(only&&!only.includes(it)) continue; if(it.startsWith('crew:')&&!L.PATRON_BY_ID[it.slice(5)]) continue; const w=win(it); res.push([it,w-base]); console.log(it,(w-base).toFixed(1)); }
