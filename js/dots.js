'use strict';
/* Connect the dots.
   A research engine across the Bible's original words, places and stars, built from the app's own
   word-by-word data (STEPBible), concordance and OpenBible cross-references.
   - Hidden twins: verses that share several rare Hebrew or Greek words with a verse, ranked by how rare
     the shared words are. Each link is checked against the 340,000 published cross-references: a link
     that no list records is marked as possibly unnoticed. Each also gets a chance estimate.
   - Where they meet: verses where several words, places or stars you name come together.
   - Hunt: ask in plain words; the AI picks the terms, the engine searches, the AI reports with citations.
   - Examine: an Advocate, a Skeptic (a different AI) and a Judge weigh one link.
   Everything except Hunt and Examine works offline and without AI. */
const DT={mode:'twins',ref:'',busy:false,trail:[],cur:-1,meetQ:'',meet:null,huntQ:'',hunt:null,saved:Store.get('dots.saved',[]),only:Store.get('dots.only',false)};
const NV={H:23145,G:7957,ALL:31102};
const comb=(n,k)=>{let r=1; for(let i=1;i<=k;i++) r=r*(n-k+i)/i; return r};
const pkRef=pk=>{const u=unpack(pk); return refStr(u.b,u.c,u.v)};
const pkDot=pk=>{const u=unpack(pk); return u.b+'.'+u.c+'.'+u.v};
async function ilVerse(b,c,v){ if(BI[b]>65) return null; const d=await J(`il/${b}.json`); return d&&d[c-1]&&d[c-1][v-1]||null }
const concOf=L=>J(`lex/c${L}.json`);
const isName=g=>/^[A-Z]/.test(g||'')&&!/^(God|LORD|Lord|I|O)\b/.test(g);
/* cross-references: does a published list link these two verses (either direction)? */
async function xrLinked(a,b){
  const A=unpack(a), B=unpack(b);
  const has=async(F,T)=>{ if(BI[F.b]>65) return false; const x=await J(`xr/${F.b}.json`); const L=x&&x[F.c+':'+F.v]||[];
    return L.some(r=>{const q=dotRef(r); return q.b===T.b&&q.c===T.c&&T.v>=q.v&&T.v<=(q.v2||q.v)})};
  return (await has(A,B))||(await has(B,A));
}

/* ---------- engine: hidden twins ---------- */
async function findTwins(b,c,v){
  const ws=await ilVerse(b,c,v); if(!ws) return {err:'Word-by-word data covers the 66 books of the Hebrew Bible and New Testament. Pick a verse from one of those.'};
  const L=BI[b]<39?'H':'G', conc=await concOf(L); if(!conc) return {err:'Could not load the concordance. Check the connection, or save the dictionary for offline use.'};
  const N=NV[L], seed=pack(b,c,v), T=new Map();
  ws.forEach(w=>{const s=w[3]; if(!s||T.has(s)) return; const list=conc[s]; if(!list) return; const df=list.length; if(df>=300||df<2) return;
    T.set(s,{s,w:w[0],tr:w[1],g:w[2],df,idf:Math.log(N/df),name:isName(w[2]),list})});
  const terms=[...T.values()]; if(!terms.length) return {terms,res:[],note:'Every word in this verse is either very common or used only here, so there is nothing rare to match on.'};
  const S=new Map();
  terms.forEach(t=>t.list.forEach(pk=>{ if(pk===seed) return; let r=S.get(pk); if(!r){r={pk,score:0,words:[]}; S.set(pk,r)} r.score+=t.idf; r.words.push(t)}));
  let res=[...S.values()].filter(r=>r.words.length>=2||r.words[0].df<=6);
  /* rank by how unlikely the shared set is by chance: expected number of verses sharing that many of these words,
     treating word use as independent (a rough but honest yardstick) */
  res.forEach(r=>{const u=unpack(r.pk); r.near=u.b===b&&u.c===c&&Math.abs(u.v-v)<=3;
    const p=r.words.reduce((a,t)=>a*t.df/N,1); r.chance=Math.min(999,comb(terms.length,r.words.length)*N*p);
    r.names=r.words.every(t=>t.name); r.score=Math.max(0,-Math.log10(r.chance)+2)*(r.near?.4:1)});
  res.sort((a,b)=>b.score-a.score); res=res.slice(0,40);
  await Promise.all(res.map(async r=>{r.known=await xrLinked(seed,r.pk)}));
  return {terms,res,seed};
}
const chanceTxt=x=>x<.001?'far beyond chance':x<.05?'very unlikely by chance':x<.5?'unlikely by chance':x<3?'could happen by chance':'common by chance';
const chanceCls=x=>x<.05?'g':x<.5?'b':'';

/* ---------- engine: where they meet ---------- */
const STARS={pleiades:'H3598',kimah:'H3598',orion:'H3685',kesil:'H3685',bear:'H5906',arcturus:'H5906',ash:'H5906',ayish:'H5906',mazzaroth:'H4216',mazzaloth:'H4216',zodiac:'H4216'};
async function resolveTerm(q){
  q=q.trim(); if(!q) return null; const lo=q.toLowerCase();
  /* a verse */
  if(/\d/.test(q)&&!/^[hg]\s*\d+[a-z]?$/i.test(q)){const r=parseRef(q); if(r&&r.v){const ws=await ilVerse(r.b,r.c,r.v); if(!ws) return {label:q,err:'No word-by-word data for that verse'};
      const L=BI[r.b]<39?'H':'G', conc=await concOf(L), N=NV[L]; const parts=[]; const seen=new Set();
      ws.forEach(w=>{const s=w[3], list=conc&&conc[s]; if(!list||seen.has(s)||list.length>=300||list.length<2) return; seen.add(s); parts.push({s,g:w[2],list,idf:Math.log(N/list.length)*(isName(w[2])?.5:1)})});
      return {label:refStr(r.b,r.c,r.v),kind:'verse',parts,self:pack(r.b,r.c,r.v)}}}
  /* a place */
  const P=await J('places.json'); const pi=(P||[]).findIndex(p=>p.n.toLowerCase()===lo);
  if(pi>=0){const p=P[pi]; return {label:p.n,kind:'place',pi,parts:[{s:'place:'+pi,g:p.n,list:p.v,idf:Math.log(NV.ALL/Math.max(1,p.v.length))}]}}
  /* a star name, a Strong's number, or an English word */
  const codes=[]; if(STARS[lo]) codes.push(STARS[lo]);
  else if(/^[hg]\s*\d+[a-z]?$/i.test(q)) codes.push(q.replace(/\s/g,'').toUpperCase());
  else for(const L of ['H','G']){const d=await loadLex(L); if(!d) continue; let best=null, bs=0;
    for(const k in d){const e=d[k], g=plain(e.g); let sc=0; if(g===lo) sc=900; else if(g.split(/[ :;,/]+/).includes(lo)) sc=600; else if((' '+plain(e.k)+' ').includes(' '+lo+' ')) sc=150;
      if(sc){sc+=Math.log((e.n||0)+1)*12; if(sc>bs){bs=sc;best=k}}}
    if(best&&bs>=300) codes.push(best)}
  if(!codes.length) return {label:q,err:'Not found as a verse, place, star or word'};
  const parts=[]; for(const code of codes){const e=await lexEntry(code); if(!e) continue; const L=e.key[0], conc=await concOf(L), list=conc&&conc[e.key]; if(!list) continue;
    const df=list.length>=300?Math.max(300,e.n||300):list.length; parts.push({s:e.key,g:e.g,l:e.l,list,idf:Math.log(NV[L]/df),capped:list.length>=300})}
  return parts.length?{label:q,kind:STARS[lo]?'star':'word',parts}:{label:q,err:'No uses found'};
}
function meetScore(groups){
  const S=new Map(), self=new Set(groups.filter(g=>g.self).map(g=>g.self));
  groups.forEach((g,gi)=>{const best=new Map(); g.parts.forEach(p=>p.list.forEach(pk=>{const o=best.get(pk); if(!o||o.idf<p.idf) best.set(pk,p)}));
    best.forEach((p,pk)=>{ if(self.has(pk)) return; let r=S.get(pk); if(!r){r={pk,score:0,met:[]}; S.set(pk,r)} r.score+=p.idf; r.met.push({gi,g:p.g,s:p.s})})});
  const need=Math.min(2,groups.length);
  return [...S.values()].filter(r=>r.met.length>=need).sort((a,b)=>b.met.length-a.met.length||b.score-a.score).slice(0,40);
}

/* ---------- view ---------- */
VIEW.dots=renderDots;
function renderDots(){const el=$('#dots'); if(!el) return;
  el.innerHTML=`<div class="dt-hero"><div class="lbl">Research engine</div><h1 class="dt-h">Connect the dots</h1>
  <p class="sub">Links across the original Hebrew and Greek words, the places and the stars, tested against chance and against every published cross-reference, so what is left is what nobody has listed.</p></div>`
  +seg([['twins','Hidden twins'],['meet','Where they meet'],['hunt','✦ Hunt'],['saved','Saved'+(DT.saved.length?' · '+DT.saved.length:'')]],DT.mode,'dtmode')+'<div id="dtb"></div>';
  ({twins:dtTwins,meet:dtMeet,hunt:dtHunt,saved:dtSaved})[DT.mode]($('#dtb'));
}
ACT.dtmode=el=>{DT.mode=el.dataset.k; renderDots()};

/* twins tab */
function dtTwins(el){
  const step=DT.trail[DT.cur];
  el.innerHTML=`<div class="dt-ask"><input id="dt-ref" class="inp" placeholder="A verse, e.g. Job 38:31" value="${esc(DT.ref||(step?step.label:''))}" data-enter="dtgo"><button class="btn pri" data-act="dtgo">Find twins</button></div>
  ${DT.trail.length?trailHTML():''}<div id="dt-out">${step?'':dtIntro()}</div>`;
  if(step) drawTwins(step);
}
function dtIntro(){return `<div class="dt-how"><p><b>How it works.</b> Pick a verse. The engine takes its rare original words and finds every other verse that shares several of them. The rarer the shared words, the stronger the link.</p>
<p><b class="gold">Gold</b> marks a link that none of the 340,000 published cross-references record: possibly unnoticed. Each link also gets an honest chance estimate, so coincidences show up as coincidences.</p>
<p>Follow any result to keep going. The dots you follow become a trail.</p></div>
<div class="lbl" style="margin:18px 0 8px">Start somewhere</div><div class="chips">${['Job 38:31','Genesis 1:2','Isaiah 40:22','Psalms 19:1','Amos 5:8','Micah 5:2','Ezekiel 1:16','Daniel 12:4','John 3:14','Revelation 12:1'].map(r=>`<button class="chip" data-act="dtstart" data-r="${r}">${r}</button>`).join('')}</div>`}
ACT.dtstart=el=>{DT.ref=el.dataset.r; DT.trail=[]; DT.cur=-1; dtRun(el.dataset.r)};
ACT.dtgo=()=>{const q=$('#dt-ref').value; DT.ref=q; DT.trail=[]; DT.cur=-1; dtRun(q)};
ACT.dtfollow=el=>{const pk=+el.dataset.pk; DT.trail=DT.trail.slice(0,DT.cur+1); dtRun(pkRef(pk),{from:DT.trail[DT.cur],via:+el.dataset.pk})};
ACT.dtstep=el=>{DT.cur=+el.dataset.i; DT.ref=DT.trail[DT.cur].label; dtTwins($('#dtb'))};
async function dtRun(q,o={}){
  const r=parseRef(q||''); if(!r||!r.v){toast('Type a verse, like Job 38:31');return}
  DT.mode='twins'; if(curTab!=='dots') go('dots'); else renderDots();
  const out=$('#dt-out'); if(out) out.innerHTML='<div class="think"><i></i><span>Reading the original words and searching every verse…</span></div>';
  const res=await findTwins(r.b,r.c,r.v);
  const step={label:refStr(r.b,r.c,r.v),b:r.b,c:r.c,v:r.v,pk:pack(r.b,r.c,r.v),r:res};
  if(o.from){const link=o.from.r.res&&o.from.r.res.find(x=>x.pk===step.pk); step.in=link?{known:link.known}:null}
  DT.trail.push(step); DT.cur=DT.trail.length-1; DT.ref=step.label; dtTwins($('#dtb'));
}
function trailHTML(){ if(DT.trail.length<2) return '';
  return '<div class="trail" aria-label="Your trail">'+DT.trail.map((s,i)=>`${i?`<span class="tl ${s.in&&!s.in.known?'new':''}"></span>`:''}<button class="td ${i===DT.cur?'on':''} ${s.in&&!s.in.known?'new':''}" data-act="dtstep" data-i="${i}"><i></i><span>${esc(s.label)}</span></button>`).join('')+'</div>'}
function drawTwins(step){
  const out=$('#dt-out'), R=step.r; if(!out) return;
  if(R.err){out.innerHTML=`<p class="note">${esc(R.err)}</p>`;return}
  const terms=R.terms||[]; const ot=BI[step.b]<39;
  let h=`<div class="dt-seed"><div class="lbl">${esc(step.label)}</div><p class="vt" id="dt-seedtx">…</p>
    <div class="chips sm">${terms.length?terms.sort((a,b)=>b.idf-a.idf).map(t=>`<button class="chip w" data-act="lex" data-s="${esc(t.s)}"><span class="${ot?'heb':'grk'}">${esc(t.w)}</span> ${esc(t.g)} <small>${t.df}×</small></button>`).join(''):''}</div>
    <p class="sub" style="margin:8px 0 0">${terms.length} rare ${terms.length===1?'word':'words'} to match on. The number is how many verses use each one.</p></div>`;
  if(R.note) h+=`<p class="note">${esc(R.note)}</p>`;
  else if(R.res&&!R.res.length) h+=`<p class="note">No other verse shares enough of these rare words. Try a neighbouring verse, or Where they meet with words you pick.</p>`;
  const list=(R.res||[]).filter(x=>!DT.only||!x.known);
  if(R.res&&R.res.length){const nu=R.res.filter(x=>!x.known).length;
    h+=`<div class="dt-sum"><div><b>${R.res.length}</b><span>twins</span></div><div class="gold"><b>${nu}</b><span>not in any list</span></div><div><b>${R.res.filter(x=>x.chance<.05).length}</b><span>beyond chance</span></div></div>`;
    h+=`<svg class="web" id="dt-web" viewBox="-160 -160 320 320" role="img" aria-label="Map of the twins"></svg>`;
    h+=`<label class="tgl"><input type="checkbox" data-chg="dtonly" ${DT.only?'checked':''}> Only links no list records</label>`;
  }
  h+=list.map((x,i)=>twinCard(x,step,i)).join('')||(R.res&&R.res.length?'<p class="note">Every twin here is already in a cross-reference list.</p>':'');
  out.innerHTML=h;
  verseText('KJV',step.b,step.c,step.v).then(t=>{const e=$('#dt-seedtx'); if(e) e.textContent=t});
  list.forEach((x,i)=>{const u=unpack(x.pk); verseText('KJV',u.b,u.c,u.v).then(t=>{const e=$('#dtt'+i); if(e) e.textContent=t})});
  drawWeb(step,list);
}
function twinCard(x,step,i){const ot=BI[step.b]<39;
  return `<div class="tw ${x.known?'':'new'}" id="tw${i}"><div class="tw-h"><button class="tw-ref" data-act="goref" data-ref="${pkDot(x.pk)}">${esc(pkRef(x.pk))}</button>
  <span class="tag ${x.known?'':'g'}">${x.known?'already listed':'not in any list'}</span>${x.near?'<span class="tag">next door</span>':''}</div>
  <p class="vt" id="dtt${i}">…</p>
  <div class="chips sm">${x.words.map(t=>`<span class="chip w"><span class="${ot?'heb':'grk'}">${esc(t.w)}</span> ${esc(t.g)}</span>`).join('')}</div>
  <div class="tw-f"><span class="tag ${chanceCls(x.chance)}">${chanceTxt(x.chance)}</span><span class="sc">strength ${x.score.toFixed(1)}</span></div>
  <div class="tw-a"><button class="btn sm" data-act="dtfollow" data-pk="${x.pk}">Follow this dot →</button><button class="btn sm" data-act="dtex" data-a="${step.pk}" data-b="${x.pk}">✦ Examine</button><button class="btn sm ghost" data-act="dtsave" data-a="${step.pk}" data-b="${x.pk}" aria-label="Save">☆</button></div></div>`}
ACT.dtonly=el=>{DT.only=el.checked; Store.set('dots.only',DT.only); dtTwins($('#dtb'))};
/* the web: the verse at the centre, its twins around it. Angle = place in the Bible (Genesis at the top, going clockwise), distance = weaker links further out */
function drawWeb(step,list){const svg=$('#dt-web'); if(!svg||!list.length) return;
  const mx=Math.max(...list.map(x=>x.score)), mn=Math.min(...list.map(x=>x.score));
  const ang=pk=>{const u=unpack(pk), bi=BI[u.b], f=(bi+(u.c/(nch(u.b)||1)))/66; return f*2*Math.PI-Math.PI/2};
  let h='<circle r="150" class="rim"/><circle r="100" class="rim"/><circle r="50" class="rim"/>';
  h+='<text class="ax" x="0" y="-136">Genesis</text><text class="ax" x="0" y="146">Matthew</text>';
  const pts=list.map((x,i)=>{const t=mx===mn?.5:(x.score-mn)/(mx-mn), r=140-t*90, a=ang(x.pk); return {x:Math.cos(a)*r,y:Math.sin(a)*r,i,k:x.known,c:x.chance}});
  pts.forEach(p=>{h+=`<line x1="0" y1="0" x2="${p.x.toFixed(1)}" y2="${p.y.toFixed(1)}" class="ln ${p.k?'':'new'}"/>`});
  pts.forEach(p=>{h+=`<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="${p.c<.05?5:3.6}" class="nd ${p.k?'':'new'}" data-act="dtjump" data-i="${p.i}"><title>${esc(pkRef(list[p.i].pk))}</title></circle>`});
  h+=`<circle r="9" class="ctr"/><text class="cl" y="26">${esc(step.label)}</text>`;
  svg.innerHTML=h;
}
ACT.dtjump=el=>{const c=$('#tw'+el.dataset.i); if(c){c.scrollIntoView({behavior:'smooth',block:'center'}); c.classList.add('flash'); setTimeout(()=>c.classList.remove('flash'),1200)}};

/* meet tab */
function dtMeet(el){
  el.innerHTML=`<p class="sub">Name two or more things, separated by commas: Hebrew or Greek words in English, Strong's numbers, places, star names, or verses. The engine finds the verses where they come together.</p>
  <div class="dt-ask"><input id="dt-mq" class="inp" placeholder="Pleiades, Orion, sea" value="${esc(DT.meetQ)}" data-enter="dtmeet"><button class="btn pri" data-act="dtmeet">Search</button></div>
  <div class="chips" style="margin:10px 0 4px">${['Pleiades, Orion','star, Bethlehem','Babylon, water, sign','serpent, tree, bronze','Sinai, fire, cloud','H4216, H3556'].map(q=>`<button class="chip" data-act="dtmq" data-q="${q}">${q}</button>`).join('')}</div><div id="dt-mo">${DT.meet?'':''}</div>`;
  if(DT.meet) drawMeet();
}
ACT.dtmq=el=>{$('#dt-mq').value=el.dataset.q; ACT.dtmeet()};
ACT.dtmeet=async()=>{const q=$('#dt-mq').value; DT.meetQ=q; const out=$('#dt-mo');
  const parts=q.split(/[,;\n]+/).map(s=>s.trim()).filter(Boolean).slice(0,8); if(parts.length<2){toast('Name at least two things, separated by commas');return}
  out.innerHTML='<div class="think"><i></i><span>Looking each one up (the dictionary is a few MB the first time)…</span></div>';
  const groups=await Promise.all(parts.map(resolveTerm)); const ok=groups.filter(g=>g&&!g.err);
  DT.meet={groups,res:ok.length>=1?meetScore(ok):[],ok}; drawMeet();
};
function drawMeet(){const out=$('#dt-mo'), M=DT.meet; if(!out||!M) return;
  let h='<div class="chips sm" style="margin:12px 0">'+M.groups.map(g=>g.err?`<span class="chip bad">${esc(g.label)}: ${esc(g.err)}</span>`:`<span class="chip on">${esc(g.label)} <small>${g.kind==='verse'?'its rare words':g.parts.map(p=>esc(p.g)+(p.s.startsWith('place')?'':' '+esc(p.s))).join(' · ')}</small></span>`).join('')+'</div>';
  if(M.ok.length<2) h+='<p class="note">Need at least two things the engine could find.</p>';
  else if(!M.res.length) h+='<p class="note">These never come together in one verse. Hebrew words only meet Old Testament verses and Greek words only New Testament ones; places and star names meet both.</p>';
  else h+=`<p class="sub">${M.res.length} verses where ${M.res[0].met.length===M.ok.length?'all of them':'several'} meet, best first.</p>`+M.res.map((x,i)=>`<div class="tw"><div class="tw-h"><button class="tw-ref" data-act="goref" data-ref="${pkDot(x.pk)}">${esc(pkRef(x.pk))}</button><span class="tag ${x.met.length===M.ok.length?'g':''}">${x.met.length} of ${M.ok.length} meet</span></div><p class="vt" id="dmt${i}">…</p>
    <div class="chips sm">${x.met.map(m=>`<span class="chip w">${esc(M.ok[m.gi].label)}${M.ok[m.gi].kind==='verse'?': '+esc(m.g):''}</span>`).join('')}</div>
    <div class="tw-a"><button class="btn sm" data-act="dtstart" data-r="${esc(pkRef(x.pk))}">Find its twins →</button></div></div>`).join('');
  out.innerHTML=h;
  M.res.forEach((x,i)=>{const u=unpack(x.pk); verseText('KJV',u.b,u.c,u.v).then(t=>{const e=$('#dmt'+i); if(e) e.textContent=t})});
}

/* ---------- AI: Examine one link ---------- */
async function linkEvidence(a,b){
  const A=unpack(a), B=unpack(b); const [ta,tb,ya,yb,wa,wb]=await Promise.all([verseText('KJV',A.b,A.c,A.v),verseText('KJV',B.b,B.c,B.v),verseText('YLT',A.b,A.c,A.v),verseText('YLT',B.b,B.c,B.v),ilVerse(A.b,A.c,A.v),ilVerse(B.b,B.c,B.v)]);
  const sb=new Set((wb||[]).map(w=>w[3])), shared=(wa||[]).filter(w=>sb.has(w[3])); const L=BI[A.b]<39?'H':'G', conc=await concOf(L);
  const sh=[...new Map(shared.map(w=>[w[3],w])).values()].map(w=>{const n=conc&&conc[w[3]]?conc[w[3]].length:0; return `${w[0]} (${w[1]}, "${w[2]}", ${w[3]}, used in ${n>=300?'300 or more':n} verses)`});
  const known=await xrLinked(a,b);
  const fmt=ws=>(ws||[]).map(w=>`${w[0]}="${w[2]}"(${w[3]})`).join(' ');
  return {txt:`A: ${pkRef(a)}\nKJV: ${ta}\nYLT: ${ya}\nWords: ${fmt(wa)}\n\nB: ${pkRef(b)}\nKJV: ${tb}\nYLT: ${yb}\nWords: ${fmt(wb)}\n\nShared original words: ${sh.join('; ')||'none'}\nPublished cross-reference lists link them: ${known?'yes':'no'}`,known};
}
ACT.dtex=el=>openExamine(+el.dataset.a,+el.dataset.b);
function openExamine(a,b){const key='ex.'+a+'.'+b;
  Sheet.open({title:pkRef(a)+' ↔ '+pkRef(b),full:true,render(el){const hit=AI.cached(key);
    if(hit){el.innerHTML=exHTML(hit.v,a,b);return}
    el.innerHTML=`<p class="sub">Three readings of this one link. An <b>Advocate</b> makes the strongest honest case that it means something. A <b>Skeptic</b>, run on a different AI, tries to show it is coincidence. A <b>Judge</b> weighs both against the evidence and says what to check next.</p>`+
      (AI.ready()?`<button class="btn pri" data-act="exrun" data-a="${a}" data-b="${b}">Examine this link</button><p class="note">Three short AI calls, about a cent or two. Saved on this device.</p>`:aiNeedHTML('Examine'))}})}
ACT.exrun=async el=>{const a=+el.dataset.a, b=+el.dataset.b, key='ex.'+a+'.'+b, o=Sheet.top(), body=$('#sheet-body');
  body.innerHTML='<div class="think"><i></i><span>Laying out the evidence…</span></div>';
  try{
    const ev=await linkEvidence(a,b);
    const base=`You study possible connections between Bible passages using the original Hebrew and Greek. Use only the evidence given plus standard scholarly knowledge of Hebrew, Greek, ancient history and how biblical authors allude to each other. Never invent a manuscript reading, a quotation or a source. Plain English for a curious non-specialist. Under 160 words.`;
    body.querySelector('span').textContent='The Advocate and the Skeptic are reading…';
    const [adv,sk]=await Promise.all([
      AI.call([{role:'system',content:base+' Your role: ADVOCATE. Make the strongest honest case that this link is real and meaningful: deliberate allusion, shared imagery, wordplay, a theme one author borrows from the other, or a pattern across the Bible. Say what it would mean if true.'},{role:'user',content:ev.txt}],{max:500}),
      AI.call([{role:'system',content:base+' Your role: SKEPTIC. Argue this is coincidence or weak: common vocabulary, different senses of the same root, different genre or era, accidents of translation, or a link that only exists in English. Be fair; concede what is real.'},{role:'user',content:ev.txt}],{max:500,second:true})]);
    body.querySelector('span').textContent='The Judge is weighing both…';
    const j=await AI.json([{role:'system',content:base+' Your role: JUDGE. Weigh the Advocate and the Skeptic against the evidence. Return JSON only.'},{role:'user',content:ev.txt+`\n\nADVOCATE:\n${adv.text}\n\nSKEPTIC:\n${sk.text}\n\nReturn JSON: {"verdict":"strong|worth a look|weak|coincidence","score":0-100,"why":"two or three sentences","known":"is this a known connection in scholarship or tradition? say so plainly, or that you know of none","next":["up to three concrete checks the reader can do in this app or in a library"]}`}],{max:700});
    const v={adv:adv.text,advM:adv.model,sk:sk.text,skM:sk.model,j,listed:ev.known};
    AI.remember(key,v); const s=DT.saved.find(x=>x.a===a&&x.b===b); if(s){s.verdict=j.verdict; saveDots()}
    if(Sheet.top()===o) Sheet.redraw();
  }catch(e){body.innerHTML=`<p class="note err">${esc(e.message)}</p><button class="btn sm" data-act="exrun" data-a="${a}" data-b="${b}">Try again</button>`}
};
function exHTML(v,a,b){const j=v.j||{}, sc=Math.max(0,Math.min(100,+j.score||0));
  return `<div class="verdict v-${esc(String(j.verdict||'').replace(/\s/g,'-'))}"><div class="lbl">The Judge</div><h2>${esc(j.verdict||'')}</h2><div class="meter big"><i style="width:${sc}%"></i></div><p>${esc(j.why||'')}</p>
  ${j.known?`<p class="sub" style="margin-top:8px"><b>Known before?</b> ${esc(j.known)}</p>`:''}<p class="sub"><b>In the cross-reference lists:</b> ${v.listed?'yes, already listed':'no, none of them link these two'}</p></div>
  <div class="duel"><div class="ai-card adv"><div class="lbl">Advocate · ${esc(shortModel(v.advM))}</div>${aiMD(v.adv)}</div><div class="ai-card sk"><div class="lbl">Skeptic · ${esc(shortModel(v.skM))}</div>${aiMD(v.sk)}</div></div>
  ${(j.next||[]).length?'<div class="lbl" style="margin:14px 0 6px">Check next</div><ul class="next">'+j.next.map(x=>`<li>${esc(x)}</li>`).join('')+'</ul>':''}
  <div class="row" style="margin-top:14px"><button class="btn sm" data-act="goref" data-ref="${pkDot(a)}">Open ${esc(pkRef(a))}</button><button class="btn sm" data-act="goref" data-ref="${pkDot(b)}">Open ${esc(pkRef(b))}</button><button class="btn sm ghost" data-act="dtsave" data-a="${a}" data-b="${b}">☆ Save</button></div>
  <p class="sub" style="margin-top:12px">AI readings are a starting point, not a ruling. The word data and the cross-reference check above them come straight from the app's sources.</p>`}

/* ---------- AI: Hunt ---------- */
function dtHunt(el){
  el.innerHTML=`<p class="sub">Ask a question in plain words. The AI turns it into words, places and stars to search for; the engine searches the whole Bible in the original languages; then the AI reports what turned up, citing every verse, and says what is solid and what is likely coincidence.</p>
  <textarea id="dt-hq" class="inp" placeholder="Is there a thread linking the stars of Job to the star of Bethlehem?">${esc(DT.huntQ)}</textarea>
  <div class="row" style="margin-top:10px"><button class="btn pri" data-act="dthunt">✦ Hunt</button>${AI.ready()?'':'<button class="lnk" data-act="aiset">Set up AI first</button>'}</div>
  <div class="chips" style="margin:12px 0 0">${['What connects the serpent in Eden to the bronze serpent and the dragon of Revelation?','Where do water, a rock and a voice meet?','Are the 40-day stories linked by shared words?','Which verses tie the stars to the promise to Abraham?'].map(q=>`<button class="chip" data-act="dthq" data-q="${esc(q)}">${esc(q)}</button>`).join('')}</div><div id="dt-ho"></div>`;
  if(DT.hunt) drawHunt();
}
ACT.dthq=el=>{$('#dt-hq').value=el.dataset.q};
ACT.dthunt=async()=>{const q=($('#dt-hq').value||'').trim(); if(!q){toast('Ask a question first');return} DT.huntQ=q; const out=$('#dt-ho');
  if(!AI.ready()){out.innerHTML=aiNeedHTML('Hunt');return}
  const key='hunt.'+q.toLowerCase(); const hit=AI.cached(key); if(hit){DT.hunt=hit.v; drawHunt(); return}
  out.innerHTML='<div class="think"><i></i><span>Planning the search…</span></div>'; const say=t=>{const s=out.querySelector('.think span'); if(s) s.textContent=t};
  try{
    const plan=await AI.json([{role:'system',content:'You plan searches for a Bible research engine that matches original Hebrew and Greek words, place names and star names in verses. Return JSON only.'},{role:'user',content:`Question: ${q}\n\nReturn JSON {"angle":"one sentence on how you will search","terms":[{"t":"a single English word as it would be glossed in a Hebrew or Greek dictionary, or a Strong's number like H3598, or a Bible place name, or a star name (Pleiades, Orion, Bear, Mazzaroth), or a verse like Job 38:31","why":"short"}]}. Give 3 to 6 terms that would co-occur in the verses that matter. Prefer distinctive words over common ones.`}],{max:600,temp:.3});
    say('Searching every verse in Hebrew and Greek…');
    const terms=(plan.terms||[]).slice(0,6), groups=await Promise.all(terms.map(t=>resolveTerm(String(t.t||'')))); const ok=groups.filter(g=>g&&!g.err);
    const res=ok.length>=2?meetScore(ok).slice(0,14):ok.length===1&&ok[0].parts[0]?ok[0].parts[0].list.slice(0,14).map(pk=>({pk,met:[{gi:0}],score:0})):[];
    const ev=[]; for(const [i,x] of res.entries()){const u=unpack(x.pk); ev.push(`[${i+1}] ${pkRef(x.pk)}: ${await verseText('KJV',u.b,u.c,u.v)}  (meets: ${x.met.map(m=>ok[m.gi].label).join(', ')})`)}
    let rep={text:'The engine found no verse where these terms come together.'};
    if(ev.length){say('Writing up what turned up…');
      rep=await AI.call([{role:'system',content:'You report the results of a Bible word search to a curious researcher. Use ONLY the numbered verses given; cite them as [n]. Never quote a verse that is not in the list. Be honest: separate what is solid from what is probably coincidence. Plain English, under 260 words, short paragraphs. End with one line starting "Next:" suggesting the best verse to examine further.'},{role:'user',content:`Question: ${q}\nSearch plan: ${plan.angle||''}\n\nVerses found:\n${ev.join('\n')}`}],{max:900})}
    DT.hunt={q,plan,terms,groups:groups.map(g=>g?{label:g.label,err:g.err||'',kind:g.kind||''}:null),res:res.map(x=>x.pk),report:rep.text,model:rep.model};
    AI.remember(key,DT.hunt); drawHunt();
  }catch(e){out.innerHTML=`<p class="note err">${esc(e.message)}</p>`}
};
function drawHunt(){const out=$('#dt-ho'), H=DT.hunt; if(!out||!H) return;
  const cite=n=>{const pk=H.res[n-1]; return pk?`<button class="cite" data-act="goref" data-ref="${pkDot(pk)}">${esc(pkRef(pk))}</button>`:null};
  out.innerHTML=`<div class="ai-card"><div class="lbl">The plan</div><p>${esc(H.plan.angle||'')}</p><div class="chips sm">${H.groups.map(g=>g?`<span class="chip ${g.err?'bad':'on'}">${esc(g.label)}${g.err?' · not found':''}</span>`:'').join('')}</div></div>
  <div class="ai-card report"><div class="lbl">What turned up</div>${aiMD(H.report,cite)}<p class="sub">Written by ${esc(shortModel(H.model))} from the ${H.res.length} verses the engine found. Tap a reference to read it.</p></div>
  ${H.res.length?'<div class="lbl" style="margin:14px 0 8px">The verses</div><div class="chips">'+H.res.map(pk=>`<button class="chip" data-act="dtstart" data-r="${esc(pkRef(pk))}">${esc(pkRef(pk))} · twins</button>`).join('')+'</div>':''}
  <div class="row" style="margin-top:10px"><button class="btn sm" data-act="dthre">Hunt again</button></div>`}
ACT.dthre=()=>{ if(DT.hunt){const c=Store.get('aicache',{}); delete c['hunt.'+DT.hunt.q.toLowerCase()]; Store.set('aicache',c)} ACT.dthunt()};

/* ---------- saved links ---------- */
function saveDots(){Store.set('dots.saved',DT.saved)}
ACT.dtsave=el=>{const a=+el.dataset.a, b=+el.dataset.b; if(DT.saved.some(x=>x.a===a&&x.b===b)){toast('Already saved');return}
  const ex=AI.cached('ex.'+a+'.'+b); DT.saved.unshift({a,b,t:Date.now(),note:'',verdict:ex&&ex.v.j?ex.v.j.verdict:''}); saveDots(); toast('Saved to your dots')};
function dtSaved(el){ if(!DT.saved.length){el.innerHTML='<p class="note">Links you save land here, with a note and the Judge\'s verdict if you examined them. They stay on this device.</p>';return}
  el.innerHTML=DT.saved.map((s,i)=>`<div class="tw"><div class="tw-h"><button class="tw-ref" data-act="goref" data-ref="${pkDot(s.a)}">${esc(pkRef(s.a))}</button><span class="arrow">↔</span><button class="tw-ref" data-act="goref" data-ref="${pkDot(s.b)}">${esc(pkRef(s.b))}</button>${s.verdict?`<span class="tag g">${esc(s.verdict)}</span>`:''}</div>
  <textarea class="inp" data-inp="dtnote" data-i="${i}" placeholder="What you notice">${esc(s.note)}</textarea>
  <div class="tw-a"><button class="btn sm" data-act="dtex" data-a="${s.a}" data-b="${s.b}">✦ Examine</button><button class="btn sm ghost" data-act="dtdel" data-i="${i}">Remove</button></div></div>`).join('')+
  `<div class="row" style="margin-top:8px"><button class="btn sm" data-act="dtcopy">Copy all</button></div>`}
ACT.dtnote=el=>{const s=DT.saved[+el.dataset.i]; if(s){s.note=el.value; saveDots()}};
ACT.dtdel=el=>{DT.saved.splice(+el.dataset.i,1); saveDots(); renderDots()};
ACT.dtcopy=()=>copyText(DT.saved.map(s=>`${pkRef(s.a)} <-> ${pkRef(s.b)}${s.verdict?' ['+s.verdict+']':''}${s.note?'\n'+s.note:''}`).join('\n\n'));

/* from the verse sheet */
function vDots(el,b,c,v){
  el.innerHTML=`<p class="sub" style="margin-top:2px">Find every verse that shares this verse's rare Hebrew or Greek words, see which links no cross-reference list records, and follow the trail.</p><button class="btn pri" data-act="dtfromverse">Find hidden twins of ${esc(refStr(b,c,v))}</button>`}
ACT.dtfromverse=()=>{const o=Sheet.top(); Sheet.close(); DT.trail=[]; DT.cur=-1; dtRun(refStr(o.b,o.c,o.v))};
