'use strict';
// Deepest Space v0.10 bot + simulator. Runs the REAL logic (the <script id="logic"> block) for full 12-mission runs.
// usage: node sim9.js --runs 2000 [--seed 1] [--cfg '{"targets":[...]}'] [--cn '{"reserve":50}'] [--force crew:luckynumber,tech:gilded,disc:deeppockets] [--json out.json] [--boss HAZARD_ID] [--procs 2] [--mode turbo|standard (default turbo)] [--quiet]
const fs=require('fs'), cp=require('child_process');
const FILE=process.env.EXPEDITIONS_HTML||require('path').join(__dirname,'..','index.html');
function loadLogic(){
  const html=fs.readFileSync(FILE,'utf8'), src=html.match(/<script id="logic">([\s\S]*?)<\/script>/)[1];
  const names=[...src.matchAll(/^(?:function|const)\s+([A-Za-z_]\w*)/gm)].map(m=>m[1]);
  return new Function(src+'\nreturn {'+names.join(',')+'};')();
}
const L=loadLogic(); const slotsOf=R=>L.crewSlots?L.crewSlots(R):L.CFG.maxPatrons;
const mulberry=a=>()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};

/* ============================ the bot ============================ */
// The bot estimates each route's FINAL score ("routeEst": cards now + the cards it expects to add, times Booster Warp) and
// plays the card that raises the projected board the most. It is crew-agnostic on purpose (it knows only Distance, Fuel, Deep Space,
// Boosters and planet levels); it reads the unseen deck like a player can in the deck viewer.
const BOT={capK:1.0,pDraw:0.33,startPen:0};
function unseenCounts(V){ const u=[0,1,2,3].map(()=>new Array(12).fill(0)); for(const c of V.draw) if(!c.w) u[c.c][c.v]++; return u; }
function routeEst(V,pids,ci,cards,top,excl,ctx){
  const lv=(V.lv||[])[ci]||0, pg=L.planetGain(V.lv,ci,L.patObjs(pids,V.clv)), per=L.CFG.cardChips+pg.chips;
  let nums=0; for(const c of cards) if(!c.w) nums++;
  let later=0, sumAfter=0, B=0;
  for(let i=cards.length-1;i>=0;i--){ const c=cards[i]; if(L.isBoost(c)){ B++; sumAfter+=later; } if(!c.w) later++; }
  let h=0; for(const c of V.hand){ if(c.w||excl===c||c.hid) continue; if(c.c===ci&&c.v>=top&&!L.hasUp(c,'numberless')) h++; }
  let u=0; for(let x=Math.max(2,top);x<=10;x++) u+=ctx.unseen[ci][x];
  const cap=ctx.capK*Math.max(0,V.days-1)/Math.max(1,ctx.open+(L.isStarted(V.cols[ci])?0:1));
  const A=Math.min(h+ctx.pDraw*u,cap,11-nums);
  const cnt=cards.length+A, deep=L.deepBonus(ci,lv,Math.round(cnt));
  const cF=Math.round(cnt), CNn=L.CFG.cn;
  let base=per*(nums+A)+deep-V.supply-((V.boss&&V.boss.perCard)||0)*cF-(pids.includes('completionist')?(L.CFG.cn.completeFuel||0)*(V.n||0):0)-(V.boss&&V.boss.meteor&&nums+A>0?V.n:0);
  if(pids.includes('oddfleet')&&cF%2===1) base+=CNn.odd;                        // The Oddball: the bot aims for an odd card count
  const rate=ctx.rate;
  const bw=rate*(sumAfter+B*A);
  let warp=base>=0?(1+pg.mult+bw):Math.max(0.3,1+bw);
  if(pids.includes('evenfleet')&&cF>0&&cF%2===0) warp+=CNn.even;               // The Even-Keel: +1 Warp on an even card count
  if(pids.includes('completionist')&&base<0) warp=1+pg.mult+bw;           // Warp applies to negative routes too
  return base*warp;
}
// v0.11.8 Clone: the bot puts the free copy on the legal route where the finished board scores most (real scoring). v0.13.0: it never spends Cartographer on a copy,
// and skips when the copy would hurt (a 3rd route with Daredevil, a new route that can't get positive in the days left, or a worse final board on the last day).
function botClone(V,pids){
  const all=L.cloneCols(V,pids), carto=L.cloneCartoCols(V,pids); if(!all.length) return {ok:false};
  const orig=V.cols[V.clone.from].find(c=>c.id===V.clone.id), cid=V.cid, open=V.cols.filter(L.isStarted).length;
  const ctx={unseen:unseenCounts(V),rate:L.CFG.invMult,open,capK:BOT.capK,pDraw:BOT.pDraw};
  let best=null, bv=-1e18;
  for(const ci of all){ if(carto.includes(ci)) continue;
    const k=L.cloneCopy(V,orig,ci), started=L.isStarted(V.cols[ci]);
    if(!started&&((pids.includes('daredevil')&&open>=2)||routeEst(V,pids,ci,[k],L.ev(k),null,ctx)<=0)) continue;
    const cs2=V.cols.map((c,i)=>i===ci?c.concat([k]):c), v=L.scoreVoyage(Object.assign({},V,{cols:cs2}),pids).total+(started?0:-0.5); if(v>bv){ bv=v; best=ci; } }
  V.cid=cid;
  if(best==null||(V.days<=0&&bv<L.scoreVoyage(V,pids).total)) return L.skipClone(V,pids);
  return L.placeClone(V,pids,best);
}
// v0.13.0 ROW MATCH: `now` = Points this placement wins at once (a match of 3 or 4), `pull` = a small value for setting one up with the cards in hand (also by padding a short route)
function rowValue(V,pids,P,card,ci,val){
  const col=V.cols[ci], row=col.length;
  const numAt=(i,r)=>{ const c=V.cols[i][r]; return c&&L.hasVal(c)?L.ev(c):null; };
  const mult=(1+L.planetGain(V.lv,ci,L.patObjs(pids,V.clv)).mult)*(pids.includes('conductor')||pids.includes('choreographer')?1.4:1);
  const pay=n=>L.rowPay(n,P,V.cs), others=[0,1,2,3].filter(i=>i!==ci);
  // hand cards (not this one) that could still fill row r of route i with number v
  const fits=(i,r,v)=>V.cols[i].length<=r&&V.hand.some(h=>h!==card&&!h.hid&&L.hasVal(h)&&h.v===v&&(h.c===i||L.hasUp(h,'wild'))&&v>=L.colTop(V.cols[i]));
  let now=0, pull=0;
  if(val!=null){
    const have=others.filter(i=>numAt(i,row)===val).length;
    if(have===2) now=3*pay(3); else if(have===3) now=4*pay(4)-3*pay(3);
    if(have<3){ const can=others.filter(i=>fits(i,row,val)).length;
      if(have+can>=2) pull+=(have===2?0.3:have===1?0.4:0.15)*pay(3)*Math.min(2,can);
      else if(have===1&&others.some(i=>V.cols[i].length<=row)) pull+=0.1*pay(3); }
  }
  // padding: this card moves route ci's next row to row+1; is there a match waiting there for a card in hand?
  for(const h of V.hand){ if(h===card||h.hid||!L.hasVal(h)||h.c!==ci||(val!=null&&h.v<val)) continue; if(others.filter(i=>numAt(i,row+1)===h.v).length>=2){ pull+=0.5*pay(3); break; } }
  return {now:now*mult,pull:pull*mult};
}
function playValue(V,pids,P,card,ci,ctx,shiftV){
  const col=V.cols[ci], started=L.isStarted(col), top=L.colTop(col);
  const before=started?routeEst(V,pids,ci,col,top,null,ctx):(pids.includes('completionist')?-V.supply-(L.CFG.cn.completeFuel||0)*(V.n||0):0);   // The Completionist: Fuel is already paid
  let after;
  if(card.w){ after=routeEst(V,pids,ci,col.concat([card]),top,card,ctx); }
  else if(L.hasUp(card,'numberless')){ after=routeEst(V,pids,ci,col.concat([{w:false,v:top,ups:['numberless']}]),top,card,ctx); }
  else { const v=shiftV!=null?shiftV:card.v; after=routeEst(V,pids,ci,col.concat([{w:false,v,ups:L.upsOf(card).slice(),c:ci}]),Math.max(top,v),card,ctx); }
  let val=after-before;
  if(L.upsOf(card).length&&!card.w) val+=L.upsOf(card).length;                          // upgrades want to be scored
  { const rv=rowValue(V,pids,P,card,ci,(card.w||L.hasUp(card,'numberless'))?null:(shiftV!=null?shiftV:card.v)); val+=rv.now+rv.pull; }
  if(pids.includes('repeater')&&!card.w&&V.repV!=null&&!L.hasUp(card,'numberless')&&(shiftV!=null?shiftV:card.v)===V.repV) val+=L.CFG.cn.repeat*((V.repN||0)+1);
  if(!started) val-=BOT.startPen;
  if(pids.includes('wanderer')&&V.tb&&V.tb.wlast>=0){ const wn=V.tb.wn||0; val+=ci!==V.tb.wlast?(wn+L.CFG.cn.wander):-wn*0.5; }   // The Wanderer: alternate routes (the bonus grows)
  const rt=CUR.route;
  if(rt==='deep'){ if(!started&&ctx.open>=CUR.maxR) val-=6; }
  else if(rt==='wide'){ if(!started) val+=7; }
  else if(rt==='balanced'){ const n=V.cols.map(c=>c.filter(x=>!x.w).length), m=n.reduce((a,b)=>a+b,0)/4; val-=1.5*(n[ci]-m); }
  if(!started&&V.boss&&V.boss.noNewAfter&&L.dayNo(V)>V.boss.noNewAfter) val-=999;
  if(L.playDays&&!ctx.inAdv){ const d=L.playDays(card,ci,P); if(d>1) val-=(d-1)*Math.max(0,ctx.adv()); }   // an off-color Booster (Open Boosters) costs an extra day: what a fresh card is worth
  return val;
}
function bestPlacement(V,pids,P,card,ctx){
  let best=null;
  for(const ci of L.legalCols(V,pids,card)){
    if(L.hasUp(card,'shifter')&&!card.w){
      for(const s of L.shiftOptions(V,pids,card,ci).filter(s=>s.ok)){ const val=playValue(V,pids,P,card,ci,ctx,s.v)+(s.d===0?0.05:0); if(!best||val>best.val) best={val,ci,sh:s.d}; }
    } else { const val=playValue(V,pids,P,card,ci,ctx); if(!best||val>best.val) best={val,ci}; }
  }
  return best;
}
function avgDrawValue(V,pids,P,ctx){
  // what a fresh card from the deck is worth on average (the value of cycling a free discard)
  let s=0,n=0; const seen={};
  for(const c of V.draw){ const key=c.c+':'+(c.w?'B':c.v); if(seen[key]===undefined){ const b=bestPlacement(V,pids,P,c,ctx); seen[key]=b?Math.max(0,b.val):0; } s+=seen[key]; n++; }
  return n?s/n:0;
}
function botTurnPlay(V,R,pids,P,ctx){
  let best={kind:'none',val:-1e9}, handBest=-1e9;
  for(const card of V.hand){ if(card.hid) continue;
    const b=bestPlacement(V,pids,P,card,ctx); if(b&&b.val>best.val){ best={kind:'play',card,ci:b.ci,sh:b.sh,val:b.val}; handBest=b.val; } }
  const adv=ctx.adv();
  if(!L.pileFaceDown(V)){
    for(const card of L.pileReach(V,pids)){ if(!L.canPlayFromPile(V,pids,card.id)) continue;
      const b=bestPlacement(V,pids,P,card,ctx); if(b&&b.val>Math.max(handBest,-1e8)+0.5*adv&&b.val>best.val-0.0) best={kind:'pile',card,ci:b.ci,sh:b.sh,val:b.val}; }
  }
  // worst card to discard (lowest keep value)
  let worst=null;
  for(const card of V.hand){ if(card.hid) continue; const b=bestPlacement(V,pids,P,card,ctx); const keep=b?Math.max(0,b.val):0; if(!worst||keep<worst.keep) worst={card,keep}; }
  const free=V.free>0;
  if(worst&&free&&worst.keep<adv*0.9) return {kind:'discard',card:worst.card};          // a free discard: swap a poor card for a fresh one at no day
  if(worst&&(best.kind==='none'||best.val< -worst.keep)) return {kind:'discard',card:worst.card};   // nothing worth playing: paid discard
  if(best.kind==='none'){ const h=V.hand.find(c=>c.hid); if(h) return {kind:'tryhid',card:h}; return {kind:'discard',card:V.hand[0]}; }
  return best;
}
function playMission(R,V,rng,stats){
  if(V.mode==='turbo') return playMissionTurbo(R,V,rng,stats);
  const pids=L.allPids(R), P=L.patObjs(pids); let guard=0;
  const rate=pids.includes('highroller')?0.28:L.CFG.invMult;
  while(!V.over&&guard++<200){
    if(V.phase==='clone'){ if(!botClone(V,pids).ok) break; continue; }
    const ctx={unseen:unseenCounts(V),rate,open:V.cols.filter(L.isStarted).length,capK:BOT.capK,pDraw:BOT.pDraw}; let advC=null; ctx.adv=()=>{ if(advC==null){ ctx.inAdv=true; advC=avgDrawValue(V,pids,P,ctx); ctx.inAdv=false; } return advC; };
    if(V.phase==='play'){
      const a=botTurnPlay(V,R,pids,P,ctx);
      let r;
      if(a.kind==='play') r=L.playCard(V,pids,a.card.id,a.ci,{sh:a.sh});
      else if(a.kind==='pile') r=L.playFromPile(V,pids,a.card.id,a.ci,{sh:a.sh});
      else if(a.kind==='tryhid'){ r=L.playCard(V,pids,a.card.id); if(!r.ok){ r=L.discardCard(V,a.card.id,pids); } }
      else r=L.discardCard(V,a.card.id,pids);
      if(!r.ok){ const c=V.hand.find(x=>!x.hid)||V.hand[0]; r=L.discardCard(V,c.id,pids); if(!r.ok) break; }
    } else if(V.phase==='draw'){
      let took=false; const tk=L.pileTakeable(V,pids);
      if(tk.length&&!L.pileFaceDown(V)){
        let bestC=null,bv=-1e9; for(const c of tk){ const b=bestPlacement(V,pids,P,c,ctx); const v=b?b.val:-5; if(v>bv){bv=v;bestC=c;} }
        if(bestC&&(bv>ctx.adv()*1.5+3||!L.canDrawDeck(V))){ L.drawCard(V,pids,'pile',bestC.id); took=true; }
      } else if(tk.length&&!L.canDrawDeck(V)){ L.drawCard(V,pids,'pile'); took=true; }
      if(!took){ if(!L.drawCard(V,pids,'deck')) { if(!L.drawCard(V,pids,'pile')) break; } }
    } else break;
  }
  if(!V.over){ V.over=true; }
}


/* ============================ Turbo bot ============================ */
// Turbo: any number of actions per turn. The bot reuses bestPlacement (the Standard play evaluation), adds the streak bonus
// (and the Turbo crews' bonuses when owned) to each play, chains good plays from hand and the pile top, and refills when no worthwhile play remains.
function turboBonus(V,pids,P,card,ci,ctx){
  const t=V.tb, ch=pids.includes('chainreaction')?L.CFG.cn.chainreaction:1;
  let b=L.CFG.turboStreak*t.streak*ch*(1+ctx.avgLvWarp);        // this play is streak position t.streak+1: +turboStreak*t.streak
  if(pids.includes('marathon')){ const n=(t.plays+1)%L.CFG.cn.marathonEvery; if(n===0) b+=L.CFG.cn.marathon*ctx.total*0.6; else b+=L.CFG.cn.marathon*ctx.total*0.6*0.15*n; }
  if(pids.includes('grandtour')&&!t.cycDone){ const missing=t.cyc.map((x,i)=>x?0:i).filter(i=>!t.cyc[i]); const started=V.cols.filter(L.isStarted).length+(L.isStarted(V.cols[ci])?0:1);
    if(missing.length===1&&missing[0]===ci) b+=L.CFG.cn.grandtour*started; else if(!t.cyc[ci]) b+=L.CFG.cn.grandtour*started*0.2*(1+(4-missing.length)/3); }
  return b;
}
function turboEval(V,pids,P,ctx){
  let best=null;
  const consider=(card,kind)=>{ const b=bestPlacement(V,pids,P,card,ctx); if(!b) return; const val=b.val+turboBonus(V,pids,P,card,b.ci,ctx)+(kind==='pile'?0.3*ctx.adv():0); if(!best||val>best.val) best={kind,card,ci:b.ci,sh:b.sh,val,base:b.val}; };
  for(const card of V.hand) if(!card.hid) consider(card,'play');
  if(!L.pileFaceDown(V)) for(const card of L.pileReach(V,pids)){ if(L.canPlayFromPile(V,pids,card.id)) consider(card,'pile'); }
  return best;
}
function botTurboAction(V,R,pids,P,ctx){
  const best=turboEval(V,pids,P,ctx), adv=ctx.adv(), t=V.tb;
  const can=L.canRefill(V);
  let worst=null; for(const card of V.hand){ if(card.hid) continue; const b=bestPlacement(V,pids,P,card,ctx); const keep=b?Math.max(0,b.val):0; if(!worst||keep<worst.keep) worst={card,keep}; }
  const good=best&&best.val>(t.streak>=1?Math.max(0.5,adv*0.4):Math.max(1.5,adv*0.8));   // v0.10.4: a running streak lowers the bar (keep chaining before refilling)       // a worthwhile play
  if(good&&!(can&&t.streak===0&&V.hand.length<=V.hs-2&&best.val<adv*1.2)) return best;   // chain on; with a gutted hand and only a so-so play, refill first (free)
  if(can&&V.hand.length<V.hs&&(!best||best.val<=0||t.streak===0||!good)) return {kind:'refill'};
  if(!process.env.NODESTROY&&L.demoCol&&V.days>2){ const to=L.demoCol(V,pids); if(to!=null){ const top=V.pile[V.pile.length-1], col=V.cols[to], n=col.filter(c=>!c.w).length;
      if((L.isBoost(top)&&n>=2)||(L.isStarted(col)&&(!best||best.val<adv*0.5))) return {kind:'destroy'}; } }   // Demolitions Expert: send a useful card to the bottom of its route
  if(worst&&V.free>0&&worst.keep<adv*0.9) return {kind:'discard',card:worst.card};
  if(best&&(best.val>-(worst?worst.keep:0))) return best;
  if(worst&&V.hand.length) return {kind:'discard',card:worst.card};
  if(can) return {kind:'refill'};
  if(V.pile.length) return {kind:'destroy'};
  const h=V.hand.find(c=>c.hid); if(h) return {kind:'tryhid',card:h};
  return {kind:'none'};
}
function playMissionTurbo(R,V,rng,stats){
  const pids=L.allPids(R), P=L.patObjs(pids); let guard=0;
  const rate=pids.includes('highroller')?0.28:L.CFG.invMult;
  while(!V.over&&guard++<600){
    if(V.phase==='clone'){ const r0=botClone(V,pids); if(!r0.ok) break; continue; }
    const ctx={unseen:unseenCounts(V),rate,open:V.cols.filter(L.isStarted).length,capK:BOT.capK,pDraw:BOT.pDraw}; let advC=null; ctx.adv=()=>{ if(advC==null){ ctx.inAdv=true; advC=avgDrawValue(V,pids,P,ctx); ctx.inAdv=false; } return advC; };
    ctx.avgLvWarp=(V.lv||[0,0,0,0]).reduce((a,b)=>a+b,0)/4*L.CFG.lvWarp;
    ctx.total=0; for(let ci=0;ci<4;ci++){ const col=V.cols[ci]; if(L.isStarted(col)) ctx.total+=Math.max(0,routeEst(V,pids,ci,col,L.colTop(col),null,ctx)); }
    const a=botTurboAction(V,R,pids,P,ctx); let r={ok:true};
    if(a.kind==='play') r=L.playCard(V,pids,a.card.id,a.ci,{sh:a.sh});
    else if(a.kind==='pile') r=L.playFromPile(V,pids,a.card.id,a.ci,{sh:a.sh});
    else if(a.kind==='refill') r=L.refillHand(V,pids);
    else if(a.kind==='destroy') r=L.destroyTop(V,pids);
    else if(a.kind==='discard') r=L.discardCard(V,a.card.id,pids);
    else if(a.kind==='tryhid'){ r=L.playCard(V,pids,a.card.id); if(!r.ok) r=L.discardCard(V,a.card.id,pids); }
    else break;
    if(!r.ok){ if(L.canRefill(V)) r=L.refillHand(V,pids); else if(V.hand.length) r=L.discardCard(V,V.hand[0].id,pids); else if(V.pile.length) r=L.destroyTop(V,pids); if(!r.ok) break; }
  }
  if(!V.over){ V.over=true; }
}

/* ============================ archetypes ============================ */
const ARCH={
  generalist:{wish:[],route:'none'},
  deep:{wish:['longhaul','pathfinder','surveyor','trophycase','unbroken'],route:'deep',maxR:2,sup:'planet'},
  wide:{wish:['conductor','choreographer','caravan','portfolio','tightship','commonground','formation'],route:'wide'},
  balanced:{wish:['formation','matched','oneofakind','odometer'],route:'balanced'},
  planet:{wish:[],route:'none',sup:'planet'},
  tech:{wish:['techlover'],route:'none',sup:'tech'},
  booster:{wish:['compound','capstone','loneboost','escort','highroller'],route:'none'},
  economy:{wish:['contractor','tightship','dividend','financier'],route:'none',saveUntil:3}
};
let CUR=ARCH.generalist;
/* ============================ shop / rewards ============================ */
const TECH_PRI=['crossbeam','supernova','gilded','twin','clone','slipstream','overcharged','supplyline','boostercore','beacon','echo','shifter','numberless','wild','tractor'];
// v0.14.0: how a card takes a Tech: the new ups / growth, and what to replace (a group clash, or the 5th Tech: the weakest one, grown ones last). Older pages have no techResult.
const grownSum=c=>Object.values((c&&c.gr)||{}).reduce((a,b)=>a+b,0);
function withTech(card,id){ const u=L.UP_BY_ID[id]; if(!L.techResult) return {ups:L.upsOf(card).concat(id),gr:card.gr,drop:[]};
  let out, r=L.techResult(card,u);
  if(!r){ const c=L.techConflict(u,card); const keep=x=>{ const i=TECH_PRI.indexOf(x); return (i<0?-50:-i)+((card.gr&&card.gr[x])||0)*5; }; out=c.mode==='group'?true:c.out.slice().sort((a,b)=>keep(a)-keep(b))[0]; r=L.techResult(card,u,out); }
  return {ups:r.ups,gr:r.gr,drop:r.drop,out}; }
const DISC_PRI=['deeppockets','longvoyage','alignment','bodydouble','grant','quartermaster','restock','escapepod','deepsalvage','forecast','testlab','openinv','darkstar','secondwind','recon','berth','cartographer','wormhole','reverse'];
// v0.13.0: the free Tech Crate+ / Planet Survey+ is worth more than a Discovery this far down the list
const weakDisc=id=>{ const i=DISC_PRI.indexOf(id); return i<0||i>=DISC_PRI.indexOf('secondwind'); };
const freeKind=stat=>stat.techPacks<=stat.planetPacks?'tech':'planet';
function pickBy(opts,pri,rng){ let best=null,bi=1e9; for(const id of opts){ let i=pri.indexOf(id); if(i<0)i=50; i+=rng()*0.9; if(i<bi){bi=i;best=id;} } return best; }
function rarityRank(id){ const r=L.PATRON_BY_ID[id].rarity; return r==='rare'?3:r==='uncommon'?2:1; }
// which planet the bot prefers: the highest (focus), or the lowest when it plays wide; raising the only lowest planet also raises all four
function planetScore(lv,i){ const min=Math.min(...lv), wide=CUR.route==='wide'||CUR.route==='balanced';
  return (wide?-lv[i]:lv[i])+(lv[i]===min&&lv.filter(x=>x===min).length===1?2.5:0); }
function freePlanet(R,rng){ while(R.pack&&R.pack.kind==='planet'&&R.pack.free){ const lv=L.planetLvs(R); let best=R.pack.opts[0],bv=-1e9; for(const i2 of R.pack.opts){ const v=planetScore(lv,i2)+rng()*0.9; if(v>bv){bv=v;best=i2;} } if(!L.packPick(R,best,rng).ok) break; } }
// v0.12.0 pending picks (free crew level, Body Double, Research Grant): taken in the Starport, with each bot's own choices
function pendPicks(R,rng,pick){ let guard=0,p; while(guard++<30&&!R.pack&&(p=L.pendNext(R))){
  if(p.k==='level'){ if(!L.pendLevel(R,pick.level(L.levelKeys(R))).ok) break; }
  else if(p.k==='double'){ const d=pick.double(); if(!d||!L.pendDouble(R,d.src,d.replace,rng).ok) break; }
  else if(p.k==='aurum'){ if(!L.pendAurum(R,rng).ok) break; pick.open(R.pack.kind); if(R.pack) L.packSkip(R); }
  else if(p.k==='terra'){ if(!L.pendTerra(R,rng).ok) break; pick.open('planet'); if(R.pack) L.packSkip(R); }
  else if(p.k==='free'){ if(!L.pendFree(R,rng).ok) break; pick.open(R.pack.kind); if(R.pack) L.packSkip(R); }
  else { const kind=pick.grant(); if(!L.pendGrant(R,kind,rng).ok) break; pick.open(kind); if(R.pack) L.packSkip(R); } } }
const bestCrew=keys=>keys.slice().sort((a,b)=>rarityRank(L.baseId(b))-rarityRank(L.baseId(a)))[0];
function botPend(R,rng,stat){ pendPicks(R,rng,{ level:bestCrew, grant:()=>stat.techPacks<=stat.planetPacks?'tech':'planet', open:kind=>pickPack(R,kind,rng,stat),
  double:()=>{ const src=bestCrew(L.copyableKeys(R)); if(!src) return null; if(R.patrons.length<slotsOf(R)) return {src};
    const out=R.patrons.filter(id=>id!==src&&L.baseId(id)!=='bosun').sort((a,b)=>rarityRank(L.baseId(a))-rarityRank(L.baseId(b)))[0]; return out?{src,replace:out}:null; } }); }
function botShop(R,rng,pol,stat){
  L.enterTradingPost(R,rng); freePlanet(R,rng);
  stat.visits++; stat.goldIn+=R.gold; stat.goldVisits.push(R.gold);
  let guard=0;
  const idxOf=(zone,pred)=>R.sp[zone].map((t,i)=>({t,i})).filter(x=>!x.t.sold&&pred(x.t)&&L.canBuyTile(R,zone,x.i).ok);
  while(guard++<40){
    let acted=false;
    botPend(R,rng,stat);
    const crewN=R.patrons.length;
    const canCrew=idxOf('crew',t=>t.k==='crew');
    const wantCrew=crewN<pol.crewMin;
    const chooseCrew=()=>{ if(!canCrew.length||R.patrons.length>=slotsOf(R)) return false; const wv=id=>{const i=CUR.wish.indexOf(id);return i>=0?10-i*0.5:0;}; const pick=canCrew.slice().sort((a,b)=>(wv(b.t.id)-wv(a.t.id))+rarityRank(b.t.id)-rarityRank(a.t.id)+(rng()-.5)*.8)[0]; const r=L.buyTile(R,'crew',pick.i,rng); if(r.ok){ stat.crewBought++; return true;} return false; };
    if(CUR.wish.length&&canCrew.some(x=>CUR.wish.includes(x.t.id))&&crewN<slotsOf(R)){ const w=canCrew.filter(x=>CUR.wish.includes(x.t.id)).sort((a,b)=>CUR.wish.indexOf(a.t.id)-CUR.wish.indexOf(b.t.id))[0]; if(L.buyTile(R,'crew',w.i,rng).ok){ stat.crewBought++; acted=true; continue; } }
    if(wantCrew&&chooseCrew()){ acted=true; continue; }
    // Training (Infinite only): always worth buying when affordable
    { const tr=idxOf('supply',t=>t.kind==='training'); if(tr.length&&buyAndPick(R,tr[0].i,rng,stat)){ acted=true; continue; } }
    if(CUR.saveUntil&&R.voyage<CUR.saveUntil) break;
    // supply tiles: planets and tech alternate, planet first
    const ptot=stat.planetPacks, ttot=stat.techPacks;
    let order=(ptot<=ttot*1.2)?['planet','tech']:['tech','planet']; if(CUR.sup==='planet') order=['planet','tech']; else if(CUR.sup==='tech') order=['tech','planet']; if(CUR.only) order=[order[0]];
    let did=false;
    for(const k of order){
      if(k==='planet'&&pol.noPlanet) continue;
      const c=idxOf('supply',t=>t.kind===k).concat(idxOf('crew',t=>t.k==='up'&&t.kind===k)); if(!c.length) continue;   // research tiles and the top-row upgrade, cheapest first
      c.sort((a,b)=>a.t.price-b.t.price); const pk=c[0];
      if(pk.t.k==='up'?buyUpgrade(R,pk.i,rng,stat):buyAndPick(R,pk.i,rng,stat)){ did=true; break; }
    }
    if(did){ acted=true; continue; }
    if(CUR.only){ const o2=idxOf('supply',t=>t.kind===(CUR.sup==='planet'?'tech':'planet')); if(o2.length&&R.gold>=o2[0].t.price+0&&stat.visits>0&&R.gold>=10&&buyAndPick(R,o2[0].i,rng,stat)){ acted=true; continue; } }
    if(crewN<slotsOf(R)&&chooseCrew()){ acted=true; continue; }
    const sp=idxOf('supply',t=>(t.kind==='recruit'&&R.patrons.length<slotsOf(R))||t.kind==='chart');
    if(sp.length){ if(buyAndPick(R,sp[0].i,rng,stat)){ acted=true; continue; } }
    if(!acted&&R.patrons.includes('dispatcher')&&!R.sp.rerolls&&R.gold>=12&&L.rerollSupply(R,rng).ok) acted=true;   // one Dispatcher reroll with credits to spare
    if(!acted&&botRestock(R,rng)) acted=true;
    if(!acted) break;
  }
  botPend(R,rng,stat);
  L.leaveTradingPost(R);
  stat.goldOut+=R.gold;
}
// Restock: with most of a row bought and credits to spare, reroll to refill it (at most 3 rerolls a visit)
function botRestock(R,rng){
  if(!(R.discoveries||[]).includes('restock')||R.sp.rerolls>=3) return false;
  const price=L.rerollPrice?L.rerollPrice(R):L.CFG.rerollCost+L.CFG.rerollStep*R.sp.rerolls, spare=R.gold-price, sold=z=>R.sp[z].filter(t=>t.sold).length;
  if(spare<(price?7:0)) return false;
  if(R.patrons.includes('dispatcher')&&sold('supply')>=2&&L.rerollSupply(R,rng).ok) return true;
  return sold('crew')>=1&&L.rerollOffers(R,rng).ok;
}
function buyUpgrade(R,i,rng,stat){
  const t=R.sp.crew[i], kind=t.kind, tech=t.tech;
  const r=L.buyTile(R,'crew',i,rng); if(!r.ok) return false;
  if(kind==='planet') stat.planetPacks++; else { stat.techPacks++; pickCard(R,tech,rng,stat); }
  return true;
}
// put a Tech on one of the dealt cards: prefer cards without Tech, in the colour with the highest planet level, mid values
function pickCard(R,id,rng,stat){
  const lv=L.planetLvs(R); let best=null,bv=-1e9;
  for(const c of L.packCards(R)){ const t=withTech(c,id);
    let v=(L.upsOf(c).length?-8:0)+lv[c.c]*1.2+(c.v>=4&&c.v<=8?1:0)+(id==='crossbeam'?(10-c.v)*0.2:0)+rng(); /* Crossbeam: a low card lands in a low row, which more routes reach */
    for(const x of t.drop) v-=3+((c.gr&&c.gr[x])||0);                                                  // v0.14.0: replacing loses something, grown values most
    if(id==='echo'&&L.GROW_TECH&&L.upsOf(c).some(x=>L.GROW_TECH[x])&&!t.drop.length) v+=12+grownSum(c);   // Echo makes a growing Tech count and grow twice
    if(v>bv){bv=v;best={c,out:t.out};} }
  L.packApply(R,best.c.id,best.out); stat.techBought[id]=(stat.techBought[id]||0)+1;
}
function buyAndPick(R,i,rng,stat){
  const t=R.sp.supply[i], kind=t.kind;
  const r=L.buyTile(R,'supply',i,rng); if(!r.ok) return false;
  pickPack(R,kind,rng,stat); return true;
}
function pickPack(R,kind,rng,stat){
  if(kind==='training'){ stat.packs++; stat.trainings=(stat.trainings||0)+1; while(R.pack&&R.pack.kind==='training'&&L.packPick(R,bestCrew(R.pack.opts),rng).ok); return; }   // Training+: two picks
  if(kind==='tech'){
    stat.techPacks++; stat.packs++;
    if(L.canRerollPack&&L.canRerollPack(R,'tech')&&Math.min(...R.pack.opts.map(x=>{ const i=TECH_PRI.indexOf(x); return i<0?50:i; }))>6) L.rerollPack(R,'tech',rng);   // Test Lab: nothing near the top
    const id=pickBy(R.pack.opts,TECH_PRI,rng); const pr=L.packPick(R,id,rng);
    if(!pr.ok){ L.packSkip(R); return; }
    pickCard(R,id,rng,stat);
  } else if(kind==='planet'){
    stat.planetPacks++; stat.packs++;
    const lv=L.planetLvs(R); let best=R.pack.opts[0],bv=-1e9; for(const i2 of R.pack.opts){ const v=planetScore(lv,i2)+(R.pack.low===i2?2:0)+rng()*0.9; if(v>bv){bv=v;best=i2;} }   // the rare +2 option is worth a little more
    L.packPick(R,best,rng);
  } else if(kind==='recruit'){
    stat.packs++; stat.recruitPacks++; const wv=id=>{const i=CUR.wish.indexOf(id);return i>=0?10-i*0.5:0;}; const id=R.pack.opts.slice().sort((a,b)=>wv(b)-wv(a)+rarityRank(b)-rarityRank(a)+(rng()-.5))[0]; L.packPick(R,id,rng); stat.crewBought++;
  } else { stat.packs++; stat.chartPacks++; const id=pickBy(R.pack.opts,DISC_PRI,rng);
    if(weakDisc(id)&&L.packPickAlt(R,freeKind(stat),rng).ok) pickPack(R,R.pack.kind,rng,stat); else { L.packPick(R,id,rng); freePlanet(R,rng); } }
}

/* ============================ one run ============================ */
function newStat(){ return {visits:0,goldIn:0,goldOut:0,goldVisits:[],crewBought:0,packs:0,techPacks:0,planetPacks:0,recruitPacks:0,chartPacks:0,techBought:{}}; }
let SMART=null;
function botImpl(name){ if(name==='smart'){ if(!SMART) SMART=require('./smart10.js'); return SMART; } return {playMission,botShop}; }   // --bot smart (tools/smart10.js); the default stays the old bot
function runOne(seed,opt){
  const BI=botImpl(opt.bot);
  const rng=mulberry(seed*7919+13);
  const R=L.newRun(rng,opt.mode==='turbo'?'turbo':'standard'); R.voyage=0;
  if(opt.boss){ if(!L.BOSS_DEFS[opt.boss]) throw new Error('unknown hazard '+opt.boss); for(const m of [3,6,9]) R.bossPlan[m]=opt.boss; }   // --boss ID: that hazard at missions 3, 6 and 9
  const F=opt.force||{};
  const forceAt=opt.forceAt||1; let forced=false;
  const doForce=()=>{ forced=true; R._forced=(F.crew||[]).slice(); (F.crew||[]).forEach(id=>{ if(!R.patrons.includes(id)) R.patrons.push(id); });
  (F.disc||[]).forEach(id=>{ L.grantDiscovery(R,id,'forced',Math.floor(rng()*4)); });
  (F.tech||[]).forEach(id=>{ const cands=R.deck.filter(c=>L.techEligible(L.UP_BY_ID[id],c)&&!L.upsOf(c).length); const c=cands[Math.floor(rng()*cands.length)]; if(c) c.ups=L.upsOf(c).concat(id); }); };
  const pol={crewMin:opt.crewMin!=null?opt.crewMin:3,noPlanet:!!opt.noPlanet,crewless:!!opt.crewless,wide:!!opt.wide};
  const stat=newStat();
  const res={seed,infinite:!!opt.infinite,cleared:0,won:false,over:false,firstTry:[],attempts:[],crewMax:0,missionReached:0,crewOwned:new Set(),discOwned:new Set(),techOwned:new Set(),stat,hullEnd:0,m8:null,dist:{tot:0,streak:0,chain:0}};
  let guard=0;
  while(guard++<(opt.infinite?400:60)){
    if(!forced&&(R.voyage||0)+1>=forceAt) doForce();
    const V=L.startMission(R,rng);
    // forced tech on a second card too (2 copies) not needed
    R._wide=!!opt.wide;
    BI.playMission(R,V,rng,stat);
    const pr=L.scoreVoyage(V,L.allPids(R));
    if(V.mode==='turbo'&&pr.cols) pr.cols.forEach(c=>{ res.dist.tot+=(c.chips||0); res.dist.streak+=(c.streakChips||0); res.dist.chain+=(c.chainChips||0); });
    const r=L.settleVoyage(R,V,pr,rng);
    const att=V.attempt||1;
    res.attempts.push({n:V.n,att,win:r.win,total:r.total,target:V.target,boss:!!V.boss,gold:R.gold});
    if(att===1&&V.n<=L.CFG.voyages) res.firstTry[V.n]=r.win?1:0;
    res.missionReached=Math.max(res.missionReached,Math.min(13,V.n));
    R.patrons.forEach(id=>res.crewOwned.add(L.baseId(id))); (R.discoveries||[]).forEach(id=>res.discOwned.add(id));
    R.deck.forEach(c=>{ L.upsOf(c).forEach(x=>res.techOwned.add(x)); });
    if(V.n===8&&att>=1&&res.m8==null) res.m8={crew:R.patrons.length,packs:stat.packs,gold:R.gold};
    if(r.win&&r.last){ res.won=true; res.cleared=V.n; if(!opt.infinite) break; L.continueInfinite(R,rng); }
    if(r.win&&R.infinite) res.cleared=Math.max(res.cleared,V.n);
    if(r.over){ if(!res.won) res.over=true; break; }
    if(r.win&&(R.discoveryOffers||[]).length){ const id=pickBy(R.discoveryOffers,DISC_PRI,rng); if(weakDisc(id)) L.pickDiscoveryAlt(R,freeKind(stat)); else L.pickDiscovery(R,id); }
    BI.botShop(R,rng,pol,stat);
  }
  res.hullEnd=R.hull;
  if(opt.x) res.x=extras(R,res,stat);
  return res;
}

// --x: extra numbers for the bot trials (final crew counters, shop offered/bought). Only computed with --x, so default output is unchanged.
function counterValue(id,cs){ const N=L.CFG.cn; cs=cs||{};
  switch(id){ case 'investor':return N.invest+(cs.investor||0); case 'saboteur':return N.sabo+(cs.saboteur||0); case 'odometer':return cs.odometer!=null?cs.odometer:N.odo;
    case 'trophycase':return N.trophy+(cs.trophyGrow||0); case 'longhaul':return N.longhaul+(cs.longhaul||0); case 'daredevil':return N.dare+(cs.daredevil||0);
    case 'burnout':return cs.burnout!=null?cs.burnout:N.burn; case 'reservetank':return cs.reserve!=null?cs.reserve:N.reserve; case 'rationer':return cs.rationer!=null?cs.rationer:N.ration; }
  return null; }
function extras(R,res,stat){ const x={n:1,cv:{},items:stat.items||{}};
  for(const id of R.patrons){ const v=counterValue(id,R.cs); if(v!=null) x.cv[id]={sum:v,n:1,mis:res.attempts.length}; }
  return x; }
function mergeX(a,b){ if(!a) return b; if(!b) return a; if(typeof a==='number') return a+(b||0); const o=Object.assign({},a); for(const k in b) o[k]=k in a?mergeX(a[k],b[k]):b[k]; return o; }
/* ============================ aggregation ============================ */
function aggregate(list){
  const A={runs:list.length,wins:0,clear1:new Array(13).fill(0),reach1:new Array(13).fill(0),att:new Array(13).fill(0),crewCount:{},crewWin:{},discCount:{},discWin:{},techCount:{},techWin:{},
    infinite:list.some(r=>r.infinite),cleared:{},visits:0,goldIn:0,crewBought:0,packs:0,crewM8:0,packsM8:0,m8n:0,lastMission:new Array(14).fill(0),crewEnd:0,goldVisitsTotal:0,dTot:0,dStreak:0,dChain:0};
  for(const r of list){
    if(r.x) A.x=mergeX(A.x,r.x);
    if(r.won){ A.wins++; A.cleared[r.cleared]=(A.cleared[r.cleared]||0)+1; }
    r.firstTry.forEach((v,n)=>{ if(v==null) return; A.reach1[n]++; A.clear1[n]+=v; });
    A.lastMission[r.missionReached]++; A.dTot+=r.dist.tot; A.dStreak+=r.dist.streak; A.dChain+=r.dist.chain;
    A.visits+=r.stat.visits; A.goldIn+=r.stat.goldIn; A.crewBought+=r.stat.crewBought; A.packs+=r.stat.packs;
    if(r.m8){ A.crewM8+=r.m8.crew; A.packsM8+=r.m8.packs; A.m8n++; }
    for(const id of r.crewOwned){ A.crewCount[id]=(A.crewCount[id]||0)+1; if(r.won) A.crewWin[id]=(A.crewWin[id]||0)+1; }
    for(const id of r.discOwned){ A.discCount[id]=(A.discCount[id]||0)+1; if(r.won) A.discWin[id]=(A.discWin[id]||0)+1; }
    for(const id of r.techOwned){ A.techCount[id]=(A.techCount[id]||0)+1; if(r.won) A.techWin[id]=(A.techWin[id]||0)+1; }
  }
  return A;
}
function merge(a,b){
  if(!a) return b;
  const m=Object.assign({},a);
  if(a.x||b.x) m.x=mergeX(a.x,b.x);
  m.infinite=a.infinite||b.infinite;
  ['runs','wins','visits','goldIn','crewBought','packs','crewM8','packsM8','m8n','dTot','dStreak','dChain'].forEach(k=>m[k]=a[k]+b[k]);
  ['clear1','reach1','att','lastMission'].forEach(k=>m[k]=a[k].map((x,i)=>x+(b[k][i]||0)));
  ['cleared','crewCount','crewWin','discCount','discWin','techCount','techWin'].forEach(k=>{ m[k]=Object.assign({},a[k]); for(const id in b[k]) m[k][id]=(m[k][id]||0)+b[k][id]; });
  return m;
}
let REPORT_MODE='standard';
function report(A,label){
  const pct=x=>(100*x).toFixed(1).padStart(5);
  const lines=[];
  lines.push((label||'')+' runs '+A.runs+'  WIN RATE '+pct(A.wins/A.runs)+'%   visits/run '+(A.visits/A.runs).toFixed(1)+'   avg credits at visit start '+(A.goldIn/Math.max(1,A.visits)).toFixed(1)+'   crew bought/run '+(A.crewBought/A.runs).toFixed(2)+'   packs bought/run '+(A.packs/A.runs).toFixed(2));
  if(A.dTot) lines.push('streak share of route card Distance (chips): streak '+(100*A.dStreak/A.dTot).toFixed(1)+'%, chain reaction '+(100*A.dChain/A.dTot).toFixed(1)+'%');
  lines.push('by mission 8 (runs that reached it): crew '+(A.crewM8/Math.max(1,A.m8n)).toFixed(2)+', packs '+(A.packsM8/Math.max(1,A.m8n)).toFixed(2)+' ('+A.m8n+' runs)');
  lines.push('mission  target  first-try clear%   (runs reaching)');
  for(let n=1;n<=12;n++) lines.push(String(n).padStart(4)+'  '+String((REPORT_MODE==='turbo'?L.CFG.targetsTurbo:L.CFG.targets)[n-1]).padStart(7)+'   '+pct(A.clear1[n]/Math.max(1,A.reach1[n]))+'%   ('+A.reach1[n]+')');
  if(A.infinite) lines.push(clearedReport(A.cleared));
  return lines.join('\n');
}
// Infinite: how far the runs that won mission 12 got (highest mission cleared)
function clearedReport(cl){
  const ks=Object.keys(cl).map(Number).sort((a,b)=>a-b), n=ks.reduce((a,k)=>a+cl[k],0); if(!n) return 'Infinite: no run won mission 12';
  const q=p=>{ let s=0; for(const k of ks){ s+=cl[k]; if(s>=p*n) return k; } return ks[ks.length-1]; };
  const bands={}; for(const k of ks){ const b=k<=12?'12':(13+3*Math.floor((k-13)/3))+'-'+(15+3*Math.floor((k-13)/3)); bands[b]=(bands[b]||0)+cl[k]; }
  return 'Infinite: '+n+' winning runs, highest mission cleared: median '+q(.5)+', 75th '+q(.75)+', 90th '+q(.9)+', 99th '+q(.99)+', max '+ks[ks.length-1]+'\n  '+Object.entries(bands).map(([b,c])=>b+': '+(100*c/n).toFixed(1)+'%').join(', ');
}

module.exports={pendPicks,botClone,BOT,L,runOne,aggregate,merge,report,mulberry,playMission,botShop,newStat,unseenCounts,pickBy,DISC_PRI,freePlanet,slotsOf,counterValue,rowValue,weakDisc,freeKind,planetScore,withTech,grownSum};   // before the CLI block: smart10.js requires this module lazily
/* ============================ CLI ============================ */
function parseArgs(){ const a=process.argv.slice(2),o={}; for(let i=0;i<a.length;i++){ if(a[i].startsWith('--')){ const k=a[i].slice(2); const nx=a[i+1]; if(nx==null||nx.startsWith('--')) o[k]=true; else { o[k]=nx; i++; } } } if(!o.mode) o.mode='turbo'; return o; }   // v0.10.19: Turbo rules are the default (--mode standard still works)
function applyOverrides(o){
  if(o.cfg){ Object.assign(L.CFG,JSON.parse(o.cfg)); }
  if(o.cn){ Object.assign(L.CFG.cn,JSON.parse(o.cn)); }
}
function parseForce(s){ const F={crew:[],tech:[],disc:[]}; if(!s) return F; s.split(',').forEach(x=>{ const [k,v]=x.split(':'); if(F[k]) F[k].push(v); }); return F; }
if(require.main===module){
  const o=parseArgs(); REPORT_MODE=o.mode==='turbo'?'turbo':'standard'; applyOverrides(o); if(o.arch) CUR=ARCH[o.arch];
  const runs=+o.runs||200, seed0=+o.seed||1, procs=+o.procs||1, F=parseForce(o.force);
  if(o.child){
    const out=[]; for(let i=0;i<runs;i++){ const r=runOne(seed0+i,{force:F,forceAt:+o.forceAt||1,crewMin:o.crewMin!=null?+o.crewMin:undefined,noPlanet:!!o.noplanet,mode:o.mode,bot:o.bot,infinite:!!o.infinite,x:!!o.x,boss:typeof o.boss==='string'?o.boss:null}); out.push(r); }
    const A=aggregate(out); process.stdout.write(JSON.stringify(A)); process.exit(0);
  }
  if(procs>1){
    const per=Math.ceil(runs/procs); let done=0,agg=null; const t0=Date.now();
    const args0=process.argv.slice(2).filter((x,i,a)=>!['--runs','--seed','--procs','--json'].includes(x)&&!['--runs','--seed','--procs','--json'].includes(a[i-1]));
    for(let p=0;p<procs;p++){
      const ch=cp.spawn(process.execPath,[__filename,...args0,'--child','--runs',String(Math.min(per,runs-p*per)),'--seed',String(seed0+p*per)],{stdio:['ignore','pipe','inherit']});
      let buf=''; ch.stdout.on('data',d=>buf+=d); ch.on('close',()=>{ agg=merge(agg,JSON.parse(buf)); if(++done===procs){ finish(agg,t0); } });
    }
  } else { const t0=Date.now(); const out=[]; for(let i=0;i<runs;i++) out.push(runOne(seed0+i,{force:F,forceAt:+o.forceAt||1,crewMin:o.crewMin!=null?+o.crewMin:undefined,noPlanet:!!o.noplanet,mode:o.mode,bot:o.bot,infinite:!!o.infinite,x:!!o.x,boss:typeof o.boss==='string'?o.boss:null})); finish(aggregate(out),t0); }
  function finish(A,t0){ if(o.json) fs.writeFileSync(o.json,JSON.stringify(A)); if(!o.quiet) console.log(report(A,o.label)); console.log('('+((Date.now()-t0)/1000).toFixed(1)+'s)'); }
}
