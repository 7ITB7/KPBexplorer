'use strict';
/* Turns the app's texts into something a voice can read: strips footnote marks, page numbers and editors' brackets,
   spells out numbers, looks every word up in a pronunciation list made for these texts (Bible names and old spellings
   included), and cuts long verses at a natural breath. Used by js/listen-worker.js. */
(G=>{
const VOC={';':1,':':2,',':3,'.':4,'!':5,'?':6,'—':9,'…':10,'"':11,'(':12,')':13,'“':14,'”':15,' ':16,'A':24,'I':25,'O':31,'Q':33,'S':35,'T':36,'W':39,'Y':41,'ᵊ':42,'a':43,'b':44,'c':45,'d':46,'e':47,'f':48,'h':50,'i':51,'j':52,'k':53,'l':54,'m':55,'n':56,'o':57,'p':58,'q':59,'r':60,'s':61,'t':62,'u':63,'v':64,'w':65,'x':66,'y':67,'z':68,'ɑ':69,'ɐ':70,'ɒ':71,'æ':72,'ɔ':76,'ð':81,'ʤ':82,'ə':83,'ɚ':85,'ɛ':86,'ɜ':87,'ɡ':92,'ɪ':102,'ŋ':112,'θ':119,'ɹ':123,'ɾ':125,'ʃ':131,'ʧ':133,'ʊ':135,'ʌ':138,'ʒ':147,'ʔ':148,'ˈ':156,'ˌ':157,'ː':158,'ᵻ':177};
const VOW=/^[ˈˌ]?[AIOQWYaiuæɑɒɐɔəɛɜɪʊʌᵻᵊ]/;
const LEX={us:new Map(),gb:new Map()};
const addLex=(acc,txt)=>{const m=LEX[acc]; for(const l of txt.split('\n')){const i=l.indexOf(' '); if(i>0) m.set(l.slice(0,i),l.slice(i+1))}};

/* ---------- numbers ---------- */
const N1='zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' '), N10=' ten twenty thirty forty fifty sixty seventy eighty ninety'.split(' ');
const ORD={one:'first',two:'second',three:'third',five:'fifth',eight:'eighth',nine:'ninth',twelve:'twelfth'};
function num(n){ if(n<20) return N1[n]; if(n<100) return N10[n/10|0]+(n%10?' '+N1[n%10]:''); if(n<1000) return N1[n/100|0]+' hundred'+(n%100?' '+num(n%100):'');
  if(n<1e6) return num(n/1000|0)+' thousand'+(n%1000?' '+num(n%1000):''); if(n<1e9) return num(n/1e6|0)+' million'+(n%1e6?' '+num(n%1e6):''); return String(n).split('').map(d=>N1[+d]).join(' ')}
const ordinal=n=>{const w=num(n).split(' '), l=w.pop(); w.push(ORD[l]||(l.endsWith('y')?l.slice(0,-1)+'ieth':l+'th')); return w.join(' ')};
const year=n=>n%100===0?num(n/100|0)+' hundred':num(n/100|0)+' '+(n%100<10?'O '+N1[n%100]:num(n%100));
const RV={i:1,v:5,x:10,l:50,c:100};
function roman(s){ s=s.toLowerCase().replace(/j/g,'i'); if(!/^c{0,3}(xc|xl|l?x{0,4})(ix|iv|v?i{0,4})$/.test(s)||!s) return 0; let t=0; for(let i=0;i<s.length;i++){const a=RV[s[i]], b=RV[s[i+1]]||0; t+=a<b?-a:a} return t}

/* ---------- cleaning ---------- */
/* Tyndale's printer wrote both "you" and "the" as ye. It is "you" before these words and "the" before the rest. */
const YEYOU=new Set('a able aboute abstayne abyde accuse after agayne agaynste agreed all alowe also alsoo and anhongred aparte apoynte appere are aryse as assist assoyle at ate awaye baptised bastardes be became begin beholde beleve beleved belonge bestowed brynge burye byde bylde bynde call came can cannot canot carye cast chaunged circucyse clothed come comit continue cotinue coulde crucified delivered delyvered denyed departe despise despisers desyre devoure did disputed do done dryncke dwell dyd dye eate endued endure endured enquyre entende enter entre entred eny every excepte fall fare finde for forbade fore forgeve forth from gaddre gave get geve go goo had hahave hate haue have hearde heare hede heed hence hense her here him hir his how if in intende into kepe knew knowe knyt laban lade laude laye layed lende leve lifte lodged looke loowse love loved lowse lye made make maye me might mortifie must my myght myghte nede nedes never not now nowe o obey of on ought out oute plucke praye prepared prophesied put rebelled receave receaved remeber remyt repent resist retayne rewarded robbed ryse sawe sayde saye se see seke sell sent shalbe shall shoulde shuld shulde shutte slewe so soche soffre sold solde soo sought speake stedfast stonde suffered suppose take taken that the them then there therfore these they thinke this though thus to togedder toke tolde touch tourne trust visited vnderstonde vnto vp walke were what when will with wold wolde worship wot wote wrote wyll ye yet yf youre yt'.split(' '));
/* src: a translation id (KJV, TYN …), 'x' for the lost books, 'nh' for the Coptic gospels (bare numbers there are manuscript pages), 'g' for the guides */
function clean(t,src){
  t=String(t).normalize('NFC').replace(/[‘’ʼ`´]/g,"'").replace(/[“”„]/g,'"').replace(/\u00a0/g,' ');
  t=t.replace(/\[\s*\d+\s*A\.?\s?M\.?\s*\]/g,' ').replace(/\*\*[^*]{1,4}\*\*/g,' ').replace(/[†‡⌈⌉⌊⌋*_§¶|\\]/g,' ');
  t=t.replace(/[\[(<]\s*(?:…|\.{2,})\s*[\])>]/g,' … ').replace(/\.{2,}/g,'…');
  if(src==='nh'||src==='JPS'||src==='BRE') t=t.replace(/(^|[\s"'(\[…])\d{1,3}[a-z]?(?=[\s\[("'…]|$)/g,'$1');
  if(src==='TYN') t=t.replace(/\b([Yy])e(?=\s+([A-Za-z]+))/g,(m,y,w)=>YEYOU.has(w.toLowerCase())?m:(y==='Y'?'The':'the'));
  if(src==='x') t=t.replace(/^\s*chapter\s*[-—–:]*\s*\d+\s*[-—–:.]*\s*/i,'').replace(/\((\d{1,3})\)/g,' ');
  t=t.replace(/\bi[.-]\s?e[.:]?,?/gi,'that is').replace(/\be\.\s?g\.,?/gi,'for example').replace(/\bcf\.?\s/gi,'compare ').replace(/\bviz\b\.?/gi,'namely').replace(/\betc\b\.?/gi,'and so on')
   .replace(/\bc\.\s?(?=AD|\d)/g,'about ').replace(/\bSt\.\s/g,'Saint ').replace(/\bBC\b|\bB\.\s?C\./g,'~b ~c').replace(/\bAD\b|\bA\.\s?D\./g,'~a ~d');
  if(src==='g') t=t.replace(/(\d)\.(\d)/g,'$1 point $2').replace(/(\d) m\b/g,'$1 meters');
  t=t.replace(/&/g,' and ').replace(/\s=\s/g,', that is, ').replace(/(\w)\s?\/\s?(\w)/g,'$1 or $2');
  t=t.replace(/--+/g,'—').replace(/([A-Za-z])–(?=[a-z])/g,'$1-').replace(/(\d)\s?[–-]\s?(\d)/g,'$1 to $2').replace(/–/g,'—');
  t=t.replace(/[\[\]<>{}]/g,'').replace(/\s*\(\s*/g,', ').replace(/\s*\)\s*/g,', ').replace(/"/g,' ');
  return t.replace(/\s+/g,' ').trim();
}

/* ---------- words to sounds ---------- */
const VC=new Set("to i ye thou we they you shall will shalt wilt may mayest might let did didst do dost not would should could can canst cannot must who help dare".split(' '));
const NC=new Set("the a an my thy thine his her its our your their this these those no every of in with by for any great much many all some such without what".split(' '));
const CLJ=new Set('to by at beside friend friends behind together upon enough companions companion'.split(' '));
const LETT={a:'ˈA',b:'bˈi',c:'sˈi',d:'dˈi',e:'ˈi',f:'ˈɛf',g:'ʤˈi',h:'ˈAʧ',i:'ˈI',j:'ʤˈA',k:'kˈA',l:'ˈɛl',m:'ˈɛm',n:'ˈɛn',o:'ˈO',p:'pˈi',q:'kjˈu',r:'ˈɑɹ',s:'ˈɛs',t:'tˈi',u:'jˈu',v:'vˈi',w:'dˈʌbᵊlju',x:'ˈɛks',y:'wˈI',z:'zˈi'};
const gbfix=p=>p.replace(/O/g,'Q').replace(/i/g,'iː').replace(/u/g,'uː').replace('ɑɹ','ɑː');
/* last resort for a word that is in no list: one sound per letter group */
const LTS=[['tch','ʧ'],['sch','ʃ'],['sh','ʃ'],['ch','k'],['th','θ'],['ph','f'],['gh',''],['ck','k'],['qu','kw'],['ee','i'],['ea','i'],['oo','u'],['ou','W'],['ow','O'],['ai','A'],['ay','A'],['ei','A'],['oa','O'],['au','ɔ'],['aw','ɔ'],['a','æ'],['b','b'],['c','k'],['d','d'],['e','ɛ'],['f','f'],['g','ɡ'],['h','h'],['i','ɪ'],['j','ʤ'],['k','k'],['l','l'],['m','m'],['n','n'],['o','ɑ'],['p','p'],['r','ɹ'],['s','s'],['t','t'],['u','ʌ'],['v','v'],['w','w'],['x','ks'],['y','i'],['z','z']];
const miss=new Set();
function guess(w){ miss.add(w); w=w.normalize('NFD').replace(/[^a-z]/g,'').replace(/(.)\1/g,'$1').replace(/([^aeiou])e$/,'$1'); let o='', st=false; while(w){const r=LTS.find(x=>w.startsWith(x[0])); let p=r?r[1]:''; if(!st&&VOW.test(p)){p='ˈ'+p; st=true} o+=p; w=w.slice(r?r[0].length:1)} return o}
function look(acc,w){const L=LEX[acc]; let e=L.get(w); if(e) return e; const b=w.replace(/'s$|'$/,''); if(b!==w&&(e=L.get(b))){const p=e.split('|')[0], l=p.slice(-1); return w.endsWith('s')?p+('ptkfθ'.includes(l)?'s':'szʃʒʧʤ'.includes(l)?'ᵻz':'z'):p} 
  const d=w.normalize('NFD').replace(/[\u0300-\u036f]/g,''); if(d!==w&&(e=L.get(d))) return e; return null}
const demote=p=>p.replace(/ˌ/g,'').replace(/ˈ/g,'ˌ');

function tokens(t,src){
  const out=[], re=/~([a-z])|(\d+(?:,\d{3})*)(st|nd|rd|th)?|([A-Za-zÀ-ɏ]+(?:'[A-Za-zÀ-ɏ]+)*'?)|([.,;:!?—…])|(-)|(\S)/g; let m, hy=false;
  const word=(w,raw)=>{out.push({w,raw:raw||w,hy}); hy=false};
  while(m=re.exec(t)){
    if(m[1]) word('~'+m[1]);
    else if(m[2]){ const n=+m[2].replace(/,/g,''); if(!isFinite(n)) continue; (m[3]?ordinal(n):src==='g'&&!m[2].includes(',')&&n>1099&&n<2100?year(n):num(n)).split(' ').forEach(x=>word(x.toLowerCase(),x)) }
    else if(m[4]){ let w=m[4]; const r=(w.length>1&&/^[IVXLC]+$/.test(w)&&w!=='I')||(/^(TYN|GNV|WYC)$/.test(src)&&/^[ivxlcj]+$/.test(w)&&(w.length>1||/[vxlc]/.test(w)))?roman(w):0;
      if(r) num(r).split(' ').forEach(x=>word(x)); else word(w.toLowerCase().replace(/'$/,''),w) }
    else if(m[5]){ const l=out[out.length-1]; hy=false; if(!l) continue; if(l.p){ const rank='…,—;:.?!'; if(l.p!=='…'&&m[5]!=='…'){ if(rank.indexOf(m[5])>rank.indexOf(l.p)) l.p=m[5] } else if(m[5]==='…'&&l.p!=='…') out.push({p:'…'}) } else out.push({p:m[5]}) }
    else if(m[6]) hy=out.length>0&&!out[out.length-1].p&&/[A-Za-z']-[A-Za-z]/.test(t.slice(Math.max(0,m.index-1),m.index+2));
    else hy=false;
  }
  return out;
}
/* -> string of sounds, in the spelling the voices were trained on */
function phon(t,acc,src){
  const T=tokens(t,src), gb=acc==='gb', ph=[]; 
  for(let i=0;i<T.length;i++){ const k=T[i]; if(k.p) continue; const w=k.w;
    if(w[0]==='~'){k.s=LETT[w[1]]; if(gb) k.s=gbfix(k.s); continue}
    const nx=T[i+1], pv=T[i-1], end=!nx||!!nx.p, pw=pv&&!pv.p?pv.w:'', nw=nx&&!nx.p?nx.w:'';
    if(w==='the'||w==='to'||w==='a'||w==='an'||w==='i'){k.fn=w; continue}
    if(w==='job'&&k.raw==='job'){k.s=gb?'ʤˈɒb':'ʤˈɑb'; continue}
    let e=look(acc,w); if(!e){k.s=w.length===1&&LETT[w]?(gb?gbfix(LETT[w]):LETT[w]):guess(w); if(gb) k.s=k.s.replace(/O/g,'Q'); continue}
    const v=e.split('|'); let p=v[0];
    if(v.length>1){ const g={}; for(const x of v.slice(1)) g[x[0]]=x.slice(2);
      if(w==='read'){ let had=false; for(let j=i-1;j>=0&&j>i-5&&!T[j].p;j--) if(/^(have|has|had|hast|hath|was|were|been|is|be|being|having|he|she|it|who)$/.test(T[j].w)) had=true; if(!had&&VC.has(pw)) p=g.V }
      else if(w==='tears'){ if(/^(he|she|it|who|that|which|lion|and)$/.test(pw)&&/^(the|his|her|my|me|him|it|them|in|open|apart|down|your|their)$/.test(nw)) p=g.V }
      else if(g.J&&(w==='close'?CLJ.has(nw):/^(coal|coals|goat|goats|ox|bull|animal|animals|sheep|bird|birds|lamb|creature|creatures)$/.test(nw))) p=g.J;
      else if(g.P&&((w==='wound'&&/^(it|him|her|them|up|about)$/.test(nw))||(w!=='wound'&&(/^(he|she|god|lord|jesus|have|hath|has|had|him|be|them|hast)$/.test(pw)&&/^(him|them|the|her|it|us|you|god|thee|me|jacob|joseph|by|with)$/.test(nw))))) p=g.P;
      else if(g.T&&nw==='to') p=g.T;
      else if(w==='bow'&&/^(down|himself|thyself|themselves|yourselves|before|thee|his|my|thine|the|your|unto|to)$/.test(nw)&&!/^(the|a|my|his|thy|your|their|and|of|with|from)$/.test(pw)) p=g.V||p;
      else if(g.V&&VC.has(pw)&&!(w==='bow'&&pw==='and')) p=g.V;
      else if(g.N&&(NC.has(pw)||/'s$/.test(pw))) p=g.N;
      else if(g.E&&end) p=g.E }
    k.s=p }
  for(let i=T.length-1;i>=0;i--){ const k=T[i]; if(!k.fn) continue; const nx=T[i+1], end=!nx||!!nx.p, vow=!end&&VOW.test(nx.s||'');
    k.s=k.fn==='the'?(vow?'ði':'ðə'):k.fn==='to'?(end?(gb?'tuː':'tu'):vow?'tʊ':'tə'):k.fn==='a'?'ɐ':k.fn==='an'?'ɐn':'ˌI' }
  let o='';
  for(let i=0;i<T.length;i++){ const k=T[i]; if(k.p){o+=k.p; continue}
    if(k.hy){ const j=o.search(/[^ .,;:!?—…]+$/); if(j>=0) o=o.slice(0,j)+demote(o.slice(j)); o+=k.s } else o+=(o&&!/[—]$/.test(o)?' ':'')+k.s }
  return o.replace(/^[ ,;:—.]+/,'').trim();
}

/* ---------- cutting into breaths ---------- */
const MAXP=210;
/* -> [{ph, gap}] gap: 'v' end of the verse, 's' sentence, 'c' clause, 'l' a hole in the manuscript */
function breaths(ph){
  const out=[]; const push=(s,g)=>{s=s.replace(/^[ ,;:—.…]+/,'').trim(); if(s.replace(/[^\p{L}]/gu,'').length) out.push({ph:s,gap:g}); else if(out.length&&g!=='c') out[out.length-1].gap=g==='v'&&out[out.length-1].gap==='l'?'l':g};
  ph.split('…').forEach((part,pi,all)=>{ let s=part.trim(); const last=pi===all.length-1;
    while(s.length>MAXP){ let cut=-1, g='c'; const zone=s.slice(40,MAXP);
      const at=r=>{let m, x=-1; while(m=r.exec(zone)) x=m.index+m[0].length; return x};
      cut=at(/[.!?] /g); g='s'; if(cut<0){cut=at(/[;:] /g); g='c'} if(cut<0) cut=at(/[,—] ?/g); if(cut<0){cut=at(/ /g)} if(cut<0) cut=zone.length;
      push(s.slice(0,40+cut),g); s=s.slice(40+cut).trim() }
    push(s,last?'v':'l') });
  out.forEach((u,i)=>{ if(!/[.,;:!?—]$/.test(u.ph)) u.ph+=i===out.length-1?'.':','});
  return out;
}
const ids=ph=>{const a=[0]; for(const c of ph){const v=VOC[c]; if(v!=null) a.push(v)} a.push(0); return a};
G.LText={clean,phon,breaths,ids,addLex,num,ordinal,LEX,miss,tokens};
})(typeof self!=='undefined'?self:globalThis);
