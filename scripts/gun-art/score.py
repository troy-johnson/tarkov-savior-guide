# Compares each drawing with the factory picture. Usage: score.py gun-parts.json
import json,os,sys,cv2,numpy as np
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)));from draw import *
G=json.load(open(sys.argv[1]));art=json.load(open('art.json'));T=json.load(open('trees.json'));R={}
R=art['o']
rows=[]
def pair(p,k=.25):
    im=cv2.imread(f'art/{p}-8x.webp',cv2.IMREAD_UNCHANGED);im=cv2.resize(im,None,fx=k,fy=k,interpolation=cv2.INTER_AREA);r=R[p];g=G['presets'][p][0]
    pad=60;a=draw(art,g,T[p],art['z'][p]*k,np.array(r)*k+pad,(im.shape[1]+2*pad,im.shape[0]+2*pad));b=np.zeros_like(a);b[pad:-pad,pad:-pad]=im;return a,b
for p in R:
    a,b=pair(p);x,y=a[...,3]>100,b[...,3]>100;rows.append(((x&y).sum()/(x|y).sum(),p))
v=np.array([r[0] for r in rows]);print('guns drawn',len(v),'outline overlap: median %.3f, worst tenth %.3f, under 0.7: %d'%(np.median(v),np.percentile(v,10),(v<.7).sum()))
rows.sort();pick=['5af08cf886f774223c269184']+[rows[int(len(rows)*q)][1] for q in (.02,.1,.25,.5,.9)]
def flat(a,pre):c=a[...,:3] if pre else a[...,:3]*(a[...,3:]/255);return np.clip(c*1.5+110*(1-a[...,3:]/255),0,255).astype(np.uint8)
sheet=[]
for p in pick:
    a,b=pair(p);h=np.hstack([cv2.resize(flat(b,0),(760,int(b.shape[0]*760/b.shape[1]))),cv2.resize(flat(a,1),(760,int(b.shape[0]*760/b.shape[1])))]);cv2.putText(h,G['presets'][p][1][:60]+' %.2f'%dict((q,s) for s,q in rows)[p],(8,18),0,.5,(255,255,255),1);sheet.append(h)
cv2.imwrite('score.png',np.vstack(sheet))
