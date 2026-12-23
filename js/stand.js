'use strict';
/* Stand there: the real ground around a Bible place at true scale, under the real sky of any hour in history.
   Terrain: Mapzen elevation tiles, sampled on rings around the viewer. Sky: Astronomy Engine and the app's own star catalog. */
const ST={la:31.777,lo:35.234,n:'Jerusalem',jd:0,yaw:0,pit:.08,fov:62,play:false,hi:null,sign:null,rise:0,names:true,G:null,places:[]};
/* places whose terrain is packed with the app, so they work with no signal */
const STP=[['Jerusalem',31.777,35.234,'jerusalem'],['Mount of Olives',31.7785,35.2453,'olives'],['Bethlehem',31.704,35.208,'bethlehem'],['Gibeon',31.847,35.185,'gibeon'],['Hebron',31.525,35.102,'hebron'],['Jericho',31.871,35.444,'jericho'],['Mount Nebo',31.768,35.725,'nebo'],['Valley of Elah',31.6905,34.963,'elah'],['Mount Carmel',32.6728,35.0885,'carmel'],['Megiddo',32.585,35.184,'megiddo'],['Mount Tabor',32.6868,35.3905,'tabor'],['Capernaum',32.881,35.575,'capernaum'],['Mount Sinai',28.539,33.975,'sinai'],['Babylon',32.543,44.422,'babylon'],['Ur',30.963,46.103,'ur'],['Nineveh',36.359,43.153,'nineveh'],['Patmos',37.31,26.545,'patmos'],['Rome',41.892,12.485,'rome']];
const PN=640, PM=116, PR0=7, PRK=Math.log(132000/PR0)/(PM-1), pr=i=>PR0*Math.exp(PRK*i), PK=0.87/(2*6371000);
const cardName=a=>['N','NNE','NE','ENE','E','ESE','SE','SSE','S','SSW','SW','WSW','W','WNW','NW','NNW'][Math.round(((a%360)+360)%360/22.5)%16];
const cardLong={N:'north',NNE:'north-northeast',NE:'northeast',ENE:'east-northeast',E:'east',ESE:'east-southeast',SE:'southeast',SSE:'south-southeast',S:'south',SSW:'south-southwest',SW:'southwest',WSW:'west-southwest',W:'west',WNW:'west-northwest',NW:'northwest',NNW:'north-northwest'};

/* point at a distance and bearing */
function offLL(la,lo,brg,d){const R=6371000, a=la*RAD, b=brg*RAD, q=d/R, s=Math.asin(Math.sin(a)*Math.cos(q)+Math.cos(a)*Math.sin(q)*Math.cos(b)); return [s/RAD, lo+Math.atan2(Math.sin(b)*Math.sin(q)*Math.cos(a),Math.cos(q)-Math.sin(a)*Math.sin(s))/RAD]}
/* ground heights on PM rings of PN points. Distant rings keep the highest ground they pass over, so the skyline is not lost between samples */
async function polarGrid(la,lo){
  const T=new Map(), at=(p,z,load)=>{const [x,y]=DEM.px(p[0],p[1],z), fx=x-.5, fy=y-.5, x0=Math.floor(fx), y0=Math.floor(fy), u=fx-x0, v=fy-y0; let s=0, w=0;
    for(let k=0;k<4;k++){const X=x0+(k&1), Y=y0+(k>>1), key=z+'/'+(X>>8)+'/'+(Y>>8); if(load){ if(!T.has(key)) T.set(key,DEM.tile(z,X>>8,Y>>8)); continue} const t=T.get(key); if(!t) continue; const q=((k&1)?u:1-u)*((k>>1)?v:1-v); s+=q*t[(Y&255)*256+(X&255)]; w+=q} return w>.01?s/w:null};
  const zof=r=>r<2500?13:r<12000?11:r<46000?9:8;
  for(let i=0;i<PM;i+=2) for(let j=0;j<PN;j+=8) at(offLL(la,lo,j/PN*360,pr(i)),zof(pr(i)),true); at([la,lo],13,true);
  const keys=[...T.keys()], tiles=await Promise.all([...T.values()]); keys.forEach((k,i)=>T.set(k,tiles[i])); if(tiles.filter(Boolean).length<tiles.length*.6) return null;
  const E=new Float32Array(PN*PM+1); for(let i=0;i<PM;i++){const r=pr(i), z=zof(r), sub=r>3000?[.965,.985,1.005,1.03]:[1]; for(let j=0;j<PN;j++){let m=-1e9; for(const q of sub){const e=at(offLL(la,lo,j/PN*360,r*q),z); if(e!=null&&e>m) m=e} E[i*PN+j]=m<-9e8?(i?E[(i-1)*PN+j]:0):m}} const c=at([la,lo],13); E[PN*PM]=c==null?E[0]:c; return E }
const inRift=(a,o)=>(a>29.4&&a<33.4&&o>35.15&&o<35.95)||(a>28.9&&a<30.6&&o>26.2&&o<31.2);
/* open water: the seas, the Sea of Galilee and the Dead Sea */
const wetAt=(a,o,e)=>(e<=.5&&!inRift(a,o)&&!(o>43&&a>29.8&&a<34))||(a>32.69&&a<32.91&&o>35.5&&o<35.66&&e<-205)||(a>31.05&&a<31.77&&o>35.35&&o<35.62&&e<-405);
function landCol(a,o,e,sl,n){ /* illustrative: greener where the rain falls, pale limestone on steep ground */
  let g=1/(1+Math.exp(-(a-32.1-.05*Math.pow(Math.max(0,o-34.9),1.4)*(o>35.4?2.2:1))/.75)); if(a<31.9&&o>35.25&&o<36) g*=.25; if(a>36||o<30) g=Math.max(g,.75); if(o>43.5&&a<34) g=.35; g=clamp(g*.85+n*.3-.12,0,1);
  const d=[.70,.575,.40], s=[.44,.45,.255], r=[.74,.67,.55], k=smooth(.22,.7,sl); return [0,1,2].map(i=>mixN(mixN(d[i],s[i],g),r[i],k*.65)*(.9+n*.22)) }

const GL_SKY=`uniform vec3 uSun,uMoonD; uniform float uAlt,uMoonI,uEcl;
float hs(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hs(i),hs(i+vec2(1,0)),f.x),mix(hs(i+vec2(0,1)),hs(i+vec2(1,1)),f.x),f.y);}
vec3 skyc(vec3 d){ float h=max(d.y,0.), day=smoothstep(-7.,14.,uAlt)*(1.-.93*uEcl), tw=exp(-pow((uAlt+1.5)/6.5,2.)), cv=dot(normalize(d.xz+1e-5),normalize(uSun.xz+1e-5)), k=pow(1.-h,5.), sd=max(dot(d,uSun),0.);
  vec3 zen=mix(vec3(.016,.026,.066),vec3(.145,.315,.60),day), hor=mix(vec3(.060,.078,.130),vec3(.68,.785,.87),day);
  zen=mix(zen,vec3(.13,.17,.34),tw*.55); hor=mix(hor,vec3(.50,.42,.46),tw*.5);
  vec3 c=mix(zen,hor,k); float side=.5+.5*cv;
  c+=vec3(1.,.42,.13)*tw*exp(-h*6.5)*pow(side,3.)*.85; c+=vec3(1.,.72,.34)*tw*exp(-h*13.)*pow(side,9.)*.55;
  c+=vec3(.62,.30,.42)*tw*exp(-pow((h-.15)/.11,2.))*(1.-side)*.42;
  c+=vec3(1.,.90,.70)*(pow(sd,14.)*.16+pow(sd,260.)*.42)*smoothstep(-3.,6.,uAlt)*(1.-uEcl);
  c+=vec3(.30,.38,.55)*uMoonI*(.10+pow(max(dot(d,uMoonD),0.),22.)*.34)*(1.-day);
  return c; }`;
const V_SKY=`varying vec3 vD; void main(){vD=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`;
const F_SKY=GL_SKY+`uniform mat3 uEq; uniform vec3 uMo; uniform float uNear; varying vec3 vD;
void main(){ vec3 d=normalize(vD), c=skyc(d); float dark=1.-smoothstep(-15.,-7.,uAlt); dark*=1.-.72*uMoonI;
  if(dark>.01&&d.y>-.05){ vec3 q=uEq*d; /* galactic frame, J2000 */ float sb=dot(q,vec3(-.8676661,-.1980764,.4559838)); vec3 gc=vec3(-.0548756,-.8734371,-.4838350), gy=vec3(.4941094,-.4448296,.7469822); float l=atan(dot(q,gy),dot(q,gc)), b=asin(clamp(sb,-1.,1.));
    float core=exp(-l*l*.55), wd=.115+.10*core, n; vec2 cy=vec2(cos(l),sin(l)); n=vn(cy*6.+vec2(b*15.,20.))*.5+vn(cy*15.+vec2(9.,b*36.))*.32+vn(cy*38.+vec2(b*80.,4.))*.18; float band=exp(-b*b/(wd*wd)), rift=smoothstep(.36,.62,vn(cy*4.5+vec2(b*24.,31.))*.6+n*.45)*exp(-pow((b-.02)/.07,2.))*smoothstep(-.5,1.,cos(l-.4));
    c+=(vec3(.20,.215,.27)+vec3(.15,.10,.03)*core)*band*(.22+n*1.25)*(1.-.78*rift)*(.55+.75*core)*dark*smoothstep(-.02,.22,d.y); }
  float a=acos(clamp(dot(d,uSun),-1.,1.)), R=.0138; vec3 sc=mix(vec3(1.,.50,.20),vec3(1.,.97,.88),smoothstep(-1.,16.,uAlt));
  float disc=1.-smoothstep(R*.93,R,a); if(uNear>.5){ float m=acos(clamp(dot(d,uMo),-1.,1.)); float md=1.-smoothstep(R*.955,R*1.015,m); if(uEcl>.96) c+=vec3(.86,.90,1.)*exp(-max(a-R,0.)*52.)*.9*(1.-md); disc*=1.-md; }
  c=mix(c,sc*1.15,disc); c+=(hs(gl_FragCoord.xy)-.5)/190.; gl_FragColor=vec4(c,1.); }`;
const V_LAND=`attribute vec3 col; attribute float wt; varying vec3 vC,vN,vP; varying float vW; void main(){ vC=col; vW=wt; vec4 p=vec4(position,1.); vec3 n=normal;
#ifdef USE_INSTANCING
 p=instanceMatrix*p; n=mat3(instanceMatrix)*n;
#endif
 vN=normalize(n); vP=p.xyz; gl_Position=projectionMatrix*modelViewMatrix*p; }`;
const F_LAND=GL_SKY+`uniform vec3 uCam; varying vec3 vC,vN,vP; varying float vW;
void main(){ vec3 to=vP-uCam; float ds=length(to); vec3 d=to/ds, n=normalize(vN); vec3 c=vC; float near=1.-smoothstep(12.,420.,ds);
  float g=vn(vP.xz*.021)*.5+vn(vP.xz*.11)*.3+vn(vP.xz*.0043)*.4; c*=.90+.36*g; if(near>.01){ float q=vn(vP.xz*.55)*.45+vn(vP.zx*2.3)*.3+vn(vP.xz*6.1)*.25; c*=1.+near*(q-.5)*.5; c=mix(c,c*vec3(1.22,1.16,1.05)+.03,near*smoothstep(.56,.70,vn(vP.xz*.31+7.))); vec2 e=vec2(.35,0.); float q0=vn(vP.xz*1.4); n=normalize(n+near*.20*vec3(q0-vn((vP.xz+e.xy)*1.4),0.,q0-vn((vP.xz+e.yx)*1.4))); }
  float up=smoothstep(-1.2,5.,uAlt)*(1.-.95*uEcl), warm=(1.-smoothstep(1.,22.,uAlt)); vec3 sl=mix(vec3(1.10,1.02,.90),vec3(1.22,.66,.34),warm);
  float dif=max(dot(n,uSun),0.); vec3 amb=skyc(normalize(vec3(n.x*.4,1.,n.z*.4)))*.80+skyc(normalize(vec3(-d.x,.12,-d.z)))*.34+.03; float ml=max(dot(n,uMoonD),0.)*uMoonI*(1.-up);
  vec3 o=c*(sl*dif*up*.95+amb*(.75+.25*n.y)+vec3(.20,.25,.36)*ml);
  if(vW+(vn(vP.xz*.045)-.5)*.7*step(.02,vW)*step(vW,.98)>.5){ vec3 rn=normalize(vec3(vn(vP.xz*.006+3.)-.5,9.,vn(vP.xz*.006+8.)-.5)), rf=reflect(d,rn); rf.y=abs(rf.y); vec3 s=skyc(normalize(rf)); float f=.18+.82*pow(1.-max(-d.y,0.),4.); o=mix(vec3(.03,.09,.12)*(.3+up),s*.92,f); o+=sl*up*pow(max(dot(normalize(rf),uSun),0.),220.)*1.1+vec3(.5,.55,.65)*uMoonI*(1.-up)*pow(max(dot(normalize(rf),uMoonD),0.),160.); }
  vec3 hz=skyc(normalize(vec3(d.x,max(d.y,.015),d.z))); float f=1.-exp(-ds/62000.); f=clamp(f*1.02,0.,.93); o=mix(o,hz,f); o+=(hs(gl_FragCoord.xy)-.5)/190.; gl_FragColor=vec4(o,1.); }`;
const V_STAR=`attribute float mag; attribute vec3 tint; uniform float uLim,uPx,uT; varying vec4 vC; void main(){ vec4 w=modelMatrix*vec4(position,1.); float al=normalize(w.xyz-cameraPosition).y; float m=mag+max(0.,.09/max(al+.04,.02)-.55)*.8; float a=clamp((uLim-m)*.75,0.,1.); float tw=1.+.16*sin(uT*(3.+fract(mag*97.)*5.)+mag*800.)*(1.-al); float s=pow(1.36,3.4-m); vC=vec4(tint,a*clamp(.42+s*.45,0.,1.)*tw*step(-.012,al)); gl_PointSize=clamp(2.3+s*2.7,2.4,24.)*uPx; gl_Position=projectionMatrix*viewMatrix*w; }`;
const F_STAR=`varying vec4 vC; void main(){ float r=length(gl_PointCoord-.5)*2.; float a=(1.-smoothstep(.0,1.,r)); a=a*a*a*.55+(1.-smoothstep(.14,.44,r)); gl_FragColor=vec4(vC.rgb,min(1.,a)*vC.a); }`;
const F_MOON=`uniform vec3 uR,uU,uN,uL; uniform vec2 uAn; uniform float uUm,uDay; varying vec2 vU; float hs(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);} float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hs(i),hs(i+vec2(1,0)),f.x),mix(hs(i+vec2(0,1)),hs(i+vec2(1,1)),f.x),f.y);}
void main(){ float r=length(vU); if(r>1.) discard; float z=sqrt(1.-r*r); vec3 n=uR*vU.x+uU*vU.y+uN*z; float l=smoothstep(-.03,.30,dot(n,uL)); float m=vn(vU*2.1+4.)*.6+vn(vU*5.3)*.28+vn(vU*13.)*.12; vec3 c=vec3(.98,.95,.87)*(.66+.42*smoothstep(.28,.72,m)); vec3 o=c*l+vec3(.045,.055,.075)*(1.-uDay);
  float s=length(vU-uAn); float um=1.-smoothstep(uUm*.93,uUm*1.05,s), pe=1.-smoothstep(uUm*1.05,uUm*1.75,s); o*=1.-.35*pe; o=mix(o,vec3(.42,.13,.06)*(.35+.65*smoothstep(.2,1.,s/uUm))*c*l,um); gl_FragColor=vec4(o,(1.-smoothstep(.95,1.,r))*(l*(1.-uDay*.35)+(1.-l)*(1.-uDay)*.96+um*.2)); }`;

const STAND={id:'stand',title:'Stand there',flat:'The Sky tab still shows the same sky as a flat chart, and the Map still shows what you can see from a place.',
  flatBtn:'<button class="wide" data-act="x3flat">Open the Sky tab</button>',
  wait:a=>`Raising the hills around ${a.n||ST.n}…`,
  info:()=>`<p><b>Real:</b> the shape of the ground, at true scale with no stretching, from satellite radar. The curve of the earth and the bending of light are included, so a hill shows only if you could see it. The sun, moon, planets and stars are calculated for the moment shown.</p>
  <p><b>Drawn:</b> the ground colours, loose stones and the glow of the Milky Way. No buildings, walls, roads or trees are shown, because nobody knows exactly where they stood. The coastlines and lakes are today's. The Dead Sea stood higher in Bible times than it does now.</p>
  <p><b>Made bigger:</b> the sun and moon are drawn three times their true size so that a phone screen can show their shape. Eclipses are scaled to match.</p>
  <p><b>Good to know:</b> close ground is measured about every 16 yards, so small rises and gullies are smoothed over. Clock times of ancient eclipses can be off by minutes, because the slowing of the earth's spin is not known exactly. Dates before 1582 use the Julian calendar and local sun time.</p>`,
  async build(a){ Object.assign(ST,{play:false,rise:0},a); if(!ST.jd) ST.jd=SK.jd; const D=await skyData(); if(!D) return null; M.P=M.P||await J('places.json');
    const E=await stGround(); if(!E) return null; return stScene(D,E) }};
ACT.x3flat=()=>{x3Close(); go('sky')};
async function stGround(){ const p=STP.find(q=>gcDist([q[1],q[2]],[ST.la,ST.lo])<900), k=p?p[3]:ST.la.toFixed(3)+','+ST.lo.toFixed(3); if(ST.G&&ST.G.k===k) return ST.G.E; let E=null;
  if(p){const b=await J3('ground/'+p[3]+'.bin'); if(b){const s=new Int16Array(b); E=new Float32Array(s.length); for(let i=0;i<s.length;i++) E[i]=s[i]/5}} if(!E) E=await polarGrid(ST.la,ST.lo); if(E) ST.G={k,E}; return E }

function stScene(D,E){
  const rn=X3.rn; rn.outputEncoding=THREE.LinearEncoding; const sc=new THREE.Scene(), cam=new THREE.PerspectiveCamera(ST.fov,1,1,260000);
  const U={uSun:{value:V3(0,1,0)},uMoonD:{value:V3(0,1,0)},uAlt:{value:30},uMoonI:{value:0},uEcl:{value:0},uEq:{value:new THREE.Matrix3()},uMo:{value:V3(0,1,0)},uNear:{value:0},uCam:{value:V3(0,2,0)}};
  /* ---- ground ---- */
  let h0=E[PN*PM]; for(let i=0;i<14;i++) for(let j=0;j<PN;j+=8) if(E[i*PN+j]-h0<14) h0=Math.max(h0,E[i*PN+j]); const c0=E[PN*PM];
  const pos=new Float32Array((PN*PM+1)*3), col=new Float32Array((PN*PM+1)*3), wt=new Float32Array(PN*PM+1), H=new Float32Array(PN*PM), nz=rng(7);
  for(let i=0;i<PM;i++){const r=pr(i); for(let j=0;j<PN;j++){const k=i*PN+j, b=j/PN*2*Math.PI, ll=offLL(ST.la,ST.lo,j/PN*360,r); let e=E[k]; const w=wetAt(ll[0],ll[1],e); if(w&&e<0&&!inRift(ll[0],ll[1])) e=0; H[k]=e; pos[k*3]=Math.sin(b)*r; pos[k*3+1]=e-h0-PK*r*r; pos[k*3+2]=-Math.cos(b)*r; wt[k]=w?1:0;
    const s=i?Math.abs(e-H[k-PN])/(r-pr(i-1)):0, C=landCol(ll[0],ll[1],e,s,nz()); col[k*3]=C[0]; col[k*3+1]=C[1]; col[k*3+2]=C[2]}}
  const cc=PN*PM; pos[cc*3+1]=c0-h0; const C=landCol(ST.la,ST.lo,c0,0,.5); col.set(C,cc*3);
  /* outer rings first, so near hills always paint over far ones */
  const idx=[]; for(let i=PM-2;i>=0;i--) for(let j=0;j<PN;j++){const a=i*PN+j, b=i*PN+(j+1)%PN, c=a+PN, d=b+PN; idx.push(a,b,c,b,d,c)} for(let j=0;j<PN;j++) idx.push(cc,(j+1)%PN,j);
  const ge=new THREE.BufferGeometry(); ge.setAttribute('position',new THREE.BufferAttribute(pos,3)); ge.setAttribute('col',new THREE.BufferAttribute(col,3)); ge.setAttribute('wt',new THREE.BufferAttribute(wt,1)); ge.setIndex(idx); ge.computeVertexNormals(); { const n=ge.attributes.normal; if(n.getY(PN*30)<0) for(let i=0;i<n.array.length;i++) n.array[i]*=-1 }
  const lm=new THREE.ShaderMaterial({vertexShader:V_LAND,fragmentShader:F_LAND,uniforms:U,side:THREE.DoubleSide,transparent:true /* drawn after the sky, which is see-through layers */}), land=new THREE.Mesh(ge,lm); land.frustumCulled=false; sc.add(land);
  /* loose stones and low brush near the feet, for scale */
  if(!wt[8*PN]){ const r=rng(3), lump=(det,sq,fn)=>{const g=new THREE.IcosahedronGeometry(1,det), p=g.attributes.position, seen={}, n=p.count, cl=new Float32Array(n*3); for(let i=0;i<n;i++){const k=[p.getX(i),p.getY(i),p.getZ(i)].map(v=>v.toFixed(2)).join(); const q=seen[k]||(seen[k]=.66+r()*.6); p.setXYZ(i,p.getX(i)*q,p.getY(i)*q*sq,p.getZ(i)*q); cl.set(fn(p.getY(i)/sq),i*3)} g.computeVertexNormals(); {const N=g.attributes.normal; for(let i=0;i<n;i++){const v=V3(p.getX(i),p.getY(i)/sq,p.getZ(i)).normalize(); N.setXYZ(i,N.getX(i)*.35+v.x*.65,N.getY(i)*.35+v.y*.65+.15,N.getZ(i)*.35+v.z*.65)}} g.setAttribute('col',new THREE.BufferAttribute(cl,3)); g.setAttribute('wt',new THREE.BufferAttribute(new Float32Array(n),1)); return g};
    const strew=(g,n,far,pw,size)=>{const im=new THREE.InstancedMesh(g,lm,n), m=new THREE.Matrix4(), q=new THREE.Quaternion(); for(let i=0;i<n;i++){const d=5+Math.pow(r(),pw)*far, b=r()*Math.PI*2, s=size(r,d), ri=clamp(Math.log(d/PR0)/PRK,0,PM-2), i0=Math.floor(ri), j=Math.round(b/(2*Math.PI)*PN)%PN, y=d<PR0?mixN(c0,H[j],d/PR0):mixN(H[i0*PN+j],H[(i0+1)*PN+j],ri-i0); q.setFromEuler(new THREE.Euler(r()*.4,r()*6,r()*.4)); m.compose(V3(Math.sin(b)*d,y-h0+s*.12,-Math.cos(b)*d),q,wt[i0*PN+j]?V3(0,0,0):V3(s,s,s)); im.setMatrixAt(i,m)} im.frustumCulled=false; sc.add(im)};
    strew(lump(1,.62,()=>[C[0]*1.02+.06,C[1]*1.02+.06,C[2]+.09]),520,230,1.7,(r,d)=>(.05+Math.pow(r(),5)*.55)*(d<9?.6:1));
    const gr=smooth(30.4,31.8,ST.la); strew(lump(2,.7,y=>{const k=.62+.5*clamp(y+.4,0,1); return [.44*k+.05,.455*k+.05,.26*k+.04]}),Math.round(160+900*gr),420,1.35,(r,d)=>(.12+Math.pow(r(),3)*.62)*(d<10?.55:1)) }
  /* ---- sky ---- */
  const dome=new THREE.Mesh(new THREE.SphereGeometry(500,48,32),new THREE.ShaderMaterial({vertexShader:V_SKY,fragmentShader:F_SKY,uniforms:U,side:THREE.BackSide,depthTest:false,depthWrite:false})); dome.renderOrder=-20; dome.frustumCulled=false;
  const eq=new THREE.Group(); eq.matrixAutoUpdate=false; const sky=new THREE.Group(); sky.add(dome,eq); sc.add(sky);
  const sp=[], sm=[], stt=[], warm={'88.79':[1,.72,.5],'68.98':[1,.78,.56],'247.35':[1,.66,.48],'213.92':[1,.84,.64],'78.63':[.78,.87,1],'101.29':[.86,.92,1],'152.09':[.82,.9,1],'201.3':[.78,.87,1]}; D.sv.forEach((v,i)=>{sp.push(v[0]*480,v[1]*480,v[2]*480); sm.push(D.s[i][2]); const w=warm[String(D.s[i][0])]; if(w) stt.push(...w); else {const q=(i*.618)%1; stt.push(q>.7?1:.88+q*.1,.93,q<.45?1:.88)}});
  const sg=new THREE.BufferGeometry(); sg.setAttribute('position',new THREE.Float32BufferAttribute(sp,3)); sg.setAttribute('mag',new THREE.Float32BufferAttribute(sm,1)); sg.setAttribute('tint',new THREE.Float32BufferAttribute(stt,3));
  const SU={uLim:{value:6},uPx:{value:1},uT:{value:0}}, stars=new THREE.Points(sg,new THREE.ShaderMaterial({vertexShader:V_STAR,fragmentShader:F_STAR,uniforms:SU,transparent:true,depthTest:false,depthWrite:false,blending:THREE.AdditiveBlending})); stars.frustumCulled=false; stars.renderOrder=-16; eq.add(stars);
  /* constellation figures, drawn just short of each star so the stars stay clear */
  const figs=(keys,c,o)=>{const p=[]; keys.forEach(k=>D.lv[k].forEach(sg=>{for(let i=1;i<sg.length;i++){const a=V3(...sg[i-1]), b=V3(...sg[i]), L=a.distanceTo(b); if(L<.02) continue; const t=.011/L, q=a.clone().lerp(b,t), r=a.clone().lerp(b,1-t); p.push(q.x*470,q.y*470,q.z*470,r.x*470,r.y*470,r.z*470)}})); const g=new THREE.BufferGeometry(); g.setAttribute('position',new THREE.Float32BufferAttribute(p,3)); const l=new THREE.LineSegments(g,new THREE.LineBasicMaterial({color:c,transparent:true,opacity:o,depthTest:false,depthWrite:false})); l.frustumCulled=false; l.renderOrder=-17; eq.add(l); return l};
  const tw=TWELVE.map(z=>z[0]), fz=figs(tw.filter(k=>D.lv[k]),0xffd36b,.6), fo=figs(Object.keys(D.lv).filter(k=>!tw.includes(k)),0x9db4e6,.3); let fh=null, fhk=null;
  { const p=[]; for(let i=0;i<D.ecl.length-1;i++){const a=D.ecl[i], b=D.ecl[i+1]; [0,.55].forEach(t=>p.push(...[0,1,2].map(k=>(a[k]+(b[k]-a[k])*t)*468)))} const g=new THREE.BufferGeometry(); g.setAttribute('position',new THREE.Float32BufferAttribute(p,3)); const l=new THREE.LineSegments(g,new THREE.LineBasicMaterial({color:0xffc95a,transparent:true,opacity:.4,depthTest:false,depthWrite:false})); l.frustumCulled=false; l.renderOrder=-18; eq.add(l); stScene.ecl=l }
  const gt=glowTex([[0,'rgba(255,255,255,1)'],[.12,'rgba(255,255,255,.85)'],[.3,'rgba(255,255,255,.18)'],[1,'rgba(255,255,255,0)']]);
  const pls=BODIES.slice(2).map(b=>{const s=new THREE.Sprite(new THREE.SpriteMaterial({map:gt,color:b[3],transparent:true,depthTest:false,depthWrite:false,blending:THREE.AdditiveBlending})); s.renderOrder=-15; const k={Venus:15,Jupiter:13,Mars:10,Saturn:9.5,Mercury:9}[b[0]]; s.scale.set(k,k,1); sky.add(s); return s});
  const mU={uR:{value:V3(1,0,0)},uU:{value:V3(0,1,0)},uN:{value:V3(0,0,1)},uL:{value:V3(0,0,1)},uAn:{value:new THREE.Vector2(99,0)},uUm:{value:2.65},uDay:{value:0}}, moon=new THREE.Mesh(new THREE.PlaneGeometry(2,2),new THREE.ShaderMaterial({uniforms:mU,vertexShader:'varying vec2 vU; void main(){vU=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:F_MOON,transparent:true,depthTest:false,depthWrite:false})); const MR=460*.0136; moon.scale.set(MR,MR,1); moon.renderOrder=-14; moon.frustumCulled=false; sky.add(moon);

  /* ---- everything that depends on the moment ---- */
  const dirAA=(alt,az)=>V3(Math.sin(az*RAD)*Math.cos(alt*RAD),Math.sin(alt*RAD),-Math.cos(az*RAD)*Math.cos(alt*RAD)); let S=null, night=1;
  const m4=new THREE.Matrix4();
  function moment(){ const st=S=skyState(ST.jd,ST.la,ST.lo), r=Astronomy.Rotation_EQJ_HOR(st.t,st.obs).rot, sun=st.b[0], mo=st.b[1]; S.r=r;
    /* EQJ -> horizon (north, west, up) -> scene (east, up, south) */
    m4.set(-r[0][1],-r[1][1],-r[2][1],0, r[0][2],r[1][2],r[2][2],0, -r[0][0],-r[1][0],-r[2][0],0, 0,0,0,1); eq.matrix.copy(m4); eq.matrixWorldNeedsUpdate=true; U.uEq.value.setFromMatrix4(m4).transpose();
    S.sd=dirAA(sun.alt,sun.az); S.md=dirAA(mo.alt,mo.az); U.uSun.value.copy(S.sd); U.uMoonD.value.copy(S.md); U.uAlt.value=sun.alt;
    const sep=S.sd.angleTo(S.md)/RAD, near=sep<1.6; let ecl=0; if(near){const R=.265, x=clamp((2*R-sep)/(2*R),0,1); ecl=sep<2*R?Math.pow(x,1.15):0} U.uEcl.value=ecl>.93?1:ecl*.8; S.solar=ecl; U.uNear.value=near?1:0; U.uMo.value.copy(S.sd).add(S.md.clone().sub(S.sd).multiplyScalar(3)).normalize();
    /* moon face: lit side from the sun's true direction, and the earth's shadow when it is eclipsed */
    const gm=Astronomy.GeoMoon(st.t), gs=Astronomy.GeoVector('Sun',st.t,true), vm=V3(gm.x,gm.y,gm.z), vs=V3(gs.x,gs.y,gs.z), L=vs.clone().sub(vm).normalize().applyMatrix4(m4); const N=S.md.clone().negate(), Rr=V3().crossVectors(V3(0,1,0),N).normalize(), Up=V3().crossVectors(N,Rr); mU.uL.value.copy(L); mU.uN.value.copy(N); mU.uR.value.copy(Rr); mU.uU.value.copy(Up);
    const an=vs.clone().negate().normalize().sub(vm.clone().normalize()).applyMatrix4(m4), ang=.2725/Math.max(.2,vm.length()*149597870.7/6371)*1; const mr=Math.asin(1737.4/(vm.length()*149597870.7)); mU.uAn.value.set(an.dot(Rr)/mr,an.dot(Up)/mr); mU.uUm.value=(Math.asin(6378*1.01/(vm.length()*149597870.7))*1.0-Math.asin(695700/(vs.length()*149597870.7))+4.26e-5)/mr; S.shadow=Math.hypot(an.dot(Rr),an.dot(Up))/mr<mU.uUm.value+1;
    moon.position.copy(S.md).multiplyScalar(460); moon.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(Rr,Up,N)); moon.visible=mo.alt>-3&&!near; const day=smooth(-7,12,sun.alt); mU.uDay.value=day*.9;
    U.uMoonI.value=mo.alt>-1?smooth(-1,14,mo.alt)*Math.pow(st.illum/100,1.6)*(S.shadow?.45:1):0; night=1-smooth(-13,1,sun.alt)*(1-(ecl>.93?.75:0)); SU.uLim.value=mixN(-2.6,6.3-U.uMoonI.value*1.5,Math.pow(night,.6)); stars.visible=night>.02;
    fz.material.opacity=ST.names?.10+.42*night:0; fo.material.opacity=ST.names?.30*night:0; stScene.ecl.material.opacity=ST.names?.10+.26*night:0;
    pls.forEach((s,i)=>{const b=st.b[i+2]; s.position.copy(dirAA(b.alt,b.az)).multiplyScalar(465); s.visible=b.alt>-.6; s.material.opacity=clamp(night*1.2,b.n==='Venus'?.16:0,1)});
    if(fhk!==ST.hi){ if(fh){eq.remove(fh); fh.geometry.dispose(); fh.material.dispose(); fh=null} fhk=ST.hi; if(ST.hi&&D.lv[ST.hi]) fh=figs([ST.hi],0xff8a5c,.95) } X3.dirty=true }
  /* which named places can be seen from this height */
  const eyes=[2,160,900]; let vis=[];
  function sight(){ const ey=eyes[ST.rise], out=[]; (M.P||[]).forEach((p,i)=>{const d=gcDist([ST.la,ST.lo],[p.la,p.lo]); if(d<350||d>105000) return; const b=bearing([ST.la,ST.lo],[p.la,p.lo]), j=Math.round(b/360*PN)%PN, ri=Math.log(d/PR0)/PRK, k=Math.floor(ri), y=mixN(pos[(k*PN+j)*3+1],pos[(Math.min(PM-1,k+1)*PN+j)*3+1],ri-k), sl=(y+12-ey)/d; let mx=-1e9; for(let q=0;q<k-1;q++) mx=Math.max(mx,(pos[(q*PN+j)*3+1]-ey)/pr(q)); if(sl<mx-.0004) return; const a=b*RAD, water=/sea|river|water|lake|region|desert|valley|island/i.test(p.t);
      out.push({p:V3(Math.sin(a)*d,y+d*.004,-Math.cos(a)*d),t:p.n+' '+Math.round(d/MI)+' mi',html:`${esc(p.n)} <i>${Math.max(1,Math.round(d/MI))} mi</i>`,c:'xp',i,s:p.v.length*(p.t.includes('mount')?3:1)*(water?.5:1),d,az:b})});
    const nm=new Set(); vis=out.sort((a,b)=>b.s-a.s).filter(x=>{const n=M.P[x.i].n; if(nm.has(n)) return false; nm.add(n); return true}).slice(0,60); ST.seen=vis }
  const eye=V3(0,eyes[0],0); function aim(){ ST.pit=clamp(ST.pit,-1.2,1.5); ST.fov=clamp(ST.fov,14,88); cam.fov=ST.fov; cam.position.copy(eye); cam.rotation.set(0,0,0); const cp=Math.cos(ST.pit); cam.up.set(0,1,0); cam.lookAt(eye.x+Math.sin(ST.yaw)*cp,eye.y+Math.sin(ST.pit),eye.z-Math.cos(ST.yaw)*cp); {const ch=($('#x3card').offsetHeight||0)*.5; if(X3.W) cam.setViewOffset(X3.W,X3.H,0,ch*.8,X3.W,X3.H)} cam.updateProjectionMatrix(); sky.position.copy(eye); U.uCam.value.copy(eye); X3.dirty=true; stFacing() }
  const lab=(d,t,c,o)=>Object.assign({p:d.clone().multiplyScalar(450),dir:1,t,c},o||{});
  function labels(){ const L=[], v=V3(), day=S.b[0].alt>-4;
    S.b.forEach((b,i)=>{ if(b.alt<-1) return; if(i>1&&night<.1&&b.n!=='Venus') return; L.push(lab(dirAA(b.alt,b.az),b.n,i<2?'xb big':'xb',{dy:i<2?-24:-15,o:i>1?clamp(night*1.4,.35,1):1}))});
    [['North',0],['East',90],['South',180],['West',270]].forEach(c=>L.push(lab(dirAA(-.4,c[1]),c[0],'xc',{dy:16})));
    if(ST.names){ TWELVE.forEach(z=>{ const c=D.cen[z[0]]; if(!c) return; v.set(...c).applyMatrix4(m4); if(v.y<.02) return; L.push(lab(v,z[2]+' '+z[1],ST.hi===z[0]?'xz on':'xz',{html:`${esc(z[2])} <b class="heb">${z[1]}</b>`,o:clamp(night+.3,0,1),w:z[2].length*7+44,force:ST.hi===z[0]}))});
      if(night>.35) BSTARS.forEach((b,i)=>{v.set(...D.bv[i]).applyMatrix4(m4); if(v.y>.02) L.push(lab(v,b[0],'xs',{dy:16,o:night}))}) }
    vis.forEach(p=>{p.o=day?1:.62; L.push(p)}); return L }
  stFacing.set=()=>{}; moment(); sight(); aim();
  return {scene:sc,cam,labels,trash:[gt],moment,aim,sight,
    step(dt,t){ SU.uT.value=t; SU.uPx.value=X3.pr*clamp(62/ST.fov,.8,1.8); if(ST.play){ST.jd+=dt*ST.play/24; moment(); stTick(); return true} return night>.3&&stars.visible&&!calm()&&(Math.floor(t*20)!==Math.floor((t-dt)*20)) },
    drag(dx,dy){const k=ST.fov*RAD/X3.H*1.15; ST.yaw-=dx*k; ST.pit+=dy*k; aim()}, zoom(k){ST.fov*=k; aim()},
    fit(w,h){ cam.aspect=w/h; aim() }, card:stCard, S:()=>S, day:()=>1-night,
    tap(x,y){ let l=x3Near(vis,x,y,34); if(l&&l.i>=0){placeSheet(l.i); return} const v=V3(), Z=TWELVE.filter(z=>D.cen[z[0]]).map(z=>({z,p:v.set(...D.cen[z[0]]).applyMatrix4(m4).clone().multiplyScalar(450).add(eye)})).filter(q=>q.p.y>eye.y); l=x3Near(Z,x,y,44); if(l&&night>.2) openSign(l.z[0]) },
    look(d,fov,end){const y1=Math.atan2(d.x,-d.z), p1=Math.asin(clamp(d.y,-1,1)); const y0=ST.yaw, p0=ST.pit, f0=ST.fov; let dy=(y1-y0)%(2*Math.PI); if(dy>Math.PI) dy-=2*Math.PI; if(dy<-Math.PI) dy+=2*Math.PI; x3Fly(1300,e=>{ST.yaw=y0+dy*e; ST.pit=mixN(p0,p1,e); ST.fov=mixN(f0,fov||f0,e); aim()},end)},
    lift(){ST.rise=(ST.rise+1)%3; const a=eye.y, b=eyes[ST.rise]; sight(); x3Fly(1500,e=>{eye.y=mixN(a,b,e); aim()})},
    dirOf(k){ if(k[0]==='b'){const b=S.b[+k.slice(1)]; return dirAA(b.alt,b.az)} if(k[0]==='z') return V3(...D.cen[k.slice(1)]).applyMatrix4(m4); return V3(...D.bv[+k.slice(1)]).applyMatrix4(m4) }, up(){return {b:S.b.map((b,i)=>[i,b]).filter(x=>x[1].alt>0),z:TWELVE.filter(z=>D.cen[z[0]]&&V3(...D.cen[z[0]]).applyMatrix4(m4).y>.05),s:BSTARS.map((b,i)=>[i,b]).filter(x=>V3(...D.bv[x[0]]).applyMatrix4(m4).y>.05)}} } }
/* the line that says which way you face and what is there */
function stFacing(){ const e=$('#st-face'); if(!e) return; const az=((ST.yaw/RAD)%360+360)%360; let near=null, bd=6; (ST.seen||[]).forEach(p=>{const d=Math.abs(((p.az-az)%360+540)%360-180); if(d<bd-(p.s>20?1.5:0)){bd=d; near=p}}); e.textContent='Facing '+cardLong[cardName(az)]+(near&&ST.pit<.45?', toward '+M.P[near.i].n:'') }
function stWhen(){const c=calJd(ST.jd+ST.lo/360), hh=Math.floor(c.h), mm=Math.floor((c.h-hh)*60); return {c,txt:`${c.d} ${MON[c.m-1]} ${yLabel(c.y)}`,clock:String(hh).padStart(2,'0')+':'+String(mm).padStart(2,'0')}}
function stTick(){ const w=stWhen(), h=$('#st-h'), k=$('#st-ck'), d=$('#st-date'); if(h) h.value=w.c.h.toFixed(2); if(k) k.textContent=w.clock; if(d) d.textContent=w.txt; const s=$('#st-sky'); if(s&&X3.v&&X3.v.S) s.textContent=stSkyTxt(X3.v.S()) }
function stSkyTxt(S){const a=S.b[0].alt, m=S.b[1]; return (S.solar>.93?'Total eclipse of the sun. ':S.solar>.03?'The moon is crossing the sun. ':S.shadow&&m.alt>-1?'The moon is passing through the earth’s shadow. ':'')+(S.solar>.93?'The sky goes dark and stars come out':a>8?'Daylight':a>-.8?'The sun is at the horizon':a>-7?'Twilight':a>-14?'The last light is fading':'Night')+'. '+(m.alt>0?`${phaseName(S.phase)[0].toUpperCase()+phaseName(S.phase).slice(1)}, ${S.illum}% lit, ${m.alt<8?'low in the ':'in the '}${cardLong[cardName(m.az)]}.`:'The moon is down.')}
function stCard(){ const w=stWhen(), g=ST.sign!=null?SIGNS[ST.sign]:null;
  $('#x3bar').innerHTML=[['stwhere',ST.n+' ▾'],['stwhen',''],['stlook','Look at ▾'],['strise',['On foot','From 500 ft','From 3,000 ft'][ST.rise]],['stnames',ST.names?'Hide star names':'Show star names'],['stsigns','Skies of scripture']].map(b=>`<button data-act="${b[0]}">${b[0]==='stwhen'?`<span id="st-date">${w.txt}</span> ▾`:esc(b[1])}</button>`).join('');
  $('#x3card').innerHTML=`<div class="t">${esc(g?g[0]:ST.n)}</div><div class="d" style="max-height:7em">${g?`<span style="color:#ece2cc">${esc(g[2])}</span> `:''}<span id="st-face"></span>. <span id="st-sky"></span></div>
  <div class="ctl"><button class="go" data-act="stplay" aria-label="Run the hours">${ST.play?'❚❚':'▶'}</button><b id="st-ck" class="ck">${w.clock}</b><input type="range" id="st-h" min="0" max="23.98" step="0.02" value="${w.c.h.toFixed(2)}" data-inp="sthour" aria-label="Hour of the day">${g?`<button data-act="goref" data-ref="${g[1]}" aria-label="Read the verse">¶</button>`:''}</div>`; stFacing(); stTick() }
ACT.sthour=el=>{ST.play=false; const g=$('#x3card .go'); if(g) g.textContent='▶'; const c=calJd(ST.jd+ST.lo/360); ST.jd=jdCal(c.y,c.m,c.d,+el.value)-ST.lo/360; if(X3.v){X3.v.moment(); const w=stWhen(); $('#st-ck').textContent=w.clock; $('#st-sky').textContent=stSkyTxt(X3.v.S())}};
ACT.stplay=el=>{ST.play=ST.play?false:.45; el.textContent=ST.play?'❚❚':'▶'; X3.dirty=true};
ACT.strise=()=>{X3.v.lift(); stCard()};
ACT.stnames=()=>{ST.names=!ST.names; X3.v.moment(); stCard()};
ACT.stlook=()=>{ const u=X3.v.up(), row=(k,a,b)=>`<button class="chip" data-act="stgo" data-k="${k}">${a}${b?' <span class="heb" style="color:var(--gold)">'+b+'</span>':''}</button>`; Sheet.open({title:'Turn to look at',render(el){el.innerHTML=`<p class="note">Only what is above the horizon at this hour.</p><div class="lbl" style="margin:6px 0 8px">Sun, moon and wandering stars</div><div class="chips">${u.b.map(x=>row('b'+x[0],x[1].n,x[1].he)).join('')||'None are up.'}</div><div class="lbl" style="margin:18px 0 8px">The twelve</div><div class="chips">${u.z.map(z=>row('z'+z[0],esc(z[2]),z[1])).join('')}</div><div class="lbl" style="margin:18px 0 8px">Stars the Bible names, and bright ones</div><div class="chips">${u.s.map(x=>row('s'+x[0],esc(x[1][0]))).join('')}</div><div class="lbl" style="margin:18px 0 8px">Bible places in sight</div><div class="chips">${(ST.seen||[]).slice(0,24).map((p,i)=>row('p'+i,esc(M.P[p.i].n)+' <small>'+Math.round(p.d/MI)+' mi</small>')).join('')||'None are in line of sight from here.'}</div>`}})};
ACT.stgo=el=>{const k=el.dataset.k; Sheet.close(); if(k[0]==='p'){const p=ST.seen[+k.slice(1)]; X3.v.look(p.p.clone().normalize(),30); return} if(k[0]==='z'){ST.hi=k.slice(1); X3.v.moment()} X3.v.look(X3.v.dirOf(k),k[0]==='b'?34:58)};
/* where */
ACT.stwhere=()=>Sheet.open({title:'Where to stand',full:true,render(el){el.innerHTML=`<input class="inp" id="stq" placeholder="Any place in the Bible: Shiloh, Ephesus…" data-inp="stfind" autocomplete="off"><div id="stres"></div><div class="lbl" style="margin:18px 0 8px">Ready without a signal</div><div class="chips">${STP.map((p,i)=>`<button class="chip${p[0]===ST.n?' on':''}" data-act="stpick" data-i="${i}">${esc(p[0])}</button>`).join('')}</div><p class="note" style="margin-top:16px">Any other place loads its hills from the internet the first time, about 3 MB.</p>`}});
ACT.stfind=el=>{const q=el.value.trim().toLowerCase(), o=$('#stres'); if(q.length<2){o.innerHTML='';return} o.innerHTML=(M.P||[]).map((p,i)=>[p,i]).filter(x=>x[0].n.toLowerCase().includes(q)).sort((a,b)=>b[0].v.length-a[0].v.length).slice(0,9).map(x=>`<button class="li" data-act="stany" data-i="${x[1]}"><h3>${esc(x[0].n)}<small>${esc(x[0].t)}</small></h3><p>${conf(x[0].c)}</p></button>`).join('')||'<p class="note">No place by that name.</p>'};
const stMove=(n,la,lo)=>{Sheet.close(); x3Open(STAND,{n,la,lo,sign:null,hi:ST.hi})};
ACT.stpick=el=>{const p=STP[+el.dataset.i]; stMove(p[0],p[1],p[2])};
ACT.stany=el=>{const p=M.P[+el.dataset.i]; stMove(p.n,p.la,p.lo)};
/* when */
ACT.stwhen=()=>Sheet.open({title:'What day',render(el){const c=stWhen().c; el.innerHTML=`<div class="two"><div><label>Year</label><div style="display:flex;gap:4px"><input class="inp" id="st-y" type="number" inputmode="numeric" value="${c.y<=0?1-c.y:c.y}" style="padding:0 8px"><select class="inp" id="st-e" style="width:74px;padding:0 6px"><option ${c.y>0?'selected':''}>AD</option><option ${c.y<=0?'selected':''}>BC</option></select></div></div><div><label>Month</label><select class="inp" id="st-m">${MON.map((m,i)=>`<option value="${i+1}" ${i+1===c.m?'selected':''}>${m}</option>`).join('')}</select></div></div>
  <div class="two" style="margin-top:8px"><div><label>Day</label><input class="inp" id="st-d" type="number" inputmode="numeric" min="1" max="31" value="${c.d}"></div><div><label>&nbsp;</label><button class="btn pri" data-act="stset" style="width:100%">Go to that day</button></div></div>
  <div class="row" style="margin-top:14px"><button class="btn sm" data-act="stnow">Tonight</button><button class="btn sm" data-act="ststep" data-d="-1">− month</button><button class="btn sm" data-act="ststep" data-d="1">+ month</button></div><p class="note">Step a month at a time at the same hour and the twelve move across the sky, each "in his season."</p>`}});
const stJump=jd=>{ST.jd=jd; ST.sign=null; Sheet.close(); X3.v.moment(); stCard()};
ACT.stset=()=>{let y=Math.max(1,+$('#st-y').value||1); if($('#st-e').value==='BC') y=1-y; stJump(jdCal(y,+$('#st-m').value,clamp(+$('#st-d').value||1,1,31),stWhen().c.h)-ST.lo/360)};
ACT.stnow=()=>stJump(Date.now()/864e5+2440587.5); ACT.ststep=el=>stJump(ST.jd+(+el.dataset.d)*30.4369);
ACT.stsigns=()=>Sheet.open({title:'Skies of scripture',render(el){el.innerHTML='<p class="note">The sky as it was, from the ground where it was seen. The case for and against each one is in Sky › Signs in scripture.</p>'+SIGNS.map((s,i)=>`<button class="li" data-act="sign3" data-i="${i}"><h3>${esc(s[0])}<small>${esc(dotStr(s[1]))}</small></h3><p>${esc(s[5])}</p></button>`).join('')}});
ACT.sign3=async el=>{const i=+el.dataset.i, s=SIGNS[i], a=s[3], p=SKPLACES[a[4]], y=a[0]==='y'?calJd(Date.now()/864e5+2440587.5).y:a[0], jd=jdCal(y,a[1],a[2],a[3])-p[2]/360; Sheet.close(); if(!await x3Open(STAND,{n:p[0],la:p[1],lo:p[2],jd,sign:i,hi:s[4]||null})) return;
  /* turn to whatever the verse is about */
  const v=X3.v, S=v.S(), t=/moon|Herod died/i.test(s[0])?'b1':/Jupiter/.test(s[0])?'b5':s[4]?'z'+s[4]:/Orion|Pleiades|Kesil/i.test(s[0]+s[2])?'s1':'b0'; const d=v.dirOf(t); if(d.y>-.05) v.look(d.clone().setY(Math.max(.16,d.y)).normalize(),t==='b0'||t==='b1'?26:60)};
/* ways in */
const standAt=(la,lo,n,o)=>{const h=o&&o.h!=null?o.h:9.2, c=calJd(SK.jd+lo/360); return x3Open(STAND,Object.assign({la,lo,n:n||'This spot',sign:null,hi:null,pit:.02,fov:62,jd:jdCal(c.y,c.m,c.d,h)-lo/360},o||{}))};
ACT.stand=el=>{const p=M.P[+el.dataset.i]; standAt(p.la,p.lo,p.n)};
ACT.standll=el=>standAt(+el.dataset.la,+el.dataset.lo,el.dataset.n);
ACT.standsky=()=>x3Open(STAND,{la:SK.lat,lo:SK.lon,n:SK.pl<0?'Your location':SKPLACES[SK.pl][0],jd:SK.jd,hi:SK.hi,sign:null,yaw:Math.PI,pit:.38,fov:74});
