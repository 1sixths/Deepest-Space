'use strict';
// usage: node fuzz_saves.js [RUNS=60]  -> plays full bot runs (some with forced new crew / Discoveries) and, after EVERY game action
// (play, discard, refill, destroy, undo, Starport buy / pick / sell / skip, mission settle), saves and parses the state: it must always load.
// A second set of runs (RUNS/2, smart play by the sim10 bot) continues into Infinite with Body Doubles, crew levels, Research Grants and Training.
const S=require('./sim10.js'), L=S.L;
const RUNS=+process.argv[2]||60; const cur={R:null,V:null}; let checks=0, bad=0, first=null;
const NEW=['choreographer','repeater','conductor','researcher','geologist','rationer','bullseye','fullrow','pointpilot','wanderer','drummer','rowmatch','completionist','bosun','oddfleet','evenfleet','burnout'];
const DISC=['restock','berth','bodydouble','grant','alignment','cartographer','wormhole','darkstar','reverse'];
function check(label,where,R,V){
  if(!R||!V) return; checks++;
  try{ const s=L.serializeSave(R,V,where,false), p=L.parseSave(s); if(!p||p.legacy||!p.run||!p.V||p.where!==where) throw new Error('unloadable');
    if(p.run.deck.length!==R.deck.length) throw new Error('deck changed'); if(p.run.patrons.join()!==R.patrons.join()) throw new Error('crew changed');
    const canon=v=>JSON.stringify(v||null,(k,x)=>x&&typeof x==='object'&&!Array.isArray(x)?Object.keys(x).sort().reduce((o,k2)=>(o[k2]=x[k2],o),{}):x);
    for(const k of ['clv','pend','infinite','won','cleared']) if(canon(p.run[k])!==canon(R[k])) throw new Error(k+' changed: '+canon(R[k])+' -> '+canon(p.run[k]));
    // (those three also run outside the Starport, where R.sp is left over from the last visit)
    if(where==='shop'&&!['pickDiscovery','pickDiscoveryAlt','continueInfinite','levelUp'].includes(label)){ const tiles=sp=>sp&&[sp.crew,sp.supply].map(z=>z.map(t=>[t.k,t.id,t.kind,t.planet,t.tech,!!t.plus,!!t.imp,!!t.sale,!!t.sold,t.price].join()));
      if(canon(tiles(p.run.sp))!==canon(tiles(R.sp))) throw new Error('Starport tiles changed: '+canon(tiles(R.sp))+' -> '+canon(tiles(p.run.sp)));
      if(R.sp&&(p.run.sp.imp||0)!==(R.sp.imp||0)) throw new Error('Importer uses changed'); if(canon(p.run.pack)!==canon(R.pack)) throw new Error('pack changed: '+canon(R.pack)+' -> '+canon(p.run.pack)); }
    if(R.infinite&&canon(p.run.bossPlan)!==canon(R.bossPlan)) throw new Error('hazard plan changed: '+canon(R.bossPlan)+' -> '+canon(p.run.bossPlan));
    const s2=L.serializeSave(p.run,p.V,where,false), p2=L.parseSave(s2); if(!p2) throw new Error('second load failed'); }
  catch(e){ bad++; if(!first) first=label+' ('+where+'): '+e.message; }
}
const wrapV=(name)=>{ const f=L[name]; L[name]=function(V){ const r=f.apply(this,arguments); if(cur.R&&V&&V.cols) check(name,'voyage',cur.R,V); return r; }; };
['playCard','playFromPile','discardCard','destroyTop','refillHand','drawCard','secondWind','undoLast','placeClone','skipClone'].forEach(wrapV);
const wrapR=(name)=>{ const f=L[name]; L[name]=function(R){ const r=f.apply(this,arguments); if(R&&R.deck&&R.sp) check(name,'shop',R,cur.V); return r; }; };
['buyTile','packPick','packApply','packSkip','sellPatron','rerollOffers','rerollSupply','pickDiscovery','pendAurum','pendDouble','pendLevel','pendGrant','continueInfinite','levelUp','pickDiscoveryAlt','packPickAlt','pendFree'].forEach(wrapR);
{ const f=L.startMission; L.startMission=function(R){ const V=f.apply(this,arguments); cur.R=R; cur.V=V; check('startMission','voyage',R,V); return V; }; }
{ const f=L.settleVoyage; L.settleVoyage=function(R,V){ const r=f.apply(this,arguments); check('settleVoyage','result',R,V); return r; }; }
{ const f=L.enterTradingPost; L.enterTradingPost=function(R){ const r=f.apply(this,arguments); check('enterTradingPost','shop',R,cur.V); return r; }; }
for(let i=0;i<RUNS;i++){
  const force={crew:[],tech:[],disc:[]};
  if(i%2){ const pick=(a,n)=>{ const o=[]; while(o.length<n){ const x=a[(i*7+o.length*5+Math.floor(i/3))%a.length]; if(!o.includes(x)) o.push(x); else o.push(a[(a.indexOf(x)+1)%a.length]); } return o.filter((x,k,a2)=>a2.indexOf(x)===k); };
    force.crew=pick(NEW,3); force.disc=pick(DISC,2); force.tech=i%8===5?['supernova','slipstream','supplyline','crossbeam']:i%4===1?['twin','echo']:i%4===3?['clone','wild']:['shifter','boostercore']; }
  S.runOne(1000+i,{mode:'turbo',force,forceAt:i%6===1?3:1});
}
// Restock + Dispatcher + Importer: every visit buys tiles (the upgrade first), rerolls both rows and buys again
let rs=0, ups=0, aur=0;
{ const enter=L.enterTradingPost;
  L.enterTradingPost=function(R,rng){ R.aurumFree=R.voyage%3===0; const r=enter.apply(this,arguments); if(R.pend&&R.pend[0].k==='aurum'){ aur++; if(L.pendAurum(R,rng).ok) L.packSkip(R); }
    const gold=R.gold; R.gold=200;
    for(let round=0;round<3;round++){ for(const z of ['crew','supply']) for(let i=R.sp[z].length-1;i>=0;i-=1+(round+i)%2){ const t=R.sp[z][i]; if(t.kind==='chart'&&round) continue; if(t.k==='crew'&&R.patrons.length>=3) { t.sold=true; continue; }
          const b=L.buyTile(R,z,i,rng); if(b.ok&&t.k==='up') ups++; if(R.pack){ if(R.pack.kind==='tech'&&R.pack.stage===2) L.packApply(R,R.pack.cards[0]); else L.packSkip(R); } }
      if(L.rerollOffers(R,rng).ok) rs++; if(L.rerollSupply(R,rng).ok) rs++; }
    R.gold=gold; return r; };
  for(let i=0;i<Math.ceil(RUNS/3);i++) S.runOne(9000+i,{mode:'turbo',force:{crew:['dispatcher','importer'],disc:['restock'],tech:[]}});
  L.enterTradingPost=enter; }
console.log('restock fuzz: '+rs+' rerolls, '+ups+' upgrade tiles bought, '+aur+' Aurum picks');
if(!rs||!ups||!aur){ bad++; if(!first) first='the Restock runs did not reach what they should'; }
// Infinite: forced crew (so doubles and levels have something to work on), extra Body Double / Grant / free level picks, a huge hull so runs get deep
let inf=0, deepest=0, dbl=0, lvl=0;
for(let i=0;i<Math.ceil(RUNS/2);i++){
  const crew=[NEW[i%NEW.length],'heavycargo',['investor','saboteur','odometer','longhaul','daredevil','burnout','rationer','chainreaction'][i%8]];
  const cont=L.continueInfinite;
  L.continueInfinite=function(R){ const r=cont.apply(this,arguments); if(r.ok){ inf++; R.pend=(R.pend||[]).concat({k:'double'},{k:'grant'},{k:'level'}); R.hull=6; } return r; };
  const enter=L.enterTradingPost;
  L.enterTradingPost=function(R){ if(R.infinite&&R.voyage%2===0) (R.pend||(R.pend=[])).push({k:['level','double','grant'][(R.voyage/2)%3]}); const r=enter.apply(this,arguments); return r; };
  const settle=L.settleVoyage;
  // every mission up to 12 is won, and the first few Infinite ones, so every run reaches Infinite and its double hazards
  L.settleVoyage=function(R,V,res){ const n=V.n; if(n<=12||(i%3===0&&n<=27)) res.total=Math.max(res.total,V.target); const r=settle.apply(this,arguments); deepest=Math.max(deepest,R.cleared||0); if(R.patrons.some(k=>k!==L.baseId(k))) dbl++; if(R.clv) lvl++; return r; };
  S.runOne(5000+i,{mode:'turbo',infinite:true,force:{crew,disc:['bodydouble','grant'],tech:[]}});
  L.continueInfinite=cont; L.enterTradingPost=enter; L.settleVoyage=settle;
}
console.log('infinite fuzz: '+inf+' runs continued, deepest mission cleared '+deepest+', missions with a double '+dbl+', with levels '+lvl);
if(!inf||!dbl||!lvl||deepest<24){ bad++; if(!first) first='the Infinite runs did not reach what they should'; }
// v0.16.0: the new crew (with their Body Doubles) and Cinder Lv 3, so the free Booster is in every mission
const V16=['loadmaster','parade','deepranger','banker','relayop','drifter','recruiter','broadcaster','fullrow','choreographer','drummer','marathon','oneofakind','highroller','saboteur'];
let free=0, copies=0, grew=0;
{ const start=L.startMission; L.startMission=function(R){ R.planets[0]=Math.max(3,R.planets[0]||0); const V=start.apply(this,arguments); if(V.hand.some(c=>c.fr)) free++; return V; };
  const settle=L.settleVoyage; L.settleVoyage=function(R,V){ if(V.cols.some(col=>col.some(c=>c.bc))) copies++; const r=settle.apply(this,arguments); if(['parade','deepranger','recruiter','drummer','choreographer'].some(k=>R.cs&&R.cs[k]!=null)) grew++; return r; };
  for(let i=0;i<RUNS;i++){ const crew=[V16[i%V16.length],V16[(i+5)%V16.length],V16[(i+10)%V16.length]]; if(i%4===0) crew.push('broadcaster','broadcaster_2');
    S.runOne(12000+i,{mode:'turbo',force:{crew:[...new Set(crew)],disc:i%3===0?['secondwind','openinv']:['secondwind'],tech:i%2?['twin','clone']:[]}}); }
  L.startMission=start; L.settleVoyage=settle; }
console.log('v0.16.0 fuzz: '+free+' missions with the free Booster, '+copies+' with Broadcaster copies, '+grew+' with grown new counters');
if(!free||!copies||!grew){ bad++; if(!first) first='the v0.16.0 runs did not reach what they should'; }
console.log('save fuzz: '+RUNS+' runs, '+checks+' save+parse checks, '+bad+' failures'+(first?' (first: '+first+')':''));
process.exit(bad?1:0);
