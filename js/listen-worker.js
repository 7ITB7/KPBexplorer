'use strict';
/* The reading voice. Runs off the main thread so the app stays smooth, and keeps going while the phone is locked.
   text -> sounds (listen-text.js) -> voice model -> tone controls -> small Opus packets for the player.
   Two open models, both Apache 2.0: Kokoro-82M (27 voices) and Paradee-8M, a small copy of four of them. */
importScripts('listen-text.js','../vendor/ort/ort.wasm.min.js');
const SR=24000, LT=self.LText;
let BASE='', ORTOK=null, STY=null; const SES={};
const post=(m,t)=>self.postMessage(m,t||[]);

/* ---------- getting the files, with progress; they stay in the app's own store ---------- */
async function grab(name,onbytes){
  const u=new URL('data/voice1/'+name,BASE).href; let c=null; try{c=await caches.open('chaqar-data')}catch(e){}
  if(c){const hit=await c.match(u,{ignoreSearch:true}); if(hit){const b=await hit.arrayBuffer(); onbytes&&onbytes(b.byteLength); return b}}
  for(let tr=0;;tr++) try{
    const r=await fetch(u); if(!r.ok) throw Error('http '+r.status);
    const rd=r.body.getReader(), parts=[]; let n=0; for(;;){const {done,value}=await rd.read(); if(done) break; parts.push(value); n+=value.length; onbytes&&onbytes(value.length)}
    const len=+r.headers.get('content-length')||0; if(len&&!r.headers.get('content-encoding')&&n<len){onbytes&&onbytes(-n); throw Error('cut short')}
    const b=await new Blob(parts).arrayBuffer(); if(c&&!await c.match(u,{ignoreSearch:true})) try{await c.put(u,new Response(b.slice(0),{headers:{'content-type':name.endsWith('.txt')?'text/plain':'application/octet-stream'}}))}catch(e){}
    return b }
  catch(e){ if(tr>=3) throw e; await new Promise(r=>setTimeout(r,800*(tr+1))) }
}
async function engine(onb){ if(ORTOK) return ORTOK; return ORTOK=(async()=>{ const z=await grab('engine.bin',onb);
  ort.env.wasm.wasmBinary=await new Response(new Blob([z]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  ort.env.wasm.wasmPaths={mjs:new URL('vendor/ort/ort-wasm-simd-threaded.mjs',BASE).href}; ort.env.wasm.numThreads=self.crossOriginIsolated?Math.min(4,navigator.hardwareConcurrency||1):1; ort.env.logLevel='error' })().catch(e=>{ORTOK=null; throw e}) }
const LEXGOT={};
async function lexicon(acc,old){ for(const f of old?[acc,acc+'-old']:[acc]) if(!LEXGOT[f]){ LT.addLex(acc,new TextDecoder().decode(await grab('lex-'+f+'.txt'))); LEXGOT[f]=1 } }
const OPT={executionProviders:['wasm'],graphOptimizationLevel:'all',extra:{session:{disable_quant_qdq:'1'}}};
async function load(pack,say){
  if(SES[pack]) return; let got=0; const on=n=>{got+=n; say&&say(got)};
  await engine(on);
  if(pack==='light'){ const m=await grab('light.bin',on); SES.light=await ort.InferenceSession.create(m,OPT) }
  else { const ps=[]; for(let i=1;i<5;i++) ps.push(await grab(`full-${i}.bin`,on)); STY=new Uint16Array(await grab('styles.bin',on));
    let n=0; ps.forEach(p=>n+=p.byteLength); const m=new Uint8Array(n); n=0; ps.forEach((p,i)=>{m.set(new Uint8Array(p),n); n+=p.byteLength; ps[i]=null}); 
    if(SES.light){try{await SES.light.release()}catch(e){} SES.light=null}
    SES.full=await ort.InferenceSession.create(m,OPT) }
}

/* ---------- voices ---------- */
const FULL='af_alloy af_aoede af_bella af_heart af_jessica af_kore af_nicole af_nova af_river af_sarah af_sky am_adam am_echo am_eric am_fenrir am_liam am_michael am_onyx am_puck bf_alice bf_emma bf_isabella bf_lily bm_daniel bm_fable bm_george bm_lewis'.split(' ');
const LIGHT=['af_heart','bf_isabella','am_puck','bm_fable'];
const h2f=h=>{const s=h&0x8000?-1:1, e=h>>10&31, f=h&1023; return e===0?s*f*5.960464477539063e-8:s*Math.pow(2,e-15)*(1+f/1024)};
const ROWS=39, STEP=8;
/* the large model has a style for every length of sentence; stored every 8th length and blended between */
function styleOf(id,len){ const v=FULL.indexOf(id), x=Math.min(ROWS-1.001,len/STEP), i=x|0, f=x-i, o=new Float32Array(256), a=(v*ROWS+i)*256; for(let k=0;k<256;k++) o[k]=h2f(STY[a+k])*(1-f)+h2f(STY[a+256+k])*f; return o }
const f1=v=>new ort.Tensor('float32',Float32Array.of(v),[1]);
async function speak(ph,v,speed,pitch,expr){
  const a=LT.ids(ph), x=new ort.Tensor('int64',BigInt64Array.from(a,BigInt),[1,a.length]), mix=v.id2&&v.mix?v.mix:0;
  let s=SES[v.pack], feeds;
  if(v.pack==='light'){ const w=new Float32Array(8); w[LIGHT.indexOf(v.id)]+=1-mix; if(mix) w[LIGHT.indexOf(v.id2)]+=mix; feeds={input_ids:x,voicew:new ort.Tensor('float32',w,[1,8])} }
  else { const st=styleOf(v.id,a.length-3); if(mix){const b=styleOf(v.id2,a.length-3); for(let k=0;k<256;k++) st[k]=st[k]*(1-mix)+b[k]*mix} feeds={tokens:x,style:new ort.Tensor('float32',st,[1,256])} }
  Object.assign(feeds,{speed:f1(speed),pitch:f1(pitch),expr:f1(expr)});
  const r=await s.run(feeds), t=r[s.outputNames[0]], d=Float32Array.from(t.data); t.dispose&&t.dispose(); return d }

/* ---------- a loud fault must never reach a sleeping ear ---------- */
function faulty(d){ let pk=0, sum=0, sq=0, run=0, big=0; for(let i=0;i<d.length;i++){const v=d[i]; if(!(v>-9&&v<9)) return true; const a=Math.abs(v); if(a>pk) pk=a; sum+=v; sq+=v*v; if(i&&a>.2&&v===d[i-1]){if(++run>big) big=run} else run=0}
  const rms=Math.sqrt(sq/d.length); return pk>2.2||rms>.45||Math.abs(sum/d.length)>.08||big>40||pk<.004 }

/* ---------- tone ---------- */
const db=x=>Math.pow(10,x/20);
/* stretch or squeeze the whole voice: a bigger or smaller body. Pitch and pace are put back by the model itself. */
function resample(d,R){ if(Math.abs(R-1)<.002) return d; const n=Math.floor(d.length/R), o=new Float32Array(n), W=12, c=Math.min(1,1/R);
  for(let i=0;i<n;i++){ const p=i*R, k=Math.floor(p); let s=0, g=0; for(let j=k-W+1;j<=k+W;j++){ if(j<0||j>=d.length) continue; const t=(p-j), x=t*c*Math.PI, w=.5+.5*Math.cos(Math.PI*t/(W+1)), h=(Math.abs(x)<1e-6?1:Math.sin(x)/x)*w; s+=d[j]*h; g+=h } o[i]=g?s/g:0 } return o }
function trim(d){ let pk=0; for(let i=0;i<d.length;i+=2){const a=Math.abs(d[i]); if(a>pk) pk=a} const th=pk*.012, H=240; const loud=i=>{let m=0; for(let j=i;j<Math.min(d.length,i+H);j+=3) m=Math.max(m,Math.abs(d[j])); return m>th};
  let a=0, b=d.length-H; while(a<b&&!loud(a)) a+=H; while(b>a&&!loud(b)) b-=H; a=Math.max(0,a-H*3); b=Math.min(d.length,b+H*6); const o=d.slice(a,b); const f=Math.min(480,o.length>>2); for(let i=0;i<f;i++){o[i]*=i/f; o[o.length-1-i]*=i/f} return o }
/* loudness of the spoken parts only */
function level(d){ const H=480, e=[]; for(let i=0;i+H<=d.length;i+=H){let s=0; for(let j=0;j<H;j++) s+=d[i+j]*d[i+j]; e.push(s/H)} if(!e.length) return .05; const s=e.slice().sort((a,b)=>b-a), top=s.slice(0,Math.max(1,s.length*.6|0)); return Math.sqrt(top.reduce((a,b)=>a+b,0)/top.length)||.05 }
class Biquad{ constructor(t,f,g,q){ const A=Math.pow(10,g/40), w=2*Math.PI*f/SR, c=Math.cos(w), s=Math.sin(w), al=s/2/(q||.707), r=2*Math.sqrt(A)*al; let b0,b1,b2,a0,a1,a2;
    if(t==='ls'){b0=A*((A+1)-(A-1)*c+r);b1=2*A*((A-1)-(A+1)*c);b2=A*((A+1)-(A-1)*c-r);a0=(A+1)+(A-1)*c+r;a1=-2*((A-1)+(A+1)*c);a2=(A+1)+(A-1)*c-r}
    else if(t==='hs'){b0=A*((A+1)+(A-1)*c+r);b1=-2*A*((A-1)+(A+1)*c);b2=A*((A+1)+(A-1)*c-r);a0=(A+1)-(A-1)*c+r;a1=2*((A-1)-(A+1)*c);a2=(A+1)-(A-1)*c-r}
    else if(t==='pk'){b0=1+al*A;b1=-2*c;b2=1-al*A;a0=1+al/A;a1=-2*c;a2=1-al/A}
    else if(t==='lp'){b0=(1-c)/2;b1=1-c;b2=b0;a0=1+al;a1=-2*c;a2=1-al}
    else {b0=(1+c)/2;b1=-(1+c);b2=b0;a0=1+al;a1=-2*c;a2=1-al}
    this.k=[b0/a0,b1/a0,b2/a0,a1/a0,a2/a0]; this.x1=this.x2=this.y1=this.y2=0 }
  run(d){ const [b0,b1,b2,a1,a2]=this.k; let {x1,x2,y1,y2}=this; for(let i=0;i<d.length;i++){const x=d[i], y=b0*x+b1*x1+b2*x2-a1*y1-a2*y2; x2=x1;x1=x;y2=y1;y1=y;d[i]=y} this.x1=x1;this.x2=x2;this.y1=y1+1e-20;this.y2=y2; return d }
  one(x){ const k=this.k, y=k[0]*x+k[1]*this.x1+k[2]*this.x2-k[3]*this.y1-k[4]*this.y2; this.x2=this.x1;this.x1=x;this.y2=this.y1;this.y1=y; return y } }
/* quiet background: generated, never recorded, so it has no loop */
class Bed{ constructor(kind,vol){ this.kind=kind; this.g=kind&&kind!=='none'?db(-46+vol*.28):0; this.t=0; this.b=0; this.sw=Math.random()*6; this.per=10; this.hp=new Biquad('hp',kind==='rain'?500:95,0); this.lp=new Biquad('lp',kind==='rain'?5200:kind==='waves'?1500:420,0); this.lp2=new Biquad('lp',kind==='waves'?2600:600,0); this.drop=0; this.da=0; this.p=[0,0,0]; this.seed=(Math.random()*4e9)>>>0||1 }
  rnd(){ let s=this.seed; s^=s<<13; s>>>=0; s^=s>>>17; s^=s<<5; s>>>=0; this.seed=s; return s/2147483648-1 }
  one(){ const w=this.rnd(); /* a breath of noise far below hearing keeps the phone treating this as sound, so it is not put to sleep between verses */ const floor=w*.0009; if(!this.g) return floor;
    const p=this.p; p[0]=.99765*p[0]+w*.099046; p[1]=.963*p[1]+w*.2965164; p[2]=.57*p[2]+w*1.0526913; const pink=(p[0]+p[1]+p[2]+w*.1848)*.18; this.t+=1/SR;
    if(this.kind==='rain'){ if(this.rnd()>.99955){this.da=.5+.5*Math.abs(w)} this.da*=.9965; return floor+this.g*this.lp.one(this.hp.one(pink*(1+.16*Math.sin(this.t*.31)+.1*Math.sin(this.t*.083+1))+w*this.da*.35))*1.5 }
    if(this.kind==='waves'){ this.sw+=1/SR/this.per; if(this.sw>=1){this.sw-=Math.floor(this.sw); this.per=8.5+Math.abs(this.rnd())*5} const s=this.sw, e=s<.38?Math.pow(s/.38,2.2):Math.pow(1-(s-.38)/.62,1.7); return floor+this.g*(this.lp.one(pink)*(.18+1.5*e)+this.lp2.one(pink)*e*e*.5) }
    this.b=this.b*.996+w*.05; return floor+this.g*this.lp.one(this.hp.one(this.b))*4.2 } }
class Room{ constructor(a){ this.wet=a*.34; this.c=[1187,1301,1423,1559,1667,1811].map((n,i)=>({b:new Float32Array(Math.round(n*(.55+a*.75))),i:0,l:0})); this.ap=[331,113].map(n=>({b:new Float32Array(n),i:0})); this.fb=.62+a*.24; this.pre=new Float32Array(Math.round(SR*(.008+a*.022))); this.pi=0 }
  one(x){ const p=this.pre, d=p[this.pi]; p[this.pi]=x; if(++this.pi>=p.length) this.pi=0; let s=0; for(const c of this.c){const y=c.b[c.i]; c.l=y*.62+c.l*.38; c.b[c.i]=d*.24+c.l*this.fb; if(++c.i>=c.b.length) c.i=0; s+=y} for(const a of this.ap){const y=a.b[a.i], v=s+y*.5; a.b[a.i]=v; s=y-v*.5; if(++a.i>=a.b.length) a.i=0} return x*(1-this.wet*.35)+s*this.wet } }
/* everything that happens to the voice after the model. Keeps its state, so one breath flows into the next. */
class Chain{ constructor(k,bed){ const w=k.warm/100, s=k.soft/100; this.k=k; this.g=0; this.f=[];
    this.f.push(new Biquad('hp',62,0)); if(w>0) this.f.push(new Biquad('ls',260,w*8),new Biquad('pk',2900,-w*4.5,.8)); if(w<0) this.f.push(new Biquad('ls',260,w*9),new Biquad('pk',3000,-w*3.5,.8));
    if(s>0) this.f.push(new Biquad('hs',2600,-s*13,.6),new Biquad('hs',6200,-s*9,.6)); this.s=s; this.env=0; this.de=new Biquad('hp',5200,0); this.denv=0; this.room=k.room>0?new Room(k.room/100):null; this.bed=new Bed(bed&&bed.kind,bed&&bed.vol||0) }
  run(d,tail){ const T=.0785; /* -22 dB */ for(const f of this.f) f.run(d); let g=Math.min(4,Math.max(.25,T/level(d))); if(this.g) g=d.length<SR*.9?this.g:Math.sqrt(g*this.g); this.g=g; const n=Math.ceil((d.length+tail)/480)*480, o=new Float32Array(n), s=this.s, cr=s*.55; let env=this.env, dv=this.denv;
    for(let i=0;i<n;i++){ let x=i<d.length?d[i]*g:0; const a=Math.abs(x); env=a>env?env+(a-env)*.02:env+(a-env)*.0004; if(s&&env>.05) x*=Math.pow(.05/env,cr)*(1+s*.35); if(s){const h=this.de.one(x), ha=Math.abs(h); dv+=(ha-dv)*(ha>dv?.05:.002); if(dv>.012) x-=h*Math.min(.85,s*(1-.012/dv)*1.2)}
      if(this.room) x=this.room.one(x); x+=this.bed.one(); const q=Math.abs(x); if(q>.38) x=Math.sign(x)*(.38+.17*Math.tanh((q-.38)/.17)); o[i]=x } this.env=env; this.denv=dv; return o } }

/* ---------- one breath of text, voiced ---------- */
const KEEP=new Map();
async function voice(ph,v,k){ const R=Math.pow(2,-k.body/12), key=[ph,v.pack,v.id,v.id2||'',v.mix||0,k.pace,k.pitch,k.body,k.expr].join('|'); if(KEEP.has(key)) return KEEP.get(key).slice();
  const sp=k.pace/R, pit=Math.pow(2,k.pitch/12)/R, ex=k.expr/100; let d=await speak(ph,v,sp,pit,ex); if(faulty(d)){ d=await speak(ph,v,sp*1.02,pit,ex); if(faulty(d)) return null }
  d=trim(resample(d,R)); if(ph.length<400){KEEP.set(key,d.slice()); if(KEEP.size>14) KEEP.delete(KEEP.keys().next().value)} return d }

/* ---------- packets ---------- */
class Enc{ constructor(){ this.out=[]; this.ts=0; this.want=0; this.go=null; this.e=new AudioEncoder({output:c=>{const b=new Uint8Array(c.byteLength); c.copyTo(b); this.out.push(b); if(this.go&&this.out.length>=this.want){const g=this.go; this.go=null; g()}},error:e=>{this.err=e; if(this.go){const g=this.go; this.go=null; g()}}}); this.e.configure({codec:'opus',sampleRate:SR,numberOfChannels:1,bitrate:32000,opus:{application:'audio',frameDuration:20000}}) }
  /* whole 20 ms frames go in and the same number of packets come out, so the sound runs on with no seam between verses */
  async put(d){ this.want=d.length/480; for(let i=0;i<d.length;i+=480*50){const s=d.subarray(i,i+480*50); const a=new AudioData({format:'f32',sampleRate:SR,numberOfFrames:s.length,numberOfChannels:1,timestamp:this.ts,data:s}); this.e.encode(a); a.close(); this.ts+=s.length/SR*1e6}
    if(this.out.length<this.want&&!this.err) await new Promise(r=>{this.go=r}); if(this.err) throw this.err; const o=this.out.slice(0,this.want); this.out=this.out.slice(this.want); return o }
  end(){ try{this.e.close()}catch(e){} } }
async function canOpus(){ try{ if(typeof AudioEncoder==='undefined') return false; const r=await AudioEncoder.isConfigSupported({codec:'opus',sampleRate:SR,numberOfChannels:1,bitrate:32000}); return !!r.supported }catch(e){return false} }

/* ---------- the queue ---------- */
let sid=0, chain=null, enc=null, opus=false; const Q=[]; let busy=false;
async function next(){ if(busy) return; busy=true; while(Q.length){ const m=Q.shift(); try{ await DO[m.t](m) }catch(e){ post({t:'err',of:m.t,sid:m.sid,uid:m.uid,msg:String(e&&e.message||e)}) } } busy=false }
const DO={
  async init(m){ BASE=m.base; opus=m.mse!==false&&await canOpus(); post({t:'ready',opus,coi:!!self.crossOriginIsolated}) },
  async load(m){ let last=0; await load(m.pack,n=>{const t=Date.now(); if(t-last>120||n>=m.size){last=t; post({t:'prog',pack:m.pack,got:n})}}); await lexicon(m.acc||'us'); for(const f of ['us','us-old','gb','gb-old']) if(!LEXGOT[f]) await grab('lex-'+f+'.txt'); post({t:'loaded',pack:m.pack}) },
  async drop(m){ const s=SES[m.pack]; SES[m.pack]=null; if(s) try{await s.release()}catch(e){} post({t:'dropped',pack:m.pack}) },
  /* a new stretch of reading: fresh tone settings, and two seconds of its own silence for any gap */
  async start(m){ if(m.sid<sid) return; sid=m.sid; chain=new Chain(m.k,m.bed); if(enc) enc.end(); enc=opus?new Enc():null; const hush=new Chain(m.k,m.bed).run(new Float32Array(0),SR*2), he=opus?new Enc():null; const pk=he?await he.put(hush):null; if(he) he.end(); post({t:'hush',sid,pk,pcm:he?null:hush}) },
  async say(m){ if(m.sid!==sid) return; if(!SES[m.v.pack]) await load(m.v.pack); await lexicon(m.v.acc,m.old); const t0=performance.now();
    const br=LT.breaths(LT.phon(LT.clean(m.text,m.src),m.v.acc,m.src)), seg=[]; let n=0, bad=0;
    for(let i=0;i<br.length;i++){ const b=br[i], d=await voice(b.ph,m.v,m.k), end=b.ph.slice(-1); if(m.sid!==sid) return;
      const last=i===br.length-1, pv=m.pause*(/[.!?]/.test(end)?1:/[;:]/.test(end)?.8:.6)+.12, gap=b.gap==='l'?Math.max(1.1,m.pause*.9):last||b.gap==='v'?pv:b.gap==='s'?.34/m.k.pace:.13/m.k.pace; if(!d) bad++;
      const o=chain.run(d||new Float32Array(SR*.4),Math.round((gap+(last?m.extra||0:0))*SR)); seg.push(o); n+=o.length }
    const all=new Float32Array(n); n=0; for(const s of seg){all.set(s,n); n+=s.length}
    const pk=enc&&n?await enc.put(all):null; if(m.sid!==sid) return; post({t:'said',sid,uid:m.uid,dur:n/SR,ms:performance.now()-t0,bad,pk,pcm:enc?null:all},enc?[]:[all.buffer]) },
  /* a short sample for choosing and tuning */
  async sample(m){ if(!SES[m.v.pack]) await load(m.v.pack); await lexicon(m.v.acc,m.old); const t0=performance.now(), ch=new Chain(m.k,m.bed), br=LT.breaths(LT.phon(LT.clean(m.text,m.src||'KJV'),m.v.acc,m.src||'KJV')), seg=[]; let n=0;
    for(let i=0;i<br.length;i++){ const d=await voice(br[i].ph,m.v,m.k); const o=ch.run(d||new Float32Array(2400),Math.round((i===br.length-1?.5+m.k.room/120:br[i].gap==='s'?Math.max(.3,Math.min(m.pause,2.5)):.16)*SR)); seg.push(o); n+=o.length }
    const all=new Float32Array(n); n=0; for(const s of seg){all.set(s,n); n+=s.length} post({t:'sample',id:m.id,pcm:all,dur:n/SR,ms:performance.now()-t0},[all.buffer]) }
};
self.onmessage=e=>{ const m=e.data; if(m.t==='stop'){ sid=Math.max(sid,m.sid); for(let i=Q.length-1;i>=0;i--) if(Q[i].t==='say'||Q[i].t==='start') Q.splice(i,1); return } if(m.t==='start'){ for(let i=Q.length-1;i>=0;i--) if(Q[i].t==='say'||Q[i].t==='start') Q.splice(i,1); if(m.sid>sid) sid=m.sid } if(m.t==='sample') for(let i=Q.length-1;i>=0;i--) if(Q[i].t==='sample') Q.splice(i,1);
  if(m.t==='sample'){ const i=Q.findIndex(q=>q.t==='say'); i<0?Q.push(m):Q.splice(i,0,m) } else Q.push(m); next() };
