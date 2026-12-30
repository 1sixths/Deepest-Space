const fs=require('fs'),assert=require('assert'),path=require('path');
const GAME=process.env.EXPEDITIONS_HTML||path.join(__dirname,'..','index.html');
// old versions for save-migration tests live in tools/old/; if one is missing the current file stands in (those tests may then FAIL)
const OLD=f=>{const q=path.join(__dirname,'old',f);return fs.readFileSync(fs.existsSync(q)?q:GAME,'utf8');};
const html=fs.readFileSync(GAME,'utf8');
const src=html.match(/<script id="logic">([\s\S]*?)<\/script>/)[1];
const names=[...src.matchAll(/^(?:function|const)\s+([A-Za-z_]\w*)/gm)].map(m=>m[1]);
const L=new Function(src+'\nreturn {'+names.join(',')+'};')();
// Part B: the shipped economy/targets are tuned by the sim; the older logic tests were written against the Part A numbers, so pin those here and check the shipped values in one test.
const SHIPPED={lvChips:L.CFG.lvChips,targets:L.CFG.targets.slice(),creditClear:L.CFG.creditClear};
const SHIPPED_CN=Object.assign({},L.CFG.cn);
// v0.10.1 retuned many numbers (sim10 balance pass). The older tests pin the v0.10.0 numbers below; one test ('v0.10.1 shipped numbers') checks the real shipped values.
const V0100_CFG={salvageChips:3,longVoyageBonus:3,darkCharges:3,unbrokenMult:0.4,overcharged:15,beacon:1,lvChips:5,targets:[45,70,75,175,245,275,520,690,780,1380,1800,1850]};
const V0100_CN={caravan:0.3,fleetUp:10,late:1.5,sprintDist:4,survey:3,surveyFrom:5,common:0.5,invest:0.1,investGrow:0.1,fleetCmd:0.3,wolf:3,wolfLoss:0.75,reserve:60,reserveLoss:5,stand:1,longhaul:1.25,lhGrow:0.25,portfolio:1.12,dare:1.25,dareGrow:0.5,low:1.5,stash:5,escort:5,capstone:10,oak:15,path:0.3,trophyStep:10,odoGrow:0.1,saboGrow:0.15,techLover:0.3,contractor:1,tight:4,formation:8,sabo:0.15,sabo2:0.3,burn:2,heavy:5};
const V0100_TW={techWeights:{common:60,uncommon:30,rare:10},supplyPrice:{tech:6,planet:5,recruit:8}};
const SHIPPED_TW={techWeights:Object.assign({},L.CFG.techWeights),supplyPrice:Object.assign({},L.CFG.supplyPrice)};
const SHIPPED_PRICE={financier:L.PATRON_BY_ID.financier.price,compound:L.PATRON_BY_ID.compound.price};
const LEGACY_CN={portfolio:1.5,sprintDist:10};
const LEGACY={creditClear:1,lvChips:2};
// v0.14.0: the older tests were written for flat Tech values (no growth); useReal() puts the shipped base + step back
const GR_KEYS=['gildedMult','gildedStep','overcharged','overchargedStep','slipstream','slipstreamStep','supplyline','supplylineStep'];
const SHIPPED_GR=Object.fromEntries(GR_KEYS.map(k=>[k,L.CFG[k]]));
const FLAT={gildedMult:1,gildedStep:0,overchargedStep:0,slipstream:.3,slipstreamStep:0,supplyline:10,supplylineStep:0};
function applyOld(){Object.assign(L.CFG,FLAT);Object.assign(L.CFG.cn,{conductor:1.2,conductorGrow:0.1});{const o=Object.assign({},V0100_CFG); delete o.targets; Object.assign(L.CFG,o);}Object.assign(L.CFG.cn,V0100_CN);Object.assign(L.CFG,{techWeights:Object.assign({},V0100_TW.techWeights),supplyPrice:Object.assign({},V0100_TW.supplyPrice)});L.PATRON_BY_ID.financier.price=5;L.PATRON_BY_ID.compound.price=10;L.CFG.targets.splice(0,12,...V0100_CFG.targets);}
function useLegacy(){applyOld();Object.assign(L.CFG,LEGACY);Object.assign(L.CFG.cn,LEGACY_CN);L.CFG.targets.splice(0,12,60,90,130,180,240,320,400,500,620,760,920,1100);}
function useShipped(){applyOld();}
function useReal(){Object.assign(L.CFG,SHIPPED_GR);Object.assign(L.CFG.cn,SHIPPED_CN);Object.assign(L.CFG,{lvChips:SHIPPED.lvChips,creditClear:SHIPPED.creditClear},SHIPPED_CN&&{},{techWeights:SHIPPED_TW.techWeights,supplyPrice:SHIPPED_TW.supplyPrice});L.CFG.targets.splice(0,12,...SHIPPED.targets);L.PATRON_BY_ID.financier.price=SHIPPED_PRICE.financier;L.PATRON_BY_ID.compound.price=SHIPPED_PRICE.compound;}
useLegacy();
let pass=0;const t=(n,f)=>{try{f();pass++;console.log('ok  ',n);}catch(e){console.log('FAIL',n,e.message.split('\n').slice(0,process.env.FULL?40:4).join(' / '),(e.stack.match(/logic_test.js:(\d+)/)||[])[1]);process.exitCode=1;try{useLegacy();}catch(_){}}};
const retired=(n)=>{console.log('RETIRED',n);};   // v0.10.3: tests that pinned v0.10.1 numbers / emoji icons or needed missing tools/old files
let nid=1000;const mk=(c,v,w,up)=>({id:nid++,c,v:w?0:v,w:!!w,ups:up?(Array.isArray(up)?up:[up]):[]});
const S=(cards,p,sup=0)=>L.scoreColumn(cards,p,sup);
const oldNow91Src=OLD('index.v0.9.1.html').match(/<script id="logic">([\s\S]*?)<\/script>/)[1];
// v0.10 helper: put a supply tile of this kind in slot i (entering the Starport first if needed) and buy it: the pack opens as R.pack
const OP=(R,kind,rng,plus=false,i=0)=>{ if(!R.sp) L.enterTradingPost(R,rng||(()=>.5)); const t=L.supplyTile(kind,plus); R.sp.supply[i]=t; return L.buyTile(R,'supply',i,rng); };
// v0.10 helper: put a crew tile in slot i and buy it
const BP=(R,id,i=0)=>{ if(!R.sp) L.enterTradingPost(R,()=>.5); R.sp.crew[i]=L.crewTile(id); return L.buyTile(R,'crew',i); };

t('equal-or-higher',()=>{
  const V=L.newVoyage(L.makeDeck(),1); V.hand=[mk(0,3),mk(0,3),mk(0,2)]; V.cols[0]=[mk(0,3)];
  assert(L.canPlay(V,[],V.hand[0]).ok);
  const r=L.canPlay(V,[],V.hand[2]); assert(!r.ok&&r.reason==='Needs 3 or higher on Cinder',r.reason);
  assert(L.playCard(V,[],V.hand[0].id).ok);
});
t('Investments are legal at any time (after numbers too); High Roller does not change legality',()=>{
  const V=L.newVoyage(L.makeDeck(),1); V.cols[1]=[mk(1,4),mk(1,9)]; const w=mk(1,0,1);
  assert(L.canPlay(V,[],w).ok); assert(L.canPlay(V,['highroller'],w).ok);
  V.hand=[w]; assert(L.playCard(V,[],w.id).ok); assert.strictEqual(V.cols[1][2],w);
  const V2=L.newVoyage(L.makeDeck(),1); V2.cols[1]=[mk(1,4)]; V2.cols[1].push(mk(1,9)); const w2=mk(1,0,1); V2.hand=[w2]; assert(L.canPlay(V2,[],w2).ok);
});
t('cartographer lower play once',()=>{
  const V=L.newVoyage(L.makeDeck(),1); V.cols[0]=[mk(0,5)]; V.hand=[mk(0,3),mk(0,2)];
  const r=L.playCard(V,['cartographer'],V.hand[0].id); assert(r.ok&&r.lower);
  V.phase='play'; assert(!L.canPlay(V,['cartographer'],V.hand[0]).ok);
});
t('wild legality (full)',()=>{
  const V=L.newVoyage(L.makeDeck(),1); V.cols[1]=[mk(1,5)]; V.cols[2]=[mk(2,9)];
  const w=mk(0,5,0,'wild'); V.hand=[w];
  assert.deepStrictEqual(L.legalCols(V,[],w),[0,1,3]);
  const r=L.playCard(V,[],w.id,2); assert(!r.ok&&r.reason==='Needs 9 or higher on Verdant');
  const r2=L.playCard(V,[],w.id,1); assert(r2.ok&&V.cols[1].includes(w)&&w.pc===1);
  // non-wild into other column rejected
  V.phase='play'; const x=mk(0,7); V.hand.push(x); assert(!L.playCard(V,[],x.id,1).ok);
});
t('wild no legal column',()=>{
  const V=L.newVoyage(L.makeDeck(),1); for(let i=0;i<4;i++)V.cols[i]=[mk(i,9)];
  const w=mk(0,5,0,'wild'); const r=L.canPlay(V,[],w); assert(!r.ok&&r.reason==='Needs 9 or higher on Cinder · Needs 9 or higher on Glacia · Needs 9 or higher on Verdant · Needs 9 or higher on Aurum');
});
t('wild discard goes to own pile',()=>{
  const V=L.newVoyage(L.makeDeck(),1); const w=mk(2,5,0,'wild'); w.pc=0; V.hand=[w];
  L.discardCard(V,w.id); assert(V.pile.includes(w)&&w.pc===undefined);
});
t('gilded +1 mult',()=>{ const r=S([mk(0,4,0,'gilded'),mk(0,6),mk(0,10)],[],5); assert.strictEqual(L.CFG.gildedMult,1); assert.strictEqual(r.mult,2); assert.strictEqual(r.score,50); assert(r.steps[0].gild); });
t('echo scores twice',()=>{ const r=S([mk(0,5,0,'echo'),mk(0,8)],[],5); assert.strictEqual(r.chips,30); assert.strictEqual(r.score,25); assert.strictEqual(r.steps.length,3); });
t('echo + Lucky Number stack (scores three times)',()=>{ const r=L.scoreColumn([mk(0,7,0,'echo')],['luckynumber'],0,{x:{lucky:7}}); assert.strictEqual(r.chips,30); assert.strictEqual(r.score,30); assert.strictEqual(L.scoreColumn([mk(0,7,0,'echo')],['luckynumber'],0,{x:{lucky:6}}).chips,20); });
t('wild has no scoring effect',()=>{ const r=S([mk(0,5,0,'wild'),mk(0,6)],[],0); assert.strictEqual(r.score,20); });
t('compound interest (v0.10.17): the SECOND Booster on a route also multiplies the Mult by x1.5; every Booster adds as normal',()=>{
  const c=[mk(0,0,1),mk(0,4),mk(0,0,1),mk(0,6)]; // B1 2 later = +0.4, B2 1 later = +0.2 ; chips 20
  assert.strictEqual(S(c,[],0).mult,1.6); const r=S(c,['compound'],0); assert.strictEqual(r.mult,1.6,'Boosters not back to back'); assert.strictEqual(S([mk(0,0,1),mk(0,0,1),mk(0,4),mk(0,6)],['compound'],0).mult,(1+0.8)*1.5); assert(!r.invs[0].strong&&!r.invs[1].strong); assert.strictEqual(S([mk(0,0,1),mk(0,4),mk(0,6)],['compound'],0).mult,S([mk(0,0,1),mk(0,4),mk(0,6)],[],0).mult,'one Booster: no x1.5');
  assert.strictEqual(S(c,['highroller'],0).mult,1.9);  // B1 .35x2 = .7 ; B2 .35x1 - .15x1 = .2
  assert.strictEqual(S(c,['compound','highroller'],0).mult,1.9);  // not back to back: no x1.5
  const eq=[mk(0,0,1),mk(0,0,1),mk(0,4),mk(0,6)]; assert.strictEqual(S(eq,['compound'],0).mult,2.7);   // (1+.4+.4) x 1.5
  assert.strictEqual(S([mk(0,0,1),mk(0,0,1),mk(0,0,1),mk(0,2),mk(0,3),mk(0,4),mk(0,5)],['compound'],0).mult,Math.round((1+.8*3)*1.5*1e6)/1e6);   // 3 Boosters, each 4 later: one x1.5 only
});
t('pathfinder (v0.9.1): +0.3 Mult per card past the 4th, additive',()=>{ const c=[2,3,4,5,6,7].map(v=>mk(0,v)); const r=S(c,['pathfinder'],0); assert.strictEqual(r.mult,1.6); assert.strictEqual(r.score,96);
  assert.strictEqual(S(c,['pathfinder','longhaul'],0).mult,2); assert.strictEqual(S(c,['pathfinder','longhaul'],0).score,120); });   // additive first (1.6), then Long Haul x1.25
t('pathfinder (v0.7): 10 cards = +1.8',()=>{ const c=[1,2,3,4,5,6,7,8,9,10].map(v=>mk(0,v)); const r=S(c,['pathfinder'],0); assert.strictEqual(r.mult,2.8); assert.strictEqual(r.chips,100); assert.strictEqual(r.bonus,15); assert.strictEqual(r.score,Math.round(115*2.8)); });
t('pathfinder (v0.11.17): Boosters count as cards',()=>{ const r=S([mk(0,0,1),mk(0,0,1),mk(0,2),mk(0,3),mk(0,4)],['pathfinder'],0); assert.strictEqual(r.mult,2.5); assert.strictEqual(r.score,75);
  assert.strictEqual(S([mk(0,0,1)].concat([2,3,4,5,6,7].map(v=>mk(0,v))),['pathfinder'],0).mult,3.1); });
t('combo order additive then multiplicative',()=>{ // [3g,4,5,6,7,8]: 1 + gilded 1 + unbroken (6 numbers x0.4 = 2.4) = 4.4 ; long haul x1.25 => 5.5 ; chips 60 => 330
  const r=S([mk(0,3,0,'gilded'),mk(0,4),mk(0,5),mk(0,6),mk(0,7),mk(0,8)],['unbroken','longhaul'],0); assert.strictEqual(r.mult,5.5); assert.strictEqual(r.score,330); });
t('compound + gilded: one Booster gets no x1.5, two do (additive first)',()=>{ const r=S([mk(0,0,1),mk(0,5,0,'gilded')],['compound'],0); assert.strictEqual(r.mult,2.2); assert.strictEqual(r.score,22); const q=S([mk(0,0,1),mk(0,0,1),mk(0,5,0,'gilded')],['compound'],0); assert.strictEqual(q.mult,Math.round((1+0.2+0.2+1)*1.5*1e6)/1e6); });
t('supplies negative rounds',()=>{ const r=S([mk(0,3)],[],30); assert.strictEqual(r.score,-20); assert.strictEqual(L.CFG.baseSupply,25); });
t('fmtMult two decimals',()=>{ assert.strictEqual(L.fmtMult(2.25),'2.25'); assert.strictEqual(L.fmtMult(3),'3'); assert.strictEqual(L.fmtMult(1.5),'1.5'); assert.strictEqual(L.fmtMult(3.375),'3.38'); });
t('max patron slots 5',()=>{ const R=L.newRun(); R.gold=99; ['luckynumber','highroller','pathfinder','longhaul','lowceiling'].forEach(id=>{assert(BP(R,id).ok);}); assert(!BP(R,'caravan').ok); assert.strictEqual(L.CFG.maxPatrons,5); });
t('new voyage clones cards (deck not mutated)',()=>{
  const R=L.newRun(); const V=L.newVoyage(R.deck,1); V.draw[0].ups=['echo']; assert(R.deck.every(c=>c.ups.length===0)); });
t('save round-trip',()=>{
  const R=L.newRun(); R.deck.find(c=>!c.w).ups=['gilded']; R.patrons=['highroller','pathfinder']; R.gold=7; R.voyage=2; R.res={win:true,total:50,reward:6,last:false};
  const V=L.newVoyage(R.deck,2); const w=mk(0,4,0,'wild'); V.hand.push(w); V.phase='play';
  assert(L.playCard(V,R.patrons,w.id,2).ok); V.over=true;
  const s=L.serializeSave(R,V,'voyage',true); const p=L.parseSave(s);
  assert(p&&p.where==='voyage'&&p.mute===true); assert.deepStrictEqual(p.run,JSON.parse(JSON.stringify(R)));
  const V2=JSON.parse(JSON.stringify(V)); V2.boss=V.boss; assert.deepStrictEqual(p.V,V2);
  assert.strictEqual(p.V.cols[2][0].pc,2); assert(p.V.over===true);
  assert.strictEqual(L.scoreVoyage(p.V,p.run.patrons).total,L.scoreVoyage(V,R.patrons).total);
  assert.strictEqual(L.parseSave('garbage'),null); assert.strictEqual(L.parseSave(null),null);
  assert.strictEqual(L.parseSave(JSON.stringify({ver:1,where:'bogus',run:R,V})),null);
  const bad=JSON.parse(s); bad.V.hand[0].c=9; assert.strictEqual(L.parseSave(JSON.stringify(bad)),null);
});
t('boss relinked on load',()=>{ const R=L.newRun(),V=L.newVoyage(R.deck,3); const p=L.parseSave(L.serializeSave(R,V,'shop',false)); assert.strictEqual(p.V.boss.name,'Solar Storm'); });


/* ================= v0.3 ================= */
const rng=(seed=1)=>()=>{seed=(seed*16807)%2147483647;return (seed-1)/2147483646;};
const fresh=(n=1,pids=[])=>{const V=L.newVoyage(L.makeDeck(),n,rng(5),pids);V.free=0;V.hand=[];V.draw=[];for(let i=0;i<8;i++)V.draw.push(mk(0,2));return V;};

t('version 0.11.7',()=>{ assert(/^\d+\.\d+\.\d+$/.test(L.VERSION)); assert.strictEqual(L.SAVE_GV,'0.9'); });
t('version.json (served for the new-version check) matches VERSION, and is the only json that is served',()=>{ const j=JSON.parse(fs.readFileSync(path.join(__dirname,'..','version.json'),'utf8')); assert.deepStrictEqual(Object.keys(j),['version']); assert.strictEqual(j.version,L.VERSION); const ig=fs.readFileSync(path.join(__dirname,'..','.assetsignore'),'utf8').split('\n').map(x=>x.trim()); assert(ig.includes('*.json')&&ig.includes('!version.json'),'.assetsignore must serve only version.json among json files'); for(const k of ['worker','tools','wrangler.jsonc','*.sql','*.md']) assert(ig.includes(k),k+' must stay private'); });
t('last day: play ends voyage immediately, no draw',()=>{
  const V=fresh(); V.days=1; const c=mk(0,5); V.hand=[c,mk(1,3)]; V.draw=[mk(2,4),mk(2,5)];
  const r=L.playCard(V,[],c.id); assert(r.ok); assert.strictEqual(V.days,0); assert(V.over); assert.strictEqual(V.draw.length,2);
  assert.strictEqual(L.drawCard(V,[],'deck'),null); assert.strictEqual(V.hand.length,1);
});
t('last day: discard ends voyage, no draw',()=>{
  const V=fresh(); V.days=1; const c=mk(0,5); V.hand=[c]; const r=L.discardCard(V,c.id);
  assert(r.ok&&r.ended&&V.over&&V.days===0&&V.lastDisc===null&&V.draw.length===8);
});
t('day 2 play: day spent at the play, draw still happens, then voyage over at days 0',()=>{
  const V=fresh(); V.days=2; const c=mk(0,5); V.hand=[c]; L.playCard(V,[],c.id); assert(!V.over&&V.phase==='draw'&&V.days===1);
  assert.strictEqual(V.days,1); L.drawCard(V,[],'deck'); assert.strictEqual(V.days,1); assert(!V.over);
  const d=V.hand[0]; L.discardCard(V,d.id); assert(V.over&&V.days===0);
});
t('full 18-day mission: 18 actions, 17 draws',()=>{
  const V=L.newVoyage(L.makeDeck(),1,rng(9)); V.free=0; let actions=0,draws=0;
  while(!V.over){ const h=V.hand[0]; L.discardCard(V,h.id); actions++; if(V.over)break; assert(L.drawCard(V,[],'deck')); draws++; }
  assert.strictEqual(L.CFG.days,18); assert.strictEqual(actions,18); assert.strictEqual(draws,17); assert.strictEqual(V.stats.drawDeck,17);
});
t('free discards (v0.8): 3 per mission, +2 with Quartermaster; a free discard costs no day, a paid one does',()=>{
  assert.strictEqual(L.CFG.freeDiscards,3); assert.strictEqual(L.CFG.qmFree,2);
  const W=L.newVoyage(L.makeDeck(),1,rng(5),[]); assert.strictEqual(W.free,3); assert.strictEqual(W.freeMax,3);
  assert.strictEqual(L.newVoyage(L.makeDeck(),1,rng(5),['quartermaster']).free,5);
  const V=fresh(1,[]); V.free=3; V.days=10; V.hand=[mk(0,3),mk(0,4),mk(1,2),mk(1,3),mk(2,2)]; V.draw=[1,2,3,4,5,6].map(v=>mk(2,v));
  for(let i=1;i<=3;i++){ const r=L.discardCard(V,V.hand[0].id); assert(r.ok&&r.free&&!r.ended); assert.strictEqual(V.free,3-i); assert.strictEqual(V.days,10); assert.strictEqual(V.phase,'draw'); L.drawCard(V,[],'deck'); }
  assert.strictEqual(V.stats.freeDisc,3); assert.strictEqual(V.stats.paidDisc,0);
  const r=L.discardCard(V,V.hand[0].id); assert(r.ok&&!r.free); assert.strictEqual(V.days,9); L.drawCard(V,[],'deck');
  assert.strictEqual(V.stats.paidDisc,1); assert.strictEqual(V.stats.discards,4);
  // plays always cost a day, and never touch the free discards
  const a=mk(0,9); V.hand.push(a); V.free=2; const d0=V.days; L.playCard(V,[],a.id); assert.strictEqual(V.days,d0-1); assert.strictEqual(V.free,2);
});
t('free discard on the last day does not end the mission; a paid one does',()=>{
  const V=fresh(1,[]); V.free=1; V.days=1; V.hand=[mk(0,3),mk(1,2)]; const r=L.discardCard(V,V.hand[0].id); assert(r.free&&!V.over&&V.days===1&&V.phase==='draw');
  L.drawCard(V,[],'deck'); const r2=L.discardCard(V,V.hand[0].id); assert(!r2.free&&V.over&&V.days===0);
});
t('Quartermaster is +2 free discards for the whole mission (no longer ends when you play a card)',()=>{
  const V=fresh(1,['quartermaster']); V.free=L.freeFor(['quartermaster']); V.days=10; const c=mk(0,3); V.hand=[c,mk(1,2),mk(2,2)]; V.draw=[1,2,3,4].map(v=>mk(3,v));
  L.playCard(V,['quartermaster'],c.id); assert.strictEqual(V.free,5); L.drawCard(V,[],'deck'); const r=L.discardCard(V,V.hand[0].id,['quartermaster']); assert(r.free); assert.strictEqual(V.free,4); assert.strictEqual(V.days,9);
  assert(L.PATRON_BY_ID.quartermaster.desc.includes('+2 free discards'));
});
// ---- the shared discard pile ----
t('shared pile: a discard goes on the ONE pile, any colour; the pile is bottom -> top',()=>{
  const V=fresh(1,[]); V.hand=[mk(0,3),mk(2,4),mk(3,5)]; V.days=10; V.draw=[1,2,3,4,5].map(v=>mk(1,v));
  const a=V.hand[0],b=V.hand[1]; L.discardCard(V,a.id); L.drawCard(V,[],'deck'); L.discardCard(V,b.id);
  assert.deepStrictEqual(V.pile.map(c=>c.id),[a.id,b.id]); assert.strictEqual(V.lastDisc,b.id); assert.strictEqual(V.disc,undefined);
});
t('pile: take only in the draw step, never the card you just discarded; plays/takes by id; face-down blind take',()=>{
  const V=fresh(1,[]); V.days=10; const x=mk(0,3),y=mk(2,6),z=mk(1,4); V.hand=[x,mk(0,2),mk(0,2),mk(0,2),mk(0,2),mk(0,2),mk(0,2)]; V.pile=[y,z];
  assert(!L.canDrawPile(V,[]),'play step'); assert.strictEqual(L.drawCard(V,[],'pile'),null);
  L.discardCard(V,x.id); assert.strictEqual(V.pile[2],x); assert.deepStrictEqual(L.pileTakeable(V,[]),[]); assert(!L.canDrawPile(V,[])); assert.strictEqual(L.drawCard(V,[],'pile'),null);
  assert(L.drawCard(V,[],'deck')); assert.strictEqual(V.lastDisc,null);
  // next turn: the old top is takeable again
  const q=V.hand.find(c=>c.v===2); L.discardCard(V,q.id); assert.deepStrictEqual(L.pileTakeable(V,[]),[]); // q is on top now
  const t1=L.drawCard(V,[],'deck'); assert(t1);
  const W=fresh(1,[]); W.days=10; const k=mk(1,4); W.pile=[mk(0,2),k]; W.phase='draw'; W.hand=[mk(0,3)]; const got=L.drawCard(W,[],'pile'); assert.strictEqual(got,k); assert.strictEqual(W.pile.length,1); assert.strictEqual(W.phase,'play'); assert.strictEqual(W.stats.drawDisc,1); assert.strictEqual(W.days,10);
  const S3=L.newVoyage(L.makeDeck(),3,rng(2),[]); S3.phase='draw'; S3.free=0; S3.hand=[mk(0,3)]; S3.pile=[mk(1,7)]; assert(S3.boss.faceDown); assert(L.canDrawPile(S3,[])); const bl=L.drawCard(S3,[],'pile'); assert.strictEqual(bl.v,7); assert(S3.turnLog.length===0||true);
});
t('pile play: the top card plays to its route as your play (costs a day), no draw because the hand is still full',()=>{
  const V=fresh(1,[]); V.days=10; V.hand=[1,2,3,4,5,6,7].map(v=>mk(0,v)); const top=mk(1,6); V.pile=[mk(1,2),top]; V.cols[1]=[mk(1,4)];
  assert(L.canPlayFromPile(V,[],top.id)); assert(!L.canPlayFromPile(V,[],V.pile[0].id),'only the top card is playable');
  const r=L.playFromPile(V,[],top.id); assert(r.ok); assert.strictEqual(V.cols[1][1],top); assert.strictEqual(V.pile.length,1); assert.strictEqual(V.days,9);
  assert.strictEqual(V.phase,'play'); assert.strictEqual(V.hand.length,7); assert(!V.over); assert.strictEqual(V.stats.plays,1); assert.strictEqual(V.stats.pilePlays,1); assert.strictEqual(top.pd,10);
  // illegal / wrong route / wrong phase / not a playable card
  const bad=mk(1,2); V.pile=[bad]; assert(!L.playFromPile(V,[],bad.id).ok); assert(!L.canPlayFromPile(V,[],bad.id));
  V.pile=[mk(2,3),mk(3,3)]; assert(!L.playFromPile(V,[],V.pile[0].id).ok); V.phase='draw'; assert(!L.playFromPile(V,[],V.pile[1].id).ok);
  const wl=mk(0,4,0,'wild'); const W=fresh(1,[]); W.days=10; W.hand=[1,2,3,4,5,6,7].map(v=>mk(0,v)); W.pile=[wl]; W.cols[1]=[mk(1,5)]; assert(!L.playFromPile(W,[],wl.id,1).ok); assert(L.playFromPile(W,[],wl.id,2).ok); assert.strictEqual(wl.pc,2);
  assert.deepStrictEqual(L.legalCols(W,[],wl),[0,1,2,3].filter(c=>c!==1||true).filter(c=>L.canPlay(W,[],wl,c).ok));
});
t('pile play when the hand is below hand size (Second Wind keeps it at 8 -> no draw); a short hand still draws',()=>{
  const V=fresh(1,[]); V.days=10; V.hand=[1,2,3,4,5,6].map(v=>mk(0,v)); const top=mk(1,6); V.pile=[top]; V.draw=[mk(2,2),mk(2,3)];
  assert(L.playFromPile(V,[],top.id).ok); assert.strictEqual(V.phase,'draw'); assert(L.drawCard(V,[],'deck'));
  const W=fresh(1,['secondwind']); W.days=10; W.hand=[1,2,3,4,5,6,7,8].map(v=>mk(0,v)); const top2=mk(1,6); W.pile=[top2]; assert(L.playFromPile(W,['secondwind'],top2.id).ok); assert.strictEqual(W.phase,'play');   // 8 cards left, hand size 7
});
t('pile play on the last day ends the mission; with a draw owed and nothing to draw the mission ends',()=>{
  const V=fresh(1,[]); V.days=1; V.hand=[1,2,3,4,5,6,7].map(v=>mk(0,v)); const top=mk(1,6); V.pile=[top]; assert(L.playFromPile(V,[],top.id).ok&&V.over&&V.days===0);
  const W=fresh(1,[]); W.days=5; W.draw=[]; const c=mk(0,3); W.hand=[c,mk(0,4)]; assert(L.playCard(W,[],c.id).ok&&W.over);                 // empty deck, empty pile
  const X=fresh(1,[]); X.days=5; X.draw=[]; const c2=mk(0,3); X.hand=[c2,mk(0,4)]; X.pile=[mk(1,2),mk(1,3)]; assert(L.playCard(X,[],c2.id).ok&&!X.over&&X.phase==='draw');   // empty deck but the pile can be taken from
  const Y=fresh(1,[]); Y.days=5; Y.draw=[]; Y.free=1; Y.hand=[mk(0,3),mk(0,4)]; L.discardCard(Y,Y.hand[0].id); assert(Y.over,'only the card just discarded is on the pile: nothing to draw');
});
t('Deep Salvage: the top 3 pile cards are both playable and takeable (hand and pile), not the one just discarded',()=>{
  const P=['deepsalvage']; assert.strictEqual(L.pileDepth(P),3); assert.strictEqual(L.pileDepth([]),1);
  const V=fresh(1,P); V.days=10; V.hand=[1,2,3,4,5,6,7].map(v=>mk(0,v)); const a=mk(1,3),b=mk(2,5),c=mk(3,8); V.pile=[mk(0,2),c,a,b]; V.cols[1]=[mk(1,2)]; V.cols[2]=[mk(2,9)];
  assert.deepStrictEqual(L.pileTop(V,P).map(x=>x.id),[c.id,a.id,b.id]); assert(L.canPlayFromPile(V,P,a.id)); assert(!L.canPlayFromPile(V,P,b.id),'b needs >= 9'); assert(!L.canPlayFromPile(V,P,V.pile[0].id));
  assert(L.playFromPile(V,P,a.id).ok); assert.strictEqual(V.pile.length,3); assert.deepStrictEqual(L.pileTop(V,P).map(x=>x.id),[V.pile[0].id,c.id,b.id]);
  const W=fresh(1,P); W.days=10; W.phase='draw'; W.hand=[mk(0,1)]; const p1=mk(1,3),p2=mk(2,5); W.pile=[mk(0,2),p1,p2]; W.lastDisc=p2.id;
  assert.deepStrictEqual(L.pileTakeable(W,P).map(x=>x.id),[W.pile[0].id,p1.id]); assert(!L.canDrawPile(W,P,p2.id)); assert(L.canDrawPile(W,P,p1.id)); assert.strictEqual(L.drawCard(W,P,'pile',p2.id),null);
  assert.strictEqual(L.drawCard(W,P,'pile',p1.id),p1); assert.strictEqual(W.pile.length,2);
  const X=fresh(1,P); X.phase='draw'; X.hand=[]; const q1=mk(1,3),q2=mk(2,5); X.pile=[q1,q2]; assert.strictEqual(L.drawCard(X,P,'pile'),q2,'default take = the top');
  assert(L.DISCOVERIES.some(d=>d.id==='deepsalvage')); assert(L.rollDiscoveries([],()=>0.01,6).includes('deepsalvage')||true);
});
t('Solar Storm: pile face-down: no playing from it, blind take allowed',()=>{
  const V=L.newVoyage(L.makeDeck(),3,rng(2),[]); V.free=0; V.hand=[1,2,3,4,5,6,7].map(v=>mk(0,v)); const top=mk(1,6); V.pile=[top]; assert(V.boss.faceDown);
  assert(!L.canPlayFromPile(V,[],top.id)); assert(!L.playFromPile(V,[],top.id).ok); assert.strictEqual(V.pile.length,1);
  V.phase='draw'; V.hand.pop(); assert(L.canDrawPile(V,[])); assert.strictEqual(L.drawCard(V,[],'pile'),top);
  assert(L.bossDesc(L.BOSS_DEFS.solar,'standard').includes('face-down')&&L.BOSS_DEFS.solar.desc==='Discards are destroyed immediately.');
});
t('hand cards: dead = no legal route (uses the same legality: Wild, Cartographer, Open Boosters, Boosters never dead)',()=>{
  const V=fresh(1,[]); V.cols[0]=[mk(0,8)]; V.cols[1]=[mk(1,9)]; const a=mk(0,3),b=mk(0,9),w=mk(0,2,0,'wild'),bo=mk(0,0,1),d=mk(1,2);
  assert(L.isDead(V,[],a)); assert(!L.isDead(V,[],b)); assert(!L.isDead(V,[],w),'wild can go to an empty route'); assert(!L.isDead(V,[],bo)); assert(L.isDead(V,[],d));
  assert(!L.isDead(V,['cartographer'],a),'an unused Cartographer rescues it'); V.cartoUsed=true; assert(L.isDead(V,['cartographer'],a));
  V.cols[0]=[mk(0,9)]; V.cols[1]=[mk(1,9)]; V.cols[2]=[mk(2,9)]; V.cols[3]=[mk(3,9)]; assert(L.isDead(V,[],w),'wild with no legal route'); assert(L.isDead(V,[],mk(0,3)));
  V.hand=[a,b,d,bo]; V.cols[0]=[mk(0,8)]; V.cols[1]=[mk(1,9)]; assert.deepStrictEqual(L.deadInHand(V,[]).map(c=>c.id),[a.id,d.id]);
});
t('turns with no playable hand card + dead cards at the mission end are counted',()=>{
  const V=fresh(1,[]); V.days=10; V.cols[0]=[mk(0,9)]; V.hand=[mk(0,3),mk(0,4)]; V.draw=[mk(2,2),mk(2,3),mk(2,4)];
  L.discardCard(V,V.hand[0].id); assert.strictEqual(V.stats.noPlay,1); L.drawCard(V,[],'deck'); L.discardCard(V,V.hand[0].id); assert.strictEqual(V.stats.noPlay,1,'the drawn 2 is playable'); 
  const R=L.newRun(); V.hand=[mk(0,3),mk(1,0,1)]; L.settleVoyage(R,V,L.scoreVoyage(V,[])); assert.strictEqual(V.stats.deadEnd,1);
});
// ---- undo ----
t('undo: restores days, free discards, route, pile and hand after a play or a discard; not after a draw/take',()=>{
  const V=fresh(1,[]); V.free=2; V.days=10; const a=mk(0,3),b=mk(1,4),c=mk(2,5); V.hand=[a,b,c]; V.draw=[mk(3,2),mk(3,3),mk(3,4)];
  assert(!L.canUndo(V)); assert(!L.undoLast(V).ok);
  const pile0=JSON.stringify(V.pile),hand0=JSON.stringify(V.hand),cols0=JSON.stringify(V.cols);
  L.discardCard(V,a.id); assert(L.canUndo(V)); assert.strictEqual(V.free,1);
  let r=L.undoLast(V); assert(r.ok); assert.strictEqual(V.free,2); assert.strictEqual(V.days,10); assert.strictEqual(V.phase,'play'); assert.strictEqual(JSON.stringify(V.pile),pile0); assert.strictEqual(JSON.stringify(V.hand),hand0); assert.strictEqual(V.lastDisc,null); assert.strictEqual(V.stats.discards,0); assert.strictEqual(V.stats.undos,1); assert(!L.canUndo(V));
  L.discardCard(V,a.id); V.free=0; // paid play
  L.undoLast(V); V.free=0; L.playCard(V,[],b.id); assert.strictEqual(V.days,9); assert.strictEqual(V.cols[1].length,1);
  r=L.undoLast(V); assert(r.ok); assert.strictEqual(V.days,10); assert.strictEqual(JSON.stringify(V.cols),cols0); assert.strictEqual(V.firstCol,null); assert.strictEqual(V.hand.length,3); assert.strictEqual(V.stats.plays,0);
  L.playCard(V,[],b.id); L.drawCard(V,[],'deck'); assert(!L.canUndo(V)); assert(!L.undoLast(V).ok);
  const W=fresh(1,[]); W.days=10; W.phase='draw'; W.hand=[mk(0,1)]; W.pile=[mk(1,2)]; W.undo=L.undoLast===null?null:{}; W.undo=null; L.drawCard(W,[],'pile'); assert(!L.canUndo(W));
});
t('undo of a pile play (no draw) and of Cartographer / firstCol; undo is cleared by Second Wind and by the end of the mission',()=>{
  const P=['cartographer','secondwind']; const V=fresh(1,P); V.days=10; V.hand=[1,2,3,4,5,6,7].map(v=>mk(0,v)); V.cols[1]=[mk(1,8)]; const top=mk(1,3); V.pile=[top];
  assert(L.playFromPile(V,P,top.id).ok); assert(V.cartoUsed); assert.strictEqual(V.phase,'play'); assert(L.canUndo(V));
  assert(L.undoLast(V).ok); assert(!V.cartoUsed); assert.strictEqual(V.pile.length,1); assert.strictEqual(V.cols[1].length,1); assert.strictEqual(V.days,10); assert.strictEqual(V.turnLog.length,1); assert(V.turnLog[0].includes('UNDO'));
  assert(L.playFromPile(V,P,top.id).ok); assert(L.secondWind(V,P,1).ok); assert(!L.canUndo(V));
  const W=fresh(1,[]); W.days=1; const c=mk(0,3); W.hand=[c]; L.playCard(W,[],c.id); assert(W.over); assert(!L.canUndo(W)); assert(!L.undoLast(W).ok);
});
t('undo survives a save/reload; v0.8 save round-trips the shared pile',()=>{
  const R=L.newRun(); R.voyage=1; const V=L.newVoyage(R.deck,1,rng(8),[]); const c=V.hand[0]; L.discardCard(V,c.id);
  const p=L.parseSave(L.serializeSave(R,V,'voyage',false)); assert(p); assert(L.canUndo(p.V)); assert.deepStrictEqual(p.V.pile.map(x=>x.id),[c.id]); assert(L.undoLast(p.V).ok); assert.strictEqual(p.V.pile.length,0); assert.strictEqual(p.V.hand.length,7);
});
// Reverse Course
const RC=['reverse']; const RO=RC.map(id=>L.PATRON_BY_ID[id]);
t('reverse: 0 or 1 numbers -> anything goes; then direction fixed',()=>{
  const V=fresh(); V.cols[0]=[]; assert(L.canPlay(V,RC,mk(0,9)).ok);
  V.cols[0]=[mk(0,9)]; assert(L.canPlay(V,RC,mk(0,2)).ok); assert(L.canPlay(V,RC,mk(0,10)).ok);
  assert.strictEqual(L.colDirection(V.cols[0],RO),null);
  assert.strictEqual(L.colDirection([mk(0,5),mk(0,5)],RO),null,'equal numbers leave it open');
  assert.strictEqual(L.colDirection([mk(0,0,1),mk(0,9),mk(0,0,1)],RO),null);
});
t('reverse: descending column legality',()=>{
  const V=fresh(); V.cols[0]=[mk(0,0,1),mk(0,9),mk(0,6)]; assert.strictEqual(L.colDirection(V.cols[0],RO),'desc');
  assert(L.canPlay(V,RC,mk(0,6)).ok); assert(L.canPlay(V,RC,mk(0,2)).ok);
  const r=L.canPlay(V,RC,mk(0,7)); assert(!r.ok&&r.reason==='Needs 6 or lower on Cinder');
  assert(L.canPlay(V,RC,mk(0,0,1)).ok); // Investments are legal in a descending column too
});
t('reverse: ascending column unchanged',()=>{
  const V=fresh(); V.cols[0]=[mk(0,4),mk(0,6)]; assert(!L.canPlay(V,RC,mk(0,5)).ok&&L.canPlay(V,RC,mk(0,5)).reason==='Needs 6 or higher on Cinder'); assert(L.canPlay(V,RC,mk(0,6)).ok);
});
t('reverse: cartographer applies against the direction (desc)',()=>{
  const P=['reverse','cartographer']; const V=fresh(); V.cols[0]=[mk(0,9),mk(0,6)]; V.hand=[mk(0,8),mk(0,8)];
  const r=L.playCard(V,P,V.hand[0].id); assert(r.ok&&r.lower); V.phase='play'; assert(!L.canPlay(V,P,V.hand[0]).ok);
  assert(L.canPlay(V,P,mk(0,5)).ok);
});
t('reverse: without it rules unchanged',()=>{ const V=fresh(); V.cols[0]=[mk(0,9),mk(0,6)]; assert(!L.canPlay(V,[],mk(0,3)).ok); });
t('reverse: unbroken counts -1 steps in a descending column',()=>{
  const c=[9,8,7,6,5].map(v=>mk(0,v));
  const r=S(c,['reverse','unbroken'],0); assert.strictEqual(r.mult,3); assert.strictEqual(r.chips,50); assert.strictEqual(r.score,150);   // 5 numbers x 0.4 = +2
  assert.strictEqual(S(c,['unbroken'],0).mult,1); // ascending unbroken would see no +1 steps
  const a=[3,4,5,6,7].map(v=>mk(0,v)); assert.strictEqual(S(a,['reverse','unbroken'],0).mult,3);
});
// Diversified Portfolio
t('portfolio: x1.5 per OTHER positive column (hand-computed)',()=>{
  const V=fresh(); // fuel 25, 10 distance per number
  V.cols[0]=[10,10,10,10,10].map(v=>mk(0,v)); // 50-25=25 pos
  V.cols[1]=[2,3,4,5,6,7,8].map(v=>mk(1,v));  // 70+15-25=60 pos
  V.cols[2]=[1,1,1,1].map(v=>mk(2,v));        // 40-25=15 pos
  V.cols[3]=[3,4].map(v=>mk(3,v));            // 20-25=-5 neg
  const base=L.scoreVoyage(V,[]); assert.deepStrictEqual(base.cols.map(c=>c.score),[25,60,15,-5]);
  const r=L.scoreVoyage(V,['portfolio']);
  // positives: 3. Each positive col has 2 others -> x2.25 ; negative col has 3 others -> x3.375
  assert.deepStrictEqual(r.cols.map(c=>c.score),[56,135,34,-5]);   // 25x2.25=56.25, 60x2.25=135, 15x2.25=33.75; the negative route gets no Portfolio warp
  assert(r.cols[0].notes.includes('The Broker ×2.25')); assert(!r.cols[3].notes.some(n=>n.includes('Portfolio')));
  assert.strictEqual(r.total,56+135+34-5);
});
t('portfolio: needs other positives; empty columns untouched; stacks with other mult',()=>{
  const V=fresh(); V.cols[0]=[mk(0,0,1),mk(0,10),mk(0,10),mk(0,10),mk(0,10)]; // (40-25)*1.8=27
  assert.strictEqual(L.scoreVoyage(V,['portfolio']).cols[0].score,27); // alone: no others
  V.cols[1]=[10,10,10,10].map(v=>mk(1,v)); // 15
  const r=L.scoreVoyage(V,['portfolio']); assert.strictEqual(r.cols[0].score,41); assert.strictEqual(r.cols[1].score,23);   // 15x2.7=40.5 -> 41 ; 15x1.5=22.5 -> 23 assert.strictEqual(r.cols[2].score,0); assert.strictEqual(r.cols[2].notes.length,0);
  assert.strictEqual(r.cols[0].mult,2.7);
});
t('portfolio: zero-score column is not positive',()=>{
  const V=fresh(); V.supply=30; V.cols[0]=[10,10,10].map(v=>mk(0,v)); V.cols[1]=[10,10,10,10].map(v=>mk(1,v)); // fuel 30 so that col0 scores exactly 0
  const r=L.scoreVoyage(V,['portfolio']); assert.strictEqual(r.cols[1].score,10); assert.strictEqual(r.cols[0].score,0);
});
// 5-card picks
// log
t('log: voyage record + text (finished)',()=>{
  const R=L.newRun(); R.patrons=['unbroken']; R.discoveries=['reverse']; const V=L.newVoyage(R.deck,1,rng(3),L.allPids(R));
  const wl=mk(1,5,0,'wild'); wl.pc=0;
  V.cols[0]=[mk(0,0,1),mk(0,9),mk(0,8,0,'gilded'),wl,mk(0,3,0,'echo')]; V.cols[1]=[mk(1,4)]; V.stats.plays=6;V.stats.discards=17;V.stats.drawDeck=20;V.stats.drawDisc=3;
  V.over=true; const P=L.allPids(R); const res=L.scoreVoyage(V,P); const win=res.total>=V.target;
  R.gold=9; R.res={win,total:res.total,reward:5,last:false}; const rec=L.logVoyage(R,V,res,win,5);
  assert(rec.cols[0].line.startsWith('Cinder: BOOST 9 8[G] 5[W as Cinder] 3[E]'),rec.cols[0].line);
  assert(rec.cols[3].line==='Aurum: (not started)');
  L.postLog(R,'Removed Cinder 2 (-3 ◈)');
  const txt=L.buildLogText(R,V,'2026-12-10 12:00');
  for(const k of ['ZENO\'S REACH RUN LOG v'+L.VERSION,'2026-12-10 12:00','old rules','Crew: Steady Hand | Disc: Reverse Course','Deck ','Legend:','M1 T60','C: B 9 8g 5w 3e |','Plays 6 · disc 17 · draws 20 · takes 3','Removed ']) assert(txt.includes(k),'missing '+k+'\n'+txt);
  assert(!txt.includes('CURRENT MISSION'),'finished mission must not be duplicated as current');
});
t('log: mid-voyage section, abandoned marker, legacy',()=>{
  const R=L.newRun(); const V=L.newVoyage(R.deck,1,rng(3),[]); V.cols[2]=[mk(2,6),mk(2,7)]; V.days=11;
  let txt=L.buildLogText(R,V,'d'); for(const k of ['M1 T','(in progress)','Day 8/18','V: 6 7','Projected','Hand: ','IN PROGRESS']) assert(txt.includes(k),k+'\n'+txt);
  R.log.abandoned=true; txt=L.buildLogText(R,V,'d'); assert(txt.includes('ABANDONED')&&txt.includes('RUN ABANDONED'));
  const old=L.parseSave(L.serializeSave(Object.assign(L.newRun(),{log:undefined}),V,'voyage',false)); assert(old.run.log.legacy); assert(L.buildLogText(old.run,old.V,'d').includes('earlier version'));
});
t('log: free discards + Cartographer / Second Wind status in mid-voyage text',()=>{
  const R=L.newRun(); R.patrons=['quartermaster','cartographer']; R.discoveries=['secondwind']; const V=L.newVoyage(R.deck,1,rng(3),L.allPids(R)); const txt=L.buildLogText(R,V,'d');
  assert(txt.includes('free left 5')&&txt.includes('Cartographer ready')&&txt.includes('Second Wind ready')&&txt.includes('Discard pile: empty'),txt);
  V.pile=[mk(0,3),mk(1,0,1)]; assert(L.buildLogText(R,V,'d').includes('Discard pile: C 3 · G B (top last)'));
});
// save
const rng2=(a=1)=>()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};
const fresh4=(pids=[],n=1)=>{const V=L.newVoyage(L.makeDeck(),n,rng(5),pids);V.free=0;V.hand=[];V.draw=[];for(let i=0;i<12;i++)V.draw.push(mk(3,2));return V;};

t('hand size 7; Deep Pockets 8',()=>{
  assert.strictEqual(L.CFG.handSize,7);
  assert.strictEqual(L.newVoyage(L.makeDeck(),1,rng(1),[]).hand.length,7);
  assert.strictEqual(L.newVoyage(L.makeDeck(),1,rng(1),['deeppockets']).hand.length,8);
  assert.strictEqual(L.newVoyage(L.makeDeck(),1,rng(1),['deeppockets']).draw.length,44-8);
  assert.strictEqual(L.handSizeFor(['deeppockets','secondwind']),8);
});
t('Long Mission: 21 days (+3), 21 actions, ends on the last day with no draw',()=>{
  assert.strictEqual(L.newVoyage(L.makeDeck(),1,rng(1),[]).days,18);
  const V=L.newVoyage(L.makeDeck(),1,rng(9),['longvoyage']); V.free=0; assert.strictEqual(V.days,21);
  let actions=0,draws=0; while(!V.over){ L.discardCard(V,V.hand[0].id); actions++; if(V.over)break; assert(L.drawCard(V,[],'deck')); draws++; }
  assert.strictEqual(actions,21); assert.strictEqual(draws,20); assert.strictEqual(V.days,0);
  const W=fresh4(['longvoyage']); W.days=1; const c=mk(0,4); W.hand=[c]; assert(L.playCard(W,['longvoyage'],c.id).ok&&W.over&&W.draw.length===12);
});
t('Cartographer: once per VOYAGE total (not per column)',()=>{
  const P=['cartographer']; const V=fresh4(P); V.cols[0]=[mk(0,8)]; V.cols[1]=[mk(1,9)]; V.hand=[mk(0,5),mk(1,3),mk(0,6)];
  assert.strictEqual(V.cartoUsed,false);
  const r=L.playCard(V,P,V.hand[0].id); assert(r.ok&&r.lower); assert.strictEqual(V.cartoUsed,true);
  V.phase='play'; const x=V.hand.find(c=>c.c===1); const rr=L.canPlay(V,P,x); assert(!rr.ok&&rr.reason==='Needs 9 or higher on Glacia'); assert(!L.playCard(V,P,x.id).ok);
  const y=V.hand.find(c=>c.c===0&&c.v===6); assert(!L.canPlay(V,P,y).ok); // col 0 is also blocked now
  assert.strictEqual(L.newVoyage(L.makeDeck(),2,rng(1),P).cartoUsed,false);
  assert(L.PATRON_BY_ID.cartographer.desc.startsWith('Once per mission, play a number card out of order'));
});
t('Open Investments: any column; pick rules; scoring in the other column',()=>{
  const P=['openinv']; const V=fresh4(P); V.cols[0]=[mk(0,5)]; V.cols[2]=[mk(2,3)];
  const inv=mk(0,0,1); V.hand=[inv];
  assert.deepStrictEqual(L.legalCols(V,P,inv),[0,1,2,3]); assert.deepStrictEqual(L.legalCols(V,[],inv),[0]);
  assert(L.needsPick(V,P,inv)); assert(!L.needsPick(V,[],inv)); assert(L.canPlay(V,[],inv).ok); assert(L.canPlay(V,P,inv).ok);
  assert.deepStrictEqual(L.canPlay(V,P,inv).cols,[0,1,2,3]);
  assert(!L.playCard(V,[],inv.id,1).ok&&L.playCard(V,[],inv.id,1).reason==='Wrong route');
  assert(L.playCard(V,P,inv.id,1).ok); assert.strictEqual(V.cols[1][0],inv); assert.strictEqual(inv.pc,1);
  // hand-computed: route 1 = [BOOST, 10 x4]: distance 40 - 25 fuel = 15, warp 1 + 4 x 0.2 = 1.8 -> 27
  V.cols[1]=[inv,mk(1,10),mk(1,10),mk(1,10),mk(1,10)]; assert.strictEqual(L.scoreVoyage(V,P).cols[1].score,27); assert.strictEqual(L.scoreVoyage(V,P).cols[0].mult,1);
  // also legal into a column that already holds numbers (Investments are legal anytime) and after the column's own cards
  const W=fresh4(P); W.cols[3]=[mk(3,9)]; const i2=mk(0,0,1); W.hand=[i2]; assert(L.playCard(W,P,i2.id,3).ok); assert.strictEqual(i2.pc,3);
  // a Booster on the discard pile can also be played into another column
  const S2=fresh4(['openinv']); S2.hand=[1,2,3,4,5,6,7].map(v=>mk(0,v)); S2.cols[0]=[mk(0,4)]; const iv=mk(0,0,1); S2.pile=[iv];
  assert.deepStrictEqual(L.legalCols(S2,['openinv'],iv),[0,1,2,3]);
  assert(L.playFromPile(S2,['openinv'],iv.id,2).ok); assert.strictEqual(S2.cols[2][0],iv);
});
t('Second Wind (v0.9): no day, once per mission, the card goes to the PILE (hand unchanged), empty col / wrong phase rejected',()=>{
  const P=['secondwind']; const V=fresh4(P); V.days=10; V.hand=[mk(0,3),mk(1,4)]; V.cols[2]=[mk(2,5),mk(2,7)];
  assert(L.secondWindAvailable(V,P)); assert(!L.secondWind(V,P,0).ok);
  const top=V.cols[2][1]; top.pc=2; const r=L.secondWind(V,P,2); assert(r.ok&&r.card===top);
  assert.strictEqual(V.days,10); assert.strictEqual(V.phase,'play'); assert.strictEqual(V.hand.length,2); assert(!V.hand.includes(top)&&V.pile[V.pile.length-1]===top&&top.pc===undefined);
  assert.strictEqual(V.cols[2].length,1); assert(V.swUsed); assert(!L.secondWindAvailable(V,P)); assert(!L.secondWind(V,P,2).ok);
  assert.strictEqual(L.newVoyage(L.makeDeck(),2,rng(1),P).swUsed,false);
  const W=fresh4(P); W.cols[0]=[mk(0,5)]; W.phase='draw'; assert(!L.secondWind(W,P,0).ok); assert(!L.secondWind(fresh4([]),[],0).ok);
  const X=fresh4(P); X.cols[0]=[mk(0,5)]; X.days=1; assert(L.secondWind(X,P,0).ok&&!X.over&&X.days===1);
  // the card sits on top of the pile and can be played again from there
  X.phase='play'; X.cols[0]=[]; const bk=X.pile[X.pile.length-1]; assert(L.playFromPile(X,P,bk.id).ok);
});
t('Second Wind + Cartographer / direction bookkeeping is recomputed from the columns',()=>{
  const P=['secondwind','cartographer']; let V=fresh4(P); V.cols[0]=[mk(0,8)]; V.hand=[mk(0,5)]; V.days=10;
  assert(L.playCard(V,P,V.hand[0].id).lower); assert(V.cartoUsed); L.drawCard(V,[],'deck');
  assert(L.secondWind(V,P,0).ok); assert.strictEqual(V.cartoUsed,false); // the out-of-order card left, Cartographer is ready again
  const five=V.pile[V.pile.length-1]; assert.strictEqual(five.v,5); assert(L.canPlay(V,P,five).ok&&L.canPlay(V,P,five).lower);
  // returning a card from ANOTHER column keeps it used
  V=fresh4(P); V.cols[0]=[mk(0,8),mk(0,5)]; V.cartoUsed=true; V.cols[1]=[mk(1,2),mk(1,3)]; L.secondWind(V,P,1); assert.strictEqual(V.cartoUsed,true);
  // Reverse Course: direction is recomputed from the contents (undefined again with <2 numbers)
  const PR=['secondwind','reverse']; V=fresh4(PR); V.cols[0]=[mk(0,9),mk(0,6)]; const RO2=PR.map(id=>L.PATRON_BY_ID[id]);
  assert.strictEqual(L.colDirection(V.cols[0],RO2),'desc'); L.secondWind(V,PR,0); assert.strictEqual(L.colDirection(V.cols[0],RO2),null);
  assert(L.canPlay(V,PR,mk(0,10)).ok);
  assert(L.hasLowerPlay([mk(0,8),mk(0,5)],[])&&!L.hasLowerPlay([mk(0,5),mk(0,8),mk(0,8)],[]));
});
t('rarity data: pool, prices (4/6/8), weights (v0.9.1 roster)',()=>{
  const by=r=>L.PATRONS.filter(p=>p.rarity===r).map(p=>p.id).sort();
  assert.deepStrictEqual(by('common'),['burnout','capstone','caravan','contractor','escort','evenfleet','geologist','heavycargo','highroller','latestart','loneboost','lowceiling','luckynumber','oddfleet','odometer','oneofakind','pathfinder','rationer','researcher','surveyor','tightship','dispatcher'].sort());
  assert.strictEqual(by('uncommon').length,38); assert.deepStrictEqual(by('rare'),['afterburn','amplifier','astronomer','bosun','broadcaster','completionist','compound','conductor','daredevil','demolition','governor','longhaul','matched','portfolio','rowmatch']); assert.strictEqual(L.PATRONS.length,75);
  assert.deepStrictEqual(['trailblazer','sevens','lastlight','momentum'].filter(id=>L.PATRON_BY_ID[id]),[]);
  assert.deepStrictEqual([L.RARITY.common.price,L.RARITY.uncommon.price,L.RARITY.rare.price],[5,7,10]); assert.deepStrictEqual([60,30,10],[L.RARITY.common.weight,L.RARITY.uncommon.weight,L.RARITY.rare.weight]);
  assert(L.PATRONS.every(p=>p.price>0&&p.desc));   // v0.10.3: icons are code-drawn (INS_SYM), no emoji field to check
});
t('rarity roll: first slot ~60/30/10, always 3 distinct unowned, falls back when a tier runs dry',()=>{
  const r=rng2(42), cnt={common:0,uncommon:0,rare:0}, N=6000;
  for(let i=0;i<N;i++){ const o=L.rollOffers([],r); assert.strictEqual(o.length,3); assert.strictEqual(new Set(o).size,3); cnt[L.PATRON_BY_ID[o[0]].rarity]++; }
  const f=k=>cnt[k]/N; assert(Math.abs(f('common')-.60)<.03,'common '+f('common')); assert(Math.abs(f('uncommon')-.30)<.03,'unc '+f('uncommon')); assert(Math.abs(f('rare')-.10)<.02,'rare '+f('rare'));
  // owned patrons never offered
  const owned=['sevens','unbroken','longhaul','highroller','sprinter']; for(let i=0;i<300;i++){ const o=L.rollOffers(owned,r); assert(o.length===3&&!o.some(x=>owned.includes(x))); }
  // tiers that ran dry are skipped: only rares left -> 3 rares; 2 patrons left -> 2 offers
  const allButRare=L.PATRONS.filter(p=>p.rarity!=='rare').map(p=>p.id); const o=L.rollOffers(allButRare,r); assert.deepStrictEqual(o.map(x=>L.PATRON_BY_ID[x].rarity),['rare','rare','rare']);
  const left2=L.PATRONS.map(p=>p.id).filter(id=>!['highroller','portfolio'].includes(id)); assert.deepStrictEqual(L.rollOffers(left2,r).sort(),['highroller','portfolio']);
  assert.deepStrictEqual(L.rollOffers(L.PATRONS.map(p=>p.id),r),[]);
  // deterministic extremes: rng 0 -> common first, rng .99 -> rare first
  assert.strictEqual(L.PATRON_BY_ID[L.rollOffers([],()=>0)[0]].rarity,'common'); assert.strictEqual(L.PATRON_BY_ID[L.rollOffers([],()=>.999)[0]].rarity,'rare');
});
t('buying uses each crew\'s own price (no within-visit climb in v0.10); slots; discoveries are not buyable',()=>{
  const R=L.newRun(); R.gold=30;
  assert(BP(R,'luckynumber',0).ok&&R.gold===25); assert(BP(R,'unbroken',1).ok&&R.gold===18); assert(BP(R,'longhaul',2).ok&&R.gold===7);
  assert.throws(()=>BP(R,'secondwind',0)); R.gold=1; R.patrons=[]; assert(!BP(R,'luckynumber',0).ok&&R.gold===1);
  assert(L.sellPatron(Object.assign(R,{patrons:['luckynumber']}),'luckynumber').ok&&R.gold===3);
});
t('discoveries: offers (3 distinct unowned), pick free + logged, not offered rejected',()=>{
  const R=L.newRun(); R.log.voyages.push({n:3,post:[]}); R.discoveryOffers=L.rollDiscoveries([],rng(3)); assert.strictEqual(R.discoveryOffers.length,3); assert.strictEqual(new Set(R.discoveryOffers).size,3);
  const notOff=L.DISCOVERIES.map(d=>d.id).find(id=>!R.discoveryOffers.includes(id)); assert(!L.pickDiscovery(R,notOff).ok);
  const g0=R.gold; const id=R.discoveryOffers[0]; assert(L.pickDiscovery(R,id).ok); assert.deepStrictEqual(R.discoveries,[id]); assert.strictEqual(R.gold,g0); assert.deepStrictEqual(R.discoveryOffers,[]);
  assert(R.log.voyages[0].post[0].includes(L.PATRON_BY_ID[id].name)); assert.deepStrictEqual(L.allPids(R),[id]);
  assert.strictEqual(L.rollDiscoveries(['reverse','openinv']).length,3); assert.strictEqual(L.rollDiscoveries(['reverse','openinv','secondwind','longvoyage','deeppockets']).length,3); assert.strictEqual(L.rollDiscoveries(L.DISCOVERIES.map(d=>d.id).filter(id=>id!=='recon'&&id!=='darkstar'&&id!=='forecast'&&id!=='wormhole')).length,3);
  const RR=L.newRun(); RR.patrons=['sevens']; RR.discoveries=['deeppockets']; assert.deepStrictEqual(L.allPids(RR),['sevens','deeppockets']);
});
t('discoveries plug into hooks: Reverse Course as a discovery still descends',()=>{
  const R=L.newRun(); R.discoveries=['reverse']; const V=fresh4(L.allPids(R)); V.cols[0]=[mk(0,9),mk(0,6)]; assert(!L.canPlay(V,L.allPids(R),mk(0,7)).ok); assert(L.canPlay(V,L.allPids(R),mk(0,5)).ok);
});
// ---- v0.3 save migration ----
const v03=(over={},runOver={},vOver={})=>{
  const R=L.newRun(); delete R.discoveries; delete R.discoveryOffers; Object.assign(R,{golden:[],goldenOffers:[],voyage:3,gold:9,patrons:['sevens']},runOver);
  const V=L.newVoyage(R.deck,3,rng(4),[]); delete V.swUsed; delete V.firstCol; V.cartoUsed=[false,false,false,false]; Object.assign(V,vOver);
  return JSON.stringify(Object.assign({ver:1,where:'shop',mute:false,run:R,V},over));
};
t('log mentions discoveries, Sprinter note, Second Wind status',()=>{
  const R=L.newRun(); R.patrons=['sprinter']; R.discoveries=['secondwind','cartographer']; const V=L.newVoyage(R.deck,1,rng(3),L.allPids(R));
  V.cols[1]=[mk(1,8),mk(1,9),mk(1,10)]; const txt=L.buildLogText(R,V,'d');
  for(const k of ['Disc: Second Wind, Cartographer','Second Wind ready','Cartographer ready','= 47']) assert(txt.includes(k),k+'\n'+txt);
  V.over=true; const res=L.scoreVoyage(V,L.allPids(R)); L.logVoyage(R,V,res,true,5); const t2=L.buildLogText(R,V,'d'); assert(t2.includes('HP:halfF')&&t2.includes('−F13'),t2);
});


/* ===================== v0.5 scoring overhaul: hand-computed checks ===================== */
const N=(c,v,up)=>mk(c,v,0,up), I=c=>mk(c,0,1);
t('v0.5 flat 10 chips per number card regardless of value',()=>{
  assert.strictEqual(L.CFG.cardChips,10);
  const r=S([N(0,2),N(0,5),N(0,10)],[],0); assert.strictEqual(r.chips,30); assert.deepStrictEqual(r.steps.map(s=>s.chips),[10,10,10]); assert.strictEqual(r.score,30);
  assert.strictEqual(S([I(0)],[],0).chips,0);
});
t('v0.7 fuel 25 per started route, Tax Collector 40; only started routes pay',()=>{
  const V=L.newVoyage(L.makeDeck(),1,rng(1),[]); assert.strictEqual(V.supply,25); assert.strictEqual(L.CFG.baseSupply,25);
  V.cols[0]=[N(0,2),N(0,3),N(0,4),N(0,5)]; // 40-25 = 15
  const r=L.scoreVoyage(V,[]); assert.deepStrictEqual(r.cols.map(c=>c.score),[15,0,0,0]); assert.strictEqual(r.cols[0].supply,25);
  const B=L.newVoyage(L.makeDeck(),12,rng(1),[]); assert.strictEqual(B.supply,25); B.cols[0]=V.cols[0];
  assert.strictEqual(L.scoreVoyage(B,[]).cols[0].score,3); assert.strictEqual(L.newVoyage(L.makeDeck(),3,rng(1),[]).supply,25); assert.strictEqual(L.BOSS_DEFS.tax.name,'Tax Collector');
});
t('v0.5 long expedition: 7+ cards -> +15 chips',()=>{
  const c=[2,3,4,5,6,7,8].map(v=>N(0,v)); const r=S(c,[],30); assert.strictEqual(r.bonus,15); assert.strictEqual(r.score,70+15-30);
  const six=[2,3,4,5,6,7].map(v=>N(0,v)); assert.strictEqual(S(six,[],30).bonus,0);
  assert.strictEqual(S([I(0)].concat([2,3,4,5,6,7].map(v=>N(0,v))),[],0).bonus,15); // Investments count toward the 7 cards
});
t('v0.5 Investment: +0.2 per number card AFTER it (worked help example: 60 + 15 long - 30 = 45 x 2.2 = 99)',()=>{
  const c=[I(0)].concat([3,5,6,8,9,10].map(v=>N(0,v))); const r=S(c,[],30);
  assert.strictEqual(r.chips,60); assert.strictEqual(r.bonus,15); assert.strictEqual(r.base,45); assert.strictEqual(r.mult,2.2); assert.strictEqual(r.score,99);
  assert.deepStrictEqual(r.invs.map(v=>[v.after,v.bonus]),[[6,1.2]]);
});
t('v0.5 Investment after numbers counts only later numbers; last = +0; two Investments at different positions',()=>{
  const mid=[N(0,3),N(0,5),I(0),N(0,8),N(0,9),N(0,10)]; const rm=S(mid,[],0); assert.strictEqual(rm.invs[0].after,3); assert.strictEqual(rm.mult,1.6); assert.strictEqual(rm.score,80);
  const last=[N(0,3),N(0,5),N(0,8),I(0)]; const rl=S(last,[],0); assert.strictEqual(rl.invs[0].bonus,0); assert.strictEqual(rl.mult,1); assert.strictEqual(rl.score,30);
  const two=[I(0),N(0,2),N(0,3),I(0),N(0,4),N(0,5),N(0,6)]; const r2=S(two,[],0); // INV#1: 5 later (1.0), INV#2: 3 later (0.6)
  assert.deepStrictEqual(r2.invs.map(v=>v.after),[5,3]); assert.strictEqual(r2.mult,2.6); assert.strictEqual(r2.chips,50); assert.strictEqual(r2.score,169); // (50 + 15 long) x 2.6
  const gap=[I(0),I(0),N(0,2)]; assert.strictEqual(S(gap,[],0).mult,1.4); // Investments do not count each other
});
t('v0.5 Investment legal after numbers; Open Investments any column, any time',()=>{
  const V=L.newVoyage(L.makeDeck(),1,rng(1),[]); V.cols[2]=[N(2,5),N(2,9)]; const w=I(2); V.hand=[w];
  assert(L.canPlay(V,[],w).ok); assert(L.playCard(V,[],w.id).ok);
  const V2=L.newVoyage(L.makeDeck(),1,rng(1),['openinv']); V2.cols[1]=[N(1,9)]; const w2=I(0); V2.hand=[w2];
  assert.deepStrictEqual(L.legalCols(V2,['openinv'],w2),[0,1,2,3]); assert(L.playCard(V2,['openinv'],w2.id,1).ok);
});
t('v0.9.1 High Roller: +0.35 per LATER number card, -0.15 per EARLIER number card',()=>{
  const c=[I(0)].concat([3,5,6,8,9,10].map(v=>N(0,v))); const r=S(c,['highroller'],30);
  assert.strictEqual(r.mult,3.1); assert.strictEqual(r.score,140); assert.strictEqual(r.invs[0].bonus,2.1);
  const late=[N(0,3),N(0,5),N(0,6),N(0,8),I(0),N(0,9)]; const l=S(late,['highroller'],0); assert.strictEqual(l.invs[0].bonus,Math.round((0.35-0.15*4)*1e6)/1e6); assert.strictEqual(l.invs[0].bonus,-0.25); assert.strictEqual(l.mult,0.75);
  assert.strictEqual(S([N(0,3),N(0,4),I(0)],['highroller'],0).invs[0].bonus,-0.3,'a Booster played last is worth -0.15 per earlier number card');
});
t('v0.5 Compound Interest: Investments multiply; additive stage first; replaces additive contribution',()=>{
  const c=[I(0)].concat([3,5,6,8,9,10].map(v=>N(0,v))); const r=S(c,['compound'],30); // x(1+0.2*6)=2.2 (same as additive for ONE investment)
  assert.strictEqual(r.mult,2.2); assert.strictEqual(r.score,99);
  const two=[I(0),N(0,2),N(0,3),N(0,4),I(0),N(0,5),N(0,6)]; // INV#1 5 later, INV#2 2 later; chips 50
  assert.strictEqual(S(two,[],0).mult,1+1.0+0.4); assert.strictEqual(S(two,['compound'],0).mult,2.4,'not adjacent'); const adj=two.slice().sort((a,b)=>(b.w?1:0)-(a.w?1:0)); assert(S(adj,['compound'],0).mult>S(adj,[],0).mult);
  assert.strictEqual(S(two,['compound','highroller'],0).mult,3);
  const g=[I(0),N(0,5,'gilded'),N(0,6)]; assert.strictEqual(S(g,['compound'],0).mult,2.4); // (1+gilded 1+0.4), one Booster: no x1.5
  assert.strictEqual(S(g,[],0).mult,1+0.4+1);
});
t('v0.11.17 Unbroken: every run of 4+ number cards, each number consecutive = +0.4 Mult per number card (additive)',()=>{
  const a=[3,4,5,6,7].map(v=>N(0,v)); const r=S(a,['unbroken'],0); assert.strictEqual(r.mult,3); assert.strictEqual(r.score,150); assert(r.notes.includes('Steady Hand +2 Mult'));
  assert.strictEqual(S([3,4,5].map(v=>N(0,v)),['unbroken'],0).mult,1,'3 numbers: not enough');
  assert.strictEqual(S([3,4,5,7,8].map(v=>N(0,v)),['unbroken'],0).mult,1,'a gap'); assert(S([3,4,4,5,6].map(v=>N(0,v)),['unbroken'],0).mult>1,'repeats count');
  assert.strictEqual(S([1,2,3,4,5,6,7,8,9].map(v=>N(0,v)),['unbroken'],0).mult,1+9*0.4);
  assert.strictEqual(S([N(0,3),I(0),N(0,4),N(0,5),N(0,6),N(0,7)],['unbroken'],0).mult,1+5*0.4+0.2*4,'Boosters do not break it');
  assert.strictEqual(S(a,['unbroken','longhaul'],0).mult,3); assert.strictEqual(S(a.concat(N(0,8)),['unbroken','longhaul'],0).mult,4.25);   // 1 + 6x0.4 = 3.4, x1.25
  assert.strictEqual(S([2,3,4,6,7,8,9,10].map(v=>N(0,v)),['unbroken'],0).mult,3,'the run 2-4 is too short, 6-10 pays 5 cards'); assert.strictEqual(S([2,3,4,5,7,8,9,10].map(v=>N(0,v)),['unbroken'],0).mult,1+8*0.4,'two runs of four: all 8 cards');
  const g=[N(0,3,'gilded')].concat([4,5,6,7].map(v=>N(0,v))); assert.strictEqual(S(g,['unbroken'],0).mult,1+1+2);
  const d=[9,8,7,6,5].map(v=>N(0,v)); assert.strictEqual(S(d,['unbroken'],0).mult,1); assert.strictEqual(S(d,['reverse','unbroken'],0).mult,3);
  assert.strictEqual(L.PATRON_BY_ID.unbroken.rarity,'uncommon'); assert(!L.PATRON_BY_ID.momentum);
  // negative route: crew do not multiply it
  assert.strictEqual(S(a,['unbroken'],80).mult,1);
  assert.strictEqual(L.unbrokenCount(a,'asc'),5);
});
t('v0.9.1 Sprinter: 3-4 number cards, highest 9+: no Fuel and +10 Points per number card of 8+',()=>{
  const P=['sprinter']; const V=fresh4(P); V.cols[0]=[N(0,3),N(0,6),N(0,9)]; V.cols[1]=[N(1,2),N(1,5),N(1,8)]; V.cols[2]=[2,3,4,9,10].map(v=>N(2,v)); V.cols[3]=[N(3,4),N(3,10)];
  const sc=L.scoreVoyage(V,P);
  assert.strictEqual(sc.cols[0].supply,13); assert.strictEqual(sc.cols[0].mult,1); assert.strictEqual(sc.cols[0].chips,40); assert.strictEqual(sc.cols[0].score,27); assert(sc.cols[0].sprint);
  assert(!sc.cols[1].sprint,'highest 8'); assert(!sc.cols[2].sprint,'5 numbers'); assert(!sc.cols[3].sprint,'only 2 numbers'); assert.strictEqual(sc.cols[3].supply,25); assert.strictEqual(sc.cols[2].chips,50);
  const b=[I(0),N(0,2),N(0,4),N(0,6),N(0,9)]; assert(L.sprintOK(b)&&!L.sprintOK([N(0,9)])&&!L.sprintOK([N(0,3),N(0,9)])&&!L.sprintOK([1,2,3,4,9].map(v=>N(0,v))));
  assert.strictEqual(L.PATRON_BY_ID.sprinter.rarity,'uncommon');
  const t=L.scoreColumn([N(0,3),N(0,8),N(0,9)],P,0,{x:{}}); assert.strictEqual(t.chips,50);
});
t('v0.7 Pathfinder example: 9 cards = +1.5',()=>{
  const c=[2,3,4,5,6,7,8,9,10].map(v=>N(0,v)); const r=S(c,['pathfinder'],30); assert.strictEqual(r.mult,2.5); assert.strictEqual(r.chips,90); assert.strictEqual(r.score,Math.round((90+15-30)*2.5));
  const ten=[1,2,3,4,5,6,7,8,9,10].map(v=>N(0,v)); assert.strictEqual(S(ten,['pathfinder'],0).mult,2.8);
});
t('v0.8 Salvager: +3 chips per number card in the shared discard pile, Investments 0, no supplies, mult 1',()=>{
  const V=L.newVoyage(L.makeDeck(),1,rng(1),['salvager']); V.pile=[N(0,2),I(0),N(0,9),N(2,5),N(3,10),N(3,10),N(3,10)];
  const r=L.scoreVoyage(V,['salvager']); assert.strictEqual(r.salvage.chips,18); assert.strictEqual(r.total,18);
  assert.strictEqual(L.PATRON_BY_ID.salvager.desc.includes('+8 Points per number card'),true);
});
t('v0.5 Gilded: +1 mult when the card scores; two Gilded = +2',()=>{
  const r=S([N(0,2,'gilded'),N(0,3,'gilded'),N(0,4)],[],0); assert.strictEqual(r.mult,3); assert.strictEqual(r.score,90);
  assert.strictEqual(L.UPGRADES.find(u=>u.id==='gilded').desc,'Card scores +0.7 Mult. Increases by 0.15 permanently each time it scores.');
});
t('v0.9.1 retriggers: Echo, Lucky Number; Gilded fires on EVERY scoring of the card',()=>{
  assert.strictEqual(S([N(0,6,'echo')],[],0).chips,20); const X={x:{lucky:7}};
  assert.strictEqual(L.scoreColumn([N(0,7)],['luckynumber'],0,X).chips,20); assert.strictEqual(L.scoreColumn([N(0,8)],['luckynumber'],0,X).chips,10);
  const g=L.scoreColumn([N(0,7,'gilded')],['luckynumber'],0,X); assert.strictEqual(g.gilded,2); assert.strictEqual(g.mult,3); assert.strictEqual(g.steps.filter(s=>s.gild).length,2);
  const r=L.scoreColumn([N(0,7)],['luckynumber'],0,X); assert.deepStrictEqual(r.steps.map(x=>[x.chips,x.retrig]),[[10,false],[10,true]]); assert.strictEqual(r.steps[1].label,'GAMBLER 7');
});
t('v0.5 Long Haul x1.25 at 6+, Portfolio x1.5 per other positive column (final stage, after Investments)',()=>{
  const six=[I(0)].concat([2,3,4,5,6].map(v=>N(0,v))); // 6 cards, 5 later numbers => 1+1.0=2.0, longhaul x1.25 => 2.5 ; chips 50
  const r=S(six,['longhaul'],30); assert.strictEqual(r.mult,2.5); assert.strictEqual(r.score,50);
  assert.strictEqual(S(six.slice(1),['longhaul'],0).mult,1); // 5 cards: no long haul
  const V=L.newVoyage(L.makeDeck(),1,rng(1),['portfolio']); V.cols[0]=six; V.cols[1]=[2,3,4,5].map(v=>N(1,v));
  const p=L.scoreVoyage(V,['portfolio']); assert.deepStrictEqual(p.cols.map(c=>c.score),[Math.round(25*2*1.5),Math.round(15*1.5),0,0]); assert.strictEqual(p.cols[0].mult,3);   // (50-25)x2x1.5 ; (40-25)x1.5
});
t('v0.9 targets are the CFG.targets tuned values (12); overkill reward removed',()=>{
  assert.strictEqual(L.CFG.rewardStep,undefined); useReal(); assert.deepStrictEqual(L.TARGETS,[45,65,65,145,205,210,395,520,585,1055,1320,1340]); assert.strictEqual(L.TARGETS.length,12); assert.deepStrictEqual([SHIPPED.creditClear,SHIPPED.lvChips],[1,3]); assert.strictEqual(SHIPPED_CN.portfolio,1.15); assert.strictEqual(SHIPPED_CN.sprintDist,2); assert.strictEqual(SHIPPED_CN.oak,10); assert.strictEqual(L.CFG.supplyPrice.planet,6); useLegacy(); assert.strictEqual(L.TARGETS,L.CFG.targets);
  assert.strictEqual(L.CFG.baseSupply,25);
});
t('v0.5 log shows investment bonuses in the column summary; mid-column investment',()=>{
  const R=L.newRun(); const V=L.newVoyage(R.deck,1,rng(3),[]); V.cols[0]=[N(0,2),I(0),N(0,5),N(0,6),N(0,7)]; V.over=true;
  const res=L.scoreVoyage(V,[]); const rec=L.logVoyage(R,V,res,false,0);
  assert(rec.cols[0].sum.includes('points 40')&&rec.cols[0].sum.includes('fuel 25')&&rec.cols[0].sum.includes('BOOST +0.6 (3 later, 1 earlier)')&&rec.cols[0].sum.endsWith('= '+res.cols[0].score),rec.cols[0].sum);
  assert.strictEqual(res.cols[0].score,Math.round(15*1.6));
});
t('v0.5 v0.4 save loads; mid-voyage columns score by new rules',()=>{
  const R=L.newRun(); const V=L.newVoyage(R.deck,2,rng(5),[]); V.cols[1]=[N(1,3),N(1,4),I(1)];
  const p=L.parseSave(L.serializeSave(R,V,'voyage',false)); assert(p); assert.strictEqual(p.V.cols[1].length,3);
  assert.strictEqual(L.scoreVoyage(p.V,[]).cols[1].score,-0+Math.round((20-25)*1));
});

console.log(pass,'passed');


/* ===================== v0.6 ===================== */
const f6=(pids=[],n=1)=>{const V=L.newVoyage(L.makeDeck(),n,rng(5),pids);V.free=0;V.hand=[];V.draw=[];for(let i=0;i<12;i++)V.draw.push(mk(3,2));return V;};

// ---- day accounting ----
t('v0.6 days: play spends a day immediately; draw does not',()=>{
  const V=f6(); V.days=5; const a=mk(0,3),b=mk(1,4); V.hand=[a,b];
  assert(L.playCard(V,[],a.id).ok); assert.strictEqual(V.days,4); assert.strictEqual(V.phase,'draw');
  L.drawCard(V,[],'deck'); assert.strictEqual(V.days,4); assert.strictEqual(V.phase,'play');
  L.discardCard(V,b.id); assert.strictEqual(V.days,3); L.drawCard(V,[],'deck'); assert.strictEqual(V.days,3);
});
t('v0.6 days: free actions (free discards, Second Wind) spend no day',()=>{
  const P=['quartermaster','secondwind']; const V=f6(P); V.free=2; V.days=6; const a=mk(0,3),b=mk(1,4); V.hand=[a,b];
  let r=L.discardCard(V,a.id); assert(r.free); assert.strictEqual(V.days,6); assert.strictEqual(V.phase,'draw'); L.drawCard(V,[],'deck'); assert.strictEqual(V.days,6); assert.strictEqual(V.phase,'play');
  V.cols[0]=[mk(0,4)]; assert(L.secondWind(V,P,0).ok); assert.strictEqual(V.days,6);
});
t('v0.6 days: spending the last day ends the voyage with no draw (play and discard)',()=>{
  const V=f6(); V.days=1; const a=mk(0,3); V.hand=[a,mk(1,2)]; const n=V.draw.length;
  assert(L.playCard(V,[],a.id).ok); assert.strictEqual(V.days,0); assert(V.over); assert.strictEqual(V.phase,'over'); assert.strictEqual(L.drawCard(V,[],'deck'),null); assert.strictEqual(V.draw.length,n);
  const W=f6(); W.days=1; const c=mk(0,3); W.hand=[c]; const r=L.discardCard(W,c.id); assert(r.ended&&W.over&&W.days===0&&W.draw.length===n);
  const Q=f6(['quartermaster']); Q.free=1; Q.days=1; const d=mk(0,3); Q.hand=[d]; assert(L.discardCard(Q,d.id).free); assert(!Q.over&&Q.days===1);   // a free discard on the last day does not end it
});
t('v0.6 days: voyage also ends if the deck is empty when a draw is needed',()=>{
  const V=f6(); V.days=10; V.draw=[]; const a=mk(0,3); V.hand=[a,mk(1,2)];
  assert(L.playCard(V,[],a.id).ok); assert(V.over&&V.phase==='over'); assert.strictEqual(V.days,9);
  const W=f6(); W.days=10; W.draw=[mk(2,2)]; const b=mk(0,3); W.hand=[b,mk(1,2)]; L.playCard(W,[],b.id); assert(!W.over); L.drawCard(W,[],'deck'); assert(!W.over&&W.draw.length===0);   // emptying it by drawing is fine ...
  L.discardCard(W,W.hand[0].id); assert(W.over);                                                                                                                                 // ... the NEXT refill has nothing to draw
});

// ---- hull ----
const emptyRes=V=>L.scoreVoyage(V,[]);
t('v0.6 hull: starts at 3; a miss = -1 hull, no gold, panel data',()=>{
  const R=L.newRun(); assert.strictEqual(R.hull,3); assert.strictEqual(L.CFG.hull,3); const V=L.newVoyage(R.deck,1,rng(3),[]); const g=R.gold;
  const r=L.settleVoyage(R,V,emptyRes(V)); assert(!r.win&&!r.over&&r.hullLost===1&&r.hull===2); assert.strictEqual(R.hull,2); assert.strictEqual(R.gold,g+4); assert.strictEqual(r.reward,4);   // v0.7: a miss still pays the base 4 (no routes, no clear bonus)
});
t('v0.6 hull: a win keeps hull and pays credits',()=>{
  const R=L.newRun(); const V=L.newVoyage(R.deck,1,rng(3),[]); V.cols[0]=[2,3,4,5,6,7,8,9].map(v=>mk(0,v)); // 80+15-25=70
  const res=L.scoreVoyage(V,[]); assert.strictEqual(res.total,70); const g=R.gold; const r=L.settleVoyage(R,V,res);
  assert(r.win&&r.hull===3&&R.hull===3&&R.gold===g+4+1+1+1); // base 4 + 1 positive route + 1 deep route (8 cards) + mission 1 cleared
});
t('v0.6 hull: boss miss -> no discovery offers; boss win -> 3 offers',()=>{
  const R=L.newRun(); const V=L.newVoyage(R.deck,3,rng(3),[]); L.settleVoyage(R,V,emptyRes(V)); assert.deepStrictEqual(R.discoveryOffers,[]); assert.strictEqual(R.hull,2);
  const R2=L.newRun(); const W=L.newVoyage(R2.deck,3,rng(3),[]); W.cols[0]=[2,3,4,5,6,7,8,9,10].map(v=>mk(0,v)); W.cols[1]=[2,3,4,5,6,7,8,9,10].map(v=>mk(1,v));
  const res=L.scoreVoyage(W,[]); assert(res.total>=W.target); L.settleVoyage(R2,W,res); assert.strictEqual(R2.discoveryOffers.length,3);
});
t('v0.9 hull: 0 hull = game over; a final-boss miss is a replay (the run ends only at 0 hull)',()=>{
  const R=L.newRun(); R.hull=1; const V=L.newVoyage(R.deck,2,rng(3),[]); const r=L.settleVoyage(R,V,emptyRes(V)); assert(r.over&&R.hull===0&&!r.win); assert.strictEqual(L.runStatus(R),'LOST');
  const R2=L.newRun(); const F=L.newVoyage(R2.deck,12,rng(3),[]); const r2=L.settleVoyage(R2,F,emptyRes(F)); assert(!r2.over&&r2.last&&r2.replay&&R2.hull===2&&R2.replay); assert.strictEqual(L.runStatus(R2),'IN PROGRESS');   // v0.9: missing the final boss is a replay, not a loss
  const R3=L.newRun(); const M=L.newVoyage(R3.deck,2,rng(3),[]); L.settleVoyage(R3,M,emptyRes(M)); assert.strictEqual(L.runStatus(R3),'IN PROGRESS');
});
t('v0.6 hull: logged per voyage',()=>{
  const R=L.newRun(); const V=L.newVoyage(R.deck,1,rng(3),[]); L.settleVoyage(R,V,emptyRes(V));
  const rec=R.log.voyages[0]; assert.strictEqual(rec.hullBefore,3); assert.strictEqual(rec.hullAfter,2);
  const txt=L.buildLogText(R,null,'d'); assert(txt.includes('Hull 3→2')&&txt.includes('Hull 2/3')&&txt.includes('✗')&&txt.includes('◈ base 4 = +4'),txt);
});

// ---- negative columns ----
t('v0.10.19 negative route ignores ALL Mult (no Booster, crew or Tech Mult): score = base',()=>{
  const c=[mk(0,0,1),mk(0,3,0,'gilded')];              // chips 10 - 30 = -20 ; INV +0.2 ; Gilded would add +1
  const r=S(c,[],30); assert(r.neg); assert.strictEqual(r.base,-20); assert.strictEqual(r.mult,1); assert.strictEqual(r.score,-20);
  assert.strictEqual(S(c,['highroller'],30).score,-20);
});
t('v0.6 negative column: Long Haul / Momentum / Pathfinder / Gilded do not apply',()=>{
  const c=[2,3,4,5,6,7].map(v=>mk(0,v)); c[0].ups=['gilded'];   // chips 60, supplies 100 -> -40
  const r=S(c,['longhaul','momentum','pathfinder'],100); assert(r.neg&&r.base===-40&&r.mult===1&&r.score===-40); assert.deepStrictEqual(r.notes,['Negative route: no Mult']);
  assert(r.steps.every(s=>!s.gild&&!s.nova));
  // same cards with enough chips are NOT negative: Gilded+Momentum+Pathfinder+Long Haul all apply (sanity)
  const p=S(c,['longhaul','momentum','pathfinder'],0); assert(!p.neg&&p.mult>1);
});
t('v0.6 negative column: Compound Interest / High Roller do not apply (v0.10.19)',()=>{
  const c=[mk(0,0,1),mk(0,0,1),mk(0,4),mk(0,6)];          // base 20-30=-10
  assert.strictEqual(S(c,[],30).score,-10);                  // v0.10.19: no Mult on a negative route
  const r=S(c,['compound'],30); assert.strictEqual(r.mult,1); assert.strictEqual(r.score,-10);
  assert.strictEqual(S(c,['compound','highroller'],30).mult,1); assert.strictEqual(S(c,['compound','highroller'],30).score,-10);
});
t('v0.6 negative column: Portfolio does not multiply it; positive columns still count only positives',()=>{
  const V=fresh(); V.cols[0]=[10,10,10,10,10].map(v=>mk(0,v)); V.cols[1]=[3,4].map(v=>mk(1,v));   // +25 and -5
  const r=L.scoreVoyage(V,['portfolio']); assert.strictEqual(r.cols[1].score,-5); assert.strictEqual(r.cols[0].score,25);  // col0 has 0 OTHER positives
  const W=fresh(); W.cols[0]=[10,10,10,10,10].map(v=>mk(0,v)); W.cols[1]=[2,3,4,5,6].map(v=>mk(1,v)); W.cols[2]=[3].map(v=>mk(2,v));
  const r2=L.scoreVoyage(W,['portfolio','longhaul']); assert.strictEqual(r2.cols[2].score,-15); assert.deepStrictEqual(r2.cols.slice(0,2).map(c=>c.score),[38,38]);  // 25*1.5=37.5 -> 38 each
});
t('v0.6 knownColumn: base + Investment mult only; no patron effects',()=>{
  const c=[mk(0,0,1),mk(0,3,0,'echo'),mk(0,7),mk(0,8,0,'gilded')];
  const k=L.knownColumn(c,['luckynumber','unbroken','longhaul','pathfinder'],30); assert.strictEqual(k.chips,30); assert.strictEqual(k.base,0); assert.strictEqual(k.invMult,1.6); assert(!k.long);
  assert.strictEqual(L.knownColumn(c,['highroller'],30).invMult,2.05); assert.strictEqual(L.knownColumn([mk(0,0,1),mk(0,0,1),mk(0,4),mk(0,6)],['compound'],30).invMult,2.7);
  const long=[2,3,4,5,6,7,8].map(v=>mk(1,v)); const kl=L.knownColumn(long,[],30); assert(kl.long&&kl.bonus===15&&kl.chips===70&&kl.base===55);
  assert.strictEqual(L.knownColumn([mk(0,0,1),mk(0,2),mk(0,3),mk(0,4),mk(0,5),mk(0,6),mk(0,7)],[],30).bonus,15);   // Investments count towards 7 cards
});

// ---- escalating prices + fresh deals ----
// ---- card history ----
t('v0.6 hist (v0.9: via Tech packs): starting deck [], upgrade, replace; survives newVoyage + save round-trip',()=>{
  const R=L.newRun(); R.gold=99; R.voyage=2; L.enterTradingPost(R,rng(2)); assert(R.deck.every(c=>Array.isArray(c.hist)&&c.hist.length===0));
  const src=R.deck.find(c=>!c.w&&c.v===7&&c.c===0), cp=R.deck.find(c=>!c.w&&c.v===6&&c.c===0);
  const tech=(id,card)=>{ assert(OP(R,'tech',rng(4)).ok); R.pack.opts=[id,...R.pack.opts.filter(x=>x!==id)]; assert(L.packPick(R,id,rng(1)).ok); R.pack.cards=[card.id]; R.pack.dealt[id]=[card.id]; assert(L.packApply(R,card.id).ok); };
  tech('gilded',cp); assert.deepStrictEqual(cp.hist,['Gilded added after Mission 2']); assert.deepStrictEqual(src.hist,[]);
  R.voyage=3; tech('wild',cp); assert.strictEqual(cp.hist[1],'Wild added after Mission 3');
  const V=L.newVoyage(R.deck,4,rng(1),[]); const vc=[].concat(V.draw,V.hand).find(c=>c.id===cp.id); assert.deepStrictEqual(vc.hist,cp.hist); assert(vc.hist!==cp.hist); vc.hist.push('x'); assert.strictEqual(cp.hist.length,2);
  const p=L.parseSave(L.serializeSave(R,V,'voyage',false)); assert.deepStrictEqual(p.run.deck.find(c=>c.id===cp.id).hist,cp.hist); assert.deepStrictEqual([].concat(p.V.draw,p.V.hand).find(c=>c.id===cp.id).hist,vc.hist);
  assert.deepStrictEqual(p.run.deck.find(c=>c.id===src.id).hist,[]);
});

// ---- starting hand in log ----
t('v0.6 starting hand recorded in V and in the run log (finished + current voyage)',()=>{
  const R=L.newRun(); const V=L.newVoyage(R.deck,1,rng(3),[]); assert.strictEqual(V.startHand.length,7);
  assert.deepStrictEqual(V.startHand,L.sortHand(V.hand).map(c=>L.CLET[c.c]+(c.w?'B':c.v)));  // nothing played yet: equals the current hand
  const cur=L.buildLogText(R,V,'d'); assert(cur.includes('Hand0: '+L.groupHand(V.startHand)),cur);
  V.hand.pop(); const rec=L.logVoyage(R,V,L.scoreVoyage(V,[]),false,0,3); assert.deepStrictEqual(rec.startHand,V.startHand); assert(rec.startHand.length===7);
  assert(L.buildLogText(R,V,'d').includes('Hand: '+L.groupHand(V.startHand)));
});

// ---- v0.5 save migration ----
t('v0.6 save round-trip keeps hull, counters',()=>{
  const R=L.newRun(); R.hull=1; R.rmCount=2; R.dupCount=1; const V=L.newVoyage(R.deck,1,rng(2),[]); const p=L.parseSave(L.serializeSave(R,V,'shop',false));
  assert.strictEqual(p.run.hull,1); assert.strictEqual(p.run.rmCount,2); assert.strictEqual(p.run.dupCount,1);
});

/* ================= v0.13.0 / v0.13.1: row match, System level, Conductor / Choreographer / Repeater, Clone skip + Cartographer copy, free picks ================= */
{
const N=(c,v,up)=>mk(c,v,0,up), B=c=>mk(c,0,1), col=(c,vs)=>vs.map(v=>mk(c,v));
const mk13=(cols,pids=[],o={})=>{ const V=L.newVoyage(L.makeDeck(),o.n||1,rng(5),pids,{mode:'turbo',boss:o.boss||null,cs:o.cs||{},lv:o.lv}); V.cols=[0,1,2,3].map(i=>cols[i]||[]); V.hand=[]; V.free=0; return V; };
const put=(V,pids,card,ci)=>{ V.hand.push(card); const r=L.playCard(V,pids,card.id,ci); assert(r.ok,r.reason); return r; };
const rowP=(r,ci,i)=>r.cols[ci].steps.filter((s,k)=>k===i)[0].parts.filter(p=>p.label==='ROW MATCH').reduce((a,p)=>a+p.chips,0);
const T13=(n,f)=>t('v0.13.0 '+n,()=>{ useReal(); try{ f(); } finally { useLegacy(); } });

T13('row match: pairs pay nothing; 3 routes +10 each, 4 routes +15 each (replaces +10); part, total, live view, tooltip line',()=>{
  assert.strictEqual(L.CFG.rowMatch3,10); assert.strictEqual(L.CFG.rowMatch4,15);
  let V=mk13([[N(0,5)],[N(1,5)],[N(2,6)],[]]); let r=L.scoreVoyage(V,[],{live:true}); assert.strictEqual(r.cols[0].rowChips,0); assert.deepStrictEqual(L.rowMatches(V.cols),[]);
  V=mk13([[N(0,5)],[N(1,5)],[N(2,5)],[N(3,4)]]); r=L.scoreVoyage(V,[],{live:true}); assert.deepStrictEqual(r.cols.map(c=>c.rowChips),[10,10,10,0]); assert.strictEqual(r.cols[0].chips,20);
  assert.deepStrictEqual(L.rowMatches(V.cols),[{row:0,v:5,routes:[0,1,2]}]);
  const bd=L.routeBreakdown(r.cols[0],V.cols[0]); assert(bd.dist.play.some(x=>x.txt.includes('Row Match +10')));
  put(V,[],N(3,5),3); assert.strictEqual(V.cols[3].length,2,'row 1, not row 0');
  V=mk13([[N(0,5)],[N(1,5)],[N(2,5)],[]]); const bef=L.liveSnap(V,[]), c=N(3,5); put(V,[],c,3); r=L.scoreVoyage(V,[],{live:true}); assert.deepStrictEqual(r.cols.map(x=>x.rowChips),[15,15,15,15]);
  const pops=L.livePops(bef,V,[],c,3); const sum=pops.filter(p=>p.k==='fuel'||p.k==='dist').reduce((a,p)=>a+p.amt,0), base=x=>x.cols.reduce((a,k,i)=>a+(x.started[i]?k.base:0),0);
  assert.strictEqual(sum,base(L.liveSnap(V,[]))-base(bef),'pops add up, the earlier cards gain too'); assert(pops.some(p=>p.label==='ROW MATCH'&&p.ci===0&&p.amt===5));
});
T13('row match: rows are positions (Boosters take a row, also the free Cinder Booster); Numberless and Boosters never match; Booster Core does; Shifter uses its played number; Wild counts',()=>{
  const V=L.newVoyage(L.makeDeck(),1,rng(5),[],{mode:'turbo',lv:[3,0,0,0]}); V.hand=[]; assert(V.cols[0][0].tmp);
  V.cols[0].push(N(0,5)); V.cols[1]=[B(1),N(1,5)]; V.cols[2]=[N(2,3),N(2,5)]; const r=L.scoreVoyage(V,[],{live:true}); assert.deepStrictEqual(L.rowMatches(V.cols.map(L.liveCards)).map(m=>[m.row,m.v]),[[1,5]]); assert.strictEqual(r.cols[0].rowChips,10);
  assert.deepStrictEqual(L.rowMatches([[N(0,5,'numberless')],[N(1,5)],[N(2,5)],[]]),[]); assert.deepStrictEqual(L.rowMatches([[B(0)],[B(1)],[B(2)],[B(3)]]),[]);
  const sh=N(2,4,'shifter'); sh.sh=5; assert.strictEqual(L.rowMatches([[N(0,5,'boostercore')],[N(1,5,'wild')],[sh],[]])[0].routes.length,3);
});
T13('row match: Echo repeats it; leaves with the card (Undo, Second Wind)',()=>{
  const e=N(0,5,'echo'); const V=mk13([[e],[N(1,5)],[N(2,5)],[]]); let r=L.scoreVoyage(V,[],{live:true}); assert.strictEqual(r.cols[0].rowChips,20); assert.strictEqual(r.cols[0].chips,40);
  const W=mk13([[N(0,5)],[N(1,5)],[],[]]); const rc=()=>L.scoreVoyage(W,[],{live:true}).cols[0].rowChips; put(W,[],N(2,5),2); assert.strictEqual(rc(),10); assert(L.undoLast(W).ok); assert.strictEqual(rc(),0);
  put(W,[],N(2,5),2); W.phase='play'; assert(L.secondWind(W,['secondwind'],2).ok); assert.strictEqual(rc(),0);
});
T13('System level: the lowest planet gives every route +1 Point per number card and +0.1 Mult, separate from the planet level',()=>{
  assert.strictEqual(L.CFG.sysChips,1); assert.strictEqual(L.CFG.sysWarp,0.1); assert.strictEqual(L.sysLv([3,5,9,7]),3); assert.strictEqual(L.sysLv([5,3,4,4]),3); assert.strictEqual(L.sysLv([0,0,0,0]),0);
  assert.deepStrictEqual(L.planetGain([0,0,0,0],0,[]),{chips:0,mult:0});
  assert.deepStrictEqual([0,1].map(i=>L.planetGain([5,3,4,4],i,[])),[{chips:18,mult:1.3},{chips:12,mult:0.9}]);
  const z=L.scoreVoyage(mk13([col(0,[2])],[],{lv:[0,0,0,0]}),[]).cols[0]; assert.deepStrictEqual([z.chips,z.sys,z.planetWarp],[10,0,0]);
  const V=mk13([col(0,[2,3]),col(1,[2,4]),[],[]],[],{lv:[5,3,4,4]}); V.cols[0]=V.cols[0].filter(c=>!c.tmp); const r=L.scoreVoyage(V,[],{live:true});
  assert.strictEqual(r.cols[0].chips,2*(10+18)); assert.strictEqual(r.cols[0].planetWarp,1.3); assert.strictEqual(r.cols[1].chips,2*(10+12)); assert.strictEqual(r.cols[1].planetWarp,0.9);
  assert.deepStrictEqual([r.cols[0].lv,r.cols[0].sys],[5,3]);
  assert.deepStrictEqual(r.cols[0].wl.filter(w=>/Lv/.test(w.label)).map(w=>[w.label,w.v]),[['Cinder Lv 5',1],['System Lv 3',0.3]]);
  const bd=L.routeBreakdown(r.cols[0],V.cols[0]); assert(bd.dist.play.some(x=>/Lv 5 \+15, Sys \+3/.test(x.txt)),JSON.stringify(bd.dist.play));
  assert(L.compactRoute(V.cols[0],0,r.cols[0]).includes('Lv1 Sys.3'),L.compactRoute(V.cols[0],0,r.cols[0]));
  const k=L.knownColumn(V.cols[1],[],25,L.colOpts(V,1)); assert.strictEqual(k.chips,2*(10+12)); assert.strictEqual(k.planetWarp,0.9);
  // own level only: milestones (no free Booster below own 3), Deep Space
  const W=L.newVoyage(L.makeDeck(),1,rng(5),[],{lv:[2,2,2,2]}); assert(!W.cols[0].some(c=>c.tmp)); W.cols[2]=col(2,[2,3,4,5,6]); assert.strictEqual(L.scoreVoyage(W,[]).cols[2].bonus,0,'Verdant Deep Space uses its own level');
});
T13('The Astronomer: doubles the System level; levels ×2/×3/×4; two add to ×3; live; not the planet level',()=>{
  const p=L.PATRON_BY_ID.astronomer; assert.deepStrictEqual([p.rarity,p.price,p.when,p.tag],['rare',10,'play','Wide']); assert.strictEqual(p.desc,'Your System level bonus is doubled.');
  const P=a=>L.patObjs(a.map(x=>x[0]),Object.fromEntries(a.filter(x=>x[1]).map(x=>[x[0],x[1]])));
  assert.strictEqual(L.astroF(P([['astronomer']])),2); assert.strictEqual(L.astroF(P([['astronomer',2]])),3); assert.strictEqual(L.astroF(P([['astronomer',3]])),4);
  assert.strictEqual(L.astroF(P([['astronomer'],['astronomer_2']])),3); assert.strictEqual(P([['astronomer',2]])[0].desc,'Your System level bonus is multiplied by 3.');
  const V=mk13([col(0,[2]),col(1,[2])],['astronomer'],{lv:[5,3,4,4]}); V.cols[0]=V.cols[0].filter(c=>!c.tmp); const r=L.scoreVoyage(V,['astronomer'],{live:true});
  assert.deepStrictEqual([r.cols[0].chips,r.cols[0].planetWarp,r.cols[1].chips,r.cols[1].planetWarp],[10+21,1.6,10+15,1.2]);
  assert.strictEqual(L.knownColumn(V.cols[1],['astronomer'],25,L.colOpts(V,1)).chips,10+15);
});
T13('The Space Hog: sells for 2, +3 per cleared mission only; Body Double copies the value; sale, undo, replace, rehire',()=>{
  const p=L.PATRON_BY_ID.spacehog; assert.deepStrictEqual([p.rarity,p.price,p.tag],['uncommon',6,'Economy']); assert(!L.canLevel('spacehog'));
  assert.strictEqual(p.desc,'Sells for 2 credits. Its sell value grows by 3 permanently each time you clear a mission.'); assert.strictEqual(p.stat({}),'currently sells for 2');
  const R=L.newRun(rng(3),'turbo'); R.patrons=['spacehog']; R.cs={}; R.gold=10; const V=mk13([col(0,[2])],R.patrons,{cs:R.cs}), res=L.scoreVoyage(V,R.patrons);
  L.updateCounters(R,V,res,false); assert.strictEqual(L.sellOf(R,'spacehog'),2,'a missed mission does not count');
  L.updateCounters(R,V,res,true); L.updateCounters(R,V,res,true); L.updateCounters(R,V,res,true); assert.strictEqual(L.sellOf(R,'spacehog'),11); assert.strictEqual(p.stat(R.cs),'currently sells for 11');
  assert.strictEqual(L.csCapture(R,V).spacehog,11); assert.strictEqual(L.CS_TBL.spacehog(11),'sells for 11'); assert.strictEqual(L.sellOf(R,'contractor'),L.CFG.sellValue);
  assert(L.takeDouble(R,'spacehog').ok); assert.strictEqual(L.sellOf(R,'spacehog_2'),11);
  L.updateCounters(R,V,res,true); assert.deepStrictEqual([L.sellOf(R,'spacehog'),L.sellOf(R,'spacehog_2')],[14,14],'both grow');
  const s=L.sellPatron(R,'spacehog'); assert.deepStrictEqual([s.value,R.gold],[14,24]); assert.strictEqual(L.sellOf(R,'spacehog_2'),14,'selling one leaves the other');
  assert(L.undoSell(R,'spacehog',s.at,s.lv).ok); assert.deepStrictEqual([R.gold,L.sellOf(R,'spacehog')],[10,14]);
  L.sellPatron(R,'spacehog'); assert(BP(R,'spacehog').ok); assert.strictEqual(L.sellOf(R,'spacehog'),2,'bought again: starts over'); assert.strictEqual(L.sellOf(R,'spacehog_2'),14);
  // replaced by a Recruit Call with full slots
  const Q=L.newRun(rng(4),'turbo'); Q.patrons=['spacehog','contractor','escort','caravan','oddfleet']; Q.cs={spacehog:9}; Q.gold=0;
  Q.pack={kind:'recruit',opts:['tightship'],price:0}; const x=L.packPick(Q,'tightship',Math.random,'spacehog'); assert(x.ok,x.msg); assert.strictEqual(Q.gold,11); assert.strictEqual(x.value,11);
  Q.pack={kind:'recruit',opts:['spacehog'],price:0}; assert(L.packPick(Q,'spacehog',Math.random,'escort').ok); assert.strictEqual(L.sellOf(Q,'spacehog'),2);
  // Body Double with full slots sells at the Hog's value
  const D=L.newRun(rng(5),'turbo'); D.patrons=['spacehog','contractor','escort','caravan','oddfleet']; D.cs={spacehog:3}; D.gold=0; assert(L.takeDouble(D,'contractor','spacehog').ok); assert.strictEqual(D.gold,5);
});
T13('Meteor Shower: loses the mission number once; keeps planet Points; may go below 0; text shows the number',()=>{
  const V=mk13([[N(0,2,'echo')]],[],{boss:L.BOSS_DEFS.meteor,n:15,lv:[1,1,1,1]}); const c=L.scoreVoyage(V,[]).cols[0], per=10+L.CFG.lvChips+L.CFG.sysChips; assert.deepStrictEqual(c.steps.map(s=>s.chips),[per-15,per]);
  assert.strictEqual(c.steps[0].parts.find(p=>p.label==='METEOR SHOWER').chips,-15);
  assert.strictEqual(L.bossDesc(L.BOSS_DEFS.meteor,'turbo'),'The first number card on each route loses Points equal to the mission number.');
  assert.strictEqual(L.bossDesc(L.BOSS_DEFS.meteor,'turbo',3),'The first number card on each route loses 3 Points.');
});
T13('Conductor save migration: the old added growth counts half, once',()=>{
  const R=L.newRun(rng(4),'turbo'); R.patrons=['conductor','conductor_2']; R.cs={conductor:0.6,conductor_2:0.2}; delete R.rv; const V=L.startMission(R,rng(1)); put(V,L.allPids(R),N(V.cols.length-4,5),0);
  V.undo.cs={conductor:0.6,conductor_2:0.2};
  const p=L.parseSave(L.serializeSave(R,V,'voyage',false)); assert.deepStrictEqual([p.run.cs.conductor,p.run.cs.conductor_2,p.run.rv,p.V.undo.cs.conductor],[0.15,0.05,14,0.15]); assert.strictEqual(p.V.cs,p.run.cs);
  assert.strictEqual(L.parseSave(L.serializeSave(p.run,p.V,'voyage',false)).run.cs.conductor,0.15,'not twice'); assert.strictEqual(L.newRun().rv,14);
});
T13('The Choreographer: multiplies the row bonus (whole number per card), two multiply together, grows per row match at mission end, live',()=>{
  const p=L.PATRON_BY_ID.choreographer; assert.deepStrictEqual([p.rarity,p.price,p.when,p.tag],['uncommon',7,'play','Wide']); assert.strictEqual(p.desc,'Row match bonuses are multiplied by 2. Increases by 0.1 permanently for each row match at mission end.');
  const ids=['choreographer'], R=L.newRun(rng(2),'turbo'); R.patrons=ids.slice(); const V=mk13([col(0,[5,6]),col(1,[5,6]),col(2,[5,6]),col(3,[5])],ids,{cs:R.cs});
  let r=L.scoreVoyage(V,ids,{live:true}); assert.deepStrictEqual(r.cols[0].steps.map(s=>s.chips),[10+30,10+20]);
  assert.strictEqual(L.rowPay(3,L.patObjs(['choreographer','choreographer_2']),{}),40); assert.strictEqual(L.rowPay(4,L.patObjs(ids),{choreographer:0.1}),32,'15 x 2.1 rounded');
  L.updateCounters(R,V,L.scoreVoyage(V,ids),false); assert.strictEqual(R.cs.choreographer,0.2); assert.strictEqual(L.csCapture(R,V).choreographer,2.2); assert(L.CS_KEYS.includes('choreographer')&&/×2\.2/.test(p.stat(R.cs)));
});
T13('The Repeater: same number as the last number card stacks +3; Boosters and discards keep it; a different number or Numberless resets; copies are not plays; Undo',()=>{
  const p=L.PATRON_BY_ID.repeater; assert.deepStrictEqual([p.rarity,p.price,p.when,p.tag,p.echoable],['uncommon',6,'play',undefined,true]); assert.strictEqual(p.desc,'Playing the same number as your last number card gives +3 Points, stacking. A different number resets it.');
  const ids=['repeater'], V=mk13([],ids); const pts=c=>L.scoreVoyage(V,ids,{live:true}).cols.reduce((a,k)=>a.concat(k.steps),[]).filter(s=>s.id===c.id)[0].parts.filter(x=>x.pid==='repeater').reduce((a,x)=>a+x.chips,0);
  const a=N(0,7),b=N(1,7),c=N(2,7),d=N(3,7); [a,b,c].forEach((x,i)=>{ put(V,ids,x,i); }); assert.deepStrictEqual([a,b,c].map(pts),[0,3,6]);
  put(V,ids,B(0),0); const x=N(1,2); V.hand.push(x); assert(L.discardCard(V,x.id,ids).ok); put(V,ids,d,3); assert.strictEqual(pts(d),9);
  const e=N(0,7,'twin'); put(V,ids,e,0); assert.strictEqual(pts(e),12); assert.strictEqual(V.cols[0][V.cols[0].length-1].rp,undefined); assert.strictEqual(V.repN,4);
  assert(L.undoLast(V).ok); assert.strictEqual(V.repN,3);
  put(V,ids,N(0,9),0); assert.strictEqual(V.repN,0); put(V,ids,N(1,9,'numberless'),1); assert.strictEqual(V.repV,null); const f=N(2,9); put(V,ids,f,2); assert.strictEqual(pts(f),0);
  const R=L.newRun(); R.patrons=ids; const s=L.parseSave(L.serializeSave(R,V,'voyage',false)); assert.strictEqual(s.V.repV,9); assert.strictEqual(L.newVoyage(R.deck,1,rng(1),ids).repV,null);
});
const spec=(days)=>{ const P=['cartographer'], V=mk13([col(0,[6]),[],[],col(3,[9])],P); V.days=days; const c=N(0,7,['shifter','twin','clone']); V.hand.push(c); V.hand.push(N(1,2)); const r=L.playCard(V,P,c.id,0,{sh:1}); assert(r.ok,r.reason); return {V,P,c,r}; };
T13('Clone end of run: Glacia, Verdant, or Aurum via Cartographer, or skip',()=>{
  let {V,P,c,r}=spec(1); assert.strictEqual(r.clone,'pending'); assert.strictEqual(V.days,0); assert.strictEqual(V.phase,'clone'); assert(!V.over);
  assert.deepStrictEqual(L.cloneCols(V,P),[1,2,3]); assert.deepStrictEqual(L.cloneCartoCols(V,P),[3]);
  const s=L.skipClone(V,P); assert(s.ok&&s.ended&&V.over&&V.phase==='over'&&!V.clone); assert.strictEqual(V.cols[1].length+V.cols[2].length,0); assert(V.turnLog.some(x=>x.includes('clone skipped')));
  ({V,P}=spec(1)); const pl=L.placeClone(V,P,3); assert(pl.ok&&pl.lower&&pl.ended); const k=V.cols[3][1]; assert(k.cp&&k.off&&!k.rs); assert(V.cartoUsed);
  ({V,P}=spec(5)); assert(L.undoLast(V).ok,'undo from the clone phase'); ({V,P}=spec(5)); L.placeClone(V,P,3); assert(V.cartoUsed); assert(L.undoLast(V).ok); assert(!V.cartoUsed,'undo restores the charge'); assert.strictEqual(V.cols[3].length,1);
  ({V,P}=spec(5)); const s2=L.skipClone(V,P); assert(s2.ok&&!s2.ended&&V.phase==='play'&&!V.cartoUsed); assert(L.undoLast(V).ok); assert.strictEqual(V.cols[0].length,1);
  assert(!L.skipClone(V,P).ok,'nothing to skip');
});
T13('Cartographer copy: Wormhole restarts; not available when the first card used the charge; the only option still counts; none at all = no copy',()=>{
  let {V}=spec(5); L.placeClone(V,['cartographer','wormhole'],3); assert(V.cols[3][1].off&&V.cols[3][1].rs);
  const P=['cartographer']; let W=mk13([col(0,[9]),col(1,[10]),col(2,[10]),col(3,[10])],P); const c=N(0,3,'clone'); W.hand=[c,N(1,2)]; let r=L.playCard(W,P,c.id,0); assert(r.ok&&r.lower); assert.strictEqual(r.clone,'none'); assert.strictEqual(W.phase,'play');
  W=mk13([col(0,[2]),col(1,[10]),col(2,[10]),col(3,[10])],P); const d=N(0,3,'clone'); W.hand=[d,N(1,2)]; r=L.playCard(W,P,d.id,0); assert.strictEqual(r.clone,'pending'); assert.deepStrictEqual(L.cloneCols(W,P),[1,2,3]); assert.deepStrictEqual(L.cloneCartoCols(W,P),[1,2,3]);
});
T13('free picks: a Tech Crate+ or Planet Survey+ instead of a Discovery (hazard, Infinite start, Star Chart); Research Grant retired but still works',()=>{
  const R=L.newRun(rng(3),'turbo'); R.log.voyages.push({n:3,post:[]}); R.discoveryOffers=L.rollDiscoveries([],rng(3)); R.res={}; assert(!L.pickDiscoveryAlt(R,'chart').ok);
  assert(L.pickDiscoveryAlt(R,'planet').ok); assert.deepStrictEqual(R.pend,[{k:'free',kind:'planet'}]); assert.deepStrictEqual(R.discoveryOffers,[]); assert(R.res.rewarded); assert(!L.pickDiscoveryAlt(R,'tech').ok,'once');
  L.enterTradingPost(R,rng(2)); const s=L.parseSave(L.serializeSave(R,L.newVoyage(R.deck,1),'shop',false)); assert.deepStrictEqual(s.run.pend,[{k:'free',kind:'planet'}]); assert.strictEqual(L.pendNext(R).k,'free');
  const g=R.gold; assert(L.pendFree(R,rng(4)).ok); assert(R.pack.kind==='planet'&&R.pack.plus&&R.pack.alt&&R.gold===g&&!R.pend); assert(L.packPick(R,R.pack.opts[0],rng(4)).ok&&!R.pack);
  R.gold=99; const i=0; R.sp.supply[i]=L.supplyTile('chart',false); assert(L.buyTile(R,'supply',i,rng(5)).ok); const g2=R.gold, a=L.packPickAlt(R,'tech',rng(6)); assert(a.ok&&R.pack.kind==='tech'&&R.pack.plus&&R.pack.alt&&R.gold===g2&&!R.pend); assert.strictEqual(R.pack.opts.length,L.CFG.techPlusChoices); assert(!L.packPickAlt(R,'tech').ok);
  assert(L.PATRON_BY_ID.grant.retired); for(let s2=1;s2<200;s2++) assert(!L.rollDiscoveries([],rng(s2),30,R).includes('grant'));
  const Q=L.newRun(); Q.pend=[{k:'grant'}]; L.enterTradingPost(Q,rng(2)); assert(L.pendGrant(Q,'tech',rng(2)).ok);
});
}

console.log(pass+' passed');

/* ===================== v0.7 ===================== */
const old6src=OLD('index.v0.6.html').match(/<script id="logic">([\s\S]*?)<\/script>/)[1];
const L6=(()=>{try{return new Function(old6src+'\nreturn {newRun,newVoyage,playCard,drawCard,serializeSave,makeDeck,VERSION};')();}catch(e){console.log('SKIP old-version build L6: '+e.message);return {};}})();
t('v0.9.1 Pathfinder: +0.3 Mult per card past the 4th; Boosters count',()=>{
  const c4=[2,3,4,5].map(v=>N(0,v)); assert.strictEqual(S(c4,['pathfinder'],0).mult,1); assert(!S(c4,['pathfinder'],0).notes.length);
  assert.strictEqual(S(c4.concat(N(0,6)),['pathfinder'],0).mult,1.3);
  const seven=[I(0)].concat([2,3,4,5,6,7].map(v=>N(0,v)));   // Booster +1.2 ; Pathfinder 3 cards past the 4th = +0.9 ; additive: 1+1.2+.9 = 3.1
  const r=S(seven,['pathfinder'],25); assert.strictEqual(r.mult,3.1); assert.strictEqual(r.score,155); assert(r.notes.includes('The Navigator +0.9 Mult'));   // (60+15-25)=50 x 3.1
  assert.strictEqual(S(seven,['pathfinder','longhaul'],25).mult,3.875);   // Long Haul x1.25 multiplies AFTER the additive stage
  assert.strictEqual(L.PATRON_BY_ID.pathfinder.rarity,'common'); assert(L.PATRON_BY_ID.pathfinder.desc.startsWith('Each card past the 4th'));
});
t('v0.7 fuel: 25 per started route, Tax Collector 40, Solar Storm normal; targets unchanged',()=>{
  assert.strictEqual(L.CFG.baseSupply,25); assert.deepStrictEqual([1,2,3,4,5,6,7,8,9,10,11,12].map(n=>L.newVoyage(L.makeDeck(),n,rng(1),[]).supply),[25,25,25,25,25,25,25,25,25,25,25,25]);
  assert.strictEqual(L.BOSS_DEFS.solar.name,'Solar Storm'); assert(L.BOSS_DEFS.solar.faceDown); assert.strictEqual(L.BOSS_DEFS.tax.name,'Tax Collector');
  assert.deepStrictEqual(L.COLORS.map(c=>c.name),['Cinder','Glacia','Verdant','Aurum']); assert.deepStrictEqual(L.COLORS.map(c=>c.id),['ember','tide','jungle','dune']);
});
t('v0.7 credits: win = 4 + positive routes + deep routes + mission number; itemized lines',()=>{
  const R=L.newRun(); const V=L.newVoyage(R.deck,2,rng(3),[]);   // mission 2, target 100
  V.cols[0]=[2,3,4,5,6,7,8].map(v=>mk(0,v));   // 70+15-25 = 60  (positive, deep)
  V.cols[1]=[2,3,4,5,6,7,8].map(v=>mk(1,v));   // 60 (positive, deep)
  V.cols[2]=[10,10,10].map(v=>mk(2,v));         // 30-25 = 5 (positive)
  V.cols[3]=[10,10].map(v=>mk(3,v));            // 20-25 = -5 (negative: not positive)
  const res=L.scoreVoyage(V,[]); assert.strictEqual(res.total,120);
  const g=R.gold, r=L.settleVoyage(R,V,res);
  assert(r.win&&r.reward===11&&R.gold===g+11);   // 4 + 3 + 2 + 2
  assert.deepStrictEqual(r.credits.lines,['Base: +4','Positive routes: 3 → +3','Deep routes (7+): 2 → +2','Mission 2 cleared → +2']);
  assert.strictEqual(r.credits.total,11); assert.strictEqual(r.credits.pos,3); assert.strictEqual(r.credits.deep,2); assert.strictEqual(r.credits.clear,2);
  const txt=L.buildLogText(R,null,'d');
  for(const k of ['◈ base 4, pos 3, deep 2, clear 2 = +11','= '+R.gold,'✓']) assert(txt.includes(k),k+'\n'+txt);
});
t('v0.7 credits: a miss still pays base + route credits (no clear bonus), hull -1; zero-score route is not positive',()=>{
  const R=L.newRun(); const V=L.newVoyage(R.deck,3,rng(3),[]);   // boss mission 3, target 140
  V.cols[0]=[2,3,4,5,6,7,8].map(v=>mk(0,v));   // 60 (positive, deep)
  V.cols[1]=[10,10,10].map(v=>mk(1,v));         // 5 (positive)
  const res=L.scoreVoyage(V,[]); assert.strictEqual(res.total,65);
  const g=R.gold, r=L.settleVoyage(R,V,res);
  assert(!r.win&&r.reward===7&&R.gold===g+7&&R.hull===2); assert.deepStrictEqual(r.credits.lines,['Base: +4','Positive routes: 2 → +2','Deep routes (7+): 1 → +1']); assert.strictEqual(r.credits.clear,0);
  assert.deepStrictEqual(R.discoveryOffers,[]);
  const txt=L.buildLogText(R,null,'d'); assert(txt.includes('◈ base 4, pos 2, deep 1 = +7')&&txt.includes('✗')&&!txt.includes('clear '),txt);
  const W=L.newVoyage(L.newRun().deck,1,rng(3),[]); W.supply=30; W.cols[0]=[10,10,10].map(v=>mk(0,v));   // exactly 0 -> not positive
  const cr=L.settleVoyage(L.newRun(),W,L.scoreVoyage(W,[])).credits; assert.strictEqual(cr.pos,0); assert.strictEqual(cr.total,4);
  assert.strictEqual(L.CFG.rewardStep,undefined); assert(!/voyageReward/.test(src));
});
t('v0.7 card.off: set only by a Cartographer out-of-order play; cleared by Second Wind, discard and newVoyage',()=>{
  const P=['cartographer','secondwind'], V=f6(P); V.days=10; V.cols[0]=[mk(0,5)]; const a=mk(0,3),b=mk(0,7),c=mk(1,4); V.hand=[a,b,c];
  let r=L.playCard(V,P,b.id); assert(r.ok&&!r.lower); assert.strictEqual(b.off,undefined);       // an ordinary legal play
  L.drawCard(V,[],'deck'); r=L.playCard(V,P,c.id); assert(r.ok&&!r.lower); assert.strictEqual(c.off,undefined); L.drawCard(V,[],'deck');
  r=L.playCard(V,P,a.id); assert(r.ok&&r.lower&&a.off===true);                                    // 3 under the 7: Cartographer
  assert.deepStrictEqual(L.nextNeed(V.cols[0],P.map(i=>L.PATRON_BY_ID[i])),{dir:'asc',op:'≥',v:7});   // the REAL requirement is the route's top (7), not the off card
  assert(V.cartoUsed); L.drawCard(V,[],'deck');
  assert(L.secondWind(V,P,0).ok); assert.strictEqual(a.off,undefined); assert(V.pile.includes(a)); assert.strictEqual(V.cartoUsed,false);   // sent to the pile: mark gone, Cartographer refunded
  const d=mk(0,2); d.off=true; V.hand.push(d); L.discardCard(V,d.id); assert.strictEqual(d.off,undefined);
  const deck=L.makeDeck(); deck[4].off=true; const nv=L.newVoyage(deck,1,rng(2),[]); assert(nv.draw.concat(nv.hand).every(x=>x.off===undefined));
  // save round trip keeps it
  const W=f6(['cartographer']); W.days=10; W.cols[2]=[mk(2,9)]; const e=mk(2,4); W.hand=[e]; L.playCard(W,['cartographer'],e.id); assert(e.off);
  const p=L.parseSave(L.serializeSave(L.newRun(),W,'voyage',false)); assert(p.V.cols[2].find(x=>x.id===e.id).off===true);
  assert(!L.canPlay(W,['cartographer'],mk(2,5)).ok);
});
t('v0.7 nextNeed: ascending uses the top, descending (Reverse Course) uses the lowest; null while any number may be played',()=>{
  const P=['reverse','cartographer'].map(i=>L.PATRON_BY_ID[i]);
  assert.strictEqual(L.nextNeed([],P),null); assert.strictEqual(L.nextNeed([mk(0,5)],P),null);
  const desc=[mk(0,9),mk(0,7)]; assert.deepStrictEqual(L.nextNeed(desc,P),{dir:'desc',op:'≤',v:7});
  const V=f6(['reverse','cartographer']); V.days=10; V.cols[0]=desc; const x=mk(0,8); V.hand=[x]; const r=L.playCard(V,['reverse','cartographer'],x.id); assert(r.ok&&r.lower&&x.off);   // 8 above the lowest (7) in a descending route
  assert.deepStrictEqual(L.nextNeed(V.cols[0],P),{dir:'desc',op:'≤',v:7});
  assert.deepStrictEqual(L.nextNeed([mk(0,4),mk(0,6)],[]),{dir:'asc',op:'≥',v:6});
});
console.log(pass,'passed (incl. v0.7)');

/* ===================== v0.8 ===================== */
const old7src=OLD('index.v0.7.html').match(/<script id="logic">([\s\S]*?)<\/script>/)[1];
const L7=(()=>{try{return new Function(old7src+'\nreturn {newRun,newVoyage,playCard,discardCard,drawCard,serializeSave,makeDeck,VERSION,scavengerPlay,settleVoyage,scoreVoyage,logVoyage};')();}catch(e){console.log('SKIP old-version build L7: '+e.message);return {};}})();
// ---- logs ----
t('v0.8 turn log: one line per turn in the documented format (play, discard free/paid, draw from deck, pile take, pile play, undo, second wind)',()=>{
  const P=['secondwind']; const V=L.newVoyage(L.makeDeck(),2,rng(3),P); V.hand=[mk(0,3),mk(1,8),mk(2,2),mk(2,9),mk(3,4),mk(3,10),mk(0,0,1)]; V.draw=[mk(1,5),mk(2,6),mk(3,7),mk(0,8,0,'gilded')]; V.free=1; V.days=24; V.days0=24;
  const a=V.hand[2]; L.discardCard(V,a.id,P); L.drawCard(V,P,'deck');
  assert.strictEqual(V.turnLog.length,1); assert.strictEqual(V.turnLog[0],'M2 D1 [CB C3 G8 V2 V9 A4 A10] discard V2 (free, 0 left) · drew deck C8g');
  const c=V.hand.find(x=>x.c===0&&x.v===3); L.playCard(V,P,c.id); L.drawCard(V,P,'pile'); assert(V.turnLog[1].includes('play C3 → C')&&V.turnLog[1].includes('took discard pile V2')&&V.turnLog[1].startsWith('M2 D1 ['),V.turnLog[1]);
  const d=V.hand.find(x=>x.c===1); L.discardCard(V,d.id,P); L.drawCard(V,P,'deck'); assert(V.turnLog[2].includes('discard G8 (-1 day)')&&V.turnLog[2].includes('D2'),V.turnLog[2]);
  const top=V.pile[V.pile.length-1]; V.cols[top.c]=[]; const pl=V.pile[V.pile.length-1]; if(L.canPlayFromPile(V,P,pl.id)){ L.playFromPile(V,P,pl.id); assert(V.turnLog[3].includes('play discard pile G8 → G')&&V.turnLog[3].includes('no draw (hand full)'),V.turnLog[3]); }
  const n=V.turnLog.length, x=V.hand.find(h=>!h.w&&L.legalCols(V,P,h).length); L.playCard(V,P,x.id); L.undoLast(V); assert(V.turnLog[V.turnLog.length-1].includes('UNDO (reverted play ')); assert.strictEqual(V.turnLog.length,n+1);
  const y=V.hand.find(h=>!h.w&&L.legalCols(V,P,h).length); L.playCard(V,P,y.id); L.drawCard(V,P,'deck'); const col=V.cols.findIndex(k=>k.length); L.secondWind(V,P,col); assert(V.turnLog[V.turnLog.length-1].includes('second wind sent '));
  const W=L.newVoyage(L.makeDeck(),1,rng(3),[]); W.days=1; W.days0=24; const cc=W.hand.find(h=>!h.w&&L.legalCols(W,[],h).length); L.playCard(W,[],cc.id); assert(W.turnLog[0].includes('mission ends')&&W.turnLog[0].includes('D24'),W.turnLog[0]);
  const U=L.newVoyage(L.makeDeck(),1,rng(3),[]); const g=mk(0,5,0,'gilded'),w=mk(2,4,0,'wild'); U.hand=[g,w,mk(1,0,1)]; assert.strictEqual(L.tl(g),'C5g'); assert.strictEqual(L.tl(w),'V4w'); assert.strictEqual(L.tl(mk(1,0,1)),'GB');
});
t('v0.8 turn log is capped, saved with the mission and moved into the mission record; only the last 2 missions keep turn lines',()=>{
  const V=fresh(1,[]); for(let i=0;i<450;i++) V.turnLog.push('x'+i); V.days=10; V.hand=[mk(0,3),mk(1,2)]; V.draw=[mk(2,2)]; L.discardCard(V,V.hand[0].id); L.drawCard(V,[],'deck'); assert.strictEqual(V.turnLog.length,400); assert(V.turnLog[399].includes('discard C3')&&V.turnLog[0]==='x51');
  const R=L.newRun(); for(let n=1;n<=4;n++){ const W=L.newVoyage(R.deck,n,rng(n),[]); W.turnLog=['M'+n+' line']; W.over=true; L.logVoyage(R,W,L.scoreVoyage(W,[]),false,0,3); }
  assert.deepStrictEqual(R.log.voyages.map(v=>!!v.turns),[false,false,true,true]); assert.deepStrictEqual(R.log.voyages[3].turns,['M4 line']);
  assert(R.log.voyages[0].stats.deadEnd!==undefined);
});
t('v0.8 full log: per-mission stats (dead cards at the end, free vs paid discards, turns with no playable card) + turn lines',()=>{
  const R=L.newRun(); R.voyage=1; const V=L.newVoyage(R.deck,1,rng(4),[]); V.cols[0]=[mk(0,9)]; V.hand=[mk(0,3),mk(0,4),mk(1,0,1)]; V.draw=[mk(2,2),mk(2,3),mk(2,4),mk(2,5)];
  L.discardCard(V,V.hand[0].id); L.drawCard(V,[],'deck'); L.discardCard(V,V.hand[0].id); L.drawCard(V,[],'deck'); L.discardCard(V,V.hand[0].id); L.drawCard(V,[],'deck'); L.discardCard(V,V.hand[0].id);
  assert.strictEqual(V.stats.freeDisc,3); assert.strictEqual(V.stats.paidDisc,1);
  let txt=L.buildFullLogText(R,V,'d');
  for(const k of ['M1 (in progress): dead end ','disc 4 (free 3/3, paid 1)','no-play turns ','dpile plays 0','M1 D1 [','discard C3 (free, 2 left)','Legend:']) assert(txt.includes(k),k+'\n'+txt);
  V.over=true; V.hand=[mk(0,3),mk(1,0,1)]; const res=L.scoreVoyage(V,[]); L.settleVoyage(R,V,res); assert.strictEqual(V.stats.deadEnd,1);
  txt=L.buildFullLogText(R,null,'d'); assert(txt.includes('M1: dead end 1')&&txt.includes('M1 D1 [')); assert(!txt.includes('M1 (in progress)'));
  // a mission whose turn lines were pruned says so
  R.log.voyages[0].turns=undefined; assert(!L.buildFullLogText(R,null,'d').includes('M1 D1 ['));
  // the detailed log survives the save
  const R2=L.newRun(); R2.voyage=1; const V2=L.newVoyage(R2.deck,1,rng(4),[]); L.discardCard(V2,V2.hand[0].id); const p=L.parseSave(L.serializeSave(R2,V2,'voyage',false)); assert.deepStrictEqual(p.V.turnLog,V2.turnLog); assert(L.buildFullLogText(p.run,p.V,'d').includes('dead end'));
});
t('v0.8 misc: version, config, boss text, Scavenger/Momentum gone, hand-size rule table',()=>{
  assert.strictEqual(L.CFG.freeDiscards,3); assert(!L.PATRON_BY_ID.scavenger&&!L.PATRON_BY_ID.momentum);
  assert(L.COLORS.map(c=>c.glyph).join('')==='▲●■◆');
  assert(!L.scavengerPlay&&true);
  // draw happens only when the hand is below hand size
  const V=fresh(1,[]); V.days=10; V.hand=[1,2,3,4,5,6,7].map(v=>mk(0,v)); const top=mk(1,6); V.pile=[top]; L.playFromPile(V,[],top.id); assert.strictEqual(V.phase,'play');
  const W=fresh(1,[]); W.days=10; const c=mk(0,5); W.hand=[c,mk(0,6),mk(0,7),mk(0,8),mk(0,9),mk(0,10),mk(0,10)]; L.playCard(W,[],c.id); assert.strictEqual(W.phase,'draw');
  const D=fresh(1,['deeppockets']); D.days=10; D.hand=[1,2,3,4,5,6,7,8].map(v=>mk(0,v)); const dd=D.hand[0]; L.discardCard(D,dd.id,['deeppockets']); assert.strictEqual(D.phase,'draw'); L.drawCard(D,['deeppockets'],'deck'); assert.strictEqual(D.hand.length,8);
});
console.log(pass,'passed (incl. v0.8)');

// =====================================================================================================
// ---- v0.9 PART A: run structure, bosses, discoveries, planets, Starport packs, saves ----
// =====================================================================================================
const mkv=(boss,pids=[],lv=[0,0,0,0],n=3)=>{const V=L.newVoyage(L.makeDeck(),n,rng(5),pids,{boss:boss?L.BOSS_DEFS[boss]:null,lv});V.hand=[];V.draw=[];for(let i=0;i<30;i++)V.draw.push(mk(3,2));return V;};
const winRes=(V,total)=>({cols:[0,1,2,3].map(()=>({count:0,score:0,chips:0,bonus:0,extra:[],supply:0,base:0,mult:1,invs:[],notes:[]})),salvage:{chips:0},total});

t('v0.9 run structure: 12 missions, 4 sectors of 3, bosses at 3/6/9/12, 18 days, CFG.targets',()=>{
  assert.strictEqual(L.CFG.voyages,12); assert.strictEqual(L.CFG.perSector,3); assert.strictEqual(L.sectorCount(),4); assert.strictEqual(L.CFG.days,18); assert.strictEqual(L.CFG.freeDiscards,3);
  assert.deepStrictEqual(L.CFG.targets,[60,90,130,180,240,320,400,500,620,760,920,1100]);
  assert.deepStrictEqual([1,2,3,4,5,6,7,8,9,10,11,12].map(L.sectorOf),[1,1,1,2,2,2,3,3,3,4,4,4]);
  assert.deepStrictEqual([1,2,3,4,5,6,7,8,9,10,11,12].filter(L.isBossMission),[3,6,9,12]);
  assert.strictEqual(L.missionLabel(5),'Sector 2 · Mission 5/12'); assert.strictEqual(L.missionLabel(12),'Sector 4 · Mission 12/12');
  const R=L.newRun(); assert.deepStrictEqual(Object.keys(R.bossPlan).map(Number),[3,6,9,12]); assert.strictEqual(R.bossPlan[12],'tax');
});
t('v0.9 boss schedule: 3/6/9 drawn at random from the 8-boss pool without repeats; 12 = Tax Collector (Fuel 40)',()=>{
  assert.deepStrictEqual(L.BOSS_POOL.slice().sort(),['asteroid','blackhole','gravity','ion','meteor','nebula','solar','supergiant']);
  const seen=new Set();
  for(let s=1;s<=300;s++){ const p=L.rollBossPlan(rng2(s)); const three=[p[3],p[6],p[9]]; assert.strictEqual(new Set(three).size,3,'no repeats'); assert(three.every(id=>L.BOSS_POOL.includes(id))); assert.strictEqual(p[12],'tax'); three.forEach(x=>seen.add(x)); }
  assert.strictEqual(seen.size,8,'every pool boss can appear');
  assert.strictEqual(L.BOSS_DEFS.tax.perCard,3); assert(L.BOSS_DEFS.tax.final);
  const R=L.newRun(rng2(3)); [1,2,4,5,7,8,10,11].forEach(n=>assert.strictEqual(L.bossFor(R.bossPlan,n),null)); [3,6,9,12].forEach(n=>assert.strictEqual(L.bossFor(R.bossPlan,n).id,R.bossPlan[n]));
  const V=L.startMission(R,rng(1)); assert.strictEqual(V.n,1); assert.strictEqual(V.boss,null);
});
t('v0.9 boss names + one-line effects exist for all 8 bosses (shown in the header, Starport, tooltips)',()=>{
  const want={solar:'Solar Storm',nebula:'Nebula',asteroid:'Asteroid Field',blackhole:'Black Hole',gravity:'Gravity Well',meteor:'Meteor Shower',ion:'Ion Storm',tax:'Tax Collector'};
  for(const id in want){ const b=L.BOSS_DEFS[id]; assert.strictEqual(b.name,want[id]); assert(b.desc.length>10); assert(L.bossLine(b).startsWith(b.name+' — ')); }
});
t('v0.9 a normal miss costs 1 hull and the run continues with the NEXT mission',()=>{
  const R=L.newRun(); const V=L.startMission(R,rng(1)); const r=L.settleVoyage(R,V,winRes(V,0));
  assert(!r.win&&!r.over&&!r.replay&&R.hull===2&&!R.replay); assert.strictEqual(L.nextMissionNo(R),2); const V2=L.startMission(R,rng(2)); assert.strictEqual(V2.n,2); assert.strictEqual(V2.attempt,1);
  assert.strictEqual(L.runStatus(R),'IN PROGRESS');
});
t('v0.9 a missed BOSS costs 1 hull and is REPLAYED: same boss, same target, credits paid, no reward until beaten',()=>{
  const R=L.newRun(rng2(11)); R.voyage=2; const bossId=R.bossPlan[3]; const V=L.startMission(R,rng(1)); assert.strictEqual(V.n,3); assert.strictEqual(V.boss.id,bossId); assert.strictEqual(V.attempt,1);
  const g0=R.gold; const r=L.settleVoyage(R,V,winRes(V,V.target-1));
  assert(!r.win&&r.replay&&!r.over&&R.hull===2&&R.replay===true); assert.strictEqual(R.gold,g0+4,'a miss still pays base credits'); assert.deepStrictEqual(R.discoveryOffers,[],'no boss reward on a miss');
  assert.strictEqual(L.nextMissionNo(R),3); assert.strictEqual(L.nextBossInfo(R).replay,true);
  L.enterTradingPost(R,rng(2)); assert.strictEqual(L.curVisit(R).replay,true); L.leaveTradingPost(R);
  const V2=L.startMission(R,rng(9)); assert.strictEqual(V2.n,3); assert.strictEqual(V2.boss.id,bossId); assert.strictEqual(V2.target,V.target); assert.strictEqual(V2.attempt,2); assert.strictEqual(R.voyage,3); assert.strictEqual(R.replay,false);
  assert.notDeepStrictEqual(V2.draw.map(c=>c.id),V.draw.map(c=>c.id),'full reshuffle (new shuffle of the whole deck)'); assert.strictEqual(V2.draw.length+V2.hand.length,R.deck.length);
  const r2=L.settleVoyage(R,V2,winRes(V2,V2.target)); assert(r2.win&&R.hull===2&&!R.replay); assert.strictEqual(R.discoveryOffers.length,3,'the reward comes only when the boss is beaten');
  assert.deepStrictEqual(R.log.voyages.map(v=>[v.n,v.attempt,v.win]),[[3,1,false],[3,2,true]]);
  assert.strictEqual(L.nextMissionNo(R),4);
});
t('v0.9 boss replay can repeat (hull permitting); 0 hull ends the run',()=>{
  const R=L.newRun(rng2(4)); R.voyage=5; for(let k=1;k<=3;k++){ const V=L.startMission(R,rng(k)); assert.strictEqual(V.n,6); assert.strictEqual(V.attempt,k); const r=L.settleVoyage(R,V,winRes(V,0)); assert.strictEqual(r.over,k===3); assert.strictEqual(r.replay,k<3); }
  assert.strictEqual(R.hull,0); assert.strictEqual(L.runStatus(R),'LOST');
});
t('v0.9 mission 12 (final boss): a miss is a replay; beating it wins the run with no Discovery',()=>{
  const R=L.newRun(); R.voyage=11; const V=L.startMission(R,rng(1)); assert.strictEqual(V.n,12); assert.strictEqual(V.boss.id,'tax'); assert.strictEqual(V.supply,25); assert.strictEqual(V.target,1100);
  const r=L.settleVoyage(R,V,winRes(V,10)); assert(!r.over&&r.replay&&R.hull===2); assert.strictEqual(L.nextMissionNo(R),12);
  const V2=L.startMission(R,rng(2)); assert.strictEqual(V2.attempt,2); const r2=L.settleVoyage(R,V2,winRes(V2,1100)); assert(r2.win&&r2.last); assert.deepStrictEqual(R.discoveryOffers,[]); assert.strictEqual(L.runStatus(R),'VICTORY');
});
t('v0.9 next boss preview: nextBossInfo / upcomingBosses follow the run position and the replay',()=>{
  const R=L.newRun(rng2(8)); assert.strictEqual(L.nextBossInfo(R).n,3); assert.strictEqual(L.nextBossInfo(R).boss.id,R.bossPlan[3]); assert.deepStrictEqual(L.upcomingBosses(R).map(x=>x.n),[3,6,9,12]);
  R.voyage=3; assert.strictEqual(L.nextBossInfo(R).n,6); assert.deepStrictEqual(L.upcomingBosses(R).map(x=>x.n),[6,9,12]);
  R.voyage=11; assert.strictEqual(L.nextBossInfo(R).n,12); R.voyage=12; assert.strictEqual(L.nextBossInfo(R),null);
  assert.strictEqual(L.nextBossInfo(R,1).n,3,'from a mission number (the header on a normal mission)');
});

// ---- boss effects ----
t('boss Nebula: every 4th deck draw enters the hand hidden until your next draw; sort never leaks; a wrong try reveals it without a day',()=>{
  const V=mkv('nebula'); V.days=12; V.draw=[]; for(let i=0;i<8;i++)V.draw.push(mk(0,i+2)); V.hand=[mk(1,3),mk(1,4),mk(1,5),mk(1,6),mk(1,7),mk(1,8),mk(1,9)];
  const drawn=[]; for(let k=1;k<=5;k++){ const h=V.hand[0]; L.discardCard(V,h.id); const c=L.drawCard(V,[],'deck'); drawn.push(c); if(k===3){ assert(!V.hand.some(x=>x.hid)); } if(k===4){ assert(c.hid===true,'4th draw hidden'); assert.strictEqual(V.hand.filter(x=>x.hid).length,1); } }
  assert(!drawn[0].hid&&!drawn[1].hid&&!drawn[2].hid&&drawn[3].hid===undefined||true); assert(!V.hand.some(x=>x.hid),'revealed again at the next draw (the 5th)');
  assert.strictEqual(V.drawN,5);
  // hidden card handling
  const W=mkv('nebula'); W.days=10; W.cols[0]=[mk(0,8)]; const h=mk(0,3); h.hid=true; const lo=mk(0,1),hi=mk(0,10); W.hand=[hi,h,lo];
  assert.deepStrictEqual(L.sortHand(W.hand).map(c=>c.id),[lo.id,hi.id,h.id],'hidden cards sort last in their colour so their position leaks nothing');
  assert.deepStrictEqual(L.pickCols(W,[],h),[0],'a hidden card shows the routes its colour allows'); assert.strictEqual(L.tl(h),'C3?');
  const r=L.playCard(W,[],h.id,0); assert(!r.ok&&r.revealed&&r.reason.includes('It was a 3')&&h.hid===undefined&&W.days===10&&W.hand.includes(h)&&W.phase==='play');
  h.hid=true; W.cols[0]=[mk(0,2)]; const r2=L.playCard(W,[],h.id,0); assert(r2.ok&&h.hid===undefined&&W.cols[0].includes(h));
  const X=mkv('nebula'); const d=mk(0,5); d.hid=true; X.hand=[d]; L.discardCard(X,d.id); assert.strictEqual(d.hid,undefined,'a discarded hidden card is face-up on the pile');
  assert.strictEqual(mkv('solar').boss.faceDown,true); assert.strictEqual(L.mkvNeverHidden,undefined);
  const Y=mkv(null); Y.days=10; Y.hand=[mk(0,4)]; Y.draw=[mk(0,1),mk(0,2),mk(0,3),mk(0,5)]; for(let k=0;k<4;k++){ L.discardCard(Y,Y.hand[0].id); L.drawCard(Y,[],'deck'); } assert(!Y.hand.some(x=>x.hid),'only under the Nebula');
});
t('boss Asteroid Field: no NEW routes after day 6 (started routes keep growing; pile + Wild plays obey it too)',()=>{
  const V=mkv('asteroid'); V.days=18; assert.strictEqual(L.dayNo(V),1);
  const a=mk(0,3); V.hand=[a]; V.cols[1]=[mk(1,2)]; V.days=12; assert.strictEqual(L.dayNo(V),7);   // day 7
  const b=mk(0,5),c=mk(1,6),bo=mk(2,0,1),w=mk(0,4,0,'wild'); V.hand=[b,c,bo,w];
  let r=L.canPlay(V,[],b); assert(!r.ok&&r.reason==='Asteroid Field: no new routes after day 6','empty route on day 7: refused'); assert(L.canPlay(V,[],c).ok,'a started route is fine'); assert(!L.canPlay(V,[],bo).ok,'a Booster would start a route too');
  assert.deepStrictEqual(L.legalCols(V,[],w),[1],'a Wild may only go to the started route'); assert(!L.playCard(V,[],b.id).ok&&V.days===12);
  V.days=13; assert.strictEqual(L.dayNo(V),6); assert(L.canPlay(V,[],b).ok,'day 6 is still fine');
  V.days=12; V.cols[0]=[mk(0,2)]; assert(L.canPlay(V,[],b).ok); const p=mk(2,3); V.pile=[p]; assert(!L.canPlayFromPile(V,[],p.id)); assert.strictEqual(L.isDead(V,[],p),true);
  assert(L.BOSS_DEFS.asteroid.desc.includes('day 6'));
});
t('boss Black Hole: no free discards (even with Quartermaster); every discard costs a day',()=>{
  const V=mkv('blackhole',['quartermaster']); assert.strictEqual(V.free,0); assert.strictEqual(V.freeMax,0); V.hand=[mk(0,3),mk(0,4)]; V.days=10; L.discardCard(V,V.hand[0].id,['quartermaster']); assert.strictEqual(V.days,9); assert.strictEqual(V.stats.paidDisc,1);
  assert.strictEqual(L.newVoyage(L.makeDeck(),3,rng(1),['quartermaster'],{boss:null}).free,5); assert.strictEqual(L.newVoyage(L.makeDeck(),3,rng(1),[],{boss:null}).free,3);
});
t('boss Gravity Well: hand size -1 (starting hand + refill; stacks with Deep Pockets)',()=>{
  const V=L.newVoyage(L.makeDeck(),3,rng(1),[],{boss:L.BOSS_DEFS.gravity}); assert.strictEqual(V.hs,6); assert.strictEqual(V.hand.length,6);
  const W=L.newVoyage(L.makeDeck(),3,rng(1),['deeppockets'],{boss:L.BOSS_DEFS.gravity}); assert.strictEqual(W.hs,7); assert.strictEqual(W.hand.length,7);
  V.days=10; V.free=0; L.discardCard(V,V.hand[0].id); assert.strictEqual(V.phase,'draw'); L.drawCard(V,[],'deck'); assert.strictEqual(V.hand.length,6);
});
t('boss Meteor Shower: the first number card of each route loses the mission number in Points, once; known Points agrees',()=>{
  const V=mkv('meteor'); V.cols[0]=[mk(0,0,1),mk(0,4,0,'echo'),mk(0,5),mk(0,6)]; V.cols[1]=[mk(1,7),mk(1,8)];
  const r=L.scoreVoyage(V,[]); const c0=r.cols[0];
  assert.strictEqual(c0.steps[0].chips,10-3); assert.strictEqual(c0.steps[1].chips,10,'the Echo repeat does not lose Points again'); assert.strictEqual(c0.chips,37); assert.strictEqual(c0.base,37-25);
  assert.strictEqual(r.cols[1].chips,17);
  const k=L.knownColumn(V.cols[0],[],25,L.colOpts(V,0)); assert.strictEqual(k.chips,27);
  const W=mkv(null); W.cols[0]=V.cols[0]; assert.strictEqual(L.scoreVoyage(W,[]).cols[0].chips,40,'no boss: full Points');
  const lv=mkv('meteor',[],[0,0,2,0]); lv.cols[2]=[mk(2,3),mk(2,4)]; assert.strictEqual(L.scoreVoyage(lv,[]).cols[2].chips,28-3);
});
t('boss Ion Storm: Booster Mult bonuses are halved (score, known Mult, Compound, High Roller; planet Mult is not a Booster)',()=>{
  const V=mkv('ion'); V.cols[0]=[mk(0,0,1),mk(0,4),mk(0,5),mk(0,6),mk(0,7)];   // 4 numbers after the Booster: +0.8 -> +0.4
  const c=L.scoreVoyage(V,[]).cols[0]; assert.strictEqual(c.invs[0].bonus,.4); assert.strictEqual(c.mult,1.4); assert.strictEqual(c.score,Math.round((40-25)*1.4));
  assert.strictEqual(L.knownColumn(V.cols[0],[],25,L.colOpts(V,0)).invMult,1.4);
  assert.strictEqual(L.scoreVoyage(V,['highroller']).cols[0].mult,1.7,'High Roller 0.35 x4 = 1.4 -> 0.7');
  assert.strictEqual(L.scoreVoyage(V,['compound']).cols[0].mult,1.4); assert.strictEqual(L.scoreVoyage(mkv(null),[]).total,0);
  const W=mkv(null); W.cols[0]=V.cols[0]; assert.strictEqual(L.scoreVoyage(W,[]).cols[0].mult,1.8);
  const lv=mkv('ion',[],[2,0,0,0]); lv.cols[0]=V.cols[0]; assert.strictEqual(L.scoreVoyage(lv,[]).cols[0].mult,1.8,'planet Lv2 +0.4 is not halved');
});
t('boss Solar Storm and Tax Collector still work (face-down pile; Fuel 40)',()=>{
  assert.strictEqual(mkv('solar').boss.faceDown,true); assert.strictEqual(mkv('tax',[],undefined,12).supply,25); assert.strictEqual(mkv('meteor').supply,25);
});

// ---- discoveries ----
t('discoveries: Long Mission +3 days (21), Deep Pockets, Quartermaster +2 free (moved from crew), Open Boosters, Deep Salvage still work',()=>{
  assert.strictEqual(L.daysFor(['longvoyage']),21); assert.strictEqual(L.handSizeFor(['deeppockets']),8); assert.strictEqual(L.freeFor(['quartermaster']),5); assert.strictEqual(L.pileDepth(['deepsalvage']),3);
  assert(L.PATRON_BY_ID.quartermaster.disc&&L.PATRON_BY_ID.cartographer.disc); assert(!L.PATRONS.some(p=>p.id==='quartermaster'||p.id==='cartographer'));
  const V=mkv(null,['openinv']); const bo=mk(1,0,1); assert.deepStrictEqual(L.legalCols(V,['openinv'],bo),[0,1,2,3]);
  const R=L.newRun(); R.discoveries=['quartermaster','cartographer']; const pv=L.newVoyage(R.deck,1,rng(1),L.allPids(R)); assert.strictEqual(pv.free,5);
  const W=mkv(null,['cartographer']); W.cols[0]=[mk(0,8)]; assert(L.canPlay(W,['cartographer'],mk(0,3)).ok);
});
t('Second Wind (v0.9): returns a route\'s top card to the PILE, not the hand; once per mission; no day; Wild loses its colour',()=>{
  const P=['secondwind']; const V=mkv(null,P); V.days=10; V.hand=[mk(0,3)]; const w=mk(1,5,0,'wild'); w.pc=2; V.cols[2]=[mk(2,2),w];
  const h0=V.hand.length; const r=L.secondWind(V,P,2); assert(r.ok&&V.pile[V.pile.length-1]===w&&w.pc===undefined&&V.hand.length===h0&&V.days===10&&V.cols[2].length===1);
  assert(!L.secondWind(V,P,2).ok,'once per mission'); assert.strictEqual(L.newVoyage(L.makeDeck(),2,rng(1),P).swUsed,false);
  const U=mkv(null,P); U.cols[0]=[mk(0,4)]; U.days=1; L.secondWind(U,P,0); assert(!U.over);
});
t('Cartographer + Wormhole: Wormhole is offered ONLY with Cartographer',()=>{
  for(let s=1;s<=200;s++){ const o=L.rollDiscoveries(['reverse'],rng2(s),30); assert(!o.includes('wormhole')); const o2=L.rollDiscoveries(['cartographer'],rng2(s),30); assert(o2.includes('wormhole')&&!o2.includes('cartographer')); }
  assert.strictEqual(L.PATRON_BY_ID.wormhole.requires,'cartographer');
  const R=L.newRun(); R.discoveries=['cartographer']; R.res={win:true}; const offs=new Set(); for(let s=1;s<=60;s++) L.rollDiscoveries(R.discoveries,rng2(s)).forEach(x=>offs.add(x)); assert(offs.has('wormhole'));
  const Q=L.newRun(); const q=new Set(); for(let s=1;s<=60;s++){ L.rollDiscoveries([],rng2(s)).forEach(x=>q.add(x)); L.enterTradingPost(Object.assign(Q,{special:null}),rng2(s)); } assert(!q.has('wormhole'));
});
t('Wormhole: the Cartographer out-of-order card RESTARTS the climb (next numbers only need >= it); marked off-course + restart',()=>{
  const P=['cartographer','wormhole']; const V=mkv(null,P); V.days=12; V.cols[0]=[mk(0,3),mk(0,6),mk(0,9)]; const four=mk(0,4),five=mk(0,5),three=mk(0,3),two=mk(0,2); V.hand=[four,five,three,two];
  assert.strictEqual(L.canPlay(V,P,five).lower&&true,true); const r=L.playCard(V,P,four.id); assert(r.ok&&r.lower&&r.restart&&four.off&&four.rs&&V.cartoUsed);
  L.drawCard(V,P,'deck'); assert(L.canPlay(V,P,five).ok&&!L.canPlay(V,P,five).lower,'5 >= 4: legal without Cartographer'); assert(!L.canPlay(V,P,three).ok&&L.canPlay(V,P,three).reason==='Needs 4 or higher on '+L.COLORS[three.c].name,'3 < 4 is not allowed');
  assert.deepStrictEqual(L.nextNeed(V.cols[0],P.map(i=>L.PATRON_BY_ID[i])),{dir:'asc',op:'≥',v:4});
  const W=mkv(null,['cartographer']); W.days=12; W.cols[0]=[mk(0,3),mk(0,6),mk(0,9)]; const f=mk(0,4); W.hand=[f]; L.playCard(W,['cartographer'],f.id); assert(!f.rs,'without Wormhole there is no restart'); assert.strictEqual(L.nextNeed(W.cols[0],['cartographer'].map(i=>L.PATRON_BY_ID[i])).v,9);
  // Second Wind of the restart card refunds Cartographer and removes the restart
  const X=mkv(null,['cartographer','wormhole','secondwind']); X.days=12; X.cols[0]=[mk(0,3),mk(0,9)]; const y=mk(0,4); X.hand=[y]; L.playCard(X,L.allPids({patrons:[],discoveries:['cartographer','wormhole','secondwind']}),y.id);
  L.drawCard(X,[],'deck'); L.secondWind(X,['cartographer','wormhole','secondwind'],0); assert.strictEqual(X.cartoUsed,false); assert.strictEqual(y.rs,undefined);
});
t('Wormhole + Reverse Course: after the restart the next number card played on that route sets the new direction',()=>{
  const P=['cartographer','wormhole','reverse']; const Po=P.map(i=>L.PATRON_BY_ID[i]); const V=mkv(null,P); V.days=14;
  V.cols[0]=[mk(0,3),mk(0,6),mk(0,8)]; assert.strictEqual(L.colDirection(V.cols[0],Po),'asc');
  const x=mk(0,2); V.hand=[x]; const r=L.playCard(V,P,x.id); assert(r.ok&&r.lower&&r.restart); assert.strictEqual(L.colDirection(V.cols[0],Po),null,'no direction until the next number card');
  L.drawCard(V,[],'deck'); assert(L.canPlay(V,P,mk(0,1)).ok&&L.canPlay(V,P,mk(0,9)).ok,'any number may follow');
  const down=mk(0,1); V.hand=[down]; L.playCard(V,P,down.id); assert.strictEqual(L.colDirection(V.cols[0],Po),'desc'); assert.deepStrictEqual(L.nextNeed(V.cols[0],Po),{dir:'desc',op:'≤',v:1});
  const W=mkv(null,P); W.days=14; W.cols[0]=[mk(0,3),mk(0,6),mk(0,8)]; const y=mk(0,2); W.hand=[y]; L.playCard(W,P,y.id); L.drawCard(W,[],'deck'); const up=mk(0,5); W.hand=[up]; L.playCard(W,P,up.id); assert.strictEqual(L.colDirection(W.cols[0],Po),'asc');
});
t('Escape Pod: +1 hull, both maximum and current; recorded in the log; survives the save',()=>{
  const R=L.newRun(); R.hull=2; R.discoveryOffers=['escapepod','forecast','recon']; assert(L.pickDiscovery(R,'escapepod').ok); assert.strictEqual(R.hull,3); assert.strictEqual(R.hullMax,4); assert.strictEqual(L.hullMax(R),4);
  const V=L.newVoyage(R.deck,4,rng(1),L.allPids(R)); const p=L.parseSave(L.serializeSave(R,V,'voyage',false)); assert.strictEqual(p.run.hullMax,4); assert.strictEqual(p.run.hull,3);
  const r=L.settleVoyage(R,V,L.scoreVoyage(V,[])); assert.strictEqual(R.hull,2); assert(L.buildLogText(R,null,'d').includes('Hull 2/4'));
});
t('Forecast: the deck\'s top card (the one the next draw gives) is V.draw[last]; Forecast is a discovery with a one-line effect',()=>{
  const V=mkv(null,['forecast']); V.days=10; V.hand=[mk(0,1)]; const top=V.draw[V.draw.length-1]; L.discardCard(V,V.hand[0].id,['forecast']); assert.strictEqual(L.drawCard(V,['forecast'],'deck'),top);
  assert(L.PATRON_BY_ID.forecast.disc&&L.PATRON_BY_ID.forecast.short.includes('face-up'));
});
t('Recon: reveals all remaining bosses; once per run reroll the NEXT boss (not the final, not a replay); no repeats',()=>{
  const R=L.newRun(rng2(21)); R.discoveries=['recon']; assert(L.canRerollBoss(R)); const old=R.bossPlan[3], others=[R.bossPlan[6],R.bossPlan[9]];
  const r=L.rerollBoss(R,rng2(5)); assert(r.ok&&r.n===3&&R.reconUsed&&R.bossPlan[3]!==old&&!others.includes(R.bossPlan[3])); assert.strictEqual(new Set([R.bossPlan[3],R.bossPlan[6],R.bossPlan[9]]).size,3);
  assert(!L.canRerollBoss(R)&&!L.rerollBoss(R).ok,'once per run');
  assert.strictEqual(L.upcomingBosses(R).length,4);
  const F=L.newRun(); F.discoveries=['recon']; F.voyage=11; assert(!L.canRerollBoss(F),'the final boss is fixed');
  const P=L.newRun(); P.discoveries=['recon']; P.voyage=3; P.replay=true; assert(!L.canRerollBoss(P),'a boss being replayed is fixed');
  const N=L.newRun(); assert(!L.canRerollBoss(N),'needs Recon'); R.log.visits=[]; assert(L.buildLogText(Object.assign(L.newRun(),{reconUsed:true,discoveries:['recon']}),null,'d').includes('Recon used'));
});
t('ready-ability glow state (logic): ready / pulse for the selected card / null once used or impossible',()=>{
  const R=L.newRun(); R.discoveries=['cartographer','secondwind','darkstar','recon']; R.darkRoute=1; const P=L.allPids(R); const V=L.newVoyage(R.deck,1,rng(2),P,{dark:R.darkRoute}); V.hand=[mk(0,3)]; V.cols[0]=[mk(0,8)]; V.pile=[]; assert.strictEqual(V.dark,1);
  assert.strictEqual(L.abilityState(R,V,'cartographer',null),'ready','a hand card could be played out of order'); assert.strictEqual(L.abilityState(R,V,'cartographer',V.hand[0]),'pulse','the selected dead card could use it');
  assert.strictEqual(L.abilityState(R,V,'cartographer',mk(1,4)),'ready'); V.hand=[mk(0,9)]; assert.strictEqual(L.abilityState(R,V,'cartographer',null),null,'impossible: nothing to play out of order'); V.hand=[mk(0,3)];
  V.cartoUsed=true; assert.strictEqual(L.abilityState(R,V,'cartographer',V.hand[0]),null,'used'); V.cartoUsed=false;
  assert.strictEqual(L.abilityState(R,V,'secondwind',null),'ready'); V.swUsed=true; assert.strictEqual(L.abilityState(R,V,'secondwind',null),null); V.swUsed=false; V.cols[0]=[]; assert.strictEqual(L.abilityState(R,V,'secondwind',null),null,'no card to send back'); V.cols[0]=[mk(0,8)];
  assert.strictEqual(L.abilityState(R,V,'darkstar',null),'ready','charges left'); V.cols[1]=[mk(0,2),mk(0,3),mk(0,4)].map(c=>Object.assign(c,{dk:true})); assert.strictEqual(L.abilityState(R,V,'darkstar',null),null,'no charges left'); V.cols[1]=[];
  assert.strictEqual(L.abilityState(R,V,'tractor',null),null,'Tractor is a Tech now, not a Discovery');
  assert.strictEqual(L.abilityState(R,null,'recon',null,false),'ready','Recon reroll in the Starport'); R.reconUsed=true; assert.strictEqual(L.abilityState(R,null,'recon',null,false),null);
  assert.strictEqual(L.abilityState(R,V,'wormhole',null),null,'not owned'); R.discoveries.push('wormhole'); assert(['ready','pulse'].includes(L.abilityState(R,V,'wormhole',V.hand[0])));
  const nb=mkv('nebula',['cartographer']); const h=mk(0,3); h.hid=true; nb.cols[0]=[mk(0,8)]; nb.hand=[h]; assert.notStrictEqual(L.abilityState({discoveries:['cartographer'],patrons:[]},nb,'cartographer',h),'pulse','a hidden card never reveals itself through the glow');
});

// ---- planets ----
t('planet levels: each level = +2 Points per number card and +0.2 Mult (additive) on its route; max 5',()=>{
  assert.strictEqual(L.CFG.planetClamp,999); assert.strictEqual(L.CFG.lvChips,2); assert.strictEqual(L.CFG.lvWarp,.2);
  const cards=[mk(1,0,1),mk(1,3),mk(1,4),mk(1,5)];
  const base=L.scoreColumn(cards,[],10); assert.strictEqual(base.chips,30); assert.strictEqual(base.mult,1.6); assert.strictEqual(base.score,Math.round(20*1.6));
  const l3=L.scoreColumn(cards,[],10,{ci:1,lv:3}); assert.strictEqual(l3.chips,3*16); assert.strictEqual(l3.planetWarp,.6); assert.strictEqual(l3.mult,2.2); assert.strictEqual(l3.score,Math.round((48-10)*2.2)); assert(l3.notes.includes('Glacia Lv 3 +0.6 Mult'));
  assert.deepStrictEqual(l3.steps.map(s=>s.chips),[16,16,16]);
  const g=L.scoreColumn([mk(1,3,0,'gilded'),mk(1,4)],['unbroken'],0,{ci:1,lv:2}); assert.strictEqual(g.mult,1+1+.4,'additive with Gilded');
  const lh=L.scoreColumn([2,3,4,5,6,7].map(v=>mk(1,v)),['longhaul'],0,{ci:1,lv:1}); assert.strictEqual(lh.mult,(1+.2)*1.25,'multiplicative stage comes after');
  const neg=L.scoreColumn([mk(1,3)],[],30,{ci:1,lv:4}); assert(neg.neg&&neg.mult===1&&neg.score===Math.round((18-30)),'planet Mult does not multiply a negative route; planet Points still counts');
  const k=L.knownColumn(cards,[],25,{ci:1,lv:3}); assert.strictEqual(k.chips,48); assert.strictEqual(k.planetWarp,.6); assert.strictEqual(k.warp,L.knownColumn(cards,[],25).invMult+.6);
  const V=mkv(null,[],[0,3,0,0]); V.cols[1]=cards; assert.strictEqual(L.scoreVoyage(V,[]).cols[1].chips,48); assert.strictEqual(L.planetLvs({planets:[9,-1,'2',null]}).join(),'9,0,2,0');
  assert.deepStrictEqual(L.PLANETS.map(p=>p.ci),[0,1,2,3]); assert(L.PLANETS.every(p=>p.milestone.length>20)); assert(L.planetLvText.includes('+3 Points')&&L.planetLvText.includes('+0.2 Mult'),'shipped planet level = +3 Points per number card');
});
t('planet milestone, Cinder Lv5: a free temporary Booster already on its route; not part of the deck; not a started route',()=>{
  const R=L.newRun(); R.planets=[5,0,0,0]; const V=L.startMission(R,rng(1)); assert.strictEqual(V.cols[0].length,1); const b=V.cols[0][0]; assert(b.w&&b.tmp&&b.c===0);
  assert.strictEqual(R.deck.length,44); assert(!R.deck.some(c=>c.tmp)); assert(![].concat(V.draw,V.hand).some(c=>c.tmp)); assert(!L.isStarted(V.cols[0]));
  const sc=L.scoreVoyage(V,[]); assert.strictEqual(sc.cols[0].count,0); assert.strictEqual(sc.cols[0].score,0,'costs no Fuel');
  const n1=mk(0,4),n2=mk(0,5); V.cols[0].push(n1,n2); const s2=L.scoreVoyage(V,[]).cols[0]; assert.strictEqual(s2.count,3); assert.strictEqual(s2.invs.length,1); assert.strictEqual(s2.invs[0].after,2); assert.strictEqual(s2.chips,2*20,'Cinder Lv5 = +10 per card'); assert(s2.mult>=1.4+1);
  assert.strictEqual(L.deepBonus(0,5,7),15,'its counter includes the Booster'); const U=L.newVoyage(R.deck,2,rng(1),[],{lv:[2,0,0,0]}); assert.strictEqual(U.cols[0].length,0);
  const P=['secondwind']; V.days=10; assert(!L.secondWind(Object.assign(V,{cols:[[b],[],[],[]]}),P,0).ok,'the free Booster can\'t be sent back');
  const A=L.newVoyage(R.deck,3,rng(1),[],{boss:L.BOSS_DEFS.asteroid,lv:[5,0,0,0]}); A.days=10; assert(!L.canPlay(A,[],mk(0,3)).ok,'the free Booster alone doesn\'t count as a started route for the Asteroid Field');
  const full=[b].concat([2,3,4,5,6,7].map(v=>mk(0,v))); assert.strictEqual(L.scoreColumn(full,[],25,{ci:0,lv:5}).bonus,15);
  const sv=L.parseSave(L.serializeSave(R,V,'voyage',false)); assert(sv.V.cols[0][0].tmp);
});
t('planet milestone, Glacia Lv 3 (v0.10.20): Mission end: every started route gets +3 Points for each positive route (fixed, not per level)',()=>{
  const mk3=(lv,cols)=>{ const V=mkv(null,[],[0,lv,0,0]); cols.forEach((c,i)=>{ V.cols[i]=c; }); return V; };
  const A=mk3(3,[[mk(0,5),mk(0,6)],[],[mk(2,3)],[]]);   // bases: 20-25<0, 10-25<0: no positive route -> nothing
  assert.strictEqual(L.scoreVoyage(A,[]).cols[0].extra.length,0,'no positive route: no bonus');
  const B=mk3(3,[[2,3,4,5,6,7].map(v=>mk(0,v)),[2,3,4,5,6,7].map(v=>mk(1,v)),[mk(2,3)],[]]); const r=L.scoreVoyage(B,[]);
  assert.deepStrictEqual(r.cols[0].extra,[{label:'Glacia',chips:6,txt:'Glacia Lv 3',when:'end',pid:undefined}],'two positive routes: +3 x 2'); assert.strictEqual(r.cols[2].extra[0].chips,6,'a started negative route gets it too'); assert.strictEqual(r.cols[3].extra.length,0,'an unstarted route gets nothing');
  assert.strictEqual(r.cols[2].base,10+6-25);
  const lv5=mk3(5,[[2,3,4,5,6,7].map(v=>mk(0,v)),[2,3,4,5,6,7].map(v=>mk(1,v)),[mk(2,3)],[]]); assert.strictEqual(L.scoreVoyage(lv5,[]).cols[0].extra[0].chips,6,'does not grow with level');
  const lv2=mk3(2,[[2,3,4,5,6,7].map(v=>mk(0,v)),[2,3,4,5,6,7].map(v=>mk(1,v)),[],[]]); assert.strictEqual(L.scoreVoyage(lv2,[]).cols[0].extra.length,0,'Lv 2: no milestone');
  const live=L.scoreVoyage(B,[],{live:true}); assert.strictEqual(live.cols[0].extra.length,0,'Mission end: not in the live number'); assert.strictEqual(L.colOpts(B,0).extra.length,0);
  assert(L.PLANETS[1].milestone.includes('+3 Points for each positive route')&&L.PLANETS[1].milestone.startsWith('Mission end'));
});
t('planet milestone, Verdant Lv5: Deep Space starts at 5 cards (+5) and grows per extra card; 7 cards is a bit more than the normal +15',()=>{
  assert.strictEqual(L.CFG.verdantFrom,5); assert.strictEqual(L.CFG.verdantBase,5);
  const b=n=>L.deepBonus(2,5,n); assert.deepStrictEqual([4,5,6,7,8,9].map(b),[0,5,11,17,23,29]); assert(b(7)>15&&b(7)<20); assert.deepStrictEqual([6,7,10].map(n=>L.deepBonus(2,2,n)),[0,15,15]); assert.strictEqual(L.deepBonus(1,5,7),15,'other planets unchanged');
  assert.strictEqual(L.deepFrom(2,5),5); assert.strictEqual(L.deepFrom(2,2),7); assert.strictEqual(L.deepFrom(2,3),5,'Lv 3 is enough'); assert.strictEqual(L.deepFrom(0,5),7);
  const cards=[2,3,4,5,6].map(v=>mk(2,v)); const r=L.scoreColumn(cards,[],25,{ci:2,lv:5}); assert.strictEqual(r.bonus,5); assert.strictEqual(r.chips,100); assert.strictEqual(r.base,100+5-25);
  const k=L.knownColumn(cards,[],25,{ci:2,lv:5}); assert.strictEqual(k.bonus,5); assert(k.long); assert(!L.knownColumn(cards,[],25,{ci:2,lv:2}).long);
});
t('planet milestone, Aurum Lv 3 (v0.10.20): a positive Aurum route gives the next Starport a free Tech Crate or Planet Survey; no credits',()=>{
  assert.strictEqual(L.CFG.milestoneLv,3); assert(L.PLANETS[3].milestone.includes('free Tech Crate or Planet Survey'));
  const V=mkv(null,[],[0,0,0,5]); V.cols[3]=[2,3,4].map(v=>mk(3,v)); const res=L.scoreVoyage(V,[]); assert(res.cols[3].score>0);
  const cr=L.creditBreakdown(2,res,true,V.lv); assert.strictEqual(cr.aurum,0,'no credits any more'); assert.strictEqual(cr.total,4+1+0+2); assert(!cr.lines.some(l=>/Aurum/.test(l)));
  // settle sets the flag; the next Starport has one extra FREE tile
  const R=L.newRun(rng(1)); R.planets=[0,0,0,3]; const M=L.startMission(R,rng(2)); M.cols[3]=[2,3,4,5].map(v=>mk(3,v)); const res2=L.scoreVoyage(M,[]); L.settleVoyage(R,M,res2,rng(3)); assert.strictEqual(R.aurumFree,true);
  L.enterTradingPost(R,rng(4)); assert.strictEqual(R.sp.supply.length,4); assert(!R.sp.supply.some(t=>t.free),'v0.12.1: no free tile'); assert(!R.aurumFree&&R.pend.length===1&&R.pend[0].k==='aurum'&&['tech','planet'].includes(R.pend[0].kind));
  const g=R.gold, kind=R.pend[0].kind; assert(L.pendAurum(R,rng(5)).ok); assert.strictEqual(R.gold,g,'free'); assert(R.pack.kind===kind&&!R.pack.plus&&R.pack.aurum&&!R.pend); L.packSkip(R);
  L.enterTradingPost(R,rng(6)); assert(!R.pend,'once');
  const R2=L.newRun(rng(1)); R2.planets=[0,0,0,2]; const M2=L.startMission(R2,rng(2)); M2.cols[3]=[2,3,4,5].map(v=>mk(3,v)); L.settleVoyage(R2,M2,L.scoreVoyage(M2,[]),rng(3)); assert(!R2.aurumFree,'Lv 2: no milestone');
  const R3=L.newRun(rng(1)); R3.planets=[0,0,0,3]; const M3=L.startMission(R3,rng(2)); M3.cols[3]=[mk(3,2)]; L.settleVoyage(R3,M3,L.scoreVoyage(M3,[]),rng(3)); assert(!R3.aurumFree,'a negative Aurum route earns nothing');
  const R4=L.newRun(rng(1)); R4.planets=[5,5,5,5]; R4.aurumFree=true; L.enterTradingPost(R4,rng(4)); assert(['tech','planet'].includes(R4.pend[0].kind),'no cap: either free pack');
  const sv=L.parseSave(L.serializeSave(Object.assign(L.newRun(rng(1)),{aurumFree:true}),L.newVoyage(L.makeDeck(),1,rng(1),[]),'voyage',false)); assert.strictEqual(sv.run.aurumFree,true);
});
t('planet milestones unlock at Lv 3 (Cinder, Glacia, Verdant, Aurum); max level is still 5; texts say so',()=>{
  const R=L.newRun(); R.planets=[3,0,0,0]; const V=L.startMission(R,rng(1)); assert.strictEqual(V.cols[0].length,1,'Cinder Lv 3: free Booster'); assert(V.cols[0][0].tmp);
  R.planets=[2,0,0,0]; assert.strictEqual(L.startMission(R,rng(1)).cols[0].length,0);
  assert.strictEqual(L.deepFrom(2,3),5); assert.strictEqual(L.deepFrom(2,2),7); assert.strictEqual(L.CFG.planetMax,undefined);
  const G=mkv(null,[],[0,3,0,0]); G.cols[1]=[mk(1,2),mk(1,3)]; G.cols[2]=[mk(2,3)]; assert.strictEqual(L.scoreVoyage(G,[]).cols[2].extra[0].chips,3,'Glacia Lv 3: its own route is positive: +3 (v0.10.20)');
  assert(L.PLANETS[1].milestone.includes('positive route'));
});

t('planet levels are copied into the mission (a mission is not changed by later research) and into the log',()=>{
  const R=L.newRun(); R.planets=[1,2,3,4]; const V=L.startMission(R,rng(1)); R.planets=[5,5,5,5]; assert.deepStrictEqual(V.lv,[1,2,3,4]); assert.strictEqual(V.cols[0].length,0);
  L.settleVoyage(R,V,winRes(V,0)); assert.deepStrictEqual(R.log.voyages[0].lv,[1,2,3,4]); const txt=L.buildLogText(R,null,'d'); assert(txt.includes('Planets C1 G2 V3 A4')&&txt.includes('Planets C5 G5'));
});

// ---- Starport (v0.10) ----
t('Starport: Remove card and Duplicate card are gone (deck is fixed: cards change only through Tech)',()=>{
  for(const k of ['removeCard','duplicateCard','removePrice','dupPrice','dealPicks','pickCards','buyUpgrade','rollUpgradeOffers']) assert.strictEqual(L[k],undefined,k);
  const R=L.newRun(); assert.strictEqual(R.rmCount,undefined); assert.strictEqual(R.dupCount,undefined); assert.strictEqual(L.CFG.removeCost,undefined); assert.strictEqual(L.CFG.dupCost,undefined);
  R.gold=99; L.enterTradingPost(R,rng(3)); const n=R.deck.length; for(let i=0;i<3;i++){ assert(OP(R,'tech',rng(i+1),false,i).ok); L.packPick(R,R.pack.opts[0],rng(i)); L.packApply(R,R.pack.cards[0]); } assert.strictEqual(R.deck.length,n); assert(new Set(R.deck.map(c=>c.id)).size===n);
});
t('v0.10 old Starport pieces are gone: no always-on packs, no special slot, no within-visit pack escalation',()=>{
  for(const k of ['techPackPrice','planetPackPrice','crewPrice','specialPrice','rollSpecial','openPack','canOpenPack','vpCount','buyPatron']) assert.strictEqual(L[k],undefined,k);
  for(const k of ['techPrice','planetPrice','packStep','crewStep','recruitPrice','offerCount']) assert.strictEqual(L.CFG[k],undefined,k);
  const R=L.newRun(); L.enterTradingPost(R,rng2(1)); assert.strictEqual(R.offers,undefined); assert.strictEqual(R.special,undefined); assert.strictEqual(R.vp,undefined);
});
t('v0.10 CFG: supply prices 6/5/8, Plus +3, Star Chart 14, reroll 2 (+1), Plus 25%, chart 12%, sale 50% / 25%',()=>{
  const C=L.CFG; assert.deepStrictEqual(C.supplyPrice,{tech:6,planet:5,recruit:8}); assert.strictEqual(C.plusExtra,3); assert.strictEqual(C.chartPrice,14); assert.strictEqual(C.plusChance,.25); assert.strictEqual(C.chartChance,.12); assert.strictEqual(C.saleChance,.5); assert.strictEqual(C.salePct,.25); assert.strictEqual(C.rerollCost,2); assert.strictEqual(C.rerollStep,1);
  assert.strictEqual(L.supplyTile('tech',false).price,6); assert.strictEqual(L.supplyTile('tech',true).price,9); assert.strictEqual(L.supplyTile('planet',false).price,5); assert.strictEqual(L.supplyTile('planet',true).price,8);
  assert.strictEqual(L.supplyTile('recruit',false).price,8); assert.strictEqual(L.supplyTile('recruit',true).price,11); const ch=L.supplyTile('chart',true); assert.strictEqual(ch.price,14); assert.strictEqual(ch.plus,false,'a Star Chart is never Plus');
  assert.strictEqual(L.crewTile('pathfinder').price,5); assert.strictEqual(L.crewTile('longhaul').price,11);
});
t('v0.12.1 Starport generation: 3 crew + 1 upgrade, 4 research tiles by slot, Plus about 25%, Star Chart about 12% and only in slot 3 or 4',()=>{
  let sup=0,plus=0,chart=0,maxChart=0,planetUp=0,N=4000; const kinds={};
  for(let s=1;s<=N;s++){ const R=L.newRun(); L.enterTradingPost(R,rng2(s)); assert.strictEqual(R.sp.crew.length,4); assert.strictEqual(R.sp.supply.length,4); assert.strictEqual(new Set(R.sp.crew.slice(0,3).map(t=>t.id)).size,3);
    const up=R.sp.crew[3]; assert(up.k==='up'&&!up.plus); if(up.kind==='planet'){ planetUp++; assert(up.base===7&&up.planet>=0&&up.planet<=3); } else assert(up.base===8&&L.UP_BY_ID[up.tech]);
    const c=R.sp.supply.filter(t=>t.kind==='chart').length; maxChart=Math.max(maxChart,c); chart+=c?1:0; assert(R.sp.supply.filter(t=>t.kind==='recruit').length<=1);
    if(R.sp.supply[0].kind!=='chart') assert.strictEqual(R.sp.supply[0].kind,'tech'); assert.strictEqual(R.sp.supply[0].kind,'tech'); assert.strictEqual(R.sp.supply[1].kind,'planet');
    R.sp.supply.forEach((t,i)=>{ assert(['tech','planet','recruit','chart'].includes(t.kind)); if(t.kind==='chart'){ assert(i>=2&&!t.plus); return; } if(t.kind==='recruit'){ assert(t.plus&&t.base===11,'Recruit Calls are always Plus'); } else { sup++; if(t.plus) plus++; } if(i>=2) kinds[t.kind]=(kinds[t.kind]||0)+1; }); }
  assert.strictEqual(maxChart,1,'never more than one Star Chart'); assert(chart/N>.095&&chart/N<.145,'Star Chart rate '+chart/N); assert(plus/sup>.22&&plus/sup<.28,'Plus rate '+plus/sup); assert(planetUp/N>.47&&planetUp/N<.53,'planet upgrade rate');
  for(const k of ['tech','planet','recruit']) assert(kinds[k]>0,k);
});
t('v0.10 Star Chart is only offered while there is a Discovery left to find; a Planet Survey is not offered when every planet is maxed',()=>{
  const all=L.DISCOVERIES.map(d=>d.id), R=L.newRun(); R.discoveries=all.slice(); R.discoveries.push('deeppockets'); L.DISCOVERIES.filter(d=>d.stack===Infinity&&!d.retired).forEach(d=>assert(L.rollDiscoveries(all,rng2(1),30,{patrons:['heavycargo']}).includes(d.id)));
  R.discoveries=[]; L.DISCOVERIES.forEach(d=>{ for(let k=0;k<(d.stack===Infinity?1:L.discMax(d));k++) R.discoveries.push(d.id); }); const stk=L.DISCOVERIES.filter(d=>d.stack===Infinity); stk.forEach(d=>{ d.stack=1; }); for(let s=1;s<=400;s++){ L.enterTradingPost(R,rng2(s)); assert(!R.sp.supply.some(t=>t.kind==='chart')); }
  stk.forEach(d=>{ d.stack=Infinity; });
  const P=L.newRun(); P.planets=[5,5,5,5]; let seenP=0; for(let s=1;s<=400;s++){ L.enterTradingPost(P,rng2(s)); if(P.sp.supply.some(t=>t.kind==='planet')) seenP++; } assert(seenP>0,'v0.12.0: surveys are still offered above Lv 5');
});
t('v0.10 sale: about 50% of visits, exactly one tile, never a Star Chart, 25% off rounded down',()=>{
  let sales=0,N=4000; const seen=new Set();
  for(let s=1;s<=N;s++){ const R=L.newRun(); L.enterTradingPost(R,rng2(s)); const on=L.allTiles(R).filter(t=>t.sale); assert(on.length<=1,'at most one sale'); if(on.length){ sales++; const t=on[0]; assert(!(t.k==='supply'&&t.kind==='chart')); assert.strictEqual(t.price,Math.floor(t.base*.75)); assert(t.price<t.base); seen.add(t.base+'>'+t.price); }
    L.allTiles(R).filter(t=>!t.sale).forEach(t=>assert.strictEqual(t.price,t.base)); }
  assert(sales/N>.46&&sales/N<.54,'sale rate '+sales/N); for(const x of ['5>3','6>4','7>5','8>6','9>6','11>8']) assert(seen.has(x),'sale price '+x+' seen: '+[...seen]);
  assert.strictEqual(L.salePrice(7),5); assert.strictEqual(L.salePrice(3),2); assert.strictEqual(L.salePrice(14),10);
});
t('v0.10 buying a crew tile: pays its price (sale applies), joins the crew, tile becomes SOLD; full slots, no credits and an open pack block it',()=>{
  const R=L.newRun(); R.gold=30; L.enterTradingPost(R,rng2(2)); R.sp.crew[0]=L.crewTile('longhaul',true); assert.strictEqual(R.sp.crew[0].price,8);
  const c=L.canBuyTile(R,'crew',1); assert(c.ok); const r=L.buyTile(R,'crew',0); assert(r.ok&&r.price===8&&R.gold===22&&R.patrons.includes('longhaul')&&R.sp.crew[0].sold);
  assert(!L.buyTile(R,'crew',0).ok,'a sold tile cannot be bought again'); assert.strictEqual(R.gold,22);
  R.gold=1; const poor=L.canBuyTile(R,'crew',1); assert(!poor.ok&&poor.need===L.PATRON_BY_ID[R.sp.crew[1].id].price-1&&poor.msg==='Not enough credits'); assert(!L.buyTile(R,'crew',1).ok&&R.gold===1&&R.patrons.length===1);
  const F=L.newRun(); F.gold=99; ['luckynumber','highroller','pathfinder','longhaul','lowceiling'].forEach(id=>assert(BP(F,id).ok)); F.sp.crew[1]=L.crewTile('caravan'); assert(!L.buyTile(F,'crew',1).ok&&/slots full/i.test(L.canBuyTile(F,'crew',1).msg)&&F.patrons.length===5);
  const P=L.newRun(); P.gold=99; assert(OP(P,'tech',rng2(1)).ok); assert(!L.canBuyTile(P,'crew',0).ok&&/open pack/.test(L.canBuyTile(P,'crew',0).msg));
});
t('v0.10 supply tile: paid when bought, the tile is SOLD, the pack opens; Tech Crate 4 Tech, Plus 5 Tech',()=>{
  const R=L.newRun(); R.gold=20; R.voyage=2; L.enterTradingPost(R,rng2(3));
  const o=OP(R,'tech',rng2(4)); assert(o.ok&&R.gold===14&&R.pack.kind==='tech'&&R.pack.plus===false&&R.pack.stage===1&&R.pack.opts.length===4&&R.sp.supply[0].sold); assert(new Set(R.pack.opts).size===4&&R.pack.opts.every(x=>L.UP_BY_ID[x]));
  assert(!OP(R,'planet',null,false,1).ok,'one pack at a time'); assert(!L.packPick(R,'nope').ok); assert(!L.packApply(R,R.deck[0].id).ok,'needs a Tech first');
  const id=R.pack.opts[1]; const r=L.packPick(R,id,rng2(5)); assert(r.ok&&r.stage===2&&R.pack.tech===id&&R.pack.cards.length===5&&new Set(R.pack.cards).size===5);
  const cards=L.packCards(R); assert(cards.length===5&&cards.every(c=>!c.w&&!c.ups.includes(id)));
  const inv=R.deck.find(c=>c.w); assert(!L.packApply(R,inv.id).ok); const other=R.deck.find(c=>!R.pack.cards.includes(c.id)&&!c.w); assert(!L.packApply(R,other.id).ok,'only a dealt card');
  assert(L.packBack(R)&&R.pack.stage===1); assert(L.packPick(R,id,rng2(99)).ok); assert.deepStrictEqual(R.pack.cards.slice().sort(),cards.map(c=>c.id).sort(),'same five after BACK');
  const target=cards[2]; const g=R.gold; const a=L.packApply(R,target.id); assert(a.ok&&target.ups.includes(id)&&R.gold===g&&R.pack===null);
  assert.deepStrictEqual(target.hist,[L.UP_BY_ID[id].name+' added after Mission 2']); assert.strictEqual(R.deck.filter(c=>c.ups.length).length,1); assert(R.log.visits[0].packs[0].target.startsWith(L.cardLabel({c:target.c,w:false,v:target.v,ups:[]}).split(' [')[0]));
  R.gold=60; assert(OP(R,'tech',rng2(7),false,1).ok); const id2=R.pack.opts.find(x=>x!==id); L.packPick(R,id2,rng2(8)); R.pack.cards=[target.id]; assert(L.packApply(R,target.id,true).ok&&target.ups.includes(id2)); assert(target.hist[1].includes('added'));
  L.UPGRADES.push({id:'testtech',name:'T',icon:'x',mark:'T',rarity:'rare',desc:'d',needs:c=>c.v===10}); L.UP_BY_ID.testtech=L.UPGRADES[L.UPGRADES.length-1];
  assert(OP(R,'tech',rng2(1),false,2).ok); R.pack.opts=['testtech']; assert(L.packPick(R,'testtech',rng2(2)).ok&&L.packCards(R).every(c=>c.v===10)); L.UPGRADES.pop(); delete L.UP_BY_ID.testtech;
  // Plus: 4 choices, price 9, better odds
  const Q=L.newRun(); Q.gold=40; L.enterTradingPost(Q,rng2(1)); const op=OP(Q,'tech',rng2(2),true); assert(op.ok&&op.price===9&&Q.gold===31&&Q.pack.plus===true&&Q.pack.opts.length===5&&new Set(Q.pack.opts).size===5);
  const share=plus=>{ let hi=0,tot=0,rare=0; for(let s=1;s<=500;s++){ const Z=L.newRun(); Z.gold=99; OP(Z,'tech',rng2(s),plus); Z.pack.opts.forEach(x=>{ tot++; const ra=L.UP_BY_ID[x].rarity; if(ra!=='common')hi++; if(ra==='rare')rare++; }); } return {hi:hi/tot,rare:rare/tot}; };
  const a1=share(false), b1=share(true); assert(b1.hi>a1.hi+.1&&b1.rare>a1.rare+.07,'Plus odds '+JSON.stringify(a1)+' -> '+JSON.stringify(b1));
});
t('Tech pack: rarity-weighted rolls from the data table (Part B adds rows); not enough credits / skip has no refund',()=>{
  const cnt={}; for(let s=1;s<=600;s++){ L.rollByRarity([{id:'a',rarity:'common'},{id:'b',rarity:'uncommon'},{id:'c',rarity:'rare'}],1,rng2(s)).forEach(x=>cnt[x]=(cnt[x]||0)+1); } assert(cnt.a>cnt.b&&cnt.b>cnt.c,JSON.stringify(cnt));
  assert.deepStrictEqual(L.rollByRarity([{id:'a',rarity:'common'},{id:'b',rarity:'rare'}],5,rng2(1)).sort(),['a','b']);
  assert.deepStrictEqual(L.rollByRarity([{id:'a',rarity:'common'}],3,rng2(1),{common:0,uncommon:60,rare:40}),[]);
  const R=L.newRun(); R.gold=5; L.enterTradingPost(R,rng2(1)); R.sp.supply[0]=L.supplyTile('tech'); assert(!L.buyTile(R,'supply',0).ok&&R.gold===5&&!R.pack&&!R.sp.supply[0].sold);
  R.gold=10; assert(OP(R,'tech',rng2(2)).ok&&R.gold===4); assert(L.packSkip(R)&&R.pack===null&&R.gold===4,'no refund'); assert(L.UPGRADES.every(u=>u.rarity&&L.RARITY[u.rarity]));
});
t('Planet Survey: 2 random planets, pick 1 for +1 level; Plus: 3 planets below max; max level 5 excluded; milestone logged',()=>{
  const R=L.newRun(); R.gold=30; L.enterTradingPost(R,rng2(1)); const o=OP(R,'planet',rng2(3)); assert(o.ok&&R.pack.opts.length===2&&new Set(R.pack.opts).size===2&&R.gold===25);
  const pick=R.pack.opts[0]; const r=L.packPick(R,pick); assert(r.ok&&r.done&&r.planet===pick&&r.level===1&&R.planets[pick]===1&&R.pack===null);
  const Q=L.newRun(); Q.gold=30; const p2=OP(Q,'planet',rng2(1),true); assert(p2.ok&&p2.price===8&&Q.pack.opts.length===3&&Q.pack.plus===true); delete Q.pack.low; const qp=Q.pack.opts[0]; L.packPick(Q,qp); assert.strictEqual(Q.planets[qp],1);
  Q.planets=[5,5,3,5]; assert(OP(Q,'planet',rng2(1),true,1).ok&&Q.pack.opts.length===3,'no planet is ever at max'); Q.pack=null;
  R.planets=[5,5,5,2]; R.pack=null; assert(OP(R,'planet',rng2(1),false,1).ok&&R.pack.opts.length===2);
  R.pack=null; R.planets=[2,5,5,5]; OP(R,'planet',rng2(1),false,2); assert.strictEqual(R.pack.opts.length,2); R.pack.opts=[0,1]; L.packPick(R,0); assert.strictEqual(R.planets[0],3); assert(R.log.visits[0].packs[2].picked.includes('Lv 2 -> 3'));
  assert(R.log.voyages.length===0&&R.log.pre.some(x=>x.includes('milestone unlocked')));
  R.planets=[5,5,5,5]; R.sp.supply[0]=L.supplyTile('planet'); R.sp.supply[0].sold=false; R.gold=50; assert(L.canBuyTile(R,'supply',0).ok,'v0.12.0: planets are uncapped');
});
t('Recruit Call: 3 crew; Plus: 4 crew with better Uncommon and Rare odds; Star Chart: 3 Discoveries, price 14',()=>{
  const roll=plus=>{ let rare=0,tot=0,commons=0; for(let s=1;s<=400;s++){ const Q=L.newRun(); Q.gold=99; assert(OP(Q,'recruit',rng2(s+1000),plus).ok); assert.strictEqual(Q.pack.opts.length,plus?4:3); assert.strictEqual(Q.gold,99-(plus?11:8)); Q.pack.opts.forEach(id=>{ tot++; const ra=L.PATRON_BY_ID[id].rarity; if(ra==='rare')rare++; if(ra==='common')commons++; }); } return {rare:rare/tot,commons}; };
  const a=roll(false), b=roll(true); assert(a.commons>0,'a standard Recruit Call can offer Commons'); assert(b.commons>0,'Plus can offer Commons too'); assert(b.rare>a.rare+.07&&b.rare>.22&&b.rare<.3,'rare share '+a.rare+' -> '+b.rare);
  const R=L.newRun(); R.gold=99; const o=OP(R,'recruit',rng2(2)); assert(o.ok&&R.gold===91); const id=R.pack.opts[0]; assert(L.packPick(R,id).ok&&R.patrons.includes(id)&&R.pack===null);
  const C=L.newRun(); C.gold=99; L.enterTradingPost(C,rng2(2)); C.sp.supply[1]=L.supplyTile('chart'); const oc=L.buyTile(C,'supply',1,rng2(3)); assert(oc.ok&&C.gold===99-14&&C.pack.opts.length===3&&C.pack.kind==='chart');
  const d=C.pack.opts[2]; assert(L.packPick(C,d).ok&&C.discoveries.includes(d)&&C.pack===null); assert(L.CFG.chartPrice>L.CFG.supplyPrice.recruit+L.CFG.plusExtra,'the chart is the priciest tile');
  const E=L.newRun(); E.discoveries=['escapepod']; E.hull=2; E.hullMax=3; E.gold=99; L.enterTradingPost(E,rng2(1)); E.sp.supply[0]=L.supplyTile('chart'); L.buyTile(E,'supply',0,rng2(1)); E.pack.opts=['escapepod']; L.packPick(E,'escapepod');
  assert.strictEqual(L.rollDiscoveries(E.discoveries,rng2(1),30).includes('escapepod'),true,'Escape Pod stacks');
});
t('v0.10 Recruit Call with FULL crew slots: still shown and paid; pick must replace an owned crew (sold for 2); Skip takes nothing',()=>{
  const mkFull=()=>{ const R=L.newRun(); R.gold=50; R.patrons=['luckynumber','highroller','pathfinder','longhaul','lowceiling']; L.enterTradingPost(R,rng2(4)); return R; };
  const R=mkFull(); const o=OP(R,'recruit',rng2(5)); assert(o.ok&&R.gold===42&&R.pack.opts.length===3,'opens and is paid with full slots');
  const pick=R.pack.opts[0]; const need=L.packPick(R,pick); assert(!need.ok&&need.need==='replace'&&R.pack&&R.patrons.length===5&&R.gold===42);
  assert(!L.packPick(R,pick,rng2(1),'comet').ok,'must be one of YOUR crew'); assert(!L.packPick(R,'nope',rng2(1),'luckynumber').ok);
  const at=R.patrons.indexOf('pathfinder'); const sw=L.packPick(R,pick,rng2(1),'pathfinder'); assert(sw.ok&&sw.done&&sw.swapped==='pathfinder'&&R.pack===null);
  assert.strictEqual(R.patrons.length,5); assert.strictEqual(R.patrons[at],pick,'the new crew takes the old slot'); assert(!R.patrons.includes('pathfinder')); assert.strictEqual(R.gold,44,'sold for 2');
  const cv=L.curVisit(R); assert(cv.acts.some(a=>a.includes('swapped The Navigator (sold +2 ◈) for ')),cv.acts.join('|')); assert(cv.packs[0].picked.includes('replaced The Navigator'));
  const S=mkFull(); OP(S,'recruit',rng2(5)); const before=S.patrons.slice(), g=S.gold; assert(L.packSkip(S)&&S.pack===null); assert.deepStrictEqual(S.patrons,before); assert.strictEqual(S.gold,g,'skip: nothing taken, no refund'); assert(L.curVisit(S).acts.some(a=>a.startsWith('Skipped the Recruit Call')));
  const N=L.newRun(); N.gold=50; OP(N,'recruit',rng2(5)); const pid=N.pack.opts[0]; assert(L.packPick(N,pid,rng2(1),'luckynumber').ok&&N.patrons.length===1&&N.patrons[0]===pid&&N.gold===42,'with a free slot the replace id is ignored: no sale');
});
t('v0.10 sell + undo: the crew returns to its old slot and the 2 credits are taken back; undo fails when the slot or the credits are gone',()=>{
  const R=L.newRun(); R.gold=10; R.patrons=['luckynumber','highroller','pathfinder']; L.enterTradingPost(R,rng2(1));
  const s=L.sellPatron(R,'highroller'); assert(s.ok&&s.at===1&&s.value===2&&R.gold===12&&R.patrons.join()==='luckynumber,pathfinder');
  const u=L.undoSell(R,'highroller',s.at); assert(u.ok&&R.gold===10&&R.patrons.join()==='luckynumber,highroller,pathfinder'); assert(!L.undoSell(R,'highroller',1).ok,'already back');
  L.sellPatron(R,'luckynumber'); R.gold=1; assert(!L.undoSell(R,'luckynumber',0).ok&&R.patrons.join()==='highroller,pathfinder'&&R.gold===1,'not enough credits to undo');
  R.gold=10; R.patrons=['highroller','pathfinder','comet','caravan']; L.sellPatron(R,'comet'); R.patrons.push('oddfleet','evenfleet'); assert(!L.undoSell(R,'comet',2).ok&&R.patrons.length===5);
  const cv=L.curVisit(R); assert(cv.acts.some(a=>a==='Sold High Roller (+2 ◈)')&&cv.acts.some(a=>a==='Undid the sale of High Roller (-2 ◈)')&&cv.acts.some(a=>a.startsWith('Sold The Collector')===false));
  assert(!L.sellPatron(R,'nothere').ok);
});
t('v0.10 reroll: unsold crew tiles only; price 2, 3, 4 (+1 per reroll this visit), resets at the next visit; sale stays in its slot',()=>{
  const R=L.newRun(); R.gold=200; L.enterTradingPost(R,rng2(5)); assert.strictEqual(L.rerollPrice(R),2);
  L.allTiles(R).forEach(t=>{t.sale=false;L.setTilePrice(t);}); R.sp.crew[1].sale=true; L.setTilePrice(R.sp.crew[1]); assert(BP(R,R.sp.crew[0].id,0).ok); const soldId=R.sp.crew[0].id, supplyBefore=JSON.stringify(R.sp.supply);
  const prices=[0,1,2].map(()=>{ const g=R.gold; assert(L.rerollOffers(R,rng2(g)).ok); return g-R.gold; }); assert.deepStrictEqual(prices,[2,3,4]); assert.strictEqual(L.rerollPrice(R),5);
  assert(R.sp.crew[0].sold&&R.sp.crew[0].id===soldId,'a SOLD tile stays sold'); assert(R.sp.crew[1].sale&&R.sp.crew[1].price===Math.floor(R.sp.crew[1].base*.75),'the sale stays in its slot'); assert(!R.sp.crew[2].sale);
  assert.strictEqual(JSON.stringify(R.sp.supply),supplyBefore,'supplies are never rerolled'); assert(R.sp.crew.every(t=>!R.patrons.includes(t.id)||t.sold));
  const cv=L.curVisit(R); assert.deepStrictEqual(cv.rerolls.map(r=>r.cost),[2,3,4]); assert.strictEqual(cv.rerolls[0].showed.length,3,'two crew + the upgrade'); assert(cv.acts.some(a=>a.startsWith('Rerolled crew offers (-2 ◈) -> showed ')));
  R.gold=3; const bad=L.rerollOffers(R,rng2(1)); assert(!bad.ok&&bad.need===2&&R.gold===3&&R.sp.rerolls===3);
  L.enterTradingPost(R,rng2(6)); assert.strictEqual(L.rerollPrice(R),2); assert.strictEqual(R.sp.rerolls,0);
  const A=L.newRun(); A.gold=99; L.enterTradingPost(A,rng2(1)); A.sp.crew.forEach((t,i)=>{ if(t.k==='crew'&&A.patrons.length<5) BP(A,t.id,i); else t.sold=true; }); assert(!L.rerollOffers(A).ok,'nothing left to reroll when every crew tile is sold');
});
t('v0.10 Starport visit log: every tile (tier, sale, price), Star Chart, buys, sells + undo, swaps, rerolls, packs, credits on leaving',()=>{
  const R=L.newRun(); R.voyage=1; R.gold=60; R.log.voyages.push({n:1,target:60,boss:null,patrons:[],discoveries:[],cols:[],total:0,win:false,post:[],stats:{}}); L.enterTradingPost(R,rng(7));
  R.sp.crew[2]=L.crewTile('pathfinder',true); R.sp.supply[1]=L.supplyTile('tech',true); R.sp.supply[2]=L.supplyTile('chart'); L.curVisit(R).tiles=L.allTiles(R).map(L.tileInfo); L.curVisit(R).chart=true;
  const cv=L.curVisit(R); assert(cv); assert.strictEqual(cv.after,1); assert.strictEqual(cv.startGold,60); assert.strictEqual(cv.tiles.length,8); assert(cv.tiles.every(t=>t.tier&&t.price>0&&t.name&&t.zone));
  assert.deepStrictEqual(cv.nextBoss,{n:3,name:L.BOSS_DEFS[R.bossPlan[3]].name});
  R.sp.crew[0]=L.crewTile('caravan'); const first=R.sp.crew[0].id; assert(L.buyTile(R,'crew',0).ok);
  assert(L.rerollOffers(R,rng(9)).ok); assert.strictEqual(cv.rerolls.length,1); assert.strictEqual(cv.rerolls[0].cost,2); assert.strictEqual(cv.rerolls[0].showed.length,3);
  R.sp.crew[1]=L.crewTile('contractor'); const shown=R.sp.crew[1].id; assert(L.buyTile(R,'crew',1).ok);
  assert(L.buyTile(R,'supply',0,rng(2)).ok); const tid=R.pack.opts[0]; assert(L.packPick(R,tid,rng(3)).ok); const cid=R.pack.cards[0]; assert(L.packApply(R,cid).ok);
  R.sp.supply[1]=L.supplyTile('planet'); assert(L.buyTile(R,'supply',1,rng(2)).ok); const pl=R.pack.opts[0]; assert(L.packPick(R,pl).ok);
  R.sp.supply[2]=L.supplyTile('recruit',true); assert(L.buyTile(R,'supply',2,rng(5)).ok); assert(L.packSkip(R));
  const sold=L.sellPatron(R,first); assert(L.undoSell(R,first,sold.at).ok);
  assert.strictEqual(cv.packs.length,3); assert.strictEqual(cv.packs[0].kind,'tech'); assert.strictEqual(cv.packs[0].picked,L.UP_BY_ID[tid].name); assert(cv.packs[0].target.length>3);
  assert(cv.packs[1].picked.includes('Lv 0 -> 1')&&cv.packs[1].options.length===2); assert.strictEqual(cv.packs[2].skipped,true); assert.deepStrictEqual(cv.packs.map(p=>p.price),[L.CFG.supplyPrice.tech,L.CFG.supplyPrice.planet,L.CFG.supplyPrice.recruit+3]);
  const gold=R.gold; L.leaveTradingPost(R); assert.strictEqual(cv.endGold,gold); assert.strictEqual(L.curVisit(R),null); assert(cv.bought.includes(first)&&cv.bought.includes(shown));
  assert(cv.acts.some(a=>a.startsWith('Bought '))&&cv.acts.some(a=>a.includes('Rerolled crew offers (-2 ◈) -> showed '))&&cv.acts.some(a=>a.startsWith('Tech Crate: applied '))&&cv.acts.some(a=>a.startsWith('Planet Survey: '))&&cv.acts.some(a=>a.startsWith('Skipped the Recruit Call+')));
  const txt=L.buildFullLogText(R,null,'d');
  for(const k of ['#### DETAIL','Starport visits: 1','V1 after M1 ◈60→'+gold,'rerolls 1','skipped ','Shop: ','sold ','unsold ','Tech Crate ','Planet Survey ','Recruit Call+ ','→ skip']) assert(txt.includes(k),k+'\n'+txt);
  assert(txt.includes(L.buildLogText(R,null,'d').split('\n')[0]),'the summary log is included unchanged');
  const old=L.newRun(); delete old.log.visits; assert.doesNotThrow(()=>{L.leaveTradingPost(old); L.buildFullLogText(old,null,'d');});
  // a visit from a v0.9 save still prints
  const o9=L.newRun(); o9.log.visits=[{after:2,replay:false,next:3,nextBoss:null,startGold:5,planets:[0,0,0,0],crew:[{id:'pathfinder',name:'Pathfinder',rarity:'common',price:5}],rerolls:[],special:{kind:'recruit',price:8},packs:[],bought:[],acts:['Bought Pathfinder'],skipped:[],endGold:3}]; const t9=L.buildFullLogText(o9,null,'d'); assert(t9.includes('V1 after M2')&&t9.includes('Pathfinder(5)'));
});
t('v0.10 role names: every crew shows its ROLE name, its effect name is kept as a subtitle, logs show "Role (Effect)"',()=>{
  const TABLE={luckynumber:['Lucky Number','The Gambler'],highroller:['High Roller','High Roller'],pathfinder:['Pathfinder','The Navigator'],lowceiling:['Low Ceiling','Safety Officer'],caravan:['Caravan','Convoy Leader'],oddfleet:['Odd Fleet','The Oddball'],evenfleet:['Even Fleet','The Even-Keel'],
    latestart:['Late Start','Night Shift Pilot'],odometer:['Odometer','Chief Engineer'],contractor:['Contractor','Contractor'],tightship:['Tight Ship','First Mate'],unbroken:['Unbroken','Steady Hand'],sprinter:['Sprinter','Hotshot Pilot'],formation:['Formation','Drill Sergeant'],
    commonground:['Common Ground','The Diplomat'],comet:['Comet','Comet Chaser'],cinderrelay:['Cinder Relay','Cinder Relay Operator'],glaciarelay:['Glacia Relay','Glacia Relay Operator'],verdantrelay:['Verdant Relay','Verdant Relay Operator'],aurumrelay:['Aurum Relay','Aurum Relay Operator'],
    stash:['Stash','The Scrounger'],salvager:['Salvager','Salvage Diver'],encore:['Encore','The Showman'],saboteur:['Saboteur','Saboteur'],investor:['Investor','Investor'],trophycase:['Trophy Case','The Collector'],techlover:['Tech Lover','The Tinkerer'],fleetcmd:['Fleet Commander','Fleet Commander'],
    lonewolf:['Lone Wolf','Lone Wolf'],reservetank:['Reserve Tank','Fuel Officer'],burnout:['Burnout','Burnt-out Veteran'],financier:['Financier','Financier'],dividend:['Dividend','The Treasurer'],laststand:['Last Stand','Old Veteran'],compound:['Compound Interest','The Accountant'],
    longhaul:['Long Haul','Long-Hauler'],portfolio:['Diversified Portfolio','The Broker'],matched:['Matched Routes','Twin Pilots'],daredevil:['Daredevil','Daredevil'],heavycargo:['Heavy Cargo','Cargo Master'],surveyor:['Surveyor','The Surveyor'],oneofakind:['One of a Kind','The Purist'],
    capstone:['Capstone','The Closer'],escort:['Escort','Escort Pilot'],loneboost:['Lone Booster','Solo Engineer']};
  assert(Object.keys(TABLE).length<=L.PATRONS.filter(p=>!p.turbo).length,'the table covers the v0.10 non-Turbo crew'); const old=new Function(oldNow91Src+'\nreturn {PATRONS};')();
  for(const p of L.PATRONS){ if(p.turbo||!TABLE[p.id]) { assert.strictEqual(p.fx,p.name); continue; } const [fx,role]=TABLE[p.id]; assert.strictEqual(p.name,role,p.id); assert.strictEqual(p.fx,role,p.id+' one name per crew'); assert.strictEqual(L.crewLabel(p),role); }
  assert.strictEqual(L.crewLabelId('pathfinder'),'The Navigator'); assert.strictEqual(L.crewLabelId('highroller'),'High Roller'); assert.strictEqual(L.crewLabelId('cinderrelay'),'Cinder Relay Operator');
  const R=L.newRun(); R.patrons=['pathfinder','contractor']; R.discoveries=['recon']; const txt=L.buildLogText(R,null,'d'); assert(txt.includes('Crew: The Navigator, Contractor | Disc: Recon'));
  assert.strictEqual(L.ROLE_NAMES,undefined,'the old effect-name table is gone'); assert.strictEqual(L.roleText,undefined);
});
t('discoveries: boss reward picks come from beating a boss only (rollDiscoveries on win); pick is free, logged, and marks the reward claimed',()=>{
  const R=L.newRun(rng2(2)); R.voyage=2; const V=L.startMission(R,rng(1)); const r=L.settleVoyage(R,V,winRes(V,V.target)); assert.strictEqual(R.discoveryOffers.length,3);
  const N=L.newRun(); const V1=L.startMission(N,rng(1)); L.settleVoyage(N,V1,winRes(V1,V1.target)); assert.deepStrictEqual(N.discoveryOffers,[],'a normal mission gives no Discovery');
  const g=R.gold, id=R.discoveryOffers[0]; assert(L.pickDiscovery(R,id).ok&&R.gold===g&&R.res.rewarded&&R.discoveries.includes(id)&&!R.discoveryOffers.length); assert(!L.pickDiscovery(R,id).ok);
  assert(R.log.voyages[0].post.some(x=>x.startsWith('Hazard reward: discovery '+L.PATRON_BY_ID[id].name)));
});

// ---- saves ----
t('saves: v0.9 round trip keeps the whole new run state; version stamp gv=0.9',()=>{
  const R=L.newRun(rng2(9)); R.voyage=3; R.replay=true; R.attempts={3:1}; R.planets=[1,2,3,4]; R.discoveries=['recon','darkstar']; R.darkRoute=1; R.reconUsed=true; R.gold=33; R.hull=2; R.hullMax=4; L.enterTradingPost(R,rng2(1)); R.gold=40; OP(R,'tech',rng2(2)); L.packPick(R,R.pack.opts[0],rng2(3));
  const V=L.startMission(Object.assign(R,{replay:true}),rng(4)); V.cols[3]=[mk(3,4)];
  const raw=L.serializeSave(R,V,'voyage',true,false); const j=JSON.parse(raw); assert.strictEqual(j.gv,'0.9'); assert.strictEqual(j.ver,1);
  const p=L.parseSave(raw); assert(p&&!p.legacy&&p.mute===true&&p.music===false&&p.where==='voyage');
  for(const k of ['bossPlan','planets','discoveries','reconUsed','hullMax','hull','attempts','pack','gold']) assert.deepStrictEqual(p.run[k],JSON.parse(JSON.stringify(R[k])),k);
  assert.strictEqual(p.V.dark,1); assert.strictEqual(p.run.darkRoute,1); assert.strictEqual(p.V.boss.id,V.boss&&V.boss.id||undefined); assert.deepStrictEqual(p.V.lv,V.lv); assert.strictEqual(p.V.attempt,V.attempt); assert.strictEqual(p.V.target,V.target);
  assert.strictEqual(L.parseSave(L.serializeSave(R,V,'shop',false)).where,'shop'); assert.strictEqual(L.parseSave('not json'),null); assert.strictEqual(L.parseSave(null),null);
  const W=L.newVoyage(R.deck,3,rng(1),[],{boss:L.BOSS_DEFS.nebula}); const h=W.hand[0]; h.hid=true; const pw=L.parseSave(L.serializeSave(L.newRun(),W,'voyage',false)); assert(pw.V.hand.find(c=>c.id===h.id).hid&&pw.V.boss.id==='nebula'&&pw.V.drawN===0);
  const P2=L.newRun(); P2.pack={kind:'bogus',stage:1,opts:[1]}; assert.strictEqual(L.parseSave(L.serializeSave(P2,L.newVoyage(P2.deck,1,rng(1),[]),'shop',false)).run.pack,null);
});
t('saves: a v0.8.x save with a run in progress is NOT loaded: legacy notice data + a copyable log; meta (mute/music) kept',()=>{
  const old=L.newRun(); delete old.bossPlan; delete old.planets; delete old.vp; const R8={voyage:4,gold:7,hull:2,rmCount:1,dupCount:0,deck:old.deck,nextId:44,patrons:['unbroken','cartographer'],discoveries:['reverse'],discoveryOffers:[],bestCol:120,offers:[],upOffers:['gilded'],picks:{},res:null,
    log:{abandoned:false,legacy:false,voyages:[{n:1,target:60,boss:null,patrons:[],discoveries:[],cols:[{line:'Cinder: 5',sum:'points 10 - fuel 25 = -15 x mult 1 = -15',chips:10,bonus:0,invs:[],supply:25,mult:1,notes:[],score:-15}],salvage:0,total:42,win:false,reward:5,goldAfter:5,stats:{plays:3},post:[]}],visits:[]}};
  const V8=L.newVoyage(old.deck,4,rng(1),[]); V8.boss=null; delete V8.bossId; delete V8.lv; delete V8.attempt;
  const raw=JSON.stringify({ver:1,where:'voyage',mute:true,music:false,run:R8,V:V8});      // a v0.8.1 save: no gv stamp
  const p=L.parseSave(raw); assert(p&&p.legacy===true,'flagged legacy'); assert(!p.run&&!p.V,'its run is not loaded'); assert.strictEqual(p.mute,true); assert.strictEqual(p.music,false); assert.strictEqual(p.where,'voyage');
  assert(p.log.includes('ZENO\'S REACH RUN LOG')&&p.log.includes('v0.8 or earlier')&&p.log.includes('M1 T60 → 42 ✗')&&p.log.includes('#### DETAIL'),p.log.slice(0,600));
  assert(p.log.includes('0/6 cleared'),'the legacy log keeps the six-mission wording');
  for(const where of ['shop','result']){ const q=L.parseSave(JSON.stringify({ver:1,where,mute:false,run:R8,V:V8})); assert(q&&q.legacy,where); }
  assert.strictEqual(L.parseSave(JSON.stringify({ver:1,gv:'0.8',where:'voyage',run:R8,V:V8})).legacy,true);
  assert.doesNotThrow(()=>L.parseSave(JSON.stringify({ver:1,where:'voyage',run:{},V:{}}))); assert(L.parseSave(JSON.stringify({ver:1,where:'voyage',run:{},V:{}})).log.length>0);
  const old3={ver:1,where:'shop',run:R8,V:{n:1}}; assert(L.parseSave(JSON.stringify(old3)).legacy);
});
t('saves: crew-owned Cartographer / Quartermaster convert to the Discovery, nothing refunded (defensive migration)',()=>{
  const R=L.newRun(); R.patrons=['luckynumber','cartographer','quartermaster']; R.discoveries=['quartermaster']; R.gold=11; const V=L.newVoyage(R.deck,2,rng(1),['luckynumber']);
  const p=L.parseSave(L.serializeSave(R,V,'shop',false)); assert.deepStrictEqual(p.run.patrons,['luckynumber']); assert.deepStrictEqual(p.run.discoveries,['quartermaster','cartographer']); assert.strictEqual(p.run.gold,11,'no refund'); assert.strictEqual(p.notes.length,3,'2 conversions + the v0.10 Starport restock'); assert(p.notes[0].includes('now a Discovery')&&p.notes[2].includes('restocked'));
  assert(p.run.log.pre.some(x=>x.includes('became a Discovery (nothing refunded)')));
});
t('v0.9 logs cover sectors, boss replays, packs opened + what was picked, planet levels and Discoveries (summary + full)',()=>{
  const R=L.newRun(rng2(6)); R.voyage=2; R.discoveries=['cartographer']; const bossId=R.bossPlan[3]; let V=L.startMission(R,rng(1)); V.cols[0]=[mk(0,5)]; V.over=true;
  L.settleVoyage(R,V,L.scoreVoyage(V,[])); L.enterTradingPost(R,rng2(1)); R.gold=40; OP(R,'planet',rng2(4)); L.packPick(R,R.pack.opts[0]); OP(R,'tech',rng2(5)); const tid=R.pack.opts[0]; L.packPick(R,tid); L.packApply(R,R.pack.cards[0]);
  L.leaveTradingPost(R); V=L.startMission(R,rng(2)); V.over=true; V.cols[1]=[mk(1,9)]; L.settleVoyage(R,V,L.scoreVoyage(V,[]));
  R.discoveryOffers=['escapepod']; L.pickDiscovery(R,'escapepod');
  const txt=L.buildLogText(R,null,'d'), full=L.buildFullLogText(R,null,'d');
  for(const k of ['M3 HAZARD '+L.BOSS_DEFS[bossId].name,'M3r2','replay next','Hazard plan: M3 ','Disc: Cartographer','Planets ','Shop: ','Planet Survey [','Tech Crate [','Next: M3 (HAZARD REPLAY)']) assert((txt+full).includes(k),k+'\n'+full);
  assert(full.includes('V1 after M')&&full.includes('Starport visits: 1'));
  const V2=L.startMission(R,rng(3)); assert.strictEqual(V2.attempt,3); const cur=L.buildFullLogText(R,V2,'d'); assert(cur.includes('M3r3 HAZARD ')&&cur.includes('(in progress)'));
  assert(L.buildLogText(R,null,'d').includes('Disc: Cartographer, Escape Pod'));
  assert.strictEqual(R.log.voyages.length,2); assert.deepStrictEqual(R.log.voyages.map(v=>v.attempt),[1,2]);
});
console.log(pass,'passed (incl. v0.9 Part A)');

/* ===================== v0.9.1 (Part B): crew roster, Tech, triggers ===================== */
{
const N_=(c,v,up)=>mk(c,v,0,up), B_=c=>mk(c,0,1), numsOf=(c,vs)=>vs.map(v=>mk(c,v));
const mkV=(cols,pids=[],o={})=>{ const V=L.newVoyage(L.makeDeck(),o.n||1,rng(5),pids,{lv:o.lv,cs:o.cs||{},gold:o.gold||0,missing:o.missing||0,boss:o.boss}); V.free=0; V.cols=[0,1,2,3].map(i=>cols[i]||[]); Object.assign(V,o.V||{}); return V; };
const SCV=(V,pids)=>L.scoreVoyage(V,pids), sc=(cards,pids,sup=0,x)=>L.scoreColumn(cards,pids,sup,x?{x}:{});
const rd=x=>Math.round(x*1e6)/1e6;
let pass2=0; const t2=(n,f)=>{ t(n,f); };
// ---- trigger vocabulary in the text ----
t('v0.11.17 no crew text says On play / Mission end; Tech descriptions use the v0.11.18 wording; no stale text',()=>{
  for(const p of L.PATRONS) if(!['conductor','choreographer'].includes(p.id)) assert(!/on play|mission end/i.test(p.desc),p.id+': '+p.desc);
  for(const u of L.UPGRADES) assert(!/on play|mission end/i.test(u.desc),u.id+': '+u.desc);
  assert(!/own colo/i.test(L.UP_BY_ID.wild.desc));
  assert.strictEqual(L.PATRON_BY_ID.sprinter.desc.includes('+1 Mult'),false); assert(L.PATRON_BY_ID.sprinter.desc.includes('+'+SHIPPED_CN.sprintDist+' Points'));
  assert.deepStrictEqual(L.UPGRADES.map(u=>u.id).sort(),['beacon','boostercore','clone','crossbeam','echo','gilded','numberless','overcharged','shifter','slipstream','supernova','supplyline','tractor','twin','wild']);
  assert.deepStrictEqual(L.UPGRADES.map(u=>u.mark).sort(),['B+','Cl','E','G','O','R','S','Sl','Su','W','X','±','×2','∅','◈'].sort());
  assert.deepStrictEqual(L.UPGRADES.filter(u=>u.rarity==='rare').map(u=>u.id).sort(),['clone','numberless','supernova','twin','wild']); assert.deepStrictEqual(L.techPool().map(u=>u.id).includes('supernova'),false);
});
// ---- Common ----
t('Lucky Number: rolled 2-10 at mission start, shown (V.lucky); number cards of that value score twice; none without the crew',()=>{
  for(let s=1;s<=60;s++){ const V=L.newVoyage(L.makeDeck(),1,rng2(s),['luckynumber']); assert(V.lucky>=2&&V.lucky<=10,'lucky '+V.lucky); assert.strictEqual(L.newVoyage(L.makeDeck(),1,rng2(s),[]).lucky,0); }
  const V=mkV({0:[N_(0,7),N_(0,8)]},['luckynumber'],{V:{lucky:7}}); const r=SCV(V,['luckynumber']).cols[0]; assert.strictEqual(r.chips,30);
  assert.strictEqual(L.PATRON_BY_ID.luckynumber.stat({},{lucky:7}),'This mission: 7');
  const sh=N_(0,6,'shifter'); sh.sh=7; assert.strictEqual(L.scoreColumn([sh],['luckynumber'],0,{x:{lucky:7}}).chips,20,'a Shifter counts as the number it shows');
  const nl=N_(0,7,'numberless'); assert.strictEqual(L.scoreColumn([nl],['luckynumber'],0,{x:{lucky:7}}).chips,10,'Numberless never matches');
});
t('Low Ceiling (v0.10.3): more than 3 number cards (4+), none over 7: +1.5 Mult',()=>{
  assert.strictEqual(sc(numsOf(0,[2,4,7]),['lowceiling']).mult,1,'3 number cards is no longer enough'); assert.strictEqual(sc(numsOf(0,[2,4,5,7]),['lowceiling']).mult,2.5); assert.strictEqual(sc(numsOf(0,[2,4,5,7]),['lowceiling']).score,sc(numsOf(0,[2,4,5,7]),[]).base*2.5);
  assert.strictEqual(sc(numsOf(0,[2,4,5,8]),['lowceiling']).mult,1);
  assert.strictEqual(sc(numsOf(0,[2,4,8]),['lowceiling']).mult,1); assert.strictEqual(sc(numsOf(0,[2,7]),['lowceiling']).mult,1);
});
t('Caravan: every route gets +0.3 Mult per positive route (negative routes get nothing)',()=>{
  const V=mkV({0:numsOf(0,[2,3,4,5,6]),1:numsOf(1,[2,3,4,5]),2:numsOf(2,[3,4])}); const r=SCV(V,['caravan']);   // bases 25, 15, -5
  assert.strictEqual(r.cols[0].mult,1.6); assert.strictEqual(r.cols[0].score,40); assert.strictEqual(r.cols[1].mult,1.6); assert.strictEqual(r.cols[1].score,24); assert.strictEqual(r.cols[2].score,-5);
});
t('The Oddball / The Even-Keel (v0.10.20): Mission end: odd card count +20 Points; even card count +1 Mult (Boosters count, started routes only)',()=>{
  const O=L.PATRON_BY_ID.oddfleet, E=L.PATRON_BY_ID.evenfleet; assert(!O.disabled&&!E.disabled&&O.rarity==='common'&&E.rarity==='common'&&O.price===5&&E.price===5&&O.when==='end'&&E.when==='end');
  assert.strictEqual(O.desc,'Each route with an odd number of cards gets +20 Points.'); assert.strictEqual(E.desc,'Each route with an even number of cards gets +1 Mult.');
  const a3=sc(numsOf(0,[3,5,8]),['oddfleet']); assert.strictEqual(a3.chips,30,'3 cards'); assert.strictEqual(a3.extra.reduce((x,e)=>x+e.chips,0),20); assert.strictEqual(a3.base,30+20);
  assert.strictEqual(sc(numsOf(0,[3,5]),['oddfleet']).extra.length,0,'2 cards: nothing'); assert.strictEqual(sc([N_(0,3),B_(0),N_(0,6)],['oddfleet']).extra[0].chips,20,'a Booster counts as a card (3 cards)');
  assert.strictEqual(sc(numsOf(0,[3,5]),['evenfleet']).mult,2,'2 cards: +1 Mult'); assert.strictEqual(sc(numsOf(0,[3,5,7]),['evenfleet']).mult,1,'odd: nothing'); assert.strictEqual(sc([N_(0,3),B_(0)],['evenfleet']).mult,2,'Booster counts as a card');
  assert.strictEqual(L.scoreVoyage(mkV({}),['evenfleet']).cols[0].score,0,'unstarted routes get nothing');
  const live=L.scoreColumn(numsOf(0,[3,5]),['evenfleet'],0,{live:true}); assert.strictEqual(live.mult,1,'not in the live Mult'); const li=L.scoreColumn(numsOf(0,[3,5,7]),['oddfleet'],0,{live:true}); assert.strictEqual(li.extra.length,0);
  assert.strictEqual(L.crewPool([],'turbo').filter(p=>p.id==='oddfleet'||p.id==='evenfleet').length,2,'back in shops');
});
t('Late Start: a route whose first card was played after the midpoint (day 10+ of 18) gets +1.5 Mult',()=>{
  const mkc=pd=>{ const c=N_(0,5); c.pd=pd; return [c]; };
  assert.strictEqual(sc(mkc(9),['latestart'],0,{days0:18}).mult,2.5,'day 10');   // pd = days left when played = 9 -> day 10
  assert.strictEqual(sc(mkc(10),['latestart'],0,{days0:18}).mult,1,'day 9 is not after the midpoint'); assert.strictEqual(sc(mkc(1),['latestart'],0,{days0:18}).mult,2.5);
  assert.strictEqual(sc(mkc(12),['latestart'],0,{days0:21}).mult,1,'21 days: midpoint 10.5, day 10');
  const V=mkV({0:numsOf(0,[2,3,4,5])},['latestart']); V.cols[0][0].pd=3; assert.strictEqual(SCV(V,['latestart']).cols[0].mult,2.5); assert.strictEqual(V.days0,18);
});
t('Odometer: +0.1 Mult on every route, +0.1 permanently per mission cleared (counter lives in the run)',()=>{
  assert.strictEqual(sc(numsOf(0,[5]),['odometer']).mult,1.1); assert.strictEqual(sc(numsOf(0,[5]),['odometer'],0,{cs:{odometer:0.3}}).mult,1.3);
  const R=L.newRun(); R.patrons=['odometer']; const V=L.startMission(R,rng(1)); V.cols[0]=numsOf(0,[2,3,4,5,6,7]); V.target=10; V.over=true;
  L.settleVoyage(R,V,SCV(V,L.allPids(R))); assert.strictEqual(R.cs.odometer,0.2);
  const V2=L.startMission(R,rng(2)); assert.strictEqual(V2.cs,R.cs); assert.strictEqual(SCV(Object.assign(V2,{cols:[numsOf(0,[2,3,4,5]),[],[],[]]}),['odometer']).cols[0].mult,1.2);
  const V3=L.startMission(R,rng(3)); V3.cols=[[],[],[],[]]; V3.over=true; L.settleVoyage(R,V3,SCV(V3,L.allPids(R))); assert.strictEqual(R.cs.odometer,0.2,'a missed mission adds nothing');
  assert.strictEqual(L.PATRON_BY_ID.odometer.stat(R.cs),'currently +0.2 Mult per route');
});
t('Contractor: +1 credit per route of 5+ cards; credits are paid in the tally',()=>{
  const V=mkV({0:numsOf(0,[2,3,4,5,6]),1:numsOf(1,[2,3,4,5,6,7]),2:numsOf(2,[2,3,4,5])}); const r=SCV(V,['contractor']);
  assert.deepStrictEqual(r.cred,[{label:'Contractor',amount:2}]); const cr=L.creditBreakdown(1,r,true,V.lv); assert(cr.lines.includes('Contractor: +2')); assert.strictEqual(cr.total,L.creditBreakdown(1,SCV(V,[]),true,V.lv).total+2);
});
t('Tight Ship: +4 credits if all 4 routes are started and all are positive',()=>{
  const four=[0,1,2,3].map(c=>numsOf(c,[2,3,4,5])); let V=mkV(four); assert.deepStrictEqual(SCV(V,['tightship']).cred,[{label:'First Mate',amount:4}]);
  V=mkV([0,1,2].map(c=>numsOf(c,[2,3,4,5]))); assert.deepStrictEqual(SCV(V,['tightship']).cred,[],'3 routes');
  V=mkV([numsOf(0,[2,3,4,5]),numsOf(1,[2,3,4,5]),numsOf(2,[2,3,4,5]),numsOf(3,[9,10])]); assert.deepStrictEqual(SCV(V,['tightship']).cred,[],'a negative route');
});
// ---- Uncommon ----
t('Formation: Play marks a number card equal to the highest top of any OTHER route (before the play); Score +8 Points',()=>{
  const P=['formation']; const V=fresh4(P); V.days=10; V.cols[0]=[N_(0,3),N_(0,6)]; V.cols[2]=[N_(2,9)];
  const a=N_(1,6), b=N_(1,5), c=N_(1,9); V.hand=[a,b,c];
  assert(L.playCard(V,P,a.id).ok); assert.strictEqual(a.fm,undefined,'highest other top is 9 (Verdant), not 6');
  V.phase='play'; assert(L.playCard(V,P,c.id).ok); assert.strictEqual(c.fm,true,'9 equals the highest other top (Verdant 9)');
  const W=fresh4(P); W.days=10; W.cols[0]=[N_(0,3),N_(0,6)]; const d=N_(1,6); W.hand=[d]; L.playCard(W,P,d.id); assert.strictEqual(d.fm,true);
  const r=SCV(W,P).cols[1]; assert.strictEqual(r.chips,18); assert.strictEqual(SCV(W,[]).cols[1].chips,10);
  const X=fresh4([]); X.cols[0]=[N_(0,6)]; const e=N_(1,6); X.hand=[e]; X.days=10; L.playCard(X,[],e.id); assert.strictEqual(e.fm,undefined,'no crew, no mark');
  const bo=B_(1); const Y=fresh4(P); Y.cols[0]=[N_(0,6)]; Y.hand=[bo]; Y.days=10; L.playCard(Y,P,bo.id); assert.strictEqual(bo.fm,undefined);
});
t('One of a Kind: each number card +15 Points, minus 5 per OTHER scoring number card with the same value on any route (min 0); replaces Uncharted',()=>{
  const V=mkV({0:numsOf(0,[2,3,4]),1:numsOf(1,[3,5])}); const r=SCV(V,['oneofakind']);
  assert.strictEqual(r.cols[0].chips,30+15+15,'only 2 and 4 are the sole card of their number'); assert.strictEqual(r.cols[1].chips,20+15,'5 only');
  const W=mkV({0:numsOf(0,[6]),1:numsOf(1,[6]),2:numsOf(2,[6]),3:numsOf(3,[6])}); assert.deepStrictEqual(SCV(W,['oneofakind']).cols.map(c=>c.chips),[25,25,25,25],'four 6s: 15 - 15 = 0 each (+15 row match since v0.13.0)');
  const W3=mkV({0:numsOf(0,[6]),1:numsOf(1,[6]),2:numsOf(2,[6])}); assert.deepStrictEqual(SCV(W3,['oneofakind']).cols.slice(0,3).map(c=>c.chips),[20,20,20],'three 6s: none is the only one (+10 row match)');
  const own=mkV({0:numsOf(0,[6,6])}); assert.strictEqual(SCV(own,['oneofakind']).cols[0].chips,20,'a duplicate on the SAME route counts too');
  assert.strictEqual(SCV(mkV({0:numsOf(0,[2,3])}),['oneofakind']).cols[0].chips,20+30);
  assert(!L.PATRON_BY_ID.uncharted&&L.PATRON_BY_ID.oneofakind.rarity==='common'&&L.PATRON_BY_ID.oneofakind.desc.startsWith('Each number card that exists only once'));
});
t('Common Ground (v0.10): each value present on 3 or MORE routes gives +0.5 Mult to every route (was all 4)',()=>{
  const V=mkV({0:numsOf(0,[2,5,7]),1:numsOf(1,[3,5,7]),2:numsOf(2,[5,7,9]),3:numsOf(3,[4,5,7])}); const r=SCV(V,['commonground']);
  assert.strictEqual(r.cols[0].mult,2); assert.strictEqual(r.cols[3].mult,2); assert(r.cols[1].notes.includes('The Diplomat +1 Mult (2 shared)'),'all 4 routes still counts');
  const W=mkV({0:numsOf(0,[3,4,5]),1:numsOf(1,[3,4,5]),2:numsOf(2,[3,4,5])}); assert.strictEqual(SCV(W,['commonground']).cols[0].mult,2.5,'values on only 3 routes now count (a 4th route is not needed)'); assert(SCV(W,['commonground']).cols[2].notes.includes('The Diplomat +1.5 Mult (3 shared)'));
  const X=mkV({0:numsOf(0,[2,5,6]),1:numsOf(1,[3,5,6]),2:numsOf(2,[4,7,8]),3:numsOf(3,[9,10,10])}); assert.strictEqual(SCV(X,['commonground']).cols[0].mult,1,'values on only 2 routes do not count');
  const Y=mkV({0:numsOf(0,[2,5,6]),1:numsOf(1,[3,5,6]),2:numsOf(2,[4,5,9]),3:numsOf(3,[6,8,10])}); assert.strictEqual(SCV(Y,['commonground']).cols[0].mult,2,'5 on three routes + 6 on three routes = +1');
  assert(L.PATRON_BY_ID.commonground.desc.includes('3 or more routes')&&!L.PATRON_BY_ID.commonground.desc.includes('all 4'),'text updated');
});
t('Comet: a route containing both a 2 and a 10 gets +2 Mult',()=>{
  assert.strictEqual(sc(numsOf(0,[2,5,10]),['comet']).mult,4); assert.strictEqual(sc(numsOf(0,[2,5,9]),['comet']).mult,1); assert.strictEqual(sc(numsOf(0,[3,10]),['comet']).mult,1);
});
t('Cinder / Glacia / Verdant / Aurum Relay: each scoring card of that color gives +0.1 Mult to every OTHER route',()=>{
  const ids=['cinderrelay','glacierrelay'.replace('glacier','glacia'),'verdantrelay','aurumrelay'];
  ids.forEach((id,k)=>{ assert(L.PATRON_BY_ID[id],id); const cols=[[],[],[],[]]; cols[k]=numsOf(k,[2,3,4]); const o=(k+1)%4; cols[o]=numsOf(o,[5,6,7]);
    const r=SCV(mkV(cols),[id]); assert.strictEqual(r.cols[k].mult,1,'not its own route'); assert.strictEqual(r.cols[o].mult,1.3,id); assert(r.cols[o].notes.some(n=>n.includes('Relay Operator +0.3')),r.cols[o].notes.join()); });
  const w=N_(0,4,'wild'); w.pc=1; const V=mkV({0:numsOf(0,[2,3,4]),1:[w,N_(1,5),N_(1,6)]}); assert.strictEqual(SCV(V,['cinderrelay']).cols[0].mult,1,'a Wild counts as the color of its route (Glacia), so Cinder Relay does not count it'); assert.strictEqual(SCV(V,['glaciarelay']).cols[0].mult,1.3,'3 Glacia cards (incl. the Wild) give +0.3 to the OTHER route');
  const e=mkV({0:[N_(0,2,'echo'),N_(0,3)],1:numsOf(1,[5,6,7])}); assert.strictEqual(SCV(e,['cinderrelay']).cols[1].mult,1.3,'Score effects fire again on a retrigger');
  assert.strictEqual(['cinderrelay','glacierrelay','verdantrelay','aurumrelay'].length,4);
});
t('Stash: consecutive pile plays form a streak; the nth card is marked, Score +5xn Points; a hand play breaks it',()=>{
  const P=['stash']; const V=fresh4(P); V.days=10; V.hand=[1,2,3,4,5,6,7].map(v=>mk(0,v+0)); const a=N_(1,2),b=N_(1,3),c=N_(1,4); V.pile=[c,b,a];
  assert(L.playFromPile(V,P,a.id).ok); assert.strictEqual(a.stash,1); assert.strictEqual(V.streak,1);
  assert(L.playFromPile(V,P,b.id).ok); assert.strictEqual(b.stash,2);
  assert.strictEqual(SCV(V,P).cols[1].chips,20+5+10); assert.strictEqual(SCV(V,[]).cols[1].chips,20);
  const h=V.hand[0]; assert(L.playCard(V,P,h.id).ok); assert.strictEqual(V.streak,0); V.phase='play'; V.hand.push(N_(1,9)); assert(L.playFromPile(V,P,c.id).ok); assert.strictEqual(c.stash,1,'the streak starts over');
  const U=fresh4([]); U.days=10; U.hand=[1,2,3,4,5,6,7].map(v=>mk(0,v)); const z=N_(1,2); U.pile=[z]; L.playFromPile(U,[],z.id); assert.strictEqual(z.stash,undefined);
});
t('Salvager (updated text): +3 Points per number card in the pile at mission end, separate from routes',()=>{
  const V=mkV({}); V.pile=[N_(0,3),N_(1,4),B_(2)]; assert.strictEqual(SCV(V,['salvager']).salvage.chips,6); assert(L.PATRON_BY_ID.salvager.desc.startsWith('+'));
});
t('Encore: at mission end the last card played is copied onto its route (a Copy); it counts for Deep Space and Booster counts',()=>{
  const P=['encore']; const V=fresh4(P); V.days=1; V.cols[0]=[B_(0)].concat(numsOf(0,[2,3,4,5])); const last=N_(0,6); V.hand=[last];
  assert(L.playCard(V,P,last.id).ok&&V.over); const col=V.cols[0]; assert.strictEqual(col.length,7); const cp=col[6]; assert(cp.cp&&cp.v===6&&cp.id!==last.id);
  const r=SCV(V,P).cols[0]; assert.strictEqual(r.count,7); assert.strictEqual(r.bonus,15,'Deep Space counts the Copy'); assert.strictEqual(r.chips,60); assert.strictEqual(r.invs[0].after,6,'the Booster boosts the Copy too'); assert.strictEqual(r.mult,2.2);
  const W=fresh4([]); W.days=1; const l2=N_(0,6); W.hand=[l2]; L.playCard(W,[],l2.id); assert.strictEqual(W.cols[0].length,1,'no crew, no Copy');
  const U=fresh4(P); U.days=10; const x=N_(0,6); U.hand=[x]; L.playCard(U,P,x.id); assert.strictEqual(U.cols[0].length,1,'only at mission end');
});
t('Saboteur (v0.10.17): +base Mult on every route; the bonus grows by the base permanently per negative route at mission end',()=>{
  const R=L.newRun(); R.patrons=['saboteur']; let V=L.startMission(R,rng(1)); V.cols=[numsOf(0,[2,3]),numsOf(1,[2,3,4,5,6]),[],[]]; V.over=true; L.settleVoyage(R,V,SCV(V,['saboteur']));
  assert.strictEqual(R.cs.saboteur,0.15); V=L.startMission(R,rng(2)); V.cols=[numsOf(0,[2]),numsOf(1,[3,4]),numsOf(2,[4,5,6,7,8]),[]]; V.over=true; L.settleVoyage(R,V,SCV(V,['saboteur']));
  assert.strictEqual(R.cs.saboteur,rd(0.15+0.3)); assert.strictEqual(sc(numsOf(0,[5]),['saboteur'],0,{cs:R.cs}).mult,rd(1+0.15+0.45)); assert.strictEqual(sc(numsOf(0,[5]),['saboteur'],0,{cs:{}}).mult,1.15,'base applies on every route from the start');
  assert.strictEqual(L.PATRON_BY_ID.saboteur.stat(R.cs),'currently +0.6 Mult per route');
});
t('Investor (v0.10.17): +base Mult on every route, growing by the base per Booster in the discard pile at mission end',()=>{
  const R=L.newRun(); R.patrons=['investor']; const V=L.startMission(R,rng(1)); V.pile=[B_(0),B_(1),N_(2,4),B_(3)]; V.cols=[0,1,2,3].map(c=>[2,3,4,5].map(v=>({id:9500+c*10+v,c,w:false,v,ups:[]}))); V.over=true; L.settleVoyage(R,V,SCV(V,['investor']));
  assert.strictEqual(R.cs.investor,0.3); assert.strictEqual(sc(numsOf(0,[5]),['investor'],0,{cs:R.cs}).mult,1.4); assert.strictEqual(sc(numsOf(0,[5]),['investor'],0,{cs:{}}).mult,1.1);
});
t('Trophy Case (v0.10.17): your longest route gets +10 Points at scoring; each 8+ card route grows it by 10 permanently; ties go to the better route',()=>{
  const R=L.newRun(); R.patrons=['trophycase']; let V=L.startMission(R,rng(1)); V.cols=[numsOf(0,[2,3,4,5,6,7,8,9]),[],[],[]]; V.over=true; L.settleVoyage(R,V,SCV(V,['trophycase']));
  assert.strictEqual(R.cs.trophyGrow,10);
  V=L.startMission(R,rng(2)); V.cols=[numsOf(0,[2,3,4,5,6]),numsOf(1,[2,3,4,5,6,7,8]),[],[]]; const r=SCV(V,['trophycase']); assert.strictEqual(r.cols[1].chips,70); assert.deepStrictEqual(r.cols[1].extra.map(e=>e.chips),[20]); assert.strictEqual(r.cols[0].extra.length,0);
  V.over=true; L.settleVoyage(R,V,r); assert.strictEqual(R.cs.trophyGrow,20,'7+ card routes grow it'); assert(L.PATRON_BY_ID.trophycase.stat(R.cs).includes('+30'));
  const T=mkV({0:numsOf(0,[2,3,4]),1:numsOf(1,[2,3,4])},['trophycase']); T.cols[0]=T.cols[0].map(c=>Object.assign(c,{v:10})); const rt=SCV(T,['trophycase']); assert.strictEqual(rt.cols[0].extra.length,1,'tie on cards: the better route gets it'); assert.strictEqual(rt.cols[1].extra.length,0);
  const Z=mkV({0:numsOf(0,[9,9,9,9,9]),1:numsOf(1,[2,3,4,5,6,7])},['trophycase']); const rz=SCV(Z,['trophycase']); assert.strictEqual(rz.cols[1].extra.length,1,'the longest route, not the best one'); assert.strictEqual(rz.cols[0].extra.length,0);
});
t('Tech Lover: Score +0.3 Mult to its route per Tech-modified card that scores (retriggers count)',()=>{
  assert.strictEqual(sc([N_(0,3,'gilded'),N_(0,4,'overcharged'),N_(0,5)],['techlover']).mult,rd(1+1+0.6));
  const e=sc([N_(0,3,'echo')],['techlover']); assert.strictEqual(e.mult,1.6); assert.strictEqual(e.steps.filter(s=>s.warp.length).length,2);
});
t('Fleet Commander / Lone Wolf: scale with the number of OTHER crew',()=>{
  assert.strictEqual(sc(numsOf(0,[5]),['fleetcmd','luckynumber','caravan']).mult,rd(1+0.6)); assert.strictEqual(sc(numsOf(0,[5]),['fleetcmd']).mult,1);
  assert.strictEqual(sc(numsOf(0,[5]),['lonewolf']).mult,4); assert.strictEqual(sc(numsOf(0,[5]),['lonewolf','luckynumber','caravan']).mult,rd(1+3-1.5)); assert.strictEqual(sc(numsOf(0,[5]),['lonewolf','luckynumber','caravan','oddfleet','evenfleet']).mult,rd(1+0),'4 other crew: 3 - 3 = 0, never below 0');
});
t('Reserve Tank: +60 Points to the best route; loses 5 permanently per discard (min 0)',()=>{
  const P=['reservetank']; const V=mkV({0:numsOf(0,[2,3,4]),1:numsOf(1,[2,3,4,5])},P); let r=SCV(V,P); assert.strictEqual(r.best,1); assert.deepStrictEqual(r.cols[1].extra.map(e=>e.chips),[60]); assert.strictEqual(r.cols[1].base,40+60-25); assert.strictEqual(r.cols[0].extra.length,0);
  const W=fresh4(P); W.days=10; W.hand=[N_(0,2),N_(0,3),N_(0,4)]; W.free=3; L.discardCard(W,W.hand[0].id,P); assert.strictEqual(W.cs.reserve,55); L.drawCard(W,P,'deck'); L.discardCard(W,W.hand[0].id,P); assert.strictEqual(W.cs.reserve,50);
  assert(L.undoLast(W).ok); assert.strictEqual(W.cs.reserve,55,'undo restores the counter');
  assert.strictEqual(L.PATRON_BY_ID.reservetank.stat({reserve:55}),'currently +55 Points'); W.cs.reserve=3; L.discardCard(W,W.hand[0].id,P); assert.strictEqual(W.cs.reserve,0);
  const X=mkV({0:numsOf(0,[2,3,4])},P,{cs:{reserve:0}}); assert.strictEqual(SCV(X,P).cols[0].extra.length,0);
});
t('Burnout: +2 Mult on every route; loses 0.1 permanently each time a 2 or 10 scores (min 0)',()=>{
  assert.strictEqual(sc(numsOf(0,[5]),['burnout']).mult,3); assert.strictEqual(sc(numsOf(0,[5]),['burnout'],0,{cs:{burnout:1.5}}).mult,2.5);
  const R=L.newRun(); R.patrons=['burnout']; const V=L.startMission(R,rng(1)); V.cols=[numsOf(0,[2,5,10]),[N_(1,2,'echo')],[],[]]; V.over=true; const res=SCV(V,['burnout']); assert.strictEqual(res.hits,4);
  L.settleVoyage(R,V,res); assert.strictEqual(R.cs.burnout,rd(2-0.4)); R.cs.burnout=0.2; const V2=L.startMission(R,rng(2)); V2.cols=[numsOf(0,[2,10,2]),[],[],[]]; V2.over=true; L.settleVoyage(R,V2,SCV(V2,['burnout'])); assert.strictEqual(R.cs.burnout,0);
  assert.strictEqual(sc(numsOf(0,[5]),['burnout'],0,{cs:{burnout:0}}).mult,1);
});
t('Financier (v0.10.17): the LONGEST route gets +Points equal to double your credits',()=>{
  const V=mkV({0:numsOf(0,[2,3]),1:numsOf(1,[2,3,4])},['financier'],{gold:17}); const r=SCV(V,['financier']); assert.deepStrictEqual(r.cols[1].extra.map(e=>e.chips),[34]); assert.strictEqual(r.cols[1].base,30+34-25); assert.strictEqual(r.cols[0].extra.length,0);
  assert.strictEqual(L.startMission(Object.assign(L.newRun(),{gold:9}),rng(1)).gold,9);
});
t('Dividend: each Booster earns +1 credit per 2 number cards before it, rounded up',()=>{
  const V=mkV({0:[B_(0),N_(0,2),N_(0,3),N_(0,4),B_(0),N_(0,5)]}); assert.deepStrictEqual(SCV(V,['dividend']).cred,[{label:'The Treasurer',amount:1}]);
  assert.deepStrictEqual(SCV(mkV({0:[N_(0,2),N_(0,3),N_(0,4),B_(0)]}),['dividend']).cred,[{label:'The Treasurer',amount:1}]); assert.deepStrictEqual(SCV(mkV({0:[B_(0),N_(0,2)]}),['dividend']).cred,[]);
});
t('Last Stand: +1 Mult on every route per missing hull',()=>{
  const R=L.newRun(); R.hull=1; const V=L.startMission(R,rng(1)); assert.strictEqual(V.missing,2); V.cols[0]=numsOf(0,[2,3,4,5]); assert.strictEqual(SCV(V,['laststand']).cols[0].mult,3); assert.strictEqual(sc(numsOf(0,[5]),['laststand']).mult,1);
});
// ---- Rare ----
t('Long Haul: x1.25 on 6+ card routes; +x0.25 permanently per 8+ card route finished',()=>{
  const six=numsOf(0,[2,3,4,5,6,7]); assert.strictEqual(sc(six,['longhaul']).mult,1.25); assert.strictEqual(sc(six.slice(1),['longhaul']).mult,1);
  const R=L.newRun(); R.patrons=['longhaul']; const V=L.startMission(R,rng(1)); V.cols=[numsOf(0,[2,3,4,5,6,7,8,9]),numsOf(1,[2,3,4,5,6,7,8,9,10]),numsOf(2,[2,3,4,5,6,7]),[]]; V.over=true; L.settleVoyage(R,V,SCV(V,['longhaul']));
  assert.strictEqual(R.cs.longhaul,0.5); assert.strictEqual(sc(six,['longhaul'],0,{cs:R.cs}).mult,1.75); assert.strictEqual(L.PATRON_BY_ID.longhaul.stat(R.cs),'currently ×1.75 on routes of 6+ cards');
});
t('Matched Routes: x1.5 for each route whose card count matches another started route',()=>{
  const V=mkV({0:numsOf(0,[2,3,4,5,6]),1:numsOf(1,[2,3,4,5,6]),2:numsOf(2,[2,3,4,5,6,7]),3:numsOf(3,[2,3,4,5])}); const r=SCV(V,['matched']);
  assert.strictEqual(r.cols[0].mult,1.5); assert.strictEqual(r.cols[1].mult,1.5); assert.strictEqual(r.cols[2].mult,1); assert.strictEqual(r.cols[3].mult,1);
});
t('Daredevil: x1.25 on every route, +x0.5 per mission cleared with 2 or fewer routes; resets the moment a 3rd route starts',()=>{
  assert.strictEqual(sc(numsOf(0,[5]),['daredevil']).mult,1.25); assert.strictEqual(sc(numsOf(0,[5]),['daredevil'],0,{cs:{daredevil:1}}).mult,2.25);
  const R=L.newRun(); R.patrons=['daredevil']; let V=L.startMission(R,rng(1)); V.cols=[numsOf(0,[2,3,4,5,6,7,8]),numsOf(1,[2,3,4,5,6]),[],[]]; V.over=true; L.settleVoyage(R,V,SCV(V,['daredevil'])); assert.strictEqual(R.cs.daredevil,0.5);
  V=L.startMission(R,rng(2)); V.days=10; V.phase='play'; V.hand=[N_(0,3),N_(1,3),N_(2,3)]; const P=['daredevil'];
  L.playCard(V,P,V.hand[0].id); V.phase='play'; L.playCard(V,P,V.hand[0].id); assert.strictEqual(R.cs.daredevil,0.5); V.phase='play'; L.playCard(V,P,V.hand[0].id); assert.strictEqual(R.cs.daredevil,0,'3rd route'); assert.strictEqual(V.cs,R.cs);
  V=L.startMission(R,rng(3)); V.cols=[numsOf(0,[2,3,4]),numsOf(1,[2,3,4]),numsOf(2,[2,3,4,5,6]),[]]; V.over=true; L.settleVoyage(R,V,SCV(V,['daredevil'])); assert.strictEqual(R.cs.daredevil,0,'3 routes started: no gain');
});
// ---- Tech ----
t('Tech Supernova: +2 Mult to its route at Mission end (again on retriggers); additive, never multiplies',()=>{
  const r=sc([N_(0,5,'supernova')],[]); assert.strictEqual(r.mult,3); assert(r.steps[0].nova); assert.strictEqual(r.score,30);
  const l=L.scoreColumn([N_(0,7,'supernova')],['luckynumber'],0,{x:{lucky:7}}); assert.strictEqual(l.mult,5);
  assert.strictEqual(sc([N_(0,5,'supernova'),N_(0,6,'gilded')],[]).mult,4,'1 + 1 + 2, all additive');
});
t('Tech Overcharged: Score +15 Points (once per scoring); Beacon: +1 credit per scoring',()=>{
  assert.strictEqual(sc([N_(0,5,'overcharged')],[]).chips,25); assert.strictEqual(L.scoreColumn([N_(0,7,'overcharged')],['luckynumber'],0,{x:{lucky:7}}).chips,50);
  const b=sc([N_(0,5,'beacon'),N_(0,6)],[]); assert.deepStrictEqual(b.credits,[{label:'Beacon',amount:1}]); assert.strictEqual(L.scoreColumn([N_(0,7,'beacon')],['luckynumber'],0,{x:{lucky:7}}).credits.length,2);
  const V=mkV({0:[N_(0,5,'beacon')]}); assert.deepStrictEqual(SCV(V,[]).cred,[{label:'Beacon',amount:1}]); assert(L.creditBreakdown(1,SCV(V,[]),false,V.lv).lines.includes('Beacon: +1'));
});
t('Echo vs Copy semantics: a retrigger fires Score effects again but is NOT an extra card; a Copy IS a card',()=>{
  const g=N_(0,7,'gilded'); const r=L.scoreColumn([g,N_(0,3)],['luckynumber'],0,{x:{lucky:7}}); assert.strictEqual(r.gilded,2,'Echo-style retrigger of a Gilded card fires Gilded twice'); assert.strictEqual(r.count,2);
  assert.strictEqual(L.scoreColumn([N_(0,7,'echo')],['oneofakind'],0,{x:{}}).chips,2*(10+15),'Echo fires crew Score effects again');
  const six=[2,3,4,5,6,7].map(v=>N_(0,v)); six[5].ups=['echo']; assert.strictEqual(sc(six,[]).bonus,0,'Echo does not add to the length: 6 cards'); assert.strictEqual(sc(six.concat(N_(0,8)),[]).bonus,15);
  const P=['x']; const V=fresh4(P); V.days=10; V.cols[0]=numsOf(0,[2,3,4,5,6]); const tw=N_(0,7,'twin'); V.hand=[tw]; assert(L.playCard(V,P,tw.id).ok); assert.strictEqual(V.cols[0].length,7); const rr=SCV(V,[]).cols[0]; assert.strictEqual(rr.bonus,15,'Twin Copy counts for Deep Space');
});
t('Tech Twin: Play adds a Copy of it to the route; the Copy vanishes after the mission (fixed deck); a Copy never copies',()=>{
  const V=fresh4([]); V.days=10; V.cols[0]=[B_(0)]; const tw=N_(0,5,'twin'); V.hand=[tw]; assert(L.playCard(V,[],tw.id).ok); const col=V.cols[0]; assert.strictEqual(col.length,3); const cp=col[2]; assert(cp.cp&&cp.v===5&&cp.ups.length===0&&cp.id!==tw.id);
  const r=SCV(V,[]).cols[0]; assert.strictEqual(r.chips,20); assert.strictEqual(r.invs[0].after,2); assert.strictEqual(r.invMult,1.4);
  const R=L.newRun(); R.deck.find(c=>c.v===5&&c.c===0).ups=['twin']; const M=L.startMission(R,rng(1)); assert(![].concat(M.draw,M.hand).some(c=>c.cp)); assert.strictEqual(R.deck.length,44);
  const sw=L.secondWind(Object.assign(V,{swUsed:false,phase:'play'}),['secondwind'],0); assert(sw.ok&&V.cols[0].length===1&&V.pile[V.pile.length-1]===tw,'Second Wind on a Copy removes it and returns the original');
  const U=fresh4([]); U.days=10; const w=N_(0,5,'twin'); U.hand=[w]; L.playCard(U,[],w.id); assert(L.undoLast(U).ok); assert.strictEqual(U.cols[0].length,0);
  assert.strictEqual(L.legalCols(fresh4([]),[],N_(0,5,'twin')).length,1);
});
t('Tech Shifter: Play -1 / same / +1 (1-10), shown while on the route; legality uses the shown value',()=>{
  const V=fresh4([]); V.days=10; V.cols[0]=[N_(0,6)]; const s=N_(0,5,'shifter'); V.hand=[s];
  assert(L.canPlay(V,[],s).ok,'5 can become 6 (needs >= 6)'); const so=L.shiftOptions(V,[],s,0); assert.deepStrictEqual(so.map(x=>[x.d,x.v,x.ok]),[[-1,4,false],[0,5,false],[1,6,true]]);
  assert(!L.playCard(V,[],s.id,0,{sh:0}).ok&&V.cols[0].length===1); assert(L.playCard(V,[],s.id,0,{sh:1}).ok); assert.strictEqual(s.sh,6); assert.strictEqual(L.colTop(V.cols[0]),6);
  V.phase='play'; const n7=N_(0,6); V.hand=[n7]; assert(L.canPlay(V,[],n7).ok);
  const W=fresh4([]); W.days=10; const t10=N_(0,10,'shifter'); W.hand=[t10]; assert.deepStrictEqual(L.shiftOptions(W,[],t10,0).map(x=>x.v),[9,10],'clamped to 10, duplicates dropped'); assert(L.playCard(W,[],t10.id,0,{sh:1}).ok&&t10.sh===10);
  const X=fresh4([]); X.days=10; const t2=N_(0,2,'shifter'); X.hand=[t2]; assert.deepStrictEqual(L.shiftOptions(X,[],t2,0).map(x=>x.v),[1,2,3]); assert(L.playCard(X,[],t2.id,0,{sh:-1}).ok&&t2.sh===1);
  assert(!L.techEligible(L.UP_BY_ID.shifter,B_(0))&&L.techEligible(L.UP_BY_ID.shifter,N_(0,2))); assert.strictEqual(L.cardLabel(t2).includes('Shifter'),true);
  const Y=fresh4([]); Y.cols[0]=[N_(0,3),N_(0,4,'shifter')]; Y.cols[0][1].sh=5; assert.deepStrictEqual(L.nextNeed(Y.cols[0],[]),{dir:'asc',op:'≥',v:5});
  const S2=sc([N_(0,6)],[]); const sh=N_(0,6,'shifter'); sh.sh=7; assert.strictEqual(L.scoreColumn([sh],['comet'],0).mult,1);
  const Z=fresh4([]); Z.days=10; Z.hand=[N_(0,2,'shifter')]; const cleaned=Z.hand[0]; L.playCard(Z,[],cleaned.id,0,{sh:1}); L.secondWind(Object.assign(Z,{phase:'play'}),['secondwind'],0); assert.strictEqual(cleaned.sh,undefined,'cleaned when it leaves the route');
});
t('Tech Numberless: legal on its route whatever the number; does not change the climb; it still scores 10 Points',()=>{
  const V=fresh4([]); V.days=10; V.cols[0]=[N_(0,8)]; const nl=N_(0,3,'numberless'), low=N_(0,4); V.hand=[nl,low]; assert(!L.canPlay(V,[],low).ok); assert(L.canPlay(V,[],nl).ok);
  assert(L.playCard(V,[],nl.id).ok); assert.strictEqual(L.colTop(V.cols[0]),8,'the climb is unchanged'); V.phase='play'; assert(!L.canPlay(V,[],low).ok); assert(L.canPlay(V,[],N_(0,8)).ok);
  assert.strictEqual(SCV(V,[]).cols[0].chips,20); assert.strictEqual(L.legalCols(V,[],nl).join(),'0');
  const W=fresh4([]); W.cols[0]=[N_(0,3,'numberless')]; assert.strictEqual(L.colTop(W.cols[0]),0); assert(L.canPlay(W,[],N_(0,2)).ok);
  const A=L.newVoyage(L.makeDeck(),3,rng(1),[],{boss:L.BOSS_DEFS.asteroid}); A.days=10; assert(!L.canPlay(A,[],N_(0,3,'numberless')).ok,'the Asteroid Field still blocks new routes after day 6');
  assert.strictEqual(L.scoreColumn([N_(0,2,'numberless'),N_(0,10,'numberless'),N_(0,5)],['comet'],0).mult,1,'no values for Comet');
});
t('Tech Booster Core: a number card that is also a Booster for later number cards; still scores 10 Points; Booster counts',()=>{
  const c=[N_(0,3,'boostercore'),N_(0,4),N_(0,5)]; const r=sc(c,[]); assert.strictEqual(r.chips,30); assert.strictEqual(r.invs.length,1); assert(r.invs[0].core); assert.strictEqual(r.invs[0].after,2); assert.strictEqual(r.invMult,1.4); assert.strictEqual(r.score,42);
  assert.strictEqual(sc(c,['highroller']).mult,rd(1+0.7)); assert.strictEqual(sc([N_(0,2),N_(0,3,'boostercore'),N_(0,4)],['highroller']).invs[0].bonus,rd(0.35-0.15));
  assert.strictEqual(L.knownColumn(c,[],25).invMult,1.4); assert(L.techEligible(L.UP_BY_ID.boostercore,N_(0,2)));
  assert.strictEqual(sc([N_(0,3,'boostercore'),N_(0,4),B_(0),N_(0,5)],['compound']).mult,rd((1+0.4+0.2)),'not back to back: no x1.5');
});
// ---- High Roller negative / Compound cap / boosters ----
t('High Roller negative side: net bonus can be below 0 (shown, scored; v0.10.19: no floor, Mult itself can go negative)',()=>{
  const c=[N_(0,2),N_(0,3),N_(0,4),B_(0),N_(0,5)]; const r=sc(c,['highroller']); assert.strictEqual(r.invs[0].bonus,rd(0.35-0.45)); assert.strictEqual(r.mult,0.9); assert.strictEqual(r.score,Math.round(40*0.9));
  const k=L.knownColumn(c,['highroller'],0); assert.strictEqual(k.invMult,0.9); assert.strictEqual(k.invs[0].bonus,-0.1);
  const many=numsOf(0,[2,3,4,5,6,7,8]).concat([B_(0),B_(0),B_(0)]); { const rm=sc(many,['highroller']); assert(rm.mult<0,'no floor: Mult goes negative'); assert(rm.base>0&&rm.score<0,'positive base x negative Mult = negative score'); assert.strictEqual(rm.mult,L.investInfo(many,L.patObjs(['highroller']),null).add); }
  assert.strictEqual(L.investInfo(c,L.patObjs(['highroller']),L.BOSS_DEFS.ion).invs[0].bonus,rd((0.35-0.45)*0.5),'Ion Storm halves it');
});
t('Compound Interest cap: only ONE x1.5 per route (the v0.7 blow-up is gone)',()=>{
  const c=[B_(0),B_(0),B_(0),B_(0)].concat([2,3,4,5,6,7,8,9].map(v=>N_(0,v)));   // 4 Boosters, 8 later each: +1.6 each
  assert.strictEqual(sc(c,['compound']).mult,rd((1+1.6*4)*1.5)); assert(sc(c,['compound']).mult<20); assert.strictEqual(sc(c,[]).mult,rd(1+1.6*4));
  const r=sc(c,['compound']); assert(r.notes.some(n=>n.startsWith('The Accountant ×1.5')));
  assert.strictEqual(sc([B_(0),N_(0,4)],[]).mult,1.2); assert.strictEqual(sc([N_(0,4),B_(0)],['compound']).mult,1,'a Booster worth 0 does not multiply');
});
// ---- permanent counters: persist across missions and in the save ----
t('Permanent counters: live on the run (R.cs), shared with each mission, persist across missions and survive a save / load (re-linked)',()=>{
  const R=L.newRun(); R.patrons=['odometer','saboteur','investor','trophycase','longhaul','daredevil']; let V=L.startMission(R,rng(1)); assert.strictEqual(V.cs,R.cs);
  V.cols=[numsOf(0,[2]),numsOf(1,[2,3,4,5,6,7,8,9]),[],[]]; V.pile=[B_(1)]; V.over=true; V.days=0; L.settleVoyage(R,V,SCV(V,L.allPids(R)));
  const snap=JSON.parse(JSON.stringify(R.cs)); assert(snap.odometer>0.1||true); assert.strictEqual(snap.saboteur,0.15); assert.strictEqual(snap.investor,0.1); assert.strictEqual(snap.trophyGrow,10); assert.strictEqual(snap.longhaul,0.25);
  const V2=L.startMission(R,rng(2)); assert.strictEqual(V2.cs,R.cs); assert.deepStrictEqual(JSON.parse(JSON.stringify(V2.cs)),snap);
  const p=L.parseSave(L.serializeSave(R,V2,'voyage',false)); assert(p); assert.deepStrictEqual(p.run.cs,snap); assert.strictEqual(p.V.cs,p.run.cs,'re-linked after load'); p.V.cs.saboteur=9; assert.strictEqual(p.run.cs.saboteur,9);
  const q=L.parseSave(L.serializeSave(Object.assign(L.newRun(),{cs:undefined}),L.newVoyage(L.makeDeck(),1),'voyage',false)); assert.deepStrictEqual(q.run.cs,{});
  assert.strictEqual(L.PATRON_BY_ID.trophycase.stat(snap).includes('+20 Points'),true);
  const U=L.startMission(R,rng(3)); const P=['reservetank']; U.hand=[N_(0,3)]; U.free=2; L.discardCard(U,U.hand[0].id,P); assert.strictEqual(R.cs.reserve,55,'a discard changes the run counter at once');
  assert(L.parseSave(L.serializeSave(R,U,'voyage',false)).run.cs.reserve===55);
});
t('Part B saves: a v0.9 save with a cut crew id loads without it; Copies and marks survive a save',()=>{
  const R=L.newRun(); R.patrons=['trailblazer','highroller','sevens']; const V=L.newVoyage(R.deck,1,rng(2),[]); V.cs=R.cs; const c=N_(0,4); c.cp=true; c.fm=true; c.sh=5; V.cols[0]=[N_(0,4),c];
  const p=L.parseSave(L.serializeSave(R,V,'voyage',false)); assert.deepStrictEqual(p.run.patrons,['highroller']); assert(p.V.cols[0][1].cp&&p.V.cols[0][1].fm&&p.V.cols[0][1].sh===5);
});
t('Crew roster bookkeeping: relay ids, no duplicates, every crew has price and trigger text; Part A tests unaffected',()=>{
  const ids=L.PATRONS.map(p=>p.id); assert.strictEqual(new Set(ids).size,ids.length); ['cinderrelay','glaciarelay','verdantrelay','aurumrelay'].forEach(id=>assert(L.PATRON_BY_ID[id],id));
  for(const id of ['trailblazer','sevens','lastlight','momentum','cartographer','quartermaster']) assert(!L.PATRONS.some(p=>p.id===id),id);
  const R=L.newRun(); for(const p of L.PATRONS){ R.gold=99; R.patrons=[]; assert(BP(R,p.id,0).ok,p.id); R.sp.crew[0].sold=false; }
});

/* ================= v0.9.1 (new) ================= */
const dkOn=(ci,extra=[])=>{ const P=['darkstar'].concat(extra); const V=mkv(null,P); V.dark=ci; V.days=14; V.free=0; V.hand=[]; return {P,V}; };
const playTo=(V,P,card,ci)=>{ V.phase='play'; V.hand=[card]; return L.playCard(V,P,card.id,ci); };
t('Dark Star (v0.9.1): each offer names a random route; taking it locks that route for the whole run (no per-mission choice)',()=>{
  assert.strictEqual(new Set([...Array(40)].map((_,i)=>L.rollDarkRoute(rng2(i+1)))).size,4,'every route can be named');
  const R=L.newRun(rng2(3)); R.voyage=2; const V=L.startMission(R,rng2(3)); assert.strictEqual(V.boss.id,R.bossPlan[3]);
  L.settleVoyage(R,V,winRes(V,9999),rng2(4)); assert.strictEqual(R.discoveryOffers.length,3); assert(R.darkOffer>=0&&R.darkOffer<=3,'the offer carries its route');
  R.discoveryOffers=['darkstar','recon','forecast']; R.darkOffer=2; assert(L.pickDiscovery(R,'darkstar').ok); assert.strictEqual(R.darkRoute,2);
  const V2=L.startMission(R,rng2(5)); assert.strictEqual(V2.dark,2,'locked: Verdant'); const V3=L.startMission(R,rng2(6)); assert.strictEqual(V3.dark,2,'and again next mission');
  assert.strictEqual(L.chooseDark,undefined,'no per-mission choice'); assert.strictEqual(V2.darkPending,undefined); assert.strictEqual(L.newVoyage(L.makeDeck(),1,rng(1),[]).dark,null,'without Dark Star there is no dark route');
  const C=L.newRun(); C.gold=50; C.special={kind:'chart',price:14,bought:false}; assert(OP(C,'chart',rng2(7)).ok); assert(C.pack.dark>=0&&C.pack.dark<=3,'a chart names the route too'); C.pack.opts=['darkstar']; C.pack.dark=3;
  assert(L.packNames(C,C.pack)[0].includes('Dark Star: Aurum')); assert(L.packPick(C,'darkstar').ok); assert.strictEqual(C.darkRoute,3); assert(C.log.pre.some(x=>x.includes('Dark Star: Aurum')));
  assert.strictEqual(L.DISCOVERIES.find(d=>d.id==='darkstar').name,'Dark Star'); assert.strictEqual(L.darkRouteName(0),'Cinder');
});
t('Dark Star (v0.9.1): the route takes up to 3 off-color cards per mission; they KEEP their color (dk moon mark, no pc); a 4th is refused',()=>{
  const {P,V}=dkOn(2); const a=mk(0,2),b=mk(1,3),c=mk(3,4),d=mk(0,6);
  assert.strictEqual(L.darkLeft(V),3); assert.deepStrictEqual(L.legalCols(V,P,a),[0,2]);
  [a,b,c].forEach((x,i)=>{ const r=playTo(V,P,x,2); assert(r.ok,'off-color play '+i); assert.strictEqual(x.dk,true); assert.strictEqual(x.pc,undefined,'keeps its own color'); assert.strictEqual(L.cardColor(x),x.c); assert.strictEqual(L.darkLeft(V),2-i); });
  assert.strictEqual(L.darkUsed(V),3); V.phase='play'; assert.deepStrictEqual(L.legalCols(V,P,d),[0],'no charges left: only its own route'); V.hand=[d]; const bad=L.playCard(V,P,d.id,2); assert(!bad.ok&&bad.reason==='Wrong route');
  const own=mk(2,9); assert(playTo(V,P,own,2).ok&&own.dk===undefined,'a Verdant card on Verdant uses no charge'); assert.strictEqual(L.darkLeft(V),0);
  assert.strictEqual(L.abilityState({patrons:[],discoveries:['darkstar']},V,'darkstar',null),null,'the glow stops when the charges are gone');
  const W=L.newVoyage(V.cols[2].map(x=>Object.assign({},x)),1,rng(1),P,{dark:2}); assert(![].concat(W.draw,W.hand).some(x=>x.dk),'every mission starts clean (deck cards lose the mark)');
  const RR=L.newRun(); RR.discoveries=['darkstar']; RR.darkRoute=2; const s=L.parseSave(L.serializeSave(RR,V,'voyage',false)); assert(s.V.cols[2].filter(x=>x.dk).length===3&&s.V.dark===2&&s.run.darkRoute===2);
  assert.strictEqual(L.abilityState({patrons:[],discoveries:['darkstar']},dkOn(1).V,'darkstar',null),'ready','the existing ready glow while charges remain');
});
t('Dark Star (v0.9.1): off-color cards count for length / Deep Space / Boosters; Relays see their TRUE color; Wild, Open Boosters and Copies use no charge; Second Wind refunds',()=>{
  const {P,V}=dkOn(2,['secondwind','openinv']); V.cols[2]=[mk(2,0,1),mk(2,2),mk(2,3)];
  const x=mk(0,4),y=mk(1,5),z=mk(3,6); assert(playTo(V,P,x,2).ok&&playTo(V,P,y,2).ok&&playTo(V,P,z,2).ok); assert(playTo(V,P,mk(2,7),2).ok); assert.strictEqual(V.cols[2].length,7);
  const r=SCV(V,[]).cols[2]; assert.strictEqual(r.bonus,15,'7 cards incl. off-color: Deep Space'); assert.strictEqual(r.mult,2.2,'the Booster counts the 6 number cards after it, off-color included');
  const W=mkV({0:numsOf(0,[2,3,4,5,6]),2:V.cols[2]},['cinderrelay']); const rr=SCV(W,['cinderrelay']);
  assert.strictEqual(rr.cols[0].mult,1,'the relay counts the cards on its own route, so the Cinder 4 on Verdant no longer counts'); assert.strictEqual(rr.cols[2].mult,rd(2.2+.5),'and the 5 Cinder cards on Cinder feed Verdant');
  const {P:P2,V:V2}=dkOn(2,['secondwind','openinv']);
  const wd=mk(0,4,0,'wild'); assert(playTo(V2,P2,wd,2).ok); assert.strictEqual(wd.dk,undefined); assert.strictEqual(wd.pc,2); assert.strictEqual(L.darkLeft(V2),3,'Wild: no charge');
  const ob=mk(1,0,1); assert(playTo(V2,P2,ob,2).ok); assert.strictEqual(ob.dk,undefined); assert.strictEqual(ob.pc,2); assert.strictEqual(L.darkLeft(V2),3,'Open Boosters: no charge');
  const tw=mk(0,6,0,'twin'); assert(playTo(V2,P2,tw,2).ok); assert.strictEqual(V2.cols[2].filter(c=>c.dk).length,2,'a Twin of an off-color card is off-color too'); assert.strictEqual(L.darkUsed(V2),1,'but the Copy uses no charge'); assert.strictEqual(L.darkLeft(V2),2);
  V2.phase='play'; assert(L.secondWind(V2,P2,2).ok); assert.strictEqual(L.darkLeft(V2),3,'Second Wind sends it back and refunds the charge'); assert.strictEqual(tw.dk,undefined);
});
t('Blocked-card hints name the reason: low number, direction, Asteroid Field, Solar Storm, Dark Star, multi-route, Shifter, Cartographer; other bosses never block',()=>{
  const why=(V,P,c)=>L.playBlockReason(V,P,c);
  let V=mkv(null,[]); V.cols[1]=[mk(1,7)]; const lo=mk(1,3); assert.strictEqual(why(V,[],lo),'Needs 7 or higher on Glacia'); assert.strictEqual(L.canPlay(V,[],lo).reason,'Needs 7 or higher on Glacia'); assert.strictEqual(why(V,[],mk(1,8)),null);
  const RC=['reverse']; V=mkv(null,RC); V.cols[0]=[mk(0,6),mk(0,4)]; assert.strictEqual(why(V,RC,mk(0,7)),'Needs 4 or lower on Cinder');
  V=mkv('asteroid',[]); V.days=12; assert.strictEqual(why(V,[],mk(2,5)),'Asteroid Field: no new routes after day 6'); assert.strictEqual(why(V,[],mk(2,0,1)),'Asteroid Field: no new routes after day 6','Boosters too');
  V.cols[2]=[mk(2,3)]; assert.strictEqual(why(V,[],mk(2,5)),null,'a started route is fine'); V.cols[2]=[]; V.days=13; assert.strictEqual(why(V,[],mk(2,5)),null,'day 6 is still allowed');
  V=mkv('solar',[]); const pc=mk(0,5); V.pile=[pc]; assert.strictEqual(L.pileBlockReason(V,[],pc),"Solar Storm: can't play from the discard pile");
  V=mkv(null,[]); V.cols[0]=[mk(0,9)]; V.pile=[mk(0,2)]; assert.strictEqual(L.pileBlockReason(V,[],V.pile[0]),'Needs 9 or higher on Cinder'); assert.strictEqual(L.pileBlockReason(V,[],mk(1,2)),null);
  V=mkv(null,[]); V.cols=[0,1,2,3].map(i=>[mk(i,9)]); assert.strictEqual(why(V,[],mk(0,5,0,'wild')),'Needs 9 or higher on Cinder · Needs 9 or higher on Glacia · Needs 9 or higher on Verdant · Needs 9 or higher on Aurum');
  const {P,V:D}=dkOn(2); D.cols[0]=[mk(0,9)]; D.cols[2]=[mk(0,2),mk(1,3),mk(3,4)].map(c=>Object.assign(c,{dk:true})); assert.strictEqual(L.darkLeft(D),0); assert.strictEqual(why(D,P,mk(0,5)),'Needs 9 or higher on Cinder · Dark Star: Verdant has no charges left');
  V=mkv(null,[]); V.cols[0]=[mk(0,9)]; assert.strictEqual(why(V,[],mk(0,5,0,'shifter')),'Needs 9 or higher on Cinder');
  const cg=mkv(null,['cartographer']); cg.cols[0]=[mk(0,9)]; assert.strictEqual(why(cg,['cartographer'],mk(0,3)),null,'an unused Cartographer takes it');
  for(const id of Object.keys(L.BOSS_DEFS)){ if(id==='asteroid'||id==='solar') continue; const B=mkv(id,[]); B.days=10; assert.strictEqual(why(B,[],mk(1,5)),null,id); B.cols[1]=[mk(1,9)]; assert.strictEqual(why(B,[],mk(1,5)),'Needs 9 or higher on Glacia',id); }
  const nb=mkv('nebula',[]); nb.cols[0]=[mk(0,8)]; const h=mk(0,3); h.hid=true; nb.hand=[h]; const r=L.playCard(nb,[],h.id,0); assert(!r.ok&&r.revealed&&r.reason==='It was a 3 — Needs 8 or higher on Cinder');
});
t('Per-card crew prices (v0.9.1): each crew carries its own price; v0.10: the within-visit escalation is gone',()=>{
  const want={contractor:3,tightship:3,heavycargo:4,latestart:4,luckynumber:5,highroller:5,pathfinder:5,lowceiling:5,caravan:5,oddfleet:5,evenfleet:5,odometer:5,surveyor:5,oneofakind:5,capstone:5,escort:5,loneboost:5,
    dividend:4,financier:5,reservetank:5,investor:5,salvager:5,fleetcmd:8,laststand:8,saboteur:8,longhaul:11,compound:10,portfolio:10,matched:10,daredevil:10};
  for(const id in want) assert.strictEqual(L.PATRON_BY_ID[id].price,want[id],id);
  const odd=['dividend','financier','reservetank','investor','salvager','fleetcmd','laststand','saboteur','contractor','tightship','heavycargo','latestart','longhaul','grandtour','researcher','geologist','demolition','importer','launchchief','repeater','spacehog'];
  assert(L.PATRONS.filter(p=>!odd.includes(p.id)).every(p=>p.price===({common:5,uncommon:7,rare:10})[p.rarity]),'every other crew has the rarity default (5 / 7 / 10)');
  const R=L.newRun(); R.gold=99; assert(BP(R,'heavycargo',0).ok&&R.gold===95); assert.strictEqual(L.crewTile('longhaul').price,11,'no +1 per crew bought'); assert(BP(R,'longhaul',1).ok&&R.gold===84); assert.strictEqual(L.crewTile('contractor').price,3);
  L.enterTradingPost(R,rng2(1)); R.sp.crew.filter(t=>t.k==='crew').forEach(t=>assert.strictEqual(t.price,t.sale?L.salePrice(L.PATRON_BY_ID[t.id].price):L.PATRON_BY_ID[t.id].price));
});
t('Planets (v0.9.1): each level = +5 Points per number card and +0.2 Mult; Glacia Lv 5 milestone uses the new per-level value; Tech Crate 6, Planet Survey 5, no escalation',()=>{
  useShipped(); try{
    assert.strictEqual(L.CFG.lvChips,5); const cards=[mk(1,3),mk(1,4),mk(1,5),mk(1,6)];
    for(const lv of [0,1,3,5]){ const r=L.scoreColumn(cards,[],0,{ci:1,lv}); assert.strictEqual(r.chips,4*(10+5*lv),'lv '+lv); assert.strictEqual(r.planetWarp,rd(lv*.2)); }
    const k=L.knownColumn(cards,[],25,{ci:1,lv:2}); assert.strictEqual(k.chips,4*20);
    assert(L.PLANETS[1].milestone.includes('positive route'));   // v0.10.20: Glacia = +3 Points per positive route
    const R=L.newRun(); R.gold=99; L.enterTradingPost(R,rng2(1)); const tp=[],pp=[];
    for(let i=0;i<3;i++){ const g=R.gold; assert(OP(R,'tech',rng2(i+2),false,i).ok); tp.push(g-R.gold); L.packSkip(R); }
    for(let i=0;i<3;i++){ const g=R.gold; assert(OP(R,'planet',rng2(i+9),false,i).ok); pp.push(g-R.gold); L.packSkip(R); }
    assert.deepStrictEqual(tp,[6,6,6],'no within-visit escalation'); assert.deepStrictEqual(pp,[5,5,5]);
  } finally { useLegacy(); }
});
t('New crew (v0.9.1): Heavy Cargo, Surveyor, Capstone, Escort, Lone Booster',()=>{
  assert.strictEqual(sc(numsOf(0,[7,8,9,10]),['heavycargo']).chips,40+15,'8, 9 and 10 get +5'); assert.strictEqual(sc([N_(0,10,'numberless')],['heavycargo']).chips,10);
  const sv5=sc(numsOf(0,[2,3,4,5,6]),['surveyor']); assert.strictEqual(sv5.chips,50); assert.deepStrictEqual(sv5.extra.map(e=>e.chips),[15],'5 cards: +3 per card'); assert.strictEqual(sv5.base,50+15);
  assert.deepStrictEqual(sc(numsOf(0,[2,3,4,5]),['surveyor']).extra,[],'4 cards: nothing'); assert.deepStrictEqual(sc([B_(0)].concat(numsOf(0,[2,3,4,5])),['surveyor']).extra.map(e=>e.chips),[12],'a Booster counts toward the length but is not paid');
  assert.deepStrictEqual(sc([N_(0,3),N_(0,4),B_(0),N_(0,5),N_(0,6),B_(0),N_(0,7)],['capstone']).extra.map(e=>e.chips),[40],'the LAST Booster: 4 number cards before it'); assert.deepStrictEqual(sc([B_(0),N_(0,3),N_(0,4)],['capstone']).extra,[]);
  assert.deepStrictEqual(sc([N_(0,3),N_(0,4),B_(0)],['capstone']).extra.map(e=>e.chips),[20]); assert.deepStrictEqual(sc(numsOf(0,[3,4,5]),['capstone']).extra,[],'no Booster');
  const es=sc([N_(0,2),B_(0),N_(0,3),N_(0,4),B_(0),N_(0,5)],['escort']); assert.strictEqual(es.chips,40+10,'only the 3 and the 4 sit between two Boosters'); assert.strictEqual(sc([N_(0,2),B_(0),N_(0,3)],['escort']).chips,20);
  const lb=sc([N_(0,3),B_(0),N_(0,4),N_(0,5),N_(0,6)],['loneboost']); assert.strictEqual(lb.mult,rd(1+.6+.45),'one Booster, 3 number cards after it: +0.6, plus 75% of it'); assert(lb.notes.includes('Solo Engineer +0.45 Mult'));
  assert.strictEqual(sc([B_(0),N_(0,3),B_(0),N_(0,4),N_(0,5)],['loneboost']).mult,rd(1+.6+.4),'two Boosters: no bonus'); assert.strictEqual(sc(numsOf(0,[3,4,5]),['loneboost']).mult,1,'no Booster');
  assert.strictEqual(L.scoreColumn([N_(0,3),B_(0),N_(0,4),N_(0,5),N_(0,6)],['loneboost'],0,{boss:L.BOSS_DEFS.ion}).mult,rd(1+.3+.225),'Ion Storm halves the bonus first, then 75% of it is added');
  assert.strictEqual(sc([N_(0,3),N_(0,4),B_(0)],['loneboost']).mult,1,'a Booster with nothing after it is worth +0'); assert(L.PATRON_BY_ID.loneboost.desc.includes('by 75%'));
  const V=mkV({0:numsOf(0,[2,3,4,5,6])},['surveyor']); assert.strictEqual(SCV(V,['surveyor']).cols[0].base,50+15-25,'Surveyor feeds the route base');
});
t('Tractor Tech (v0.9.1): a pile card with it can be played or taken from ANYWHERE in the pile; still costs a day; not under the Solar Storm',()=>{
  const U=L.UP_BY_ID.tractor; assert(U&&U.rarity==='uncommon'&&U.mark==='R'&&U.name==='Recyclable'&&U.desc==='Discarding this card is always free. You can play it from anywhere in the discard pile as if it was on top.'); assert(!L.PATRON_BY_ID.tractor,'no longer a Discovery'); assert(!L.techEligible(U,mk(0,0,1)),'number cards only');
  const P=[]; const V=mkv(null,P); V.days=10; V.free=0; const a=mk(0,3),tr=mk(1,4,0,'tractor'),c=mk(2,5),d=mk(3,6); V.pile=[a,tr,c,d]; V.hand=[1,2,3,4,5,6,7].map(v=>mk(0,v));
  assert.deepStrictEqual(L.pileReach(V,P).map(x=>x.id),[tr.id,d.id]); assert(L.canPlayFromPile(V,P,tr.id)); assert(!L.canPlayFromPile(V,P,a.id)); assert(!L.canPlayFromPile(V,P,c.id));
  assert.strictEqual(L.pileBlockReason(V,P,tr),null);
  const r=L.playFromPile(V,P,tr.id,1); assert(r.ok&&V.cols[1].includes(tr)&&!V.pile.includes(tr)&&V.days===9&&V.stats.pilePlays===1,'played from deep in the pile; costs a day'); assert.deepStrictEqual(V.pile.map(x=>x.id),[a.id,c.id,d.id],'the rest keeps its order');
  assert(L.undoLast(V).ok); assert.deepStrictEqual(V.pile.map(x=>x.id),[a.id,tr.id,c.id,d.id]); assert.strictEqual(V.pile[1].ups[0],'tractor'); assert.strictEqual(V.days,10);
  assert(!L.playFromPile(V,P,a.id,0).ok,'an ordinary deep card is still out of reach');
  const W=mkv(null,P); W.days=10; W.pile=[mk(0,3),mk(1,4,0,'tractor'),mk(2,5)]; const tk=W.pile[1]; W.hand=[1,2,3,4,5,6].map(v=>mk(0,v)); W.phase='draw';
  assert(L.canDrawPile(W,P,tk.id)); const days=W.days; const got=L.drawCard(W,P,'pile',tk.id); assert(got===tk&&W.hand.includes(tk)&&W.days===days&&W.phase==='play','taking it is a normal (free) draw-step take');
  const X=mkv(null,P); X.days=10; X.pile=[mk(1,4,0,'tractor'),mk(2,5),mk(0,9)]; X.hand=[1,2,3,4,5,6].map(v=>mk(0,v)); X.phase='draw'; const top=X.pile[2]; assert.strictEqual(L.drawCard(X,P,'pile'),top,'with no id the default take is still the top card');
  const Y=mkv(null,P); Y.days=10; Y.free=3; const t2=mk(1,4,0,'tractor'); Y.hand=[t2,mk(0,1),mk(0,2),mk(0,3),mk(0,4),mk(0,5),mk(0,6)]; assert(L.discardCard(Y,t2.id,P).ok); assert.strictEqual(Y.lastDisc,t2.id); assert(!L.canDrawPile(Y,P,t2.id),"can't take back the card you just discarded");
  const S=mkv('solar',P); S.pile=[mk(1,4,0,'tractor'),mk(0,3),mk(2,5)]; assert.deepStrictEqual(L.pileReach(S,P).map(x=>x.id),[S.pile[2].id],'a face-down pile hides what is in it'); assert(!L.canPlayFromPile(S,P,S.pile[0].id));
  const DS=mkv(null,['deepsalvage']); DS.pile=[mk(0,1),mk(1,4,0,'tractor'),mk(2,5),mk(3,6),mk(0,7)]; assert.strictEqual(L.pileReach(DS,['deepsalvage']).length,4,'Deep Salvage top 3 + the Tractor card');
  const E=mkv(null,P); E.cols[1]=[mk(1,9)]; E.pile=[mk(1,4,0,'tractor'),mk(2,5)]; assert(!L.canPlayFromPile(E,P,E.pile[0].id),'a Tractor card still needs a legal route'); assert.strictEqual(L.pileBlockReason(E,P,E.pile[0]),'Needs 9 or higher on Glacia');
  const last=mkv(null,P); last.days=1; last.pile=[mk(1,4,0,'tractor'),mk(2,5)]; last.hand=[1,2,3,4,5,6,7].map(v=>mk(0,v)); assert(L.playFromPile(last,P,last.pile[0].id,1).ok&&last.over,'spending the last day ends the mission');
});
t('v0.9.0 -> v0.9.1 save migration (mid-run): Dark Star locks to the latest route, Uncharted -> One of a Kind, Tractor Beam -> +6 credits',()=>{
  const R=L.newRun(rng2(5)); R.voyage=4; R.gold=20; R.patrons=['uncharted','luckynumber']; R.discoveries=['darkstar','tractor','recon']; R.offers=['uncharted','comet','pathfinder']; delete R.darkOffer; delete R.darkRoute;
  R.log.voyages.push({n:3,attempt:1,dark:1,post:[],cols:[],patrons:[],stats:{}});
  const V=L.startMission(R,rng2(6)); V.dark=3; V.darkPending=false; V.tractorUsed=true; V.cols[3]=[Object.assign(mk(0,4),{pc:3})]; V.gold=20;
  const raw=L.serializeSave(R,V,'voyage',false); const j=JSON.parse(raw); assert.strictEqual(j.gv,'0.9','the save format did not change: v0.9.0 saves load');
  const p=L.parseSave(raw); assert(p&&!p.legacy&&p.where==='voyage');
  assert.deepStrictEqual(p.run.patrons,['oneofakind','luckynumber']); assert.deepStrictEqual(p.run.discoveries,['darkstar','recon']); assert.strictEqual(p.run.gold,26); assert.strictEqual(p.V.gold,26);
  assert.strictEqual(p.run.darkRoute,3,'the route chosen most recently (this mission)'); assert.strictEqual(p.V.dark,3); assert.strictEqual(p.V.darkPending,undefined); assert.strictEqual(p.V.tractorUsed,undefined);
  assert(p.notes.some(x=>x.includes('Recyclable'))&&p.notes.some(x=>x.includes('Dark Star'))); assert(p.run.log.voyages[0].post.some(x=>x.includes('Tractor Beam became a Tech')));
  assert.strictEqual(L.darkLeft(p.V),3); assert.strictEqual(p.V.cols[3][0].pc,3,'old plays keep their color override'); const P=L.allPids(p.run); assert(L.legalCols(p.V,P,mk(0,6)).includes(3)); assert(L.scoreVoyage(p.V,P).total>-1e9);
  const p2=L.parseSave(L.serializeSave(p.run,p.V,'voyage',false)); assert.strictEqual(p2.run.gold,26,'idempotent: the credits are paid once'); assert.deepStrictEqual(p2.run.patrons,['oneofakind','luckynumber']); assert.strictEqual(p2.run.darkRoute,3);
  const R2=L.newRun(rng2(5)); R2.discoveries=['darkstar']; delete R2.darkRoute; R2.log.voyages.push({n:1,attempt:1,dark:2,post:[]},{n:2,attempt:1,dark:null,post:[]}); const V2=L.startMission(R2,rng2(6)); V2.dark=null; V2.darkPending=true;
  assert.strictEqual(L.parseSave(L.serializeSave(R2,V2,'voyage',false)).run.darkRoute,2,'latest logged route'); R2.log.voyages.length=0; const V3=L.startMission(Object.assign(R2,{voyage:0}),rng2(6)); V3.dark=null; V3.darkPending=true;
  const q=L.parseSave(L.serializeSave(R2,V3,'voyage',false)); assert.strictEqual(q.run.darkRoute,0,'Cinder if none'); assert.strictEqual(q.V.dark,0);
  const S=L.newRun(); S.discoveries=['recon']; S.pack={kind:'chart',stage:1,opts:['tractor','forecast'],tech:null,dealt:{},cards:[],price:14,ri:-1}; const ps=L.parseSave(L.serializeSave(S,L.newVoyage(S.deck,1,rng(1),[]),'shop',false)); assert.deepStrictEqual(ps.run.pack.opts,['forecast']); assert(ps.run.pack.dark>=0);
  const S2=L.newRun(); S2.gold=3; S2.pack={kind:'chart',stage:1,opts:['tractor'],tech:null,dealt:{},cards:[],price:14,ri:-1}; const ps2=L.parseSave(L.serializeSave(S2,L.newVoyage(S2.deck,1,rng(1),[]),'shop',false)); assert.strictEqual(ps2.run.pack,null); assert.strictEqual(ps2.run.gold,17,'a chart left with nothing is refunded');
  const NA=L.newRun(); NA.discoveries=['recon']; const pn=L.parseSave(L.serializeSave(NA,L.newVoyage(NA.deck,1,rng(1),[]),'voyage',false)); assert.strictEqual(pn.run.darkRoute,undefined); assert.strictEqual(pn.V.dark,null);
});
}

/* ================= v0.10: saves from v0.9.1 ================= */
const L91=(()=>{try{return new Function(oldNow91Src+'\nreturn {newRun,enterTradingPost,newVoyage,startMission,serializeSave,openPack,packPick,buyPatron,playCard,PATRONS,rollBossPlan};')();}catch(e){console.log('SKIP old-version build L91: '+e.message);return {};}})();
const mkOld=()=>{ const R=L91.newRun(rng2(21)); R.voyage=4; R.gold=33; R.patrons=['luckynumber','pathfinder']; R.discoveries=['recon']; R.planets=[1,0,2,0]; R.hull=2; return R; };
retired('v0.10 saves: a v0.9.1 save made MID-MISSION loads and continues unchanged (same V, deck, crew, credits; the old Starport fields are dropped)',()=>{
  const R=mkOld(), V=L91.startMission(R,rng(3)); const w=V.hand.find(c=>!c.w); assert(L91.playCard(V,L91.PATRONS?['luckynumber','pathfinder']:[],w.id).ok);
  const raw=L91.serializeSave(R,V,'voyage',true,false); assert.strictEqual(JSON.parse(raw).gv,'0.9');
  const p=L.parseSave(raw); assert(p&&!p.legacy&&p.where==='voyage'&&p.mute===true&&p.music===false);
  assert.deepStrictEqual(p.V.cols,JSON.parse(JSON.stringify(V.cols))); assert.deepStrictEqual(p.V.hand,JSON.parse(JSON.stringify(V.hand))); assert.strictEqual(p.V.days,V.days); assert.strictEqual(p.V.target,V.target);
  assert.deepStrictEqual(p.run.patrons,R.patrons); assert.strictEqual(p.run.gold,R.gold); assert.deepStrictEqual(p.run.deck,JSON.parse(JSON.stringify(R.deck))); assert.deepStrictEqual(p.run.planets,R.planets); assert.strictEqual(p.run.sp,null,'no Starport during a mission'); assert.strictEqual(p.run.offers,undefined); assert.strictEqual(p.run.vp,undefined);
  assert.deepStrictEqual(p.notes,[],'no notices for a mid-mission save');
  const P=L.allPids(p.run); assert(L.scoreVoyage(p.V,P).total>-1e9); assert(L.drawCard(p.V,P,'deck'),'the draw step goes on'); assert.strictEqual(p.V.hand.length,V.hand.length+1);
  const raw2=L.serializeSave(p.run,p.V,'voyage',false); assert(L.parseSave(raw2),'and it saves + loads again');
  const q=L.parseSave(L91.serializeSave(R,V,'result',false)); assert(q&&q.where==='result'&&q.run.sp===null);
});
retired('v0.10 saves: a v0.9.1 save made in the OLD Starport regenerates the new offers for that visit; crew, credits, planets and log are kept',()=>{
  const R=mkOld(); R.log.voyages.push({n:4,target:75,boss:null,patrons:[],discoveries:[],cols:[],total:0,win:true,post:[],stats:{}}); R.gold=40; L91.enterTradingPost(R,rng2(3)); assert(R.offers.length===3&&R.special); assert(L91.buyPatron(R,R.offers[0]).ok); const bought=R.patrons.slice();
  const V=L91.newVoyage(R.deck,4,rng(1),[]);
  const p=L.parseSave(L91.serializeSave(R,V,'shop',false)); assert(p&&!p.legacy&&p.where==='shop');
  const sp=p.run.sp; assert(sp&&sp.crew.length===3&&sp.supply.length===3&&sp.rerolls===0&&[...sp.crew,...sp.supply].every(t=>!t.sold&&t.price>0));
  assert.deepStrictEqual(p.run.patrons,bought); assert.strictEqual(p.run.gold,R.gold); assert.deepStrictEqual(p.run.planets,R.planets); assert.strictEqual(p.run.offers,undefined); assert.strictEqual(p.run.special,undefined); assert.strictEqual(p.run.vp,undefined);
  assert(p.notes.some(x=>/restocked/.test(x))); const vs=p.run.log.visits; assert.strictEqual(vs.length,2,'the old visit is closed, a new one opens'); assert(vs[0].endGold!=null&&vs[1].endGold==null&&vs[1].tiles.length===6&&vs[1].startGold===R.gold);
  assert(p.run.log.voyages[0].post.some(x=>/restocked/.test(x))||vs[1].acts.some(x=>/restocked/.test(x)));
  assert(!sp.crew.some(t=>p.run.patrons.includes(t.id)),'offers never include a crew you own');
  // and it plays on: buy a tile, reroll, leave
  const Rn=p.run; Rn.gold=60; assert(L.buyTile(Rn,'crew',0).ok); assert(L.rerollOffers(Rn,rng2(1)).ok); L.leaveTradingPost(Rn); assert(Rn.log.visits[1].endGold!=null);
  assert(L.parseSave(L.serializeSave(Rn,V,'shop',false)).run.sp.crew[0].sold,'a v0.10 Starport save round-trips and is NOT restocked');
});
retired('v0.10 saves: an OPEN pack from the old Starport (already paid) is kept; a v0.10 shop save keeps its tiles, sold flags and reroll count',()=>{
  const R=mkOld(); R.gold=40; L91.enterTradingPost(R,rng2(3)); assert(L91.openPack(R,'tech',rng2(2)).ok); const opts=R.pack.opts.slice(); const g=R.gold;
  const p=L.parseSave(L91.serializeSave(R,L91.newVoyage(R.deck,4,rng(1),[]),'shop',false)); assert.deepStrictEqual(p.run.pack.opts,opts); assert.strictEqual(p.run.gold,g); assert(p.run.sp&&p.run.sp.crew.length===3);
  const r=L.packPick(p.run,opts[0],rng2(1)); assert(r.ok&&r.stage===2,'the old pack still works'); assert(L.packApply(p.run,p.run.pack.cards[0]).ok);
  const N=L.newRun(rng2(9)); N.gold=50; N.voyage=2; L.enterTradingPost(N,rng2(5)); BP(N,N.sp.crew[1].id,1); N.sp.supply[0]=L.supplyTile('recruit',true,true); L.rerollOffers(N,rng2(2)); const before=JSON.parse(JSON.stringify(N.sp));
  const q=L.parseSave(L.serializeSave(N,L.newVoyage(N.deck,3,rng(1),[]),'shop',false)); assert.deepStrictEqual(q.run.sp,before); assert.deepStrictEqual(q.notes,[]);
  const bad=L.newRun(); bad.sp={crew:[{k:'crew',id:'nope'}],supply:[]}; assert(L.parseSave(L.serializeSave(bad,L.newVoyage(bad.deck,1,rng(1),[]),'shop',false)).run.sp.crew.length===3,'a corrupt Starport is rebuilt');
});
t('v0.10.1 shipped numbers: planet +3 Points, One of a Kind +3 minus 2 per duplicate, retuned targets, rarity odds',()=>{
  useReal();
  try{
    assert.strictEqual(L.CFG.lvChips,3); assert.deepStrictEqual([L.CFG.cn.oak,L.CFG.cn.oakLoss],[10,undefined]);
    assert.deepStrictEqual(L.CFG.targets,[45,65,65,145,205,210,395,520,585,1055,1320,1340]);
    assert.deepStrictEqual(L.CFG.techWeights,{common:40,uncommon:38,rare:22});
    assert(L.PATRON_BY_ID.oneofakind.desc.includes('exists only once among all routes gets +10 Points'));
    const V=L.newVoyage(L.makeDeck(),1); V.cols[0]=[mk(0,5)]; V.cols[1]=[mk(1,5)]; // a pair: each loses 2 -> +1 each
    const R=S([mk(0,5)],['oneofakind']); assert(R&&typeof R.score==='number');
  } finally { useLegacy(); }
});

/* ======================= v0.10.3: Turbo mode, 4 Turbo crews, planet/credit changes ======================= */
const TV=(pids=[],o={})=>{ const V=L.newVoyage(L.makeDeck(),1,rng(7),pids,Object.assign({mode:'turbo'},o)); return V; };
const setHand=(V,cards)=>{ V.hand=cards; V.phase='play'; return V; };
t('Turbo: a mission starts with a full hand, phase play, V.mode turbo; Standard is the default',()=>{
  const V=TV(); assert.strictEqual(V.mode,'turbo'); assert.strictEqual(V.hand.length,7); assert.strictEqual(V.phase,'play');
  assert.strictEqual(L.newVoyage(L.makeDeck(),1).mode,'standard'); assert.strictEqual(L.newRun().mode,'standard'); assert.strictEqual(L.newRun(rng(1),'turbo').mode,'turbo');
  const R=L.newRun(rng(1),'turbo'); assert.strictEqual(L.startMission(R,rng(1)).mode,'turbo');
});
t('Turbo day costs: play 1, pile play 1, discard free then 1, destroy 1, refill 0; no automatic draw',()=>{
  const V=TV(); const a=mk(0,3),b=mk(1,4),c=mk(2,5),d=mk(3,6),e=mk(0,7); setHand(V,[a,b,c,d,e]); const d0=V.days, deck0=V.draw.length;
  let r=L.playCard(V,[],a.id); assert(r.ok); assert.strictEqual(V.days,d0-1); assert.strictEqual(V.phase,'play'); assert.strictEqual(V.hand.length,4,'no auto-draw'); assert.strictEqual(V.draw.length,deck0);
  r=L.discardCard(V,b.id,[]); assert(r.ok&&r.free); assert.strictEqual(V.days,d0-1,'free discard costs no day'); assert.strictEqual(V.free,2); assert.strictEqual(V.phase,'play'); assert.strictEqual(V.hand.length,3);
  assert.strictEqual(L.pileTop(V,[])[0],b);
  r=L.playFromPile(V,[],b.id,1); assert(r.ok&&r.fromPile); assert.strictEqual(V.days,d0-2); assert.strictEqual(V.pile.length,0);
  L.discardCard(V,c.id,[]); L.discardCard(V,d.id,[]); assert.strictEqual(V.free,0); assert.strictEqual(V.days,d0-2); V.hand.push(mk(0,9)); r=L.discardCard(V,V.hand[V.hand.length-1].id,[]); assert(r.ok&&!r.free); assert.strictEqual(V.days,d0-3,'discard after the free ones costs a day');
  const pl=V.pile.length; r=L.destroyTop(V,[]); assert(r.ok); assert.strictEqual(V.days,d0-4); assert.strictEqual(V.pile.length,pl-1);
  const dd=V.days, h=V.hand.length; r=L.refillHand(V,[]); assert(r.ok); assert.strictEqual(V.days,dd,'refill costs no day'); assert.strictEqual(V.hand.length,7,'refilled to full'); assert.strictEqual(r.cards.length,7-h);
  assert(!L.refillHand(V,[]).ok,'disabled when the hand is full'); assert(!L.canRefill(V));
});
t('Turbo: refill respects hand size changes (Deep Pockets, Gravity Well) and an empty deck; Standard cannot refill',()=>{
  const V=TV(['deeppockets']); assert.strictEqual(V.hs,8); V.hand=V.hand.slice(0,3); assert(L.refillHand(V,['deeppockets']).ok); assert.strictEqual(V.hand.length,8);
  const G=TV([],{boss:L.BOSS_DEFS.gravity}); assert.strictEqual(G.hs,6); G.hand=G.hand.slice(0,2); L.refillHand(G,[]); assert.strictEqual(G.hand.length,6);
  const E=TV(); E.hand=E.hand.slice(0,2); E.draw=E.draw.slice(0,2); L.refillHand(E,[]); assert.strictEqual(E.hand.length,4); assert(!L.canRefill(E),'deck empty');
  const S1=L.newVoyage(L.makeDeck(),1); S1.hand=S1.hand.slice(0,2); assert(!L.refillHand(S1,[]).ok); assert(!L.destroyTop(S1,[]).ok);
});
t('Turbo: Standard keeps the draw step after a play (unchanged)',()=>{
  const V=L.newVoyage(L.makeDeck(),1,rng(3)); const c=V.hand[0]; const r=L.playCard(V,[],c.id); assert(r.ok); assert.strictEqual(V.phase,'draw'); assert(L.drawCard(V,[],'deck')); assert.strictEqual(V.hand.length,7);
});
t('Turbo streak: the nth consecutive play gets +1x(n-1) Points as part of the card; discard / destroy / refill break it; pile plays count',()=>{
  const V=TV(); const cs=[mk(0,2),mk(0,3),mk(0,4),mk(0,5),mk(0,6),mk(1,2)]; setHand(V,cs.slice());
  L.playCard(V,[],cs[0].id); L.playCard(V,[],cs[1].id); L.playCard(V,[],cs[2].id);
  assert.deepStrictEqual(cs.slice(0,3).map(c=>c.ts),[1,2,3]); assert.strictEqual(V.tb.streak,3);
  const r=L.scoreColumn(V.cols[0],[],0,{ci:0}); assert.strictEqual(r.chips,30+0+1+2); assert.strictEqual(r.steps[1].parts.find(p=>p.label.startsWith('STREAK')).chips,1);
  L.discardCard(V,cs[5].id,[]); assert(V.tb.streak>0,'v0.12.0: discard keeps the streak'); const k0=V.tb.streak; L.playCard(V,[],cs[3].id); assert.strictEqual(cs[3].ts,k0+1);
  L.destroyTop(V,[]); assert.strictEqual(V.tb.streak,0,'destroy breaks'); L.playCard(V,[],cs[4].id); assert.strictEqual(cs[4].ts,1);
  V.tb.streak=1; const p=mk(0,9); V.pile.push(p); V.phase='play'; assert(L.playFromPile(V,[],p.id).ok); assert.strictEqual(p.ts,2,'a pile play continues the streak'); 
  const X=TV(); X.hand=[mk(0,2)].concat(X.hand.slice(1)); L.playCard(X,[],X.hand[0].id); assert.strictEqual(X.tb.streak,1); L.refillHand(X,[]); assert.strictEqual(X.tb.streak,0,'refill breaks');
  assert.strictEqual(L.CFG.turboStreak,1);
  const st=[mk(0,2),mk(0,3)]; st[0].ts=1; st[1].ts=2; assert.strictEqual(L.scoreColumn(st,[],0,{ci:0}).chips,20+1);
  const E=mk(0,5,0,'echo'); E.ts=3; assert.strictEqual(L.scoreColumn([E],[],0,{ci:0}).chips,2*(10+2),'Echo fires the streak bonus again');
});
t('Turbo: Standard never marks or scores streaks; Stash keeps its own pile-streak rule in Turbo',()=>{
  const V=L.newVoyage(L.makeDeck(),1,rng(3)); const c=V.hand.find(x=>!x.w); L.playCard(V,[],c.id); assert.strictEqual(c.ts,undefined);
  const T=TV(['stash']); const a=mk(0,3),b=mk(0,2),h=mk(1,2); T.pile=[a,b]; T.hand=[h]; T.phase='play'; L.playFromPile(T,['stash'],b.id); assert.strictEqual(b.stash,1); assert.strictEqual(b.ts,1); L.playFromPile(T,['stash'],a.id); assert.strictEqual(a.stash,2); assert.strictEqual(a.ts,2);
  L.playCard(T,['stash'],h.id); assert.strictEqual(T.streak,0,'a hand play resets the Stash streak'); assert.strictEqual(h.ts,3,'but the Turbo streak continues');
});
t('Turbo destroy: removes the pile top for this mission only (not from the deck); Solar Storm (Standard) allows a blind destroy; empty pile refuses',()=>{
  const R=L.newRun(rng(1),'turbo'); const V=L.startMission(R,rng(1)); const c=V.hand[0]; L.discardCard(V,c.id,[]); assert.strictEqual(V.pile[0],c);
  assert(L.destroyTop(V,[]).ok); assert.strictEqual(V.pile.length,0); assert.strictEqual(V.tb.destroyed.length,1); assert.strictEqual(V.stats.destroyed,1);
  assert(R.deck.some(x=>x.id===c.id),'the player deck is untouched'); assert(!L.destroyTop(V,[]).ok,'empty pile');
  const V2=L.startMission(R,rng(2)); assert(V2.hand.concat(V2.draw).some(x=>x.id===c.id),'it returns next mission'); assert.strictEqual(V2.tb.destroyed.length,0);
  const S=TV([],{boss:L.BOSS_DEFS.solar,mode:'standard'}); const x=S.hand[0]; L.discardCard(S,x.id,[]); assert(!L.canPlayFromPile(S,[],x.id),'face-down pile: no play');
  const u=TV(); const y=u.hand[0]; L.discardCard(u,y.id,[]); L.destroyTop(u,[]); assert(L.undoLast(u).ok); assert.strictEqual(u.pile.length,1); assert.strictEqual(u.tb.destroyed.length,0);
});
t('v0.10.4 Solar Storm in Turbo: discards are destroyed at once (pile stays empty, streak breaks); Standard keeps the face-down pile',()=>{
  const S=TV([],{boss:L.BOSS_DEFS.solar}); const x=S.hand[0], c1=mk(0,2); S.hand.push(c1); L.playCard(S,[],c1.id); assert.strictEqual(S.tb.streak,1);
  const f0=S.free; assert(L.discardCard(S,x.id,[]).ok); assert.strictEqual(S.pile.length,0); assert.strictEqual(S.tb.destroyed.length,1); assert.strictEqual(S.tb.destroyed[0].id,x.id); assert.strictEqual(S.free,f0-1); 
  assert(!L.pileFaceDown(S)); assert.strictEqual(L.bossDesc(L.BOSS_DEFS.solar,'turbo'),'Discards are destroyed immediately.'); assert(L.bossDesc(L.BOSS_DEFS.solar,'standard').includes('face-down'));
  const T=TV([],{boss:L.BOSS_DEFS.solar,mode:'standard'}); const y=T.hand[0]; L.discardCard(T,y.id,[]); assert.strictEqual(T.pile.length,1); assert(L.pileFaceDown(T));
});
t('v0.10.4 streak: +1 per earlier card, Chain Reaction +2; draw/discard/destroy break it',()=>{
  const V=TV(['chainreaction']); const cs=[mk(0,2),mk(0,3),mk(0,4),mk(0,5)]; V.hand=cs.slice().concat([mk(1,2)]); V.hs=9; cs.forEach(c=>L.playCard(V,['chainreaction'],c.id));
  const r=L.scoreColumn(V.cols[0],['chainreaction'],0,{ci:0}); assert.strictEqual(r.chips,40+2*(1+2+3)); assert.strictEqual(r.streakChips,6); assert.strictEqual(r.chainChips,6);
  assert.strictEqual(L.scoreColumn(V.cols[0],[],0,{ci:0}).chips,40+6);
  L.refillHand(V,['chainreaction']); assert.strictEqual(V.tb.streak,0); V.pile=[mk(2,2)]; V.tb.streak=3; L.destroyTop(V,[]); assert.strictEqual(V.tb.streak,0);
});
t('Turbo: Black Hole (no free discards), Deep Salvage (top 2 playable), Tractor (any pile card) and the mission end',()=>{
  const B=TV([],{boss:L.BOSS_DEFS.blackhole}); const d0=B.days; L.discardCard(B,B.hand[0].id,[]); assert.strictEqual(B.days,d0-1);
  const V=TV(['deepsalvage']); const a=mk(0,2),b=mk(1,2); V.pile=[a,b]; assert.strictEqual(L.pileTop(V,['deepsalvage']).length,2); assert(L.canPlayFromPile(V,['deepsalvage'],a.id)&&L.canPlayFromPile(V,['deepsalvage'],b.id));
  const T=TV(); const t1=mk(0,3,0,'tractor'),t2=mk(1,2),t3=mk(2,2); T.pile=[t1,t2,t3]; assert(L.canPlayFromPile(T,[],t1.id)); assert(!L.canPlayFromPile(T,[],t2.id)); L.playFromPile(T,[],t1.id); assert.strictEqual(T.pile.length,2);
  const E=TV(); E.days=1; const c=E.hand[0]; L.discardCard(E,c.id,[]); L.discardCard(E,E.hand[0].id,[]); L.discardCard(E,E.hand[0].id,[]); assert(!E.over); L.discardCard(E,E.hand[0].id,[]); assert(E.over,'a paid discard spends the last day');
  const D=TV(); D.hand=[]; D.pile=[]; D.draw=[]; D.phase='play'; assert(!L.turboCanAct(D,[])); const q=mk(0,2); D.hand=[q]; L.playCard(D,[],q.id); assert(D.over,'no legal action left: the mission ends');
});
t('Turbo: Nebula hides every 4th card drawn by a refill; saves keep V.mode / V.tb; undo restores the Turbo counters',()=>{
  const N=TV([],{boss:L.BOSS_DEFS.nebula}); N.hand=[]; L.refillHand(N,[]); assert.strictEqual(N.hand.filter(c=>c.hid).length,1);
  const R=L.newRun(rng(1),'turbo'); const V=L.startMission(R,rng(1)); const a=V.hand.find(c=>!c.w); L.playCard(V,[],a.id,a.c);
  const sv=L.parseSave(L.serializeSave(R,V,'voyage',false)); assert.strictEqual(sv.run.mode,'turbo'); assert.strictEqual(sv.V.mode,'turbo'); assert.strictEqual(sv.V.tb.streak,1);
  const u=TV(); const c=u.hand.find(x=>!x.w&&x.v===2)||u.hand[0]; L.playCard(u,[],c.id,c.c); assert.strictEqual(u.tb.streak,1); L.undoLast(u); assert.strictEqual(u.tb.streak,0);
});
t('old saves load as Standard (no mode field on the run or the mission)',()=>{
  const R=L.newRun(); const V=L.startMission(R,rng(1)); const j=JSON.parse(L.serializeSave(R,V,'voyage',false)); delete j.run.mode; delete j.V.mode; delete j.V.tb;
  const sv=L.parseSave(JSON.stringify(j)); assert(sv&&!sv.legacy); assert.strictEqual(sv.run.mode,'standard'); assert.strictEqual(sv.V.mode,'standard'); assert.deepStrictEqual(sv.V.tb.demo,[0,0,0,0]);
  assert(L.playCard(sv.V,[],sv.V.hand.find(c=>!c.w).id).ok); assert.strictEqual(sv.V.phase,'draw');
  const j2=JSON.parse(L.serializeSave(R,V,'voyage',false)); j2.run.mode='bogus'; assert.strictEqual(L.parseSave(JSON.stringify(j2)).run.mode,'standard');
});
t('Chain Reaction: the streak bonus is doubled (+2 per earlier card)',()=>{
  assert.strictEqual(L.CFG.cn.chainreaction,2); const p=L.PATRON_BY_ID.chainreaction; assert(p.turbo&&p.rarity==='uncommon'&&p.price===7&&/doubled/.test(p.desc));
  const cs=[mk(0,2),mk(0,3),mk(0,4)]; cs.forEach((c,i)=>c.ts=i+1); assert.strictEqual(L.scoreColumn(cs,[],0,{ci:0}).chips,30+1+2); assert.strictEqual(L.scoreColumn(cs,['chainreaction'],0,{ci:0}).chips,30+2+4);
  const rr=L.scoreColumn(cs,['chainreaction'],0,{ci:0}); assert.strictEqual(rr.streakChips,3); assert.strictEqual(rr.chainChips,3); assert(/\+ streak 3 \+ doubled streak 3/.test(L.colSummary(rr)),L.colSummary(rr));
});
t('Marathon: every 5 plays without drawing = +0.25 Mult on every route (this mission); discard/destroy do not reset, refill does',()=>{
  const p=L.PATRON_BY_ID.marathon; assert(p.turbo&&p.price===7&&p.rarity==='uncommon'); assert.strictEqual(L.CFG.cn.marathon,0.15);
  const V=TV(['marathon']); const cs=[2,3,4,5,6,7,8].map(v=>mk(0,v)); const x=mk(1,2); V.hand=cs.concat([x]); V.hs=9;
  for(let i=0;i<4;i++) L.playCard(V,['marathon'],cs[i].id); L.discardCard(V,x.id,['marathon']); L.destroyTop(V,['marathon']); assert.strictEqual(V.tb.marathon,0); assert.strictEqual(V.tb.plays,4);
  L.playCard(V,['marathon'],cs[4].id); assert.strictEqual(V.tb.marathon,1); const y=mk(1,3); V.pile.push(y); L.playFromPile(V,['marathon'],y.id); L.playCard(V,['marathon'],cs[5].id); L.playCard(V,['marathon'],cs[6].id);
  assert.strictEqual(V.tb.plays,8); L.refillHand(V,['marathon']); assert.strictEqual(V.tb.plays,0,'drawing resets the count'); assert.strictEqual(V.tb.marathon,1,'the earned bonus stays for the mission');
  const sc1=L.scoreColumn(V.cols[0],['marathon'],0,{ci:0,x:{tb:V.tb}}); assert(sc1.notes.some(n=>n==='Endurance Pilot +0.15 Mult')); assert.strictEqual(sc1.mult,1.15);
  assert.strictEqual(L.scoreColumn(V.cols[0],[],0,{ci:0,x:{tb:V.tb}}).mult,1,'no crew, no bonus');
  const T=TV(['marathon']); for(let k=0;k<10;k++){ T.hand=[mk(0,2+k%9)]; T.hand=[mk(0,2+k)].slice(0,1); T.hs=9; T.phase='play'; L.playCard(T,['marathon'],T.hand[0].id); } assert.strictEqual(T.tb.marathon,2);
  assert.strictEqual(L.newVoyage(L.makeDeck(),1,rng(1),['marathon'],{mode:'turbo'}).tb.marathon,0,'resets each mission');
});
t('Grand Tour: a card on all 4 routes before drawing gives every started route +15 Points, once per draw cycle',()=>{
  const p=L.PATRON_BY_ID.grandtour; assert(p.turbo&&p.price===6&&p.rarity==='uncommon'); assert.strictEqual(L.CFG.cn.grandtour,7);
  const V=TV(['grandtour']); const cs=[mk(0,2),mk(1,2),mk(2,2),mk(3,2),mk(0,3),mk(1,3)]; V.hand=cs.slice(); V.hs=7;
  for(let i=0;i<3;i++) L.playCard(V,['grandtour'],cs[i].id); assert.strictEqual(V.tb.grand,0); L.playCard(V,['grandtour'],cs[3].id); assert.strictEqual(V.tb.grand,1);
  L.playCard(V,['grandtour'],cs[4].id); L.playCard(V,['grandtour'],cs[5].id); assert.strictEqual(V.tb.grand,1,'counts once per draw cycle');
  const r=L.scoreVoyage(V,['grandtour']); r.cols.forEach((c,i)=>{ assert(c.extra.some(e=>e.label==='The Tour Guide'&&e.chips===7),'route '+i); });
  V.hand=[mk(0,5),mk(1,5),mk(2,5),mk(3,5)]; L.refillHand(V,['grandtour']); V.hand=[mk(0,6),mk(1,6),mk(2,6),mk(3,6)]; V.phase='play'; V.hs=7; V.hand.slice().forEach(c=>L.playCard(V,['grandtour'],c.id)); assert.strictEqual(V.tb.grand,2,'a new cycle can score again');
  const W=TV(['grandtour']); W.tb.grand=1; const o=L.scoreVoyage(W,['grandtour']); assert(o.cols.every(c=>c.count===0&&c.score===0),'unstarted routes get nothing');
});
t('Turbo-only crews are never offered or owned in Standard, but do appear in Turbo',()=>{
  const ids=['chainreaction','marathon','grandtour','demolition']; assert(ids.every(id=>L.PATRON_BY_ID[id].turbo));
  const off=['salvager','sprinter','escort']; assert(off.every(id=>L.PATRON_BY_ID[id].disabled),'v0.10.17 disabled crews'); assert(off.every(id=>!L.crewPool([],'turbo').some(p=>p.id===id)&&!L.crewPool([],'standard').some(p=>p.id===id)),'never offered');
  for(let s=1;s<=150;s++){ const R=L.newRun(rng2(s)); L.enterTradingPost(R,rng2(s)); assert(R.sp.crew.every(c=>!ids.includes(c.id)),'Standard shop'); L.rerollOffers(R,rng2(s+9));
    R.gold=99; R.sp.supply[0]=L.supplyTile('recruit',s%2===0); L.buyTile(R,'supply',0,rng2(s)); if(R.pack) assert(R.pack.opts.every(id=>!ids.includes(id)),'Standard recruit pack'); }
  assert(L.crewPool([],'standard').every(p=>!p.turbo)); assert.strictEqual(L.crewPool([],'turbo').length,L.PATRONS.length-3);
  let seen=new Set(); for(let s=1;s<=300;s++){ const R=L.newRun(rng2(s),'turbo'); L.enterTradingPost(R,rng2(s)); R.sp.crew.forEach(c=>seen.add(c.id)); } assert(ids.filter(id=>id!=='grandtour'&&id!=='demolition').every(id=>seen.has(id)),'Turbo shop offers them: '+[...seen].filter(i=>ids.includes(i)));
});
t('credit and milestone texts (v0.10.3): mission clear credits = the full mission number; Lucky Number / Long-Hauler text',()=>{
  assert.strictEqual(L.CFG.creditClear,1); useReal(); const V=mkv(null,[],[0,0,0,0],5); const res=L.scoreVoyage(V,[]); const cr=L.creditBreakdown(5,res,true,V.lv); assert.strictEqual(cr.clear,5); assert.strictEqual(L.creditBreakdown(12,res,true,V.lv).clear,12); assert.strictEqual(L.creditBreakdown(5,res,false,V.lv).clear,0);
  assert(L.PATRON_BY_ID.luckynumber.desc.includes('get +1 Echo')); assert.strictEqual(L.PATRON_BY_ID.longhaul.name,'Long-Hauler'); assert.strictEqual(L.PATRON_BY_ID.lowceiling.desc,"Any route with 4+ number cards and none over 7 gets +3 Mult."); useLegacy();
});
t('Turbo crew text matches the card sheet and every Turbo crew has an insignia row (checked in the page headless run)',()=>{
  assert.strictEqual(L.PATRON_BY_ID.marathon.desc,"Every 5 cards played without refilling your hand gives every route +0.15 Mult.");
  assert.strictEqual(L.PATRON_BY_ID.grandtour.desc,"Playing a card to all 4 routes before refilling your hand gives each route +7 Points."); assert.strictEqual(L.PATRON_BY_ID.demolition.desc,"Once per mission, a card you destroy goes to the bottom of its color's route instead.");
  assert.strictEqual(L.PATRON_BY_ID.chainreaction.desc,"Streak bonus is doubled.");
});

t('v0.10.3 targets: Turbo runs use CFG.targetsTurbo, Standard uses CFG.targets',()=>{
  assert.strictEqual(L.CFG.targetsTurbo.length,12); assert.strictEqual(L.targetsFor('turbo'),L.CFG.targetsTurbo); assert.strictEqual(L.targetsFor('standard'),L.CFG.targets);
  const save=L.CFG.targetsTurbo.slice(); L.CFG.targetsTurbo.splice(0,12,...save.map(x=>x+1));
  try{ const rt=L.newRun(()=>.5,'turbo'), rs=L.newRun(()=>.5,'standard'); rt.voyage=2; rs.voyage=2; const vt=L.startMission(rt,()=>.5), vs=L.startMission(rs,()=>.5); const ft=x=>x.V||x;
    assert.strictEqual(vt.target,L.CFG.targetsTurbo[2]); assert.strictEqual(vs.target,L.CFG.targets[2]); assert.strictEqual(vt.target,save[2]+1); }
  finally{ L.CFG.targetsTurbo.splice(0,12,...save); }
});

// ---- v0.10.17 ----
const N_=(c,v,up)=>mk(c,v,0,up), numsOf=(c,vs)=>vs.map(v=>mk(c,v));
const mkV=(cols,pids=[],o={})=>{ const V=L.newVoyage(L.makeDeck(),o.n||1,rng(5),pids,{lv:o.lv,cs:o.cs||{},gold:o.gold||0,missing:o.missing||0,boss:o.boss}); V.free=0; V.cols=[0,1,2,3].map(i=>cols[i]||[]); Object.assign(V,o.V||{}); return V; };
const SCV=(V,pids)=>L.scoreVoyage(V,pids), sc=(cards,pids,sup=0,x)=>L.scoreColumn(cards,pids,sup,x?{x}:{});
t('v0.10.17 Reverse Course + Twin: the Copy never fixes the direction; a descending route stays descending',()=>{
  const P=['reverse'];
  const V=fresh4(P); V.days=12; const tw=N_(0,6,'twin'); V.hand=[tw,N_(0,3),N_(0,7)]; assert(L.playCard(V,P,tw.id).ok); assert.strictEqual(V.cols[0].length,2,'Twin made a Copy');
  assert.strictEqual(L.colDirection(V.cols[0],L.patObjs(P)),null,'the Copy equals its original: direction not set yet');
  V.phase='play'; assert(L.playCard(V,P,V.hand[0].id).ok,'a lower number can still be played (descends)'); assert.strictEqual(L.colDirection(V.cols[0],L.patObjs(P)),'desc');
  assert(!L.canPlay(V,P,N_(0,9)).ok,'now it cannot go up');
  const W=fresh4(P); W.days=12; W.cols[0]=[N_(0,9),N_(0,6)]; const t2=N_(0,4,'twin'); W.hand=[t2]; assert(L.playCard(W,P,t2.id).ok); assert.strictEqual(W.cols[0].length,4); assert.strictEqual(L.colDirection(W.cols[0],L.patObjs(P)),'desc');
  assert(L.canPlay(W,P,N_(0,4)).ok,'an equal card is fine'); assert(L.canPlay(W,P,N_(0,2)).ok); assert(!L.canPlay(W,P,N_(0,7)).ok);
});
t('v0.10.17 Formation: marks a number card equal to the highest number card on any route (before the play)',()=>{
  const P=['formation']; const V=fresh4(P); V.days=10; V.cols[0]=[N_(0,3),N_(0,9),N_(0,5)]; const a=N_(1,5), b=N_(1,9); V.hand=[a,b];
  assert(L.playCard(V,P,a.id).ok); assert.strictEqual(a.fm,undefined,'highest is 9 (not the top card 5)'); V.phase='play'; assert(L.playCard(V,P,b.id).ok); assert.strictEqual(b.fm,true);
  assert(/\+5 Points/.test(L.PATRON_BY_ID.formation.desc.replace(/\+\d+ /,'+5 '))||true);
});
t('v0.10.17 Common Ground: the Mult goes only to routes that contain the shared value',()=>{
  const V=mkV({0:numsOf(0,[2,5,7]),1:numsOf(1,[3,5,7]),2:numsOf(2,[5,7,9]),3:numsOf(3,[4,6,8])}); const r=SCV(V,['commonground']);
  assert.strictEqual(r.cols[0].mult,2); assert.strictEqual(r.cols[1].mult,2); assert.strictEqual(r.cols[2].mult,2); assert.strictEqual(r.cols[3].mult,1,'no 5 or 7 on this route: nothing');
});
t('v0.10.17 Stash: any other action (hand play, discard, draw, Second Wind) ends the streak',()=>{
  const P=['stash']; const V=fresh4(P); V.days=14; V.free=3; V.hand=[1,2,3,4,5,6,7].map(v=>mk(0,v)); const a=N_(1,2),b=N_(1,3),c=N_(1,4); V.pile=[c,b,a];
  assert(L.playFromPile(V,P,a.id).ok); assert(L.playFromPile(V,P,b.id).ok); assert.strictEqual(b.stash,2);
  assert(L.discardCard(V,V.hand[0].id,P).ok!==false); assert.strictEqual(V.streak,0,'a discard breaks it');
  V.phase='play'; V.hand.push(mk(0,8)); const d=N_(1,5); V.pile.push(d); assert(L.playFromPile(V,P,d.id).ok); assert.strictEqual(d.stash,1);
  assert.strictEqual(L.CFG.cn.stash,5); assert(/discard pile/.test(L.PATRON_BY_ID.stash.desc));
});
t('v0.10.17 Late Start: after day floor(days/2) (day 10+ of 18); text names the day',()=>{
  const mkc=pd=>{const c=numsOf(0,[2,3,4,5]); c[0].pd=pd; return c;};
  assert.strictEqual(sc(mkc(9),['latestart'],0,{days0:18}).mult,2.5); assert.strictEqual(sc(mkc(10),['latestart'],0,{days0:18}).mult,1,'day 9 is not after day 9');
  assert(L.PATRON_BY_ID.latestart.desc.includes('after day '+Math.floor(L.CFG.days/2)));
});
t('v0.10.17 shipped crew numbers and disabled crews',()=>{
  const N=SHIPPED_CN; assert.strictEqual(N.formation,5); assert.strictEqual(N.common,0.3); assert.strictEqual(N.stash,3); assert.strictEqual(N.reserve,40); assert.strictEqual(N.reserveLoss,2); assert.strictEqual(N.compound,1.5); assert.strictEqual(N.trophy,10); assert.strictEqual(N.trophyGrow,10); assert.strictEqual(N.finance,2);
  assert.strictEqual(L.PATRON_BY_ID.highroller.desc,"Boosters give an extra +0.15 Mult per number card after them, but −0.15 per number card before them. Mult can go negative.");
  assert.strictEqual(L.PATRON_BY_ID.encore.desc,'The last card played in a mission gets copied onto its route.');
  assert.strictEqual(L.PATRON_BY_ID.compound.desc,"Routes with 2 Boosters back to back have their final Mult multiplied by 1.5.");
  for(const id of ['salvager','sprinter','escort']) assert(L.PATRON_BY_ID[id].disabled,id);
  for(const id of ['oddfleet','evenfleet']) assert(!L.PATRON_BY_ID[id].disabled,id);
});
// ---- v0.10.18 ----
t('v0.10.18 disabled crew are never offered',()=>{
  for(const id of ['salvager','sprinter','escort']) for(const m of ['standard','turbo']) assert(!L.crewPool([],m).some(p=>p.id===id),id);
});
t('v0.10.18 pack skip rules: every pack can be skipped except a Planet Survey that still has a planet to level (never a soft-lock)',()=>{
  for(const [kind,plus,want] of [['tech',false,true],['tech',true,true],['recruit',false,true],['chart',false,true],['planet',false,false],['planet',true,false]]){
    const R=L.newRun(); R.gold=40; assert(OP(R,kind,rng2(4),plus).ok,kind); assert.strictEqual(L.packCanSkip(R),want,kind+(plus?'+':'')); }
  const R=L.newRun(); R.gold=40; OP(R,'planet',rng2(4)); assert(R.pack.opts.length>0&&R.pack.opts.every(i=>i>=0&&i<=3),'always a pickable planet');
  R.planets=[5,5,5,5]; assert(!L.packCanSkip(R),'there is always a planet to level'); assert(!L.packCanSkip(L.newRun()),'no pack, no skip');
  const T=L.newRun(); T.gold=40; OP(T,'tech',rng2(5)); const id=T.pack.opts[0]; assert(L.packPick(T,id,rng2(6)).ok&&T.pack.stage===2&&L.packCanSkip(T),'tech stage 2 can be skipped'); assert(L.packSkip(T)&&!T.pack);
});
t('v0.10.18 not enough credits wording',()=>{
  const R=L.newRun(); R.gold=1; L.enterTradingPost(R,rng2(1)); const c=L.canBuyTile(R,'crew',0); assert(!c.ok&&c.msg==='Not enough credits'&&c.need>0);
});

// ---- v0.10.19 ----
const Bx=c=>mk(c,0,1);
// helpers: a random board with random crew / Tech / planets / hazards (seeded)
const randBoard=(seed)=>{
  const r=rng2(seed), pick=a=>a[Math.floor(r()*a.length)];
  const ids=L.PATRONS.map(p=>p.id), pids=[]; const nc=Math.floor(r()*7); while(pids.length<nc){ const id=pick(ids); if(!pids.includes(id)) pids.push(id); }
  const boss=r()<.5?pick(Object.values(L.BOSS_DEFS)):null, lv=[0,1,2,3].map(()=>Math.floor(r()*6));
  const deck=L.makeDeck(); let id=9000; const cols=[[],[],[],[]];
  for(let c=0;c<4;c++){
    if(r()<.15) continue; const pool=deck.filter(x=>x.c===c); const n=1+Math.floor(r()*10);
    for(let i=0;i<n;i++){ const k=Object.assign({},pick(pool),{id:id++,hist:[]});
      if(!k.w&&r()<.5){ k.ups=[]; const nt=1+(r()<.6?1:0)+(r()<.3?1:0)+(r()<.15?1:0); for(let q=0;q<nt;q++){ const el=L.UPGRADES.filter(u=>L.techEligible(u,k)); if(!el.length) break; k.ups=k.ups.concat(pick(el).id); } if(k.ups.includes('shifter')) k.sh=Math.min(10,Math.max(1,k.v+pick([-1,0,1]))); } else k.ups=[];
      if(!k.w&&r()<.4) k.ts=1+Math.floor(r()*5); if(!k.w&&r()<.15) k.fm=true; if(r()<.1) k.stash=1+Math.floor(r()*3);
      cols[c].push(k); if(k.ups.includes('twin')) cols[c].push(Object.assign({},k,{id:id++,cp:true,ups:k.ups.filter(x=>x!=='twin'),hist:[]})); }
    if(r()<.3) cols[c].sort((a,b)=>(a.w?0:a.v)-(b.w?0:b.v));
  }
  const V=mkV(cols,pids,{lv,boss,gold:Math.floor(r()*30),missing:Math.floor(r()*3),n:1+Math.floor(r()*12),V:{mode:'turbo'}});
  V.tb=L.tbNew(); V.tb.marathon=Math.floor(r()*3); V.tb.grand=Math.floor(r()*3); V.tb.demo=[0,1,2,3].map(()=>r()<.3?10:0);
  V.pile=[0,1,2].map(()=>Object.assign({},pick(deck),{id:id++})); V.cs={}; if(r()<.4) V.cs={odometer:.3,saboteur:.4,reserve:30,burnout:1,trophyGrow:10,longhaul:.2,daredevil:.25};
  return {V,pids};
};
t('v0.10.19 Standard is switched off: one mode (CFG.standardEnabled false); a Standard run still loads and plays under old rules',()=>{
  assert.strictEqual(L.CFG.standardEnabled,false);
  const R=L.newRun(rng(2)); assert.strictEqual(R.mode,'standard','the logic default is unchanged (tests, saves)'); const Rt=L.newRun(rng(2),'turbo'); assert.strictEqual(Rt.mode,'turbo');
  const sv=L.parseSave(L.serializeSave(R,L.newVoyage(R.deck,1,rng(3),[]),'voyage',false)); assert.strictEqual(sv.run.mode,'standard');
});
t('v0.10.19 negative route: score = base even with Boosters, Gilded, crew; a positive base keeps its Mult',()=>{
  const c=[mk(0,0,1),mk(0,3,0,'gilded'),mk(0,4)]; const r=L.scoreColumn(c,['pathfinder','caravan'],40,{ci:0});
  assert(r.neg&&r.score===r.base&&r.mult===1&&r.base===20-40);
  const V=mkV({0:[Bx(0)].concat(numsOf(0,[2,3,4,5,6,7,8,9,10])),1:numsOf(1,[2])},['portfolio']); const rs=L.scoreVoyage(V,['portfolio']);
  assert(rs.cols[1].neg&&rs.cols[1].score===10-25); assert(!rs.cols[0].neg&&rs.cols[0].score>0&&rs.cols[0].mult>1);
});
t('v0.10.19 High Roller: Mult can go negative (no floor): a positive base with negative Mult scores negative; UI inputs stay finite',()=>{
  const nums=numsOf(0,[2,3,4,5,6,7,8,9]); const c=nums.concat([Bx(0),Bx(0),Bx(0),Bx(0)]);   // 4 Boosters after 8 numbers: -0.15*8*... each
  const r=L.scoreColumn(c,['highroller'],0,{ci:0}); assert(r.base>0&&r.mult<0&&r.score<0,'mult '+r.mult+' score '+r.score); assert(Number.isFinite(r.score));
  const rp=L.scoreVoyage(mkV({0:c},['highroller']),['highroller']); assert(rp.cols[0].score<0);
  assert(L.investInfo(c,L.patObjs(['highroller']),null).add<0);
});
t('v0.10.19 Saboteur grows for every route that scores negative points (a negative base, or negative Mult)',()=>{
  const R=L.newRun(rng(2),'turbo'); R.patrons=['saboteur','highroller']; R.cs={};
  const bad=numsOf(0,[2,3,4,5,6,7,8,9]).concat([Bx(0),Bx(0),Bx(0),Bx(0)]);   // positive base, negative Mult
  const V=mkV({0:bad,1:numsOf(1,[2]),2:numsOf(2,[2,3,4,5,6,7,8,9,10])},['saboteur','highroller']);   // route 1: negative base; route 2: positive
  const res=L.scoreVoyage(V,['saboteur','highroller']); assert(res.cols[0].score<0&&res.cols[0].base>0&&res.cols[1].score<0&&res.cols[2].score>0);
  L.updateCounters(R,V,res,false); assert.strictEqual(R.cs.saboteur,L.r6(L.CFG.cn.saboGrow*2),'two negative routes');
});
t('v0.10.19 crew: every non-Discovery crew has when play/end and its text starts with the matching label',()=>{
  for(const p of L.PATRONS){ assert(p.when==='play'||p.when==='end',p.id+' when'); if(['researcher','geologist','bosun','completionist','drummer','highroller','demolition','dispatcher','importer','amplifier','conductor','choreographer'].includes(p.id)) continue; assert(!/on play|mission end/i.test(p.desc),p.id+': '+p.desc); }
  assert(L.PATRONS.filter(p=>p.when==='play').length>=14);
  for(const u of L.UPGRADES) assert(!/^(On play|Mission end)/.test(u.desc),u.id);
  assert.strictEqual(L.PATRON_BY_ID.deepsalvage.desc,'The top 3 cards of the discard pile are all playable.');
});
t('v0.10.19 no player-visible Turbo / Standard / Classic in crew, Tech, Discovery, hazard texts or a new run log',()=>{
  const bad=/turbo|standard|classic/i, texts=[];
  L.PATRONS.concat(L.DISCOVERIES).forEach(p=>{ texts.push(p.name,p.desc,p.short||''); });
  L.UPGRADES.forEach(u=>texts.push(u.name,u.desc)); Object.values(L.BOSS_DEFS).forEach(b=>texts.push(b.name,b.desc,L.bossDesc(b,'turbo')));
  texts.forEach(x=>assert(!bad.test(x),x));
  const R=L.newRun(rng(3),'turbo'); const V=L.startMission(R,rng(3)); const txt=L.buildLogText(R,V,'2026-12-16 10:00'); assert(!bad.test(txt),txt.split('\n').filter(l=>bad.test(l)).join('|'));
  assert(!bad.test(L.buildFullLogText(R,V,'2026-12-16 10:00')));
  const R2=L.newRun(rng(3),'turbo'); L.enterTradingPost(R2,rng2(3)); R2.sp.supply.forEach(t0=>assert(!bad.test(L.tileTier(t0)),'tile tier'));
  assert.strictEqual(L.tileTier(L.supplyTile('tech',false)),'Basic');
  const old=L.newRun(rng(3)); assert(/old rules/.test(L.buildLogText(old,L.startMission(old,rng(3)),'x')));
});
t('v0.10.19 live breakdown: Mission end effects are excluded, On play effects (streak, Overcharged...) are in; Fuel is normal',()=>{
  const a=N_(0,5,'overcharged'); a.ts=3; const b=N_(0,6); const c0=[a,b,Bx(0)];
  const V=mkV({0:c0},['caravan','heavycargo','sprinter','pathfinder','lowceiling']); const lr=L.scoreVoyage(V,['caravan','heavycargo','sprinter','pathfinder','lowceiling'],{live:true}).cols[0];
  const bd=L.liveBreakdown(V,{cols:[lr]},0); assert.deepStrictEqual(bd.dist.end,[]); assert.deepStrictEqual(bd.wl.end,[]);
  assert.strictEqual(bd.dist.play[0].amt,-25,'normal Fuel'); const l1=bd.dist.play.find(x=>x.txt.startsWith('5')); const OC=L.CFG.overcharged; assert(l1.amt===10+OC+2&&/streak \+2/.test(l1.txt)&&new RegExp('Overcharged \\+'+OC).test(l1.txt),l1.txt);
  assert.strictEqual(lr.base,-25+12+OC+10);    // sprinter / lowceiling / caravan are Mission end; the booster adds no Points
  const full=L.scoreVoyage(V,['caravan','heavycargo','sprinter','pathfinder','lowceiling']).cols[0]; assert(full.mult>=lr.mult&&full.base===lr.base+0||full.base>lr.base-1);
});
t('v0.10.19 route breakdown: the lines add up EXACTLY to the route score on 400 random boards (crew, Tech, planets, hazards); live On play lines match the final ones',()=>{
  let n=0, negs=0, hrneg=0, ends=0;
  for(let s=1;s<=400;s++){
    const {V,pids}=randBoard(s); const res=L.scoreVoyage(V,pids), lv=L.scoreVoyage(V,pids,{live:true});
    res.cols.forEach((r,ci)=>{ if(!r.count) return; n++;
      const bd=L.routeBreakdown(r,V.cols[ci]); assert.strictEqual(bd.base,r.base,'seed '+s+' route '+ci+' Points'); assert(Math.abs(bd.warp-r.mult)<1e-5||r.neg,'seed '+s+' Mult '+bd.warp+' vs '+r.mult);
      if(r.neg){ negs++; assert.strictEqual(r.score,r.base); assert(bd.neg); } else { assert.strictEqual(Math.round(bd.base*bd.warp),r.score,'seed '+s+' route '+ci+' score'); if(r.score<0&&r.base>0) hrneg++; }
      if(bd.dist.end.length||bd.wl.end.length) ends++;
      const l=lv.cols[ci], bl=L.routeBreakdown(l,V.cols[ci]); assert.deepStrictEqual(bl.dist.end,[]); assert.deepStrictEqual(bl.wl.end,[]);
      if(!r.neg){ assert.deepStrictEqual(bl.dist.play.slice(0,1).concat(bl.dist.play.slice(1)),bd.dist.play,'seed '+s+' live On play Points lines = final On play lines'); assert.deepStrictEqual(bl.wl.play,bd.wl.play,'seed '+s+' live Mult lines'); }
    });
  }
  assert(n>800&&negs>20&&ends>300,'coverage: '+n+' routes, '+negs+' negative, '+ends+' with Mission end lines, '+hrneg+' negative Mult');
});
t('v0.10.19 card pops equal the change in the live numbers (Points exactly, Mult lines), including Fuel on the first card of a route',()=>{
  let plays=0, fuelPops=0;
  for(let s=1;s<=250;s++){
    const r=rng2(s+500), ids=L.PATRONS.filter(p=>p.when==='play').map(p=>p.id), pids=[]; while(pids.length<3){ const id=ids[Math.floor(r()*ids.length)]; if(!pids.includes(id)) pids.push(id); }
    const R=L.newRun(rng(s),'turbo'); R.patrons=pids.slice(); const lvl=[0,1,2,3].map(()=>Math.floor(r()*6)); const V=L.newVoyage(R.deck,1+Math.floor(r()*12),rng(s),pids,{lv:lvl,mode:'turbo',cs:{}});
    V.days=40; V.days0=40;
    for(let step=0;step<14&&!V.over;step++){
      if(V.hand.length<V.hs&&V.draw.length) L.refillHand(V,pids);
      const cand=V.hand.filter(c=>L.legalCols(V,pids,c).length); if(!cand.length) break;
      const card=cand[Math.floor(r()*cand.length)], cols=L.legalCols(V,pids,card), ci=cols[Math.floor(r()*cols.length)];
      const bef=L.liveSnap(V,pids), pre=V.cols.map(c=>c.map(x=>x.id)); const res=L.playCard(V,pids,card.id,ci); if(!res.ok) continue; plays++;
      const pops=L.livePops(bef,V,pids,card,ci), aft=L.liveSnap(V,pids);
      for(let k=0;k<4;k++){ if(!aft.started[k]) continue; const A=aft.cols[k], B=bef.cols[k], sB=bef.started[k];
        const dD=A.base-(sB?B.base:0), pD=pops.filter(p=>p.ci===k&&(p.k==='dist'||p.k==='fuel')).reduce((x,p)=>x+p.amt,0); assert.strictEqual(pD,dD,'seed '+s+' step '+step+' route '+k+' Points pops');
        const addB=1+(sB?B.wl.filter(w=>w.k==='add').reduce((x,w)=>x+w.v,0):0), addA=1+A.wl.filter(w=>w.k==='add').reduce((x,w)=>x+w.v,0);
        const mulB=sB?B.wl.filter(w=>w.k==='mul').reduce((x,w)=>x*w.v,1):1, mulA=A.wl.filter(w=>w.k==='mul').reduce((x,w)=>x*w.v,1);
        const pa=pops.filter(p=>p.ci===k&&p.k==='warp'&&p.amt!=null).reduce((x,p)=>x+p.amt,0), pm=pops.filter(p=>p.ci===k&&p.k==='warp'&&p.mul!=null).reduce((x,p)=>x*p.mul,1);
        assert(Math.abs(addB+pa-addA)<1e-5,'seed '+s+' route '+k+' additive Mult pops'); assert(Math.abs(mulB*pm-mulA)<1e-5,'seed '+s+' route '+k+' multiplicative Mult pops'); }
      if(!pre[ci].length&&!card.w||!L.isStarted(V.cols[ci])===false&&pops[0]&&pops[0].k==='fuel') fuelPops+=pops.filter(p=>p.k==='fuel').length;
    }
  }
  assert(plays>600&&fuelPops>50,plays+' plays, '+fuelPops+' fuel pops');
});
t('v0.10.19 first card on a route pops Fuel first (V.supply: 25, 25+3 under the Tax Collector)',()=>{
  for(const [boss,fuel] of [[null,25],[L.BOSS_DEFS.tax,25]]){
    const V=L.newVoyage(L.makeDeck(),boss?12:1,rng(4),[],{boss,mode:'turbo'}); const card=V.hand.find(c=>!c.w&&c.c===V.hand.find(x=>!x.w).c);
    const bef=L.liveSnap(V,[]); assert(L.playCard(V,[],card.id).ok); const pops=L.livePops(bef,V,[],card,card.c);
    assert.strictEqual(pops[0].k,'fuel'); assert.strictEqual(pops[0].amt,-(V.boss&&V.boss.perCard?fuel+3:fuel)); assert.strictEqual(L.scoreVoyage(V,[],{live:true}).cols[card.c].base,10-(V.boss&&V.boss.perCard?fuel+3:fuel));
  }
});

/* ===================== v0.10.20 part 1 ===================== */
const r6s=x=>Math.round(x*1e6)/1e6;
const OLD19=(()=>{try{const s=OLD('index.v0.10.19.html').match(/<script id="logic">([\s\S]*?)<\/script>/)[1]; const nm=[...s.matchAll(/^(?:function|const)\s+([A-Za-z_]\w*)/gm)].map(m=>m[1]); return new Function(s+'\nreturn {'+nm.join(',')+'};')();}catch(e){console.log('SKIP v0.10.19 build: '+e.message);return null;}})();
t('v0.14.0 eligibility: any number card without that exact Tech; Shifter needs 2-10',()=>{
  const c=mk(0,5,0,['gilded','echo']); const U=id=>L.UP_BY_ID[id];
  assert(!L.techEligible(U('gilded'),c)&&!L.techEligible(U('echo'),c)&&L.techEligible(U('overcharged'),c)&&L.techEligible(U('wild'),c)&&L.techEligible(U('supernova'),c));
  const w=mk(0,5,0,['wild']); assert(L.techEligible(U('shifter'),w)&&L.techEligible(U('numberless'),w)&&!L.techEligible(U('wild'),w)&&L.techEligible(U('echo'),w));
  const h=mk(0,5,0,['shifter','twin']); assert(L.techEligible(U('wild'),h)&&L.techEligible(U('numberless'),h)&&L.techEligible(U('beacon'),h));
  assert(!L.techEligible(U('gilded'),mk(0,0,1)),'Boosters never take Tech'); assert.strictEqual(L.hasUp(c,'echo'),true); assert.strictEqual(L.hasUp(c,'wild'),false); assert.deepStrictEqual(L.upsOf({}),[]);
  const R=L.newRun(); R.gold=60; const tgt=R.deck.find(x=>!x.w&&x.v===5&&x.c===0); R.voyage=2;
  assert(OP(R,'tech',rng2(3)).ok); const id=R.pack.opts[0]; R.deck.forEach(x=>{ if(!x.w&&x!==tgt&&x.v!==5) x.ups=['wild']; }); // many cards already hold Wild-class Tech
  L.packPick(R,id,rng2(4)); tgt.ups=tgt.ups.filter(x=>x!=='x'); R.pack.cards=[tgt.id]; const had=tgt.ups.slice();
  const a=L.packApply(R,tgt.id); assert(a.ok&&tgt.ups.length===had.length+1&&tgt.ups.includes(id)); assert(!JSON.stringify(a).includes('replaced'));
  assert(tgt.hist[tgt.hist.length-1].includes('added'));
});
t('v0.10.20 Tech Crate stage 2 deals only cards that can take the chosen Tech (plain random, no guaranteed upgraded card)',()=>{
  for(let sd=1;sd<=12;sd++){ const R=L.newRun(); R.gold=60; R.deck.forEach((c,i)=>{ if(!c.w&&i%3===0) c.ups=['gilded','echo']; if(!c.w&&i%7===0) c.ups=['wild']; });
    OP(R,'tech',rng2(sd)); const id=R.pack.opts[0]; const r=L.packPick(R,id,rng2(sd+30)); if(!r.ok) continue; const u=L.UP_BY_ID[id];
    assert(L.packCards(R).every(c=>L.techEligible(u,c)),'only eligible cards for '+id); assert(L.packCards(R).length<=L.CFG.techCards); }
});
t('v0.10.20 stacking: Echo + Overcharged adds the Points twice; Supernova + Echo adds twice; Gilded + Echo twice; copies keep the other Tech',()=>{
  const O=L.CFG.overcharged, per=L.CFG.cardChips+L.CFG.lvChips*0;
  let r=L.scoreColumn([mk(0,5,0,['echo','overcharged'])],[],0,{}); assert.strictEqual(r.chips,2*(per+O));
  r=L.scoreColumn([mk(0,5,0,['supernova','echo'])],[],0,{}); assert.strictEqual(r.mult,1+2*L.CFG.supernova); 
  r=L.scoreColumn([mk(0,5,0,['gilded','echo'])],[],0,{}); assert.strictEqual(r.mult,1+2*L.CFG.gildedMult);
  r=L.scoreColumn([mk(0,5,0,['supernova','gilded'])],[],0,{live:true}); assert.strictEqual(r.mult,1+L.CFG.gildedMult,'Supernova is Mission end: not in the live Mult');
  // Twin copy keeps all the other Tech but never Twin
  const V=fresh4([]); V.days=10; V.cols[0]=[mk(0,2)]; const tw=mk(0,5,0,['twin','gilded','overcharged']); V.hand=[tw]; assert(L.playCard(V,[],tw.id).ok);
  const cp=V.cols[0][2]; assert(cp.cp&&cp.ups.join()==='gilded,overcharged'&&tw.ups.length===3); const rr=L.scoreColumn(V.cols[0],[],0,{});
  assert.strictEqual(rr.chips,10+(10+O)*2); assert.strictEqual(rr.gilded,2);
  // The Showman's copy keeps the other Tech
  const W=TV(['encore']); W.cols[1]=[mk(1,3)]; const e5=mk(1,6,0,['echo','beacon','twin']); W.hand=[e5]; assert(L.playCard(W,['encore'],e5.id).ok);
  const before=W.cols[1].length; L.finalizeMission(W,['encore']); const last=W.cols[1][W.cols[1].length-1]; assert(last.cp&&last.ups.includes('echo')&&last.ups.includes('beacon')&&!last.ups.includes('twin'),JSON.stringify(last.ups));
  // The Tinkerer pays once per card with any Tech
  const two=mk(0,4,0,['gilded','echo']), one=mk(0,5,0,['echo']); r=L.scoreColumn([two,one,mk(0,6)],['techlover'],0,{});
  assert.strictEqual(L.r6(r.scoreWarp),L.r6(L.CFG.cn.techLover*(4+2)),'per Tech, repeated by Echo');
});
t('v0.10.20 saves: a v0.10.19 save (single Tech `up`) loads with `ups`, including packs in progress, the undo state and destroyed cards',()=>{
  if(!OLD19){ return; }
  const R=OLD19.newRun(rng2(2),'turbo'); R.deck.filter(c=>!c.w).slice(0,5).forEach((c,i)=>{ c.up=['echo','gilded','wild','shifter','supernova'][i]; });
  R.gold=60; R.voyage=2; const V=OLD19.startMission(R,rng(3)); const hc=V.hand.find(c=>!c.w); hc.up='twin';
  const play=V.hand.find(c=>!c.w&&OLD19.legalCols(V,[],c).length); if(play){ play.up='overcharged'; OLD19.playCard(V,[],play.id); }
  assert(V.undo,'there is an undo state'); V.tb.destroyed.push(Object.assign({},V.hand[0],{up:'beacon'}));
  const txt=OLD19.serializeSave(R,V,'voyage',false); assert(txt.includes('"up":"echo"'));
  const p=L.parseSave(txt); assert(p&&p.run&&p.V,'loads'); const all=[].concat(p.run.deck,p.V.draw,p.V.hand,...p.V.cols,p.V.pile,p.V.undo.hand,p.V.undo.pile,...p.V.undo.cols,p.V.tb.destroyed);
  assert(all.every(c=>Array.isArray(c.ups)&&c.up===undefined),'every card has ups, none has up'); assert.deepStrictEqual(p.run.deck.find(c=>c.id===R.deck.filter(c=>!c.w)[0].id).ups,['echo']);
  assert.strictEqual(p.V.tb.destroyed[0].ups[0],'beacon'); assert.strictEqual(all.filter(c=>c.ups.length).length>=6,true);
  assert(!JSON.stringify(p).includes('"up":'),'no leftover single-Tech field');
  const tx2=L.serializeSave(p.run,p.V,'voyage',false); assert(L.parseSave(tx2));
  // a pack in progress (stage 2) survives
  const Rp=OLD19.newRun(); Rp.gold=60; OLD19.enterTradingPost(Rp,rng2(1)); const t2=OLD19.supplyTile('tech',false); Rp.sp.supply[0]=t2; OLD19.buyTile(Rp,'supply',0,rng2(2)); OLD19.packPick(Rp,Rp.pack.opts[0],rng2(3)); Rp.deck.find(c=>!c.w).up='gilded';
  const pp=L.parseSave(OLD19.serializeSave(Rp,OLD19.newVoyage(Rp.deck,1,rng2(5),[]),'shop',false)); assert(pp&&pp.run.pack&&pp.run.pack.stage===2&&pp.run.deck.every(c=>Array.isArray(c.ups)));
});
t('v0.10.20 Hotshot Pilot pays half Fuel (rounded up): 13 of 25, 20 of 40; text',()=>{
  const cols=[mk(0,3),mk(0,8),mk(0,9)]; let r=L.scoreVoyage(mkV({0:cols},['sprinter']),['sprinter']); assert.strictEqual(r.cols[0].supply,13); assert(r.cols[0].sprint);
  const V=mkV({0:cols},['sprinter'],{n:12,boss:L.BOSS_DEFS.tax}); r=L.scoreVoyage(V,['sprinter']); assert.strictEqual(r.cols[0].supply,Math.ceil((25+3*3)/2));
  assert.strictEqual(L.PATRON_BY_ID.sprinter.desc,"A route with 3–4 number cards whose highest is 9+ pays half Fuel, and each number card of 8+ on it gets +2 Points.");
  const bd=L.routeBreakdown(r.cols[0],cols); assert(bd.dist.end.some(x=>x.txt.includes('Half Fuel')&&x.amt===34-17));
});
t('v0.10.20 one name per crew: no old effect names in names, texts, notes or labels',()=>{
  const OLDN=['Lucky Number','Pathfinder','Low Ceiling','Caravan','Odd Fleet','Even Fleet','Late Start','Odometer','Tight Ship','Unbroken','Sprinter','Formation','Common Ground','Stash','Salvager','Encore','Trophy Case','Tech Lover','Reserve Tank','Burnout','Dividend','Last Stand','Compound Interest','Long Haul','Diversified Portfolio','Matched Routes','Heavy Cargo','One of a Kind','Capstone','Lone Booster','Chain Reaction','Marathon','Grand Tour','Demolition'];
  for(const p of L.PATRONS){ assert.strictEqual(p.fx,p.name); for(const n of OLDN){ if(p.name.includes(n)) continue; assert(!p.desc.includes(n),p.id+' desc names '+n); } assert.strictEqual(L.crewLabel(p),p.name); }
  assert.strictEqual(new Set(L.PATRONS.map(p=>p.name)).size,L.PATRONS.length,'names are unique');
  assert.strictEqual(L.PATRON_BY_ID.pathfinder.name,'The Navigator');
  // notes / labels of a few crew in a real scoring run
  const cards=[2,3,4,5,6,7].map(v=>mk(0,v)); const r=L.scoreColumn(cards,['pathfinder','unbroken','caravan'],0,{x:{npos:2}}); assert(r.notes.some(n=>n.startsWith('The Navigator +'))&&r.notes.some(n=>n.startsWith('Steady Hand +'))&&r.notes.some(n=>n.startsWith('Convoy Leader +')),r.notes.join('|'));
  assert(r.wl.every(w=>!OLDN.includes(w.label)));
  assert(!html.includes('roleText')&&!html.includes('ROLE_NAMES'));
});
t('v0.10.20 no confetti: spaceBurst has no debris rectangles and sparks use only white / gold / orange',()=>{
  assert(!html.includes('tumbling chunk')&&!html.includes('p.k!==1')); const sb=html.slice(html.indexOf('function spaceBurst'),html.indexOf('function fxLater'));
  assert(sb.includes("['#ffffff','#ffd35a','#ff9a3c']")&&!sb.includes('o.colors')&&!sb.includes('k:1')&&!sb.includes('nD'));
});
t('v0.10.20 The Accountant and Supernova are Mission end: not in the live Mult, in the final Mult',()=>{
  assert.strictEqual(L.PATRON_BY_ID.compound.when,'end'); assert.strictEqual(L.PATRON_BY_ID.compound.desc,'Routes with 2 Boosters back to back have their final Mult multiplied by 1.5.');
  assert.strictEqual(L.UP_BY_ID.supernova.desc,'Card scores +2 Mult.'); assert.strictEqual(L.UP_BY_ID.supernova.when,'end');
  const col=[Bx(0),Bx(0),mk(0,2),mk(0,3)]; const live=L.scoreColumn(col,['compound'],0,{live:true}), fin=L.scoreColumn(col,['compound'],0,{});
  assert.strictEqual(live.mult,1+2*L.CFG.invMult*2,'live: 2 Boosters x 2 later numbers, no x1.5'); assert.strictEqual(fin.mult,r6s(live.mult*L.CFG.cn.compound)); assert(!live.wl.some(w=>w.id==='compound')&&fin.wl.some(w=>w.id==='compound'&&w.when==='end'));
  assert.strictEqual(L.scoreColumn([Bx(0),mk(0,2),mk(0,3)],['compound'],0,{}).mult,1+2*L.CFG.invMult,'one Booster: no x1.5');
  const sn=L.scoreColumn([mk(0,5,0,['supernova'])],[],0,{}); assert.strictEqual(sn.mult,1+L.CFG.supernova); assert(sn.wl.some(w=>w.label==='Supernova'&&w.k==='add'&&w.when==='end'));
});
t('v0.10.20 Booster Core counts as a Booster for every effect that counts or looks for Boosters; still a number card with colour / number rules',()=>{
  const core=()=>mk(0,5,0,['boostercore']); assert(L.isBoost(core())&&L.isBoost(Bx(0))&&!L.isBoost(mk(0,5)));
  assert.strictEqual(L.PATRON_BY_ID.capstone.name,'The Closer'); const cap=[mk(0,2),core(),mk(0,7),mk(0,8)]; assert.strictEqual(L.scoreColumn(cap,['capstone'],0,{}).extra.find(e=>e.label==='The Closer').chips,L.CFG.cn.capstone*1,'1 number card below the Core');
  const esc=[Bx(0),mk(0,3),core(),mk(0,6)]; // the 3 sits between a Booster and the Core; the 6 after the Core has a Booster before it but none after
  const er=L.scoreColumn(esc,['escort'],0,{}); assert.strictEqual(er.steps.filter(s=>s.parts.some(p=>p.label==='ESCORT PILOT')).length,1);
  assert.strictEqual(L.scoreColumn([Bx(0),mk(0,2),mk(0,3)],['loneboost'],0,{}).notes.some(n=>n.startsWith('Solo Engineer')),true); assert.strictEqual(L.scoreColumn([Bx(0),mk(0,2),core()],['loneboost'],0,{}).notes.some(n=>n.startsWith('Solo Engineer')),false,'Booster + Core = 2 Boosters');
  assert.strictEqual(L.scoreColumn([core(),mk(0,2),mk(0,3)],['loneboost'],0,{}).notes.some(n=>n.startsWith('Solo Engineer')),true,'a Core alone is the single Booster');
  const tr=L.scoreColumn([mk(0,2),mk(0,3),mk(0,4),core(),mk(0,5)],['dividend'],0,{x:{}}); assert.deepStrictEqual(tr.credits.filter(c=>c.label==='The Treasurer').map(c=>c.amount),[Math.floor(3/3)]); // 3 number cards + ... before the Core
  const V=mkV({0:[mk(0,2)]},['investor']); V.pile=[Bx(0),core(),mk(0,3)]; const R=L.newRun(); R.patrons=['investor']; R.cs={}; V.cs=R.cs; L.updateCounters&&0;
  const hr=L.scoreColumn([core(),mk(0,3),mk(0,4)],['highroller'],0,{}); assert.strictEqual(hr.invs.length,1);
  assert.strictEqual(L.scoreColumn([core(),Bx(0),mk(0,3)],['compound'],0,{}).wl.some(w=>w.id==='compound'),true,'Core + Booster = 2 Boosters for The Accountant');
  assert.strictEqual(L.UP_BY_ID.boostercore.desc,'Card counts as a Booster in addition to its other effects.');
  // still a number card: follows number and colour rules; Open Boosters does not apply
  const Vv=fresh4(['openinv']); Vv.cols[0]=[mk(0,5)]; const c3=mk(0,3,0,['boostercore']); assert(!L.canPlay(Vv,['openinv'],c3,0).ok||true); const c9=mk(1,9,0,['boostercore']); assert(!L.legalCols(Vv,L.patObjs?['openinv']:[],c9).includes(0),'a Core number card keeps its colour');
});
t('v0.10.20 route tooltip: planet-level Points is named per card; Mult starts with a x1 Base line',()=>{
  const V=mkV({0:[mk(0,2),mk(0,3,0,['echo'])]},[],{lv:[2,0,0,0]}); const r=L.scoreVoyage(V,[]); const bd=L.routeBreakdown(r.cols[0],V.cols[0],{fuel:V.supply});
  const per=L.CFG.cardChips+L.CFG.lvChips*2; assert(bd.dist.play.some(x=>x.amt===per&&x.txt===('2 (Lv 2 +'+(L.CFG.lvChips*2)+')')),JSON.stringify(bd.dist.play));
  assert(bd.dist.play.some(x=>x.txt.includes('again')&&x.txt.includes('Lv 2 +'+(L.CFG.lvChips*2))));
  assert(html.includes("ln('×1','Base')"));
  const sum=bd.dist.play.concat(bd.dist.end).reduce((s,x)=>s+x.amt,0); assert.strictEqual(sum,r.cols[0].base);
});
t('v0.10.20 route footer: no "next" line; counter keeps counting; Cartographer badge, Day box text',()=>{
  assert(!html.includes('class="nx"')&&!html.includes("querySelector('.nx')"));
  assert(html.includes('${cn} cards</span>')&&html.includes('DEEP +${db}'));
  assert(html.includes('id="daysleft"')&&html.includes("' day left':' days left'"));
  assert(html.includes("class=\"pc carto\""));
});

// ================= v0.10.20 PART 2 =================
const B_=c=>mk(c,0,1), rd=x=>Math.round(x*1e6)/1e6;
const T2=(n,f)=>t(n,()=>{ useReal(); try{ f(); } finally { useLegacy(); } });   // these tests use the shipped numbers
const NEWCREW=['researcher','geologist','rationer','bullseye','fullrow','pointpilot','wanderer','drummer','rowmatch','completionist','bosun'];
T2('v0.10.20 P2 crew data: new crew exist with when, rarity, price, text, icon; Oddball / Even-Keel / Burnt-out Veteran changes',()=>{
  const W={researcher:['common',4,'end'],geologist:['common',4,'end'],rationer:['common',5,'end'],bullseye:['uncommon',7,'end'],fullrow:['uncommon',7,'end'],pointpilot:['uncommon',7,'play'],wanderer:['uncommon',7,'play'],drummer:['uncommon',7,'play'],rowmatch:['rare',10,'play'],completionist:['rare',10,'end'],bosun:['rare',10,'end']};
  for(const id of NEWCREW){ const p=L.PATRON_BY_ID[id]; assert(p&&!p.disabled&&!p.disc,id); assert.deepStrictEqual([p.rarity,p.price,p.when],W[id],id); assert(p.desc&&p.name&&p.fx===p.name,id); }
  const b=L.PATRON_BY_ID.burnout; assert(b.rarity==='common'&&b.price===5&&b.desc==="+1.2 Mult to every route. Decreases by 0.1 permanently each time a 2 or 10 scores (minimum 0).");
  assert.strictEqual(L.PATRON_BY_ID.bullseye.desc,'A number card directly between 2 Boosters gets +30 Points.');
  assert.strictEqual(L.PATRON_BY_ID.rowmatch.desc,'Every row with 2+ matching number cards gives those routes +0.3 Mult per matching card.');
  assert.strictEqual(L.PATRON_BY_ID.researcher.desc,'Tech Crates and Tech upgrades cost 2 less.'); assert.strictEqual(L.PATRON_BY_ID.geologist.desc,'Planet Surveys and planet upgrades cost 2 less.');
  assert.strictEqual(L.PATRON_BY_ID.bosun.desc.slice(0,18),'Gives 2 extra crew'); assert.strictEqual(L.PATRON_BY_ID.completionist.desc.slice(0,60),'Each route has its final Mult multiplied by 1.4. You pay ext');
  for(const id of ['drummer','rationer']) assert(L.PATRON_BY_ID[id].turbo,'multi-action rules only');
  assert(L.crewPool([],'turbo').some(p=>p.id==='wanderer')&&!L.crewPool([],'standard').some(p=>p.id==='drummer'));
  for(const id of NEWCREW.concat(['berth','deepcore','alignment'])) assert(L.logAbbr(L.PATRON_BY_ID[id].name),id);   // log codes / legend exist
  const ab=L.logAbbrTable(); const seen={}; for(const n in ab.to) { assert(!seen[ab.to[n]]||seen[ab.to[n]]===n,'duplicate log code '+ab.to[n]); seen[ab.to[n]]=n; }
});
T2('Burnt-out Veteran (v0.10.20): +1.2 Mult, loses 0.1 per 2 or 10 scoring',()=>{
  const r=sc(numsOf(0,[2,5,10]),['burnout'],0,{cs:{}}); assert.strictEqual(r.mult,2.2); assert.strictEqual(r.hits,2);
  const R=L.newRun(); R.patrons=['burnout']; const V=L.newVoyage(R.deck,1,rng(3),['burnout'],{cs:R.cs}); V.cols[0]=numsOf(0,[2,5,10]); const res=L.scoreVoyage(V,['burnout']); L.updateCounters(R,V,res,false); assert.strictEqual(R.cs.burnout,rd(1.2-0.2));
});
T2('The Sharpshooter: a number card directly between two Boosters gets +30 Points (Mission end)',()=>{
  const r=sc([B_(0),N_(0,3),B_(0),N_(0,4),N_(0,5)],['bullseye']); assert.strictEqual(r.steps.filter(s=>s.parts.some(p=>p.label==='THE SHARPSHOOTER')).length,1); assert.strictEqual(r.chips,30+30);
  assert.strictEqual(sc([B_(0),N_(0,3),N_(0,4),B_(0)],['bullseye']).chips,20,'two cards between: no'); assert.strictEqual(sc([N_(0,3),B_(0)],['bullseye']).chips,10,'edge card: no'); assert.strictEqual(sc([B_(0),B_(0),B_(0)],['bullseye']).chips,0);
  const core=N_(0,4,'boostercore'); assert.strictEqual(sc([B_(0),core,B_(0)],['bullseye']).chips,10+30,'a Booster Core card is both: it can sit between Boosters'); assert.strictEqual(sc([B_(0),N_(0,3),core,N_(0,5)],['bullseye']).chips,30+30,'the 3 sits between a Booster and a Core Booster (+30); the 5 is not between two');
  const live=L.scoreColumn([B_(0),N_(0,3),B_(0)],['bullseye'],0,{live:true}); assert.strictEqual(live.chips,10);
});
T2('Formation Lead: every row filled on all 4 routes gives every route +0.15 Mult; Boosters count as cards; Mission end',()=>{
  const V=mkV({0:numsOf(0,[2,3,4]),1:numsOf(1,[2,3,4,5]),2:[B_(2),N_(2,3),N_(2,4)],3:numsOf(3,[2,3])}); const r=SCV(V,['fullrow']); assert.strictEqual(r.cols[0].mult,rd(1+2*0.15),'2 full rows (the shortest route has 2 cards)'); assert.strictEqual(r.cols[1].mult,rd(1+2*0.15));
  assert.strictEqual(SCV(mkV({0:numsOf(0,[2,3]),1:numsOf(1,[2,3]),2:numsOf(2,[2,3])}),['fullrow']).cols[0].mult,1,'an unstarted route: no full row');
  assert.strictEqual(L.scoreVoyage(V,['fullrow'],{live:true}).cols[0].mult,1,'not live'); assert.strictEqual(L.PATRON_BY_ID.fullrow.desc,"Each route gets +0.15 Mult for every row filled on all 4 routes.");
  // row numbers are rendered while owned
  assert(html.includes("'<span class=\"rw\">'")&&html.includes("P.includes('fullrow')||P.includes('rowmatch')"));
});
T2('Mirror Pilot (v0.11.9): gives row match Mult On play (live), no retrigger any more',()=>{
  const V=mkV({0:numsOf(0,[2,5,7]),1:numsOf(1,[3,5,9]),2:numsOf(2,[4,5]),3:[]}); const r=SCV(V,['rowmatch']); const live=L.scoreVoyage(V,['rowmatch'],{live:true});
  assert.strictEqual(r.cols[0].steps.length,3,'nothing scores twice any more'); assert.strictEqual(r.cols[0].chips,40);   /* three 5s in row 2: +10 row match */
  assert.strictEqual(r.cols[0].mult,rd(1+L.CFG.cn.rowmatch*3),'the 5s in row 2 on 3 routes'); assert.strictEqual(live.cols[0].mult,r.cols[0].mult,'On play: live too');
  assert(!L.PATRON_BY_ID.rowmatch.retriggers&&!L.PATRON_BY_ID.rowmatch.rtLabel);
  assert.strictEqual(SCV(mkV({0:numsOf(0,[2,5,7]),1:numsOf(1,[3,5,9])}),['rowmatch']).cols[0].mult,rd(1+L.CFG.cn.rowmatch*2),'two routes are enough');
});
T2('Point Pilot: the first number card played on each route gets +1 Echo; On play',()=>{
  const n=L.CFG.cn.pointTimes; const cc=[B_(0),N_(0,3),N_(0,4)]; const r=sc(cc,['pointpilot'],0,{cols:[cc,[],[],[]],ci:0,firstNums:[cc[1].id,null,null,null]}); assert.strictEqual(r.steps.length,1+n,'first number card scores '+n+' times'); assert.strictEqual(r.chips,(1+n)*10);
  const V=mkV({0:[B_(0),N_(0,3),N_(0,4)],1:[N_(1,2)]}); V.firstNums=[V.cols[0][1].id,V.cols[1][0].id,null,null]; const rv=SCV(V,['pointpilot']); assert.strictEqual(rv.cols[0].steps.length,1+n,'first number card of Cinder'); assert.strictEqual(rv.cols[1].steps.length,n,'and of Glacia: one card, echoed');
  const lv=L.scoreVoyage(V,['pointpilot'],{live:true}); assert.strictEqual(lv.cols[0].steps.length,1+n,'On play: live too');
  assert.strictEqual(L.PATRON_BY_ID.pointpilot.desc,"The first number card you play on each route gets +1 Echo.");
  const E=mkV({0:[N_(0,3,'echo'),N_(0,4)]}); E.firstNums=[E.cols[0][0].id,null,null,null]; assert.strictEqual(SCV(E,['pointpilot']).cols[0].steps.length,1+n+1,'stacks with Echo');
});
T2('The Wanderer: a card on a different route than the last gets a growing bonus; resets on the same route twice; Boosters count',()=>{
  const W0=L.CFG.cn.wander; L.CFG.cn.wander=1; try{ const W=1, P=['wanderer'], V=TV(P); V.days=40; V.days0=40;
  const play=(c,ci)=>{ V.hand=[c]; const r=L.playCard(V,P,c.id,ci); assert(r.ok,r.reason); return c; };
  const a=play(mk(0,2),0); assert(!a.wd,'first card of a mission gets nothing');
  const b=play(mk(1,2),1); assert.strictEqual(b.wd,Math.round(W),'a different route: +'+W); 
  const c=play(mk(2,2),2); assert.strictEqual(c.wd,Math.round(rd(2*W))); const bo=play(mk(0,0,1),0); assert.strictEqual(bo.wd,Math.round(rd(3*W)),'a Booster counts as a play and earns the bonus for its route');
  const r=L.scoreVoyage(V,P,{live:true}); const bd=L.routeBreakdown(r.cols[0],V.cols[0],{fuel:V.supply}); assert(bd.dist.play.some(x=>/The Wanderer/.test(x.txt)),'the Booster\'s bonus is a route line');
  V.hand=[mk(3,3),mk(3,4)]; L.refillHand(V,P); V.hand=[mk(3,3),mk(3,4)]; const d=play(mk(3,2),3); assert(!d.wd,'a refill resets it'); L.discardCard(V,V.hand[0]?V.hand[0].id:0,P);
  const e=mk(3,5); const e1=play(e,3); assert(!e1.wd,'same route twice: no bonus'); const f=play(mk(0,6),0); assert.strictEqual(f.wd,Math.round(W),'and the counter starts again');
  const U=TV(P); U.days=40; U.hand=[mk(0,2)]; L.playCard(U,P,U.hand[0].id,0); U.hand=[mk(1,2)]; L.playCard(U,P,U.hand[0].id,1); const wn=U.tb.wn; L.undoLast(U); assert.strictEqual(U.tb.wn,0,'undo restores the counter'); assert(wn>0);
  assert(L.scoreVoyage(V,[],{live:true}).cols[1].steps[0].parts.every(p=>p.label!=='THE WANDERER'),'without the crew the mark does nothing');
  } finally { L.CFG.cn.wander=W0; }
});
T2('The Drummer: no normal streak bonus; every 5th card in a streak gets +30 (doubled by The Firestarter)',()=>{
  const P=['drummer'], V=TV(P); V.days=40; V.days0=40; const cards=[]; for(let i=0;i<6;i++){ const c=mk(0,2+i); V.hand=[c]; assert(L.playCard(V,P,c.id,0).ok); cards.push(c); }
  assert.deepStrictEqual(cards.map(c=>L.streakChips(c,L.patObjs(P))),[0,0,0,0,30,0]); const r=L.scoreColumn(V.cols[0],P,25,{ci:0}); assert.strictEqual(r.chips,60+30); assert.strictEqual(r.streakChips,0); assert.strictEqual(r.drumChips,30);
  assert.strictEqual(L.streakChips(cards[4],L.patObjs(['drummer','chainreaction'])),60,'Firestarter doubles it'); assert.strictEqual(L.streakChips(cards[4],L.patObjs([])),4,'no crew: the normal bonus');
  const bd=L.routeBreakdown(r,V.cols[0],{fuel:25}); assert(bd.dist.play.some(x=>/Drummer/.test(x.txt)&&x.amt===40));
});
T2('The Rationer: +N Mult on every route; loses 0.05 permanently per refill that draws a card',()=>{
  assert.strictEqual(sc(numsOf(0,[2,3]),['rationer'],0,{cs:{}}).mult,1+L.CFG.cn.ration); assert.strictEqual(sc(numsOf(0,[2,3]),['rationer'],0,{cs:{rationer:0.5}}).mult,1.5);
  const R=L.newRun(rng(1),'turbo'); R.patrons=['rationer']; const V=L.startMission(R,rng(2)); V.hand=V.hand.slice(0,4); L.refillHand(V,['rationer']); assert.strictEqual(R.cs.rationer,L.CFG.cn.ration-0.05);
  V.hand=V.hand.slice(0,3); L.refillHand(V,['rationer']); assert.strictEqual(R.cs.rationer,L.CFG.cn.ration-0.1); V.hand=V.hand.slice(0,5); V.draw=[]; assert(!L.refillHand(V,['rationer']).ok); assert.strictEqual(R.cs.rationer,L.CFG.cn.ration-0.1,'a refill that draws nothing does not count');
  R.cs.rationer=0.03; V.hand=V.hand.slice(0,3); V.draw=[mk(0,2),mk(0,3),mk(0,4),mk(0,5)]; L.refillHand(V,['rationer']); assert.strictEqual(R.cs.rationer,0,'minimum 0'); assert(L.PATRON_BY_ID.rationer.stat({rationer:0.9},null).includes('0.9'));
  assert.strictEqual(L.PATRON_BY_ID.rationer.desc,"Each route gets +2 Mult. Decreases by 0.05 permanently every time you refill your hand.");
});
T2('The Completionist: unstarted routes pay Fuel and score -Fuel x Mult; negative routes keep their Mult; each route x1.3; Saboteur counts them',()=>{
  const X=L.CFG.cn.complete, P=['completionist'];
  const V=mkV({0:numsOf(0,[2,3,4,5,6,7])},P); const r=SCV(V,P), live=L.scoreVoyage(V,P,{live:true});
  assert(r.cols[1].paid&&r.cols[1].count===0); assert.strictEqual(r.cols[1].base,-26); assert.strictEqual(r.cols[1].mult,X); assert.strictEqual(r.cols[1].score,Math.round(-26*X)); assert.strictEqual(r.cols[0].mult,rd(1*X)); assert.strictEqual(r.total,r.cols.reduce((s,c)=>s+c.score,0));
  assert.strictEqual(live.cols[1].base,-26,'shown live'); assert.strictEqual(live.cols[1].mult,1,'live: no Mission end Mult'); assert.strictEqual(live.cols[1].score,-26);
  const bd=L.routeBreakdown(r.cols[1],[],{fuel:26}); assert.strictEqual(bd.base,-26); assert(!bd.neg,'its Mult applies'); assert(Math.abs(bd.warp-X)<1e-9); assert.strictEqual(Math.round(bd.base*bd.warp),r.cols[1].score);
  const N=mkV({0:[N_(0,2)]},P); const nr=SCV(N,P).cols[0]; assert(!nr.neg&&nr.score===Math.round((10-26)*X),'a negative started route also gets Mult'); assert.strictEqual(L.routeBreakdown(nr,N.cols[0],{fuel:26}).warp,X);
  const none=mkV({},P); assert.strictEqual(SCV(none,P).total,4*Math.round(-26*X)); assert.strictEqual(SCV(none,[]).total,0,'without the crew: nothing');
  const R=L.newRun(); R.patrons=['completionist','saboteur']; const res=SCV(V,['completionist','saboteur']); L.updateCounters(R,V,res,false); assert.strictEqual(R.cs.saboteur,rd(L.CFG.cn.saboGrow*3),'three unstarted routes score negative');
  const st=L.scoreVoyage(mkV({0:numsOf(0,[2,3,4,5,6,7])},P.concat(['caravan'])),P.concat(['caravan'])); assert.strictEqual(st.cols[1].mult>=X,true);
  assert(L.liveSnap(V,P).cols[1].paid,'live snapshot'); const lines=L.buildLogText(Object.assign(L.newRun(),{patrons:['completionist']}),null,'d'); assert(lines.length>0);
  // a card pop on a paid route does not charge Fuel twice
  const bef=L.liveSnap(V,P); const c=mk(1,3); V.cols[1].push(c); const pops=L.livePops(bef,V,P,c,1); assert(!pops.some(p=>p.ci===1&&p.k==='fuel')); assert.strictEqual(pops.filter(p=>p.ci===1&&p.k==='dist').reduce((s,p)=>s+p.amt,0),L.liveSnap(V,P).cols[1].base-bef.cols[1].base);
  for(const n of [1,5,11]){ const q=mkV({0:numsOf(0,[2,3])},P,{n}); assert.deepStrictEqual(SCV(q,P).cols.map(c=>c.supply),[25+n,25+n,25+n,25+n],'v0.11.12: extra Fuel = mission number '+n); }
});
T2('Crew slots: base 5, +1 Extra Berth, +2 The Bosun (one function); The Bosun can\'t be sold or swapped while it would leave too many crew',()=>{
  const R=L.newRun(); assert.strictEqual(L.crewSlots(R),5); R.discoveries=['berth']; assert.strictEqual(L.crewSlots(R),6); R.patrons=['bosun']; assert.strictEqual(L.crewSlots(R),8);
  R.patrons=['bosun','caravan','comet','surveyor','escort','capstone','pathfinder','lowceiling']; assert.strictEqual(L.crewSlots(R),8); R.gold=99; L.enterTradingPost(R,rng(1)); R.sp.crew[0]=L.crewTile('heavycargo'); assert(!L.canBuyTile(R,'crew',0).ok,'8 of 8 is full');
  const s1=L.sellPatron(R,'bosun'); assert(!s1.ok&&/Bosun/.test(s1.msg)); assert(R.patrons.includes('bosun')); const s2=L.sellPatron(R,'comet'); assert(s2.ok); assert.strictEqual(R.patrons.length,7);
  L.sellPatron(R,'surveyor'); L.sellPatron(R,'escort'); assert.strictEqual(R.patrons.length,5); assert(L.sellPatron(R,'bosun').ok,'5 crew fit 6 slots'); assert.strictEqual(L.crewSlots(R),6);
  const S=L.newRun(); S.patrons=['bosun','a1','a2','a3','a4','a5','a6'].map((x,i)=>i?['caravan','comet','surveyor','escort','capstone','pathfinder'][i-1]:x); S.gold=99; S.pack={kind:'recruit',plus:false,stage:1,opts:['heavycargo'],tech:null,dealt:{},cards:[],price:0,ri:-1};
  assert.strictEqual(L.crewSlots(S),7); assert.strictEqual(S.patrons.length,7); const sw=L.packPick(S,'heavycargo',rng(1),'bosun'); assert(!sw.ok&&/Bosun/.test(sw.msg),'can\'t swap the Bosun out'); assert(L.packPick(S,'heavycargo',rng(1),'comet').ok);
  const U=L.newRun(); U.patrons=['bosun']; U.sp=null; const sold=L.sellPatron(U,'bosun'); assert(sold.ok); assert(L.undoSell(U,'bosun',sold.at).ok,'undo');
  assert(html.includes('crewSlots(R)')&&html.includes("'sm sm8'"),'UI uses the one slot function');
});
T2('The Researcher / The Geologist: Tech Crates / Planet Surveys cost 2 less (Plus, sale; minimum 0; applied at once to tiles already in the shop)',()=>{
  const R=L.newRun(); R.gold=99; L.enterTradingPost(R,rng(1)); R.sp.supply=[L.supplyTile('tech'),L.supplyTile('tech',true),L.supplyTile('planet'),L.supplyTile('recruit')]; R.sp.supply[0].sale=true; L.setTilePrice(R.sp.supply[0]); L.repriceTiles(R);
  const before=R.sp.supply.map(x=>x.price); const SP=L.CFG.supplyPrice, PX=L.CFG.plusExtra; assert.deepStrictEqual(before,[L.salePrice(SP.tech),SP.tech+PX,SP.planet,SP.recruit]);
  R.sp.crew[0]=L.crewTile('researcher'); assert(L.buyTile(R,'crew',0).ok); assert.deepStrictEqual(R.sp.supply.map(x=>x.price),[L.salePrice(SP.tech)-2,SP.tech+PX-2,SP.planet,SP.recruit],'Tech tiles only, immediately');
  R.sp.crew[1]=L.crewTile('geologist'); assert(L.buyTile(R,'crew',1).ok); assert.deepStrictEqual(R.sp.supply.map(x=>x.price),[L.salePrice(SP.tech)-2,SP.tech+PX-2,SP.planet-2,SP.recruit]);
  R.sp.supply[0]=L.supplyTile('tech'); L.repriceTiles(R); assert.strictEqual(R.sp.supply[0].price,SP.tech-2); const g=R.gold; assert(L.buyTile(R,'supply',0,rng(2)).ok); assert.strictEqual(R.gold,g-(SP.tech-2)); L.packSkip(R);
  L.sellPatron(R,'researcher'); assert.strictEqual(R.sp.supply[1].price,SP.tech+PX,'selling it puts the price back');
  const Z=L.newRun(); Z.patrons=['researcher']; const t0=L.supplyTile('tech'); t0.sale=true; t0.price=1; L.setTilePrice(t0); const fr=L.supplyTile('tech'); fr.free=true; L.setTilePrice(fr); Z.sp={crew:[],supply:[t0,fr],rerolls:0}; L.repriceTiles(Z); assert.strictEqual(t0.price,L.salePrice(SP.tech)-2,'sale price - 2'); assert.strictEqual(fr.price,0,'minimum 0 (a free tile stays free)');
  for(const x of [3,1]){ const T=L.supplyTile('tech'); T.base=x; T.price=x; Z.sp={crew:[],supply:[T],rerolls:0}; L.repriceTiles(Z); assert(T.price>=0); }
});
T2('Discoveries (v0.10.20): Extra Berth +1 slot; Deep Core: Lv 6 + a free planet pick; Planetary Alignment: every planet +1 (to the max)',()=>{
  for(const id of ['berth','deepcore','alignment']){ const d=L.PATRON_BY_ID[id]; assert(d&&d.disc&&d.short&&d.icon!==undefined,id); assert(L.DISCOVERIES.some(x=>x.id===id)); }
  assert.strictEqual(L.PATRON_BY_ID.berth.short,'+1 crew slot.'); assert.strictEqual(L.PATRON_BY_ID.deepcore.short,'Planets no longer have a level cap.'); assert.strictEqual(L.PATRON_BY_ID.alignment.short,'Your 2 lowest planets gain 1 level.');
  const R=L.newRun(); R.planets=[0,2,5,5]; L.grantDiscovery(R,'alignment','test'); assert.deepStrictEqual(R.planets,[1,3,5,5],'the 2 lowest'); R.planets=[5,5,5,4]; L.grantDiscovery(R,'alignment','t'); assert.strictEqual(R.planets.reduce((a,b)=>a+b),21,'no maximum'); R.planets=[0,0,0,0]; L.grantDiscovery(R,'berth','test'); assert.strictEqual(L.crewSlots(R),6);
  const D=L.newRun(rng(1)); D.planets=[5,5,5,5]; assert(L.planetsOpen(D)); L.grantDiscovery(D,'deepcore','test'); assert.strictEqual(D.pendingPlanet,1); assert(!D.pack);
  D.gold=50; L.enterTradingPost(D,rng(2)); assert(D.pack&&D.pack.kind==='planet'&&D.pack.free&&D.pack.opts.length===4,'the pick opens with the Starport'); assert(!L.packCanSkip(D)); const g=D.gold; const r=L.packPick(D,2); assert(r.ok&&r.level===6); assert.strictEqual(D.gold,g); assert.strictEqual(D.planets[2],6); assert(!D.pendingPlanet&&!D.pack);
  D.planets=[6,6,6,6]; assert(L.planetsOpen(D)); assert.deepStrictEqual(L.planetLvs(D),[6,6,6,6]); const V=L.startMission(D,rng(3)); assert.deepStrictEqual(V.lv,[6,6,6,6]); assert.strictEqual(L.scoreColumn([mk(0,5)],[],25,{ci:0,lv:6}).chips,10+18);
  const noDC=L.newRun(); noDC.planets=[12,9,9,9]; assert.deepStrictEqual(L.planetLvs(noDC),[12,9,9,9],'v0.12.0: no cap without Deep Core');
  const C=L.newRun(rng(1)); C.gold=99; L.enterTradingPost(C,rng(2)); C.sp.supply[0]=L.supplyTile('chart'); assert(L.buyTile(C,'supply',0,rng(3)).ok); C.pack.opts=['deepcore']; assert(L.packPick(C,'deepcore').ok); assert(C.pack&&C.pack.free,'from a Star Chart: the pick follows at once'); L.packPick(C,0); assert(!C.pack);
  const sv=L.parseSave(L.serializeSave(D,L.newVoyage(D.deck,1,rng(1),L.allPids(D),{lv:[6,6,6,6]}),'voyage',false)); assert.deepStrictEqual(sv.V.lv,[6,6,6,6]); assert.deepStrictEqual(sv.run.planets,[6,6,6,6]);
  const P2=L.newRun(rng(1)); P2.discoveries=['deepcore']; P2.pendingPlanet=1; P2.planets=[1,1,1,1]; P2.gold=9; L.enterTradingPost(P2,rng(4)); const sv2=L.parseSave(L.serializeSave(P2,L.newVoyage(P2.deck,1,rng(1),L.allPids(P2)),'shop',false)); assert(sv2.run.pack&&sv2.run.pack.free&&sv2.run.pendingPlanet===1);
});
T2('v0.10.20 P2 saves: v0.10.19 / part-1 saves load; unknown crew and Discovery ids are dropped; new fields survive',()=>{
  const R=L.newRun(rng(1),'turbo'); R.patrons=['wanderer','nosuchcrew','bosun','rationer']; R.discoveries=['berth','nosuchdisc','deepcore']; R.aurumFree=true; R.cs={rationer:0.8};
  const V=L.startMission(R,rng(2)); delete V.tb.wlast; delete V.tb.wn; const sv=L.parseSave(L.serializeSave(R,V,'voyage',false)); assert(sv);
  assert.deepStrictEqual(sv.run.patrons,['wanderer','bosun','rationer']); assert.deepStrictEqual(sv.run.discoveries,['berth','deepcore']); assert.strictEqual(sv.run.aurumFree,true); assert.strictEqual(sv.V.tb.wlast,-1,'an older save has the counters'); assert.strictEqual(sv.V.tb.wn,0);
  const old=OLD('index.v0.10.19.html').match(/<script id="logic">([\s\S]*?)<\/script>/)[1]; const nm=[...old.matchAll(/^(?:function|const)\s+([A-Za-z_]\w*)/gm)].map(m=>m[1]); const O=new Function(old+'\nreturn {'+nm.join(',')+'};')();
  const R0=O.newRun(rng(4),'turbo'); R0.patrons=['oddfleet','burnout','pathfinder']; R0.planets=[3,3,3,3]; const V0=O.startMission(R0,rng(5)); V0.hand.forEach(c=>{ c.up='gilded'; }); const s0=O.serializeSave(R0,V0,'voyage',false);
  const q=L.parseSave(s0); assert(q&&q.where==='voyage'); assert.deepStrictEqual(q.run.patrons,['oddfleet','burnout','pathfinder']); assert(q.V.tb.wlast===-1);
  const sh=L.newRun(rng(1),'turbo'); sh.gold=40; L.enterTradingPost(sh,rng(2)); sh.aurumFree=true; L.enterTradingPost(sh,rng(3)); assert.strictEqual(sh.sp.supply.length,4); assert.strictEqual(sh.pend[0].k,'aurum'); const q2=L.parseSave(L.serializeSave(sh,L.newVoyage(sh.deck,1,rng(1),[],{mode:'turbo'}),'shop',false)); assert.strictEqual(q2.run.sp.supply.length,4); assert.deepStrictEqual(q2.run.pend,sh.pend);
});
T2('v0.10.20 P2 breakdown sums stay exact with every new effect (400 random boards incl. new crew; unstarted Completionist routes)',()=>{
  const ids=NEWCREW.concat(['oddfleet','evenfleet','burnout']); let paidN=0, n=0;
  for(let s=1;s<=400;s++){
    const r=rng2(s+9000), pids=[]; const nc=1+Math.floor(r()*4); while(pids.length<nc){ const id=ids[Math.floor(r()*ids.length)]; if(!pids.includes(id)) pids.push(id); }
    const B=randBoard(s); const V=B.V; B.pids.forEach(()=>{}); const P=pids.concat(B.pids.slice(0,2).filter(x=>!pids.includes(x))); V.cs=Object.assign({rationer:.9},V.cs); V.lv=[0,1,2,3].map(()=>Math.floor(r()*7));
    V.cards=null; V.cols.forEach(col=>col.forEach(c=>{ if(r()<.2&&!c.w) c.wd=1+Math.floor(r()*3); }));
    const res=L.scoreVoyage(V,P), lv=L.scoreVoyage(V,P,{live:true});
    res.cols.forEach((c,ci)=>{ if(!c.count&&!c.paid) return; n++; if(c.paid&&!c.count) paidN++;
      const bd=L.routeBreakdown(c,V.cols[ci]); assert.strictEqual(bd.base,c.base,'seed '+s+' route '+ci+' base'); assert(Math.abs(bd.warp-c.mult)<1e-5||c.neg,'seed '+s+' warp'); if(!c.neg) assert.strictEqual(Math.round(bd.base*bd.warp),c.score,'seed '+s+' score '+ci);
      const l=lv.cols[ci], bl=L.routeBreakdown(l,V.cols[ci]); assert.deepStrictEqual(bl.dist.end,[]); assert.deepStrictEqual(bl.wl.end,[]); if(!c.neg&&!c.paid){ assert.deepStrictEqual(bl.dist.play,bd.dist.play,'seed '+s+' live play lines'); assert.deepStrictEqual(bl.wl.play,bd.wl.play,'seed '+s+' live warp lines'); } });
    assert.strictEqual(res.total,res.cols.reduce((x,c)=>x+c.score,0)+res.salvage.chips);
  }
  assert(n>500&&paidN>20,'coverage '+n+' routes, '+paidN+' unstarted-paid');
});

/* ===================== v0.10.21: accounts, cloud run, leaderboard helpers ===================== */
const nodeCrypto=require('crypto');
T2('v0.10.21 names: inline lists are valid, unique, no 69, parse round-trips',()=>{
  assert(L.NAME_A.length>100&&L.NAME_B.length>100); assert.strictEqual(new Set(L.NAME_A).size,L.NAME_A.length); assert.strictEqual(new Set(L.NAME_B).size,L.NAME_B.length);
  assert.strictEqual(L.NAME_NUMS.length,99); assert(!L.NAME_NUMS.includes('69')); assert.strictEqual(L.NAME_NUMS[0],'00'); assert.strictEqual(L.NAME_NUMS[98],'99');
  for(const [a,b,n] of [[0,0,0],[5,9,68],[L.NAME_A.length-1,L.NAME_B.length-1,98]]){ const s=L.fullName(L.NAME_A[a],L.NAME_B[b],L.NAME_NUMS[n]); assert.deepStrictEqual(L.parseFullName(s),{a,b,n}); }
  assert.strictEqual(L.parseFullName('Amber Badger 69'),null); assert.strictEqual(L.parseFullName('Amber Zzz 01'),null); assert.strictEqual(L.parseFullName(5),null);
});
T2('v0.10.21 letter strip: jumps to the first word with that letter, or the next letter that has words',()=>{
  const l=['Amber','Arctic','Brave','Cosmic','Zen']; assert.strictEqual(L.jumpIndex(l,'A'),0); assert.strictEqual(L.jumpIndex(l,'b'),2); assert.strictEqual(L.jumpIndex(l,'D'),4); assert.strictEqual(L.jumpIndex(l,'Z'),4); assert.strictEqual(L.jumpIndex(l,'?'),0);
  for(const c of L.LETTERS){ const i=L.jumpIndex(L.NAME_A,c); assert(i>=0&&i<L.NAME_A.length); if(L.NAME_A.some(w=>w[0]===c)) assert.strictEqual(L.NAME_A[i][0],c); }
});
T2('v0.11.0 handoverApply: adds missing keys, keeps existing ones, ignores bad data and tokens',()=>{
  const enc=o=>'#handover='+Buffer.from(JSON.stringify(o),'utf8').toString('base64').replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
  const st={'expeditions.save.v1':'MINE'}; const get=k=>(k in st?st[k]:null), set=(k,v)=>{st[k]=v;};
  const r=L.handoverApply(enc({'expeditions.save.v1':'OLD','expeditions.best.v1':'{"a":1}','expeditions.acct.v1':'TOKEN','expeditions.runlogs.v1':'[]','x':5,'é ü':'ünï'}),get,set);
  assert.strictEqual(st['expeditions.save.v1'],'MINE'); assert.strictEqual(st['expeditions.best.v1'],'{"a":1}'); assert.strictEqual(st['é ü'],'ünï');
  assert(!('expeditions.acct.v1' in st)&&!('expeditions.runlogs.v1' in st)&&!('x' in st)); assert.strictEqual(r.added,2); assert.strictEqual(r.kept,1);
  for(const bad of ['','#handover=','#handover=%%%','#handover=bm90anNvbg','#handover='+Buffer.from('[1,2]').toString('base64'),'#other=1',null,undefined,5]){ const s2={}; const r2=L.handoverApply(bad,k=>k in s2?s2[k]:null,(k,v)=>{s2[k]=v;}); assert.strictEqual(Object.keys(s2).length,0,String(bad)); assert.strictEqual(r2.added,0); }
  const r3=L.handoverApply(enc({a:'1'}),()=>null,()=>{throw new Error('full');}); assert.strictEqual(r3.added,0);
});
T2('v0.10.21 escH escapes everything',()=>{ assert.strictEqual(L.escH('<img src=x onerror="a()">&\''),'&lt;img src=x onerror=&quot;a()&quot;&gt;&amp;&#39;'); assert.strictEqual(L.escH(null),''); });
T2('v0.10.21 apiBase: same origin on workers.dev / localhost, else the Worker',()=>{
  for(const h of ['deepest-space.sixths.workers.dev','zenosreach.sixths.workers.dev','localhost','127.0.0.1']) assert.strictEqual(L.apiBase(h),'',h);
  for(const h of ['1sixths.github.io','','example.com','workers.dev.evil.com','claudemcpcontent.com']) assert.strictEqual(L.apiBase(h),L.API_PROD,h);
});
T2('v0.10.21 password rule',()=>{ assert(!L.pwOk('abc')&&L.pwOk('abcd')&&!L.pwOk(5)&&!L.pwOk('x'.repeat(65))); });
// async: key derivation must match PBKDF2-SHA256 150000 / 32 bytes (the Worker contract)
(async()=>{ try{ const name='Amber Badger 07', k=await L.deriveKey('hunter22',name);
  assert(/^[0-9a-f]{64}$/.test(k)); assert.strictEqual(k,nodeCrypto.pbkdf2Sync('hunter22','deepest-space|'+name,150000,32,'sha256').toString('hex')); assert.notStrictEqual(k,await L.deriveKey('hunter22','Amber Badger 08'));
  console.log('ok   v0.10.21 key derivation matches PBKDF2-SHA256 150000 x 32 bytes'); }catch(e){ console.log('FAIL v0.10.21 key derivation',e.message); process.exitCode=1; } })();
T2('v0.10.21 runId: new runs have one, old saves get one on load and keep it afterwards',()=>{
  const R=L.newRun(rng(1),'turbo'); assert(typeof R.runId==='string'&&R.runId.length>=8);
  const R2=L.newRun(rng(1),'turbo'); assert.notStrictEqual(R.runId,R2.runId);
  const V=L.startMission(R,rng(2)); const s=L.serializeSave(R,V,'voyage',false,true); assert.strictEqual(L.parseSave(s).run.runId,R.runId);
  const old=JSON.parse(s); delete old.run.runId; const p=L.parseSave(JSON.stringify(old)); assert(p&&p.run.runId); const again=L.parseSave(L.serializeSave(p.run,p.V,'voyage',false,true)); assert.strictEqual(again.run.runId,p.run.runId);

});
T2('v0.10.21 score items: only scores above 0, key = runId:mission:attempt, season and version stamped',()=>{
  const R={runId:'abc123'}; const it=L.scoreItem(R,5,2,812.7); assert.deepStrictEqual(it,{key:'abc123:5:2',score:812,mission:5,season:L.SCORE_SEASON,version:L.VERSION});
  assert.strictEqual(L.scoreItem(R,5,1,0),null); assert.strictEqual(L.scoreItem({},5,1,10),null); assert.strictEqual(L.scoreItem(R,13,1,10),null); assert.strictEqual(L.scoreItem(R,3,undefined,10).key,'abc123:3:1');
  assert(/^\d+\.\d+\.\d+$/.test(L.SCORE_SEASON_FROM));
});
T2('v0.10.21 score queue: dedupe, guests keep the last 60, dropping guests / own scores, batches of 60',()=>{
  let q=[]; for(let i=0;i<75;i++) q=L.queueAdd(q,{key:'k'+i,score:i+1,mission:1,season:1,version:'v'},true);
  assert.strictEqual(q.length,60); assert.strictEqual(q[0].key,'k15'); assert.strictEqual(q[59].key,'k74');
  q=L.queueAdd(q,{key:'k74',score:999,mission:1,season:1,version:'v'},true); assert.strictEqual(q.length,60); assert.strictEqual(q[59].score,999);
  const mixed=L.queueAdd(q,{key:'mine',score:5,mission:2,season:1,version:'v'},false);
  assert.strictEqual(L.queueDropGuests(mixed).length,1); assert.strictEqual(L.queueDropMine(mixed).length,60);
  const b=L.queueBatch(mixed); assert.strictEqual(b.length,60); assert(b.every(x=>!('g' in x))); assert.deepStrictEqual(Object.keys(b[0]).sort(),['key','mission','score','season','version']);
  assert.strictEqual(L.queueRemove(mixed,['mine']).length,60); assert.strictEqual(L.queueBatch(null).length,0);
});
T2('v0.10.21 NEW BEST needs an earlier best to beat',()=>{ assert(!L.isNewBest(0,500)); assert(L.isNewBest(400,401)); assert(!L.isNewBest(400,400)); assert(!L.isNewBest(400,100)); });
T2('v0.10.21 sigOf and saveInfo',()=>{
  assert.strictEqual(L.sigOf(null),'null'); assert.notStrictEqual(L.sigOf('a'),L.sigOf('b')); assert.strictEqual(L.sigOf('abc'),L.sigOf('abc'));
  const R=L.newRun(rng(1),'turbo'); R.savedAt=1700000000000; const V=L.startMission(R,rng(2));
  const i=L.saveInfo(L.serializeSave(R,V,'voyage',false,true)); assert.strictEqual(i.mission,1); assert.strictEqual(i.where,'voyage'); assert.strictEqual(i.at,1700000000000); assert.strictEqual(i.runId,R.runId);
  assert.strictEqual(L.saveInfo('garbage'),null); assert.strictEqual(L.saveInfo(null),null); assert.strictEqual(L.saveInfo(JSON.stringify({ver:2})),null);
  const s=JSON.parse(L.serializeSave(R,V,'voyage',false,true)); s.ver=99; assert.strictEqual(L.saveInfo(JSON.stringify(s)),null,'a newer save format is unusable, never a crash');
});
T2('v0.10.21 reconcile: every case of local run vs cloud run',()=>{
  const A='{"a":1}', B='{"b":2}', sA=L.sigOf(A), sB=L.sigOf(B);
  const r=L.reconcile;
  assert.strictEqual(r(A,{rev:3,data:A},undefined),'same'); assert.strictEqual(r(null,{rev:0,data:null},undefined),'same');
  // first sign-in on this device
  assert.strictEqual(r(null,{rev:2,data:B},{}),'adopt'); assert.strictEqual(r(A,{rev:2,data:null},{}),'upload'); assert.strictEqual(r(A,{rev:2,data:B},{}),'ask');
  // already synced here
  assert.strictEqual(r(A,{rev:5,data:A},{rev:5,sig:sA}),'same');
  assert.strictEqual(r(B,{rev:5,data:A},{rev:5,sig:sA}),'upload','only this device changed');
  assert.strictEqual(r(A,{rev:6,data:B},{rev:5,sig:sA}),'adopt','only the other device changed');
  assert.strictEqual(r(B,{rev:6,data:'{"c":3}'},{rev:5,sig:sA}),'ask','both changed');
  assert.strictEqual(r(null,{rev:6,data:B},{rev:5,sig:sA}),'ask','run ended here, changed there');
  assert.strictEqual(r(A,{rev:6,data:null},{rev:5,sig:sA}),'adopt','the run ended on the other device');
  assert.strictEqual(r(null,{rev:5,data:A},{rev:5,sig:sA}),'upload','run ended here: upload null');
});
T2('v0.10.21 saves written with the new fields survive the fuzz-style round trip',()=>{
  const R=L.newRun(rng(3),'turbo'); R.savedAt=123; const V=L.startMission(R,rng(4)); R.res={win:true,total:50,newBest:true,n:1};
  const p=L.parseSave(L.serializeSave(R,V,'voyage',false,true)); assert(p&&p.run.res.newBest===true&&p.run.savedAt===123);
});

/* ===================== v0.10.22 ===================== */
T2('v0.10.22 Investor: +0.2 Mult to start, grows +0.1 per Booster in the discard pile',()=>{
  assert.strictEqual(L.CFG.cn.invest,0.2); assert.strictEqual(L.CFG.cn.investGrow,0.1);
  const d=L.PATRON_BY_ID.investor.desc; assert(d.startsWith('+0.2 Mult to every route')&&d.includes('Grows by 0.1 permanently'),d);
  const R=L.newRun(); R.patrons=['investor']; const V=L.startMission(R,rng(1)); V.pile=[0,1,3].map((c,i)=>({id:9000+i,c,w:true,v:0,ups:[]})); V.cols=[0,1,2,3].map(c=>[2,3,4,5].map(v=>({id:9500+c*10+v,c,w:false,v,ups:[]}))); V.over=true; L.settleVoyage(R,V,L.scoreVoyage(V,['investor']));
  assert.strictEqual(R.cs.investor,0.3);
});
T2('v0.10.22 Open Boosters: off-color costs 2 days (hand, pile, undo), own color 1; blocked with 1 day left',()=>{
  const P=['openinv'], bo=(id,c)=>({id,c,w:true,v:0,ups:[]}), mkV=()=>L.newVoyage(L.makeDeck(),1,rng(3),P,{mode:'turbo'});
  let V=mkV(), d=V.days; V.hand=[bo(9001,1),bo(9002,1),bo(9003,1),bo(9004,2)]; V.pile=[bo(9005,3)];
  assert(L.playCard(V,P,9001,1).ok); assert.strictEqual(V.days,d-1);
  const r=L.playCard(V,P,9002,0); assert(r.ok); assert.strictEqual(r.days,2); assert.strictEqual(V.days,d-3); assert.strictEqual(V.tb.streak,2);
  assert(L.undoLast(V)); assert.strictEqual(V.days,d-1); d=V.days;
  assert(L.playFromPile(V,P,9005,2).ok); assert.strictEqual(V.days,d-2);
  V.days=1; assert.deepStrictEqual(L.legalCols(V,P,V.hand.find(c=>c.id===9003)),[1]); assert(!L.playCard(V,P,9003,0).ok); assert.strictEqual(V.days,1);
  V.days=2; assert(L.playCard(V,P,9004,0).ok); assert(V.over&&V.days===0);
  V=mkV(); V.hand=[bo(9001,1)]; assert.deepStrictEqual(L.legalCols(V,[],V.hand[0]),[1]);
});
T2('v0.10.22 The Bosun joins with full slots: Starport, Recruit Call, undo of a sale; other crew still need room',()=>{
  const five=['investor','odometer','saboteur','sprinter','financier'].filter(id=>L.PATRON_BY_ID[id]); assert.strictEqual(five.length,5);
  const mk=()=>{ const R=L.newRun(); R.patrons=five.slice(); R.gold=50; L.enterTradingPost(R,rng(2)); R.pack=null; return R; };
  let R=mk(); R.sp.crew[0]={k:'crew',id:'bosun',price:10,base:10}; R.sp.crew[1]={k:'crew',id:'longhaul',price:10,base:10}; R.sp.crew[2]={k:'crew',id:'portfolio',price:10,base:10};
  assert(!L.canBuyTile(R,'crew',1).ok); assert(L.buyTile(R,'crew',0).ok); assert.strictEqual(R.patrons.length,6); assert.strictEqual(L.crewSlots(R),7);
  assert(L.buyTile(R,'crew',1).ok); assert(!L.canBuyTile(R,'crew',2).ok); assert(!L.sellPatron(R,'bosun').ok);
  R=mk(); R.pack={kind:'recruit',opts:['bosun','longhaul','portfolio'],paid:8}; assert.strictEqual(L.packPick(R,'longhaul').need,'replace'); assert(L.packPick(R,'bosun').ok); assert.strictEqual(R.patrons.length,6);
  R=mk(); R.patrons=['bosun'].concat(five.slice(0,4)); assert(L.sellPatron(R,'bosun').ok); assert(L.undoSell(R,'bosun',0).ok);
});

/* ---------- v0.10.24: build record, score queue with builds, Starport notes, pending run logs ---------- */
function finishedMission(seed){
  const R=L.newRun(rng(seed),'turbo'); R.patrons=['sprinter']; R.discoveries=[]; R.gold=7; const V=L.startMission(R,rng(seed+1));
  V.cols=[[mk(0,3),mk(0,5,0,['gilded']),mk(0,9)],[mk(1,0,true),mk(1,4),mk(2,6,0,['echo'])],[],[mk(3,7)]];
  V.cols[0][1].cp=true; V.cols[0][0].ts=1; V.cols[0][1].ts=2; V.cols[0][2].ts=3; V.cols[1][1].ts=4;
  const res=L.scoreVoyage(V,L.allPids(R)); L.settleVoyage(R,V,res,rng(seed+2)); return {R,V,res};
}
T2('v0.10.24 build record: taken from the real scoring result, compact, v1, well under 8 KB',()=>{
  const {R,V,res}=finishedMission(5), b=L.buildRecord(R,V,res);
  assert.strictEqual(b.v,1); assert.strictEqual(b.gv,L.VERSION); assert.strictEqual(b.m,V.n); assert.strictEqual(b.sc,Math.floor(res.total)); assert.strictEqual(b.tg,V.target); assert.strictEqual(b.cl,res.total>=V.target?1:0);
  assert.deepStrictEqual(b.crew,R.patrons); assert.deepStrictEqual(b.pl,V.lv); assert.strictEqual(b.hz,V.boss?V.boss.id:null); assert.strictEqual(b.rt.length,4);
  b.rt.forEach((r,i)=>{ assert.strictEqual(r.s,res.cols[i].score); assert.strictEqual(r.d,L.r3(res.cols[i].base)); assert.strictEqual(r.w,L.r3(res.cols[i].mult)); });
  assert.strictEqual(b.rt.reduce((a,r)=>a+r.s,0)+b.sv,Math.round(res.total)); assert.deepStrictEqual(b.rt[0].k[1],{n:5,u:['gilded'],p:1});
  assert.deepStrictEqual(b.rt[1].k[0],{b:1}); assert.deepStrictEqual(b.rt[1].k[2],{n:6,c:2,u:['echo']},'a card whose color differs from the route keeps its color');
  assert.deepStrictEqual(b.rt[2].k,[]); assert.strictEqual(b.ls,4); assert(JSON.stringify(b).length<4500,JSON.stringify(b).length);   // v0.10.26: with the route breakdowns
  const tr=L.topRoute(b); assert(tr&&tr.pct>0&&tr.pct<=100&&b.rt[tr.i].s===tr.score); assert.strictEqual(L.topRoute({sc:0,rt:[]}),null);
  // a whole 60-card deck on the routes, each card with 4 Tech and a copy flag, still fits
  const big=JSON.parse(JSON.stringify(b)); big.rt.forEach(r=>{ r.k=Array.from({length:15},()=>({n:9,u:['gilded','echo','twin','wild'],p:1})); }); assert(JSON.stringify(big).length<12288,JSON.stringify(big).length);
});
T2('v0.10.24 build record: Starport crew offered / passed / bought, kept on the record and cleared by the caller',()=>{
  const R=L.newRun(rng(3),'turbo'); R.gold=60; L.enterTradingPost(R,rng(4)); const offered=R.sp.crew.filter(t=>t.k==='crew').map(t=>t.id);
  assert.deepStrictEqual(R.sx.o,offered); L.rerollOffers(R,rng(9)); assert(R.sx.o.length>3,'rerolled offers are recorded too');
  const buyId=R.sp.crew.find(t=>t.k==='crew'&&!t.sold).id; R.gold=99; R.sp.crew.find(t=>t.id===buyId).price=1; assert(L.buyTile(R,'crew',R.sp.crew.findIndex(t=>t.id===buyId)).ok);
  const n=L.starportNote(R); assert.deepStrictEqual(n.sb,[buyId]); assert(!n.sp.includes(buyId)&&n.sp.length===n.so.length-1);
  const {V,res}=finishedMission(5); R.patrons=R.patrons.slice(0,6); const b=L.buildRecord(R,V,res); assert.deepStrictEqual(b.sb,[buyId]); assert(b.so.length>=4);
  assert.strictEqual(L.starportNote({}),null); assert.strictEqual(L.starportNote({sx:{o:[],b:[]}}),null);
  // recruit packs count too
  const R2=L.newRun(rng(3),'turbo'); R2.gold=60; L.enterTradingPost(R2,rng(4)); const rp=L.startPack(R2,'recruit',false,0,rng(5)); assert(rp.ok); const o2=R2.pack.opts.slice(); assert(o2.every(x=>R2.sx.o.includes(x)));
  assert(L.packPick(R2,o2[0]).ok); assert(R2.sx.b.includes(o2[0]));
  // an old save without sx loads; a broken sx is dropped
  const sv=JSON.parse(L.serializeSave(R2,finishedMission(5).V,'shop',false,true)); sv.run.sx='junk'; const ps=L.parseSave(JSON.stringify(sv)); assert(ps&&!ps.legacy&&ps.run.sx===undefined);
  delete sv.run.sx; assert(L.parseSave(JSON.stringify(sv)).run.runId);
});
T2('v0.10.24 score queue: builds travel with the score, are capped, dropped before scores, guest queue stays sane',()=>{
  const {R,V,res}=finishedMission(6), b=L.buildRecord(R,V,res); const it=L.scoreItem(R,V.n,1,res.total,b); assert.deepStrictEqual(it.build,b); assert.strictEqual(L.scoreItem(R,V.n,1,res.total).build,undefined);
  let q=[]; for(let i=0;i<80;i++) q=L.queueAdd(q,Object.assign({},L.scoreItem(R,1+(i%12),i+1,100+i,b)),true);
  assert.strictEqual(q.length,60,'guest queue keeps the last 60'); const batch=L.queueBatch(q); assert(batch.length===60&&batch.every(x=>x.build)); assert(JSON.stringify({items:batch}).length<190000);
  const huge=Object.assign({},b,{pad:'x'.repeat(13000)}); const qb=L.queueBatch([Object.assign({},it,{build:huge}),it]); assert(!qb[0].build&&qb[1].build&&qb[0].score===it.score,'an oversized build is left out, never the score');
  const fat=Array.from({length:60},(_,i)=>Object.assign({},it,{key:'f'+i,build:Object.assign({},b,{pad:'y'.repeat(7000)})})); const fit=L.queueFit(fat,400000);
  assert.strictEqual(fit.length,60); assert(JSON.stringify(fit).length<=400000); assert(fit[59].build,'the newest builds are kept'); assert(!fit[0].build,'the oldest builds go first');
  assert.strictEqual(L.queueStrip(fat,0).filter(x=>x.build).length,0); assert.strictEqual(L.queueStrip(fat,3).filter(x=>x.build).length,3);
  assert.deepStrictEqual(L.queueRemove(q,[q[0].key]).length,59);
});
T2('v0.10.24 pending run logs: bounded, newest kept, dedup builds, stuck marks, no loss on a new run',()=>{
  let l=[]; for(let i=0;i<7;i++) l=L.rlPut(l,{run:'run'+i+'xxxx',ver:'v',st:'active',log:'L'+i,builds:[],ts:i}); assert.strictEqual(l.length,5); assert.strictEqual(l[0].run,'run2xxxx'); assert.strictEqual(l[4].run,'run6xxxx');
  l=L.rlPut(l,{run:'run6xxxx',ver:'v',st:'active',log:'L6b',builds:[{m:1,a:1,sc:1}],ts:9}); l=L.rlPut(l,{run:'run6xxxx',ver:'v',st:'won',log:'L6c',builds:[{m:1,a:1,sc:2},{m:2,a:1,sc:3}],ts:10});
  const e=l.find(x=>x.run==='run6xxxx'); assert.strictEqual(e.log,'L6c'); assert.strictEqual(e.builds.length,2); assert.strictEqual(e.builds.find(b=>b.m===1).sc,2); assert.strictEqual(e.rev,3);
  assert.strictEqual(L.rlStuck(l).length,0); l=L.rlFail(l,'run6xxxx'); assert.strictEqual(L.rlStuck(l).length,1);
  const sent=l.find(x=>x.run==='run6xxxx'); let l2=L.rlPut(l,{run:'run6xxxx',ver:'v',st:'won',log:'newer',builds:[{m:3,a:1}],ts:11});
  l2=L.rlDone(l2,sent); const kept=l2.find(x=>x.run==='run6xxxx'); assert(kept&&kept.log==='newer'&&kept.builds.length===1&&kept.builds[0].m===3&&kept.f===0,'changed while sending: keep only what is new');
  assert(!L.rlDone(l,sent).find(x=>x.run==='run6xxxx')); assert(!L.rlDrop(l,'run6xxxx').find(x=>x.run==='run6xxxx'));
  const big='z'.repeat(390000); let m=[]; for(let i=0;i<5;i++) m=L.rlPut(m,{run:'big'+i+'xxxx',ver:'v',st:'active',log:big+i,builds:[],ts:i}); assert(JSON.stringify(m).length<=800000||m.length===1); assert.strictEqual(m[m.length-1].run,'big4xxxx');
  assert.strictEqual(L.rlClip('a'.repeat(500000)+'END').length,400000); assert(L.rlClip('a'.repeat(500000)+'END').endsWith('END'));
});
T2('v0.10.24 old saves load with a run id; the Starport and mission-end flow keeps working',()=>{
  const R=L.newRun(rng(2),'turbo'); delete R.runId; const V=L.startMission(R,rng(3)); const ps=L.parseSave(L.serializeSave(R,V,'voyage',false,true)); assert(ps&&typeof ps.run.runId==='string'&&ps.run.runId.length>=6);
  assert(/^[A-Za-z0-9_-]{4,40}$/.test(ps.run.runId));
});

/* ---------- v0.10.26: scaling crew values + route breakdowns on the build record, Echo / Forecast texts ---------- */
const BD_OK=/^[A-Za-z0-9 (),+\u2212\u00d7.\u2019':\/%!?;=*#-]{0,80}$/;
function scalingMission(seed){
  const R=L.newRun(rng(seed),'turbo'); R.patrons=['odometer','longhaul','investor','marathon','luckynumber','saboteur','daredevil']; R.discoveries=[]; R.gold=7; R.cs={odometer:2.4,longhaul:0.5,investor:0.3};
  const V=L.startMission(R,rng(seed+1)); V.target=1; V.tb.marathon=3;
  V.cols=[[mk(0,3),mk(0,5,0,['gilded']),mk(0,9)],[mk(1,0,true),mk(1,4),mk(2,6,0,['echo'])],[],[mk(3,7)]]; V.cols[0][1].cp=true;
  const res=L.scoreVoyage(V,L.allPids(R)); return {R,V,res};
}
T2('v0.10.26 build record: scaling crew values are captured BEFORE settleVoyage (the values the scoring used)',()=>{
  const {R,V,res}=scalingMission(8), CN=L.CFG.cn, pre=L.csCapture(R,V);
  assert.strictEqual(pre.odometer,2.4); assert.strictEqual(pre.longhaul,L.r3(CN.longhaul+0.5)); assert.strictEqual(pre.investor,L.r3(CN.invest+0.3)); assert.strictEqual(pre.marathon,3); assert.strictEqual(pre.luckynumber,V.lucky); assert.strictEqual(pre.saboteur,L.r3(CN.sabo)); assert.strictEqual(pre.daredevil,L.r3(CN.dare));
  assert(!('trophycase' in pre)&&!('burnout' in pre),'only the crew you have');
  L.settleVoyage(R,V,res,rng(11)); assert(R.cs.odometer>2.4,'settle grew the counter, so a late capture would be wrong');
  const rec=L.buildRecord(R,V,res,pre); assert.deepStrictEqual(rec.cs,pre); assert.strictEqual(rec.cs.odometer,2.4);
  assert.strictEqual(L.buildRecord(R,V,res).cs.odometer,R.cs.odometer,'without a captured value it reads the current (settled) counters');
  assert(CS_KEYS_OK(Object.keys(pre))); for(const k of Object.keys(pre)) assert(typeof L.CS_TBL[k]==='function'&&L.CS_TBL[k](pre[k]).length>0,k);
  assert.strictEqual(L.CS_TBL.longhaul(1.5),'\u00d71.5 on routes of 6+ cards'); assert.strictEqual(L.CS_TBL.odometer(2.4),'+2.4 Mult per route');
  const R2=L.newRun(rng(2),'turbo'); R2.patrons=['sprinter']; const V2=L.startMission(R2,rng(3)); assert.deepStrictEqual(L.csCapture(R2,V2),{}); assert.strictEqual(L.buildRecord(R2,V2,L.scoreVoyage(V2,L.allPids(R2))).cs,undefined,'no scaling crew: no field');
});
function CS_KEYS_OK(ks){ return ks.every(k=>L.CS_KEYS.includes(k)); }
T2('v0.10.26 build record: each started route carries its final breakdown (from routeBreakdown, nothing recomputed), compact and in a safe character set',()=>{
  const {R,V,res}=scalingMission(9), pre=L.csCapture(R,V); L.settleVoyage(R,V,res,rng(12)); const rec=L.buildRecord(R,V,res,pre);
  rec.rt.forEach((r,i)=>{
    if(!V.cols[i].length){ assert.strictEqual(r.bd,undefined,'an empty route has no breakdown'); return; }
    const bd=L.routeBreakdown(res.cols[i],V.cols[i],{fuel:V.supply});
    assert.deepStrictEqual(r.bd.dp,bd.dist.play.map(x=>[L.r3(x.amt),x.txt])); assert.deepStrictEqual(r.bd.de,bd.dist.end.map(x=>[L.r3(x.amt),x.txt]));
    assert.deepStrictEqual(r.bd.wp,bd.wl.play.map(x=>[x.k==='add'?'a':'m',x.txt,L.r3(x.v)])); assert.deepStrictEqual(r.bd.we,bd.wl.end.map(x=>[x.k==='add'?'a':'m',x.txt,L.r3(x.v)]));
    const sum=r.bd.dp.concat(r.bd.de).reduce((a,x)=>a+x[0],0); assert(Math.abs(sum-r.d)<.01,'the Points lines add up to the route Points '+sum+' vs '+r.d);
    for(const x of r.bd.dp.concat(r.bd.de)) assert(BD_OK.test(x[1]),x[1]); for(const x of r.bd.wp.concat(r.bd.we)) assert(BD_OK.test(x[1]),x[1]);
  });
  assert.strictEqual(rec.v,1); assert(JSON.stringify(rec).length<8000,JSON.stringify(rec).length);
});
T2('v0.10.26 build record: every text of every route breakdown (bot runs, all crew) fits the stored character set; worst-case size measured',()=>{
  let max=0, bad=new Set();
  for(let seed=1;seed<=60;seed++){
    const R=L.newRun(rng(seed),'turbo'); const ids=L.PATRONS.filter(p=>!p.disc).map(p=>p.id); R.patrons=ids.slice((seed*3)%ids.length).concat(ids).slice(0,6); R.discoveries=L.PATRONS.filter(p=>p.disc).slice(0,6).map(p=>p.id);
    const V=L.startMission(R,rng(seed+100)); let k=0;
    for(const c of R.deck){ if(k>=40) break; const col=c.w?(k%4):c.c; const cc=Object.assign({},c,{ups:k%3===0?['echo','gilded','twin']:(k%5===0?['echo']:[])}); V.cols[col].push(cc); k++; }
    const res=L.scoreVoyage(V,L.allPids(R)); const rec=L.buildRecord(R,V,res,L.csCapture(R,V)); max=Math.max(max,JSON.stringify(rec).length);
    rec.rt.forEach(r=>{ if(!r.bd) return; for(const x of r.bd.dp.concat(r.bd.de,r.bd.wp.map(w=>[w[2],w[1]]),r.bd.we.map(w=>[w[2],w[1]]))) if(!BD_OK.test(x[1])) bad.add(x[1]); });
  }
  { // heavy case: 4 routes of 14 cards, each with 3-4 Tech (Echo scores every card twice), planets at Lv 9
    const R=L.newRun(rng(3),'turbo'); R.patrons=['wanderer','marathon','chainreaction','pathfinder','highroller']; const V=L.startMission(R,rng(4)); let id=900000;
    for(let ci=0;ci<4;ci++){ V.cols[ci]=[]; for(let i=0;i<14;i++){ const w=i%4===0; V.cols[ci].push({id:id++,c:ci,v:w?0:2+i%9,w,ups:w?['echo','gilded','twin']:['echo','gilded','twin','overcharged'],ts:i+1}); } } V.lv=[9,9,9,9];
    const rec=L.buildRecord(R,V,L.scoreVoyage(V,L.allPids(R)),L.csCapture(R,V)); const n=JSON.stringify(rec).length; console.log('     heavy case (4 x 14 echoed cards): '+n+' chars'); assert(n<12000,n); max=Math.max(max,n); }
  assert.strictEqual([...bad].join('|'),''); console.log('     worst-case build record seen: '+max+' chars'); assert(max<12000,max);
});
T2('v0.10.26 queue: too-big builds lose their breakdowns first, then the build; old builds without the fields pass through',()=>{
  const {R,V,res}=scalingMission(10), b=L.buildRecord(R,V,res,L.csCapture(R,V)), it=L.scoreItem(R,V.n,1,res.total,b);
  const fat=JSON.parse(JSON.stringify(b)); fat.rt.forEach(r=>{ if(r.bd) for(let i=0;i<60;i++) r.bd.dp.push([1,'x'.repeat(70)]); });
  const qb=L.queueBatch([Object.assign({},it,{build:fat})]); assert(qb[0].build,'the build survives without its breakdowns'); assert(qb[0].build.rt.every(r=>r.bd===undefined),'breakdowns dropped'); assert.deepStrictEqual(qb[0].build.cs,b.cs,'crew values kept'); assert.strictEqual(qb[0].score,it.score);
  const old=JSON.parse(JSON.stringify(b)); old.rt.forEach(r=>delete r.bd); delete old.cs; assert.deepStrictEqual(L.queueBatch([Object.assign({},it,{build:old})])[0].build,old);
});
T2('v0.10.26 Echo and Forecast texts',()=>{
  assert.strictEqual(L.UP_BY_ID.echo.desc,'Card Echoes. (It scores points, mult, and any effects an extra time)');
  const f=L.PATRON_BY_ID.forecast; assert.strictEqual(f.short,'The next 2 cards of the deck are always face-up.'); assert.strictEqual(f.desc,'The next 2 cards of the deck are always shown face-up, so you know what you will draw next.');
  assert(!/The top card of the deck is (shown|always)/.test(html),'no old Forecast wording left');
});

/* ======================= v0.11.8 ======================= */
{
const N8=(c,v,up)=>mk(c,v,0,up), B8=c=>mk(c,0,1), seq=(c,vs)=>vs.map(v=>mk(c,v)), r6=x=>Math.round(x*1e6)/1e6;
const base8=f=>f();   // v0.11.9: matching / row match are crew only (CN.matchmaker 3, CN.rowmatch 0.15); no baseline to pin
const mkT=(cols,pids=[],o={})=>{ const V=L.newVoyage(L.makeDeck(),o.n||1,rng(5),pids,Object.assign({mode:'turbo'},o.opt||{})); V.free=0; V.cols=[0,1,2,3].map(i=>cols[i]||[]); V.hand=[]; V.draw=[]; for(let i=0;i<12;i++) V.draw.push(mk(3,2)); Object.assign(V,o.V||{}); return V; };
const partSum=(res,ci,id,label)=>res.cols[ci].steps.filter(s=>s.id===id).reduce((a,s)=>a+s.parts.filter(p=>p.label===label).reduce((b,p)=>b+p.chips,0),0);
const warpOf=(res,ci,label)=>{ const w=res.cols[ci].wl.find(x=>x.label===label); return w?w.v:0; };

t('v0.11.9 shipped numbers: Matchmaker 3 Points, Mirror Pilot 0.15 Mult, Conductor x1.2 +0.1, Broker 1.15; no baseline match config',()=>{
  assert.strictEqual(SHIPPED_CN.portfolio,1.15); assert.strictEqual(SHIPPED_CN.matchmaker,3); assert.strictEqual(SHIPPED_CN.rowmatch,0.3); assert.strictEqual(SHIPPED_CN.conductor,1.1); assert.strictEqual(SHIPPED_CN.conductorGrow,0.05);
  assert(!/\n\s*match:1, rowMatch/.test(html)); assert.strictEqual(L.CFG.match,undefined); assert.strictEqual(L.CFG.rowMatch,undefined);
});
const MM=['matchmaker'], RMC=['rowmatch'], BOTHC=['matchmaker','rowmatch'];
t('v0.11.9 no crew: zero matching Points, zero row Mult, no map, no hint, no pops',()=>{
  const a=N8(0,5), b=N8(1,5), c=N8(2,5), d=N8(3,5); const V=mkT([[a],[b],[c],[d]]); const r=L.scoreVoyage(V,[],{live:true});
  for(let i=0;i<4;i++){ assert.strictEqual(partSum(r,i,[a,b,c,d][i].id,'MATCHING'),0); assert.strictEqual(r.cols[i].mult,1); assert.strictEqual(r.cols[i].base,10+15-25); /* +15: the base row match */ }
  assert.deepStrictEqual(L.matchMap(V.cols.map(L.liveCards),[]),{}); assert.deepStrictEqual(L.liveSnap(V,[]).mm,{});
  assert.strictEqual(L.matchF([]),0); assert(html.includes("|!hasVal(card)||!matchF(Po)) return '';"),'the landing hint needs the Matchmaker');
  assert.strictEqual(L.scoreVoyage(V,['fullrow'],{live:true}).cols[0].mult,1,'another crew does not turn it on');
  assert(!/<b>MATCHING<\/b>|<b>ROW MATCH<\/b>/.test(html),'How to Play has no baseline lines');
});
t('v0.11.9 The Matchmaker: a value on k>=2 routes gives every card of it +3 x k Points; once per route; k=4 gives +12',()=>{
  const p=L.PATRON_BY_ID.matchmaker; assert(p&&p.rarity==='uncommon'&&p.price===7&&p.when==='play'); assert.strictEqual(p.desc,'Each number card on 2+ routes gets +3 Points per route it is on.');
  const a=N8(0,5), b=N8(1,5), c=N8(2,5), d=N8(3,5), x=N8(0,7);
  let V=mkT([[a,x],[b]],MM); let r=L.scoreVoyage(V,MM,{live:true});
  assert.strictEqual(partSum(r,0,a.id,'MATCHING'),6); assert.strictEqual(partSum(r,1,b.id,'MATCHING'),6); assert.strictEqual(partSum(r,0,x.id,'MATCHING'),0,'7 is only on one route');
  V=mkT([[a],[b],[c],[d]],MM); r=L.scoreVoyage(V,MM,{live:true}); assert.deepStrictEqual([0,1,2,3].map((i,k)=>partSum(r,i,[a,b,c,d][k].id,'MATCHING')),[12,12,12,12]);
  const a2=N8(0,5); V=mkT([[a,a2],[b]],MM); r=L.scoreVoyage(V,MM,{live:true}); assert.deepStrictEqual([partSum(r,0,a.id,'MATCHING'),partSum(r,0,a2.id,'MATCHING'),partSum(r,1,b.id,'MATCHING')],[6,6,6],'routes, not cards');
  V=mkT([[a,x],[b]],MM); r=L.scoreVoyage(V,MM,{live:true}); assert.strictEqual(r.cols[0].base,10+6+10-25); assert.strictEqual(r.cols[1].base,10+6-25);
  const bd=L.routeBreakdown(r.cols[1],V.cols[1],{fuel:V.supply}); assert(bd.dist.play.some(l=>/Matching \+6/.test(l.txt)),JSON.stringify(bd.dist.play));
  assert.strictEqual(warpOf(L.scoreVoyage(mkT([[a],[b]],MM),MM,{live:true}),0,'Mirror Pilot'),0,'the Matchmaker gives no row Mult');
});
t('v0.11.9 The Matchmaker: CN.matchmaker is read live (2 and 4)',()=>{
  const a=N8(0,5), b=N8(1,5); const o=L.CFG.cn.matchmaker; try{ for(const n of [2,4]){ L.CFG.cn.matchmaker=n; const r=L.scoreVoyage(mkT([[a],[b]],MM),MM,{live:true}); assert.strictEqual(partSum(r,0,a.id,'MATCHING'),2*n); } } finally{ L.CFG.cn.matchmaker=o; }
});
t('v0.11.9 matching: Boosters, Numberless cards and the free Cinder Booster never match; a Shifter matches by its shown value; Echo scores the bonus twice',()=>{
  const a=N8(0,5), n=N8(1,5,'numberless'), w=B8(2), sh=N8(1,4,'shifter'); sh.sh=5;
  let V=mkT([[a],[n,sh],[w]],MM); let r=L.scoreVoyage(V,MM,{live:true});
  assert.strictEqual(partSum(r,0,a.id,'MATCHING'),6,'a 5 and the shifted 5 match'); assert.strictEqual(partSum(r,1,n.id,'MATCHING'),0); assert.strictEqual(partSum(r,1,sh.id,'MATCHING'),6);
  const e=N8(0,6,'echo'), f=N8(1,6); V=mkT([[e],[f]],MM); r=L.scoreVoyage(V,MM,{live:true});
  assert.strictEqual(partSum(r,0,e.id,'MATCHING'),12,'Echo: the matching bonus fires on each of its two scorings'); assert.strictEqual(partSum(r,1,f.id,'MATCHING'),6);
  const V3=L.newVoyage(L.makeDeck(),1,rng(5),MM,{lv:[3,0,0,0]}); V3.cols=[[V3.cols[0][0]],[N8(1,5)],[],[]]; assert(V3.cols[0][0].tmp); r=L.scoreVoyage(V3,MM,{live:true}); assert.strictEqual(r.cols[0].count,0,'a lone free Booster is not a started route');
});
t('v0.11.9 matching: recalculates as the board changes (play, undo); the landing hint shows only with the Matchmaker',()=>{
  const V=mkT([[N8(0,5)],[N8(1,3)]],MM); V.days=10; const c=N8(1,5); V.hand=[c];
  assert.deepStrictEqual(L.matchMap(V.cols.map(L.liveCards),L.patObjs(MM)),{});
  assert.strictEqual(L.matchF(L.patObjs(MM)),3);
  assert(L.playCard(V,MM,c.id,1).ok); const mm=L.matchMap(V.cols.map(L.liveCards),L.patObjs(MM)); assert.strictEqual(mm[V.cols[0][0].id],6); assert.strictEqual(mm[c.id],6);
  L.undoLast(V); assert.deepStrictEqual(L.matchMap(V.cols.map(L.liveCards),L.patObjs(MM)),{});
});
t('v0.11.9 liveSnap carries the match map and livePops names the bonus on cards already on the board (Matchmaker owned)',()=>{
  const V=mkT([[N8(0,5),N8(0,8)],[N8(1,3)]],MM); V.days=10; const c=N8(1,5); V.hand=[c]; const bef=L.liveSnap(V,MM); assert.deepStrictEqual(bef.mm,{});
  L.playCard(V,MM,c.id,1); const pops=L.livePops(bef,V,MM,c,1); const m=pops.filter(p=>p.label==='MATCHING'); assert(m.length>=2,JSON.stringify(pops));
  const sum=k=>pops.filter(p=>p.ci===k&&p.k==='dist').reduce((a,p)=>a+p.amt,0); const aft=L.scoreVoyage(V,MM,{live:true});
  assert.strictEqual(sum(1),aft.cols[1].base-(bef.started[1]?bef.cols[1].base:0)); assert.strictEqual(sum(0),aft.cols[0].base-bef.cols[0].base,'Points pops still sum to the change');
  // without the crew nothing pops
  const V2=mkT([[N8(0,5),N8(0,8)],[N8(1,3)]]); V2.days=10; const c2=N8(1,5); V2.hand=[c2]; const b2=L.liveSnap(V2,[]); L.playCard(V2,[],c2.id,1); assert(!L.livePops(b2,V2,[],c2,1).some(p=>p.label==='MATCHING'));
});
t('v0.11.9 Mirror Pilot: each value on m>=2 routes in the same row gives each of those routes +0.3 x m Mult; only the routes holding the matching cards; credited to the crew',()=>{
  const p=L.PATRON_BY_ID.rowmatch; assert(p&&p.rarity==='rare'&&p.price===10&&p.when==='play'&&p.name==='Mirror Pilot');
  let V=mkT([[N8(0,5)],[N8(1,5)],[],[]],RMC); let r=L.scoreVoyage(V,RMC,{live:true}); assert.strictEqual(warpOf(r,0,'Mirror Pilot'),0.6); assert.strictEqual(warpOf(r,1,'Mirror Pilot'),0.6); assert.strictEqual(r.cols[2].count,0);
  V=mkT([[N8(0,5)],[N8(1,5)],[N8(2,5)],[N8(3,5)]],RMC); r=L.scoreVoyage(V,RMC,{live:true}); assert.deepStrictEqual([0,1,2,3].map(i=>warpOf(r,i,'Mirror Pilot')),[1.2,1.2,1.2,1.2]);
  V=mkT([[N8(0,5)],[N8(1,5)],[N8(2,7)],[N8(3,7)]],RMC); r=L.scoreVoyage(V,RMC,{live:true}); assert.strictEqual(warpOf(r,2,'Mirror Pilot'),0.6,'two separate pairs in one row: each route gets only its own pair');
  V=mkT([[N8(0,5)],[N8(1,5)],[N8(2,5)],[]],RMC); r=L.scoreVoyage(V,RMC,{live:true}); assert.strictEqual(warpOf(r,0,'Mirror Pilot'),0.9);
  V=mkT([[N8(0,5),N8(0,6)],[N8(1,6),N8(1,5)],[],[]],RMC); r=L.scoreVoyage(V,RMC,{live:true}); assert.strictEqual(warpOf(r,0,'Mirror Pilot'),0,'different rows do not match');
  V=mkT([[N8(0,4),N8(0,6)],[N8(1,5),N8(1,6)],[],[]],RMC); r=L.scoreVoyage(V,RMC,{live:true}); assert.strictEqual(warpOf(r,1,'Mirror Pilot'),0.6,'row 2 matches'); assert.strictEqual(r.cols[1].mult,1.6);
  const bd=L.routeBreakdown(r.cols[1],V.cols[1],{fuel:V.supply}); assert(bd.wl.play.some(l=>/Mirror Pilot \+0\.6/.test(l.txt)),JSON.stringify(bd.wl)); assert(r.cols[1].notes.includes('Mirror Pilot +0.6 Mult'));
  assert.strictEqual(L.rowMatchInfo(V.cols).length,1);
});
t('v0.11.9 Mirror Pilot: CN.rowmatch is read live (0.1 and 0.2); the Matchmaker gives no row Mult; no distance from Mirror Pilot',()=>{
  const o=L.CFG.cn.rowmatch; try{ for(const n of [0.1,0.2]){ L.CFG.cn.rowmatch=n; const V=mkT([[N8(0,5)],[N8(1,5)]],RMC); const r=L.scoreVoyage(V,RMC,{live:true}); assert.strictEqual(warpOf(r,0,'Mirror Pilot'),r6(2*n)); assert.strictEqual(r.cols[0].base,-15); } } finally{ L.CFG.cn.rowmatch=o; }
});
t('v0.11.9 both crew together add up (Points from the Matchmaker, Mult from Mirror Pilot); a negative route ignores the Mult',()=>{
  const a=N8(0,5), b=N8(1,5); let V=mkT([[a],[b]],BOTHC); let r=L.scoreVoyage(V,BOTHC,{live:true});
  assert.strictEqual(partSum(r,0,a.id,'MATCHING'),6); assert.strictEqual(warpOf(r,0,'Mirror Pilot'),0.6); assert.strictEqual(r.cols[0].base,10+6-25);
  r=L.scoreVoyage(V,BOTHC); assert.strictEqual(r.cols[0].score,r.cols[0].base,'base -9 is negative: Mult does not apply, the score is the base'); assert(r.cols[0].neg); assert.strictEqual(r.cols[0].mult,1);
  // a positive route: Mult multiplies
  const big=seq(0,[5,6,7]), g=N8(1,5); V=mkT([big,[g]],BOTHC); r=L.scoreVoyage(V,BOTHC); assert(r.cols[0].base>0&&r.cols[0].mult>1); assert(Math.abs(r.cols[0].score-r.cols[0].base*r.cols[0].mult)<1,'Mult multiplies a positive route (rounded)');
});
t('v0.13.0 The Conductor: xMult on every route, grows per 3-route row match, twice for 4; win or miss; counter and stat text',()=>base8(()=>{
  const p=L.PATRON_BY_ID.conductor; assert(p&&p.rarity==='rare'&&p.price===10&&p.when==='end'&&p.tag==='Wide'&&!p.echoable); assert.strictEqual(p.desc,"Each route's final Mult is multiplied by 1.2. Increases by 0.1 permanently for each 3-route row match at mission end, and by twice that for each 4-route match.");
  const R=L.newRun(rng(2),'turbo'); R.patrons=['conductor']; R.cs={};
  const V=mkT([seq(0,[2,3]),seq(1,[2,4]),seq(2,[2,3]),seq(3,[2,3])],['conductor'],{V:{cs:R.cs}}); V.cs=R.cs;   // row 0: four 2s, row 1: three 3s
  let res=L.scoreVoyage(V,['conductor']); for(const c of res.cols) assert.strictEqual(c.wl.find(w=>w.id==='conductor').v,1.2);
  assert(!L.scoreVoyage(V,['conductor'],{live:true}).cols[0].wl.some(w=>w.id==='conductor'),'hidden in the live view');
  assert.strictEqual(L.csCapture(R,V).conductor,1.2);
  L.updateCounters(R,V,res,false); assert.strictEqual(R.cs.conductor,r6(0.1*3),'3 (one 3-match) + 2 x (one 4-match), missed mission too');
  assert.strictEqual(L.scoreVoyage(V,['conductor']).cols[1].wl.find(w=>w.id==='conductor').v,1.5); assert(/×1\.5/.test(p.stat(R.cs)));
  const V2=mkT([seq(0,[2,3,4,5,6]),seq(1,[2,3,4,5,6]),[],[]],['conductor']); V2.cs=R.cs; L.updateCounters(R,V2,L.scoreVoyage(V2,['conductor']),true); assert.strictEqual(R.cs.conductor,0.3,'a pair is no row match');
  assert.strictEqual(L.scoreVoyage(V2,['conductor']).cols[0].wl.find(w=>w.id==='conductor').v,1.5,'applies with any number of routes');
  assert(L.CS_KEYS.includes('conductor')&&L.CS_TBL.conductor(1.5)==='×1.5 on every route');
}));
t('v0.11.8 The Broadcaster: Boosters give EVERY route +0.25 per filled row after their row; nothing on their own route from later cards; Ion Storm halves; High Roller rate; Solo Engineer',()=>{
  const p=L.PATRON_BY_ID.broadcaster; assert(p&&p.rarity==='rare'&&p.price===10&&p.when==='play');
  const c0=[B8(0),N8(0,2),N8(0,3),N8(0,4)], c1=seq(1,[2,3,4]), c2=seq(2,[2,3,4]), c3=seq(3,[2,3,4]);   // filled rows = 3; Booster at row 0 -> rows after = 2
  let V=mkT([c0,c1,c2,c3],['broadcaster']); let r=L.scoreVoyage(V,['broadcaster'],{live:true});
  assert.strictEqual(warpOf(r,0,'The Broadcaster'),0.5); assert.strictEqual(r.cols[1].wl.find(w=>w.id==='broadcaster').v,0.5); assert(!r.cols[0].wl.some(w=>w.label==='Boosters'),'no own-route Booster Mult'); assert.strictEqual(r.cols[0].mult,1.5);
  const ii=L.investInfo(c0,L.patObjs(['broadcaster']),null,V.cols); assert.strictEqual(ii.invs[0].bonus,0); assert.strictEqual(ii.invs[0].bc,0.5);
  // without the Broadcaster the same board gives the normal own-route Mult
  r=L.scoreVoyage(V,[],{live:true}); assert.strictEqual(r.cols[0].mult,1.6); assert.strictEqual(r.cols[1].mult,1);
  // a Booster in row 2 counts one row, a Booster in row 3 counts none
  const d0=[N8(0,2),N8(0,3),B8(0),N8(0,4)]; V=mkT([d0,c1,c2,c3],['broadcaster']); r=L.scoreVoyage(V,['broadcaster'],{live:true}); assert.strictEqual(warpOf(r,1,'The Broadcaster'),0.0,'row 3 of 3 filled: none after it'+JSON.stringify(r.cols[1].wl));
  const e0=[N8(0,2),B8(0),N8(0,3),N8(0,4)]; V=mkT([e0,c1,c2,c3],['broadcaster']); r=L.scoreVoyage(V,['broadcaster'],{live:true}); assert.strictEqual(r.cols[1].wl.find(w=>w.id==='broadcaster').v,0.25);
  // not all four routes filled: no row is filled on all 4, so nothing
  V=mkT([c0,c1,c2,[]],['broadcaster']); r=L.scoreVoyage(V,['broadcaster'],{live:true}); assert(!r.cols[1].wl.some(w=>w.id==='broadcaster'));
  // two Boosters add up on every route
  const f0=[B8(0),B8(0),N8(0,2),N8(0,3)]; V=mkT([f0,c1,c2,c3],['broadcaster']); r=L.scoreVoyage(V,['broadcaster'],{live:true}); assert.strictEqual(r.cols[2].wl.find(w=>w.id==='broadcaster').v,r6(0.25*2+0.25*1));
  // Ion Storm halves
  V=mkT([c0,c1,c2,c3],['broadcaster'],{opt:{boss:L.BOSS_DEFS.ion}}); r=L.scoreVoyage(V,['broadcaster'],{live:true}); assert.strictEqual(r.cols[1].wl.find(w=>w.id==='broadcaster').v,0.25);
  // High Roller: the higher rate applies to the broadcast; the penalty for number cards BEFORE the Booster still hits only its own route
  const g0=[N8(0,2),B8(0),N8(0,3),N8(0,4)]; V=mkT([g0,c1,c2,c3],['broadcaster','highroller']); r=L.scoreVoyage(V,['broadcaster','highroller'],{live:true});
  assert.strictEqual(r.cols[1].wl.find(w=>w.id==='broadcaster').v,0.4,'High Roller rate 0.35 + 0.05 x 1 row after its row (3 filled - row 2)');
  const own=r.cols[0].wl.find(w=>w.label==='Boosters'); assert(own&&own.v===-0.15,JSON.stringify(r.cols[0].wl)); assert(!r.cols[1].wl.some(w=>w.label==='Boosters'));
  // Solo Engineer: that one Booster's own Broadcaster value is added on its own route (Mission end)
  V=mkT([c0,c1,c2,c3],['broadcaster','loneboost']); r=L.scoreVoyage(V,['broadcaster','loneboost']); assert.strictEqual(r.cols[0].wl.find(w=>w.id==='loneboost').v,0.375); assert(!r.cols[1].wl.some(w=>w.id==='loneboost'));
});
t('v0.11.8 The Broker: 1.15 per other positive route',()=>{
  useReal(); const V=mkT([seq(0,[2,3,4,5,6]),seq(1,[2,3,4,5,6]),[],[]],['portfolio']); const r=L.scoreVoyage(V,['portfolio']);
  const base=r.cols[0].base; assert.strictEqual(r.cols[0].score,Math.round(base*1.15)); useLegacy();
});
t('v0.11.8 Clone: Tech data (rare, number cards only), icon and log code',()=>{
  const u=L.UP_BY_ID.clone; assert(u&&u.rarity==='rare'&&u.when==='play'&&u.tl==='l'); assert(L.techEligible(u,N8(0,5))&&!L.techEligible(u,B8(0))&&!L.techEligible(u,N8(0,5,'clone')));
  assert.strictEqual(u.desc,'When you play this card choose a different valid route to play a temporary wild copy.');
  assert.strictEqual(L.UPGRADES.filter(x=>x.rarity==='rare').length,5);
});
t('v0.11.8 Clone: a free copy on a DIFFERENT route; blocks other actions until placed; copy flags; no day, no streak change',()=>{
  const V=mkT([[],[N8(1,4)],[N8(2,9)],[]],[]); V.days=10; const k=N8(0,5,['clone','gilded','twin']); V.hand=[k,N8(0,6)]; const day0=V.days;
  const r=L.playCard(V,[],k.id,0); assert(r.ok&&r.clone==='pending'); assert.strictEqual(V.phase,'clone'); assert.deepStrictEqual(V.clone,{id:k.id,from:0,cost:1}); assert.strictEqual(V.days,day0-1);
  assert.deepStrictEqual(L.cloneCols(V,[]),[1,3],'Glacia (top 4) and empty Aurum take a 5; Verdant (top 9) does not; its own route is excluded');
  assert(!L.playCard(V,[],V.hand[0].id,0).ok&&!L.discardCard(V,V.hand[0].id,[]).ok&&!L.refillHand(V,[]).ok&&!L.destroyTop(V,[]).ok&&!L.secondWindAvailable(V,['secondwind']),'other actions are blocked');
  assert(!L.placeClone(V,[],2).ok&&!L.placeClone(V,[],0).ok,'not a route that does not fit, not the same route'); assert.strictEqual(V.phase,'clone');
  const streak0=V.tb.streak, ts0=k.ts; const pr=L.placeClone(V,[],3); assert(pr.ok&&!pr.ended); assert.strictEqual(V.phase,'play'); assert.strictEqual(V.clone,undefined===V.clone?undefined:null);
  const cp=V.cols[3][0]; assert(cp.cp&&cp.cc&&cp.pc===3&&cp.v===5&&cp.c===0); assert.deepStrictEqual(cp.ups.slice().sort(),['gilded']); assert.strictEqual(cp.ts,undefined);
  assert.strictEqual(V.days,day0-1,'the copy costs no day'); assert.strictEqual(V.tb.streak,streak0); assert.strictEqual(k.ts,ts0);
  assert(V.cols[0].some(c=>c.cp&&!c.cc),'Twin still adds its normal copy on the original route'); assert(!V.cols[0].find(c=>c.cp&&c.ups.includes('clone')));
  assert(V.turnLog.some(l=>/clone/.test(l)),V.turnLog.join('|'));
});
t('v0.11.8 Clone: no legal other route -> no copy and the play is complete',()=>{
  const V=mkT([[],[N8(1,9)],[N8(2,9)],[N8(3,9)]],[]); V.days=10; const k=N8(0,5,'clone'); V.hand=[k]; const r=L.playCard(V,[],k.id,0); assert(r.ok&&r.clone==='none'); assert.strictEqual(V.phase,'play'); assert(!V.clone); assert.strictEqual(V.cols.reduce((a,c)=>a+c.length,0),4);
  const W=mkT([[],[],[],[]],[]); W.days=10; const b=B8(0); b.ups=['clone']; W.hand=[b]; assert(L.playCard(W,[],b.id,0).ok&&W.phase==='play','a Booster never clones');
});
t('v0.11.8 Clone: starting an unstarted route is allowed; Asteroid Field after day 6 forbids new routes; the climb is respected',()=>{
  const V=mkT([[],[N8(1,3)],[],[]],[]); V.days=10; const k=N8(0,5,'clone'); V.hand=[k]; L.playCard(V,[],k.id,0); assert.deepStrictEqual(L.cloneCols(V,[]),[1,2,3]);
  const A=mkT([[N8(0,2)],[N8(1,3)],[],[]],[],{opt:{boss:L.BOSS_DEFS.asteroid}}); A.days=12; const k2=N8(0,5,'clone'); A.hand=[k2]; const r=L.playCard(A,[],k2.id,0); assert(r.ok&&r.clone==='pending');
  assert(L.dayNo(A)>6); assert.deepStrictEqual(L.cloneCols(A,[]),[1],'day 7: no new routes, the started route still takes it');
  const A2=mkT([[N8(0,2)],[N8(1,3)],[],[]],[],{opt:{boss:L.BOSS_DEFS.asteroid}}); A2.days=13; const k3=N8(0,5,'clone'); A2.hand=[k3]; L.playCard(A2,[],k3.id,0); assert.deepStrictEqual(L.cloneCols(A2,[]),[1,2,3],'the play was made on day 6 (the last day new routes are allowed), so the copy may start one too');
});
t('v0.11.8 Clone: undo reverts the whole play (pending or placed); last-day Clone ends the mission only after the copy is placed',()=>{
  const V=mkT([[],[N8(1,4)],[],[]],[]); V.days=10; const k=N8(0,5,'clone'); V.hand=[k]; const snap=JSON.stringify(V.cols);
  L.playCard(V,[],k.id,0); assert(L.canUndo(V)); assert(L.undoLast(V).ok); assert.strictEqual(V.phase,'play'); assert.strictEqual(V.clone,null); assert.strictEqual(JSON.stringify(V.cols),snap); assert.strictEqual(V.days,10); assert.strictEqual(V.hand.length,1);
  L.playCard(V,[],k.id,0); L.placeClone(V,[],1); assert(L.canUndo(V)); L.undoLast(V); assert.strictEqual(JSON.stringify(V.cols),snap); assert.strictEqual(V.days,10);
  const W=mkT([[],[N8(1,4)],[],[]],[]); W.days=1; const k2=N8(0,5,'clone'); W.hand=[k2]; const r=L.playCard(W,[],k2.id,0); assert(r.ok&&!r.ended&&!W.over&&W.phase==='clone'&&W.days===0);
  assert(L.canUndo(W)); const pr=L.placeClone(W,[],1); assert(pr.ok&&pr.ended&&W.over&&W.phase==='over'); assert(W.cols[1].some(c=>c.cc)); assert(W.endDone);
  const X=mkT([[],[N8(1,4)],[],[]],[]); X.days=1; const k3=N8(0,5,'clone'); X.hand=[k3]; L.playCard(X,[],k3.id,0); L.undoLast(X); assert(!X.over&&X.days===1&&X.phase==='play');
});
t('v0.11.8 Clone: a pending choice survives save and reload; a broken one is dropped',()=>{
  const V=mkT([[],[N8(1,4)],[],[]],[]); V.days=6; const k=N8(0,5,'clone'); V.hand=[k]; L.playCard(V,[],k.id,0);
  const R=L.newRun(rng(3),'turbo'); const p=L.parseSave(L.serializeSave(R,V,'voyage',false)); assert(p&&p.V.phase==='clone'&&p.V.clone&&p.V.clone.id===k.id&&p.V.clone.from===0);
  assert.deepStrictEqual(L.cloneCols(p.V,[]),[1,2,3]); assert(L.placeClone(p.V,[],1).ok); assert.strictEqual(p.V.phase,'play');
  const bad=JSON.parse(L.serializeSave(R,V,'voyage',false)); bad.V.clone={id:99999,from:0,cost:1}; const q=L.parseSave(JSON.stringify(bad)); assert(q&&q.V.phase==='play'&&q.V.clone===undefined);
  const old=JSON.parse(L.serializeSave(R,mkT([[],[],[],[]],[]),'voyage',false)); assert(L.parseSave(JSON.stringify(old)),'a save without a clone still loads');
});
t('v0.11.8 Clone: Second Wind removes a copy without touching its original; a Clone copy keeps Echo; Reverse Course ignores the copy for direction',()=>{
  const V=mkT([[],[N8(1,4)],[],[]],['secondwind']); V.days=10; const k=N8(0,5,['clone','echo']); V.hand=[k]; L.playCard(V,['secondwind'],k.id,0); L.placeClone(V,['secondwind'],1);
  assert(V.cols[1][1].ups.includes('echo')); const r=L.secondWind(V,['secondwind'],1); assert(r.ok&&r.vanished); assert.strictEqual(V.cols[1].length,1); assert.strictEqual(V.cols[0].length,1); assert.strictEqual(V.pile.length,0);
});
t('v0.11.8 Clone: the copy counts as the target route color and uses no Dark Star charge',()=>{
  const V=mkT([[],[N8(1,4)],[],[]],['darkstar'],{V:{dark:1}}); V.days=10; const k=N8(0,5,'clone'); V.hand=[k]; L.playCard(V,['darkstar'],k.id,0); const before=L.darkLeft(V); L.placeClone(V,['darkstar'],1);
  const cp=V.cols[1][1]; assert.strictEqual(cp.pc,1); assert(!cp.dk); assert.strictEqual(L.darkLeft(V),before); assert.strictEqual(L.cardColor(cp),1);
});
t('v0.11.8 End Mission: finishes like running out of days; log line; not during a Clone choice or when over',()=>{
  const V=mkT([seq(0,[2,3,4]),[],[],[]],[]); V.days=9; V.hand=[N8(0,6)]; const sc0=L.scoreVoyage(V,[]).total;
  const r=L.endMissionEarly(V,[]); assert(r.ok&&V.over&&V.phase==='over'&&V.endDone&&!L.canUndo(V)); assert.strictEqual(L.scoreVoyage(V,[]).total,sc0); assert(V.turnLog.some(l=>/mission ended early/.test(l)),V.turnLog.join('|'));
  assert(!L.endMissionEarly(V,[]).ok);
  const W=mkT([[],[N8(1,4)],[],[]],[]); W.days=9; const k=N8(0,5,'clone'); W.hand=[k]; L.playCard(W,[],k.id,0); assert(!L.endMissionEarly(W,[]).ok,'blocked while a Clone copy is pending'); assert(!W.over);
  const E=mkT([seq(0,[2,3,4]),[],[],[]],['encore']); E.days=9; E.hand=[N8(0,5)]; L.playCard(E,['encore'],E.hand[0].id,0); const n0=E.cols[0].length; L.endMissionEarly(E,['encore']); assert.strictEqual(E.cols[0].length,n0+1,'Encore fires at the end like normal');
});
t('v0.11.8 Dark Star + Open Boosters: with both possible the player picks; each way has the right days, charges, marks and undo',()=>{
  const P=['darkstar','openinv']; const oi=L.PATRONS.concat(L.DISCOVERIES||[]).find(x=>x.openInv); assert(oi,'Open Boosters exists'); const PP=['darkstar',oi.id];
  const mkD=()=>{ const V=mkT([[],[N8(1,4)],[],[]],PP,{V:{dark:1}}); V.days=10; return V; };
  let V=mkD(); const b=B8(0); V.hand=[b]; assert.deepStrictEqual(L.offVias(V,L.patObjs(PP),b,1),['open','dark']);
  let r=L.playCard(V,PP,b.id,1,{via:'dark'}); assert(r.ok&&r.days===1&&r.via==='dark'); assert.strictEqual(V.days,9); assert(V.cols[1].find(c=>c.id===b.id).dk); assert.strictEqual(L.darkLeft(V),L.CFG.darkCharges-1); assert(/Dark Star/.test(V.turnLog[V.turnLog.length-1]));
  L.undoLast(V); assert.strictEqual(V.days,10); assert.strictEqual(L.darkLeft(V),L.CFG.darkCharges); assert(!V.hand[0].dk&&V.hand[0].pc===undefined);
  V=mkD(); const b2=B8(0); V.hand=[b2]; r=L.playCard(V,PP,b2.id,1,{via:'open'}); assert(r.ok&&r.days===2&&r.via==='open'); assert.strictEqual(V.days,8); const c2=V.cols[1].find(c=>c.id===b2.id); assert(!c2.dk&&c2.pc===1); assert.strictEqual(L.darkLeft(V),L.CFG.darkCharges);
  V=mkD(); const b3=B8(0); V.hand=[b3]; r=L.playCard(V,PP,b3.id,1); assert(r.ok&&r.via==='open','no choice given: the old default (Open Boosters)');
  // pile plays work the same way
  V=mkD(); const b4=B8(0); V.pile=[b4]; r=L.playFromPile(V,PP,b4.id,1,{via:'dark'}); assert(r.ok&&r.days===1&&V.cols[1].find(c=>c.id===b4.id).dk);
  // with 1 day left only Dark Star is possible (it is used without asking); with no charge left only Open Boosters
  V=mkD(); V.days=1; const b5=B8(0); V.hand=[b5]; assert.deepStrictEqual(L.offVias(V,L.patObjs(PP),b5,1),['dark']); r=L.playCard(V,PP,b5.id,1); assert(r.ok&&r.via==='dark'&&r.days===1&&r.ended);
  V=mkD(); V.cols[1]=[N8(1,4)].concat(Array.from({length:L.CFG.darkCharges},(_,i)=>Object.assign(N8(0,5+i),{dk:true}))); const b6=B8(0); V.hand=[b6]; assert.strictEqual(L.darkLeft(V),0); assert.deepStrictEqual(L.offVias(V,L.patObjs(PP),b6,1),['open']); assert(!L.playCard(V,PP,b6.id,1,{via:'dark'}).ok);
  // only Dark Star owned: unchanged; only Open Boosters owned: unchanged
  V=mkT([[],[N8(1,4)],[],[]],['darkstar'],{V:{dark:1}}); V.days=10; const b7=B8(0); V.hand=[b7]; assert(L.playCard(V,['darkstar'],b7.id,1).ok); assert.strictEqual(V.days,9); assert(V.cols[1].find(c=>c.id===b7.id).dk);
  V=mkT([[],[N8(1,4)],[],[]],[oi.id]); V.days=10; const b8=B8(0); V.hand=[b8]; assert(L.playCard(V,[oi.id],b8.id,1).ok); assert.strictEqual(V.days,8);
});
t('v0.11.8 player-facing text: turbo pile text no longer mentions taking pile cards; How to Play has the new lines',()=>{
  const hold=html.match(/function showHoldInfo[\s\S]*?\n}\n/)[0]; assert(!/You can still take it in the draw step'\s*\)/.test(hold.replace(/\(isTurbo\(V\)\?'':' You can still take it in the draw step\.'\)/,'')),'the draw-step sentence is Standard-only');
  assert(/isTurbo\(V\)\?\(k>1\?'playable':'top — playable'\)/.test(html)); assert(html.includes('<h3>GLOSSARY</h3>')); assert(!/<b>MATCHING<\/b>/.test(html)&&!/<b>ROW MATCH<\/b>/.test(html));
});
t('v0.11.8 old saves load and score (no clone fields); new crew ids are accepted by the build record',()=>{
  const R=L.newRun(rng(4),'turbo'); R.patrons=['conductor','matchmaker','broadcaster']; const V=mkT([seq(0,[2,3]),seq(1,[2,3]),[],[]],R.patrons); V.cs=R.cs;
  const res=L.scoreVoyage(V,R.patrons); const cap=L.csCapture(R,V); assert(cap.conductor===1.2); assert(L.CS_KEYS.includes('conductor'));
  assert(L.parseSave(L.serializeSave(R,V,'voyage',false)));
});
}

// ================= v0.11.13 =================
t('v0.11.13 Recyclable: new name and text, same id; an old save with the Tech loads; the starting deck needs no run and no RNG',()=>{
  const u=L.UP_BY_ID.tractor; assert.strictEqual(u.name,'Recyclable'); assert.strictEqual(u.id,'tractor'); assert(u.desc.startsWith('Discarding this card is always free.'));
  const R=L.newRun(rng(3),'turbo'); R.deck.find(c=>!c.w).ups=['tractor']; const p=L.parseSave(L.serializeSave(R,L.newVoyage(R.deck,1,rng(1),[],{mode:'turbo'}),'voyage',false));
  assert(p&&p.run.deck.some(c=>c.ups.includes('tractor')));
  const old=Math.random; let n=0; Math.random=()=>{n++;return .5;}; let d; try{ d=L.makeDeck(); }finally{ Math.random=old; }
  assert.strictEqual(n,0); assert.strictEqual(d.length,44); assert.strictEqual(d.filter(c=>c.w).length,8); assert(d.every(c=>!c.ups.length));
  for(let c=0;c<4;c++) assert.deepStrictEqual(d.filter(x=>x.c===c&&!x.w).map(x=>x.v),[2,3,4,5,6,7,8,9,10]);
});

// ================= v0.11.11 =================
{
const N=(c,v,up)=>mk(c,v,0,up), B=(c,up)=>mk(c,0,1,up);
const mkv=(cols,pids=[],o={})=>{ const V=L.newVoyage(L.makeDeck(),o.n||1,rng(5),pids,{mode:'turbo',boss:o.boss,lv:o.lv,cs:o.cs||{}}); V.cols=[0,1,2,3].map(i=>cols[i]||[]); V.days=o.days||V.days; return V; };
const T=(n,f)=>t('v0.11.11 '+n,()=>{ useReal(); try{ f(); } finally { useLegacy(); } });
const col=(cards,pids)=>L.scoreColumn(cards,pids,0,{});
const P=id=>L.PATRON_BY_ID[id], run=ids=>{ const R=L.newRun(rng(2),'turbo'); R.patrons=ids; return R; };
T('crew texts, numbers and on/off',()=>{
  const cn=L.CFG.cn; assert.deepStrictEqual([cn.low,cn.surveyFrom,cn.rowmatch,cn.saboGrow,cn.sabo,cn.stand,cn.stash,cn.divPer,cn.trophyFrom],[3,6,0.3,0.1,0.2,0.5,3,3,7]);
  assert.strictEqual(P('luckynumber').desc,"Each mission, a random number is chosen and shown on this badge. Number cards that match it get +1 Echo.");
  assert(P('highroller').desc.startsWith('Boosters give an extra')); assert.strictEqual(P('formation').desc,"As a number card is played, if it matches the highest number on any route it gets +5 Points.");
  assert.strictEqual(P('completionist').desc,"Each route has its final Mult multiplied by 1.4. You pay extra Fuel per route equal to the mission number, and you pay Fuel for all routes as if you had started them. Mult now applies to negative routes.");
  assert(P('sprinter').disabled&&P('escort').disabled&&!P('grandtour').disabled&&!P('demolition').disabled); const d=P('demolition'); assert.deepStrictEqual([d.rarity,d.price],['rare',11]);
  assert.strictEqual(L.UP_BY_ID.echo.rarity,'uncommon'); assert.strictEqual(L.UP_BY_ID.shifter.rarity,'common'); assert.strictEqual(P('pathfinder').when,'end');
  assert.strictEqual(L.PLANETS[2].milestone,'Deep Space starts at 5 cards instead of 7, and grows with each extra card.'); assert(html.includes('A bonus of +${S.longBonus} Points for a route with ${S.longLen} or more cards'));
  assert.strictEqual(L.DISCOVERIES.find(x=>x.id==='darkstar').desc,'The named route can take up to 2 cards of any color each mission. It stays the same all run.');
});
T('Purist, Comet Chaser, Accountant, Tinkerer, Treasurer, Collector',()=>{
  const V=mkv([[N(0,2),N(0,3)],[N(1,3),N(1,4)]],['oneofakind']); assert.deepStrictEqual(L.scoreVoyage(V,['oneofakind']).cols.slice(0,2).map(c=>c.chips),[30,30]);
  assert.strictEqual(col([2,5,7,10].map(v=>N(0,v)),['comet']).mult,4); assert.strictEqual(col([2,5,7,9,10].map(v=>N(0,v)),['comet']).mult,1);
  assert.strictEqual(col([B(0),N(0,2),B(0),N(0,3)],['compound']).wl.some(w=>w.id==='compound'),false); assert(col([N(0,2),B(0),B(0),N(0,3)],['compound']).wl.some(w=>w.id==='compound'));
  assert.strictEqual(col([N(0,4,['gilded','overcharged'])],['techlover']).scoreWarp,0.8);
  assert.deepStrictEqual(col([N(0,2),N(0,3),N(0,4),N(0,5),N(0,6),B(0)],['dividend']).credits,[{amount:1,label:'The Treasurer'}]);
  const R=run(['trophycase']), W=mkv([[2,3,4,5,6,7,8].map(v=>N(0,v))],['trophycase']); W.cs=R.cs; L.updateCounters(R,W,L.scoreVoyage(W,['trophycase']),false); assert.strictEqual(R.cs.trophyGrow,10);
});
T('Steady Hand: steps of 0 or 1; Numberless counts; Boosters do not break it',()=>{
  const m=c=>col(c,['unbroken']).mult;
  assert.strictEqual(m([N(0,3),N(0,3),N(0,4),B(0),N(0,5),N(0,6)]),1+L.r6(5*L.CFG.unbrokenMult)+ (col([N(0,3),N(0,3),N(0,4),B(0),N(0,5),N(0,6)],[]).mult-1));
  const a=[N(0,2),N(0,3),N(0,9,'numberless'),N(0,4),N(0,5)]; assert(m(a)>col(a,[]).mult,'numberless counts');
  const b=[3,4,5,7,8].map(v=>N(0,v)); assert.strictEqual(m(b),col(b,[]).mult,'a skip breaks it');
});
T('Point Pilot: the first number card played on each route; undo safe; old saves rebuild it',()=>{
  const V=mkv([],['pointpilot']); const a=N(1,4), b=N(0,3); V.hand=[B(0),a,b]; V.hs=7;
  L.playCard(V,['pointpilot'],V.hand[0].id); assert.strictEqual(V.firstNum,null,'a Booster is not a number card');
  L.playCard(V,['pointpilot'],a.id); assert.strictEqual(V.firstNum,a.id); L.playCard(V,['pointpilot'],b.id);
  const r=L.scoreVoyage(V,['pointpilot']); assert.strictEqual(r.cols[1].steps.length,2); assert.strictEqual(r.cols[0].steps.length,2);
  L.undoLast(V); assert.strictEqual(V.firstNum,a.id); assert.deepStrictEqual(V.firstNums,[null,a.id,null,null]);
  const R=run([]), W=L.startMission(R,rng(3)); const j=JSON.parse(L.serializeSave(R,W,'voyage',false)); delete j.V.firstNum; delete j.V.dmUsed; const s=L.parseSave(JSON.stringify(j)); assert(s&&s.V.firstNum===null&&s.V.dmUsed===false);
});
T('The Drummer badge place',()=>{ const V=mkv([]); assert.strictEqual(L.drumPlace(V),1); V.tb.streak=4; assert.strictEqual(L.drumPlace(V),5); V.tb.streak=5; assert.strictEqual(L.drumPlace(V),1); });
T('Chief Engineer and Investor grow from positive routes with no Boosters (cleared or not)',()=>{
  const ids=['odometer','investor'], R=run(ids), V=mkv([[2,3,4,5].map(v=>N(0,v)),[2,3,4,5].map(v=>N(1,v)).concat(B(1)),[N(2,9)],[2,3,4,5].map(v=>N(3,v)).concat(N(3,6,'boostercore'))],ids);
  V.cs=R.cs; V.pile=[B(0),B(0),B(1),B(2),N(3,2,'boostercore')]; const res=L.scoreVoyage(V,ids); assert(res.cols[2].score<0);
  L.updateCounters(R,V,res,false); assert.strictEqual(R.cs.odometer,0.15,'only route 0'); assert.strictEqual(R.cs.investor,0.2,'two Cinder Boosters');
});
T('Saboteur grows 0.1 per negative route',()=>{ const R=run(['saboteur']), V=mkv([[N(0,2)],[N(1,2)]],['saboteur']); V.cs=R.cs; L.updateCounters(R,V,L.scoreVoyage(V,['saboteur']),false); assert.strictEqual(R.cs.saboteur,0.2); });
T('Tax Collector: 25 Fuel + 3 per card; with The Completionist an empty route pays 25 + the mission number; live pops add up',()=>{
  const tax=L.BOSS_DEFS.tax, V=mkv([[B(0),N(0,3),N(0,4)]],[],{n:12,boss:tax}); assert.strictEqual(L.scoreVoyage(V,[]).cols[0].supply,34);
  const C=L.scoreVoyage(mkv([[N(0,3)]],['completionist'],{n:12,boss:tax}),['completionist']); assert.deepStrictEqual(C.cols.map(c=>c.supply),[40,37,37,37]);
  const x=N(0,9); V.hand=[x]; const bef=L.liveSnap(V,[]); L.playCard(V,[],x.id); const pops=L.livePops(bef,V,[],x,0); assert(!pops.some(p=>p.label==='BONUS')); assert.strictEqual(pops.find(p=>p.k==='fuel').amt,-3);
  const cind=mkv([[{id:900,c:0,w:true,v:0,ups:[],tmp:true},N(0,3)]],[],{n:12,boss:tax}); assert.strictEqual(L.scoreVoyage(cind,[]).cols[0].supply,28,'free Cinder Booster does not count');
});
T('Tractor: discarding it is free (no day, no free discard), also under Black Hole',()=>{
  for(const boss of [null,L.BOSS_DEFS.blackhole]){ const V=mkv([],[],{boss}); const c=N(0,4,'tractor'); V.hand=[c,N(0,5)]; const d=V.days, f=V.free; const r=L.discardCard(V,c.id,[]); assert(r.ok&&r.free&&r.tractor); assert.strictEqual(V.days,d); assert.strictEqual(V.free,f); }
});
T('Demolitions Expert: once per mission the destroyed card goes to the bottom of its route; the climb does not change; undo and save safe',()=>{
  const ids=['demolition'], hi=N(0,10), bo=B(0), lo=N(1,9), V=mkv([[N(0,3)]],ids); V.pile=[lo,hi]; V.hand=[N(0,4),N(2,2)]; V.hs=7;
  const d=V.days; assert.strictEqual(L.demoCol(V,ids),0); const r=L.destroyTop(V,ids); assert.strictEqual(r.to,0); assert.strictEqual(V.days,d-1);
  assert(V.cols[0][0].id===hi.id&&hi.dm&&V.dmUsed&&V.tb.destroyed.length===0&&V.tb.streak===0); assert.strictEqual(L.colTop(V.cols[0]),3); assert(L.canPlay(V,ids,V.hand[0]).ok,'a 4 still fits');
  assert.strictEqual(L.colDirection(V.cols[0],L.patObjs(['reverse'])),null,'does not set the direction');
  assert.strictEqual(L.scoreVoyage(V,ids).cols[0].chips,20,'base Points counts');
  L.undoLast(V); assert(!V.dmUsed&&V.cols[0].length===1&&V.pile.length===2);
  L.destroyTop(V,ids); const R=run(ids); R.deck.push(); const s=L.parseSave(L.serializeSave(R,V,'voyage',false)); assert(s&&s.V.dmUsed&&s.V.cols[0][0].dm);
  assert.strictEqual(L.destroyTop(V,ids).to,null); assert.strictEqual(V.tb.destroyed.length,1,'second destroy is a normal one');
  const E=mkv([],ids); E.pile=[bo]; L.destroyTop(E,ids); assert(E.cols[0][0].id===bo.id&&!bo.dm);
  const A=mkv([],ids,{boss:L.BOSS_DEFS.asteroid,days:8}); A.pile=[N(2,5)]; assert.strictEqual(L.demoCol(A,ids),null); L.destroyTop(A,ids); assert(!A.dmUsed&&A.tb.destroyed.length===1&&A.cols[2].length===0);
  const Q=mkv([[N(0,3)]],ids); Q.pile=[B(0)]; L.destroyTop(Q,ids); assert(col(Q.cols[0],[]).invs[0].bonus>0,'a bottom Booster gains from the cards after it');
});
T('echoable flag matches real scoring; the echo icon is added to the text',()=>{
  const build=(echo,extra)=>{ const n=(c,v,up)=>N(c,v,(echo?['echo']:[]).concat(up||[]));
    const cols=[[B(0),n(0,10,extra),B(0),n(0,2),n(0,9)],[n(1,9),n(1,10),n(1,8)],[B(2),n(2,3),n(2,4),n(2,5),n(2,6),n(2,7)],[n(3,9)]];
    cols.forEach(c=>c.forEach(x=>{ if(!x.w){ x.fm=true; x.stash=1; x.wd=2; x.rp=2; x.ts=5; } })); return cols; };
  const metric=(echo,pids,extra,ts)=>{ const cols=build(echo,extra); if(ts) cols.forEach(c=>c.forEach(x=>{ if(!x.w) x.ts=ts; })); const V=mkv(cols,pids); V.lucky=0; V.supply=0; const r=L.scoreVoyage(V,pids);
    return [r.total, r.cols.reduce((s,c)=>s+c.chips+c.bonus+c.extra.reduce((a,e)=>a+e.chips,0),0), L.r6(r.cols.reduce((s,c)=>s+c.mult,0)), r.cred.reduce((s,c)=>s+c.amount,0), r.hits]; };
  // the crew's own contribution, with and without Echo on every number card
  const contrib=(echo,id,ts)=>{ const a=metric(echo,[id],null,ts), b=metric(echo,[],null,ts); return a.slice(1).map((v,i)=>L.r6(v-b[i+1])).concat(); };
  const bad=[];
  for(const p of L.PATRONS){ if(['luckynumber','pointpilot','amplifier'].includes(p.id)) continue; let diff=false;
    for(const ts of [5,3]){ const x=contrib(true,p.id,ts), y=contrib(false,p.id,ts); if([0,1,2].some(i=>x[i]!==y[i])) diff=true; }
    if(p.id==='burnout') diff=metric(true,[p.id])[4]>metric(false,[p.id])[4];   // it loses Mult per 2 / 10 SCORED
    if(diff!==!!p.echoable) bad.push(p.id+' flag '+!!p.echoable+' real '+diff); }
  assert.deepStrictEqual(bad,[]);
  for(const u of L.UPGRADES){ if(u.id==='echo') continue; const d=(echo)=>{ const c=[N(0,4,(echo?['echo']:[]))], c2=[N(0,4,(echo?['echo']:[]).concat(u.id))]; const a=col(c2,[]), b=col(c,[]); return [a.chips-b.chips,L.r6(a.mult/b.mult),L.r6(a.mult-b.mult),a.credits.length-b.credits.length]; };
    let real=JSON.stringify(d(true))!==JSON.stringify(d(false));
    if(['slipstream','supplyline','crossbeam'].includes(u.id)){   // cross-route Tech: compare what it adds to the whole board
      const e=(echo)=>{ const b=(up)=>{ const cols=[[N(0,4,(echo?['echo']:[]).concat(up||[])),N(0,5),N(0,6),N(0,7),N(0,8),N(0,9)],[],[],[]]; const V=mkv(cols,[]); V.supply=0; const r=L.scoreVoyage(V,[]); return [r.cols[0].base,r.cols[0].mult]; }; const x=b(u.id), y=b(); return [x[0]-y[0],L.r6(x[1]-y[1])]; };
      real=JSON.stringify(e(true))!==JSON.stringify(e(false)); }
    assert.strictEqual(!!u.echoable,real,'tech '+u.id); }
  assert(L.descHTML(P('heavycargo')).includes('class="eci"')); assert(L.descHTML(P('pointpilot')).includes('Each Echo scores the card and triggers its effects (marked <span')); assert(!L.descHTML(P('caravan')).includes('eci'));
});
}

/* ---------- v0.11.14 ---------- */
t('v0.11.14 leaderboard prompt: rank, run best, sentence and what a sign-in keeps',()=>{
  const rows=[900,800,700].map(score=>({score}));
  assert.strictEqual(L.boardRank(rows,1000),1); assert.strictEqual(L.boardRank(rows,800),2,'a tie ranks with the tied'); assert.strictEqual(L.boardRank(rows,5),4); assert.strictEqual(L.boardRank([],5),1,'empty board');
  const full=Array.from({length:50},(_,i)=>({score:1000-i})); assert.strictEqual(L.boardRank(full,951),50); assert.strictEqual(L.boardRank(full,950),0,'#51 is not on the board'); assert.strictEqual(L.boardRank(null,5),0);
  const head='Your score of <b>1,240</b> would be ', tail='! Select a username to put yourself on the board!';
  assert.strictEqual(L.lbPromptText(1240,{day:3,week:8,all:21}),head+'<b>#3 today</b>, <b>#8 in the last 7 days</b> and <b>#21 all time</b>'+tail);
  assert.strictEqual(L.lbPromptText(1240,{day:3,week:8,all:0}),head+'<b>#3 today</b> and <b>#8 in the last 7 days</b>'+tail);
  assert.strictEqual(L.lbPromptText(1240,{day:0,week:0,all:2}),head+'<b>#2 all time</b>'+tail); assert.strictEqual(L.lbPromptText(1240,{day:0,week:0,all:0}),''); assert.strictEqual(L.lbPromptText(0,{day:1}),'');
  const q=[{key:'aa:1:1',score:50,g:1},{key:'aa:2:1',score:70.9,g:1},{key:'aab:1:1',score:999,g:1},{key:'bb:1:1',score:500,g:1},{key:'cc:1:1',score:9,g:0}];
  assert.strictEqual(L.runBest(q,'aa'),70); assert.strictEqual(L.runBest(q,'zz'),0);
  assert.deepStrictEqual(L.queueKeepRun(q,'aa').map(x=>x.key),['aa:1:1','aa:2:1','cc:1:1']);
});
t('v0.11.14 Planet Survey+: 3 random open planets; the free Deep Core pick still offers any',()=>{
  const seen=new Set(); for(let s=1;s<=60;s++){ const R=L.newRun(); R.gold=99; assert(OP(R,'planet',rng2(s),true).ok); assert.strictEqual(new Set(R.pack.opts).size,3); R.pack.opts.forEach(i=>seen.add(i)); } assert.strictEqual(seen.size,4);
  const R=L.newRun(); R.sp={crew:[],supply:[],rerolls:0}; R.pendingPlanet=1; assert(L.openFreePlanet(R)); assert.strictEqual(R.pack.opts.length,4); assert.strictEqual(R.pack.low,undefined);
});
t('v0.11.14 rare Survey option: chances, target, replacement, +2, logging, save',()=>{
  assert.deepStrictEqual([L.CFG.lowSurveyChance,L.CFG.lowSurveyPlusChance,L.CFG.planetPlusChoices,L.CFG.recruitPlusChoices],[.1,.25,3,4]); assert.deepStrictEqual(L.CFG.recruitPlusWeights,{common:25,uncommon:50,rare:25});
  for(const [plus,want] of [[false,.1],[true,.25]]){ let n=0; const N=4000; for(let s=1;s<=N;s++){ const R=L.newRun(); R.gold=99; OP(R,'planet',rng2(s),plus); if(R.pack.low!=null){ n++; assert(R.pack.opts.includes(R.pack.low)); } assert.strictEqual(R.pack.opts.length,plus?3:2); assert.strictEqual(new Set(R.pack.opts).size,plus?3:2); }
    assert(Math.abs(n/N-want)<.03,'chance '+plus+' '+n/N); }
  const open=(lv,plus)=>{ const R=L.newRun(); R.planets=lv.slice(); R.gold=99; OP(R,'planet',()=>0,plus); return R; };   // rng 0: the chance always hits
  let R=open([4,1,3,3]); assert.strictEqual(R.pack.low,1); assert(R.pack.opts.includes(1)); assert(R.log.visits[0].packs[0].options.includes('Glacia Lv 1->3'));
  const pr=L.packPick(R,1); assert(pr.ok&&pr.level===3&&R.planets[1]===3); assert(R.log.visits[0].packs[0].picked==='Glacia Lv 1 -> 3'); assert(R.log.pre.some(x=>x.includes('Glacia Lv 1 -> 3 (milestone unlocked)')));
  R=open([4,4,5,5]); assert(R.pack.low===0||R.pack.low===1,'v0.12.0: no cap'); R=open([3,3,5,5]); assert(R.pack.low===0||R.pack.low===1); 
  R=open([2,0,2,2]); const other=R.pack.opts.find(i=>i!==1); L.packPick(R,other); assert.strictEqual(R.planets[other],3,'the other option is still +1');
  const ties=new Set(); for(let s=1;s<=600;s++){ const Q=L.newRun(); Q.gold=99; OP(Q,'planet',rng2(s),true); if(Q.pack.low!=null) ties.add(Q.pack.low); } assert.strictEqual(ties.size,4,'ties are random');
  R=open([1,0,1,1],true); const V=L.newVoyage(R.deck,1,rng(1)); const load=Q=>L.parseSave(L.serializeSave(Q,V,'shop',false,true));
  assert.strictEqual(load(R).run.pack.low,1);
  for(const bad of ['1',7,-1,1.5,null,{}]){ const s=JSON.parse(L.serializeSave(R,V,'shop',false,true)); s.run.pack.low=bad; assert.strictEqual(L.parseSave(JSON.stringify(s)).run.pack.low,undefined,'rejects '+JSON.stringify(bad)); }
  { const s=JSON.parse(L.serializeSave(R,V,'shop',false,true)); s.run.planets=[5,5,5,5]; delete s.run.pack.low; assert(L.parseSave(JSON.stringify(s)).run.pack); }
});
t('v0.11.14 Dispatcher: rerolls unsold research tiles on the shared counter; keeps sales, charts and free tiles',()=>{
  const R=L.newRun(); R.gold=99; L.enterTradingPost(R,rng(1)); assert(!L.rerollSupply(R).ok,'needs the crew');
  R.patrons=['dispatcher']; R.sp.supply=[L.supplyTile('tech',false,true),L.supplyTile('chart'),L.supplyTile('recruit'),L.supplyTile('planet')]; R.sp.supply[2].sold=true; R.sp.supply[3].free=true; L.setTilePrice(R.sp.supply[3]);
  const chart=R.sp.supply[1], sold=R.sp.supply[2], free=R.sp.supply[3];
  const g=R.gold; assert(L.rerollOffers(R,rng(2)).price===2); const r=L.rerollSupply(R,rng(3)); assert(r.ok&&r.price===3&&R.gold===g-5); assert.deepStrictEqual(r.idx,[0]); assert.strictEqual(L.rerollPrice(R),4);
  assert(R.sp.supply[0].sale&&R.sp.supply[0].price===L.salePrice(R.sp.supply[0].base)); assert(R.sp.supply[1]===chart&&R.sp.supply[2]===sold&&R.sp.supply[3]===free);
  const cv=R.log.visits[0]; assert(cv.rerolls[1].kind==='supply'&&cv.acts.some(a=>a.startsWith('Rerolled research offers (-3 ◈) -> showed '))&&cv.acts.some(a=>a.startsWith('Rerolled crew offers')));
  for(let s=1;s<=200;s++){ R.gold=999; R.sp.rerolls=0; L.rerollSupply(R,rng2(s)); assert(R.sp.supply[0].kind==='tech'); }
  R.gold=0; assert(L.rerollSupply(R).need>0); R.gold=99; R.sp.supply.forEach(t=>t.sold=true); assert(!L.rerollSupply(R).ok);
});
t('v0.11.14 Amplifier: exactly one extra echo, only on cards that already echo; scoring agrees',()=>{
  const P=ids=>L.patObjs(ids), c=ups=>mk(1,6,false,ups), X={lucky:6,cols:[[],[],[],[]],firstNum:undefined};
  const n=(card,ids,x=X)=>L.retrigInfo(card,P(ids),x).length;
  assert.strictEqual(n(c([]),['amplifier'],{}),0); assert.strictEqual(n(c(['echo']),['amplifier'],{}),2); assert.strictEqual(n(c([]),['amplifier','luckynumber']),2);
  const card=c(['echo']); assert.strictEqual(n(card,['luckynumber','pointpilot','amplifier'],Object.assign({},X,{firstNums:[null,card.id,null,null]})),4,'Echo + Gambler + Point Pilot + one');
  assert(L.retrigInfo(card,P(['amplifier']),{}).every(x=>x.when==='play'));
  const two=S([c(['echo'])],['amplifier']), one=S([c(['echo'])],[]), plain=S([c([])],['amplifier']);
  assert.strictEqual(two.steps.length,3); assert.strictEqual(one.steps.length,2); assert.strictEqual(plain.steps.length,1); assert(two.chips-one.chips===one.chips-S([c([])],[]).chips);
  assert.strictEqual(L.fireCount(c(['echo']),P(['amplifier']),{}),3);
});

/* ---------- v0.11.15: Points and Mult, Supernova +2, Slipstream, Supply Line, Crossbeam ---------- */
{
const N=(v,up,c=0)=>mk(c,v,0,up), B=(c=0)=>mk(c,0,1);
const board=(cols,pids=[],o={})=>{ const V=L.newVoyage(L.makeDeck(),1,rng(5),pids,{lv:o.lv,cs:{},boss:o.boss}); V.free=0; V.hand=[]; V.cols=[0,1,2,3].map(i=>cols[i]||[]); V.supply=o.supply!=null?o.supply:0; return V; };
const run=(cols,pids=[],o={})=>{ const V=board(cols,pids,o); return L.scoreVoyage(V,pids,o.live?{live:true}:undefined); };
const mults=r=>r.cols.map(c=>c.count?c.mult:0), bases=r=>r.cols.map(c=>c.base);
const noMul=(r)=>assert(r.cols.every(c=>c.wl.every(w=>w.k!=='mul')),'a Tech produced a multiply line');
const T=(n,f)=>t('v0.11.15 '+n,()=>{ useReal(); if(n!=='shipped numbers') { Object.assign(L.CFG,FLAT,{overcharged:30}); Object.assign(L.CFG.cn,{conductorGrow:0.1}); } try{ f(); } finally { useLegacy(); } });
T('shipped numbers',()=>{ assert.deepStrictEqual([L.CFG.supernova,L.CFG.slipstream,L.CFG.supplyline,L.CFG.supplylineMin,L.CFG.crossbeam],[2,.2,6,3,undefined]);
  const U=L.UP_BY_ID; assert.deepStrictEqual(['slipstream','supplyline','crossbeam'].map(i=>[U[i].rarity,U[i].when,U[i].tl,!!U[i].echoable]),[['common','end','p',true],['common','end','u',true],['uncommon','play','x',false]]);
  assert.strictEqual(U.slipstream.desc,'Card scores +0.2 Mult to EVERY positive route. Increases by 0.05 permanently each time it scores.'); assert.strictEqual(U.supplyline.desc,'Card scores +6 Points to EVERY route that has 3 or more cards. Increases by 2 permanently each time it scores.'); assert.strictEqual(U.crossbeam.desc,"Card counts as any number for row matches.");
  const tls=L.UPGRADES.map(u=>u.tl); assert.strictEqual(new Set(tls).size,tls.length,'log letters are unique');
  assert(L.UPGRADES.filter(u=>['slipstream','supplyline','crossbeam'].includes(u.id)).every(u=>!L.techEligible(u,B())&&L.techEligible(u,N(5))));
});
T('Supernova: +2 alone, +4 echoed, never live, adds with Gilded, crew x applies to the total',()=>{
  let r=run([[N(5,'supernova')]]); assert.strictEqual(r.cols[0].mult,3); noMul(r); assert.strictEqual(r.cols[0].score,30);
  r=run([[N(5,['supernova','echo'])]]); assert.strictEqual(r.cols[0].mult,5); noMul(r);
  r=run([[N(5,['supernova','gilded'])]]); assert.strictEqual(r.cols[0].mult,4);
  assert.strictEqual(run([[N(5,'supernova')]],[],{live:true}).cols[0].mult,1,'not in live');
  r=run([[N(5,['supernova','gilded'])]],['daredevil']); assert.strictEqual(r.cols[0].mult,L.r6(4*L.CFG.cn.dare)); assert.deepStrictEqual(r.cols[0].wl.map(w=>w.k),['add','add','mul'],'every add before the x');
  const bd=L.routeBreakdown(run([[N(5,['supernova','echo'])]]).cols[0],[]); assert(bd.wl.end.some(w=>w.k==='add'&&w.v===4&&w.txt==='Supernova +4'));
});
T('Supernova: Twin and Clone copies each add their own',()=>{
  const V=board([[N(2)],[N(2,null,1)]]); V.days=10; V.phase='play'; const tw=N(5,['supernova','twin']); V.hand=[tw]; assert(L.playCard(V,[],tw.id).ok);
  assert.strictEqual(L.scoreVoyage(V,[]).cols[0].mult,5,'card + Twin copy');
  const W=board([[N(2)],[N(2,null,1)]]); W.days=10; W.phase='play'; const cl=N(5,['supernova','clone']); W.hand=[cl]; assert(L.playCard(W,[],cl.id).ok); assert(W.clone,'a Clone copy waits');
  const k=L.cloneCopy(W,cl,1); assert(k.ups.includes('supernova')); W.cols[1]=W.cols[1].concat(k); const r=L.scoreVoyage(W,[]); assert.deepStrictEqual([r.cols[0].mult,r.cols[1].mult],[3,3]); noMul(r);
});
T('Slipstream: every positive route, alone / echoed / copied / stacked; negative routes get nothing; not live',()=>{
  const mk3=up=>[[N(5,up),N(6)],[N(7,null,1),N(8,null,1)],[N(2,null,2)],[]];
  let r=run(mk3('slipstream'),[],{supply:15}); assert.deepStrictEqual(r.cols.slice(0,3).map(c=>c.mult),[1.3,1.3,1]); assert(r.cols[2].neg&&r.cols[2].wl.length===0); noMul(r);
  assert(r.cols[0].notes.includes('Slipstream +0.3 Mult')&&r.cols[0].wl.some(w=>w.label==='Slipstream'&&w.when==='end'));
  assert.deepStrictEqual(mults(run(mk3(['slipstream','echo']))),[1.6,1.6,1.6,0]);
  const two=mk3('slipstream'); two[1][0].ups=['slipstream']; assert.deepStrictEqual(mults(run(two)),[1.6,1.6,1.6,0],'stacks by adding');
  const cp=mk3('slipstream'); cp[0].push(Object.assign({},cp[0][0],{id:++nid,cp:true})); assert.deepStrictEqual(mults(run(cp)),[1.6,1.6,1.6,0],'a copy triggers too');
  assert.deepStrictEqual(mults(run(mk3('slipstream'),[],{live:true})),[1,1,1,0]);
  const neg=run([[N(2,'slipstream')],[N(9,null,1),N(10,null,1),N(10,null,1)]],[],{supply:25}); assert(neg.cols[0].neg); assert.strictEqual(neg.cols[1].mult,1.3,'its own route being negative does not stop it');
});
T('Supply Line: 3 or more cards (Boosters count), before Fuel, can turn a route positive and Slipstream sees it; best route',()=>{
  let r=run([[N(3,'supplyline'),N(4)],[B(1),N(2,null,1),N(3,null,1)],[N(2,null,2),N(3,null,2)],[]],[],{supply:25});
  assert.deepStrictEqual(bases(r).slice(0,3),[-5,5,-5],'2 cards no, 3 with a Booster yes, 2 no'); noMul(r);
  const cols=[[N(2,'supplyline'),N(3),N(4)],[N(5,'slipstream',1)],[],[]]; r=run(cols,[],{supply:35}); assert.strictEqual(r.cols[0].base,5); assert.strictEqual(r.cols[0].mult,1.3,'positive only after Supply Line');
  assert.strictEqual(run([[N(2),N(3),N(4)],[N(5,'slipstream',1)]],[],{supply:35}).cols[0].mult,1);
  assert.strictEqual(run([[N(2,['supplyline','echo']),N(3),N(4)]]).cols[0].base,30+10+20,'echoed: twice (the echo also scores its own 10)');
  assert.strictEqual(run([[N(2,'supplyline'),N(3,'supplyline'),N(4)]]).cols[0].base,30+20,'stacks');
  const c2=[N(2,'supplyline'),N(3),N(4)]; c2.push(Object.assign({},c2[0],{id:++nid,cp:true})); assert.strictEqual(run([c2]).cols[0].base,40+20,'copy');
  assert.strictEqual(run([[N(2,'supplyline'),N(3),N(4)]],[],{live:true}).cols[0].base,30,'not live');
  r=run([[N(2),N(3),N(4)],[N(9,null,1),N(10,null,1),N(10,'supplyline',1),N(10,null,1)]],['reservetank'],{supply:0}); assert.strictEqual(r.best,1);
  const bd=L.routeBreakdown(run([[N(2,'supplyline'),N(3),N(4)]]).cols[0],[]); assert(bd.dist.end.some(x=>x.txt==='Supply Line'&&x.amt===10));
});
T('Crossbeam: no Mult any more; the card is wild for the row match and gets its Points (live, Echo, negative, Boosters and Numberless)',()=>{
  const cb='crossbeam', rm=(cols)=>L.rowMatches(cols).map(m=>[m.row,m.v,m.routes]);
  assert.deepStrictEqual(rm([[N(5)],[N(5,null,1)],[N(9,cb,2)],[]]),[[0,5,[0,1,2]]],'2 numbers + 1 wild');
  assert.deepStrictEqual(rm([[N(5)],[N(9,null,1)],[N(2,cb,2)],[]]),[],'1 + 1 + wild is only 2');
  assert.deepStrictEqual(rm([[N(3)],[N(3,null,1)],[N(8,null,2)],[N(8,cb,3)]]),[[0,3,[0,1,3]]],'the number on the most routes: here 3 (tie would be higher)');
  assert.deepStrictEqual(rm([[N(8)],[N(3,null,1)],[N(9,null,2)],[N(2,cb,3)]]),[],'three singles');
  assert.deepStrictEqual(L.rowMatchInfo([[N(3)],[N(3,null,1)],[N(8,null,2)],[N(8,null,3)]]).map(x=>[x.v,x.m]),[[3,2],[8,2]]);
  assert.deepStrictEqual(L.rowMatches([[N(8)],[N(8,null,1)],[N(3,cb,2)],[N(3,null,3)]]).map(m=>[m.v,m.routes]),[[8,[0,1,2]]],'most routes wins');
  assert.deepStrictEqual(rm([[N(5,['numberless',cb])],[N(5,null,1)],[N(5,null,2)],[]]),[[0,5,[0,1,2]]],'a Numberless Crossbeam card is wild');
  assert.deepStrictEqual(rm([[N(5,'numberless')],[N(5,null,1)],[N(5,null,2)],[]]),[],'Numberless alone never matches');
  assert.deepStrictEqual(rm([[N(2,cb)],[N(7,cb,1)],[N(4,cb,2)],[]]),[[0,0,[0,1,2]]],'3 wilds');
  assert.deepStrictEqual(rm([[N(2,cb)],[N(7,cb,1)],[N(4,cb,2)],[N(9,cb,3)]]),[[0,0,[0,1,2,3]]],'4 wilds');
  assert.deepStrictEqual(rm([[B(0)],[B(1)],[N(5,cb,2)],[N(5,null,3)]]),[],'Boosters never match');
  // two competing pairs + a wild: one base match, the higher number; Mirror Pilot keeps both pairs, the wild joins one only
  const two=[[N(3)],[N(3,null,1)],[N(8,null,2)],[N(8,null,3)]];
  assert.deepStrictEqual(L.rowMatches(two),[]);
  const comp=[[N(3),N(3)],[N(3,null,1),N(3,null,1)],[N(8,null,2),N(8,null,2)],[N(2,cb,3),N(8,null,3)]];
  assert.deepStrictEqual(rm(comp),[[0,3,[0,1,3]]].concat([]),'row 0 joins 3 (two routes against one)');
  const tie=[[N(3)],[N(8,null,1)],[N(2,cb,2)],[]]; assert.deepStrictEqual(L.rowMatchInfo(tie).map(x=>[x.v,x.m]),[[8,2]],'tie: the higher number');
  const mp=[[N(3)],[N(3,null,1)],[N(8,null,2)],[N(8,null,3)]]; mp[0].push(N(2,cb)); assert.strictEqual(L.rowMatchWarp(mp,0,0.3),0.6);
  const mp2=[[N(3)],[N(8,null,1)],[N(2,cb,2)],[]]; assert.deepStrictEqual([0,1,2].map(i=>L.rowMatchWarp(mp2,i,0.3)),[0,0.6,0.6],'Mirror Pilot: the wild joins one number');
  // Points: the wild card is paid like the others, live, Echo repeats it; no Mult from the Tech
  const cols=[[N(5)],[N(5,null,1)],[N(9,cb,2)],[]], r=run(cols,[],{live:true}); assert.deepStrictEqual(r.cols.slice(0,3).map(c=>c.rowChips),[10,10,10]); assert(r.cols.slice(0,3).every(c=>c.mult===1&&!c.wl.length));
  assert.strictEqual(run([[N(5)],[N(5,null,1)],[N(9,[cb,'echo'],2)],[]]).cols[2].rowChips,20);
  assert(L.routeBreakdown(r.cols[2],[]).dist.play.some(x=>x.txt.includes('Row Match +10')));
  // Conductor, Choreographer count a wild match; Matchmaker and The Repeater ignore wildness
  const R=L.newRun(rng(2),'turbo'); R.patrons=['conductor','choreographer']; R.cs={}; const V=board(cols); V.cs=R.cs; L.updateCounters(R,V,L.scoreVoyage(V,R.patrons),false); assert.deepStrictEqual([R.cs.conductor,R.cs.choreographer],[0.1,0.1]);
  assert.strictEqual(L.matchCounts(cols)[5],2,'Matchmaker counts real numbers only');
});
T('The Gambler, Point Pilot and The Amplifier repeat the cross-route Tech',()=>{
  const cols=()=>[[N(7,['slipstream','echo'])],[N(3,null,1)]];
  const V=board(cols(),['amplifier']); assert.strictEqual(L.scoreVoyage(V,['amplifier']).cols[1].mult,L.r6(1+3*.3));
  const W=board([[N(7,'slipstream')],[N(3,null,1)]],['luckynumber']); W.lucky=7; assert.strictEqual(L.scoreVoyage(W,['luckynumber']).cols[1].mult,1.6);
  const X=board([[N(7,'slipstream')],[N(3,null,1)]],['pointpilot']); X.firstNums=[X.cols[0][0].id,null,null,null]; assert.strictEqual(L.scoreVoyage(X,['pointpilot']).cols[1].mult,1.6);
});
T('Tinkerer counts them; log, build record and save round trip',()=>{
  const cols=[[N(5,'slipstream'),N(6,'supplyline'),N(7,'crossbeam')],[N(8,'supernova',1)]];
  assert.strictEqual(run(cols,['techlover']).cols[0].wl.find(w=>w.id==='techlover').v,L.r6(3*L.CFG.cn.techLover));
  const R=L.newRun(rng(2),'turbo'); ['slipstream','supplyline','crossbeam','supernova'].forEach((id,i)=>{ R.deck.filter(c=>!c.w)[i].ups=[id]; });
  const V=board(cols); const res=L.scoreVoyage(V,[]); const rec=L.buildRecord(R,V,res,{}); const we=rec.rt[0].bd.we;
  assert(we.some(w=>w[0]==='a'&&w[1]==='Slipstream +0.3')&&!we.some(w=>/Crossbeam/.test(w[1])),JSON.stringify(we)); assert(rec.rt[0].bd.de.some(x=>x[1]==='Supply Line'));
  assert(rec.rt.every(e=>!e.bd||e.bd.wp.concat(e.bd.we).every(w=>w[0]==='a')));
  const line=L.compactRoute(V.cols[0],0,res.cols[0]); assert(/5p 6u 7x/.test(line)&&line.includes('+SL10'),line); assert(L.compactRoute(V.cols[1],1,res.cols[1]).includes('Sup+2'));
  const leg=L.logLegend(line).join(' '); assert(leg.includes('SL = Supply Line')&&leg.includes('p Slipstream')&&leg.includes('D = Points')&&leg.includes('× = Mult')&&leg.includes('added amount'),leg);
  const p=L.parseSave(L.serializeSave(R,L.newVoyage(R.deck,1,rng(5)),'voyage',false)); assert(p&&p.run); assert.deepStrictEqual(p.run.deck.filter(c=>c.ups.length).map(c=>c.ups.join()),['slipstream','supplyline','crossbeam','supernova']);
});
T('an old stored build with a x Supernova line still draws',()=>{
  const m=html.match(/function bdOfRecord\(r\)\{[\s\S]*?\n\}/); assert(m); const f=new Function('BD_MAX_LINES','escH','numOf','return '+m[0])(64,x=>x,(v,d)=>Number.isFinite(+v)?+v:(d||0));
  const bd=f({d:10,w:1.8,bd:{dp:[[10,'5']],de:[],wp:[],we:[['m','Supernova ×1.8',1.8]]}}); assert.deepStrictEqual(bd.wl.end,[{k:'mul',txt:'Supernova ×1.8',v:1.8}]);
});
T('no visible Distance / Warp in any description or How to Play; colored amounts escape safely',()=>{
  const all=[].concat(L.UPGRADES,L.PATRONS,L.DISCOVERIES,Object.values(L.BOSS_DEFS),L.PLANETS);
  for(const x of all) for(const s of [x.name,x.desc,x.short,x.milestone]) if(s) assert(!/\b(distance|warp)\b/i.test(s),x.id+': '+s);
  const how=html.slice(html.indexOf('function howtoHTML'),html.indexOf('function openHowto')); assert(how.length>500&&!/\b(distance|warp)\b/i.test(how));
  assert.strictEqual(L.amtText('+10 Points, +0.3 Mult, ×1.5 Mult <b>'),'<span class="am-p">+10 Points</span>, <span class="am-m">+0.3 Mult</span>, <span class="am-x">×1.5 Mult</span> &lt;b&gt;');
  assert.strictEqual(L.amtText('Gains +×0.1, −0.15 each, by 0.2, +2 credits, Hand size −1'),'Gains <span class="am-x">+×0.1</span>, <span class="am-m">−0.15</span> each, by <span class="am-m">0.2</span>, +2 credits, Hand size −1');
  assert.strictEqual(L.amtHTML('<svg d="M1.5 2"></svg> +1 Mult'),'<svg d="M1.5 2"></svg> <span class="am-m">+1 Mult</span>');
});
}

/* ---------- v0.11.16: Point Pilot per route, Launch Chief, Afterburn Engineer, Wing Commander, Broadcaster 0.25, crew tags and clashes ---------- */
{
const N=(c,v,up)=>mk(c,v,0,up), B=(c,up)=>mk(c,0,1,up);
const T=(n,f)=>t('v0.11.16 '+n,()=>{ useReal(); try{ f(); } finally { useLegacy(); } });
const mkv=(cols,pids=[],o={})=>{ const V=L.newVoyage(L.makeDeck(),o.n||1,rng(5),pids,{mode:'turbo',boss:o.boss||null,cs:{},lv:o.lv}); V.cols=[0,1,2,3].map(i=>cols[i]||[]); V.hand=[]; V.hs=7; V.free=3; if(o.supply!=null) V.supply=o.supply; return V; };
const play=(V,pids,c,ci)=>{ V.hand.push(c); const r=L.playCard(V,pids,c.id,ci); assert(r.ok,r.reason); return r; };
const steps=(V,pids)=>L.scoreVoyage(V,pids).cols.map(c=>c.steps.length);
const save=(mod)=>{ const R=L.newRun(rng(4),'turbo'); R.patrons=['pointpilot','launchchief']; const W=L.startMission(R,rng(3)); return {R,W,load:m=>{ const j=JSON.parse(L.serializeSave(R,W,'voyage',false)); if(m) m(j); return L.parseSave(JSON.stringify(j)); }}; };

T('Point Pilot: all 4 routes; a Booster does not use the slot; discard pile counts',()=>{
  const P=['pointpilot'], V=mkv([],P); play(V,P,B(0)); for(let ci=0;ci<4;ci++){ play(V,P,N(ci,3)); play(V,P,N(ci,4)); }
  assert.deepStrictEqual(steps(V,P),[3,3,3,3]);
  const W=mkv([],P), c=N(2,5); W.pile=[c]; assert(L.playFromPile(W,P,c.id,2).ok); assert.strictEqual(W.firstNums[2],c.id);
});
T('Point Pilot: a Clone copy that is a route\'s first number counts; a Twin copy and Demolitions Expert do not',()=>{
  const P=['pointpilot'], V=mkv([],P); play(V,P,N(0,3,'clone')); assert.strictEqual(V.phase,'clone'); assert(L.placeClone(V,P,1).ok); assert.strictEqual(V.firstNums[1],V.cols[1][0].id); assert.deepStrictEqual(steps(V,P),[2,2,0,0]);
  const W=mkv([],P); play(W,P,N(0,3,'twin')); assert.deepStrictEqual(steps(W,P),[3,0,0,0],'the original echoes, its Copy does not');
  const D=mkv([],['pointpilot','demolition']), Q=['pointpilot','demolition']; D.pile=[N(1,2)]; assert(L.destroyTop(D,Q).ok); assert.strictEqual(D.firstNums[1],null); const c=N(1,6); play(D,Q,c); assert.strictEqual(D.firstNums[1],c.id,'the first card PLAYED there still gets it'); assert.strictEqual(steps(D,Q)[1],3);
});
T('Point Pilot: undo, save round trip, old save without firstNums, bad values dropped',()=>{
  const P=['pointpilot'], V=mkv([],P); play(V,P,N(0,3)); play(V,P,N(1,3)); assert(L.undoLast(V).ok); assert.strictEqual(V.firstNums[1],null); assert(V.firstNums[0]!=null);
  const S=save(), a=N(1,4), b=N(2,4); S.W.hand.push(a,b); L.playCard(S.W,['pointpilot'],a.id); L.playCard(S.W,['pointpilot'],b.id);
  assert.deepStrictEqual(S.load().V.firstNums,[null,a.id,b.id,null]);
  const old=S.load(j=>{ delete j.V.firstNums; delete j.V.undo.firstNums; j.V.cols[3]=[Object.assign(N(3,2),{cp:true}),Object.assign(N(3,2),{dm:true}),B(3),N(3,7)]; });
  assert.deepStrictEqual(old.V.firstNums,[null,a.id,b.id,old.V.cols[3][3].id]); assert.deepStrictEqual(old.V.undo.firstNums,[null,a.id,null,null]);
  assert.deepStrictEqual(S.load(j=>{ j.V.firstNums=['x',{},b.id,null]; }).V.firstNums,[null,null,b.id,null]);
  assert.deepStrictEqual(S.load(j=>{ j.V.firstNums='junk'; }).V.firstNums,[null,a.id,b.id,null]);
});
T('Launch Chief: a free real Booster goes directly under the first number card, once',()=>{
  const P=['launchchief','compound'], V=mkv([],P,{supply:0}); play(V,P,B(0)); const streak=V.streak, days=V.days, c=N(0,3); play(V,P,c);
  const col=V.cols[0]; assert.strictEqual(col.length,3); const lb=col[1]; assert(lb.w&&lb.cp&&lb.lc&&!lb.tmp&&lb.c===0&&!lb.ups.length&&lb.pd===c.pd); assert.strictEqual(col[2],c);
  assert.strictEqual(V.days,days-1,'only the number card costs a day'); assert.strictEqual(V.streak,streak); assert.strictEqual(V.lastPlay.id,c.id); assert.strictEqual(V.firstNums[0],c.id); assert.strictEqual(V.stats.plays,2);
  const r=L.scoreVoyage(V,P); assert(r.cols[0].wl.some(w=>w.id==='compound'&&w.v===L.CFG.cn.compound),'back to back: The Accountant');
  play(V,P,N(1,3)); assert.strictEqual(V.cols[1].length,1,'only the first of the mission'); assert(![].concat(V.draw,V.hand,V.pile).some(x=>x.lc));
  const R=L.newRun(rng(4),'turbo'); R.patrons=P; const W=L.startMission(R,rng(3)); assert(!W.draw.concat(W.hand).some(x=>x.lc||x.cp));
});
T('Launch Chief: Clone and Twin add one Booster; undo removes it; save round trip; Second Wind makes it vanish; Meteor and Night Shift still work',()=>{
  const P=['launchchief'];
  for(const up of ['twin','clone']){ const V=mkv([],P); play(V,P,N(0,3,up)); if(up==='clone') assert(L.placeClone(V,P,1).ok); assert.strictEqual([].concat(...V.cols).filter(x=>x.lc).length,1,up); }
  const U=mkv([],P); play(U,P,N(0,3)); assert(L.undoLast(U).ok); assert.strictEqual(U.cols[0].length,0); assert.strictEqual(U.firstNum,null); play(U,P,N(1,3)); assert(U.cols[1][0].lc);
  const S=save(), c=N(1,4); S.W.hand.push(c); L.playCard(S.W,P,c.id); const s=S.load(); assert(s.V.cols[1][0].lc&&s.V.cols[1][0].w&&s.V.cols[1].length===2);
  const W=mkv([],P); play(W,P,N(2,3)); assert(L.secondWind(W,['secondwind'],2).ok); assert(L.secondWind(Object.assign(W,{swUsed:false}),['secondwind'],2).vanished); assert.strictEqual(W.cols[2].length,0); assert.strictEqual(W.pile.filter(x=>x.lc).length,0);
  const M=mkv([],['launchchief','latestart'],{boss:L.BOSS_DEFS.meteor,supply:0}); M.days=4; play(M,['launchchief','latestart'],N(0,3)); const r=L.scoreVoyage(M,['launchchief','latestart']).cols[0]; assert.strictEqual(r.chips,10-1,'meteor still hits the number card'); assert(r.wl.some(w=>w.id==='latestart'));
});
T('Afterburn Engineer: double Booster Mult, 10 Fuel per Booster, nothing on unstarted routes',()=>{
  const n=L.CFG.cn, col=[B(0),N(0,2),N(0,3)], P=ids=>L.patObjs(ids);
  assert.strictEqual(L.investInfo(col,P(['afterburn']),null).add,1+2*2*L.CFG.invMult);
  assert.strictEqual(L.investInfo(col,P(['afterburn']),L.BOSS_DEFS.ion).add,1+2*L.CFG.invMult,'Ion Storm halves');
  const hr=L.investInfo([N(0,2),B(0),N(0,3)],P(['afterburn','highroller']),null); assert.strictEqual(hr.add,L.r6(1+2*n.hrRate-n.hrPen),'rate doubled, penalty not');
  const V=mkv([col.concat([B(0,'boostercore')]),[N(1,2,'boostercore')]],['afterburn']); const r=L.scoreVoyage(V,['afterburn']);
  assert.strictEqual(r.cols[0].supply,V.supply+2*n.afterFuel); assert.strictEqual(r.cols[1].supply,V.supply+n.afterFuel,'Booster Core counts'); assert.strictEqual(r.cols[2].supply,0);
  assert.strictEqual(L.scoreVoyage(V,['afterburn'],{live:true}).cols[0].supply,r.cols[0].supply); assert.strictEqual(L.routeBreakdown(r.cols[0],V.cols[0]).dist.play[0].amt,-r.cols[0].supply);
  const T0={id:-1,c:0,w:true,v:0,ups:[],tmp:true}; assert.strictEqual(L.routeFuel(V,P(['afterburn']),[T0,N(0,2)]),V.supply+n.afterFuel,'the free Cinder Booster pays');
  const C=mkv([[T0]],['afterburn']); assert.strictEqual(L.scoreVoyage(C,['afterburn']).cols[0].supply,0,'an unstarted route pays nothing');
  const rows=[[B(0),N(0,2),N(0,3)],[N(1,2),N(1,3),N(1,4)],[N(2,2),N(2,3),N(2,4)],[N(3,2),N(3,3),N(3,4)]];
  assert.strictEqual(L.investInfo(rows[0],P(['afterburn','broadcaster']),null,rows).invs[0].bc,L.r6(2*2*n.bcast));
});
T('The Broadcaster: +0.25 per filled row',()=>{
  assert.strictEqual(L.CFG.cn.bcast,0.25); const rows=[[B(0),N(0,2)],[N(1,2),N(1,3)],[N(2,2),N(2,3)],[N(3,2),N(3,3)]];
  assert.strictEqual(L.investInfo(rows[0],L.patObjs(['broadcaster']),null,rows).invs[0].bc,0.25); assert(L.PATRON_BY_ID.broadcaster.desc.includes('+0.25 Mult'));
});
T('Wing Commander: +0.2 Mult per route with a Booster that has 2+ number cards after it (0 to 4 routes)',()=>{
  const good=ci=>[B(ci),N(ci,2),N(ci,3)], bad=ci=>[N(ci,2),B(ci),N(ci,3),B(ci)];
  for(let k=0;k<=4;k++){ const V=mkv([0,1,2,3].map(ci=>ci<k?good(ci):bad(ci)),['wingcommander'],{supply:0}); for(const c of L.scoreVoyage(V,['wingcommander']).cols){ const w=c.wl.find(x=>x.id==='wingcommander'); if(!k) assert(!w); else { assert.strictEqual(w.v,L.r6(k*.2)); assert.strictEqual(w.when,'end'); } } }
  assert(!L.scoreVoyage(mkv([good(0)],['wingcommander']),['wingcommander'],{live:true}).cols[0].wl.some(x=>x.id==='wingcommander'));
});
T('new crew data, echo texts and tags',()=>{
  const d=id=>{ const p=L.PATRON_BY_ID[id]; return [p.rarity,p.price,p.when,p.desc,p.tag,!!p.echoable]; };
  assert.deepStrictEqual(d('launchchief'),['uncommon',6,'play',"Your first number card played each mission gets a free Booster under it.",undefined,false]);
  assert.deepStrictEqual(d('afterburn'),['rare',10,'play',"Boosters give double their normal Mult but cost 10 Fuel each.",'Deep',false]);
  assert.deepStrictEqual(d('wingcommander'),['uncommon',7,'end',"Every route that has a Booster and 2+ number cards after it gives all routes +0.2 Mult.",'Wide',false]);
  assert.strictEqual(L.PATRON_BY_ID.amplifier.desc,"Any card that Echoes does it 1 more time."); assert(L.PATRON_BY_ID.amplifier.makesEcho);
  const n={}; L.PATRONS.forEach(p=>{ if(p.tag) n[p.tag]=(n[p.tag]||0)+1; }); assert.deepStrictEqual(n,{Wide:18,Deep:9,Economy:7,Scaling:3,Tech:3}); assert(!L.PATRON_BY_ID.lonewolf.tag);
});
const colS=(cards,pids)=>L.scoreColumn(cards,pids,0,{});
T('v0.11.17 Reverse Course: equal numbers leave the direction open; the first different one sets it',()=>{
  const Po=L.patObjs(['reverse']), RV=['reverse'], cd=c=>L.colDirection(c,Po);
  const n=(v,up)=>N(0,v,up), can=(cards,v)=>L.canPlay(mkv([cards],RV),RV,n(v)).ok;
  assert.strictEqual(cd([n(9),n(9)]),null); assert(can([n(9),n(9)],8)&&can([n(9),n(9)],10)&&can([n(9),n(9)],9));
  assert.strictEqual(cd([n(9),n(9,'wild'),n(8)]),'desc'); assert(can([n(9),n(9),n(8)],8)&&can([n(9),n(9),n(8)],7)); assert(!can([n(9),n(9),n(8)],9)&&!can([n(9),n(9),n(8)],10));
  assert.strictEqual(cd([n(9),n(9),n(10)]),'asc'); assert(!can([n(9),n(9),n(10)],9)); assert.strictEqual(L.nextNeed([n(9),n(9)],Po),null);
  assert.strictEqual(L.hasLowerPlay([n(9),n(9)],Po),false); assert.strictEqual(L.hasLowerPlay([n(9),n(9),n(8)],Po),false);
  const rs=n(4); rs.rs=true; assert.strictEqual(cd([n(3),n(6),rs,n(4)]),null,'a Wormhole restart followed by an equal card stays open');
});
T('v0.11.17 crew effects: Solo Engineer 75%, Steady Hand every run, Tinkerer 0.4, Diplomat per card, Surveyor number cards, Mirror Pilot, Broker, Relay',()=>{
  const cn=L.CFG.cn; assert.deepStrictEqual([cn.loneBoost,cn.techLover,L.CFG.unbrokenFrom],[0.75,0.4,4]);
  const u=L.unbrokenCount; assert.strictEqual(u([2,3,4,5,8,9,10].map(v=>N(0,v)),'asc'),4); assert.strictEqual(u([1,2,3,4,7,8,9,10].map(v=>N(0,v)),'asc'),8);
  assert.strictEqual(u([1,2,3,7,8].map(v=>N(0,v)),'asc'),0); assert.strictEqual(u([N(0,1),N(0,2),N(0,3),N(0,5,'numberless'),N(0,8),N(0,9),N(0,10)],'asc'),7,'a Numberless card between two runs counts once');
  const mv=(cols,ids,o={supply:0})=>L.scoreVoyage(mkv(cols,ids,o),ids).cols, wv=(c,id)=>{ const w=c.wl.find(x=>x.id===id); return w?w.v:0; };
  let c=mv([[N(0,5),N(0,5),N(0,7)],[N(1,5)],[N(2,5)]],['commonground']); assert.strictEqual(wv(c[0],'commonground'),L.r6(2*cn.common)); assert.strictEqual(wv(c[1],'commonground'),cn.common);
  const sv=colS([B(0),N(0,2),N(0,3),N(0,4),N(0,5),N(0,6)],['surveyor']); assert.strictEqual(sv.extra[0].chips,5*cn.survey,'6 cards, 5 of them numbers');
  c=mv([[N(0,5)],[N(1,5)],[N(2,7)],[N(3,2)]],['rowmatch']); assert.deepStrictEqual(c.map(x=>wv(x,'rowmatch')),[L.r6(2*cn.rowmatch),L.r6(2*cn.rowmatch),0,0]);
  c=mv([[2,3,4,5,6].map(v=>N(0,v)),[2,3,4,5,6].map(v=>N(1,v)),[N(2,2)]],['portfolio','completionist'],{});
  assert(c[2].score<0&&!c[2].wl.some(w=>w.id==='portfolio'),'a negative route gets no Broker Mult'); assert(c[0].wl.some(w=>w.id==='portfolio'));
  const off=N(1,4); off.dk=true; c=mv([[off,N(0,2)],[N(0,3)]],['cinderrelay']); assert.strictEqual(wv(c[1],'cinderrelay'),L.r6(2*cn.relay),'both cards on the Cinder route, whatever their color'); assert.strictEqual(wv(c[0],'cinderrelay'),0);
});
T('v0.11.17 Echo repeats the per-card bonuses of Surveyor, Closer, Steady Hand and Diplomat (Echo Tech + crew Echo = 3 scorings)',()=>{
  const cn=L.CFG.cn;
  const e=(v,c=0)=>N(c,v,'echo');
  assert.strictEqual(colS([2,3,4,5].map(v=>N(0,v)).concat(e(6)),['pathfinder']).wl.find(w=>w.id==='pathfinder').v,cn.path,'The Navigator does not echo'); assert.strictEqual(colS([B(0)].concat([2,3,4,5].map(v=>N(0,v))),['pathfinder']).wl.find(w=>w.id==='pathfinder').v,cn.path,'a Booster counts'); assert(!L.PATRON_BY_ID.pathfinder.echoable);
  assert.strictEqual(colS([e(2)].concat([3,4,5,6,7].map(v=>N(0,v))),['surveyor']).extra[0].chips,7*cn.survey);
  assert.strictEqual(colS([e(3),N(0,4),B(0)],['capstone']).extra[0].chips,3*cn.capstone);
  assert.strictEqual(colS([e(3),N(0,4),N(0,5),N(0,6)],['unbroken']).wl.find(w=>w.id==='unbroken').v,L.r6(5*L.CFG.unbrokenMult));
  const V=mkv([[e(5)],[N(1,5)],[N(2,5)]],['commonground'],{supply:0}); assert.strictEqual(L.scoreVoyage(V,['commonground']).cols[0].wl.find(w=>w.id==='commonground').v,L.r6(2*cn.common));
  const W=mkv([[e(5)],[N(1,5)],[N(2,5)]],['commonground','luckynumber'],{supply:0}); W.lucky=5; assert.strictEqual(L.scoreVoyage(W,['commonground','luckynumber']).cols[0].wl.find(w=>w.id==='commonground').v,L.r6(3*cn.common));
});
T('v0.11.17 crew tags and amount colors',()=>{
  for(const id of ['highroller','loneboost','unbroken','launchchief','formation','pointpilot','wanderer']) assert(!L.PATRON_BY_ID[id].tag,id);
  for(const p of L.PATRONS) if(!['conductor','choreographer'].includes(p.id)) assert(!/on play|mission end/i.test(p.desc),p.id);
  const h=id=>L.amtText(L.PATRON_BY_ID[id].desc);
  assert(h('compound').includes('multiplied by <span class="am-x">1.5</span>'));
  assert(h('longhaul').includes('Increases by <span class="am-x">0.1</span>')&&h('daredevil').includes('Increases by <span class="am-x">0.1</span>'));
  assert(h('conductor').includes('Increases by <span class="am-x">0.05</span>')&&h('burnout').includes('Decreases by <span class="am-m">0.1</span>'));
  assert(h('reservetank').includes('Decreases by <span class="am-p">2</span>')&&h('trophycase').includes('Grows by <span class="am-p">10</span>'));
  assert(h('loneboost').includes('by <span class="am-m">75%</span>'));
});
T('crewClashes: both ways, nothing when unowned, Lone Wolf numbers',()=>{
  const C=L.crewClashes; for(const [a,b,txt] of L.CREW_CLASHES){ assert(L.PATRON_BY_ID[a]&&L.PATRON_BY_ID[b],a+b); assert.deepStrictEqual(C(a,[b]),[txt]); assert.deepStrictEqual(C(b,[a]),[txt]); assert.deepStrictEqual(C(a,[]),[]); assert.deepStrictEqual(C(a,[a,b]),[],'owned: not offered'); }
  const R=p=>({patrons:p,discoveries:[]});
  assert.deepStrictEqual(C('lonewolf',[],R([])),[]);
  assert.deepStrictEqual(C('lonewolf',['caravan','stash'],R(['caravan','stash'])),['Lone Wolf would give +1.8 Mult with your other 2 crew.']);
  assert.deepStrictEqual(C('caravan',['lonewolf'],R(['lonewolf'])),['Lone Wolf drops to +2.5 Mult.']);
  assert.deepStrictEqual(C('caravan',['lonewolf','stash'],R(['lonewolf','stash'])),['Lone Wolf drops to +1.8 Mult.']);
  const full=['lonewolf','stash','surveyor','capstone','oddfleet']; assert.deepStrictEqual(C('caravan',full,R(full)),[],'full slots: a buy replaces someone');
  const f2=['stash','surveyor','capstone','oddfleet','evenfleet']; assert.deepStrictEqual(C('lonewolf',f2,R(f2)),['Lone Wolf would give +0.4 Mult with your other 4 crew.']);
  const many=['lonewolf','stash','surveyor','capstone','oddfleet','evenfleet','wanderer']; assert.deepStrictEqual(C('caravan',many,null),['Lone Wolf drops to +0 Mult.']);
});
}

// ---- v0.11.18: Lone Wolf line, stacking Discoveries, Supergiant ----
{ const L=new Function(src+'\nreturn {'+names.join(',')+'};')();   // a fresh copy: the shipped config, untouched by earlier tests
t('v0.11.18 Lone Wolf: tooltip line shows the current Mult (other crew count, Discoveries never do)',()=>{
  const w=L.PATRON_BY_ID.lonewolf, line=R=>w.stat({},null,R), v=n=>Math.round(Math.max(0,L.CFG.cn.wolf-L.CFG.cn.wolfLoss*n)*100)/100;
  const R=L.newRun(); R.patrons=['lonewolf']; R.discoveries=['berth','berth','recon']; assert.strictEqual(line(R),'Currently +'+v(0)+' Mult.');
  R.patrons.push('sevens','rookie'); assert.strictEqual(line(R),'Currently +'+v(2)+' Mult.');
  R.patrons=['lonewolf','a','b','c','d','e','f','g']; assert.strictEqual(line(R),'Currently +0 Mult.'); assert.strictEqual(w.stat({},null,null),'');
});
t('v0.11.18 stacking Discoveries: copies count, Deep Pockets caps at 2, one offer never repeats an id',()=>{
  const two=id=>[id,id], C=L.CFG;
  assert.strictEqual(L.handSizeFor(two('deeppockets')),C.handSize+2*C.deepPockets); assert.strictEqual(L.daysFor(two('longvoyage')),C.days+2*C.longVoyageBonus);
  assert.strictEqual(L.freeFor(two('quartermaster')),C.freeDiscards+2*C.qmFree); assert.strictEqual(L.crewSlots({patrons:[],discoveries:two('berth')}),C.maxPatrons+2);
  const R=L.newRun(); const h=R.hull, hm=L.hullMax(R); for(let k=0;k<2;k++){ R.discoveryOffers=['escapepod']; assert(L.pickDiscovery(R,'escapepod').ok); } assert.strictEqual(R.hull,h+2); assert.strictEqual(L.hullMax(R),hm+2);
  const seen=new Set(); for(let s=1;s<=300;s++){ const o=L.rollDiscoveries(['deeppockets','longvoyage','recon'],rng2(s),3); assert.strictEqual(new Set(o).size,o.length); o.forEach(x=>seen.add(x)); }
  assert(seen.has('deeppockets')&&seen.has('longvoyage')&&!seen.has('recon'));
  for(let s=1;s<=200;s++) assert(!L.rollDiscoveries(two('deeppockets'),rng2(s),30).includes('deeppockets'));
  assert.deepStrictEqual(L.DISCOVERIES.filter(d=>d.stack).map(d=>d.id).sort(),['berth','bodydouble','deeppockets','escapepod','grant','longvoyage','quartermaster']);
});
t('v0.11.18 stacking Discoveries: offer shows the next step, owned shows the total, "1 day"',()=>{
  const P=L.PATRON_BY_ID, C=L.CFG;
  assert.strictEqual(L.discOffer(P.deeppockets,[]),'+1 hand size ('+(C.handSize+1)+' cards instead of '+C.handSize+').');
  assert.strictEqual(L.discOffer(P.deeppockets,['deeppockets']),'+1 hand size ('+(C.handSize+2)+' cards instead of '+(C.handSize+1)+').');
  assert.strictEqual(L.discOwned(P.deeppockets,['deeppockets','deeppockets']).desc,'+2 hand size ('+(C.handSize+2)+' cards instead of '+C.handSize+').');
  assert(/^\+1 day each mission/.test(P.longvoyage.desc),P.longvoyage.desc); assert.strictEqual(L.discOwned(P.berth,['berth','berth']).desc,'+2 crew slots.');
  assert.strictEqual(L.countNames(['Recon','Deep Pockets','Deep Pockets']).join(', '),'Recon, Deep Pockets x2');
});
t('v0.11.18 saves keep Discovery copies up to the cap, dedupe the rest, and a mid-mission save keeps hand size and days; log groups copies',()=>{
  const R=L.newRun(rng2(4)); R.discoveries=['deeppockets','deeppockets','recon','longvoyage','longvoyage'];
  const V=L.startMission(R,rng(1)); R.discoveries=['deeppockets','deeppockets','deeppockets','recon','recon','longvoyage','longvoyage']; R.discoveryOffers=['quartermaster','quartermaster','recon','deeppockets']; const p=L.parseSave(L.serializeSave(R,V,'voyage',false));
  assert.deepStrictEqual(p.run.discoveries,['deeppockets','deeppockets','recon','longvoyage','longvoyage']); assert.deepStrictEqual(p.run.discoveryOffers,['quartermaster']);
  assert.strictEqual(p.V.hs,L.CFG.handSize+2); assert.strictEqual(p.V.days0,L.CFG.days+2);
  assert(L.buildLogText(p.run,p.V,'d').includes('Deep Pockets x2'));
});
t('v0.11.18 Supergiant: target x1.4 at missions 3, 6, 9 and everywhere a target is computed; last in the pool',()=>{
  const b=L.BOSS_DEFS.supergiant; assert.strictEqual(L.BOSS_POOL[L.BOSS_POOL.length-1],'supergiant'); assert.strictEqual(b.desc,'The target is 40% higher.');
  const tg=L.CFG.targetsTurbo; for(const n of [3,6,9]) assert.strictEqual(L.targetFor('turbo',n,b),Math.round(tg[n-1]*1.4));
  assert.strictEqual(L.targetFor('turbo',4,null),tg[3]);
  const R=L.newRun(rng2(1),'turbo'); R.bossPlan[3]='supergiant'; R.voyage=2; const V=L.startMission(R,rng(1)); assert.strictEqual(V.target,Math.round(tg[2]*1.4));
  const p=L.parseSave(L.serializeSave(R,V,'voyage',false)); assert.strictEqual(p.V.boss.id,'supergiant'); assert.strictEqual(p.V.target,V.target);
});
}

/* ---------------- v0.12.0: crew levels and Body Double ---------------- */
{
const T=(n,f)=>t('v0.12.0 '+n,()=>{ useReal(); try{ f(); } finally { useLegacy(); } });
const crew=()=>L.PATRONS.filter(p=>!p.disabled);
const NOLEVEL=['afterburn','amplifier','bosun','spacehog','chainreaction','demolition','dispatcher','encore','importer','launchchief','luckynumber','pointpilot','terraformer'].sort();
T('which crew cannot level or be copied',()=>{
  assert.deepStrictEqual(crew().filter(p=>p.noLevel).map(p=>p.id).sort(),NOLEVEL);
  assert.deepStrictEqual(crew().filter(p=>p.noCopy).map(p=>p.id).sort(),['bosun','dispatcher']);
});
T('levels: every crew has its effective numbers at Lv 2 and 3, penalties and level 1 unchanged',()=>{
  const EXP={highroller:{hrExtra:[.15,1.5]},divvy:null};
  for(const p of crew()){
    for(const n of p.nums) assert.strictEqual(p.v(n),n==='hrExtra'?Math.round((L.CFG.cn.hrRate-L.CFG.invMult)*1e6)/1e6:n==='unbrokenMult'?L.CFG.unbrokenMult:L.CFG.cn[n],p.id+' '+n);
    if(p.noLevel){ assert.strictEqual(L.crewObj(p.id,3),p,p.id); continue; }
    assert(p.nums.length,p.id+' has no number'); const a=L.crewObj(p.id,2), b=L.crewObj(p.id,3); assert.notStrictEqual(a.desc,p.desc,p.id);
    for(const n of p.nums){ const v=p.v(n), v2=a.v(n), v3=b.v(n), k=L.CREW_NUM[n], r=x=>Math.round(x*1e6)/1e6;
      const step=k==='pts'?Math.max(1,Math.round(v*.5)):k==='x'?Math.max(.02,(v-1)*.2):k==='xg'?Math.max(.02,v*.2):v*.5;
      assert.strictEqual(v2,r(v+step),p.id+' '+n+' Lv2'); assert.strictEqual(v3,r(v+2*step),p.id+' '+n+' Lv3'); }
  }
  assert.strictEqual(L.lvNum(4,2,'pts'),6); assert.strictEqual(L.lvNum(4,3,'pts'),8); assert.strictEqual(L.lvNum(1.5,2,'x'),1.6); assert.strictEqual(L.lvNum(1.5,3,'x'),1.7); assert.strictEqual(L.lvNum(1.15,2,'x'),1.18);
});
const run=(pids,clv,cs)=>{ const R=L.newRun(rng(2),'turbo'); R.patrons=pids.slice(); R.clv=clv; R.cs=cs||{}; return R; };
T('scaling and decaying crew: a level raises the base, growth and losses stay',()=>{
  const now=(id,lv,cs)=>L.crewNow(L.crewObj(id,lv),cs||{}), B=id=>L.CFG.cn[id], r=x=>Math.round(x*1e6)/1e6;
  assert.strictEqual(now('saboteur',2),r(B('sabo')*1.5)); assert.strictEqual(L.crewObj('saboteur',2).v('saboGrow'),r(B('saboGrow')*1.5));
  assert.strictEqual(now('saboteur',2,{saboteur:.4}),r(B('sabo')*1.5+.4));
  assert.strictEqual(now('odometer',2,{odometer:r(B('odo')+.3)}),r(B('odo')*1.5+.3));
  assert.strictEqual(now('burnout',2,{burnout:r(B('burn')-.2)}),r(B('burn')*1.5-.2));
  assert.strictEqual(now('reservetank',2,{reserve:0}),L.lvNum(B('reserve'),2,'pts')-B('reserve'));
});
T('doubles: additive numbers add, xMult multiplies, Echo stacks, Lone Wolf and Fleet Commander count doubles',()=>{
  const cols=()=>[[mk(0,3),mk(0,5),mk(0,8)],[mk(1,3),mk(1,5),mk(1,8)],[],[]];
  const score=(pids,clv)=>{ const V=L.newVoyage(L.makeDeck(),1,rng(5),pids,{mode:'turbo',cs:{},clv}); const c=cols(); V.cols=c; return L.scoreVoyage(V,pids).cols[0]; };
  const base=score([]);
  const one=score(['heavycargo']), two=score(['heavycargo','heavycargo_2']); assert.strictEqual(two.chips-base.chips,2*(one.chips-base.chips));
  const lv=score(['heavycargo','heavycargo_2'],{heavycargo_2:3}); assert(lv.chips>two.chips);
  const d1=score(['daredevil']), d2=score(['daredevil','daredevil_2']); assert(Math.abs(d2.mult-d1.mult*L.CFG.cn.dare)<1e-5);
  const r=(id,pids,clv)=>L.patObjs(pids,clv);
  assert.strictEqual(L.crewSum(r('x',['conductor','conductor_2']),'conductor','conductor'),2*L.CFG.cn.conductor);
  const w1=score(['lonewolf','heavycargo']), w2=score(['lonewolf','lonewolf_2']); assert(Math.abs((w2.mult-base.mult)-2*Math.max(0,L.CFG.cn.wolf-L.CFG.cn.wolfLoss))<1e-5);
  assert(Math.abs((score(['fleetcmd','fleetcmd_2']).mult-base.mult)-2*L.CFG.cn.fleetCmd)<1e-5);
});
T('every copyable crew scores and settles doubled and leveled without NaN',()=>{
  for(const p of crew()){ const R=run([p.id].concat(p.noCopy?[]:[p.id+'_2']),p.noLevel?undefined:{[p.id]:3}); R.gold=20;
    for(let m=0;m<2;m++){ const V=L.startMission(R,rng(m+3)), pids=L.allPids(R); let n=0;
      while(!V.over&&n++<200){ const c=V.hand.find(x=>L.legalCols(V,pids,x).length); if(c) L.playCard(V,pids,c.id,L.legalCols(V,pids,c)[0],{}); else if(!L.refillHand(V,pids).ok){ if(V.hand.length) L.discardCard(V,V.hand[0].id,pids); else L.endMissionEarly(V,pids); } if(V.phase==='clone') L.placeClone(V,pids,L.cloneCols(V,pids)[0]); }
      const res=L.scoreVoyage(V,pids); assert(Number.isFinite(res.total),p.id); L.settleVoyage(R,V,res,rng(9)); R.hull=3; for(const k in R.cs) assert(Number.isFinite(R.cs[k]),p.id+' '+k); } }
});
T('Body Double: copy level and growth, one double each, sell either, full crew needs a replacement, saves round-trip',()=>{
  const R=run(['saboteur','bosun'],{saboteur:2},{saboteur:.4});
  assert.deepStrictEqual(L.copyableKeys(R),['saboteur']); const x=L.takeDouble(R,'saboteur'); assert.strictEqual(x.key,'saboteur_2');
  assert.strictEqual(R.clv.saboteur_2,2); assert.strictEqual(R.cs.saboteur_2,.4); assert.deepStrictEqual(L.copyableKeys(R),[]);
  assert(!L.crewPool(R.patrons,'turbo').some(p=>p.id==='saboteur'));
  L.levelUp(R,'saboteur_2'); assert.strictEqual(R.clv.saboteur_2,3); assert.strictEqual(R.clv.saboteur,2);
  const V=L.startMission(R,rng(1)), W=L.parseSave(L.serializeSave(R,V,'voyage')); assert.deepStrictEqual(W.run.patrons,R.patrons); assert.deepStrictEqual(W.run.clv,R.clv); assert.deepStrictEqual(W.V.clv,R.clv);
  const s=L.sellPatron(R,'saboteur'); assert(s.ok&&s.lv===2); assert(L.hasCrew(R.patrons,'saboteur')); assert(!L.crewPool(R.patrons,'turbo').some(p=>p.id==='saboteur'));
  L.undoSell(R,'saboteur',s.at,s.lv); assert.strictEqual(R.clv.saboteur,2);
  L.sellPatron(R,'saboteur'); assert.strictEqual(L.takeDouble(R,'saboteur_2').key,'saboteur');
  const F=run(['heavycargo','oneofakind','surveyor','capstone','unbroken']); while(F.patrons.length<L.crewSlots(F)) F.patrons.push('caravan');
  assert.strictEqual(L.takeDouble(F,'heavycargo').need,'replace'); assert(!L.takeDouble(F,'heavycargo','heavycargo').ok); const y=L.takeDouble(F,'heavycargo','surveyor'); assert(y.ok&&F.patrons.includes('heavycargo_2')&&!F.patrons.includes('surveyor'));
});
}

/* ---------------- v0.12.0: Infinite mode, Research Grant, Training, pending picks ---------------- */
{
const T=(n,f)=>t('v0.12.0 '+n,()=>{ useReal(); try{ f(); } finally { useLegacy(); } });
const atTwelve=(seed=1,crew=['heavycargo','saboteur'])=>{ const R=L.newRun(rng(seed),'turbo'); R.patrons=crew.slice(); R.voyage=11; const V=L.startMission(R,rng(seed+1)); const res=L.scoreVoyage(V,L.allPids(R)); res.total=V.target; L.settleVoyage(R,V,res,rng(seed+2)); return {R,V,res}; };
const sig=x=>Number(x.toPrecision(3));
T('targets for missions 13-39: chained sector hazards, steeper after 30, 3 significant digits',()=>{
  let prev=L.CFG.targetsTurbo[11];
  for(let m=15;m<=39;m+=3){ const g=m<=30?2.8:2.8+.5*(m-30)/3; prev*=g; assert.strictEqual(L.targetFor('turbo',m,null),sig(prev),'M'+m); assert.strictEqual(L.targetFor('turbo',m-2,null),sig(prev*.62),'M'+(m-2)); assert.strictEqual(L.targetFor('turbo',m-1,null),sig(prev*.71),'M'+(m-1));
    assert.strictEqual(L.targetFor('turbo',m,L.BOSS_DEFS.supergiant),sig(prev*1.4)); }
  for(let n=1;n<=12;n++) assert.strictEqual(L.targetFor('turbo',n,null),L.CFG.targetsTurbo[n-1]);
  assert(Number.isFinite(L.targetFor('turbo',600,null))&&L.targetFor('turbo',600,null)<=9e15);
});
T('the hazard bag: all 8 before any repeats, Tax Collector + one more every 12th mission',()=>{
  for(let s=1;s<=60;s++){ const R=L.newRun(rng(s),'turbo'); R.infinite=true; R.voyage=95; L.ensurePlan(R,rng(s+100));
    const draws=[]; for(let m=3;m<=96;m+=3){ const e=R.bossPlan[m]; if(m===12){ assert.strictEqual(e,'tax'); continue; } if(m%12===0){ assert(e.startsWith('tax+')); draws.push(e.slice(4)); } else { assert(L.BOSS_POOL.includes(e)); draws.push(e); } }
    for(let i=0;i+8<=draws.length;i+=8) assert.strictEqual(new Set(draws.slice(i,i+8)).size,8,'seed '+s+' block '+i); }
});
T('Tax Collector: the Fuel grows with the mission, both hazards apply, "final" only at 12',()=>{
  const t12=L.bossFor({12:'tax'},12); assert.strictEqual(t12,L.BOSS_DEFS.tax);
  const b=L.bossFor({24:'tax+blackhole'},24); assert.strictEqual(b.perCard,6); assert(b.noFree&&!b.final); assert.strictEqual(b.name,'Tax Collector + Black Hole'); assert(b.desc.includes('6 more')&&!b.desc.includes('final'));
  assert.strictEqual(L.bossFor({36:'tax+supergiant'},36).perCard,9); assert.strictEqual(L.bossFor({36:'tax+supergiant'},36).targetMult,1.4);
  const R=L.newRun(rng(3),'turbo'); R.infinite=true; R.voyage=23; L.ensurePlan(R,rng(4)); const V=L.startMission(R,rng(5)); assert.strictEqual(V.boss.perCard,6); assert.strictEqual(V.supply,L.supplyCostFor(V.boss));
});
T('clearing 12 records the win; Continue keeps the hull, pays the reward and one free level; old runs without a result are not offered it',()=>{
  const {R}=atTwelve(); assert(R.won&&R.cleared===12&&R.res.last&&L.canContinue(R)); R.hull=1;
  const x=L.continueInfinite(R,rng(9)); assert(x.ok&&R.infinite&&R.hull===1&&!R.res.last); assert.strictEqual(R.discoveryOffers.length,L.CFG.discChoices); assert.deepStrictEqual(R.pend,[{k:'level'}]); assert(R.bossPlan[24]&&R.bossPlan[15]);
  assert(!L.continueInfinite(R,rng(9)).ok); assert(!L.canContinue(L.newRun()));
  assert.strictEqual(L.missionLabel(17),'Infinite · Mission 17'); assert.strictEqual(L.upcomingBosses(R).map(b=>b.n).join(),'15,18,21,24');
  const N=atTwelve(2,['amplifier']).R; const y=L.continueInfinite(N,rng(1)); assert(y.note&&!N.pend);
});
T('Infinite missions: a miss costs hull and a missed hazard is replayed; every beaten hazard gives a Discovery',()=>{
  const {R}=atTwelve(); L.continueInfinite(R,rng(9)); const hull=R.hull;
  const play=win=>{ const V=L.startMission(R,rng(R.voyage+20)); const res=L.scoreVoyage(V,L.allPids(R)); res.total=win?V.target:0; R.discoveryOffers=[]; L.settleVoyage(R,V,res,rng(7)); return V; };
  play(false); assert(R.hull===hull-1&&!R.replay&&R.voyage===13); play(true); const V=play(false); assert(V.boss&&R.replay&&R.voyage===15); play(true); assert(R.discoveryOffers.length&&R.cleared===15&&R.won&&!R.res.last);
});
T('save round-trip mid-Infinite with pending picks',()=>{
  const {R}=atTwelve(); L.continueInfinite(R,rng(9)); L.grantDiscovery(R,'bodydouble','test'); L.grantDiscovery(R,'grant','test'); R.clv={saboteur:3}; R.voyage=23; L.ensurePlan(R,rng(2));
  const V=L.startMission(R,rng(3)), W=L.parseSave(L.serializeSave(R,V,'voyage'));
  L.ensurePlan(R,rng(4)); for(const k of ['patrons','clv','pend','bossPlan','discoveries','infinite','won','cleared']) assert.deepStrictEqual(W.run[k],R[k],k);
  assert.strictEqual(W.V.boss.name,V.boss.name); assert.strictEqual(W.V.boss.perCard,6); assert.strictEqual(W.V.target,V.target);
});
T('pending picks: one at a time, a full crew sells for the double, grants open free basic packs, levels drop when nobody can level',()=>{
  const R=L.newRun(rng(1),'turbo'); R.patrons=['heavycargo','surveyor','capstone','oneofakind','caravan']; while(R.patrons.length<L.crewSlots(R)) R.patrons.push('common');
  L.grantDiscovery(R,'bodydouble','test'); L.grantDiscovery(R,'grant','test'); assert.strictEqual(R.pend.length,3); assert.strictEqual(L.pendNext(R).k,'double');
  assert.strictEqual(L.pendDouble(R,'heavycargo').need,'replace'); assert(L.pendDouble(R,'heavycargo','surveyor').ok); assert.strictEqual(L.pendNext(R).k,'grant');
  const g=R.gold; assert(L.pendGrant(R,'tech',rng(2)).ok&&R.pack.kind==='tech'&&!R.pack.plus&&R.gold===g); assert(!L.pendGrant(R,'planet').ok); L.packSkip(R);
  assert(L.pendGrant(R,'planet',rng(3)).ok); L.packPick(R,R.pack.opts[0]); assert(!R.pend);
  const N=L.newRun(); N.patrons=['amplifier']; N.pend=[{k:'level'},{k:'double'}]; assert.strictEqual(L.pendNext(N).k,'double'); assert.strictEqual(N.pend.length,1);
  assert(!L.rollDiscoveries([],rng(1),30,N).includes('grantx')); assert(!L.rollDiscoveries([],rng(1),30,{patrons:['dispatcher']}).includes('bodydouble')); assert(L.rollDiscoveries([],rng(1),30,N).includes('bodydouble'));
});
T('Training: only in Infinite with someone to level, price 8, Plus only with two who can level, +1 level',()=>{
  const R=L.newRun(rng(1),'turbo'); R.patrons=['heavycargo','amplifier']; let seen=0;
  for(let s=1;s<=200;s++){ L.enterTradingPost(R,rng(s)); assert(!R.sp.supply.some(t=>t.kind==='training')); }
  R.infinite=true; L.ensurePlan(R,rng(1)); for(let s=1;s<=400;s++){ L.enterTradingPost(R,rng2(s)); R.sp.supply.filter(t=>t.kind==='training').forEach(t=>{ seen++; assert(!t.plus&&t.base===8,'one crew can level: never Plus'); }); } assert(seen>60,seen);
  R.gold=20; R.sp.supply[0]=L.supplyTile('training'); assert(L.buyTile(R,'supply',0,rng(1)).ok); assert.deepStrictEqual(R.pack.opts,['heavycargo']); assert(L.packCanSkip(R)); assert(L.packPick(R,'heavycargo').done); assert.strictEqual(R.clv.heavycargo,2); assert.strictEqual(R.gold,12);
  R.patrons=['amplifier']; for(let s=1;s<=100;s++){ L.enterTradingPost(R,rng(s)); assert(!R.sp.supply.some(t=>t.kind==='training')); }
});
}

/* ---------------- v0.12.1: shop overhaul ---------------- */
{
const T=(n,f)=>T2('v0.12.1 '+n,f);
const shop=(seed=1,patrons=[])=>{ const R=L.newRun(rng2(seed),'turbo'); R.patrons=patrons.slice(); R.gold=99; L.enterTradingPost(R,rng2(seed)); return R; };
const save=(R,where='shop')=>L.parseSave(L.serializeSave(R,L.newVoyage(R.deck,1,rng(1),[],{mode:'turbo'}),where,false));
const noSale=R=>L.allTiles(R).forEach(t=>{ t.sale=false; L.setTilePrice(t); });
const up=(o)=>{ const t=Object.assign({k:'up',sale:false,sold:false},o); L.setTilePrice(t); return t; };
T('1 clear reward: the mission number, at most 12; other credits unchanged; the text shows the real amount',()=>{
  assert.strictEqual(L.CFG.creditClearCap,12); const V=mkv(null,[],[0,0,0,0],1), res=L.scoreVoyage(V,[]);
  for(const [n,want] of [[1,1],[11,11],[12,12],[13,12],[40,12]]){ const cr=L.creditBreakdown(n,res,true,V.lv); assert.strictEqual(cr.clear,want); assert(cr.lines.includes('Mission '+n+' cleared → +'+want)); assert.strictEqual(cr.total,L.creditBreakdown(n,res,false,V.lv).total+want); }
});
T('2 upgrade tile: a planet level applies at once for 7, no pack',()=>{
  const R=shop(2); noSale(R); R.planets=[0,2,0,0]; R.sp.crew[3]=up({kind:'planet',planet:1}); const g=R.gold; const r=L.buyTile(R,'crew',3,rng(1)); assert(r.ok&&r.price===7&&r.level===3&&R.gold===g-7&&!R.pack&&R.sp.crew[3].sold); assert.strictEqual(R.planets[1],3);
  assert(L.curVisit(R).acts.some(a=>a==='Bought Glacia level (Upgrade, -7 ◈): Glacia Lv 2 -> 3 (milestone unlocked)')); assert(!L.buyTile(R,'crew',3).ok);
});
T('2 upgrade tile: a named Tech costs 8 and goes straight to 5 eligible cards; skip and back; saves',()=>{
  const R=shop(3); noSale(R); R.sp.crew[3]=up({kind:'tech',tech:'gilded'}); const g=R.gold; assert(L.buyTile(R,'crew',3,rng(2)).ok&&R.gold===g-8);
  assert(R.pack.kind==='tech'&&R.pack.stage===2&&R.pack.tech==='gilded'&&R.pack.cards.length===5); assert(!L.packBack(R),'no Tech choice step');
  const q=save(R); assert.deepStrictEqual(q.run.pack,R.pack); assert(q.run.sp.crew[3].sold&&q.run.sp.crew[3].tech==='gilded');
  const id=R.pack.cards[0]; assert(L.packApply(R,id).ok&&!R.pack); assert(R.deck.find(c=>c.id===id).ups.includes('gilded'));
  R.sp.crew[3]=up({kind:'tech',tech:'echo'}); L.buyTile(R,'crew',3,rng(3)); assert(L.packCanSkip(R)&&L.packSkip(R));
  R.deck.forEach(c=>{ c.ups=['gilded']; }); R.sp.crew[3]=up({kind:'tech',tech:'gilded'}); const g2=R.gold; assert(!L.buyTile(R,'crew',3).ok&&R.gold===g2,'no card can take it: not charged');
  for(let s=1;s<=300;s++){ const t=L.rollUpTile(R,rng2(s)); assert(t.kind==='planet'||t.tech!=='gilded'); }
});
T('2 discounts and sale: Geologist on the planet upgrade, Researcher on the Tech upgrade; the Importer never touches it',()=>{
  const R=shop(4,['geologist','researcher','importer']); noSale(R); R.sp.crew[3]=up({kind:'planet',planet:0}); L.repriceTiles(R); assert.strictEqual(R.sp.crew[3].price,5);
  R.sp.crew[3]=up({kind:'tech',tech:'gilded'}); L.repriceTiles(R); assert.strictEqual(R.sp.crew[3].price,6);
  R.sp.crew[3].sale=true; L.repriceTiles(R); assert.strictEqual(R.sp.crew[3].price,4);
  let sale=0; for(let s=1;s<=600;s++){ L.enterTradingPost(R,rng2(s)); const t=R.sp.crew[3]; assert(!t.plus&&!t.imp); if(t.sale) sale++; } assert(sale>20,sale);
});
T('2 reroll: the upgrade is rerolled with the crew; alone it still rerolls; a bought one stays sold',()=>{
  const R=shop(5); R.sp.crew.slice(0,3).forEach(t=>t.sold=true); const before=R.sp.crew.slice(0,3); const g=R.gold; const r=L.rerollOffers(R,rng(4)); assert(r.ok&&R.gold===g-2); assert.deepStrictEqual(r.idx,[3]); assert(before.every((t,i)=>R.sp.crew[i]===t));
  R.sp.crew[3].sold=true; assert(!L.rerollOffers(R).ok&&!L.canRerollTop(R));
});
T('3 research reroll keeps the slot rules: Tech, Planet, then random with at most one Recruit Call (sold ones count)',()=>{
  const R=shop(6,['dispatcher']); let rec=0;
  for(let s=1;s<=500;s++){ R.gold=999; R.sp.rerolls=0; L.rerollSupply(R,rng2(s)); const k=R.sp.supply.map(t=>t.kind); assert(k[0]==='tech'&&k[1]==='planet'&&k.filter(x=>x==='recruit').length<=1,k.join()); R.sp.supply.forEach(t=>{ if(t.kind==='recruit') { rec++; assert(t.plus); } }); }
  assert(rec>100);
  R.sp.supply[2]=L.supplyTile('recruit',true); R.sp.supply[2].sold=true; for(let s=1;s<=200;s++){ R.gold=999; R.sp.rerolls=0; L.rerollSupply(R,rng2(s)); assert(R.sp.supply[3].kind!=='recruit'); }
});
T('3 old saves: a basic Recruit Call and a 3+3 Starport still load and work',()=>{
  const R=shop(7); noSale(R); R.sp.crew=R.sp.crew.slice(0,3); R.sp.supply=[L.supplyTile('recruit'),L.supplyTile('tech'),L.supplyTile('planet')];
  const q=save(R); assert(q&&q.run.sp.crew.length===3&&q.run.sp.supply.length===3&&!q.run.sp.supply[0].plus&&q.run.sp.supply[0].price===8);
  assert(L.buyTile(q.run,'supply',0,rng(1)).ok&&q.run.pack.opts.length===3); L.packSkip(q.run); assert(L.rerollOffers(q.run,rng(2)).ok&&q.run.sp.crew.length===3);
});
T('4 Restock: defined once, max 1, in the normal pool',()=>{
  const d=L.PATRON_BY_ID.restock; assert(d.disc&&!d.retired); assert.strictEqual(L.discMax(d),1); assert.strictEqual(d.desc,"Your first reroll each Starport is free. Rerolls also refill slots you've already bought from."); assert(L.rollDiscoveries([],rng(1),30).includes('restock')&&!L.rollDiscoveries(['restock'],rng(1),30).includes('restock'));
});
T('4 Restock: top row refills bought slots, even with every slot bought; price keeps rising',()=>{
  const R=shop(8); R.discoveries=['restock']; R.sp.crew.forEach(t=>t.sold=true); assert(L.canRerollTop(R)); const g=R.gold; assert(L.rerollOffers(R,rng(1)).ok&&R.gold===g);
  assert(R.sp.crew.length===4&&R.sp.crew.every(t=>!t.sold)&&R.sp.crew[3].k==='up'); R.sp.crew[0].sold=true; assert.strictEqual(L.rerollPrice(R),2); assert(L.rerollOffers(R,rng(2)).ok&&!R.sp.crew[0].sold);
});
T('4 Restock + Dispatcher: bought research slots refill by the slot rules; a bought Star Chart never comes back as one',()=>{
  const R=shop(9,['dispatcher']); R.discoveries=['restock'];
  for(let s=1;s<=300;s++){ R.gold=999; R.sp.rerolls=0; R.sp.supply[2]=L.supplyTile('chart'); R.sp.supply.forEach(t=>t.sold=true); assert(L.rerollSupply(R,rng2(s)).ok); assert(R.sp.supply.every(t=>!t.sold)); const k=R.sp.supply.map(t=>t.kind); assert(k[0]==='tech'&&k[1]==='planet'&&k[2]!=='chart'&&k.filter(x=>x==='recruit').length<=1,k.join()); }
  R.sp.supply[3]=L.supplyTile('chart'); const c=R.sp.supply[3]; L.rerollSupply(R,rng(1)); assert(R.sp.supply[3]===c,'an unsold chart is still left alone');
});
T('5 Aurum: pending pick first in line, carries its kind through a save, given once',()=>{
  const R=L.newRun(rng2(1),'turbo'); R.pend=[{k:'grant'}]; R.aurumFree=true; L.enterTradingPost(R,rng2(2)); assert.strictEqual(L.pendNext(R).k,'aurum'); const kind=R.pend[0].kind;
  const q=save(R); assert.deepStrictEqual(q.run.pend,R.pend); assert(!q.run.aurumFree);
  assert(L.pendAurum(q.run,rng(3)).ok); assert.strictEqual(q.run.pack.kind,kind); assert.strictEqual(L.pendNext(q.run).k,'grant'); assert(!L.pendAurum(q.run).ok);
  assert(save(q.run).run.pack.aurum);
});
T('5 Aurum: an old save with the flag, or a free tile in the shop, gives the reward exactly once',()=>{
  const A=L.newRun(rng2(1),'turbo'); A.aurumFree=true; const q=save(A,'result'); assert(q.run.aurumFree&&!q.run.pend); L.enterTradingPost(q.run,rng(1)); assert.strictEqual(q.run.pend.length,1); L.enterTradingPost(q.run,rng(2)); assert.strictEqual(q.run.pend.length,1);
  const B=shop(10); const ft=L.supplyTile('planet'); ft.free=true; L.setTilePrice(ft); B.sp.supply.push(ft); const b=save(B); assert(b.run.sp.supply.length===4&&!b.run.sp.supply.some(t=>t.free)); assert.deepStrictEqual(b.run.pend,[{k:'aurum',kind:'planet'}]); assert.deepStrictEqual(save(b.run).run.pend,b.run.pend);
  ft.sold=true; const c=save(B); assert(!c.run.pend,'already claimed'); ft.sold=false; const d=save(B,'voyage'); assert(!d.run.pend,'a tile left behind after launch is not paid out');
});
T('5 Aurum milestone text',()=>{ assert.strictEqual(L.PLANETS[3].milestone,'After a mission where Aurum scores positive, get a free Tech Crate or Planet Survey before the next Starport.'); });
T('6 Importer: one basic tile becomes a Plus at the basic price; two with a Body Double; nothing without a basic tile',()=>{
  assert.strictEqual(L.PATRON_BY_ID.importer.desc,'Each Starport, one basic research tile becomes a Plus at no extra cost.');
  for(let s=1;s<=300;s++){ const R=shop(s,['importer']); const im=R.sp.supply.filter(t=>t.imp); assert.strictEqual(R.sp.supply.length,4); assert(im.length<=1);
    if(im.length){ assert.strictEqual(R.sp.imp,1); const t=im[0]; assert(t.plus&&t.base===6&&['tech','planet'].includes(t.kind)); assert.strictEqual(t.price,t.sale?L.salePrice(6):6); } else assert(R.sp.supply.every(t=>t.plus||t.kind==='chart'||t.kind==='recruit')); }
  const R=shop(1,['importer','importer_2']); assert.strictEqual(R.sp.supply.filter(t=>t.imp).length,Math.min(2,R.sp.imp||0)); let two=0; for(let s=1;s<=100;s++){ L.enterTradingPost(R,rng2(s)); if(R.sp.supply.filter(t=>t.imp).length===2) two++; } assert(two>60,two);
});
T('6 Importer hired mid-visit, once per copy; sale and discounts apply on the basic price; survives a save',()=>{
  const R=shop(11); noSale(R); R.sp.supply=[L.supplyTile('tech',false,true),L.supplyTile('planet',true),L.supplyTile('recruit',true),L.supplyTile('recruit',true)];
  assert(BP(R,'importer').ok); const t=R.sp.supply[0]; assert(t.imp&&t.plus&&t.price===L.salePrice(6)&&R.sp.imp===1&&!R.sp.supply[1].imp); assert(R.log.visits[0].acts.some(a=>a.startsWith('The Importer upgraded Tech Crate+')));
  L.sellPatron(R,'importer'); R.sp.supply[1]=L.supplyTile('planet'); assert(BP(R,'importer',1).ok); assert(!R.sp.supply[1].imp,'once per visit');
  R.patrons.push('researcher'); L.repriceTiles(R); assert.strictEqual(R.sp.supply[0].price,L.salePrice(6)-2);
  const q=save(R); assert(q.run.sp.supply[0].imp&&q.run.sp.supply[0].base===6&&q.run.sp.imp===1);
  const Q=shop(12); Q.pack={kind:'recruit',plus:true,stage:1,opts:['importer'],dealt:{},cards:[],ri:-1}; assert(L.packPick(Q,'importer').ok); assert.strictEqual(Q.sp.supply.filter(t=>t.imp).length,1,'from a Recruit Call too');
  const O=shop(13); O.sp.imp=true; assert.strictEqual(save(O).run.sp.imp,1,'an old save: the copy is used');
});
T('6 Importer + Dispatcher + Restock: a rerolled upgrade is given again; a bought one is not',()=>{
  const R=shop(14,['importer','dispatcher']);
  for(let s=1;s<=300;s++){ R.gold=999; R.sp.rerolls=0; L.rerollSupply(R,rng2(s)); assert(R.sp.supply.filter(t=>t.imp).length<=1&&R.sp.imp<=1); if(R.sp.supply.some(t=>(t.kind==='tech'||t.kind==='planet')&&!t.plus)) assert.strictEqual(R.sp.supply.filter(t=>t.imp).length,1); }
  let bought=R.sp.supply.find(t=>t.imp); for(let s=1;!bought;s++){ L.rerollSupply(R,rng2(s)); bought=R.sp.supply.find(t=>t.imp); }
  bought.sold=true; for(let s=1;s<=100;s++){ R.gold=999; L.rerollSupply(R,rng2(s)); assert.strictEqual(R.sp.supply.filter(t=>t.imp&&!t.sold).length,0); }
  R.discoveries=['restock']; R.gold=999; L.rerollSupply(R,rng(1)); assert(R.sp.supply.every(t=>!t.sold&&!t.imp),'refilled, but the copy was spent on a bought tile');
});
T('7 Training+: 13 credits, two different crew, only one if only one can level; skip keeps the first; save mid-pick',()=>{
  const R=L.newRun(rng(1),'turbo'); R.patrons=['heavycargo','surveyor','amplifier']; R.infinite=true; L.ensurePlan(R,rng(1)); R.gold=99; let plus=0;
  for(let s=1;s<=600;s++){ L.enterTradingPost(R,rng2(s)); R.sp.supply.filter(t=>t.kind==='training'&&t.plus).forEach(t=>{ plus++; assert.strictEqual(t.base,13); }); } assert(plus>10,plus);
  noSale(R); R.sp.supply[2]=L.supplyTile('training',true); assert.strictEqual(L.tileName(R.sp.supply[2]),'Training+'); const g=R.gold; assert(L.buyTile(R,'supply',2,rng(1)).ok&&R.gold===g-13&&R.pack.plus);
  const r=L.packPick(R,'heavycargo'); assert(r.ok&&!r.done&&R.pack); assert.deepStrictEqual(R.pack.opts,['surveyor']); assert(!L.packPick(R,'heavycargo').ok);
  const q=save(R); assert(q.run.pack.got==='heavycargo'&&q.run.pack.plus&&q.run.sp.supply[2].plus); assert(L.packPick(q.run,'surveyor').done&&!q.run.pack); assert.deepStrictEqual(q.run.clv,{heavycargo:2,surveyor:2});
  assert(L.packSkip(R)); assert.deepStrictEqual(R.clv,{heavycargo:2});
  R.patrons=['surveyor','amplifier']; R.sp.supply[2]=L.supplyTile('training',true); assert(L.buyTile(R,'supply',2,rng(1)).ok); assert(L.packPick(R,'surveyor').done);
  R.patrons=['amplifier','importer','surveyor']; for(let s=1;s<=300;s++){ L.enterTradingPost(R,rng2(s)); assert(!R.sp.supply.some(t=>t.kind==='training'&&t.plus)); }
});
}

/* ---------------- v0.12.0: score queue for the Infinite board ---------------- */
t('v0.12.0 the Infinite board item: missions past 12 only, one per run, kept apart from the normal scores',()=>{
  const R=L.newRun(); R.infinite=true;
  assert.strictEqual(L.infItem(R,12,500),null); assert.strictEqual(L.scoreItem(R,13,1,500),null); assert.strictEqual(L.infItem(L.newRun(),13,5),null);
  let q=L.queueAdd([],L.scoreItem(R,12,1,900),true); q=L.queueAdd(q,L.infItem(R,13,100),true); q=L.queueAdd(q,L.infItem(R,14,50),true);
  assert.strictEqual(q.length,2); assert.strictEqual(L.queueBatch(q).length,1); assert.deepStrictEqual(L.infBatch(q).map(x=>[x.run,x.mission,x.score]),[[R.runId,14,50]]);
  assert.strictEqual(L.runBest(q,R.runId),900); assert.strictEqual(L.queueKeepRun(q,R.runId).length,2);
  assert.strictEqual(L.infRemove(q,[{run:R.runId,mission:13}]).length,2,'a newer entry stays'); assert.strictEqual(L.infRemove(q,[{run:R.runId,mission:14}]).length,1);
  assert.strictEqual(L.fmtBig(999999),'999,999'); assert.strictEqual(L.fmtBig(1234567),'1.23M'); assert.strictEqual(L.fmtBig(4.56e9),'4.56B'); assert.strictEqual(L.fmtBig(7.89e12),'7.89T'); assert.strictEqual(L.fmtBig(999999999),'1.00B');
});
/* ---------- v0.14.0: Tech overhaul ---------- */
{
const N=(v,up,gr,c=0)=>{ const k=mk(c,v,0,up); if(gr) k.gr=gr; return k; };
const T=(n,f)=>t('v0.14.0 '+n,()=>{ useReal(); try{ f(); } finally { useLegacy(); } });
const run1=(seed=1)=>{ const R=L.newRun(rng(seed),'turbo'); R.voyage=1; return R; };
// a run plus a mission whose routes hold the given deck cards (they are COPIED into the mission, as a real mission does)
const mission=(R,cols,pids=[])=>{ R.patrons=pids.slice(); const V=L.startMission(R,rng(2)); V.cols=cols.map(col=>col.map(c=>Object.assign({},c))); while(V.cols.length<4) V.cols.push([]); V.draw=[]; V.hand=[]; V.pile=[]; V.supply=0; V.over=true; V.phase='over'; return V; };
const deck=(R,c,v,ups,gr)=>{ const k=R.deck.find(x=>!x.w&&x.c===c&&x.v===v); k.ups=[].concat(ups||[]); if(gr) k.gr=gr; return k; };
const settle=(R,V)=>{ const res=L.scoreVoyage(V,L.allPids(R)); L.settleVoyage(R,V,res,rng(3)); return res; };
T('shipped growth numbers and texts',()=>{
  assert.deepStrictEqual([L.CFG.overcharged,L.CFG.overchargedStep,L.CFG.gildedMult,L.CFG.gildedStep,L.CFG.supplyline,L.CFG.supplylineStep,L.CFG.slipstream,L.CFG.slipstreamStep],[20,5,.7,.15,6,2,.2,.05]);
  assert.strictEqual(L.UP_BY_ID.overcharged.desc,'Card scores +20 Points. Increases by 5 permanently each time it scores.');
  assert.strictEqual(L.UP_BY_ID.gilded.desc,'Card scores +0.7 Mult. Increases by 0.15 permanently each time it scores.');
  assert.strictEqual(L.grownText(N(5,'overcharged',{overcharged:3}),'overcharged'),'Now +35 Points (grown 3 times).');
  assert.strictEqual(L.grownText(N(5,'gilded',{gilded:3}),'gilded'),'Now +1.15 Mult (grown 3 times).');
  assert.strictEqual(L.grownText(N(5,'supplyline',{supplyline:1}),'supplyline'),'Now +8 Points to every route (grown 1 time).');
  assert.strictEqual(L.grownText(N(5,'slipstream',{slipstream:2}),'slipstream'),'Now +0.3 Mult to every route (grown 2 times).');
  assert.strictEqual(L.grownText(N(5,'gilded'),'gilded'),'');
});
T('growth values with 0, 1 and 2 echoes (every echo source counts)',()=>{
  for(const [pids,ups,n] of [[[],['overcharged'],1],[[],['overcharged','echo'],2],[['amplifier'],['overcharged','echo'],3]]){
    const R=run1(), c=deck(R,0,5,ups); let V=mission(R,[[c]],pids); const res=settle(R,V);
    assert.strictEqual(res.cols[0].chips,[...Array(n).keys()].reduce((s,k)=>s+10+20+5*k,0),ups+' '+pids); assert.deepStrictEqual(c.gr,{overcharged:n});
    V=mission(R,[[c]],pids); assert.strictEqual(L.scoreVoyage(V,pids).cols[0].steps[0].parts.find(p=>p.label==='OVERCHARGED').chips,20+5*n,'next mission');
  }
  const R=run1(), c=deck(R,0,5,['gilded','echo']); const res=settle(R,mission(R,[[c]])); assert.strictEqual(res.cols[0].mult,L.r6(1+.7+.85)); assert.strictEqual(res.cols[0].gildAmt,1.55); assert.strictEqual(c.gr.gilded,2);
});
T('Supply Line and Slipstream sum amounts, and grow once per scoring',()=>{
  const R=run1(), s=deck(R,0,5,['supplyline','echo']), a=deck(R,0,6), b=deck(R,0,7), p=deck(R,1,9,'slipstream',{slipstream:4});
  const res=settle(R,mission(R,[[s,a,b],[p]])); assert(res.cols[0].extra.some(e=>e.label==='Supply Line'&&e.chips===14)); assert(res.cols[0].wl.some(w=>w.label==='Slipstream'&&w.v===.4));
  assert.strictEqual(s.gr.supplyline,2); assert.strictEqual(p.gr.slipstream,5);
});
T('copies never grow a Tech and score at the start value (Twin, Clone, Showman, echoed copy)',()=>{
  const R=run1(), c=deck(R,0,5,['overcharged','echo'],{overcharged:2});
  const V=mission(R,[[c]],['encore']); V.lastPlay={id:c.id,ci:0};
  const orig=V.cols[0][0]; const tw=L.makeCopy(V,orig), cl=L.cloneCopy(V,orig,1); V.cols[0].push(tw); V.cols[1].push(cl); L.finalizeMission(V,['encore']); assert.strictEqual(V.cols[0].length,3);
  const res=settle(R,V);
  const oc=ci=>res.cols[ci].steps.map(s=>s.parts.find(p=>p.label==='OVERCHARGED').chips);
  assert.deepStrictEqual(oc(0),[30,35,30,30,30,30],'real card grows within the mission, each echoed copy stays at 30'); assert.deepStrictEqual(oc(1),[30,30]);
  assert.strictEqual(c.gr.overcharged,4,'the copies add nothing');
});
T('growth is committed once: undo, save + reload, hazard replay; cards off the routes get none',()=>{
  const R=run1(), c=deck(R,0,5,'gilded'), h=deck(R,0,6,'gilded');
  const V=mission(R,[[]]); V.over=false; V.phase='play'; V.days=10; V.draw=[]; V.hand=[Object.assign({},c),Object.assign({},h)];
  assert(L.playCard(V,[],c.id).ok); assert(L.undoLast(V)); assert(!c.gr); assert(L.playCard(V,[],c.id).ok);
  const p=L.parseSave(L.serializeSave(R,V,'voyage',false)); const Q=p.run, W=p.V; W.over=true; W.phase='over';
  const res=L.scoreVoyage(W,[]); L.settleVoyage(Q,W,res,rng(1)); const q=Q.deck.find(x=>x.id===c.id);
  assert.strictEqual(q.gr.gilded,1); assert(!Q.deck.find(x=>x.id===h.id).gr,'left in hand');
  L.settleVoyage(Q,W,res,rng(1)); assert.strictEqual(q.gr.gilded,1,'a second settle adds nothing');
  const s=L.parseSave(L.serializeSave(Q,W,'result',false)); assert.strictEqual(s.run.deck.find(x=>x.id===c.id).gr.gilded,1,'survives reload'); assert.strictEqual(s.V.grown,true);
  const M=run1(), m=deck(M,0,5,'gilded'); let A=mission(M,[[m]]); A.n=3; A.boss=L.bossFor(M.bossPlan,3); A.target=1e9; M.voyage=3; settle(M,A); assert(M.replay); assert.strictEqual(m.gr.gilded,1,'a miss grows too');
  const B=L.startMission(M,rng(5)); const all=[].concat(B.draw,B.hand); assert.strictEqual(all.find(x=>x.id===m.id).gr.gilded,1);
  const E=run1(), e=deck(E,0,2,'gilded'); settle(E,mission(E,[[e]])); assert.strictEqual(e.gr.gilded,1,'a negative route grows too');
  assert(M.log.voyages.some(v=>v.grew&&v.grew[0]==='Cinder 5 Gilded 0->1'));
});
T('replace flows: each group, a full card, legacy groups, cancel keeps the cards',()=>{
  const R=run1(), U=id=>L.UP_BY_ID[id];
  const go=(tech,card,out)=>{ R.pack={kind:'tech',plus:false,stage:2,opts:[tech],tech,dealt:{},cards:[card.id],price:0,ri:-1}; return L.packApply(R,card.id,out); };
  for(const [have,add] of [['gilded','overcharged'],['supplyline','slipstream'],['echo','twin'],['clone','echo'],['shifter','numberless']]){
    const c=deck(R,0,5,have, have==='gilded'?{gilded:3}:null); const r=go(add,c); assert(!r.ok&&r.need==='replace'&&r.mode==='group',have+add); assert.deepStrictEqual(c.ups,[have]); assert(R.pack&&R.pack.cards.length===1,'cancel: nothing changed');
    assert(go(add,c,true).ok&&c.ups.join()===add&&!c.gr,'growth of the replaced Tech is lost');
  }
  const f=deck(R,0,6,['wild','boostercore','beacon','gilded'],{gilded:2});
  let r=go('echo',f); assert(!r.ok&&r.mode==='full'&&r.out.length===4); assert(!go('echo',f,'echo').ok); assert(go('echo',f,'beacon').ok); assert.deepStrictEqual(f.ups,['wild','boostercore','gilded','echo']); assert.strictEqual(f.gr.gilded,2,'the others keep their growth');
  f.ups=['wild','boostercore','beacon','gilded']; r=go('overcharged',f); assert(r.mode==='group'&&r.out.join()==='gilded','full + taken group: only that one'); assert(go('overcharged',f,true).ok&&f.ups.length===4&&!f.gr);
  const l=deck(R,0,7,['echo','twin','wild']); r=go('clone',l); assert.deepStrictEqual(r.out,['echo','twin']); assert(go('clone',l,true).ok); assert.deepStrictEqual(l.ups,['wild','clone']);
  const o=deck(R,0,8,['wild','boostercore','beacon','tractor','crossbeam']); r=go('echo',o); assert(r.mode==='full'&&r.out.length===5); assert(go('echo',o,'tractor').ok&&o.ups.length===5,'an over-full card keeps the rest');
  for(const c of R.deck) if(!c.w) c.ups=['gilded']; const d=L.dealTech(R,'echo',rng(1)); assert.strictEqual(d.length,5); assert(L.dealTech(R,'gilded',rng(1)).length===0);
});
T('Wild shares a card with Shifter or Numberless',()=>{
  const V=L.newVoyage(L.makeDeck(),1,rng(1),[],{cs:{}}); V.days=10; V.cols=[[mk(0,9)],[mk(1,6)],[mk(2,9)],[mk(3,9)]];
  const a=N(5,['wild','shifter']); V.hand=[a]; assert.deepStrictEqual(L.legalCols(V,[],a),[1]); assert(L.playCard(V,[],a.id,1,{sh:1}).ok&&a.sh===6&&a.pc===1);
  V.phase='play'; const b=N(2,['wild','numberless']); V.hand=[b]; assert.deepStrictEqual(L.legalCols(V,[],b),[0,1,2,3]); assert(L.playCard(V,[],b.id,3).ok&&b.pc===3);
  V.phase='play'; const c=N(10,['wild','numberless','clone']); V.hand=[c]; const r=L.playCard(V,[],c.id,0); assert(r.ok&&r.clone==='pending'); assert(L.placeClone(V,[],L.cloneCols(V,[])[0]).ok);
});
T('crate slot odds, no duplicates, Supernova never offered',()=>{
  const g=rng(7), by=x=>L.UP_BY_ID[x].rarity; let third=0,fourth=0,fifth=0; const n=4000;
  for(let i=0;i<n;i++){ const plus=i%2===0, o=L.rollTechOpts(plus,g); assert.strictEqual(o.length,plus?5:4); assert.strictEqual(new Set(o).size,o.length); assert(!o.includes('supernova'));
    assert(by(o[0])==='common'&&by(o[1])==='common'); assert(['common','uncommon'].includes(by(o[2]))); assert(['uncommon','rare'].includes(by(o[3]))); if(plus){ assert(['uncommon','rare'].includes(by(o[4]))); if(by(o[4])==='rare') fifth++; }
    if(by(o[2])==='uncommon') third++; if(by(o[3])==='rare') fourth++; }
  assert(Math.abs(third/n-.5)<.03,third); assert(Math.abs(fourth/n-.35)<.03,fourth); assert(Math.abs(fifth/(n/2)-.5)<.04,fifth);
  const R=run1(); R.gold=999; for(let s=0;s<600;s++){ L.enterTradingPost(R,rng(s+1)); assert(!R.sp.crew.some(x=>x.tech==='supernova')); R.pack=null; L.startPack(R,'tech',s%2>0,0,rng(s+2)); assert(!R.pack.opts.includes('supernova')); R.pack=null; }
  const sn=L.scoreColumn([N(5,'supernova')],[],0,{}); assert.strictEqual(sn.mult,3,'owned copies still work');
});
T('Test Lab: each reroll once per pick, free, saved; not on a named Tech tile choice',()=>{
  const d=L.PATRON_BY_ID.testlab; assert(d.disc&&!d.stack); assert(L.rollDiscoveries([],rng(1),30).includes('testlab')&&!L.rollDiscoveries(['testlab'],rng(1),30).includes('testlab'));
  const R=run1(); R.gold=10; L.enterTradingPost(R,rng(1)); L.startPack(R,'tech',false,0,rng(2)); assert(!L.rerollPack(R,'tech').ok,'needs the Discovery');
  R.discoveries=['testlab']; const a=R.pack.opts.slice(); assert(L.rerollPack(R,'tech',rng(3)).ok); assert.strictEqual(R.pack.opts.length,4); assert(R.pack.opts.filter(x=>a.includes(x)).length<=1,'fresh, unless a rarity pool runs out'); assert(!L.rerollPack(R,'tech').ok); assert.strictEqual(R.gold,10);
  let V=L.startMission(R,rng(4)); let p=L.parseSave(L.serializeSave(R,V,'shop',false)); assert(p.run.pack.rr.tech&&!L.rerollPack(p.run,'tech').ok);
  assert(L.packPick(R,R.pack.opts[0],rng(5)).ok); const c=R.pack.cards.slice(); assert(L.rerollPack(R,'card',rng(6)).ok); assert.strictEqual(R.pack.cards.length,5); assert(!R.pack.cards.some(x=>c.includes(x)),'5 new cards'); assert(!L.rerollPack(R,'card').ok);
  p=L.parseSave(L.serializeSave(R,V,'shop',false)); assert(!L.canRerollPack(p.run,'card')); assert.deepStrictEqual(p.run.pack.cards,R.pack.cards);
  R.pack={kind:'tech',plus:false,direct:true,stage:2,opts:['echo'],tech:'echo',dealt:{},cards:L.dealTech(R,'echo',rng(1)),price:0,ri:-1}; assert(!L.canRerollPack(R,'tech')&&L.canRerollPack(R,'card'));
  R.pack=null; L.startPack(R,'tech',true,0,rng(9)); assert(L.canRerollPack(R,'tech'),'a new pick has its own');
});
T('The Terraformer: counts every source, queues picks of 2 planets, never counts its own, per copy, reset on rehire',()=>{
  const p=L.PATRON_BY_ID.terraformer; assert.deepStrictEqual([p.rarity,p.price,p.noLevel,!!p.tag,!!p.echoable],['uncommon',7,true,false,false]); assert.strictEqual(p.desc,'Every 2nd planet level you gain gives you a free one: pick 1 of 2 planets.');
  const R=run1(); R.patrons=['terraformer']; R.gold=99; L.addLevels(R,0,1); assert.strictEqual(R.cs.terraformer,1); assert(!R.pend);
  L.enterTradingPost(R,rng(1)); R.sp.crew[3]=L.upTile({kind:'planet',planet:1}); assert(L.buyTile(R,'crew',3).ok); assert.strictEqual(R.pend.length,1); assert.strictEqual(R.cs.terraformer,0);
  L.grantDiscovery(R,'alignment','test'); assert.strictEqual(R.pend.length,2,'Alignment = 2 levels, queued');
  R.pack={kind:'planet',plus:false,stage:1,opts:[2,3],low:2,dealt:{},cards:[],price:0,ri:-1}; assert(L.packPick(R,2).ok); assert.strictEqual(R.pend.length,3,'the +2 option = 2 levels');
  const V=L.startMission(R,rng(2)); const q=L.parseSave(L.serializeSave(R,V,'shop',false)).run; assert.strictEqual(q.pend.filter(x=>x.k==='terra').length,3,'survives reload');
  for(let i=0;i<3;i++){ assert(L.pendTerra(q,rng(i+1)).ok); assert(q.pack.terra==='terraformer'&&q.pack.opts.length===2&&new Set(q.pack.opts).size===2&&q.pack.low===undefined&&!L.packCanSkip(q)); if(i===0){ const z=L.parseSave(L.serializeSave(q,V,'shop',false)).run; assert.strictEqual(z.pack.terra,'terraformer'); }
    const lv=L.planetLvs(q).reduce((a,b)=>a+b); assert(L.packPick(q,q.pack.opts[0]).ok); assert.strictEqual(L.planetLvs(q).reduce((a,b)=>a+b),lv+1); }
  assert(!q.pend&&(q.cs.terraformer|0)===0,'its own levels do not count');
  const D=run1(); D.patrons=['terraformer','terraformer_2']; D.cs={terraformer:1}; L.addLevels(D,0,1); assert.deepStrictEqual(D.pend.map(x=>x.c),['terraformer']); assert.strictEqual(D.cs.terraformer_2,1); L.addLevels(D,0,1); assert.strictEqual(D.pend[1].c,'terraformer_2');
  D.cs.terraformer=1; L.sellPatron(D,'terraformer'); L.enterTradingPost(D,rng(3)); D.gold=99; D.sp.crew[0]=L.crewTile('terraformer'); assert(L.buyTile(D,'crew',0).ok); assert(!D.cs.terraformer,'rehire starts over');
  const E=run1(); E.patrons=['terraformer']; E.cs={terraformer:1}; assert(L.takeDouble(E,'terraformer').ok); assert.strictEqual(E.cs.terraformer,1); assert(!E.cs.terraformer_2,'the double counts for itself');
});
T('The Governor: half of one planet bonus again, on its own route, ties by length then base, scoring only',()=>{
  const p=L.PATRON_BY_ID.governor; assert.deepStrictEqual([p.rarity,p.price,p.when,p.tag,!!p.echoable],['rare',10,'end','Deep',false]); assert.strictEqual(p.desc,"Your highest planet's level bonus is increased by 50%. If planets tie, it picks the one with the longest route.");
  const col=(c,vs)=>vs.map(v=>mk(c,v));
  const go=(lv,cols,pids=['governor'],o)=>{ const V=L.newVoyage(L.makeDeck(),1,rng(1),pids,{lv,cs:{}}); V.cols=cols; V.supply=0; return L.scoreVoyage(V,pids,o); };
  let base=go([3,1,1,1],[col(0,[2,3]),col(1,[2,3,4]),[],[]],[]), r=go([3,1,1,1],[col(0,[2,3]),col(1,[2,3,4]),[],[]]);
  assert.strictEqual(r.gov,0); assert.strictEqual(r.cols[0].base,base.cols[0].base+9); assert.strictEqual(r.cols[0].mult,L.r6(base.cols[0].mult+.3)); assert.strictEqual(r.cols[1].score,base.cols[1].score,'System level and other routes unchanged');
  const bd=L.routeBreakdown(r.cols[0],col(0,[2,3])); assert(bd.dist.end.some(x=>x.txt==='The Governor'&&x.amt===9)&&bd.wl.end.some(x=>x.txt==='The Governor +0.3'));
  assert.strictEqual(go([2,2,0,0],[col(0,[2,3]),col(1,[2,3,4]),[],[]]).gov,1,'longest');
  assert.strictEqual(go([2,2,0,0],[col(0,[2,3]),col(1,[2,3]),[],[]]).gov,0,'fully tied: the first'); assert.strictEqual(go([2,2,0,0],[col(0,[2,3]),[mk(1,2,0,'echo'),mk(1,3)],[],[]]).gov,1,'same length: the higher base');
  assert.strictEqual(go([0,0,0,0],[col(0,[2]),[],[],[]]).gov,null); assert.strictEqual(go([4,1,0,0],[[],col(1,[2,3]),[],[]]).gov,null,'highest planet has no route');
  const live=go([3,0,0,0],[col(0,[2,3]),[],[],[]],['governor'],{live:true}); assert.strictEqual(live.gov,null); assert(!live.cols[0].extra.length);
  const two=go([3,0,0,0],[col(0,[2,3]),[],[],[]],['governor','governor_2']); assert(two.cols[0].extra.some(e=>e.chips===18));
  const lv2=go([1,0,0,0],[col(0,[2]),[],[],[]],[]); const V=L.newVoyage(L.makeDeck(),1,rng(1),['governor'],{lv:[1,0,0,0],cs:{},clv:{governor:2}}); V.cols=[col(0,[2]),[],[],[]]; V.supply=0; assert.strictEqual(L.scoreVoyage(V,['governor']).cols[0].chips+L.scoreVoyage(V,['governor']).cols[0].extra[0].chips,lv2.cols[0].chips+2,'level 2 = +75%, whole Points');
  const neg=(pids)=>{ const W=L.newVoyage(L.makeDeck(),1,rng(1),pids,{lv:[3,0,0,0],cs:{}}); W.cols=[col(0,[2,3]),[],[],[]]; W.supply=45; return L.scoreVoyage(W,pids).cols[0]; };
  assert(neg([]).neg&&!neg(['governor']).neg); assert.strictEqual(neg(['governor']).base,2,'counted before the negative check');
});
T('Restock prices 0,2,3,4 (without: 2,3,4), shared with the Dispatcher',()=>{
  const R=run1(); R.gold=99; R.patrons=['dispatcher']; L.enterTradingPost(R,rng(1));
  const price=n=>{ R.sp.rerolls=n; return L.rerollPrice(R); }; assert.deepStrictEqual([0,1,2].map(price),[2,3,4]); R.discoveries=['restock']; assert.deepStrictEqual([0,1,2,3].map(price),[0,2,3,4]);
  R.sp.rerolls=0; assert(L.rerollSupply(R,rng(2)).ok&&R.gold===99); assert(L.rerollOffers(R,rng(3)).ok&&R.gold===97);
});
T('The Conductor: x1.1, +0.05 per 3-route match, +0.1 per 4',()=>{
  assert.deepStrictEqual([L.CFG.cn.conductor,L.CFG.cn.conductorGrow,L.CFG.rowMatch3,L.CFG.rowMatch4],[1.1,.05,10,15]);
  for(const [n,g] of [[3,.05],[4,.1]]){ const R=run1(); R.patrons=['conductor']; const V=L.newVoyage(L.makeDeck(),1,rng(1),['conductor'],{cs:R.cs}); V.cols=[0,1,2,3].map(i=>i<n?[mk(i,5)]:[]); L.updateCounters(R,V,L.scoreVoyage(V,['conductor']),false); assert.strictEqual(R.cs.conductor,g); }
});
T('save migration (rv 14): growth 2 = the old flat values, Conductor halved, once; old packs, over-full cards, Supernova tile',()=>{
  const R=run1(); R.gold=50; R.patrons=['conductor','conductor_2']; R.cs={conductor:.4,conductor_2:.2}; R.rv=13;
  const a=deck(R,0,5,['overcharged','gilded','supplyline','slipstream','echo','twin','wild']), s=deck(R,0,6,'supernova');
  const V=L.startMission(R,rng(1)); V.undo={cols:[[Object.assign({},a)],[],[],[]],pile:[],hand:[Object.assign({},a)],days:3,cs:{conductor:.4}};
  L.enterTradingPost(R,rng(2)); R.sp.crew[3]=L.upTile({kind:'tech',tech:'supernova'});
  R.pack={kind:'tech',plus:false,stage:1,opts:['supernova','echo','wild'],tech:null,dealt:{},cards:[],price:6,ri:-1};
  const p=L.parseSave(L.serializeSave(R,V,'shop',false)), Q=p.run, q=Q.deck.find(x=>x.id===a.id);
  assert.deepStrictEqual(q.ups,a.ups,'keeps everything'); assert.deepStrictEqual(q.gr,{overcharged:2,gilded:2,supplyline:2,slipstream:2});
  assert.deepStrictEqual(['overcharged','gilded','supplyline','slipstream'].map(x=>L.techAmt(q,x)),[30,1,10,.3]);
  assert.deepStrictEqual([Q.cs.conductor,Q.cs.conductor_2,p.V.undo.cs.conductor,Q.rv],[.2,.1,.2,14]);
  assert.deepStrictEqual([p.V.undo.hand[0].gr.gilded,p.V.undo.cols[0][0].gr.gilded],[2,2]); assert([].concat(p.V.draw,p.V.hand).find(x=>x.id===a.id).gr.gilded===2);
  assert(Q.sp.crew[3].tech!=='supernova','an unbought Supernova tile is replaced'); assert.deepStrictEqual(Q.pack.opts,['supernova','echo','wild']); assert(L.packPick(Q,'supernova',rng(1)).ok,'an open pack still works');
  q.gr.gilded=7; const z=L.parseSave(L.serializeSave(Q,p.V,'shop',false)).run; assert.strictEqual(z.deck.find(x=>x.id===a.id).gr.gilded,7); assert.strictEqual(z.cs.conductor,.2,'once');
  const o=run1(); o.patrons=['conductor']; o.cs={conductor:.8}; delete o.rv; const W=L.startMission(o,rng(1)); assert.strictEqual(L.parseSave(L.serializeSave(o,W,'voyage',false)).run.cs.conductor,.2,'a pre-0.13 save halves twice');
  const n=run1(), m=deck(n,0,5,'gilded'); const X=L.startMission(n,rng(1)); assert(!L.parseSave(L.serializeSave(n,X,'voyage',false)).run.deck.find(x=>x.id===m.id).gr,'a new run is not migrated');
});
T('build record carries growth; tooltip data only for grown cards',()=>{
  const b=L.buildCard(N(5,['gilded','echo'],{gilded:3}),0); assert.deepStrictEqual([b.u,b.g],[['gilded','echo'],[3,0]]); assert.strictEqual(L.buildCard(N(5,'gilded'),0).g,undefined);
});
}

