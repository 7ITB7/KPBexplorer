"""Bakes the land for the story map (data/3d/w-*.*): colour, water distance, heights and trees for the world of the Bible, Rome to Susa, and a finer patch from the Nile delta to Damascus.
Elevation: Mapzen terrain tiles on AWS. River courses: my own waypoints, joined along the lowest ground. Run: python3 tools/world.py <tile cache dir> [world|land]"""
import sys,os,re,math
import numpy as np
from PIL import Image
from scipy import ndimage as nd
from scipy.sparse import csr_matrix
from scipy.sparse.csgraph import dijkstra
src=open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'flood.py')).read(); exec(src.split('# id: centre lat')[0])
KX,KZ=93.36,111.2
B={'world':dict(lo=(9,50.5),la=(25.5,43.3),w=3072,z=7,m=560,ex=4.2),'land':dict(lo=(30.6,37.4),la=(28.0,34.6),w=2560,z=9,m=480,ex=2.8)}
RV={'nile':[(25.5,32.5),(25.7,32.64),(26.17,32.73),(26.05,32.24),(26.56,31.70),(27.19,31.19),(27.95,30.84),(28.11,30.76),(29.07,31.10),(30.05,31.23),(30.2,31.12)],
'ros':[(30.2,31.12),(30.45,30.85),(30.82,30.80),(31.2,30.55),(31.47,30.37)],'dam':[(30.2,31.12),(30.47,31.18),(30.75,31.25),(31.05,31.38),(31.42,31.78),(31.53,31.84)],
'pel':[(30.2,31.14),(30.57,31.51),(30.80,31.83),(30.90,32.15),(31.05,32.50)],'tan':[(30.57,31.51),(30.98,31.88),(31.22,32.1)],'can':[(30.45,30.85),(30.9,30.45),(31.28,30.12)],
'jor':[(33.25,35.65),(33.08,35.61),(32.90,35.61)],'jor2':[(32.71,35.57),(32.50,35.56),(32.1,35.53),(31.76,35.56)],'jab':[(32.02,36.05),(32.19,35.95),(32.19,35.75),(32.10,35.53)],'yar':[(32.75,36.0),(32.72,35.8),(32.65,35.57)],'arn':[(31.35,35.95),(31.467,35.57)],'lit':[(33.9,35.98),(33.55,35.68),(33.35,35.53),(33.34,35.25)],
'oro':[(34.2,36.35),(34.73,36.68),(35.13,36.75),(35.6,36.33),(36.2,36.17),(36.05,35.96)],'aba':[(33.62,36.1),(33.515,36.31),(33.5,36.6)],
'eup':[(38.8,38.75),(38.35,38.85),(37.95,38.95),(37.58,38.48),(37.02,37.98),(36.83,38.01),(36.4,38.1),(35.99,38.11),(35.93,39.01),(35.69,39.82),(35.33,40.15),(34.55,40.89),(34.37,41.98),(33.64,42.83),(33.43,43.3),(33.35,43.78),(32.54,44.41),(31.98,44.9),(31.32,45.28),(31.04,46.25),(31.0,47.43),(30.5,47.85),(29.95,48.55)],
'tig':[(38.3,40.0),(37.91,40.24),(37.71,41.41),(37.33,42.19),(36.35,43.14),(35.46,43.26),(34.61,43.68),(34.2,43.87),(33.33,44.4),(32.5,45.83),(31.84,47.15),(31.0,47.43)],
'khb':[(36.85,40.07),(36.5,40.75),(35.15,40.43)],'bal':[(36.7,39.05),(35.92,39.08)],'zab':[(37.1,43.9),(36.55,43.8),(35.99,43.34)],'krk':[(33.3,47.5),(32.2,48.17),(31.6,47.95)],'kar':[(32.05,48.85),(31.3,48.67),(30.45,48.17)],
'hal':[(39.75,37.02),(38.72,34.85),(39.6,33.42),(40.55,34.0),(41.1,34.5),(41.73,35.95)],'mea':[(38.05,30.1),(37.9,28.9),(37.53,27.2)],'tib':[(43.25,12.1),(42.4,12.5),(41.9,12.47),(41.74,12.23)],'sey':[(37.9,35.9),(37.0,35.33),(36.75,34.9)]}
BIG={'nile':1,'eup':1,'tig':1,'ros':.85,'dam':.85,'pel':.7,'tan':.6,'can':.6,'jor':.62,'jor2':.72,'hal':.7}
FLAT={'ros','dam','pel','tan','can'}
def st(a,b,x): t=np.clip((x-a)/(b-a),0,1); return t*t*(3-2*t)
def noise(sh,cell,seed):
    r=np.random.default_rng(seed); g=r.random((int(sh[0]/cell)+4,int(sh[1]/cell)+4)); y=(np.arange(sh[0])+.5)/cell+1; x=(np.arange(sh[1])+.5)/cell+1; return nd.map_coordinates(g,np.meshgrid(y,x,indexing='ij'),order=3,mode='nearest',prefilter=False)
def fbm(sh,cell,seed,o=4):
    s=np.zeros(sh); a=1.; t=0
    for i in range(o):
        if cell<1.5: break
        s+=a*noise(sh,cell,seed+i); t+=a; a*=.55; cell/=2.1
    return s/t
def path(h,a,b,km):
    """lowest way from a to b (row,col) inside their box"""
    m=int(30/km); r0,r1=max(0,min(a[0],b[0])-m),min(h.shape[0],max(a[0],b[0])+m+1); c0,c1=max(0,min(a[1],b[1])-m),min(h.shape[1],max(a[1],b[1])+m+1); g=h[r0:r1,c0:c1]; R,C=g.shape; lo=nd.minimum_filter(g,int(9/km)|1); cost=.35+np.clip((g-lo)/14.,0,30); idx=np.arange(R*C).reshape(R,C); I=[];J=[];W=[]
    for dy,dx,l in [(0,1,1),(1,0,1),(1,1,1.414),(1,-1,1.414)]:
        y0,y1=0,R-dy; xa,xb=(0,C-dx) if dx>=0 else (-dx,C); p=idx[y0:y1,xa:xb].ravel(); q=idx[y0+dy:y1+dy,xa+dx:xb+dx].ravel(); w=(cost.ravel()[p]+cost.ravel()[q])*.5*l; I+=[p,q]; J+=[q,p]; W+=[w,w]
    G=csr_matrix((np.concatenate(W),(np.concatenate(I),np.concatenate(J))),shape=(R*C,R*C)); s=idx[a[0]-r0,a[1]-c0]; e=idx[b[0]-r0,b[1]-c0]; _,pr=dijkstra(G,indices=s,return_predecessors=True); o=[e]
    while o[-1]!=s and pr[o[-1]]>=0: o.append(pr[o[-1]])
    o=np.array(o[::-1]); return np.stack([o//C+r0,o%C+c0],-1).astype(float)
def build(k):
    b=B[k]; W=b['w']; wkm=(b['lo'][1]-b['lo'][0])*KX; km=wkm/W; H=int(round((b['la'][1]-b['la'][0])*KZ/km)); print(k,W,H,round(km,3),'km/px')
    LO,LA=np.meshgrid(b['lo'][0]+(np.arange(W)+.5)*km/KX,b['la'][1]-(np.arange(H)+.5)*km/KZ); h=np.zeros((H,W)); S=2
    for i in range(S):
        for j in range(S): h+=grid(LA-((i+.5)/S-.5)*km/KZ,LO+((j+.5)/S-.5)*km/KX,b['z'])/S/S
    box=lambda a,c,d,e:(LA>a)&(LA<c)&(LO>d)&(LO<e)
    bad=box(28.99,29.13,35.9,37.5)  # a torn seam in the source tiles
    if k=='land':
        ys=np.where(bad.any(1))[0]; a,c=ys[0]-1,ys[-1]+1; t=((np.arange(a,c+1)-a)/(c-a))[:,None]; xs=np.where(bad.any(0))[0]; h[a:c+1,xs]=h[a,xs]*(1-t)+h[c,xs]*t
    low=(h<=.3)&~box(30.6,33.4,35.2,36)&~box(28.8,30.9,26,29.6)&~box(29.1,29.7,30.2,31.1); lb,n=nd.label(low); big=np.bincount(lb.ravel()); big[0]=0; sea=np.isin(lb,np.where(big*km*km>260)[0])&~box(28.3,31.0,20.3,29.75)
    # low delta ground reads as sea in the tiles: keep it dry inland of the old shore
    sea&=~(box(30.5,31.42,30.3,32.2)&(h>-3)&(nd.distance_transform_edt(~(h<-6))*km>9))
    lake=(box(32.68,32.92,35.49,35.66)&(h<-204))|(box(30.95,31.82,35.3,35.65)&(h<-398))|(box(38.2,39.1,42.2,43.75)&(h<1651))|(box(37,38.35,44.9,46.1)&(h<1277))|(box(29.3,29.62,30.3,30.95)&(h<-25))|(box(30.1,30.5,32.25,32.65)&(h<1))|(box(38.5,39.2,33,33.75)&(h<907)); lake=nd.binary_opening(lake,iterations=1)
    sea=np.where(box(30.9,31.7,31.4,32.7),nd.median_filter(sea.astype(np.uint8),int(5/km)|1)>0,sea); wat=sea|lake; wat=nd.binary_opening(wat,iterations=1)|(wat&(nd.uniform_filter(wat*1.,5)>.45))
    rc=lambda p:(int(np.clip((b['la'][1]-p[0])*KZ/km,0,H-1)),int(np.clip((p[1]-b['lo'][0])*KX/km,0,W-1)))
    inb=lambda p:b['la'][0]-.2<p[0]<b['la'][1]+.2 and b['lo'][0]-.2<p[1]<b['lo'][1]+.2
    hs=nd.gaussian_filter(h,1.2/km if km<1 else .8); rd=np.full((H,W),1e9); rw=np.zeros((H,W)); line={}
    for nme,P in RV.items():
        P=[p for p in P if inb(p)]
        if len(P)<2: continue
        seg=[]
        for p,q in zip(P,P[1:]):
            a,c=rc(p),rc(q)
            if nme in FLAT: n=max(2,int(np.hypot(a[0]-c[0],a[1]-c[1]))); seg.append(np.stack([np.linspace(a[0],c[0],n),np.linspace(a[1],c[1],n)],-1))
            else: seg.append(path(hs,a,c,km))
        s=np.concatenate(seg); n=int((6 if nme in FLAT else 2.6)/km)+1
        if len(s)>4*n: s=np.stack([nd.gaussian_filter1d(s[:,i],n,mode='nearest') for i in (0,1)],-1)
        if nme in FLAT: t=np.arange(len(s))*km; s[:,1]+=np.sin(t/7.+len(nme))*2.2/km*np.minimum(1,np.minimum(t,t[-1]-t)/8)
        line[nme]=s; m=np.ones((H,W),bool); d=np.diff(s,axis=0); L=np.hypot(d[:,0],d[:,1])
        for (y,x),(dy,dx),l in zip(s[:-1],d,L):
            for t in np.linspace(0,1,max(2,int(l*3)+1)): m[min(H-1,max(0,int(round(y+dy*t)))),min(W-1,max(0,int(round(x+dx*t))))]=False
        e=nd.distance_transform_edt(m)*km; g=BIG.get(nme,.5); f=e/g; u=f<rd; rd[u]=f[u]; rw[u]=g
    rd=nd.gaussian_filter(np.minimum(rd,60),.9); dw=np.where(wat,-nd.distance_transform_edt(wat),nd.distance_transform_edt(~wat))*km; dw=nd.gaussian_filter(dw,1.1); dsea=nd.distance_transform_edt(~sea)*km
    # green: rain near the sea and to the north, river valleys, the delta and the oases. A painter's climate, not a measured one.
    n1=fbm((H,W),90/km,3); n2=fbm((H,W),14/km,9); n3=fbm((H,W),3.2/km if km<1 else 4,21,3)
    med=st(30.95,32.3,LA)*np.exp(-dsea/95)*st(33.0,34.2,LO)*st(37.6,36.2,LO); hill=st(300,900,h)*med*.35; north=st(35.9,37.6,LA)*(.42+.4*np.exp(-dsea/110)); west=st(35.5,31.5,LO)*st(33.8,35.5,LA)*.75; cres=np.exp(-((LA-36.9)/.9)**2)*(LO>36)*(LO<44.5)*.38; gil=np.exp(-(((LA-32.4)/.55)**2+((LO-35.78)/.22)**2))*.6; hau=np.exp(-(((LA-32.75)/.35)**2+((LO-36.2)/.35)**2))*.35
    rain=np.clip(np.maximum.reduce([med*.95+hill,north,west,cres,gil,hau]),0,1); rain*=np.clip(1-(h-1500)/1400,0.05,1); dry=box(30.6,32.3,35.28,35.5)*st(35.27,35.36,LO)*.85; rain*=1-dry
    riv=np.exp(-(rd/10.)**2)*np.clip(1-(h-900)/900,0,1); gal=np.exp(-(np.hypot((LA-32.8)*KZ,(LO-35.58)*KX)/24)**2)*.9
    from PIL import ImageDraw
    im=Image.new('L',(W,H)); ImageDraw.Draw(im).polygon([(float((p[1]-b['lo'][0])*KX/km),float((b['la'][1]-p[0])*KZ/km)) for p in [(30.02,31.22),(30.6,30.62),(31.25,30.0),(31.5,30.4),(31.58,31.1),(31.5,31.85),(31.1,32.25),(30.75,32.1),(30.55,32.15),(30.5,31.75)]],fill=255); delta=nd.gaussian_filter(np.asarray(im)/255.,5/km)
    oas=sum(np.exp(-(np.hypot((LA-a)*KZ,(LO-o)*KX)/r)**2) for a,o,r in [(29.4,30.75,20),(31.86,35.45,7),(31.46,35.38,3),(33.5,36.32,18),(34.55,38.27,9),(30.66,34.45,6),(28.7,33.65,5),(29.25,32.95,3)])
    G=np.clip(np.maximum.reduce([rain*(.55+.9*n2)*(.8+.5*(n1-.5)),riv*1.05*(.75+.5*n2),delta*(.85+.3*n2),gal*(.6+.8*n2),np.clip(oas,0,1)*.95]),0,1); G=np.where(sea,0,G)
    # light from the north-west, with real cast shadows and soft hollows
    hh=np.where(sea,0,np.where(lake,nd.uniform_filter(h,3),h)); ex=b['ex']; hk=nd.gaussian_filter(hh,.7)*ex/1000; gy,gx=np.gradient(hk,km); az,al=math.radians(308),math.radians(38); lx,ly,lz=math.sin(az)*math.cos(al),-math.cos(az)*math.cos(al),math.sin(al); nn=1/np.sqrt(gx*gx+gy*gy+1); dif=np.clip((-gx*lx-gy*ly+lz)*nn,0,1)/lz
    sh=np.zeros((H,W)); hm=hk.copy()
    for i in range(1,46):
        s=i*(1 if i<12 else 1.5)*1.2; top=nd.shift(hk,(-ly/math.hypot(lx,ly)*s,-lx/math.hypot(lx,ly)*s),order=1,mode='nearest')-s*km*math.tan(al); sh=np.maximum(sh,np.clip((top-hk)/.35,0,1))
    sh=nd.gaussian_filter(sh,1.1); ao=np.clip(1-(nd.gaussian_filter(hk,9/km)-hk)*.16,.55,1.12)*np.clip(1-(nd.gaussian_filter(hk,2.5/km if km<1 else 2)-hk)*.5,.6,1.15)
    light=(.34+.66*dif*(1-.72*sh))*ao; slope=np.hypot(gx,gy)
    V=lambda *c:np.array(c,float); mix=lambda a,c,t:a+(c-a)*t[...,None]
    sand=mix(V(226,201,150)[None,None],V(206,172,118),st(.3,.72,n1)); sand=mix(sand,V(236,217,172),st(.5,.8,n2)*.5); sand=mix(sand,V(178,136,92),st(.35,1.15,slope)*.8); sand=mix(sand,V(196,164,126),st(900,2200,h)*.55)
    red=np.exp(-(((LA-29.6)/1.3)**2+((LO-35.35)/.5)**2))*st(200,900,h)+np.exp(-(((LA-28.5)/.5)**2+((LO-33.95)/.5)**2)); sand=mix(sand,V(184,112,76),np.clip(red,0,1)*.55)
    gr=mix(V(152,166,84)[None,None],V(96,132,58),st(.35,.75,n2)); gr=mix(gr,V(186,182,104),st(.55,.8,n1)*.6); gr=mix(gr,V(112,120,66),st(.3,.9,slope)*.5); c=mix(sand,gr,st(.12,.62,G)*.93)
    snow=st(2350,2900,h+(n2-.5)*500)*st(33,34.5,LA); c=mix(c,V(246,246,244),snow); beach=np.exp(-(np.clip(dw,0,99)/(1.1+km))**2)*(~sea); c=mix(c,V(238,222,180),beach*.5)
    c*=(1+(n3-.5)*.14)[...,None]; tint=V(1.05,1.0,.90)*light[...,None].clip(0,1.35)+V(.10,.13,.22)*(1-light[...,None]).clip(0,1)*.9; c=c*tint
    # under the water, carry the shore colour outward so the edge never shows a dark rim
    ix=nd.distance_transform_edt(wat,return_distances=False,return_indices=True); c=c[ix[0],ix[1]]; Image.fromarray(np.clip(c,0,255).astype('uint8')).save(f'{root}/w-{k}.jpg',quality=80 if k=='land' else 78,optimize=True,progressive=True)
    # water: red = distance to sea and lakes (128 is the shore), green = distance to a river, blue = depth
    f=2; q=lambda a:a[:H//f*f,:W//f*f].reshape(H//f,f,W//f,f).mean((1,3)); R=128+q(dw)*(6. if k=='land' else 2.6); Gc=q(rd)*(14. if k=='land' else 7.); dep=q(np.clip(-np.where(sea,h,np.where(lake,-120,0))/2600,0,1))**.5*255
    Image.fromarray(np.clip(np.stack([R,Gc,dep],-1),0,255).astype('uint8')).save(f'{root}/w-{k}.webp',quality=92,method=6)
    # mesh heights
    mw=b['m']; mh=int(round(mw*(H/W))); hw=np.where(sea,np.minimum(0,0),h); hw=np.where(lake,nd.minimum_filter(nd.uniform_filter(h,3),3),hw); hw=hw-np.exp(-(rd/1.6)**2)*0; sm=nd.gaussian_filter(hw,W/mw*.42); yy=np.linspace(0,H-1,mh); xx=np.linspace(0,W-1,mw); z=nd.map_coordinates(sm,np.meshgrid(yy,xx,indexing='ij'),order=1); wm=nd.map_coordinates(sea*1.,np.meshgrid(yy,xx,indexing='ij'),order=1); z=np.where(wm>.5,0,np.maximum(z,-430)); np.round(z).astype('<i2').tofile(f'{root}/w-{k}.bin')
    # trees
    r=np.random.default_rng(5); cell=(3.0 if k=='land' else 9.5)/km; ys,xs=np.meshgrid(np.arange(0,H-cell,cell),np.arange(0,W-cell,cell),indexing='ij'); ys=(ys+r.random(ys.shape)*cell).ravel(); xs=(xs+r.random(xs.shape)*cell).ravel(); yi,xi=ys.astype(int),xs.astype(int); g=G[yi,xi]; la,lo,hh2=LA[yi,xi],LO[yi,xi],h[yi,xi]; near=rd[yi,xi]
    ok=(r.random(len(g))<np.clip(g*1.25-.22,0,.92))&(dw[yi,xi]>1.6)&(near>2.2)&(hh2<2300)&(slope[yi,xi]<1.3)
    if k=='world': L=B['land']; ok&=~((la>L['la'][0])&(la<L['la'][1])&(lo>L['lo'][0])&(lo<L['lo'][1]))
    ys,xs,la,lo,hh2,near=[a[ok] for a in (ys,xs,la,lo,hh2,near)]; palm=(la<32.25)&((near<22)|(lo<32.7)|(r.random(len(la))<.3))&(hh2<350); ced=(~palm)&(((hh2>850)&(la>33.2))|((la>37.5)&(r.random(len(la))<.22))|(r.random(len(la))<.12)); ty=np.where(palm,2,np.where(ced,1,0)); X=(b['lo'][0]+xs*km/KX-30)*KX/10; Z=-((b['la'][1]-ys*km/KZ)-33)*KZ/10
    np.stack([np.round(X*100),np.round(Z*100),ty*1000+np.round(r.random(len(X))*999)],-1).astype('<i2').tofile(f'{root}/w-{k}-t.bin'); print('mesh',mw,mh,'trees',len(X),np.bincount(ty)); return mw,mh
for k in (sys.argv[2:] or list(B)): build(k)
