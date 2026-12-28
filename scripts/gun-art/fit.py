# Fit the parts that the key points did not find: move and size each one until the drawing looks most like the picture.
import json,os,sys,cv2,numpy as np
from multiprocessing import Pool
from collections import defaultdict
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)));from draw import *
G=json.load(open(sys.argv[1]));art=json.load(open('art.json'));T=json.load(open('trees.json'));D=json.load(open('scales.json'));sh=D['shape']
R={};found=defaultdict(set)
for r in D['R']:
    found[r[0]].add(r[1])
    pass
R=art['o']
K=.25;PAD=50;GUESS=set(D['guess'])
def warp(i,s,o,rot,size):
    th=np.radians(rot);u,v=art['sq'].get(i,(1,1));M=np.float32([[s*np.cos(th)*u,-s*np.sin(th)*u,o[0]],[s*np.sin(th)*v,s*np.cos(th)*v,o[1]]]);p=pic(i).astype(np.float32);p[...,:3]*=p[...,3:]/255
    f=s
    if f<.5: # shrink first, so thin parts stay visible
        k=2*f;p=cv2.resize(p,None,fx=k,fy=k,interpolation=cv2.INTER_AREA);M[:,:2]/=k
    return cv2.warpAffine(p,M,size,flags=cv2.INTER_LINEAR)
def over(l,a):return l+a*(1-l[...,3:]/255)
def one(p):
    cv2.setNumThreads(1);out=[];r=R[p];g=G['presets'][p][0];z=art['z'][p]*K
    im=cv2.imread(f'art/{p}-8x.webp',cv2.IMREAD_UNCHANGED);im=cv2.resize(im,None,fx=K,fy=K,interpolation=cv2.INTER_AREA).astype(np.float32);im[...,:3]*=im[...,3:]/255
    H,W=im.shape[0]+2*PAD,im.shape[1]+2*PAD;b=np.zeros((H,W,4),np.float32);b[PAD:-PAD,PAD:-PAD]=im;org=np.array(r)*K+PAD
    L=[[k,i,q*z+org,art['S'][i]*z] for k,i,q in layout(art,g,T[p]) if pic(i) is not None]
    names=[x[1] for x in L];lay=[warp(i,s,o,art['rot'].get(i,0),(W,H)) for _,i,o,s in L]
    todo=[n for n,x in enumerate(L) if x[1] not in found[p] and names.count(x[1])==1 and x[1] not in G['guns']]
    todo.sort(key=lambda n:-float(lay[n][...,3].sum()))
    wt=np.array([1,1,1,2.],np.float32)
    # parts that are not fitted yet stay out of the drawing
    on=[n not in todo for n in range(len(L))]
    def comp(rng):
        a=np.zeros((H,W,4),np.float32)
        for n in rng:
            if on[n]:a=over(lay[n],a)
        return a
    for n in todo:
        lo=comp(range(n));hi=comp(range(n+1,len(L)));_,i,o,s=L[n];rot=art['rot'].get(i,0);ha=hi[...,3:]/255
        c=(np.array(sh[i]['lo'])+np.array(sh[i]['hi']))/2 # upright middle, picture px
        mid=o+c*s;guess=i in GUESS;facs=(.6,.72,.85,1,1.18,1.4,1.65) if guess else (1,)
        R0=max(24,.5*max(np.array(sh[i]['hi'])-np.array(sh[i]['lo']))*s)
        # Only the area that the part can reach.
        half=np.array(sh[i]['hi'])-np.array(sh[i]['lo']);reach=R0+max(half)*s*(.95 if guess else .6)+8
        x0,y0=np.maximum((mid-reach).astype(int),0);x1,y1=np.minimum((mid+reach).astype(int),(W,H))
        if x1-x0<8 or y1-y0<8:on[n]=True;continue
        q=np.array([x0,y0],float);LO,HI,B=lo[y0:y1,x0:x1],hi[y0:y1,x0:x1],b[y0:y1,x0:x1];HA=1-HI[...,3:]/255;size=(int(x1-x0),int(y1-y0))
        base0=float((np.minimum(np.abs(HI+LO*HA-B),90)*wt).sum()/1e4);none=base0
        def cost(s,o):
            l=warp(i,s,o-q,rot,size);a=HI+(l+LO*(1-l[...,3:]/255))*HA;return float((np.minimum(np.abs(a-B),90)*wt).sum()/1e4),l
        h2=(max(size[0]//2,2),max(size[1]//2,2));small=lambda x:cv2.resize(x,h2,interpolation=cv2.INTER_AREA)
        lo2,hi2,b2=small(LO),small(HI),small(B);ha2=1-hi2[...,3:]/255;tiny={}
        def rough(f,m): # half size; the picture of the part is made once for each size and then only moved
            if f not in tiny:
                e=(np.array(sh[i]['hi'])-np.array(sh[i]['lo']))*s*f/2;wh=(int(e[0])+4,int(e[1])+4);tiny[f]=warp(i,s*f/2,np.array(wh)/2-c*s*f/2,rot,wh)
            l=tiny[f];hh,ww=l.shape[:2];x=int(round((m[0]-q[0])/2-ww/2));y=int(round((m[1]-q[1])/2-hh/2))
            X0,Y0,X1,Y1=max(x,0),max(y,0),min(x+ww,h2[0]),min(y+hh,h2[1])
            if X1<=X0 or Y1<=Y0:return 0.
            l=l[Y0-y:Y1-y,X0-x:X1-x];w=(slice(Y0,Y1),slice(X0,X1));u,v,k=hi2[w],lo2[w],ha2[w];t=b2[w]
            new=u+(l+v*(1-l[...,3:]/255))*k;old=u+v*k
            return float(((np.minimum(np.abs(new-t),90)-np.minimum(np.abs(old-t),90))*wt).sum()*4/1e4)
        best=(cost(s,o)[0],s,mid)
        cand=[]
        for f in facs:
            for dx in np.arange(-R0,R0+1,max(5,R0/7)):
                for dy in np.arange(-R0*.7,R0*.7+1,max(5,R0/7)):
                    m=mid+(dx,dy);v=rough(f,m);cand.append((v+.0006*np.hypot(dx,dy),s*f,m))
        cand.sort(key=lambda x:x[0])
        for v0,s1,m1 in cand[:3]:
            cur=(cost(s1,m1-c*s1)[0],s1,m1);st=max(3,R0/10);fs=1.08 if guess else 1
            while st>.4:
                imp=False
                for df,dx,dy in ((1,st,0),(1,-st,0),(1,0,st),(1,0,-st),(fs,0,0),(1/fs,0,0),(fs,st,0),(fs,-st,0),(1/fs,st,0),(1/fs,-st,0)):
                    if not .55<cur[1]*df/s<1.8:continue
                    s2=cur[1]*df;m2=cur[2]+(dx,dy);v=cost(s2,m2-c*s2)[0]
                    if v<cur[0]-1e-4:cur=(v,s2,m2);imp=True
                if not imp:st/=2;fs=1+(fs-1)/2
            if cur[0]<best[0]-1e-4:best=cur
        v,s1,m1=best;gain=none-v;l=warp(i,s1,m1-c*s1,rot,(W,H));vis=float(((l[...,3:]/255)*(1-ha)).sum());area=float((l[...,3]/255).sum())
        rel=gain/max(vis*.03,1e-3)
        good=gain>.3 and vis>30 and rel>.35
        if good:
            lay[n]=l;on[n]=True;o1=(m1-c*s1-PAD)/K
            out.append([p,i,s1/K,0,float(o1[0]),float(o1[1]),0,round(gain,2),round(rel,2),round(vis/max(area,1),2)])
        else:
            on[n]=True
    return out
def named(p):return p,one(p)
if __name__=='__main__':
    ps=list(R)
    import time,os;t0=time.time();rows=[]
    # Saved after each gun, so a stopped run can go on. Delete fit-part.jsonl to start again.
    old=[json.loads(l) for l in open('fit-part.jsonl')] if os.path.exists('fit-part.jsonl') else []
    for p,x in old:rows+=x
    done={p for p,_ in old};ps=[p for p in ps if p not in done];log=open('fit-part.jsonl','a')
    with Pool(8) as q:
        for n,x in enumerate(q.imap_unordered(named,ps)):
            rows+=x[1];log.write(json.dumps(x)+'\n');log.flush()
            if n%40==0:print(n,'of',len(ps),round(time.time()-t0),'s',flush=True)
    json.dump(rows,open('fitted.json','w'));print('fitted',len(rows),'parts',len({r[1] for r in rows}))
