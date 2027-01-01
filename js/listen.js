'use strict';
/* Listen: reads the Bible and every other English text in the app aloud, for falling asleep to.
   The voices run on the phone (js/listen-worker.js). What they say is packed into one long piece of real audio and played by an
   ordinary media player, because that is what Android lets go on with the screen off; the browser's own speech is cut when it locks. */
const LNV=[ /* id, name, woman or man, accent, what it sounds like */
['af_heart','Heart','w','us','light and clear, natural rise and fall'],['af_bella','Bella','w','us','light and smooth, unhurried'],['af_nicole','Nicole','w','us','close to a whisper, very slow'],['af_sarah','Sarah','w','us','light and crisp'],['af_aoede','Aoede','w','us','medium pitch, mellow'],['af_kore','Kore','w','us','low and mellow, lively'],['af_nova','Nova','w','us','low and even'],['af_alloy','Alloy','w','us','the lowest woman, even'],['af_sky','Sky','w','us','low and mellow'],['af_river','River','w','us','medium pitch, even, quick'],['af_jessica','Jessica','w','us','light and quick'],
['bf_emma','Emma','w','gb','medium pitch, very even, crisp'],['bf_isabella','Isabella','w','gb','light, very even, crisp'],['bf_alice','Alice','w','gb','the highest, clear'],['bf_lily','Lily','w','gb','light, soft at the edges'],
['am_michael','Michael','m','us','deep and clear, unhurried'],['am_fenrir','Fenrir','m','us','medium pitch, expressive'],['am_puck','Puck','m','us','deep, the most expressive'],['am_onyx','Onyx','m','us','the deepest, mellow and even'],['am_echo','Echo','m','us','deep and level'],['am_eric','Eric','m','us','the lightest man, mellow, quick'],['am_liam','Liam','m','us','medium pitch, quick'],['am_adam','Adam','m','us','deep and plain'],
['bm_george','George','m','gb','medium pitch, mellow, unhurried'],['bm_fable','Fable','m','gb','deep and very crisp'],['bm_lewis','Lewis','m','gb','very deep, slow'],['bm_daniel','Daniel','m','gb','medium pitch, mellow and even']];
const LNL=['af_heart','bf_isabella','am_puck','bm_fable'];
const lnV=id=>LNV.find(v=>v[0]===id)||LNV[0];
const LNSIZE={light:8463027,full:83248329,engine:3792479}, LNPLAIN={pace:100,pitch:0,body:0,expr:100,warm:0,soft:0,room:0,pause:10,vol:85};
const LNPRE=[['Plain',{}],['Bedside',{pace:86,pitch:-1,body:1,expr:75,warm:40,soft:40,pause:14}],['Deep and slow',{pace:78,pitch:-2.5,body:2.5,expr:70,warm:60,soft:45,pause:20}],['Hushed',{pace:84,pitch:-.5,body:0,expr:55,warm:25,soft:85,pause:16}],['Even hum',{pace:82,pitch:-1.5,body:1,expr:20,warm:55,soft:60,pause:12}],['Stone chapel',{pace:80,pitch:-1,body:1.5,expr:85,warm:35,soft:35,room:60,pause:24}],['Storyteller',{pace:92,pitch:-.5,body:1,expr:135,warm:30,soft:15,pause:10}]];
/* key, name, low end, high end, min, max, step, how to show it */
const lnPct=v=>v+'%', lnSgn=v=>v>0?'+'+v:String(v);
const LNK=[['pace','Pace','slower','faster',60,130,2,v=>v+'%'],['pitch','Pitch','lower','higher',-5,5,.5,lnSgn],['body','Size of the speaker','smaller','bigger',-4,4,.5,lnSgn],['expr','Expression','level','lively',0,180,5,lnPct],['warm','Warmth','thinner','warmer',-50,100,5,lnSgn],['soft','Softness','crisp','soft',0,100,5,lnPct],['room','Room','close by','stone hall',0,100,5,lnPct],['pause','Pause between verses','none','long',0,60,2,v=>(v/10).toFixed(1)+' s'],['vol','Volume','quiet','full',10,100,5,lnPct]];
const LNSAMPLE='The LORD is my shepherd; I shall not want. He maketh me to lie down in green pastures: he leadeth me beside the still waters.';
const LN=Object.assign({tab:'tonight',src:null,v:{pack:'light',id:'af_heart',id2:'',mix:0},k:Object.assign({},LNPLAIN,LNPRE[1][1]),bed:{kind:'none',vol:45},timer:45,say:true,favs:[],last:null,tr:'KJV'},Store.get('ln',{}));
const lnSave=()=>Store.set('ln',LN);
const LNMOON='<svg class="ic" viewBox="0 0 24 24"><path d="M19.5 14.2A8 8 0 0 1 9.8 4.5a8 8 0 1 0 9.7 9.7z"/></svg>', LNPLAY='<svg class="ic" viewBox="0 0 24 24"><path class="fill" d="M8 5.2v13.6L19 12z"/></svg>', LNPAUSE='<svg class="ic" viewBox="0 0 24 24"><path class="fill" d="M7 5h3.6v14H7zM13.4 5H17v14h-3.6z"/></svg>', LNCH='<svg class="ic" viewBox="0 0 24 24"><path class="fill" d="M6 6.5v11l8-5.5zM15.5 6.5H18v11h-2.5z"/></svg>', LNVS='<svg class="ic" viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg>';

/* ---------- what there is to read ---------- */
const LNEN=TRO.filter(t=>TRI[t][2]==='en'), LNNH=new Set(['gthom','gphil','gtruth','gmary','gjudas']);
const LNG=[['dss','The Dead Sea Scrolls: what each one is'],['nag','The Nag Hammadi library: what each book is']];
const lnEn=t=>LNEN.includes(t)?t:{LXX:'BRE',VUL:'DRC'}[t];
const lnTr=(b,p)=>LNEN.includes(p)&&hasBook(p,b)?p:['KJV','WEB','DRC','BRE'].find(t=>hasBook(t,b));
const SAYN={1:'First',2:'Second',3:'Third',4:'Fourth'};
const lnSaid=n=>n.replace(/^(.*) \(Greek\)$/,'Greek $1').replace(/^([1-4]) /,(m,d)=>SAYN[d]+' ');
let LNX=null; const lnX=async()=>{ if(!LNX){ const X=await loadX(); if(X) LNX=XGROUPS.flatMap(g=>X.filter(x=>x.g===g[0])) } return LNX||[] };
/* the name of a place to read from, as shown on screen */
function lnName(r,long){ if(!r) return ''; if(r.k==='b') return bname(r.id).replace(/^Psalms$/,'Psalm')+(nch(r.id)>1?' '+r.c:'')+(long&&r.v?(nch(r.id)>1?':':' ')+r.v:''); if(r.k==='g') return LNG.find(g=>g[0]===r.id)[1].split(':')[0]; return (r.t||'')+(r.h?' · '+r.h:'') }
/* one chapter -> {ref, say, n, units:[{v,text}], src, old} */
async function lnChapter(r){
  if(r.k==='b'){ const tr=lnTr(r.id,r.tr||LN.tr); if(!tr) return null; const d=await J(`t/${tr}/${r.id}.json`); if(!d) throw Error('load'); const n=d.length, c=Math.max(1,Math.min(r.c||1,n)), nm=lnSaid(bname(r.id));
    return {ref:{k:'b',id:r.id,c,tr:r.tr},n,src:tr,old:['GNV','TYN','WYC'].includes(tr),say:r.id==='PSA'?`Psalm ${c}.`:n>1?`${nm}, chapter ${c}.`:nm+'.',units:(d[c-1]||[]).map((t,i)=>({v:i+1,text:t})).filter(u=>/[A-Za-z]{2}|\bI\b/.test(u.text||''))} }
  if(r.k==='x'){ const X=await lnX(), m=X.find(x=>x.id===r.id), d=await J('x/'+r.id+'.json'); if(!m||!d) throw Error('load'); const cs=d.c.filter(c=>!/translator.s notes/i.test(c.h||'')), n=cs.length, c=Math.max(1,Math.min(r.c||1,n)), h=cs[c-1].h||'', t=m.t.replace(/\s*\([^)]*\)/g,'');
    return {ref:{k:'x',id:r.id,c,t,h},n,src:LNNH.has(r.id)?'nh':'x',say:(c===1?lnSaid(t)+'. ':'')+(h?h.replace(/\((\d+)\)/g,', $1')+'.':''),units:cs[c-1].v.map((t,i)=>({v:i+1,text:t})).filter(u=>/[A-Za-z]{2}/.test(u.text||''))} }
  const dss=r.id==='dss', u=dss?[...DSS_FACTS,...DSS.map(d=>`${d.n}, ${d.d}. ${d.b}`)]:[...NH_FACTS,...NH.flatMap(c=>[`Codex ${c[0]}${c[1]?', '+c[1]:''}.`,...c[2].map(t=>`${t[0]}. ${t[1]}`)])];
  return {ref:{k:'g',id:r.id,c:1},n:1,src:'g',say:LNG.find(g=>g[0]===r.id)[1].replace(':',', ')+'.',units:u.map((t,i)=>({v:i+1,text:t}))} }
/* the next chapter after this one, going on into the next book */
async function lnAfter(ch,d=1){ const r=ch.ref, c=r.c+d; if(c>=1&&c<=ch.n) return {...r,c,v:0,h:undefined};
  if(r.k==='b'){ for(let i=BI[r.id]+d;i>=0&&i<IDS.length;i+=d) if(lnTr(IDS[i],r.tr||LN.tr)) return {k:'b',id:IDS[i],tr:r.tr,c:d>0?1:999,v:0}; return null }
  if(r.k==='x'){ const X=await lnX(), i=X.findIndex(x=>x.id===r.id)+d; return X[i]?{k:'x',id:X[i].id,c:d>0?1:999,v:0}:null }
  return null }

/* ---------- the two voice packs ---------- */
const LD={w:null,have:{light:false,full:false},inmem:{},busy:null,got:0,size:0,wait:{},opus:true,q:[],err:'',slow:0};
const lnFiles=p=>['engine.bin',...(p==='light'?['light.bin']:['full-1.bin','full-2.bin','full-3.bin','full-4.bin','styles.bin']),'lex-us.txt','lex-us-old.txt','lex-gb.txt','lex-gb-old.txt'];
async function lnCheck(){ if(!('caches' in window)) return; const c=await caches.open('chaqar-data'); for(const p of ['light','full']){ let ok=true; for(const f of lnFiles(p)) if(!await c.match(new URL('data/voice1/'+f,location.href).href,{ignoreSearch:true})){ok=false; break} LD.have[p]=ok } }
function lnWorker(){ if(LD.w) return LD.w; const w=LD.w=new Worker('js/listen-worker.js'); w.onmessage=e=>lnMsg(e.data); w.onerror=e=>{LD.err='The voice could not start on this browser.'; lnFail(LD.err)}; w.postMessage({t:'init',base:location.href,mse:LNMSE}); return w }
function lnMsg(m){
  if(m.t==='ready'){ LD.opus=m.opus; LD.ready=true }
  else if(m.t==='prog'){ LD.got=Math.max(LD.got,m.got); lnBar() }
  else if(m.t==='loaded'){ LD.up=LD.have[m.pack]=LD.inmem[m.pack]=true; if(m.pack==='full') LD.inmem.light=false; LD.busy=null; (LD.wait[m.pack]||[]).forEach(f=>f[0]()); LD.wait[m.pack]=[]; lnDraw() }
  else if(m.t==='hush'){ if(m.sid===LP.sid) LP.hush=m; lnTick() }
  else if(m.t==='said') lnSaidIt(m);
  else if(m.t==='sample'){ if(m.id===SM.id) smPlay(m) }
  else if(m.t==='err'){ if(m.of==='load'){ LD.busy=null; const p=Object.keys(LD.wait); p.forEach(k=>{(LD.wait[k]||[]).forEach(f=>f[1](Error(m.msg))); LD.wait[k]=[]}); lnDraw() } else if(m.of==='say'&&m.sid===LP.sid){ LP.inflight--; if(LP.wait) LP.wait.delete(m.uid); if(++LP.errs>3) lnFail('The voice stopped working. Close the app and open it again.'); else lnFeed() } else if(m.of==='sample'){ SM.id=0; lnDraw(); toast('That sample did not work. Try again.') } } }
function lnLoad(pack){ if(LD.inmem[pack]) return Promise.resolve(); lnWorker(); return new Promise((res,rej)=>{ (LD.wait[pack]=LD.wait[pack]||[]).push([res,rej]); if(LD.busy!==pack){ LD.busy=pack; LD.got=0; LD.size=LNSIZE[pack]+(LD.up?0:LNSIZE.engine); if(!LD.have[pack]&&navigator.storage&&navigator.storage.persist) navigator.storage.persist().catch(()=>{}); LD.w.postMessage({t:'load',pack,size:LD.size}); lnDraw() } }) }
function lnBar(){ const f=Math.min(1,LD.got/LD.size); $$('.ln-bar i').forEach(i=>i.style.width=Math.round(f*100)+'%'); $$('.ln-pc').forEach(x=>x.textContent=f>=1?'starting the voice…':Math.round(f*100)+'%'); lnBarText() }
const lnFail=t=>{ LD.err=t; if(LP.on) lnPause(); toast(t); lnDraw() };

/* ---------- sound out: one endless stream where the browser allows it, else a chain of clips ---------- */
const EB={num(n){const b=[]; do{b.unshift(n&255); n=Math.floor(n/256)}while(n); return b},
  el(id,d){const n=d.length; return [...id,...(n<127?[0x80|n]:[0x10|(n>>>24&15),n>>>16&255,n>>>8&255,n&255]),...d]},
  str:s=>[...s].map(c=>c.charCodeAt(0)), f32(v){const d=new DataView(new ArrayBuffer(4)); d.setFloat32(0,v); return [...new Uint8Array(d.buffer)]},
  head(){ const E=EB.el, N=EB.num, S=EB.str, op=[...S('OpusHead'),1,1,56,1,0xC0,0x5D,0,0,0,0,0];
    return new Uint8Array([...E([0x1A,0x45,0xDF,0xA3],[...E([0x42,0x86],[1]),...E([0x42,0xF7],[1]),...E([0x42,0xF2],[4]),...E([0x42,0xF3],[8]),...E([0x42,0x82],S('webm')),...E([0x42,0x87],[4]),...E([0x42,0x85],[2])]),0x18,0x53,0x80,0x67,0x01,255,255,255,255,255,255,255,
      ...E([0x15,0x49,0xA9,0x66],[...E([0x2A,0xD7,0xB1],N(1e6)),...E([0x4D,0x80],S('kp')),...E([0x57,0x41],S('kp'))]),
      ...E([0x16,0x54,0xAE,0x6B],E([0xAE],[...E([0xD7],[1]),...E([0x73,0xC5],[1]),...E([0x83],[2]),...E([0x86],S('A_OPUS')),...E([0x63,0xA2],op),...E([0xE1],[...E([0xB5],EB.f32(48000)),...E([0x9F],[1])])]))]) },
  cluster(ms,pk){ const t=EB.num(ms), th=[0xE7,0x80|t.length,...t]; let n=th.length; for(const p of pk) n+=1+4+4+p.length; const o=new Uint8Array(8+n); o.set([0x1F,0x43,0xB6,0x75,0x10|(n>>>24&15),n>>>16&255,n>>>8&255,n&255]); let a=8; o.set(th,a); a+=th.length;
    pk.forEach((p,i)=>{ const l=p.length+4, r=i*20; o.set([0xA3,0x10|(l>>>24&15),l>>>16&255,l>>>8&255,l&255,0x81,r>>8&255,r&255,0x80],a); a+=9; o.set(p,a); a+=p.length }); return o } };
const lnAudio=()=>{ let a=$('#ln-audio'); if(!a){ a=document.createElement('audio'); a.id='ln-audio'; a.preload='auto'; a.setAttribute('playsinline',''); document.body.appendChild(a);
  a.addEventListener('timeupdate',lnTick); a.addEventListener('waiting',lnTick); a.addEventListener('ended',lnTick); a.addEventListener('playing',()=>{LP.heard=true; lnState()}); a.addEventListener('pause',()=>{ if(LP.on&&!LP.swap&&!a.ended){LP.on=false; LP.held=true; lnKeep('you'); lnState()} }); a.addEventListener('play',()=>{ if(LP.held&&!LP.on){LP.on=true; LP.held=false; lnState(); lnFeed()} }) } return a };
const LNMSE=(()=>{const M=window.ManagedMediaSource||window.MediaSource; try{return !!M&&M.isTypeSupported('audio/webm; codecs="opus"')}catch(e){return false}})();
class Stream{ /* Media Source: one file that never ends */
  constructor(a){ this.a=a; this.q=[]; this.end=0; this.lim=1800; this.sb=null; this.ms=new (window.ManagedMediaSource||MediaSource)(); if(window.ManagedMediaSource) a.disableRemotePlayback=true; this.url=URL.createObjectURL(this.ms); LP.swap=true; a.src=this.url; LP.swap=false;
    this.ms.addEventListener('sourceopen',()=>{ if(this.sb||this.dead) return; this.sb=this.ms.addSourceBuffer('audio/webm; codecs="opus"'); this.sb.addEventListener('updateend',()=>this.pump()); this.sb.appendBuffer(EB.head()) },{once:true}) }
  now(){ return this.a.currentTime }
  add(seg){ this.q.push(seg); this.pump() }
  pump(){ const s=this.sb; if(!s||s.updating||this.dead||this.ms.readyState==='closed') return; const t=this.a.currentTime;
    try{ if(this.cutAt!=null){ const c=this.cutAt; this.cutAt=null; this.end=Math.min(this.end,c); if(s.buffered.length&&s.buffered.end(s.buffered.length-1)>c+.01){ s.remove(c,1e7); return } }
      if(this.q.length&&this.end-t<this.lim){ const g=this.q[0]; s.appendBuffer(EB.cluster(Math.round(g.t0*1000),g.pk)); this.q.shift(); this.end=g.t0+g.dur; return }
      if(s.buffered.length&&s.buffered.start(0)<t-420){ s.remove(0,t-300); return }
      if(!this.q.length&&LP.done&&!LP.inflight&&this.ms.readyState==='open') this.ms.endOfStream() }
    catch(e){ if(e.name==='QuotaExceededError'){ this.lim=Math.max(40,(this.end-t)*.7); try{if(t>6) s.remove(0,t-5)}catch(x){} } } }
  cut(t){ this.q=this.q.filter(g=>g.t0<t-.001); this.cutAt=t; this.pump() }
  has(t){ const b=this.a.buffered; for(let i=0;i<b.length;i++) if(t>=b.start(i)-.01&&t<b.end(i)) return true; return false }
  seek(t){ this.a.currentTime=t }
  ahead(){ return this.end-this.a.currentTime }
  close(){ this.dead=true; this.q=[]; try{URL.revokeObjectURL(this.url)}catch(e){} } }
class Clips{ /* older browsers: clips of about twenty seconds, one after another */
  constructor(a){ this.a=a; this.q=[]; this.end=0; this.base=0; this.cur=null; this.fn=()=>this.next(); a.addEventListener('ended',this.fn) }
  now(){ return this.cur?this.cur.t0+this.a.currentTime:0 }
  add(seg){ this.q.push(seg); this.end=seg.t0+seg.dur; if(!this.cur||this.idle) this.next() }
  next(){ if(this.dead||!this.q.length){this.idle=true; return} this.idle=false; const g=[]; let n=0; while(this.q.length&&(n<24000*20||!g.length)){const s=this.q.shift(); g.push(s); n+=s.pcm.length} const b=new DataView(new ArrayBuffer(44+n*2)), w=(o,s)=>[...s].forEach((c,i)=>b.setUint8(o+i,c.charCodeAt(0))); w(0,'RIFF'); b.setUint32(4,36+n*2,true); w(8,'WAVEfmt '); b.setUint32(16,16,true); b.setUint16(20,1,true); b.setUint16(22,1,true); b.setUint32(24,24000,true); b.setUint32(28,48000,true); b.setUint16(32,2,true); b.setUint16(34,16,true); w(36,'data'); b.setUint32(40,n*2,true); let o=44; for(const s of g) for(const v of s.pcm){b.setInt16(o,Math.max(-1,Math.min(1,v))*32767,true); o+=2}
    const old=this.url; this.url=URL.createObjectURL(new Blob([b.buffer],{type:'audio/wav'})); this.cur={t0:g[0].t0,end:g[0].t0+n/24000}; LP.swap=true; this.a.src=this.url; if(LP.on) this.a.play().catch(()=>{}); LP.swap=false; if(old) URL.revokeObjectURL(old) }
  cut(t){ this.q=this.q.filter(g=>g.t0<t-.001); this.end=Math.max(this.cur?this.cur.end:0,...this.q.map(g=>g.t0+g.dur)); return this.end }
  has(t){ return !!this.cur&&t>=this.cur.t0&&t<this.cur.end }
  seek(t){ this.a.currentTime=t-this.cur.t0 }
  ahead(){ return this.end-this.now() }
  close(){ this.dead=true; this.q=[]; this.a.removeEventListener('ended',this.fn); if(this.url) URL.revokeObjectURL(this.url) } }

/* ---------- the reader ---------- */
const LP={sid:0,uid:0,on:false,held:false,out:null,segs:[],end:0,inflight:0,hush:null,units:[],ch:null,done:false,left:0,played:0,errs:0,at:null,marks:[],rate:0,heard:false};
const lnK=()=>{const k=LN.k; return {pace:k.pace/100,pitch:k.pitch,body:k.body,expr:k.expr,warm:k.warm,soft:k.soft,room:k.room}};
const lnVoice=()=>{const v=LN.v; return {pack:v.pack,id:v.id,id2:v.mix?v.id2:'',mix:v.id2?v.mix/100:0,acc:lnV(v.id)[3]}};
const lnSame=(a,b)=>a&&b&&a.k===b.k&&a.id===b.id&&a.c===b.c;
/* start reading from a place. Call it from a tap, so the browser lets sound begin. */
async function lnPlay(ref,o={}){
  const a=lnAudio(); smStop(); ref=ref||LN.src||{k:'b',id:R.s.b,c:R.s.c}; LP.sid++; const sid=LP.sid; if(LP.out) LP.out.close(); LP.out=null; LP.held=false; LP.on=true; LP.heard=false; LP.segs=[]; LP.end=0; LP.inflight=0; LP.hush=null; LP.units=[]; LP.ch=null; LP.done=false; LP.errs=0; LP.cur=null; LP.start=ref; LP.nextRef=ref; LP.at=ref; LD.err='';
  if(!o.keep||!LP.left){ LP.left=LN.timer==='ch'||!LN.timer?0:LN.timer*60; LP.played=0; LP.marks=[]; LP.began={...ref,when:Date.now()} } LP.tm=null;
  LN.src={...ref,v:undefined}; lnSave(); lnState(); lnDraw();
  try{ await lnLoad(LN.v.pack); if(sid!==LP.sid||!LP.on) return;
    LP.out=LD.opus?new Stream(a):new Clips(a); a.volume=lnGain();
    LD.w.postMessage({t:'start',sid,k:lnK(),bed:LN.bed}); const pr=LP.out instanceof Stream?a.play():null; if(pr) pr.catch(e=>{ if(sid===LP.sid&&e.name==='NotAllowedError'){LP.on=false; LP.held=true; lnState(); toast('Tap play once more to start')} }); lnMedia(); lnFeed() }
  catch(e){ if(sid!==LP.sid) return; LP.on=false; lnState(); lnFail(navigator.onLine?'The voice did not finish downloading. Try again.':'You are offline, and the voice is not on this phone yet.') } }
/* how far ahead to get: to the end of the timer, so the phone can rest early */
const lnTarget=()=>LN.timer==='ch'?7200:LP.left?Math.max(20,LP.left-LP.played+20):5400;
const lnLead=()=>LP.end-(LP.out?LP.out.now():0);
async function lnUnit(){ if(LP.units.length) return LP.units.shift(); if(LP.done||!LP.nextRef) return null; if(LP.ch&&LN.timer==='ch') {LP.done=true; return null}
  const sid=LP.sid, want=LP.nextRef; let ch; try{ ch=await lnChapter(want) }catch(e){ if(sid!==LP.sid) return null; LP.done=true; toast(navigator.onLine?'Could not load the next chapter.':'You are offline and the next chapter is not saved.'); return null }
  if(sid!==LP.sid) return null; if(!ch){LP.done=true; return null} LP.ch=ch; LP.nextRef=await lnAfter(ch); if(sid!==LP.sid) return null; if(!LP.nextRef) LP.last=true;
  const v0=want.v||0, u=ch.units.filter(x=>x.v>=v0).map(x=>({ref:{...ch.ref,v:x.v},text:x.text,src:ch.src,old:ch.old})); if(u.length) u[u.length-1].extra=1.6;
  if(LN.say&&ch.say&&v0<2&&!want.nosay) u.unshift({ref:{...ch.ref,v:0},text:ch.say,src:'g',old:false,extra:.9,head:true}); LP.units=u; if(!u.length) return lnUnit(); return LP.units.shift() }
let _feeding=false;
async function lnFeed(){ if(_feeding) return; _feeding=true; try{ while(LP.out&&(LP.on||LP.held)&&LP.inflight<2&&!LP.done&&lnLead()<lnTarget()){ const sid=LP.sid, u=await lnUnit(); if(sid!==LP.sid) continue; if(!u){ if(!LP.units.length&&!LP.nextRef) LP.done=true; break } LP.inflight++; const uid=++LP.uid; LP.wait=LP.wait||new Map(); LP.wait.set(uid,u); LD.w.postMessage({t:'say',sid,uid,text:u.text,src:u.src,old:u.old,extra:u.extra||0,pause:LN.k.pause/10,v:lnVoice(),k:lnK()}) } }finally{_feeding=false} lnState() }
function lnPut(seg){ seg.t0=LP.end; LP.end=Math.round((LP.end+seg.dur)*50)/50; LP.segs.push(seg); LP.out.add(seg); if(LP.segs.length>900) LP.segs.splice(0,300) }
function lnSaidIt(m){ const u=LP.wait&&LP.wait.get(m.uid); if(LP.wait) LP.wait.delete(m.uid); if(m.sid!==LP.sid||!u) return; LP.inflight--; if(m.dur){ const r=m.ms/1000/m.dur; LP.rate=LP.rate?LP.rate*.8+r*.2:r; LD.slow=LN.v.pack==='full'?LP.rate:LD.slow; lnPut({ref:u.ref,text:u.text,head:u.head,dur:m.dur,pk:m.pk,pcm:m.pcm}) } lnFeed(); lnTick() }
/* runs about four times a second from the player itself, which keeps going with the screen off */
function lnTick(){ const o=LP.out; if(!o) return; const a=lnAudio(), t=o.now();
  /* time heard is counted in the sound itself, so it stays right when the phone naps between looks */
  if(LP.tm!=null&&t>LP.tm) LP.played+=t-LP.tm; LP.tm=t;
  /* never let the sound run dry: a gap gets a little of its own quiet */
  if(LP.on&&LP.hush&&!LP.done&&LP.end-t<1.1){ const h=LP.hush; lnPut({quiet:true,ref:LP.at,dur:1,pk:h.pk&&h.pk.slice(0,50),pcm:h.pcm&&h.pcm.slice(0,24000)}) }
  let s=null; for(let i=LP.segs.length-1;i>=0;i--) if(LP.segs[i].t0<=t+.02){s=LP.segs[i]; break}
  if(s&&!s.quiet&&s!==LP.cur){ LP.cur=s; LP.at=s.ref; if(!LP.marks.length||LP.played-LP.marks[LP.marks.length-1][0]>=30){LP.marks.push([Math.round(LP.played),s.ref]); if(LP.marks.length>400) LP.marks.shift()} lnKeep(); lnMedia(); lnLine() }
  if(LP.on){ if(LP.left){ const l=LP.left-LP.played; if(l<=0){lnPause('timer'); return} a.volume=lnGain(l) } if(LP.done&&!LP.inflight&&(t>=LP.end-.15||a.ended||a.readyState<3&&t>LP.end-1)){ lnPause(LN.timer==='ch'?'timer':'end'); return } }
  if(o.pump) o.pump(); if(LP.inflight<2&&!LP.done&&lnLead()<lnTarget()-15) lnFeed(); const sec=Math.floor(LP.played); if(sec!==LP.sec){LP.sec=sec; lnClock()} }
/* the fade: down through the last stretch in even steps of loudness, so no moment stands out */
const lnFade=()=>Math.min(240,Math.max(30,LP.left*.12));
function lnGain(l){ const v=Math.pow(LN.k.vol/100,1.6); if(l==null) l=LP.left?LP.left-LP.played:1e9; const f=LP.left?lnFade():1, x=Math.max(0,Math.min(1,l/f)); return Math.max(0,Math.min(1,v*Math.pow(10,-(1-x)*42/20)*(x<.04?x/.04:1))) }
function lnKeep(why){ if(!LP.at) return; LN.last={ref:LP.at,when:Date.now(),why:why||(LP.on?'':LN.last&&LN.last.why)||'',began:LP.began,marks:LP.marks.slice(-40),played:LP.played}; if(LP.at.k) LN.src={...LP.at,v:undefined}; lnSave() }
function lnPause(why){ const a=lnAudio(); const timer=why==='timer'||why==='end'; LP.on=false; LP.held=true; a.pause(); lnKeep(why||'you'); if(timer){ LP.left=0; LP.held=false; LP.sid++; LD.w&&LD.w.postMessage({t:'stop',sid:LP.sid}); const o=LP.out; LP.out=null; if(o) o.close(); LP.cur=null; try{navigator.mediaSession.playbackState='none'}catch(e){} } lnState(); lnDraw() }
function lnResume(){ const a=lnAudio(); if(LP.out&&LP.held){ LP.on=true; LP.held=false; a.volume=lnGain(); a.play().catch(()=>{LP.on=false; LP.held=true; lnState()}); lnFeed(); lnState() } else lnPlay(LN.last&&lnSame(LN.last.ref,LN.src)?LN.last.ref:LN.src) }
const lnToggle=()=>LP.on?lnPause():lnResume();
/* a change to the voice while it reads: keep the verse being spoken, redo what comes after it */
let _rt; function lnRetune(now){ if(!LP.out||!(LP.on||LP.held)) return; clearTimeout(_rt); _rt=setTimeout(async()=>{ const o=LP.out; if(!o) return; if(!LD.inmem[LN.v.pack]){ const r=LP.at; lnPlay(r,{keep:true}); return } const t=o.now()+(LN.v.pack==='full'?7:1.2); let i=LP.segs.findIndex(s=>s.t0>=t), from, cut; if(i<0){ cut=LP.end; const w=[...(LP.wait||new Map()).values()][0]; from=w?w.ref:LP.units[0]?LP.units[0].ref:LP.nextRef } else { cut=LP.segs[i].t0; const s=LP.segs.slice(i).find(s=>!s.quiet); from=s?s.ref:LP.units[0]?LP.units[0].ref:LP.nextRef; LP.segs.length=i }
  if(!from) return; const stop=LN.timer==='ch'&&LP.at&&!lnSame(from,LP.at); LP.sid++; if(LP.wait) LP.wait.clear(); LP.inflight=0; LP.units=[]; LP.ch=null; LP.done=stop; LP.hush=null; LP.nextRef={...from,nosay:from.v>0}; const c=o.cut(cut); LP.end=c==null?cut:c; LD.w.postMessage({t:'start',sid:LP.sid,k:lnK(),bed:LN.bed}); lnFeed() },now?0:350) }
async function lnVerse(d){ const o=LP.out; if(!o){ return } const t=o.now(); let i=-1; for(let j=LP.segs.length-1;j>=0;j--) if(LP.segs[j].t0<=t+.02){i=j; break} if(d<0&&i>=0&&t-LP.segs[i].t0>2.5&&!LP.segs[i].quiet&&o.has(LP.segs[i].t0+.03)){ LP.tm=LP.segs[i].t0+.03; o.seek(LP.tm); return }
  let j=i+d; while(LP.segs[j]&&LP.segs[j].quiet) j+=d; const s=LP.segs[j]; if(s&&o.has(s.t0+.03)){ LP.tm=s.t0+.03; o.seek(LP.tm); lnTick(); return } const r=LP.at; if(!r) return; lnPlay({...r,v:Math.max(1,(r.v||0)+d),nosay:true},{keep:true}) }
async function lnChap(d){ const r=LP.at||LN.src; if(!r) return; const ch=await lnChapter(r), n=await lnAfter(ch,d); if(!n) return; if(d<0&&LP.out&&r.v>2&&n){ lnPlay({...r,v:0},{keep:true}); return } if(LP.on||LP.held) lnPlay(n,{keep:true}); else { const c=await lnChapter(n); LN.src=c?c.ref:n; LN.last=null; lnSave(); lnState(); lnDraw() } }

/* the lock screen and headphone buttons */
function lnMedia(){ if(!('mediaSession' in navigator)) return; const m=navigator.mediaSession, r=LP.at||LN.src||{}, ti=lnName(r); if(LP.mt!==ti+LN.v.id){ LP.mt=ti+LN.v.id; try{ m.metadata=new MediaMetadata({title:ti||'Night reading',artist:lnVName(),album:"KP's Biblical History Explorer",artwork:[{src:new URL('data/voice1/night.png',location.href).href,sizes:'512x512',type:'image/png'}]}) }catch(e){} }
  try{m.playbackState=LP.on?'playing':LP.held?'paused':'none'}catch(e){} if(LP.ms) return; LP.ms=1; const h={play:()=>{if(!LP.on) lnResume()},pause:()=>{if(LP.on) lnPause()},stop:()=>lnPause('timer'),previoustrack:()=>lnVerse(-1),nexttrack:()=>lnVerse(1)}; for(const k in h) try{m.setActionHandler(k,h[k])}catch(e){} }
/* an update to the app must not reload the page under a sleeping reader */
if('serviceWorker' in navigator) navigator.serviceWorker.addEventListener('message',e=>{ if(e.data==='busy?'&&e.ports[0]) e.ports[0].postMessage(!!LP.on||!!LD.busy) });

/* ---------- samples ---------- */
const SM={id:0,ctx:null,node:null,key:''};
function smStop(){ if(SM.node){try{SM.node.onended=null; SM.node.stop()}catch(e){} SM.node=null} SM.id=0; $$('.ln-v.now').forEach(x=>x.classList.remove('now')) }
async function lnSample(o={}){ if(LP.on) return; const v=o.v||lnVoice(), k=o.k||lnK(); smStop(); const id=SM.id=Date.now(); SM.ctx=SM.ctx||new (window.AudioContext||window.webkitAudioContext)(); SM.ctx.resume().catch(()=>{}); SM.key=o.key||''; lnSmMark();
  try{ await lnLoad(v.pack); if(SM.id!==id) return; LD.w.postMessage({t:'sample',id,text:LNSAMPLE,v,k,bed:LN.bed,pause:LN.k.pause/10}) }catch(e){ SM.id=0; lnSmMark(); toast(navigator.onLine?'The voice did not finish downloading. Try again.':'You are offline, and that voice is not on this phone yet.') } }
function smPlay(m){ const b=SM.ctx.createBuffer(1,m.pcm.length,24000); b.copyToChannel(m.pcm,0); const n=SM.ctx.createBufferSource(), g=SM.ctx.createGain(); g.gain.value=Math.pow(LN.k.vol/100,1.6); n.buffer=b; n.connect(g).connect(SM.ctx.destination); n.onended=()=>{ if(SM.node===n){SM.node=null; SM.id=0; lnSmMark()} }; SM.node=n; n.start(); lnSmMark() }
function lnSmMark(){ $$('.ln-v').forEach(x=>x.classList.toggle('now',!!SM.id&&x.dataset.key===SM.key)); const b=$('#ln-hear'); if(b) b.textContent=SM.id&&!SM.node?'Making it…':SM.node?'Stop':'Hear it' }

/* ---------- screen ---------- */
VIEW.listen=()=>{ if(!$('#listen').firstChild){ lnCheck().then(()=>lnDraw()) } lnDraw() };
const lnVName=()=>{ const v=LN.v, f=LN.favs.find(f=>f.on); if(f) return f.n; return lnV(v.id)[1]+(v.id2&&v.mix?' with '+lnV(v.id2)[1]:'') };
const lnMB=p=>p==='light'?13:LD.have.light?83:88;
function lnDraw(){ const el=$('#listen'); if(!el||!$('#v-listen').classList.contains('on')&&el.firstChild&&curTab!=='listen') return;
  el.innerHTML=`<h2 class="sec rub">Listen</h2><p class="sub">The Bible and the other books here, read to you as you fall asleep. Lock the phone whenever you like; the reading goes on.</p>`+seg([['tonight','Tonight'],['voices','Voices'],['shape','Shape the voice']],LN.tab,'lntab')+`<div id="ln-b"></div>`;
  ({tonight:lnTonight,voices:lnVoices,shape:lnShape})[LN.tab]($('#ln-b')); lnState(); lnSmMark() }
ACT.lntab=el=>{LN.tab=el.dataset.k; lnSave(); lnDraw(); $('#v-listen').scrollTop=0};
const lnAgo=w=>{const d=new Date(w), h=d.getHours(), n=new Date(), y=new Date(n-864e5), day=d.toDateString()===n.toDateString()?'today':d.toDateString()===y.toDateString()?'yesterday':d.toLocaleDateString('en-US',{month:'short',day:'numeric'}); return day+' at '+d.toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit'})};
function lnPackRow(p){ const busy=LD.busy===p&&!LD.have[p]; return `<div class="offrow"><div><b>${p==='light'?'Light voices':'Full voices'}</b><small>${p==='light'?'Four voices, '+lnMB(p)+' MB, once. Quick and easy on the battery.':'All 27 voices, '+lnMB(p)+' MB, once. Richer, with more breath in them. Best over Wi-Fi. They take more work to make, so let a few minutes get ready before you lock the phone.'}</small>${busy?'<div class="ln-bar offbar"><i></i></div>':''}</div>${busy?'<span class="lbl ln-pc">0%</span>':LD.have[p]?'<span class="lbl" style="color:var(--green)">on this phone</span>':`<button class="btn sm pri" data-act="lnget" data-k="${p}">Get</button>`}</div>` }
function lnTonight(el){ const r=LN.src||{k:'b',id:R.s.b,c:R.s.c}, l=LN.last, playing=LP.on||LP.held; if(!LN.src){LN.src=r}
  const tr=r.k==='b'?lnTr(r.id,r.tr||LN.tr):'';
  el.innerHTML=(LD.have.light||LD.have.full?'':`<div class="card" style="cursor:default"><h3>First, get the voices</h3><p>They download once and then live on this phone, so nothing you listen to leaves it and no signal is needed at night.</p>${lnPackRow('light')}</div>`)+
  (l&&!playing&&l.ref?`<div class="card ln-last" style="cursor:default"><span class="lbl">${l.why==='timer'?'Fell quiet':'Stopped'} ${lnAgo(l.when)}</span><h3>${esc(lnName(l.ref,1))}</h3><div class="row" style="margin-top:10px"><button class="btn pri sm" data-act="lnfrom" data-k="last">Carry on</button>${l.marks&&l.played>420?`<button class="btn sm" data-act="lnfrom" data-k="back">10 minutes earlier</button>`:''}${l.began&&l.played>90?`<button class="btn sm" data-act="lnfrom" data-k="began">Where I began</button>`:''}</div></div>`:'')+
  `<div class="lbl ln-h">Read</div><div class="ln-pick"><button class="btn" data-act="lnbook" id="ln-what">${esc(lnName(r)||'Choose')}</button>${r.k==='b'?`<button class="btn" data-act="lntrs">${esc(tr)}</button>`:''}</div>
  <div class="row"><button class="chip" data-act="lnhere">Where I am in Read</button><button class="chip" data-act="lnlost">Lost books</button></div>
  <div class="lbl ln-h">Stop after</div><div class="ln-chips">${[[15,'15 min'],[30,'30 min'],[45,'45 min'],[60,'1 hour'],[90,'1½ hours'],['ch','This chapter'],[0,'All night']].map(t=>`<button class="chip ${LN.timer===t[0]?'on':''}" data-act="lntime" data-k="${t[0]}">${t[1]}</button>`).join('')}</div>
  <p class="sub" id="ln-tn">${lnTimeNote()}</p>
  <div class="lbl ln-h">Behind the voice</div><div class="ln-chips">${[['none','Nothing'],['rain','Rain'],['waves','Waves'],['hush','Low hush']].map(t=>`<button class="chip ${LN.bed.kind===t[0]?'on':''}" data-act="lnbed" data-k="${t[0]}">${t[1]}</button>`).join('')}</div>${LN.bed.kind!=='none'?`<label class="ln-s"><span>How loud</span><input type="range" min="5" max="100" step="5" value="${LN.bed.vol}" data-chg="lnbedv" aria-label="Background loudness"></label>`:''}
  <label class="ln-tg"><input type="checkbox" data-chg="lnsay" ${LN.say?'checked':''}><span>Say the name of each chapter</span></label>
  <button class="go3" data-act="lndim">${LNMOON}<span><b>Dim the screen</b><small>Nearly black. Then let the phone lock itself.</small></span><i>›</i></button>
  <p class="note">Reads ${LNEN.length} English Bibles with the Apocrypha, the ${LNX?LNX.length:78} lost books, and guides to the Dead Sea Scrolls and Nag Hammadi. Not read aloud: the Hebrew, Samaritan, Greek and Latin Bibles, and the sectarian Dead Sea Scrolls, which have no free English translation.</p>`; lnX() }
const lnTimeNote=()=>LN.timer==='ch'?'Stops when the chapter ends.':LN.timer?`The voice sinks away over the last ${LN.timer<=15?'two':'four'} minutes, then stops. Your place is kept.`:'Reads on from book to book until you stop it.';
ACT.lntime=el=>{const k=el.dataset.k; LN.timer=k==='ch'?'ch':+k; if(LP.on||LP.held){ LP.left=LN.timer==='ch'||!LN.timer?0:LP.played+LN.timer*60; if(LN.timer!=='ch'&&LP.done&&LP.nextRef) LP.done=false; if(LN.timer==='ch'&&LP.at){ const i=LP.segs.findIndex(s=>!s.quiet&&!lnSame(s.ref,LP.at)&&s.t0>LP.out.now()); if(i>=0){ LP.segs.length=i; const t=LP.segs[i-1].t0+LP.segs[i-1].dur; const c=LP.out.cut(t); LP.end=c==null?t:c; LP.sid++; if(LP.wait) LP.wait.clear(); LP.inflight=0; LP.units=[]; LP.done=true } } lnFeed() } lnSave(); lnDraw()};
ACT.lnbed=el=>{LN.bed.kind=el.dataset.k; lnSave(); lnDraw(); lnRetune()}; ACT.lnbedv=el=>{LN.bed.vol=+el.value; lnSave(); lnRetune()}; ACT.lnsay=el=>{LN.say=el.checked; lnSave()};
ACT.lnget=el=>{ lnLoad(el.dataset.k).then(()=>toast('The voices are on this phone')).catch(()=>toast(navigator.onLine?'The download stopped. Tap Get to carry on.':'You are offline. Try again when you have a signal.')) };
ACT.lnfrom=el=>{const l=LN.last, k=el.dataset.k; let r=l.ref; if(k==='began') r=l.began; if(k==='back'){ const m=(l.marks||[]).filter(x=>x[0]<=l.played-600); r=m.length?m[m.length-1][1]:l.began||l.ref } lnPlay({...r,when:undefined})};
ACT.lnhere=()=>{LN.src={k:'b',id:R.s.b,c:R.s.c,tr:lnEn(R.s.tr)}; LN.last=null; lnSave(); if(LP.on) lnPlay(LN.src); else lnDraw()};
const lnPickd=r=>{ Sheet.close(); LN.src=r; LN.last=null; lnSave(); if(curTab!=='listen') go('listen'); if(LP.on||LP.held) lnPlay(r); else lnDraw() };
ACT.lnbook=()=>Sheet.open({title:'What to read',render(el){ el.innerHTML=`<button class="btn" data-act="lnlost" style="width:100%;margin-bottom:14px">Lost books, scrolls and gospels ›</button>`+[['ot','Old Testament'],['nt','New Testament'],['dc','Deuterocanon · Apocrypha']].map(g=>`<div class="lbl" style="margin:4px 0 8px">${g[1]}</div><div class="grid">`+BOOKS.filter(b=>b[2]===g[0]&&lnTr(b[0],LN.tr)).map(b=>`<button data-act="lnb" data-b="${b[0]}" class="${LN.src&&LN.src.id===b[0]?'on':''}">${esc(b[1])}</button>`).join('')+'</div>').join('') }});
ACT.lnb=async el=>{const b=el.dataset.b, d=await J(`t/${lnTr(b,LN.tr)}/${b}.json`), n=d?d.length:nch(b); if(n<=1){lnPickd({k:'b',id:b,c:1});return} Sheet.push({title:bname(b),render(e2){let h='<div class="grid num">'; for(let i=1;i<=n;i++) h+=`<button data-act="lnc" data-b="${b}" data-c="${i}">${i}</button>`; e2.innerHTML=h+'</div>'}})};
ACT.lnc=el=>lnPickd({k:'b',id:el.dataset.b,c:+el.dataset.c});
ACT.lnlost=async()=>{const X=await lnX(), o={title:'Lost books',full:true,render(el){ el.innerHTML=`<div class="lbl" style="margin:4px 0 6px">Guides</div>`+LNG.map(g=>`<button class="li" data-act="lng" data-id="${g[0]}"><h3>${esc(g[1])}</h3></button>`).join('')+XGROUPS.map(g=>`<div class="lbl" style="margin:20px 0 6px">${esc(g[1])}</div>`+X.filter(x=>x.g===g[0]).map(x=>`<button class="li" data-act="lnx" data-id="${x.id}"><h3>${esc(x.t)}</h3><p>${esc(x.d)}</p></button>`).join('')).join('') }}; Sheet.stack.length?Sheet.push(o):Sheet.open(o)};
ACT.lng=el=>lnPickd({k:'g',id:el.dataset.id,c:1});
ACT.lnx=async el=>{ const id=el.dataset.id, d=await J('x/'+id+'.json'), m=(await lnX()).find(x=>x.id===id); if(!d){toast('Could not load that text');return} const cs=d.c.filter(c=>!/translator.s notes/i.test(c.h||'')), t=m.t.replace(/\s*\([^)]*\)/g,''), mk=c=>({k:'x',id,c,t,h:cs[c-1].h||''}); if(cs.length<2){lnPickd(mk(1));return}
  Sheet.push({title:m.t,full:true,render(e2){ const num=cs.every(c=>/^(chapter\s*\d+)?$/i.test(c.h||'')); e2.innerHTML=num?'<div class="grid num">'+cs.map((c,i)=>`<button data-act="lnxc" data-i="${i+1}">${(c.h||'').replace(/\D/g,'')||i+1}</button>`).join('')+'</div>':cs.map((c,i)=>`<button class="li" data-act="lnxc" data-i="${i+1}"><h3>${esc(c.h||'Opening')}</h3></button>`).join('') },mk}) };
ACT.lnxc=el=>lnPickd(Sheet.top().mk(+el.dataset.i));
ACT.lntrs=()=>Sheet.open({title:'Which Bible',render(el){ const b=LN.src&&LN.src.k==='b'?LN.src.id:'GEN', cur=lnTr(b,(LN.src&&LN.src.tr)||LN.tr); el.innerHTML=LNEN.map(t=>`<button class="trrow ${t===cur?'on':''}" data-act="lnstr" data-tr="${t}" ${hasBook(t,b)?'':'disabled'}><b>${t}</b><span>${esc(TRI[t][0])}<small>${esc([TRI[t][1],{WYC:'Middle English, read with today’s sounds',TYN:'Old spelling, read with today’s sounds',GNV:'Old spelling, read with today’s sounds'}[t]||TRI[t][3]].filter(Boolean).join(' · '))}${hasBook(t,b)?'':' · not in this book'}</small></span></button>`).join('')+`<p class="note">The Hebrew, Greek and Latin Bibles cannot be read aloud here. For the Greek Old Testament in English, pick BRE. For the Latin Vulgate in English, pick DRC.</p>` }});
ACT.lnstr=el=>{LN.tr=el.dataset.tr; if(LN.src) LN.src={...LN.src,tr:undefined}; lnSave(); Sheet.close(); if(LP.on||LP.held) lnPlay({...(LP.at||LN.src),tr:undefined},{keep:true}); else lnDraw()};

/* voices */
const lnKey=v=>v.pack+':'+v.id;
function lnVRow(v,pack){ const key=pack+':'+v[0], on=LN.v.pack===pack&&LN.v.id===v[0]&&!LN.favs.some(f=>f.on); return `<button class="ln-v ${on?'on':''}" data-act="lnv" data-key="${key}" data-p="${pack}" data-id="${v[0]}"><span class="ln-pl">${LNPLAY}</span><span><b>${v[1]}</b><small>${esc([v[3]==='gb'?'British':'American',v[4]].filter(Boolean).join(' · '))}</small></span>${on?'<i>chosen</i>':''}</button>` }
function lnVoices(el){ el.innerHTML=`<p class="sub">Tap a voice to choose it and hear a few lines of Psalm 23 in it, with your own settings from <b>Shape the voice</b>.</p>`+
  (LN.favs.length?`<div class="lbl ln-h">Saved by you</div>`+LN.favs.map((f,i)=>`<div class="ln-fr"><button class="ln-v ${f.on?'on':''}" data-act="lnfav" data-i="${i}" data-key="fav:${i}"><span class="ln-pl">${LNPLAY}</span><span><b>${esc(f.n)}</b><small>${esc(lnV(f.v.id)[1]+(f.v.id2&&f.v.mix?' with '+lnV(f.v.id2)[1]:'')+(f.v.pack==='light'?' · light':''))}</small></span>${f.on?'<i>chosen</i>':''}</button><button class="ln-x" data-act="lnfavx" data-i="${i}" aria-label="Remove ${esc(f.n)}">×</button></div>`).join(''):'')+
  `<div class="lbl ln-h">Light voices</div>${LD.have.light?'':lnPackRow('light')}<div class="${LD.have.light?'':'ln-off'}">`+LNV.filter(v=>LNL.includes(v[0])).map(v=>lnVRow(v,'light')).join('')+`</div>
  <div class="lbl ln-h">Full voices</div>${lnPackRow('full')}${LD.have.full&&LD.slow>.9?'<p class="note">On this phone the full voices are made more slowly than they are spoken, so there can be quiet gaps. The light voices have none.</p>':''}<div class="${LD.have.full?'':'ln-off'}"><div class="ln-g">Women</div>`+LNV.filter(v=>v[2]==='w').map(v=>lnVRow(v,'full')).join('')+`<div class="ln-g">Men</div>`+LNV.filter(v=>v[2]==='m').map(v=>lnVRow(v,'full')).join('')+`</div>
  <p class="note">Voices: Kokoro-82M by hexgrad and Paradee-8M by Sahil Mahendrakar, both open models (Apache 2.0). They are computer voices, not recordings of anyone.</p>`; if(LD.busy) lnBar() }
ACT.lnv=el=>{const p=el.dataset.p; if(SM.id&&SM.key===el.dataset.key){smStop(); lnSmMark(); return} if(!LD.have[p]){toast(`Get the ${p} voices first`); return} LN.v={pack:p,id:el.dataset.id,id2:'',mix:0}; LN.favs.forEach(f=>f.on=false); lnSave(); $$('.ln-v').forEach(x=>{const on=x===el; x.classList.toggle('on',on); const i=x.querySelector('i'); if(i&&!on) i.remove(); if(on&&!i) x.insertAdjacentHTML('beforeend','<i>chosen</i>')}); if(LP.on||LP.held) lnRetune(1); else lnSample({key:el.dataset.key}); lnState()};
ACT.lnfav=el=>{const i=+el.dataset.i, f=LN.favs[i]; if(SM.id&&SM.key==='fav:'+i){smStop(); lnSmMark(); return} if(!LD.have[f.v.pack]){toast(`Get the ${f.v.pack} voices first`);return} LN.v={...f.v}; LN.k={...LN.k,...f.k}; LN.favs.forEach((x,j)=>x.on=j===i); lnSave(); lnDraw(); if(LP.on||LP.held) lnRetune(1); else lnSample({key:'fav:'+i})};
ACT.lnfavx=el=>{const f=LN.favs.splice(+el.dataset.i,1)[0]; lnSave(); lnDraw(); toast('Removed '+f.n)};

/* shaping */
function lnShape(el){ const v=LN.v, full=v.pack==='full', two=LNV.filter(x=>x[0]!==v.id&&(full||LNL.includes(x[0])));
  el.innerHTML=`<div class="ln-now"><div><span class="lbl">Shaping</span><b>${esc(lnVName())}</b></div><button class="btn sm" data-act="lntab" data-k="voices">Change voice</button></div>
  <div class="lbl ln-h">Start from</div><div class="ln-chips">${LNPRE.map((p,i)=>`<button class="chip ${Object.keys({...LNPLAIN,...p[1]}).every(k=>k==='vol'||LN.k[k]==={...LNPLAIN,...p[1]}[k])?'on':''}" data-act="lnpre" data-i="${i}">${p[0]}</button>`).join('')}</div>
  <div class="ln-ks">${LNK.map(k=>`<label class="ln-k"><span class="ln-kt"><b>${k[1]}</b><em id="lnk-${k[0]}">${k[7](LN.k[k[0]])}</em></span><input type="range" min="${k[4]}" max="${k[5]}" step="${k[6]}" value="${LN.k[k[0]]}" data-k="${k[0]}" data-inp="lnkin" data-chg="lnkch" aria-label="${k[1]}"><span class="ln-ke"><small>${k[2]}</small><small>${k[3]}</small></span></label>`).join('')}
  <div class="ln-k"><span class="ln-kt"><b>Blend with a second voice</b><em id="lnk-mix">${v.id2&&v.mix?v.mix+'%':'off'}</em></span><select class="inp" data-chg="lnmixv"><option value="">None</option>${two.map(x=>`<option value="${x[0]}" ${x[0]===v.id2?'selected':''}>${x[1]} (${x[2]==='w'?'woman':'man'}, ${x[3]==='gb'?'British':'American'})</option>`).join('')}</select>${v.id2?`<input type="range" min="0" max="100" step="5" value="${v.mix}" data-inp="lnmixin" data-chg="lnmix" aria-label="How much of the second voice"><span class="ln-ke"><small>all ${esc(lnV(v.id)[1])}</small><small>all ${esc(lnV(v.id2)[1])}</small></span>`:''}</div></div>
  <div class="ln-do"><button class="btn pri" id="ln-hear" data-act="lnhear">Hear it</button><button class="btn" data-act="lnplain">Without changes</button><button class="btn" data-act="lnkeepv">Save this voice</button></div>
  <p class="note">Let go of a slider and a few lines play with the change. If it is already reading, the change comes in at the next verse.</p>` }
const lnTouched=()=>{LN.favs.forEach(f=>f.on=false); lnSave()};
const lnTry=()=>{ if(LP.on||LP.held) lnRetune(); else if(LD.have[LN.v.pack]||LD.inmem[LN.v.pack]) lnSample() };
ACT.lnkin=el=>{const k=LNK.find(x=>x[0]===el.dataset.k), v=+el.value; $('#lnk-'+k[0]).textContent=k[7](v); if(k[0]==='vol'){LN.k.vol=v; const a=$('#ln-audio'); if(a&&LP.on) a.volume=lnGain()}};
ACT.lnkch=el=>{const k=el.dataset.k; LN.k[k]=+el.value; if(k==='vol'){lnSave(); if(!LP.on) lnTry(); return} lnTouched(); $$('.ln-chips .chip.on').forEach(c=>{if(c.dataset.act==='lnpre') c.classList.remove('on')}); lnTry()};
ACT.lnpre=el=>{LN.k={...LN.k,...LNPLAIN,...LNPRE[+el.dataset.i][1],vol:LN.k.vol}; lnTouched(); lnDraw(); lnTry()};
ACT.lnmixv=el=>{LN.v.id2=el.value; LN.v.mix=el.value?50:0; lnTouched(); lnDraw(); lnTry()}; ACT.lnmixin=el=>{$('#lnk-mix').textContent=+el.value?el.value+'%':'off'}; ACT.lnmix=el=>{LN.v.mix=+el.value; lnTouched(); lnState(); lnTry()};
ACT.lnhear=()=>{ if(SM.id){smStop(); lnSmMark(); return} if(LP.on){toast('It is reading now. Changes come in at the next verse.'); return} if(!LD.have[LN.v.pack]){toast(`Get the ${LN.v.pack} voices first`); ACT.lntab({dataset:{k:'voices'}}); return} lnSample() };
ACT.lnplain=()=>{ if(LP.on){toast('Pause the reading first'); return} if(!LD.have[LN.v.pack]){toast(`Get the ${LN.v.pack} voices first`); return} lnSample({k:{pace:1,pitch:0,body:0,expr:100,warm:0,soft:0,room:0},v:{...lnVoice(),id2:'',mix:0}}) };
ACT.lnkeepv=()=>Sheet.open({title:'Save this voice',render(el){ el.innerHTML=`<p class="sub" style="margin-top:0">${esc(lnV(LN.v.id)[1]+(LN.v.id2&&LN.v.mix?' with '+lnV(LN.v.id2)[1]:''))}, with every slider where it is now.</p><input class="inp" id="ln-fn" maxlength="28" value="${esc(lnV(LN.v.id)[1]+' at night')}" data-enter="lnkeepd" enterkeyhint="done"><div class="row" style="margin-top:12px"><button class="btn pri" data-act="lnkeepd">Save</button></div>` }});
ACT.lnkeepd=()=>{const n=$('#ln-fn').value.trim()||'My voice', k={...LN.k}; delete k.vol; LN.favs.forEach(f=>f.on=false); LN.favs=LN.favs.filter(f=>f.n!==n); LN.favs.unshift({n,v:{...LN.v},k,on:true}); lnSave(); Sheet.close(); lnDraw(); toast('Saved as '+n)};

/* the bar at the foot of the section */
function lnState(){ const b=$('#ln-foot'); if(!b) return; const on=LP.on, r=LP.at||LN.src||{k:'b',id:R.s.b,c:R.s.c}; if(!b.firstChild) b.innerHTML=`<div class="ln-t"><b id="ln-ti"></b><small id="ln-su"></small></div><div class="ln-c"><button data-act="lnch" data-d="-1" aria-label="Chapter back" class="flip">${LNCH}</button><button data-act="lnvs" data-d="-1" aria-label="Verse back" class="flip">${LNVS}</button><button class="go" data-act="lnpp" id="ln-pp" aria-label="Play"></button><button data-act="lnvs" data-d="1" aria-label="Next verse">${LNVS}</button><button data-act="lnch" data-d="1" aria-label="Next chapter">${LNCH}</button></div>`;
  const pp=$('#ln-pp'); if(pp.dataset.s!==String(on)){pp.dataset.s=on; pp.innerHTML=on?LNPAUSE:LNPLAY; pp.setAttribute('aria-label',on?'Pause':'Play')} $('#ln-ti').textContent=lnName(r,LP.on||LP.held); const tb=$('#tabs [data-t=listen]'); if(tb) tb.classList.toggle('live',on); lnBarText(); lnMedia(); const nb=$('#ln-npp'); if(nb) nb.innerHTML=on?LNPAUSE:LNPLAY }
const lnMS=s=>{s=Math.max(0,Math.round(s)); const m=Math.ceil(s/60); return m>=60?Math.floor(m/60)+' h '+(m%60?m%60+' min':''):m+' min'};
function lnBarText(){ const s=$('#ln-su'); if(!s) return; let t=lnVName(); if(LP.on||LP.held) t=''; if(LD.busy) t=(LD.have[LD.busy]?'Waking the voice':'Getting the voice, '+Math.round(Math.min(1,LD.got/LD.size)*100)+'%'); else if(LP.on&&!LP.cur) t='One moment…'; else if(LP.on||LP.held){ const ld=lnLead(), need=lnTarget(); t=[LP.left?lnMS(LP.left-LP.played)+' left':LN.timer==='ch'?'to the chapter’s end':'all night',LP.done||ld>=need-25?'all ready':ld>60?Math.floor(ld/60)+' min ready':''].filter(Boolean).join(' · ') } if(s.textContent!==t) s.textContent=t }
const lnClock=()=>{lnBarText(); nightText()};
function lnLine(){ const t=$('#ln-ti'); if(t) t.textContent=lnName(LP.at,1); nightText() }
ACT.lnpp=()=>lnToggle(); ACT.lnvs=el=>lnVerse(+el.dataset.d); ACT.lnch=el=>lnChap(+el.dataset.d);

/* nearly black screen */
let _nh; ACT.lndim=()=>{ let n=$('#ln-night'); if(!n){ n=document.createElement('div'); n.id='ln-night'; n.innerHTML=`<div id="ln-nt"><b></b><small></small></div><div id="ln-nc"><button data-act="lnvs" data-d="-1" class="flip" aria-label="Verse back">${LNVS}</button><button data-act="lnpp" id="ln-npp" aria-label="Play or pause"></button><button data-act="lnvs" data-d="1" aria-label="Next verse">${LNVS}</button></div><button id="ln-nx" data-act="lnbright">Leave the dark</button>`; document.body.appendChild(n); n.addEventListener('click',()=>nightWake()) }
  n.className='on'; LN._tc=$('meta[name=theme-color]').content; $('meta[name=theme-color]').content='#000000'; try{history.pushState({lnn:1},'')}catch(e){} try{const q=document.documentElement.requestFullscreen; if(q) q.call(document.documentElement,{navigationUI:'hide'}).catch(()=>{})}catch(e){} if(!LP.on&&(LD.have[LN.v.pack]||LD.inmem[LN.v.pack])) lnResume(); lnState(); nightText(); nightWake() };
function nightWake(){ const n=$('#ln-night'); n.classList.add('awake'); clearTimeout(_nh); _nh=setTimeout(()=>n.classList.remove('awake'),6000) }
function nightText(){ const n=$('#ln-night'); if(!n||!n.classList.contains('on')) return; $('#ln-nt b').textContent=lnName(LP.at||LN.src,1); { const r=LP.at||{}, h=((r.c||0)*7+(r.v||0)*13)%60; $('#ln-nt').style.transform=`translate(${h%11-5}vw,${h%17-8}vh)` } $('#ln-nt small').textContent=LP.on&&LP.left?lnMS(LP.left-LP.played)+' left':LP.on?'':'quiet' }
function nightOff(pop){ const n=$('#ln-night'); if(!n||!n.classList.contains('on')) return; n.className=''; $('meta[name=theme-color]').content=LN._tc||'#14110d'; delete LN._tc; if(document.fullscreenElement) document.exitFullscreen().catch(()=>{}); if(!pop&&history.state&&history.state.lnn) history.back() }
ACT.lnbright=()=>nightOff(); addEventListener('popstate',()=>nightOff(true));

/* doors from the rest of the app */
{ const b=document.createElement('button'); b.dataset.act='lnread'; b.setAttribute('aria-label','Read this chapter aloud'); b.title='Read aloud'; b.className='ln-rb'; b.innerHTML=LNMOON; $('.rd-bar').appendChild(b) }
const lnGo=r=>{ Sheet.close(); LN.tab='tonight'; LN.src={...r,v:undefined}; LN.last=null; lnSave(); go('listen'); $('#v-listen').scrollTop=0; if(LD.have.light||LD.have.full||LD.inmem.light||LD.inmem.full){ if(!LD.have[LN.v.pack]&&!LD.inmem[LN.v.pack]) LN.v={pack:LD.have.light?'light':'full',id:LN.v.id,id2:'',mix:0}; lnPlay(r) } else lnCheck().then(()=>{ if(LD.have[LN.v.pack]) lnPlay(r); else lnDraw() }) };
ACT.lnread=()=>lnGo({k:'b',id:R.s.b,c:R.s.c,tr:lnEn(R.s.tr)});
ACT.lnverse=()=>{const o=Sheet.top(); lnGo({k:'b',id:o.b,c:o.c,v:o.v,tr:lnEn(R.s.tr)})};
ACT.lntext=()=>{const o=Sheet.top(), c=o.d&&o.d.c[o.ci]; if(!c) return; const n=o.d.c.slice(0,o.ci+1).filter(x=>!/translator.s notes/i.test(x.h||'')).length; lnGo({k:'x',id:o.id,c:Math.max(1,n),t:o.title.replace(/\s*\([^)]*\)/g,''),h:c.h||''})};
/* a slow second hand, in case the player itself has gone quiet */
setInterval(()=>{ if(LP.on&&LP.out) lnTick() },1000);
lnCheck();
