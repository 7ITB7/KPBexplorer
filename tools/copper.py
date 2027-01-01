"""Bakes the ground for the Copper Scroll hunt (data/3d/copper.bin), 100 km square around Jerusalem and Jericho. Run: python3 tools/copper.py <tile cache dir>"""
import sys,os,re
import numpy as np
src=open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'flood.py')).read(); exec(src.split('# id: centre lat')[0])
la,lo,w,z,N,S=31.86,35.33,100,10,401,3
M=N*S; t=((np.arange(M)+.5)/S-.5)/(N-1)-.5; e,s=np.meshgrid(t*w,t*w); LA=la-s/111.2; LO=lo+e/(111.32*np.cos(np.radians(LA))); h=grid(LA,LO,z); b=h.reshape(N,S,N,S).transpose(0,2,1,3).reshape(N,N,-1).mean(-1)
np.round(b).astype('<i2').tofile(root+'/copper.bin'); print(b.min(),b.max())
