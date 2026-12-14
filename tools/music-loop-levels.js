// Measures the music loop tool offline: per-option loudness (ear-weighted RMS) and full-mix peak before the limiter.
// Usage: NODE_PATH=$(npm root -g) node tools/music-loop-levels.js [path/to/tool.html]
// Needs Playwright with Chromium. The tool must expose: S, build(), stepAt(t,s,bar), A, N, LIM, OG, LAYERS, OPTS.
const {chromium}=require('playwright');const path=require('path');
const file='file://'+path.resolve(process.argv[2]||path.join(__dirname,'music-loop-tool.html'));
(async()=>{const b=await chromium.launch(),p=await b.newPage();await p.goto(file);
const r=await p.evaluate(async()=>{const S=__tool.S,K=LAYERS.map(l=>l[0]),sr=44100,secs=16;
 async function render(set,weighted){S.master=100;S.build.on=false;set();
  window.AudioContext=function(){return new OfflineAudioContext(1,sr*secs,sr)};A=null;build();N.disconnect();
  const pre=A.createGain();pre.gain.value=LIM;N.connect(pre);let last=pre; // undo /LIM: measure the limiter's input
  if(weighted){const hp=A.createBiquadFilter();hp.type='highpass';hp.frequency.value=60;hp.Q.value=.5;
   const sh=A.createBiquadFilter();sh.type='highshelf';sh.frequency.value=1500;sh.gain.value=4;pre.connect(hp);hp.connect(sh);last=sh;}
  last.connect(A.destination);applyAll();
  const sd=60/S.bpm/4;let t=.05;for(let bn=0;bn<8;bn++)for(let s=0;s<16;s++){stepAt(t,s,bn);t+=sd;}
  const d=(await A.startRendering()).getChannelData(0),a=Math.floor(sr*.5),e=d.length-sr;let pk=0,ss=0;
  for(let i=a;i<e;i++){pk=Math.max(pk,Math.abs(d[i]));ss+=d[i]*d[i];}return {pk,rms:Math.sqrt(ss/(e-a))};}
 const out={options:{},mix:[]};
 for(const k of K){out.options[k]=[];for(let o=0;o<OPTS[k].length;o++){
  const m=await render(()=>K.forEach(j=>{S.layers[j].m=j===k?0:1;S.layers[j].v=100;S.layers[j].o=j===k?o:0;}),true);
  out.options[k].push(+m.rms.toFixed(4));}}
 // full mix, everything at 100: all option-0 plus each track's loudest-peak option in turn
 for(let trial=0;trial<=K.length;trial++){const c=K.map((k,i)=>i<trial?OPTS[k].length-1:0);
  const m=await render(()=>K.forEach((j,i)=>{S.layers[j].m=0;S.layers[j].v=100;S.layers[j].o=c[i];}),false);
  out.mix.push(c.join('')+' peak '+m.pk.toFixed(2));}
 return out;});
console.log('Ear-weighted RMS per option (each row should be nearly equal; already includes OG trims):');
for(const k in r.options){const v=r.options[k],base=v[0];console.log(' ',k.padEnd(6),v.join('  '),' -> multiply OG by',v.map(x=>(base/x).toFixed(3)).join(','));}
console.log('Full-mix peak at the limiter input (keep under LIM):');r.mix.forEach(x=>console.log(' ',x));
await b.close();})();
