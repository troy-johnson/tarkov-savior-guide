# For each factory gun: find each of its parts in the finished picture. Writes [preset, part, scale, rot, tx, ty, inliers, matches].
import sys,json,os,cv2,numpy as np
from multiprocessing import Pool
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
G=json.load(open(sys.argv[1]));C='art'
sift=cv2.SIFT_create(8000,contrastThreshold=.008)
def load(i,s):
    p=f'{C}/{i}-{s}.webp'
    return cv2.imread(p,cv2.IMREAD_UNCHANGED) if os.path.exists(p) else None
def gray(im):
    a=im[...,3:].astype(float)/255;g=cv2.cvtColor((im[...,:3]*a+60*(1-a)).astype(np.uint8),cv2.COLOR_BGR2GRAY)
    return cv2.createCLAHE(3,(8,8)).apply(np.clip(g.astype(float)*1.6,0,255).astype(np.uint8))
def feats(im):return sift.detectAndCompute(gray(im),(im[...,3]>40).astype(np.uint8)*255)
cache={}
def part(i):
    if i not in cache:
        im=load(i,'512');cache[i]=None if im is None or im.ndim<3 or im.shape[2]<4 else feats(im)
    return cache[i]
def one(P):
    cv2.setNumThreads(1)
    im=load(P,'8x')
    if im is None or im.shape[2]<4:return []
    kp,dp=feats(im)
    if dp is None:return []
    out=[]
    for i in dict.fromkeys([G['presets'][P][0]]+[x[0] for x in G['presets'][P][2]]):
        f=part(i)
        if not f or f[1] is None or len(f[0])<4:continue
        m=[a for a,b in cv2.BFMatcher().knnMatch(f[1],dp,k=2) if a.distance<.82*b.distance]
        if len(m)<3:continue
        A=np.float32([f[0][a.queryIdx].pt for a in m]);B=np.float32([kp[a.trainIdx].pt for a in m])
        # Same pose as in the gun: size and offset only. The size ratio of the key points votes, then the offset.
        r=np.array([kp[a.trainIdx].size/f[0][a.queryIdx].size for a in m]);da=np.array([(kp[a.trainIdx].angle-f[0][a.queryIdx].angle+180)%360-180 for a in m])
        n=len(m);ok=np.where(np.abs(da)<12)[0]
        if len(ok)<3:continue
        rng=np.random.default_rng(1);a=rng.choice(ok,4000);b=rng.choice(ok,4000)
        d=A[a]-A[b];e=B[a]-B[b];L=np.hypot(d[:,0],d[:,1]);E=np.hypot(e[:,0],e[:,1]);good=(L>25)&(E>5)
        s=E/np.maximum(L,1);dot=(d*e).sum(1);cr=d[:,0]*e[:,1]-d[:,1]*e[:,0]
        good&=(s>.1)&(s<5)&(dot>0)&(np.abs(cr)<.06*L*E)&(r[a]/np.maximum(s,.01)<1.7)&(r[a]/np.maximum(s,.01)>.6)
        a,s=a[good],s[good]
        if not len(a):continue
        t=B[a]-s[:,None]*A[a]
        D=A[None]*s[:,None,None]+t[:,None]-B[None];I=np.hypot(D[...,0],D[...,1])<np.maximum(4,6*s)[:,None]
        c=I.sum(1);q=int(c.argmax());inl=I[q]
        k=len({(int(x),int(y)) for x,y in A[inl]});best=(k,(s[q],t[q],inl))
        if best[0]>=4:
            s,t,inl=best[1];x,y=A[inl],B[inl];mx,my=x.mean(0),y.mean(0)
            s=float(((x-mx)*(y-my)).sum()/((x-mx)**2).sum());t=my-s*mx
            out.append([P,i,round(s,4),0,round(float(t[0]),1),round(float(t[1]),1),best[0],n])
    return out
if __name__=='__main__':
    with Pool(10) as p:rows=[r for x in p.imap_unordered(one,list(G['presets'])) for r in x]
    json.dump(rows,open('found.json','w'))
    ids={r[1] for r in rows if r[6]>=6};print(len(rows),'found; parts with 6+ matches',len(ids),'guns',sum(i in G['guns'] for i in ids),'/',len(G['guns']))
