// usage: node tune10.js ARCH RUNS ITERS [--mode turbo] [json cfg/cn overrides]  -> fits CFG.targets (or CFG.targetsTurbo with --mode turbo) so generalist first-try clear follows 95%->60%
const S=require('./sim10.js'); const L=S.L;
const arch=process.argv[2]||'generalist', RUNS=+process.argv[3]||800, IT=+process.argv[4]||4;
const want=n=>0.95-0.43*(n-1)/11;
const MI=process.argv.indexOf('--mode'), MODE=MI>=0?process.argv[MI+1]:(process.env.MODE||'standard');
const TK=MODE==='turbo'?'targetsTurbo':'targets';
let T=L.CFG[TK].slice(); if(process.env.T0) T=JSON.parse(process.env.T0);
for(let it=0;it<IT;it++){
  L.CFG[TK].splice(0,12,...T);
  const tot=Array.from({length:13},()=>[]); let wins=0;
  for(let i=0;i<RUNS;i++){ const r=S.runOne(1+i,{mode:MODE}); if(r.won) wins++; for(const a of r.attempts) if(a.att===1) tot[a.n].push(a.total); }
  const nt=T.slice(), cl=[];
  for(let n=1;n<=12;n++){ const a=tot[n].sort((x,y)=>x-y); const cur=a.filter(x=>x>=T[n-1]).length/a.length; cl.push(cur);
    const q=a[Math.min(a.length-1,Math.floor(a.length*(1-want(n))))]; nt[n-1]=Math.round(Math.sqrt(T[n-1]*Math.max(10,q))/5)*5; }
  console.log('it',it,'win',(100*wins/RUNS).toFixed(1),'clear',cl.map(x=>Math.round(x*100)).join(' '),'\n targets',JSON.stringify(T));
  T=nt;
}
console.log('FINAL',JSON.stringify(T));
