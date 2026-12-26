'use strict';
// usage: node fuzz_saves.js [RUNS=60]  -> plays full bot runs (some with forced new crew / Discoveries) and, after EVERY game action
// (play, discard, refill, destroy, undo, Starport buy / pick / sell / skip, mission settle), saves and parses the state: it must always load.
const S=require('./sim10.js'), L=S.L;
const RUNS=+process.argv[2]||60; const cur={R:null,V:null}; let checks=0, bad=0, first=null;
const NEW=['researcher','geologist','rationer','bullseye','fullrow','pointpilot','wanderer','drummer','rowmatch','completionist','bosun','oddfleet','evenfleet','burnout'];
const DISC=['berth','deepcore','alignment','cartographer','wormhole','darkstar','reverse'];
function check(label,where,R,V){
  if(!R||!V) return; checks++;
  try{ const s=L.serializeSave(R,V,where,false), p=L.parseSave(s); if(!p||p.legacy||!p.run||!p.V||p.where!==where) throw new Error('unloadable');
    if(p.run.deck.length!==R.deck.length) throw new Error('deck changed'); if(p.run.patrons.length!==R.patrons.length) throw new Error('crew changed');
    const s2=L.serializeSave(p.run,p.V,where,false), p2=L.parseSave(s2); if(!p2) throw new Error('second load failed'); }
  catch(e){ bad++; if(!first) first=label+' ('+where+'): '+e.message; }
}
const wrapV=(name)=>{ const f=L[name]; L[name]=function(V){ const r=f.apply(this,arguments); if(cur.R&&V&&V.cols) check(name,'voyage',cur.R,V); return r; }; };
['playCard','playFromPile','discardCard','destroyTop','refillHand','drawCard','secondWind','undoLast','placeClone'].forEach(wrapV);
const wrapR=(name)=>{ const f=L[name]; L[name]=function(R){ const r=f.apply(this,arguments); if(R&&R.deck&&R.sp) check(name,'shop',R,cur.V); return r; }; };
['buyTile','packPick','packApply','packSkip','sellPatron','rerollOffers','rerollSupply','pickDiscovery'].forEach(wrapR);
{ const f=L.startMission; L.startMission=function(R){ const V=f.apply(this,arguments); cur.R=R; cur.V=V; check('startMission','voyage',R,V); return V; }; }
{ const f=L.settleVoyage; L.settleVoyage=function(R,V){ const r=f.apply(this,arguments); check('settleVoyage','result',R,V); return r; }; }
{ const f=L.enterTradingPost; L.enterTradingPost=function(R){ const r=f.apply(this,arguments); check('enterTradingPost','shop',R,cur.V); return r; }; }
for(let i=0;i<RUNS;i++){
  const force={crew:[],tech:[],disc:[]};
  if(i%2){ const pick=(a,n)=>{ const o=[]; while(o.length<n){ const x=a[(i*7+o.length*5+Math.floor(i/3))%a.length]; if(!o.includes(x)) o.push(x); else o.push(a[(a.indexOf(x)+1)%a.length]); } return o.filter((x,k,a2)=>a2.indexOf(x)===k); };
    force.crew=pick(NEW,3); force.disc=pick(DISC,2); force.tech=i%8===5?['supernova','slipstream','supplyline','crossbeam']:i%4===1?['twin','echo']:i%4===3?['clone','wild']:['shifter','boostercore']; }
  S.runOne(1000+i,{mode:'turbo',force,forceAt:i%6===1?3:1});
}
console.log('save fuzz: '+RUNS+' runs, '+checks+' save+parse checks, '+bad+' failures'+(first?' (first: '+first+')':''));
process.exit(bad?1:0);
