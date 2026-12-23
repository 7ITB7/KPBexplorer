"""Bakes the ground for Raise the flood (data/3d/flood-*.bin) and the globe for The city cube (data/3d/earth.jpg).
Elevation: Mapzen terrain tiles on AWS. Run: python3 tools/flood.py <tile cache dir>"""
import sys,os,subprocess,math,concurrent.futures as cf
import numpy as np
from PIL import Image, ImageFilter
cache=sys.argv[1]; os.makedirs(cache,exist_ok=True); root=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','data','3d')
def tile(z,x,y):
    p=f'{cache}/{z}-{x}-{y}.png'
    if not os.path.exists(p): subprocess.run(['curl','-sf','--retry','3','-o',p,f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'],check=True)
    a=np.asarray(Image.open(p).convert('RGB')).astype(float); return a[...,0]*256+a[...,1]+a[...,2]/256-32768
def px(lat,lon,z): s=np.sin(np.radians(lat)); n=2**z*256; return (lon+180)/360*n,(0.5-np.log((1+s)/(1-s))/(4*math.pi))*n
def grid(LA,LO,z):
    X,Y=px(LA,LO,z); x0,x1,y0,y1=int(X.min()//256),int(X.max()//256),int(Y.min()//256),int(Y.max()//256); n=2**z; x1=min(x1,n-1); y1=min(y1,n-1); y0=max(0,y0)
    G=np.zeros(((y1-y0+1)*256,(x1-x0+1)*256))
    with cf.ThreadPoolExecutor(12) as ex:
        for (x,y),a in ex.map(lambda t:(t,tile(z,*t)),[(x,y) for x in range(x0,x1+1) for y in range(y0,y1+1)]): G[(y-y0)*256:(y-y0+1)*256,(x-x0)*256:(x-x0+1)*256]=a
    X=X-x0*256-.5; Y=Y-y0*256-.5; i=np.clip(np.floor(X).astype(int),0,G.shape[1]-2); j=np.clip(np.floor(Y).astype(int),0,G.shape[0]-2); u=np.clip(X-i,0,1); v=np.clip(Y-j,0,1)
    return (G[j,i]*(1-u)+G[j,i+1]*u)*(1-v)+(G[j+1,i]*(1-u)+G[j+1,i+1]*u)*v
# id: centre lat, lon, width of the square in km, tile zoom
R={'ararat':(39.86,44.36,200,9),'judi':(37.36,42.40,130,9),'land':(32.45,35.55,240,9)}; N=321; S=4
for k,(la,lo,w,z) in R.items():
    M=N*S; t=((np.arange(M)+.5)/S-.5)/(N-1)-.5; e,s=np.meshgrid(t*w,t*w); LA=la-s/111.2; LO=lo+e/(111.32*np.cos(np.radians(LA))); h=grid(LA,LO,z)
    b=h.reshape(N,S,N,S).transpose(0,2,1,3).reshape(N,N,-1); q=np.sort(b,-1); m=q.mean(-1); hi=q[...,-1]
    # keep summits at their height: where a cell is a local top, use its highest sample
    p=np.pad(hi,2,mode='edge'); top=np.max([p[2+a:2+a+N,2+c:2+c+N] for a in range(-2,3) for c in range(-2,3)],0); m=np.where(hi>=top,hi,m*.6+hi*.4 if False else m)
    np.round(m).astype('<i2').tofile(f'{root}/flood-{k}.bin'); print(k,m.min(),m.max())
W,H=2048,1024; LO,LA=np.meshgrid((np.arange(W)+.5)/W*360-180,90-(np.arange(H)+.5)/H*180); h=grid(np.clip(LA,-85,85),LO,4)
dry=((LA>29.4)&(LA<33.3)&(LO>35.1)&(LO<35.9))|((LA>28.9)&(LA<30.6)&(LO>26.2)&(LO<31.2)); casp=(LO>46)&(LO<55)&(LA>36.4)&(LA<47.5)
sea=((h<=0)&~dry&~casp)|(casp&(h<-26)); sea&=LA>-79; hh=np.where(sea,0,h)
kx=40075*np.cos(np.radians(np.clip(LA,-80,80)))/W; gy,gx=np.gradient(hh); nx=-gx*14/(kx*1000); ny=gy*14/(40008/2/H*1000)
def sh(az,al): a,b=math.radians(az),math.radians(al); return np.clip((nx*math.sin(a)*math.cos(b)+ny*math.cos(a)*math.cos(b)+math.sin(b))/np.sqrt(nx*nx+ny*ny+1),0,1)
s=.7*sh(315,45)+.3*sh(260,40); s=s/np.median(s[~sea])
st=np.array([[-400,96,88,58],[0,122,112,74],[300,142,122,82],[900,160,134,92],[1800,146,122,92],[3000,176,160,134],[5000,226,220,206]],float); rgb=np.stack([np.interp(h,st[:,0],st[:,k]) for k in (1,2,3)],-1)
# rain by latitude, dry belts near 25 degrees; a tint only, not a climate map
a=np.abs(LA); wet=np.exp(-(a/11)**2)+np.exp(-((a-52)/13)**2)*.85; asia=np.exp(-((LO-108)/22)**2-((LA-24)/12)**2)+np.exp(-((LO+85)/9)**2-((LA-36)/9)**2)+np.exp(-((LO-79)/9)**2-((LA-18)/8)**2)*.6; wet=np.clip(wet+asia,0,1)*np.clip(1-(h-1500)/2500,0,1); wet=wet[...,None]
rgb=rgb*(1-.62*wet)+np.array([74,96,56])*.62*wet
ice=np.clip((a-64)/8,0,1)*np.where(LA<0,1,np.clip((h-300)/900,.0,1)); ice=np.maximum(ice,(LA<-62)*1.)[...,None]; rgb=rgb*(1-ice)+np.array([224,228,226])*ice
rgb*=np.clip(.2+.82*s,0,1.5)[...,None]; d=np.clip(-h/5500,0,1)[...,None]; w=np.array([30,62,84])*(1-d)+np.array([8,20,38])*d
sm=np.asarray(Image.fromarray((sea*255).astype('uint8')).filter(ImageFilter.GaussianBlur(.6)))/255.; out=rgb*(1-sm[...,None])+w*sm[...,None]
Image.fromarray(np.clip(out,0,255).astype('uint8')).save(root+'/earth.jpg',quality=80,optimize=True,progressive=True)
