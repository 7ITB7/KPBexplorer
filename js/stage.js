'use strict';
/* The 3D stage: one full-screen WebGL canvas shared by every 3D view (one renderer, so a phone never holds several at once).
   A view is {id,title,build(X)} and build returns {scene,cam,step?,labels?,card,close?,tap?,...}. */
const X3={rn:null,v:null,def:null,W:0,H:0,dirty:true,run:false,pr:1,slow:0,n:0,last:0,pool:[],tok:0};
const V3=(x,y,z)=>new THREE.Vector3(x,y,z), RAD=Math.PI/180;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)), ease=t=>t<.5?4*t*t*t:1-Math.pow(-2*t+2,3)/2, mixN=(a,b,t)=>a+(b-a)*t, smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1); return t*t*(3-2*t)};
const calm=()=>window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches;
const ic3=p=>`<svg class="ic" viewBox="0 0 24 24">${p}</svg>`;

function x3Dom(){ if($('#x3')) return; const d=document.createElement('div'); d.id='x3'; d.setAttribute('role','dialog'); d.setAttribute('aria-label','3D view');
  d.innerHTML=`<div id="x3host"></div><div id="x3lab" aria-hidden="true"></div><div id="x3veil"><span></span></div>
  <div id="x3top"><button data-act="x3close" aria-label="Close the 3D view">${ic3('<path d="M15 5l-7 7 7 7"/>')}</button><div id="x3ttl"></div><button data-act="x3info" aria-label="What is real and what is reconstructed">${ic3('<circle cx="12" cy="12" r="9"/><path d="M12 11v5.5M12 7.4v.2"/>')}</button></div>
  <div id="x3bar"></div><div class="map-card" id="x3card"></div>`;
  document.body.insertBefore(d,$('#sheet-bg')); x3Input($('#x3host')); if(window.ResizeObserver) new ResizeObserver(x3Lift).observe($('#x3card')) }

/* start the shared renderer; false when the phone or browser has no WebGL */
function x3Renderer(){ if(X3.rn) return true;
  try{ const cv=document.createElement('canvas'); cv.id='x3cv'; const rn=new THREE.WebGLRenderer({canvas:cv,antialias:true,powerPreference:'high-performance'});
    rn.outputEncoding=THREE.sRGBEncoding; X3.rn=rn; X3.pr=Math.min(window.devicePixelRatio||1,2); $('#x3host').appendChild(cv);
    cv.addEventListener('webglcontextlost',e=>{e.preventDefault(); X3.run=false; x3Veil('The phone paused the 3D view to save memory. Close it and open it again.')});
    return true }catch(e){ return false } }

function x3Veil(t){const v=$('#x3veil'); if(!v) return; v.classList.toggle('on',t!=null); if(t!=null) v.firstChild.textContent=t}
async function x3Open(def,arg){ x3Dom(); Sheet.close(); if(typeof stopPlay==='function'&&typeof M!=='undefined'&&(M.playing||M.timer)) stopPlay();
  const had=!!X3.def; x3Drop(); const tok=++X3.tok; X3.def=def; $('#x3').className='on x3-'+def.id; $('#x3ttl').textContent=def.title; $('#x3card').innerHTML=''; $('#x3bar').innerHTML=''; document.body.classList.add('has3d');
  if(!had) try{history.pushState({x3:1},'')}catch(e){}
  if(!x3Renderer()){ x3Veil(null); $('#x3card').innerHTML=`<div class="t">This phone or browser could not start 3D.</div><div class="d" style="max-height:none">It needs WebGL. Chrome usually has it; it can be off in battery saver or in an in-app browser. ${esc(def.flat||'')}</div><div class="ctl">${def.flatBtn||''}<button class="wide" data-act="x3close">Close</button></div>`; return false }
  x3Veil(def.wait?def.wait(arg||{}):'Building the view…'); await wait(30); let v;
  try{ v=await def.build(arg||{}) }catch(e){ console.error(e); v=null }
  if(tok!==X3.tok){ if(v) x3Free(v); return false }
  if(!v){ x3Veil('Could not load this view. Check the connection and try again.'); return false }
  X3.v=v; X3.slow=0; X3.n=0; X3.last=0; x3Size(); if(v.ready) v.ready(); if(v.card) v.card(); x3Veil(null); X3.dirty=true; X3.run=true; requestAnimationFrame(x3Frame); return true }
function x3Free(v){ if(v.close) try{v.close()}catch(e){} const seen=new Set(), kill=o=>{if(o&&o.dispose&&!seen.has(o)){seen.add(o); o.dispose()}};
  (v.scenes||[v.scene]).forEach(s=>s&&s.traverse(o=>{ kill(o.geometry); [].concat(o.material||[]).forEach(m=>{for(const k in m){const t=m[k]; if(t&&t.isTexture) kill(t)} if(m.uniforms) for(const k in m.uniforms){const t=m.uniforms[k].value; if(t&&t.isTexture) kill(t)} kill(m)}); if(o.isInstancedMesh) kill(o); if(o.shadow&&o.shadow.map) kill(o.shadow.map) })); (v.trash||[]).forEach(kill) }
function x3Drop(){ X3.run=false; const v=X3.v; X3.v=null; if(v) x3Free(v); if(X3.rn){X3.rn.toneMapping=THREE.NoToneMapping; X3.rn.toneMappingExposure=1; X3.rn.shadowMap.enabled=false; X3.rn.autoClear=true; X3.rn.renderLists.dispose()} X3.pool.forEach(e=>e.style.display='none') }
function x3Close(fromPop){ if(!X3.def) return; const d=X3.def; X3.tok++; x3Drop(); X3.def=null; $('#x3').className=''; document.body.classList.remove('has3d'); if(!fromPop&&history.state&&history.state.x3) history.back(); if(d.after) d.after() }
ACT.x3close=()=>x3Close();
addEventListener('popstate',()=>{ if(!X3.def) return; if($('#sheet').classList.contains('on')){Sheet.close(); try{history.pushState({x3:1},'')}catch(e){} return} x3Close(true) });
document.addEventListener('keydown',e=>{ if(e.key==='Escape'&&X3.def&&!$('#sheet').classList.contains('on')) x3Close() });
ACT.x3info=()=>{const d=X3.def; if(d&&d.info) Sheet.open({title:'What is real here',render(el){el.innerHTML='<div class="prose x3info">'+d.info()+'</div>'}})};
/* leaving through any link (read a verse, open the map) closes the stage first */
const _go3=go; go=function(t){ if(X3.def) x3Close(); return _go3(t) };

/* the row of buttons rides just above the card, whatever its height */
function x3Lift(){const b=$('#x3bar'), c=$('#x3card'); if(b&&c) $('#x3').style.setProperty('--x3b',(c.offsetHeight?c.offsetHeight+16:12)+'px'); X3.dirty=true}
function x3Size(){ if(!X3.rn||!X3.def) return; const h=$('#x3host'), w=h.clientWidth, H=h.clientHeight; if(!w||!H) return; X3.W=w; X3.H=H; X3.rn.setPixelRatio(X3.pr); X3.rn.setSize(w,H,false); const v=X3.v; if(v){v.cam.aspect=w/H; if(v.fit) v.fit(w,H); v.cam.updateProjectionMatrix()} X3.dirty=true }
addEventListener('resize',x3Size);
document.addEventListener('visibilitychange',()=>{X3.last=0; X3.dirty=true});
function x3Frame(now){ if(!X3.run||!X3.v) return; requestAnimationFrame(x3Frame); if(document.hidden) return; const v=X3.v, raw=X3.last?now-X3.last:16, dt=Math.min(.1,raw/1000); X3.last=now;
  if(X3.fly){const f=X3.fly, t=clamp((now-f.t0)/f.dur,0,1); f.fn(ease(t),t); X3.dirty=true; if(t>=1){X3.fly=null; if(f.end) f.end()}}
  const live=v.step?v.step(dt,now/1000):false; if(!live&&!X3.dirty){X3.was=false; return}
  /* a phone that cannot keep up gets a softer picture instead of a slow one */
  if(X3.was){ X3.n++; if(X3.n>12&&raw<400) X3.slow=X3.slow?X3.slow*.93+raw*.07:raw; if(X3.n>45&&X3.slow>38&&X3.pr>1){X3.pr=Math.max(1,X3.pr-.35); X3.n=0; X3.slow=0; x3Size()} }
  X3.was=true; X3.dirty=false; if(v.draw) v.draw(X3.rn); else X3.rn.render(v.scene,v.cam); x3Labels(v) }
const x3Fly=(dur,fn,end)=>{ X3.fly={t0:performance.now(),dur:calm()?1:dur,fn,end}; X3.dirty=true };

/* labels: plain HTML over the canvas, most important first, never overlapping */
const _lv=new THREE.Vector3();
function x3Labels(v){ const L=v.labels?v.labels():[], box=[], W=X3.W, H=X3.H, bot=H-($('#x3card').offsetHeight||0)-14; let k=0;
  for(const l of L){ _lv.copy(l.p); if(l.dir) _lv.add(v.cam.position); _lv.project(v.cam); if(_lv.z>1||_lv.z<-1) continue; const x=(_lv.x+1)/2*W, y=(1-_lv.y)/2*H+(l.dy||0); if(x<-30||x>W+30||y<52||y>bot) continue;
    const w=(l.w||(l.w=l.t.length*6.3+14))/2, h=l.h||19; if(!l.force&&box.some(b=>Math.abs(b[0]-x)<b[2]+w&&Math.abs(b[1]-y)<(b[3]+h)/2+1)) continue; box.push([x,y,w,h]);
    let e=X3.pool[k]; if(!e){e=document.createElement('span'); $('#x3lab').appendChild(e); X3.pool.push(e)} k++; if(e._t!==l.t||e._c!==l.c){e.innerHTML=l.html||esc(l.t); e.className=l.c||''; e._t=l.t; e._c=l.c}
    e.style.display=''; e.style.opacity=l.o==null?1:l.o; e.style.transform=`translate(-50%,-50%) translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`; if(k>70) break }
  for(;k<X3.pool.length;k++) if(X3.pool[k].style.display!=='none') X3.pool[k].style.display='none' }

/* one finger drags, two fingers pinch, a short press taps */
function x3Input(el){ const P=new Map(); let pd=0, moved=0, t0=0, sx=0, sy=0, vx=0, vy=0;
  el.addEventListener('pointerdown',e=>{ const v=X3.v; if(!v) return; try{el.setPointerCapture(e.pointerId)}catch(_){} P.set(e.pointerId,[e.clientX,e.clientY]); if(P.size===1){moved=0; t0=performance.now(); sx=e.clientX; sy=e.clientY; vx=vy=0; X3.glide=null} else if(P.size===2){const [a,b]=[...P.values()]; pd=Math.hypot(a[0]-b[0],a[1]-b[1]); moved=99} });
  el.addEventListener('pointermove',e=>{ const v=X3.v, o=P.get(e.pointerId); if(!v||!o) return; const dx=e.clientX-o[0], dy=e.clientY-o[1]; o[0]=e.clientX; o[1]=e.clientY; moved+=Math.abs(dx)+Math.abs(dy);
    if(P.size===2){const [a,b]=[...P.values()], d=Math.hypot(a[0]-b[0],a[1]-b[1]); if(pd&&v.zoom) v.zoom(pd/Math.max(20,d)); pd=d; if(v.pan) v.pan(dx/2,dy/2)} else if(P.size===1&&moved>5&&v.drag){v.drag(dx,dy); vx=dx; vy=dy} X3.dirty=true });
  const up=e=>{ const v=X3.v, had=P.delete(e.pointerId); if(!v||!had) return; if(P.size===1) moved=99; if(P.size) return; if(e.type==='pointerup'&&moved<9&&performance.now()-t0<450&&v.tap){const r=el.getBoundingClientRect(); v.tap(sx-r.left,sy-r.top)}
    else if(moved>14&&moved<99999&&v.drag&&!calm()&&Math.hypot(vx,vy)>3&&moved!==99){let a=vx, b=vy; X3.fly||x3Fly(420,(q,t)=>{const k=(1-t)*(1-t)*.5; v.drag(a*k,b*k)})} X3.dirty=true };
  el.addEventListener('pointerup',up); el.addEventListener('pointercancel',up);
  el.addEventListener('wheel',e=>{e.preventDefault(); const v=X3.v; if(v&&v.zoom){v.zoom(Math.exp(e.deltaY*.0012)); X3.dirty=true}},{passive:false}) }
/* orbit camera used by the tower, the threads and the models */
function orbit(o){ const c=o.cam, S=o.s; const put=()=>{S.ph=clamp(S.ph,S.ph0||.08,S.ph1||1.5); S.d=clamp(S.d,S.d0||1,S.d1||1e4); const y=S.t; c.position.set(y.x+S.d*Math.sin(S.ph)*Math.sin(S.th),y.y+S.d*Math.cos(S.ph),y.z+S.d*Math.sin(S.ph)*Math.cos(S.th)); c.lookAt(y); if(o.off) c.setViewOffset(X3.W||1,X3.H||1,0,(X3.H||1)*o.off,X3.W||1,X3.H||1); X3.dirty=true};
  const pan=(dx,dy)=>{const k=S.d*.0016, r=V3(Math.cos(S.th),0,-Math.sin(S.th)), f=V3(Math.sin(S.th),0,Math.cos(S.th)); S.t.addScaledVector(r,-dx*k).addScaledVector(f,-dy*k*Math.cos(S.ph)); S.t.y+=dy*k*Math.sin(S.ph); if(o.bound) o.bound(S.t); put()};
  return {S,put,drag:(dx,dy)=>{S.th-=dx*.006; S.ph-=dy*.005; put()},zoom:k=>{S.d*=k; put()},pan,
    to:(g,dur,end)=>{const a={th:S.th,ph:S.ph,d:S.d,t:S.t.clone()}; let th=g.th==null?a.th:g.th; while(th-a.th>Math.PI) th-=2*Math.PI; while(th-a.th<-Math.PI) th+=2*Math.PI; x3Fly(dur||1200,e=>{S.th=mixN(a.th,th,e); S.ph=mixN(a.ph,g.ph==null?a.ph:g.ph,e); S.d=mixN(a.d,g.d==null?a.d:g.d,e); if(g.t) S.t.lerpVectors(a.t,g.t,e); put()},end)}} }
/* soft round glow used for flames, stars and markers */
function glowTex(stops){const c=document.createElement('canvas'); c.width=c.height=128; const g=c.getContext('2d'), r=g.createRadialGradient(64,64,0,64,64,64); stops.forEach(s=>r.addColorStop(s[0],s[1])); g.fillStyle=r; g.fillRect(0,0,128,128); return new THREE.CanvasTexture(c)}
/* repeatable noise, so a view looks the same every time it opens */
function rng(s){return()=>{s|=0; s=s+0x6D2B79F5|0; let t=Math.imul(s^s>>>15,1|s); t=t+Math.imul(t^t>>>7,61|t)^t; return((t^t>>>14)>>>0)/4294967296}}
/* pick the nearest labelled point to a tap */
function x3Near(list,x,y,max){let best=null, bd=max||30; for(const l of list){_lv.copy(l.p).project(X3.v.cam); if(_lv.z>1) continue; const d=Math.hypot((_lv.x+1)/2*X3.W-x,(1-_lv.y)/2*X3.H-y); if(d<bd){bd=d; best=l}} return best}
async function J3(p){ try{const r=await fetch('data/3d/'+p); return r.ok?await r.arrayBuffer():null}catch(e){return null} }
const loadTex=u=>new Promise((ok,no)=>new THREE.TextureLoader().load(u,ok,undefined,no));
