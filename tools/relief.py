"""Bakes the shaded relief of the Bible lands used by the 3D views (data/3d/relief.jpg and relief.bin).
Elevation: Mapzen terrain tiles on AWS. Run: python3 tools/relief.py <tile cache dir>"""
import sys,os,subprocess,math,concurrent.futures as cf
import numpy as np
from PIL import Image, ImageFilter
cache=sys.argv[1]; os.makedirs(cache,exist_ok=True)
W0,E0,S0,N0=10.,63.,21.,46.; Z=6; n=2**Z
def px(lat,lon): s=np.sin(np.radians(lat)); return (lon+180)/360*n*256,(0.5-np.log((1+s)/(1-s))/(4*math.pi))*n*256
x0,y0=px(N0,W0); x1,y1=px(S0,E0); tx0,tx1,ty0,ty1=int(x0//256),int(x1//256),int(y0//256),int(y1//256)
def get(t):
    p=f'{cache}/{Z}-{t[0]}-{t[1]}.png'
    if not os.path.exists(p): subprocess.run(['curl','-sf','-o',p,f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{Z}/{t[0]}/{t[1]}.png'],check=True)
    a=np.asarray(Image.open(p).convert('RGB')).astype(float); return t,a[...,0]*256+a[...,1]+a[...,2]/256-32768
G=np.zeros(((ty1-ty0+1)*256,(tx1-tx0+1)*256))
with cf.ThreadPoolExecutor(8) as ex:
    for (x,y),a in ex.map(get,[(x,y) for x in range(tx0,tx1+1) for y in range(ty0,ty1+1)]): G[(y-ty0)*256:(y-ty0+1)*256,(x-tx0)*256:(x-tx0+1)*256]=a
def sample(W,H):
    lon=W0+(np.arange(W)+.5)/W*(E0-W0); lat=N0-(np.arange(H)+.5)/H*(N0-S0); LO,LA=np.meshgrid(lon,lat); X,Y=px(LA,LO); X-=tx0*256+.5; Y-=ty0*256+.5
    i=np.clip(X.astype(int),0,G.shape[1]-2); j=np.clip(Y.astype(int),0,G.shape[0]-2); u=X-i; v=Y-j
    return (G[j,i]*(1-u)+G[j,i+1]*u)*(1-v)+(G[j+1,i]*(1-u)+G[j+1,i+1]*u)*v,LA,LO
W,H=2048,1158; h,LA,LO=sample(W,H)
rift=((LA>29.4)&(LA<33.3)&(LO>35.1)&(LO<35.9))|((LA>28.9)&(LA<30.6)&(LO>26.2)&(LO<31.2))
sea=(h<=0)&~rift&~((LO>52)&(LA<36)&(h>-30)&(LA>34)); caspian=(LO>44.5)&(LA>36.4)&(h<-26); sea=(sea&~((LO>44.5)&(LA>36.4)))|caspian
sea|=(LA>31.05)&(LA<31.77)&(LO>35.38)&(LO<35.6)&(h<-405); sea|=(LA>32.69)&(LA<32.91)&(LO>35.5)&(LO<35.66)&(h<-205)
km=111*(N0-S0)/H; gy,gx=np.gradient(np.where(sea,0,h)); ex=9/(km*1000); nx,ny=-gx*ex,gy*ex
def shade(az,al): a,b=math.radians(az),math.radians(al); l=(math.sin(a)*math.cos(b),math.cos(a)*math.cos(b),math.sin(b)); return np.clip((nx*l[0]+ny*l[1]+l[2])/np.sqrt(nx*nx+ny*ny+1),0,1)
s=.62*shade(315,42)+.25*shade(270,35)+.13*shade(20,40); s=s/np.median(s[~sea])
# warm vellum tints: green where rain-fed (north, west, coast), ochre desert, pale heights
st=np.array([[-400,96,88,58],[0,128,112,72],[300,150,126,82],[900,168,138,92],[1600,150,122,88],[2600,190,172,142],[4200,232,224,206]],float)
rgb=np.stack([np.interp(h,st[:,0],st[:,k]) for k in (1,2,3)],-1)
wet=1/(1+np.exp(-(LA-33.2-.045*np.maximum(0,LO-35)**1.3)/1.1)); nile=np.exp(-((LO-31-(LA-30)*-.12)/.28)**2)*(LA<31.6)*(LA>24)*(h<150)
meso=np.exp(-((LA-(37-(LO-40.5)*.86))/.9)**2)*(LO>40)*(LO<48.5)*(h<350)*.55; wet=np.clip(wet*.8+nile*.9+meso,0,1)[...,None]
rgb=rgb*(1-.55*wet)+np.array([92,108,64])*.55*wet
rgb*=np.clip(.18+.85*s,0,1.5)[...,None]
d=np.clip(-h/3000,0,1)[...,None]; w=np.array([26,52,66])*(1-d)+np.array([10,22,34])*d
m=Image.fromarray((sea*255).astype('uint8')); sm=np.asarray(m.filter(ImageFilter.GaussianBlur(1)))/255.; glow=np.asarray(m.filter(ImageFilter.GaussianBlur(9)))/255.
w=w+np.array([34,58,60])*((1-glow)*1.6)[...,None]; out=rgb*(1-sm[...,None])+w*sm[...,None]
edge=np.clip(1-np.abs(sm-.5)*2.4,0,1)[...,None]; out=out*(1-.35*edge)+np.array([226,196,128])*.35*edge
root=os.path.join(os.path.dirname(__file__),'..','data','3d')
Image.fromarray(np.clip(out,0,255).astype('uint8')).save(root+'/relief.jpg',quality=80,optimize=True,progressive=True)
g,_,_=sample(265,150); gs,LA2,LO2=g,_,_; np.maximum(g,0).astype('<i2').tofile(root+'/relief.bin')
