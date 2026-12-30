'use strict';
// Deepest Space smart bot (--bot smart). Plays toward its crew, for rating cards. The old bot (sim10.js) stays the default and the one used for targets.
//
// MISSION PLAY: every action is judged by projecting the finished board and scoring it with the game's REAL scoring (L.scoreVoyage on a cloned board:
// owned crew, planets, Tech, counters). The projection = the board now + the cards the bot expects to add:
//   hand cards that still fit (a route takes any value >= its top), plus a share of the unseen deck (counts only, never its order), limited by the days left.
// A "plan" = which routes keep growing (all 15 subsets are compared; routes outside the plan are frozen). Each action (play / discard / refill) is scored by the best
// projected value after it, so it prefers the plan the hand and deck support, and it never plays a card that would strand lower cards it still wants.
// Value J = W*target*P(clear) + kS*projected score + growth. P(clear) is a logistic of the projected score vs the target, so extra points are worth little once the
// finish is safely past the target; then growth (permanent crew counters) takes over. See GROWTH below.
// SHOP: each offer is valued on the last missions' final boards re-scored with the offer applied (+ growth), picked with a softmax and ~10% random buys.
const S=require('./sim10.js'); const L=S.L, CFG=L.CFG, CN=CFG.cn;
const PARAM=Object.assign({q:0.75,reserve:0.1,runLen:4,W:3,sig:0.15,sigAdd:8,kS:0.4,gDisc:0.5,bias:1.0,pRand:0.1,tau:0.35,minGain:0.0005,boards:2,rowPull:0.3,
  bPlay:0.3,bRefill:0.2,bFree:0.1,presence:0.45,n8mid:7.0,n8w:0.8,gN8:1,lLin:0.3,lCap:8,lKeep:100},process.env.SMART?JSON.parse(process.env.SMART):{});
const mulberry=S.mulberry, hasUp=L.hasUp, ev=L.ev;
const clamp=(x,a,b)=>x<a?a:x>b?b:x;
const TARGETS=()=>L.targetsFor('turbo');
const futS=(n,end=CFG.voyages)=>{ let s=0; for(let m=n+1;m<=end;m++) s+=L.targetFor('turbo',m); return s; };
const endOf=(R,n)=>R&&R.infinite?n+6:CFG.voyages;   // Infinite: value things over the next two sectors   // sum of the targets still to come: what a permanent point is worth

/* ===================== GROWTH: one line per crew, saying what feeds it (value = permanent gain x a typical mission's worth x missions left) =====================
   c = {S: sum of future targets, left: missions left (0 on mission 12), wv: points of a permanent +1 Warp on every route, chipV: points of a permanent +1 Distance on one route,
        pileB: Boosters in the discard pile at mission end (not destroyed), negN: routes scoring negative, n8: routes of 8+ cards, f6: share of score on 6+ card routes,
        hits: scored 2s/10s, started: routes started, p: chance to clear, cs: counters}                                                                                                     */
const GROW={
  conductor:    c=>CN.conductorGrow*(c.rm3+2*c.rm4)*c.S/(CN.conductor+(c.cs.conductor||0)),   // row matches on the final board
  choreographer:c=>CN.choreoGrow*(c.rm3+c.rm4)*(3*CFG.rowMatch3*c.rm3+4*CFG.rowMatch4*c.rm4)*c.chipV,
  investor:  c=>CN.investGrow*c.pileB*c.wv*c.clean/4,                           // Boosters in the pile whose route is positive with no Booster on it (share of colors)
  saboteur:  c=>(CN.saboGrow!=null?CN.saboGrow:CN.sabo)*c.negN*c.wv,                                      // routes that score negative
  trophycase:c=>CN.trophyGrow*c.n7*c.chipV,                               // routes of CN.trophyFrom+ cards
  longhaul:  c=>CN.lhGrow*c.n8*c.f6/(CN.longhaul+(c.cs.longhaul||0))*c.S, // routes of 8+ cards (it multiplies the 6+ card routes' score)
  daredevil: c=>c.started<=2?CN.dareGrow*c.p/(CN.dare+(c.cs.daredevil||0))*c.S   // a clear with 2 or fewer routes ...
                            :-(c.cs0.daredevil||0)/(CN.dare+(c.cs0.daredevil||0))*c.S, // ... and a 3rd route throws the stored bonus away
  odometer:  c=>CN.odoGrow*c.clean*c.wv,                                  // positive routes with no Booster
  burnout:   c=>-Math.min(c.hits*CN.burnLoss,c.cs.burnout!=null?c.cs.burnout:CN.burn)*c.wv   // protect: each scored 2 or 10 costs Warp for good
};
// protect, applied per action: reservetank loses chips per discard; rationer loses Warp per refill
function discardCost(M,st){ if(!M.own.reservetank||!M.left) return 0; const r=M.V.cs.reserve!=null?M.V.cs.reserve:CN.reserve; return Math.min(r,CN.reserveLoss)*M.Mp*M.left; }
function refillCost(M){ if(!M.own.rationer||!M.left) return 0; const r=M.V.cs.rationer!=null?M.V.cs.rationer:CN.ration; return Math.min(r,CN.rationLoss)*M.S/M.Mp; }

function growth(M,res,pileB,p,cs,cs0,Sx,soft){
  if(!Sx.left) return 0;
  let sb=0,sp=0,neg=0,n8=0,n7=0,n6=0,started=0,clean=0;
  for(const c of res.cols){ if(c.count>0){ if(c.score>0&&!(c.invs&&c.invs.length)) clean++; if(soft) n7+=PARAM.gN8/(1+Math.exp(-(c.count-(PARAM.n8mid-1))/PARAM.n8w)); else if(c.count>=(CN.trophyFrom||8)) n7++; } }
  for(const c of res.cols){ if(c.count<=0) continue; started++; if(c.base>0) sb+=c.base; if(c.score>0) sp+=c.score; if(c.score<0) neg++; if(soft){ n8+=PARAM.gN8/(1+Math.exp(-(c.count-PARAM.n8mid)/PARAM.n8w)); } else if(c.count>=8) n8++; if(c.count>=6&&c.score>0) n6+=c.score; }
  const Mp=sb>0?clamp(sp/sb,1,8):1.5;
  const rm=L.rowMatches((M?M.PV.cols:Sx.cols)||[]), rm4=rm.filter(x=>x.routes.length>=4).length, rm3=rm.length-rm4;
  const c={rm3,rm4,S:Sx.S,left:Sx.left,wv:Sx.S/Mp,chipV:Mp*Sx.left,pileB,negN:neg,n8,n7,clean,f6:sp>0?n6/sp:0,hits:res.hits,started,p,cs,cs0};
  let g=0; for(const id in Sx.own) if(GROW[id]) g+=GROW[id](c);
  return g*PARAM.gDisc;
}

/* ===================== projection ===================== */
function unseen(V){ const u=[0,1,2,3].map(()=>new Array(11).fill(0)), ub=[0,0,0,0]; let n=0; for(const c of V.draw){ n++; if(c.w) ub[c.c]++; else u[c.c][c.v]++; } return {u,ub,n}; }   // counts only: the deck viewer, never the order
function newMission(R,V,pids){
  const own={}; for(const id of pids) own[id]=true;
  const M={R,V,pids,own,S:futS(V.n,endOf(R,V.n)),left:endOf(R,V.n)-V.n,Mp:2.2,un:null,PV:null,sid:0,evals:0};
  M.PV={clv:V.clv,dmN:V.dmN,n:V.n,cols:null,supply:V.supply,lv:V.lv,boss:V.boss,cs:V.cs,tb:V.tb,firstCol:V.firstCol,lucky:V.lucky,gold:V.gold,missing:V.missing,days0:V.days0,pile:V.pile,firstNum:V.firstNum,firstNums:V.firstNums};
  M.trace=TRACE.fn; return M;
}
const TRACE={fn:null};   // SMART_TRACE=1 + require('./smart10.js').TRACE.fn=(M,a)=>... prints decisions
function mkState(M){
  const V=M.V; const hand=V.hand.filter(c=>!c.hid); const pileSet=new Set();
  if(!L.pileFaceDown(V)) for(const c of L.pileReach(V,M.pids)) if(L.canPlayFromPile(V,M.pids,c.id)){ hand.push(c); pileSet.add(c); }
  const destroyed=L.discardsDestroyed(V);
  let pileB=0; if(!destroyed) for(const c of V.pile) if(L.isBoost(c)&&!c.tmp) pileB++;
  return {hand,pileSet,days:V.days,streak:V.tb.streak,free:V.free,pileB,destroyed,hsz:V.hand.length,hs:V.hs};
}
// the future cards of every route in `plan`: hand cards that fit + an expected share of the unseen deck, trimmed to the days left
function buildFuture(M,cols,st,plan,dumpCi){
  const V=M.V, un=M.un, fut=[[],[],[],[]];
  const need=st.days+st.free+1-st.hsz, phi=clamp(need/Math.max(1,un.n),0,1);
  const flex=st.hand.filter(c=>!c.w&&(hasUp(c,'wild')||hasUp(c,'numberless')));
  let fr=-1,fb=-1; for(const ci of plan){ if(V.lv[ci]>fb){ fb=V.lv[ci]; fr=ci; } }
  const syn=[]; let sid=-1;
  for(const ci of plan){
    const col=cols[ci], top=L.colTop(col), f=fut[ci], numsHave=col.filter(c=>!c.w).length;
    if(ci===dumpCi){ let low=null; for(const c of st.hand) if(!c.w&&c.c===ci&&!flex.includes(c)&&(!low||c.v<low.v)) low=c; if(!low) return null; f.push(Object.assign({},low)); continue; }
    const nums=[], bs=[];
    for(const c of st.hand){ if(c.w){ if(c.c===ci) bs.push(c); } else if(!flex.includes(c)){ if(c.c===ci&&ev(c)>=top) nums.push(c); } }
    if(ci===fr) for(const c of flex) if(hasUp(c,'numberless')||ev(c)>=top) nums.push(c);
    // expected draws of this colour: values at or above the top, spread evenly over what is unseen
    const uu=un.u[ci], vals=[]; for(let v=Math.max(2,top);v<=10;v++) for(let k=0;k<uu[v];k++) vals.push(v);
    let A=Math.round(PARAM.q*phi*vals.length); const room=9-numsHave-nums.length; if(A>room) A=Math.max(0,room);
    const sv=[]; for(let j=0;j<A;j++) sv.push(vals[Math.floor((j+0.5)*vals.length/A)]);
    const all=nums.map(c=>({v:ev(c),c:Object.assign({},c)})); for(const v of sv) all.push({v,c:{id:sid--,c:ci,w:false,v,ups:[],syn:1}});
    all.sort((a,b)=>a.v-b.v||(a.c.syn?1:0)-(b.c.syn?1:0));
    for(const c of bs) f.push(Object.assign({},c));
    const mid=Math.floor(all.length/2); const B=Math.round(0.9*phi*un.ub[ci]);
    all.forEach((x,i)=>{ if(i===mid) for(let k=0;k<B;k++) f.push({id:sid--,c:ci,w:true,v:0,ups:[],syn:1}); f.push(x.c); });
    if(!all.length) for(let k=0;k<B;k++) f.push({id:sid--,c:ci,w:true,v:0,ups:[],syn:1});
  }
  // Open Boosters (Discovery): a hand Booster whose colour is not in the plan goes onto the best planned route for 2 days (a long-route owner uses the longest route, else the highest planet)
  let offN=0;
  if(L.hasOpenInv(M.P)&&plan.length){
    let tg=-1,tb=-1; for(const ci of plan){ const own=M.own.trophycase||M.own.longhaul; const sc=own?cols[ci].length+fut[ci].length:V.lv[ci]*10+cols[ci].length; if(sc>tb){ tb=sc; tg=ci; } }
    for(const c of st.hand){ if(!c.w||c.hid||plan.includes(c.c)) continue; const k=Object.assign({},c,{offc:1,pc:tg}); fut[tg].unshift(k); offN++; }
  }
  // days: only so many plays are left; drop the cheapest cards first (late synthetic numbers of the weakest route)
  let tot=offN; for(const f of fut) tot+=f.length; const cap=Math.max(0,st.days-Math.ceil(PARAM.reserve*st.days));
  let lr=-1; if((M.own.trophycase||M.own.longhaul)&&M.left){ let lb=-1; for(const ci of plan){ const n=cols[ci].length+fut[ci].length; if(n>lb){ lb=n; lr=ci; } } }   // long-route owners keep the longest route's cards when days run short
  while(tot>cap){ let bi=-1,bw=1e9,bj=-1;
    for(const ci of plan){ const f=fut[ci]; for(let j=f.length-1;j>=0;j--){ if(!f[j].w){ const w=(10+3*V.lv[ci])*(1+0.2*V.lv[ci])+(f[j].syn?0:5)+(ci===lr?PARAM.lKeep:0); if(w<bw){ bw=w; bi=ci; bj=j; } break; } } }
    if(bi<0){ for(const ci of plan){ if(fut[ci].length){ bi=ci; bj=fut[ci].length-1; break; } } if(bi<0) break; }
    tot-=(fut[bi][bj].offc?2:1); fut[bi].splice(bj,1); }
  return fut;
}
// streak numbers for the future plays (hand cards continue the running streak; draws start a new one after a refill), then the real scoring
function projectScore(M,cols,st,fut,extraStarted){
  const V=M.V; let k=0, hand=[], draw=[];
  for(const f of fut) for(const c of f) (c.syn?draw:hand).push(c);
  hand.sort((a,b)=>a.v-b.v); draw.sort((a,b)=>a.v-b.v);
  let s=st.streak; for(const c of hand){ c.ts=++s; }
  s=0; for(const c of draw){ s++; if(s>PARAM.runLen) s=1; c.ts=s; }
  const cols2=cols.map((col,ci)=>{ const f=fut[ci]; if(!f||!f.length) return col; if(!L.isStarted(col)) f[0].pd=st.days; return col.concat(f); });
  let started=0, first=V.firstCol; cols2.forEach((c,i)=>{ if(L.isStarted(c)){ started++; if(first==null) first=i; } });
  const PV=M.PV; PV.cols=cols2; PV.firstCol=first; PV.firstNums=L.firstNumsFrom(cols2,V.firstNum,V.firstNums);
  PV.cs=(M.own.daredevil&&started>=3&&(V.cs.daredevil||0)>0)?Object.assign({},V.cs,{daredevil:0}):V.cs;
  M.evals++;
  return L.scoreVoyage(PV,M.pids);
}
function valueJ(M,res,pileB){
  const T=M.V.target, total=res.total*PARAM.bias, sig=PARAM.sig*T+PARAM.sigAdd, p=1/(1+Math.exp(-(total-T)/sig));
  const g=growth(M,res,pileB,p,M.V.cs,M.cs0,M,true);
  let lb=0;   // long-route owners: a pull towards one long route (smooth, from the first card), so it commits to it and keeps low numbers in order
  if((M.own.trophycase||M.own.longhaul)&&M.left){ let mx=0; for(const c of res.cols) if(c.count>mx) mx=c.count; lb=PARAM.lLin*T*Math.min(mx,PARAM.lCap); }
  return PARAM.W*T*p+PARAM.kS*total+g+lb;
}
function evalPlan(M,cols,st,plan,dumpCi){
  const fut=buildFuture(M,cols,st,plan,dumpCi); if(!fut) return -1e9;
  const res=projectScore(M,cols,st,fut);
  return valueJ(M,res,st.pileB);
}
// the plans compared: every started route keeps growing, plus any subset of the routes not started yet (plan search stays small; late in a mission it is 1-4 plans)
function plansOf(M,cols,st){
  const V=M.V, base=[], opt=[];
  for(let ci=0;ci<4;ci++){ if(L.isStarted(cols[ci])) base.push(ci); else if(!(V.boss&&V.boss.noNewAfter&&L.dayNo(V)>V.boss.noNewAfter)) opt.push(ci); }
  const out=[]; for(let m=0;m<(1<<opt.length);m++){ const p=base.slice(); for(let i=0;i<opt.length;i++) if(m&(1<<i)) p.push(opt[i]); if(p.length) out.push(p.sort()); }
  if(M.R._wide&&out.length){ const n=Math.max(...out.map(p=>p.length)); return out.filter(p=>p.length===n); }   // --wide (measurement): keep every route that can still start
  return out;
}
function bestPlan(M,cols,st,plans){
  let best=null,bj=-1e18;
  for(const p of plans){ const j=evalPlan(M,cols,st,p); if(j>bj){ bj=j; best=p; } }
  let dump=null;
  if(M.own.saboteur){ for(let ci=0;ci<4;ci++){ if(L.isStarted(cols[ci])||best.includes(ci)) continue; const p=best.concat([ci]); const j=evalPlan(M,cols,st,p,ci); if(j>bj){ bj=j; dump=ci; } } }
  return {plan:best,J:bj,dump};
}
// board after placing `card` on route ci (a Shifter picks its value by d)
function hypoPlay(M,cols,card,ci,d,st){
  const V=M.V, k=Object.assign({},card), pids=M.pids;
  if(hasUp(k,'wild')) k.pc=ci; else if(ci!==k.c){ if(V.dark===ci&&!(k.w&&L.hasOpenInv(M.P))) k.dk=true; else k.pc=ci; }
  k.pd=V.days; if(hasUp(k,'shifter')&&!k.w&&d!=null) k.sh=Math.min(10,Math.max(1,k.v+d));
  k.ts=st.streak+1;
  if(pids.includes('repeater')&&!k.w&&L.hasVal(k)&&V.repV===ev(k)) k.rp=(V.repN||0)+1;
  if(pids.includes('formation')&&!k.w&&L.hasVal(k)){ const top=L.highestNum(V,card); if(top>0&&ev(k)===top) k.fm=true; }
  if(pids.includes('stash')&&st.pileSet.has(card)) k.stash=(V.streak||0)+1;
  if(pids.includes('wanderer')&&V.tb&&V.tb.wlast>=0&&V.tb.wlast!==ci&&!k.w){ const wn=(V.tb.wn||0)+CN.wander; k.wd=Math.round(wn); }
  const add=[k];
  if(hasUp(k,'twin')&&!k.cp){ const cp=Object.assign({},k,{id:-100000-k.id,cp:true,hist:[]}); cp.ups=L.upsOf(k).filter(x=>x!=='twin'); delete cp.ts; add.push(cp); }
  const out=cols.slice(); out[ci]=cols[ci].concat(add); return out;
}
/* ===================== one decision ===================== */
function decide(M){
  const V=M.V, pids=M.pids, st0=mkState(M), cols=V.cols;
  M.un=unseen(V); M.cs0=V.cs;
  const plans=plansOf(M,cols,st0);
  if(!plans.length) return {kind:'fallback'};
  // the plan is searched again when a route is started and every 3rd decision (speed); in between the last best plan is kept
  const sig=cols.map(c=>L.isStarted(c)?1:0).join('')+V.n; let bp;
  if(M.pc&&M.pc.sig===sig&&M.pc.age<3&&M.pc.plan.every(ci=>plans.some(p=>p.includes(ci)))){ M.pc.age++; bp={plan:M.pc.plan,dump:M.pc.dump}; bp.J=evalPlan(M,cols,st0,bp.plan,bp.dump); }
  else {
    bp=bestPlan(M,cols,st0,plans);
    // typical mission worth for growth: from the projected best board
    const fut=buildFuture(M,cols,st0,bp.plan,bp.dump); if(fut){ const r=projectScore(M,cols,st0,fut); let sb=0,sp=0; for(const c of r.cols){ if(c.base>0) sb+=c.base; if(c.score>0) sp+=c.score; } M.Mp=sb>0?clamp(sp/sb,1,8):1.5; }
    M.pc={sig,plan:bp.plan,dump:bp.dump,age:0}; }
  const J0=bp.J, J0r=bp.J; let best={kind:'none',J:-1e18};
  const consider=(a)=>{ if(a.J>best.J) best=a; };
  const seen=new Set();
  const cand=[]; for(const c of st0.hand) cand.push(c);
  for(const card of cand){
    const fromPile=st0.pileSet.has(card);
    const key=(fromPile?'p':'h')+card.c+':'+(card.w?'B':card.v)+':'+L.upsOf(card).join(','); if(seen.has(key)) continue; seen.add(key);
    for(const ci of L.legalCols(V,pids,card)){
      const ds=hasUp(card,'shifter')&&!card.w?L.shiftOptions(V,pids,card,ci).filter(s=>s.ok).map(s=>s.d):[null];
      for(const d of ds){
        const cols2=hypoPlay(M,cols,card,ci,d,st0);
        const st1=Object.assign({},st0,{hand:st0.hand.filter(c=>c!==card),days:st0.days-L.playDays(card,ci,M.P),streak:st0.streak+1,hsz:fromPile?st0.hsz:st0.hsz-1});
        if(fromPile&&L.isBoost(card)&&!card.tmp&&!st0.destroyed) st1.pileB--;
        let j=-1e18; const pl=bp.plan.includes(ci)?[bp.plan]:[bp.plan,bp.plan.concat([ci]).sort()];
        for(const p of pl){ j=Math.max(j,evalPlan(M,cols2,st1,p)); }
        if(bp.dump!=null&&bp.dump!==ci){ j=Math.max(j,evalPlan(M,cols2,st1,bp.plan.concat([bp.dump]),bp.dump)); }
        const pull=S.rowValue(V,pids,M.P,card,ci,(card.w||hasUp(card,'numberless'))?null:(d==null?card.v:Math.min(10,Math.max(1,card.v+d)))).pull;   // the Points are in the projection; this is only the set-up pull
        consider({kind:fromPile?'pile':'play',card,ci,sh:d==null?undefined:d,J:j+PARAM.bPlay-(d?0.02:0)+PARAM.rowPull*pull});
      }
    }
  }
  // discards: the cards the plan does not want (worst first), then the cheapest wanted card
  const useful=c=>{ if(c.hid) return 0; if(!bp.plan.includes(c.c)&&!hasUp(c,'wild')) return 0; if(c.w) return 2; if(hasUp(c,'wild')||hasUp(c,'numberless')) return 3; return ev(c)>=L.colTop(cols[c.c])?2+c.v/100:0; };
  const hd=V.hand.map(c=>({c,u:c.hid?5:useful(c)})).sort((a,b)=>a.u-b.u||a.c.v-b.c.v);
  const dseen=new Set(); let nd=0;
  const lazy=best.J>=J0+PARAM.bPlay-1e-9&&!M.own.investor;   // a play that costs nothing beats any discard or refill (speed)
  for(const x of hd){ if(nd>=2||lazy) break; const k=x.c.c+':'+(x.c.w?'B':x.c.v); if(dseen.has(k)) continue; dseen.add(k); nd++;
    const free=V.free>0;
    const st1=Object.assign({},st0,{hand:st0.hand.filter(c=>c!==x.c),days:st0.days-(free?0:1),free:Math.max(0,st0.free-1),hsz:st0.hsz-1,pileB:st0.pileB+((L.isBoost(x.c)&&!st0.destroyed)?1:0)});
    const j=evalPlan(M,cols,st1,bp.plan,bp.dump)-discardCost(M,st0)+(free?PARAM.bFree:0);
    consider({kind:'discard',card:x.c,J:j}); }
  if(!lazy&&L.canRefill(V)){
    const st1=Object.assign({},st0,{streak:0});
    const j=evalPlan(M,cols,st1,bp.plan,bp.dump)-refillCost(M)+PARAM.bRefill+0.05*(V.hs-V.hand.length);
    consider({kind:'refill',J:j});
  }
  best.J0=J0r;
  return best;
}
function playMission(R,V,rng,stats){
  const pids=L.allPids(R), M=newMission(R,V,pids); M.P=L.patObjs(pids); let guard=0;
  while(!V.over&&guard++<700){
    if(V.phase==='clone'){ const r0=S.botClone(V,pids); if(!r0.ok) break; continue; }
    let a=decide(M);
    if(process.env.SMART_PEEK){   // no peeking: the decision must not depend on the order of the deck
      const save=V.draw.slice(), sh=mulberry(guard*977+V.n); for(let i=V.draw.length-1;i>0;i--){ const j=Math.floor(sh()*(i+1)); const t=V.draw[i]; V.draw[i]=V.draw[j]; V.draw[j]=t; }
      const b=decide(M); V.draw.length=0; for(const c of save) V.draw.push(c);
      if(a.kind!==b.kind||(a.card&&a.card.id)!==(b.card&&b.card.id)||a.ci!==b.ci||a.J!==b.J) throw new Error('smart bot decision depends on deck order');
    }
    if(process.env.SMART_TRACE&&M.trace) M.trace(M,a);
    let r={ok:true};
    if(a.kind==='play') r=L.playCard(V,pids,a.card.id,a.ci,{sh:a.sh});
    else if(a.kind==='pile') r=L.playFromPile(V,pids,a.card.id,a.ci,{sh:a.sh});
    else if(a.kind==='refill') r=L.refillHand(V,pids);
    else if(a.kind==='discard') r=L.discardCard(V,a.card.id,pids);
    else r={ok:false};
    if(!r.ok){   // nothing chosen (all cards hidden or unplayable): the old fallbacks
      const h=V.hand.find(c=>c.hid);
      if(L.canRefill(V)) r=L.refillHand(V,pids);
      else if(h){ r=L.playCard(V,pids,h.id); if(!r.ok) r=L.discardCard(V,h.id,pids); }
      else if(V.hand.length) r=L.discardCard(V,V.hand[0].id,pids);
      else if(V.pile.length) r=L.destroyTop(V,pids);
      if(!r.ok) break; }
  }
  if(!V.over) V.over=true;
  // remember the finished board for the shop's valuations
  const b={cols:V.cols,supply:V.supply,tb:V.tb,firstCol:V.firstCol,firstNums:V.firstNums,lucky:V.lucky,days0:V.days0,T:V.target,n:V.n,
    pileB:L.discardsDestroyed(V)?0:V.pile.filter(c=>L.isBoost(c)&&!c.tmp).length};
  (R._boards||(R._boards=[])).push(b); if(R._boards.length>PARAM.boards) R._boards.shift();
}

/* ===================== shop ===================== */
function item(stat,key){ const it=stat.items||(stat.items={}); return it[key]||(it[key]={off:0,buy:0}); }
function shopCtx(R){
  const own={}; for(const id of L.allPids(R)) own[id]=true;
  const Sx={S:futS(R.voyage,endOf(R,R.voyage)),left:endOf(R,R.voyage)-R.voyage,own};
  const boards=(R._boards||[]).slice();
  const missing=Math.max(0,L.hullMax(R)-(typeof R.hull==='number'?R.hull:CFG.hull));
  const PV={clv:R.clv,n:0,cols:null,supply:25,lv:null,boss:null,cs:R.cs,tb:null,firstCol:null,lucky:0,gold:R.gold,missing,days0:CFG.days,pile:[]};
  const C={R,Sx,boards,PV,cache:{}};
  C.evalB=(b,pids,lv,cols)=>{ PV.cols=cols||b.cols; PV.supply=b.supply; PV.n=b.n; PV.lv=lv; PV.tb=b.tb; PV.firstCol=b.firstCol; PV.firstNums=L.firstNumsFrom(PV.cols,null,b.firstNums); PV.lucky=b.lucky; PV.days0=b.days0; const res=L.scoreVoyage(PV,pids);
    const sx=Object.assign({},Sx,{own:{},cols:PV.cols}); for(const id of pids) sx.own[id]=true;
    return {t:res.total,g:growth(null,res,b.pileB,0.7,R.cs,R.cs,sx)}; };
  C.pids=L.allPids(R); C.lv=L.planetLvs(R);
  C.base=boards.map(b=>C.evalB(b,C.pids,C.lv));
  // value (points over the rest of the run) of a change: relative score gain x future targets + growth gain, averaged over the sampled boards
  C.gain=(pids,lv,colsFn,wt)=>{ if(!boards.length||!Sx.left) return 0; let tot=0; boards.forEach((b,k)=>{ const cols=colsFn?colsFn(b):null; const w=wt?wt(b):1; const r=C.evalB(b,pids,lv,cols); const o=C.base[k]; tot+=w*((r.t-o.t)/Math.max(10,o.t)*Sx.S+(r.g-o.g)); }); return tot/boards.length; };
  const SHOP_CREW={dispatcher:0.01,importer:0.02};   // shop-only crew change no score: a small fixed value
  const terra=()=>Math.max(0.01*C.Sx.S,Math.max(0,...[0,1,2,3].map(i=>C.planetVal(i)))*Math.min(3,C.Sx.left*0.4));   // The Terraformer: a few free planet levels
  C.crewVal=id=>id==='terraformer'?terra():C.cache['c'+id]!==undefined?C.cache['c'+id]:(C.cache['c'+id]=SHOP_CREW[id]!==undefined?SHOP_CREW[id]*C.Sx.S:C.gain(C.pids.concat([id]),C.lv));
  C.keepVal=id=>id==='terraformer'?terra():-C.gain(C.pids.filter(x=>x!==id),C.lv);        // what an owned crew is worth to the build
  C.levelVal=key=>{ const k='v'+key; if(C.cache[k]===undefined){ const was=PV.clv; PV.clv=Object.assign({},R.clv,{[key]:L.lvOf(R,key)+1}); C.cache[k]=C.gain(C.pids,C.lv); PV.clv=was; } return C.cache[k]; };
  C.planetVal=i=>{ const k='p'+i; if(C.cache[k]===undefined){ const lv=C.lv.slice(); lv[i]=lv[i]+1; C.cache[k]=C.gain(C.pids,lv); } return C.cache[k]; };
  C.techVal=(tech,cardId)=>{ const u=L.UP_BY_ID[tech]; let tot=0;
    boards.forEach((b,k)=>{ let hit=null,col=-1; b.cols.forEach((cl,ci)=>cl.forEach(c=>{ if(c.id===cardId) { hit=c; col=ci; } }));
      const o=C.base[k]; let w=1, r;
      if(hit){ if(!L.techEligible(u,hit)) return; const up0=hit.ups, gr0=hit.gr, t=S.withTech(hit,tech); hit.ups=t.ups; hit.gr=t.gr; r=C.evalB(b,C.pids,C.lv); hit.ups=up0; hit.gr=gr0; }
      else { const dc=R.deck.find(c=>c.id===cardId); if(!dc||dc.w) return; w=PARAM.presence;
        const mk=(ups,gr)=>{ const k2=Object.assign({},dc,{ups,gr,ts:1}); const cols=b.cols.slice(); const cl=cols[dc.c].slice(); let at=cl.length; for(let x=0;x<cl.length;x++) if(!cl[x].w&&cl[x].v>dc.v){ at=x; break; } cl.splice(at,0,k2); cols[dc.c]=cl; return cols; };
        const ak='a'+k+':'+cardId; const a=C.cache[ak]||(C.cache[ak]=C.evalB(b,C.pids,C.lv,mk(L.upsOf(dc).slice(),dc.gr))), t=S.withTech(dc,tech), bb=C.evalB(b,C.pids,C.lv,mk(t.ups,t.gr));
        tot+=w*((bb.t-a.t)/Math.max(10,o.t)*Sx.S+(bb.g-a.g)); return; }
      tot+=w*((r.t-o.t)/Math.max(10,o.t)*Sx.S+(r.g-o.g)); });
    // v0.14.0: scoring values what the card has now; a growing Tech (or Echo on one) is worth more later
    if(tot>0&&L.GROW_TECH){ const dc=R.deck.find(c=>c.id===cardId); if(L.GROW_TECH[tech]||(tech==='echo'&&dc&&L.upsOf(dc).some(x=>L.GROW_TECH[x]))) tot*=1.3; }
    return boards.length?tot/boards.length:0; };
  return C;
}
function worstOwned(C){ const R=C.R; let w=null; for(const id of R.patrons){ if((R._forced||[]).includes(id)||id==='bosun') continue; const v=C.keepVal(id); if(!w||v<w.v) w={id,v}; } return w; }
function pickPlanet(C,opts,low){ let bi=opts[0],bv=-1e18; for(const i of opts){ const v=C.planetVal(i)*(i===low?CFG.lowSurveyLevels:1); if(v>bv){ bv=v; bi=i; } } return bi; }
function smartFreePlanet(C){ const R=C.R; while(R.pack&&R.pack.kind==='planet'&&R.pack.free){ if(!L.packPick(R,pickPlanet(C,R.pack.opts)).ok) break; } }
// pack values before opening (the options are unknown): one mock roll
function packEstimate(C,kind,plus,rng){
  const R=C.R, key='e'+kind+(plus?'+':''); if(C.cache[key]!==undefined) return C.cache[key];
  let v=0;
  if(kind==='tech'){ const opts=L.rollTechOpts?L.rollTechOpts(plus,rng):L.rollByRarity(L.UPGRADES,plus?CFG.techPlusChoices:CFG.techChoices,rng,plus?CFG.techPlusWeights:CFG.techWeights);
    for(const t of opts){ const u=L.UP_BY_ID[t]; const cards=L.shuffle(R.deck.filter(c=>L.techEligible(u,c)),rng).slice(0,3); for(const c of cards) v=Math.max(v,C.techVal(t,c.id)); } }
  else if(kind==='planet'){ const open=[0,1,2,3]; const vs=open.map(i=>C.planetVal(i)).sort((a,b)=>b-a);
    v=vs.length>1?(plus?(vs[0]*3+vs[1])/4:(vs[0]*2+vs[1])/3):vs[0]; }   // best of 3 (Plus) or 2 random planets
  else if(kind==='recruit'){ const pool=L.crewPool(R.patrons,R.mode); const opts=L.rollByRarity(pool,plus?CFG.recruitPlusChoices:CFG.recruitChoices,rng,plus?CFG.recruitPlusWeights:CFG.recruitWeights);
    const full=R.patrons.length>=L.crewSlots(R), w=full?worstOwned(C):null; for(const id of opts) if(!C.crewless||CREWLESS_OK.includes(id)) v=Math.max(v,C.crewVal(id)-(full?(w?w.v:1e9):0)); }
  else if(kind==='training'){ const vs=L.levelKeys(R).map(k=>C.levelVal(k)).sort((a,b)=>b-a); v=Math.max(0.02*C.Sx.S,(vs[0]||0)+(plus?vs[1]||0:0)); }
  else v=0.02*C.Sx.S;
  return C.cache[key]=v;
}
// --crewless (measurement): never buys crew that changes scores; only Economy / Utility crew
const CREWLESS_OK=['contractor','tightship','dividend','dispatcher','importer','researcher','geologist','spacehog','terraformer'];
function botShop(R,rng,pol,stat){
  L.enterTradingPost(R,rng);
  const C=shopCtx(R); C.crewless=!!pol.crewless;
  smartFreePlanet(C);
  smartPend(C,rng,stat);
  stat.visits++; stat.goldIn+=R.gold; stat.goldVisits.push(R.gold);
  for(const t of R.sp.crew) item(stat,tileKey(t)).off++;
  for(const t of R.sp.supply) item(stat,'supply:'+t.kind+(t.plus?'+':'')).off++;
  const minG=PARAM.minGain*C.Sx.S;
  let guard=0;
  while(guard++<30){
    const offers=[]; const full=R.patrons.length>=L.crewSlots(R); const w=full?worstOwned(C):null;
    R.sp.crew.forEach((t,i)=>{ if(t.sold) return; const c=L.canBuyTile(R,'crew',i); let sell=null;
      if(t.k==='up'){ if(c.ok) offers.push({zone:'crew',i,t,v:upValue(C,t,rng)}); return; }
      if(C.crewless&&!CREWLESS_OK.includes(t.id)) return;
      if(!c.ok){ if(!(full&&c.msg&&/slots full/.test(c.msg)&&R.gold>=t.price&&w)) return; sell=w.id; }
      const v=C.crewVal(t.id)-(sell?w.v:0); offers.push({zone:'crew',i,t,v,sell}); });
    R.sp.supply.forEach((t,i)=>{ if(t.sold||!L.canBuyTile(R,'supply',i).ok) return; offers.push({zone:'supply',i,t,v:packEstimate(C,t.kind,t.plus,rng)}); });
    if(!offers.length){ if(smartRestock(C,rng)) continue; break; }
    let pick=null;
    if(rng()<PARAM.pRand){ const o=offers.filter(x=>!x.sell); if(o.length) pick=o[Math.floor(rng()*o.length)]; }
    if(!pick){ const pos=offers.filter(x=>x.v>minG).sort((a,b)=>b.v-a.v).slice(0,3); if(!pos.length){ if(smartRestock(C,rng)) continue; break; }
      const tau=Math.max(1e-9,PARAM.tau*pos[0].v), ws=pos.map(x=>Math.exp((x.v-pos[0].v)/tau)); let r=rng()*ws.reduce((a,b)=>a+b,0); pick=pos[pos.length-1]; for(let k=0;k<pos.length;k++){ if(r<ws[k]){ pick=pos[k]; break; } r-=ws[k]; } }
    if(pick.sell){ if(!L.sellPatron(R,pick.sell).ok) break; }
    const r=L.buyTile(R,pick.zone,pick.i,rng); if(!r.ok) break;
    C.pids=L.allPids(R); C.cache={}; C.base=C.boards.map(b=>C.evalB(b,C.pids,C.lv));
    if(pick.t.k==='up'){ item(stat,tileKey(pick.t)).buy++; if(R.pack) applyBest(C,rng,stat); else stat.planetPacks++; refresh(C); }
    else if(pick.zone==='crew'){ stat.crewBought++; item(stat,'crew:'+pick.t.id).buy++; }
    else { item(stat,'supply:'+pick.t.kind+(pick.t.plus?'+':'')).buy++; resolvePack(C,rng,stat,pick.t.kind); C.pids=L.allPids(R); C.lv=L.planetLvs(R); for(const k in C.cache) if(k[0]!=='c') delete C.cache[k]; C.base=C.boards.map(b=>C.evalB(b,C.pids,C.lv)); }
  }
  smartPend(C,rng,stat);
  L.leaveTradingPost(R); stat.goldOut+=R.gold;
}
const tileKey=t=>t.k==='up'?'up:'+t.kind:'crew:'+t.id;
function upValue(C,t,rng){
  if(t.kind==='planet') return C.planetVal(t.planet);
  const u=L.UP_BY_ID[t.tech]; let v=-1e18; for(const c of L.shuffle(C.R.deck.filter(c=>L.techEligible(u,c)),rng).slice(0,3)) v=Math.max(v,C.techVal(t.tech,c.id)); return v;
}
// the upgrade tile's Tech: the best of the dealt cards
function applyBest(C,rng,stat){ const R=C.R, t=R.pack.tech; let best=null; stat.techPacks++;
  for(const cid of R.pack.cards){ const v=C.techVal(t,cid); if(!best||v>best.v) best={cid,v}; }
  L.packApply(R,best.cid,S.withTech(R.deck.find(c=>c.id===best.cid),t).out); stat.techBought[t]=(stat.techBought[t]||0)+1; }
// Restock: nothing left worth buying, a row has bought slots and credits to spare -> reroll to refill them (at most 3 rerolls a visit)
function smartRestock(C,rng){
  const R=C.R; if(!(R.discoveries||[]).includes('restock')||R.sp.rerolls>=3) return false;
  const price=L.rerollPrice?L.rerollPrice(R):CFG.rerollCost+CFG.rerollStep*R.sp.rerolls, spare=R.gold-price, sold=z=>R.sp[z].filter(t=>t.sold).length;
  if(spare<(price?6:0)) return false;
  const ok=(R.patrons.includes('dispatcher')&&sold('supply')>=1&&L.rerollSupply(R,rng).ok)||(sold('crew')>=1&&L.rerollOffers(R,rng).ok);
  if(ok){ for(const k in C.cache) if(k[0]==='e') delete C.cache[k]; }
  return ok;
}
function refresh(C){ const R=C.R; C.pids=L.allPids(R); C.lv=L.planetLvs(R); C.PV.clv=R.clv; C.cache={}; C.base=C.boards.map(b=>C.evalB(b,C.pids,C.lv)); }
function smartPend(C,rng,stat){ const R=C.R; if(!R.pend) return; refresh(C);
  const best=(keys,val)=>{ let bk=keys[0],bv=-1e18; for(const k of keys){ const v=val(k); if(v>bv){ bv=v; bk=k; } } return bk; };
  S.pendPicks(R,rng,{ level:keys=>best(keys,C.levelVal), grant:()=>packEstimate(C,'tech',false,rng)>=packEstimate(C,'planet',false,rng)?'tech':'planet',
    open:kind=>{ resolvePack(C,rng,stat,kind); refresh(C); },
    double:()=>{ const src=best(L.copyableKeys(R),C.keepVal); if(!src) return null; if(R.patrons.length<L.crewSlots(R)) return {src};
      const w=worstOwned(C); return w&&w.id!==src&&C.keepVal(src)>w.v?{src,replace:w.id}:null; } });
  refresh(C); }
function resolvePack(C,rng,stat,kind){
  const R=C.R, pk=R.pack; stat.packs++;
  if(kind==='training'){ stat.trainings=(stat.trainings||0)+1; while(R.pack&&R.pack.kind==='training'){ let bk=R.pack.opts[0],bv=-1e18; for(const k of R.pack.opts){ const v=C.levelVal(k); if(v>bv){ bv=v; bk=k; } } if(!L.packPick(R,bk,rng).ok) break; C.PV.clv=R.clv; C.cache={}; } }
  else if(kind==='tech'){ stat.techPacks++; let best=null;
    const scan=()=>{ for(const t of R.pack.opts){ if(!L.packPick(R,t,rng).ok) continue; for(const cid of R.pack.cards){ const v=C.techVal(t,cid); if(!best||v>best.v) best={t,cid,v}; } L.packBack(R); } };
    scan();
    if(L.canRerollPack&&L.canRerollPack(R,'tech')&&(!best||best.v<=PARAM.minGain*C.Sx.S)){ L.rerollPack(R,'tech',rng); best=null; scan(); }   // Test Lab
    if(!best){ L.packSkip(R); return; }
    L.packPick(R,best.t,rng); L.packApply(R,best.cid,S.withTech(R.deck.find(c=>c.id===best.cid),best.t).out); stat.techBought[best.t]=(stat.techBought[best.t]||0)+1; }
  else if(kind==='planet'){ stat.planetPacks++; L.packPick(R,pickPlanet(C,pk.opts,pk.low),rng); }
  else if(kind==='recruit'){ stat.recruitPacks++; const full=R.patrons.length>=L.crewSlots(R); const w=full?worstOwned(C):null;
    for(const id of pk.opts) item(stat,'crew:'+id).off++;
    let bi=null,bv=-1e18; for(const id of pk.opts){ if(C.crewless&&!CREWLESS_OK.includes(id)) continue; const v=C.crewVal(id); if(v>bv){ bv=v; bi=id; } }
    if(!bi) L.packSkip(R);
    else if(full&&!L.crewFits(R,bi)){ if(w&&bv-w.v>PARAM.minGain*C.Sx.S&&L.packPick(R,bi,rng,w.id).ok){ stat.crewBought++; item(stat,'crew:'+bi).buy++; } else L.packSkip(R); }
    else if(L.packPick(R,bi,rng).ok){ stat.crewBought++; item(stat,'crew:'+bi).buy++; } else L.packSkip(R); }
  else { stat.chartPacks++; const id=S.pickBy(pk.opts,S.DISC_PRI,rng);
    if(S.weakDisc(id)&&L.packPickAlt(R,S.freeKind(stat),rng).ok) resolvePack(C,rng,stat,R.pack.kind); else { L.packPick(R,id,rng); smartFreePlanet(C); } }
}
module.exports={TRACE,playMission,botShop,PARAM,GROW,futS,growth,unseen,decide,newMission};
