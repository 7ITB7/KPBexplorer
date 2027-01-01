"""Bakes the word matches behind Glass verses (data/gl/<BOOK>.json).
Learns from the whole Bible which Greek and Latin words answer which Hebrew (or Greek) words, by counting alone: a word-alignment
model (IBM Model 1 with a position prior, both directions). No dictionary is used, so the matches are leads, not verdicts.
Run: python3 tools/glass.py"""
import json,os,re,sys,unicodedata as U,difflib
import numpy as np
D=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','data'); L=lambda p:json.load(open(f'{D}/{p}'))
OT='GEN EXO LEV NUM DEU JOS JDG RUT 1SA 2SA 1KI 2KI 1CH 2CH EZR NEH EST JOB PSA PRO ECC SNG ISA JER LAM EZK DAN HOS JOL AMO OBA JON MIC NAM HAB ZEP HAG ZEC MAL'.split()
NT='MAT MRK LUK JHN ACT ROM 1CO 2CO GAL EPH PHP COL 1TH 2TH 1TI 2TI TIT PHM HEB JAS 1PE 2PE 1JN 2JN 3JN JUD REV'.split()
LXXB={'DAN':'DAG','EST':'ESG'}   # books the Greek file set names differently
HM=L('hebmap.json')
def strip(s): return ''.join(c for c in U.normalize('NFD',s) if not U.combining(c))
toks=lambda s:[w for w in re.split(r'\s+',s) if re.search(r'[^\W\d_]',w)]
GF=set('ουδε ουτε μηδε μητε ειναι εισι ητε ησθα ο η το οι αι τα του τησ των τω τη τοισ ταισ τον την τουσ τασ και δε γαρ τε εν εισ εκ εξ επι επ εφ απο απ αφ προσ κατα κατ καθ μετα μετ μεθ δια δι υπερ υπο υπ υφ περι παρα παρ προ συν ουν μεν αν ωσ οτι οσ ον ην     αυτοσ αυτη αυτο αυτου αυτησ αυτων αυτω αυτοισ αυταισ αυτον αυτην αυτουσ αυτασ μου μοι με εγω εμου εμοι εμε συ σου σοι σε ημων ημιν ημασ ημεισ υμων υμιν υμασ υμεισ εστιν εστι εισιν ειμι ην ησαν εσται ει ινα αλλα αλλ η    ουτοσ τουτο ταυτα τουτου τουτω τουτον αυται ουτοι τουτων ταυτην ταυτησ ταυτη α ω ων οισ ουσ ησ η αισ εωσ ιδου τισ τι τινα εκει αυτοι αυται εαυτου εαυτων αμα ουτωσ ουτω               οσα οσοι δη εαν γε εμοσ οταν οτε εαυτω εαυτον διοτι διο καθωσ'.split())
LF=set('quando cum iuxta adversus adversum adversum apud inter per nec neque cumque essent esset sint et in ad de ex e a ab cum per pro super sub ut que qui quae quod quem quam cui cuius cuius quibus quorum quos quas quo qua is ea id eius ei eum eam eo eos eas eorum eis earum hic haec hoc huius huic hunc hanc his hi hos has horum ille illa illud illius illi illum illam illo illos illis illorum ipse ipsa ipsum ipsius ipsi ipsos se sibi suus sua suum sui suo suam suis suos suas suorum ego mei mihi me meus mea meum meo meam meis meos meas tu tui tibi te tuus tua tuum tuo tuam tuis tuos tuas nos nobis noster nostra nostrum nostri vos vobis vester vestra vestrum vestri est sunt erat erant erit erunt esse sit sint fuit fuerit autem enim vero ergo igitur itaque quoque etiam sed si sicut usque quia quoniam quid quis atque ac an apud ante post contra inter sic ita tamen ecce ibi unde nisi aut vel dum donec quasi propter secundum coram'.split())
HF={'0853','5921','0413','3588','0834','2088','2063','0428','1931','1932','1992','0589','0595','0859','5973','0854','4480','5704','0518','1571','2005','2009','3651','0176','1157','1961','0227','0227','4100','4310','6258','8033','9999','3644','3644','3487','4481','5922','1768','1836','5705','0168','2004','0576','7945','6435'}
def gk(w): w=re.sub(r'[^\w]|ʼ','',strip(w).lower().replace('ς','σ')); return w
def la(w): w=re.sub(r'[^a-z]','',strip(w).lower().replace('æ','ae').replace('œ','oe').replace('j','i')); return w
def stem(w,n): return w if len(w)<=n else w[:n] if len(w)<8 else w[:n+1]
gs=lambda w:stem(gk(w),5); ls=lambda w:stem(la(w),4)
def mapref(tr,b,c,v,heb):
    hc,hv=HM.get(b,{}).get(f'{c}:{v}',(c,v)); 
    if heb and b!='PSA': return hc,hv
    if b!='PSA': return c,v
    if hc==10: hc,hv=9,hv+21
    elif 10<hc<114: hc-=1
    elif hc==114: hc=113
    elif hc==115: hc,hv=113,hv+8
    elif hc==116: hc,hv=(115,hv-9) if hv>9 else (114,hv)
    elif 116<hc<147: hc-=1
    elif hc==147: hc,hv=(147,hv-11) if hv>11 else (146,hv)
    return hc,hv
def load():
    S=[]   # verses: base tokens, refs; only words that stand in the app's own Hebrew (WLC) or Greek (TR) text are kept
    hc=lambda w:re.sub(r'[^א-ת]','',strip(w)).translate(str.maketrans('ךםןףץ','כמנפצ'))
    for b in OT+NT:
        il=L(f'il/{b}.json'); ref=L(f't/{"WLC" if b in OT else "TR"}/{b}.json')
        for c,ch in enumerate(il,1):
            for v,ws in enumerate(ch,1):
                if not ws: continue
                ot=b in OT; r=mapref('WLC',b,c,v,True) if ot and b!='PSA' else HM.get(b,{}).get(f'{c}:{v}',(c,v)); T=ref[r[0]-1] if r[0]<=len(ref) else []; t=T[r[1]-1] if r[1]<=len(T) else ''; n=hc if ot else gk
                A=[n(w[0]) for w in ws]; B=[n(x) for x in (re.split(r'[\s־]+',t) if ot else t.split())]; B=[x for x in B if x]; keep=set()
                for m in difflib.SequenceMatcher(None,A,B,False).get_opcodes():
                    if m[0]=='equal' or (m[0]=='replace' and (not ot or m[2]-m[1]==m[4]-m[3])): keep|=set(range(m[1],m[2]))
                if len(keep)<.5*len(ws): keep=set(range(len(ws)))
                S.append((b,c,v,[w+[i] for i,w in enumerate(ws) if i in keep],len(ws)))
    return S
class Model:
    def __init__(s,pairs,it=6):
        """pairs: list of (base ids, other ids)"""
        s.pairs=pairs; A=[];B=[];P=[];TB=[];TA=[]; tb=ta=0
        for a,o in pairs:
            n,m=len(a),len(o)
            if not n or not m or n*m>12000: continue
            a=np.append(a,0); I=np.tile(np.arange(n+1),m); J=np.repeat(np.arange(m),n+1); A.append(a[I]); B.append(np.asarray(o)[J])
            d=np.abs((I+.5)/n-(J+.5)/m); pr=np.exp(-4.5*d); pr[I==n]=.12; P.append(pr); TB.append(J+tb); TA.append(np.where(I==n,-1,I+ta)); tb+=m; ta+=n
        A,B,P,TB,TA=map(np.concatenate,(A,B,P,TB,TA)); s.nb=int(B.max())+1; key=A.astype(np.int64)*s.nb+B; s.keys,inv=np.unique(key,return_inverse=True)
        ka,kb=s.keys//s.nb,s.keys%s.nb; t=np.ones(len(s.keys)); r=np.ones(len(s.keys)); mask=TA>=0
        for _ in range(it):
            p=t[inv]*P; p/=np.bincount(TB,p,minlength=tb)[TB]; c=np.bincount(inv,p); 
            q=r[inv]*P*mask; z=np.bincount(TA[mask],q[mask],minlength=ta)+1e-12; q[mask]/=(z[TA[mask]]*1.0); q[~mask]=0; e=np.bincount(inv,q)
            t=(c+.0)/(np.bincount(ka,c)[ka]+.5); r=(e+.0)/(np.bincount(kb,e)[kb]+.5)
        s.t,s.r=t,r
    def tab(s,a,o):
        """two tables (n x m): chance that base word a is rendered by o, and the reverse"""
        k=np.asarray(a,dtype=np.int64)[:,None]*s.nb+np.asarray(o)[None,:]; i=np.searchsorted(s.keys,k); i[i>=len(s.keys)]=0; ok=s.keys[i]==k; return np.where(ok,s.t[i],0),np.where(ok,s.r[i],0)
def ids(voc,ws): return np.array([voc.setdefault(w,len(voc)+1) for w in ws],dtype=np.int64)
def main():
    V=load(); hv,gv,lv={}, {}, {}; cache={}
    def book(tr,b):
        if (tr,b) not in cache:
            p=f'{D}/t/{tr}/{LXXB.get(b,b) if tr=="LXX" else b}.json'; cache[tr,b]=json.load(open(p)) if os.path.exists(p) else None
        return cache[tr,b]
    def get(tr,b,c,v):
        d=book(tr,b)
        if not d or c<1 or c>len(d) or v<1 or v>len(d[c-1]): return None
        return d[c-1][v-1]
    H=[ids(hv,[(w[3] or 'x')[:5] if w[3] else gk(w[0]) for w in ws]) for b,c,v,ws,_ in V]
    def train(tr,norm,voc,heb,books):
        """train, move verses whose numbering differs, train again"""
        idx=[i for i,x in enumerate(V) if x[0] in books and book(tr,x[0])]; R={i:mapref(tr,*V[i][:3],heb) for i in idx}; T={}
        def tk(b,r):
            k=(b,)+r
            if k not in T: s=get(tr,b,*r); T[k]=ids(voc,[norm(w) for w in toks(s)]) if s else np.zeros(0,dtype=np.int64)
            return T[k]
        m=Model([(H[i],tk(V[i][0],R[i])) for i in idx],4)
        def score(i,r):
            o=tk(V[i][0],r)
            if not len(o): return -9
            t,_=m.tab(H[i],o); u=t.max(0)+1e-4; w=t.max(1)+1e-4; return float(np.log(u).mean()+np.log(w).mean())
        moved=0
        for b in books:
            d=book(tr,b)
            if not d: continue
            allr=[(c+1,v+1) for c in range(len(d)) for v in range(len(d[c]))]; pos={r:k for k,r in enumerate(allr)}; bi=[i for i in idx if V[i][0]==b]; last=0
            for i in bi:
                r=R[i]; s0=score(i,r); k=pos.get(r); near=[allr[j] for j in range(max(0,k-3),min(len(allr),k+4))] if k is not None else allr[max(0,last-4):last+6]
                best=max(near,key=lambda q:score(i,q)) if near else r; sb=score(i,best)
                if sb<-6.5 and b in('JER','EXO','PRO','1KI','1SA','EZK','ECC','JOB','NUM','PSA','NEH','JOS'): # text moved elsewhere in the book
                    cand=[q for q in allr if abs(len(tk(b,q))-len(H[i])*1.5)<len(H[i])*1.2+4]
                    if cand: 
                        q=max(cand,key=lambda q:score(i,q)); sq=score(i,q)
                        if sq>sb+1.2: best,sb=q,sq
                if sb>s0+.5: R[i]=best; moved+=1
                if sb<-8.2 and tr=='LXX': R[i]=None
                if R[i] in pos: last=pos[R[i]]
        print(tr,'moved',moved,'none',sum(r is None for r in R.values()),flush=True)
        idx=[i for i in idx if R[i]]; m=Model([(H[i],tk(V[i][0],R[i])) for i in idx],7); return m,{i:(R[i],tk(V[i][0],R[i])) for i in idx}
    ot,nt=[set(x) for x in (OT,NT)]
    M={}; M['g']=train('LXX',gs,gv,True,OT); M['l']=train('VUL',ls,lv,False,OT); M['n']=train('VUL',ls,lv,False,NT)
    # links
    lk={k:{} for k in M}; cnt={k:({},{},{}) for k in M}
    for k,(m,X) in M.items():
        for i,(r,o) in X.items():
            n,mm=len(H[i]),len(o)
            if not mm: continue
            t,rv=m.tab(H[i],o); I=(np.arange(n)+.5)/n; J=(np.arange(mm)+.5)/mm; pr=np.exp(-3.5*np.abs(I[:,None]-J[None,:])); s=np.sqrt(t*rv)*pr; j1=s.argmax(0); best=s.max(0); a=np.where(best>.035,j1,-1); lk[k][i]=(a,best,s)
            A,B,C=cnt[k]
            for j,x in enumerate(a):
                if x>=0: h=int(H[i][x]); g=int(o[j]); A[h]=A.get(h,0)+1; B[g]=B.get(g,0)+1; C[h,g]=C.get((h,g),0)+1
    import pickle; pickle.dump((V,H,hv,gv,lv,{k:x[1] for k,x in M.items()},lk,cnt),open('/home/claude/gl/m.pkl','wb')); print('ok')

PRO=re.compile(r'^(and |but |<[^>]*> ?|\[[^\]]*\] ?|to|in|from|for|with|on|upon|against|by|of|at|is|was|like|than|over|before|after|because of| )+(me|you|him|her|us|them|it)$|^(and )?(I|he|she|they|we|you|it|<it>|is it|is he)( myself| himself)?[!?.,]*$')
def cons(w): return re.sub(r'[^א-ת]','',strip(w)).translate(str.maketrans('ךםןףץ','כמנפצ'))
def tidy(g):
    g=re.sub(r'^((in|to|of|from|with|by|on|for|the|a|an|as|that|when|which|who) )+(?=\w)','',g); return re.sub(r'(?<=\w)( (of|my|his|her|your|their|our|its|them|me|him|us|you))+$','',g)
def bake():
    import pickle,collections as C
    V,H,hv,gv,lv,X,lk,cnt=pickle.load(open('/home/claude/gl/m.pkl','rb')); books=C.defaultdict(lambda:{'v':{},'g':{}}); gl={k:C.defaultdict(C.Counter) for k in X}; fm={k:C.defaultdict(C.Counter) for k in X}; TC={}
    nf={'g':gk,'l':la,'n':la}
    def tx(k,b,r):
        tr='LXX' if k=='g' else 'VUL'
        if (tr,b) not in TC: TC[tr,b]=L(f't/{tr}/{LXXB.get(b,b) if tr=="LXX" else b}.json')
        return toks(TC[tr,b][r[0]-1][r[1]-1])
    clean=lambda g:tidy(re.sub(r'\s+',' ',re.sub(r'\b(and|then)\b|[\[\]<>!?.,;·]','',re.sub(r'<[^>]*>|\[[^\]]*\]','',g))).strip())
    for k in X:
        for i,(a,s,_) in lk[k].items():
            TT=tx(k,V[i][0],X[k][i][0])
            for j,x in enumerate(a):
                if x>=0 and s[j]>.12: g0=clean(V[i][3][x][2]); fm[k][nf[k](TT[j])][g0]+=1; gl[k][int(X[k][i][1][j])][clean(V[i][3][x][2])]+=1
    def top(k,g,w0):
        c=fm[k].get(w0)
        if c and sum(c.values())>1: return c.most_common(1)[0][0]
        if len(w0)<7: return ''
        c=gl[k].get(g); 
        if not c or sum(c.values())<2: return ''
        w,n=c.most_common(1)[0]; return w
    light={'g':GF,'l':LF,'n':LF}; norm={'g':gk,'l':la,'n':la}; rank=[]; C0=lambda i:chr(35+i); SP={}
    for i,(b,c,v,ws,nw) in enumerate(V):
        ot=b in OT; n=len(ws); hl=[((w[3] or '')[1:5] in HF) if ot else gk(w[0]) in GF for w in ws]; real=[w[-1] for w in ws]
        if ot: hl=[x or bool(PRO.match(re.sub(r'[<>\[\]!?.,]','',w[2]).strip())) for x,w in zip(hl,ws)]
        if all(hl): hl=[False]*n
        hs=['x']*nw
        for q,w in enumerate(real): hs[w]='l' if hl[q] else '0'
        rec=[''.join(hs)]; sc=[]; nc=sum(not x for x in hl)
        if b in OT[:5]:
            if b not in SP: SP[b]=L(f't/SP/{b}.json')
            r=mapref('SP',b,c,v,True); d=SP[b]; t=d[r[0]-1][r[1]-1] if r[0]<=len(d) and r[1]<=len(d[r[0]-1]) else ''; T=toks(t); A=[cons(w[0]) for w in ws]; 
            # the Hebrew file splits at the hyphen; the Samaritan file splits at spaces, which comes to the same words
            B=[cons(x) for x in T]; out=['!2']*len(B); bare=lambda x:re.sub('[ויהא]','',x); used=set()
            for op,a0,a1,b0,b1 in difflib.SequenceMatcher(None,A,B,False).get_opcodes():
                if op=='equal':
                    for z in range(a1-a0): out[b0+z]=C0(real[a0+z])+'0'; used.add(a0+z)
                elif op=='replace':
                    free=list(range(a0,a1)); todo=[]
                    for q in range(b0,b1):
                        m=next((p for p in free if bare(A[p])==bare(B[q])),None)
                        if m is not None: free=[p for p in free if p>m]; out[q]=C0(real[m])+'3'; used.add(m)
                        else: todo.append(q)
                    for q in todo:
                        fr=[p for p in range(a0,a1) if p not in used and difflib.SequenceMatcher(None,A[p],B[q]).ratio()>=(.5 if (a1-a0)==(b1-b0) else .6)]
                        if fr: m=fr[0]; out[q]=C0(real[m])+'1'; used.add(m)
            miss=sum(1 for q in range(n) if q not in used); rec+=[list(r),''.join(out)]; sc.append(sum({'2':1,'1':.7,'3':0,'0':0}[x[1]] for x in out)+miss if B else 0)
        else: rec+=[0,'']; sc.append(0)
        for k in (('g','l') if ot else ('n',)):
            if i not in lk[k]: rec+=[0,'']; sc.append(0); continue
            r,o=X[k][i]; a,s,_=lk[k][i]; a=list(a); tr='LXX' if k=='g' else 'VUL'; d=json.load(open(f'{D}/t/{tr}/{LXXB.get(b,b) if tr=="LXX" else b}.json')) if (tr,b) not in SP else SP[tr,b]; SP[tr,b]=d
            T=toks(d[r[0]-1][r[1]-1]); m=len(T); lt=[norm[k](w) in light[k] for w in T]
            if all(lt): lt=[False]*m
            A,B,CC=cnt[k]; cls=['0']*m
            for j in range(m):
                if lt[j]: a[j]=-1; cls[j]='l'; continue
                if a[j]>=0 and hl[a[j]] and s[j]<.3: a[j]=-1
                if a[j]>=0:
                    h,g=int(H[i][a[j]]),int(o[j]); x=CC.get((h,g),0)
                    if x/A[h]<.02 and x/B[g]<.05 and A[h]>=12: cls[j]='1'
                else: cls[j]='2'
            used={x for x in a if x>=0}; free=[q for q in range(n) if not hl[q] and q not in used]; cand=[]
            lk2=[(j,a[j]) for j in range(m) if a[j]>=0]
            for j in range(m):
                if cls[j]!='2': continue
                L0=[x for x in lk2 if x[0]<j][-1:] or [(-1,-1)]; R0=[x for x in lk2 if x[0]>j][:1] or [(m,n)]; lo,hi=sorted((L0[0][1],R0[0][1])); mid=L0[0][1]+(R0[0][1]-L0[0][1])*(j-L0[0][0])/max(1,R0[0][0]-L0[0][0])
                for q in free:
                    if lo-1<=q<=hi+1: cand.append((abs(q-mid)+(0 if lo<q<hi else 1.5),j,q))
            dj,dq=set(),set()
            for w,j,q in sorted(cand):
                if j in dj or q in dq or w>4: continue
                dj.add(j); dq.add(q); a[j]=q; cls[j]='1'
            for j in range(m):
                if cls[j] in '12':
                    g=top(k,int(o[j]),norm[k](T[j])); 
                    if g: books[b]['g'][('G' if k=='g' else 'L')+norm[k](T[j])]=g
            un={x for x in a if x>=0}; rep={q for q in range(n) if not hl[q] and q not in un and any(H[i][q]==H[i][z] and abs(q-z)<6 for z in un)}
            rec+=[list(r),''.join((C0(real[a[j]]) if a[j]>=0 else '!')+cls[j] for j in range(m))]; ms=sum(1 for q in range(n) if not hl[q] and q not in un and q not in rep); sc.append(cls.count('2')+.6*cls.count('1')+ms)
        rec.append([round(x,1) for x in sc]); books[b]['v'][f'{c}:{v}']=rec; rank.append((b,c,v,sc,nc))
    os.makedirs(D+'/gl',exist_ok=True); tot=0
    for b,x in books.items(): p=f'{D}/gl/{b}.json'; json.dump(x,open(p,'w'),ensure_ascii=False,separators=(',',':')); tot+=os.path.getsize(p)
    print('books',len(books),'bytes',tot)
if __name__=='__main__': main(); bake()
