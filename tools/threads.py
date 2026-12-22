"""Counts how many cross-references join each pair of chapters (data/xr, OpenBible.info) and keeps the strongest for the Threads view.
Writes data/3d/threads.bin: uint16 triples (chapter a, chapter b, links), chapters numbered 0-1188. Run from the repo: python3 tools/threads.py"""
import json,re,struct
from collections import Counter
m=open('meta.js').read(); m=json.loads(m[m.index('{'):m.rindex('}')+1]); B=m['books'][:66]; off={}; n=0
for b in B: off[b[0]]=n; n+=b[3]
C=Counter(); tot=0
for b in B:
    for k,refs in json.load(open(f'data/xr/{b[0]}.json')).items():
        a=off[b[0]]+int(k.split(':')[0])-1
        for r in refs:
            p=r.split('.'); 
            if p[0] not in off: continue
            c=off[p[0]]+int(p[1])-1; tot+=1
            if c!=a: C[(min(a,c),max(a,c))]+=1
top=sorted(C.items(),key=lambda x:(-x[1],x[0]))
keep=[x for x in top if x[0][1]-x[0][0]>1][:5600]
open('data/3d/threads.bin','wb').write(b''.join(struct.pack('<3H',a,b,w) for (a,b),w in keep)); print(n,tot,len(C),keep[-1],keep[:5])
