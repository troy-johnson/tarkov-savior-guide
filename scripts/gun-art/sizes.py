# Solves one size for each part, from all factory guns together. Usage: sizes.py gun-parts.json
import json,sys,re,os,cv2,numpy as np
from collections import defaultdict,Counter
from scipy.sparse import lil_matrix,csr_matrix
from scipy.sparse.linalg import lsqr
G=json.load(open(sys.argv[1]));R=json.load(open('found.json'));T=json.load(open('trees.json'))
I=json.load(open('items.json'))['data'];C=I['itemCategories'];I=I['items']
cat=lambda i:C[I[i]['categories'][0]]['normalizedName'] if i in I and I[i]['categories'][0] in C else '?'
W=lambda i:(I[i]['width'],I[i]['height']) if i in I else (1,1)
R=[r for r in R if r[6]>=6]
base=lambda s:re.sub(r'(_?\d+)+$','',s)
# Handles that slide in from the back of the receiver, in a T shape.
THANDLE=re.compile(r'^(AR-15|AR-10|MPX|MCX|MCX-SPEAR|Mk47|HK417|NL545)\b.*charging handle',re.I)
thandle=lambda i:i in G['parts'] and cat(i)=='charging-handle' and bool(THANDLE.search(G['parts'][i]['f'])) and 'side charging' not in G['parts'][i]['f']
# Kinds whose real size we know better than a picture fit does.
def real(i):
    n=G['parts'][i]['f'].lower();k=cat(i)
    if 'carry handle' in n:return 6.8
    if 'magazine cap' in n:return 1.2
    if thandle(i):return 7. if 'latch' not in n or 'extended' in n else 3.
    if k=='charging-handle' and re.search('mp5|g3 |scar|benelli|p90|mp9|aug|type 20',n) and 'lever' not in n:return 2.3
    if re.search('buffer tube|receiver extension',n) and not re.search('adapter|pistol grip',n):return 7.3
    if k=='gas-block' and re.search(r'^ar-1|low profile gas block',n) and 'sight' not in n:return 1.7 if re.search('rail|picatinny|system-6',n) else 1.25
def inches(i):
    n=(G['parts'].get(i) or {}).get('f','');m=re.search(r'([\d.]+)\s*(?:inch|")',n)
    if m:return float(m[1])
    m=re.search(r'(\d{3})\s*mm',n)
    if m:return int(m[1])/25.4
    m=re.search(r'([\d.]+) ?cm',n);return float(m[1])/2.54 if m else None
# Small parts inside a pistol: the longer side.
def small(i):
    n=G['parts'][i]['f'].lower()
    return 1.1 if n.endswith('hammer') else 1.1 if n.endswith('trigger') else 2.2 if re.search('slide (stop|lock)$',n) else None
# --- silhouettes and tilt
# The game shows large parts from the side. It shows small ones (rails, sight mounts, pads) from above at about 45 degrees.
def tilt(im,cov,i):
    if thandle(i):return 48.,(1.,.35)
    k=cat(i);name=G['parts'][i]['f'].lower();w,v=np.linalg.eigh(cov);ang=(np.degrees(np.arctan2(v[1,1],v[0,1]))+90)%180-90;long=(w[1]/max(w[0],1e-6))**.5
    if k=='stock' and re.search(r'butt ?pad|recoil pad|stock extension|pad$',name) and 20<abs(ang)<80:return (90-ang if ang>0 else -90-ang),(.5,1.)
    if re.search('trigger|hammer|catch',name):return 0.,(1.,1.)
    thin=(1.,.5) if k in ('mount','auxiliary-mod') and 'eyecup' not in name else (1.,1.)
    if -65<ang<-20 and long>(2.6 if k in ('stock','magazine','receiver','pistol-grip') else 1.7):return -ang,thin
    if k in ('mount','auxiliary-mod','foregrip','ironsight','reflex-sight','compact-reflex-sight','charging-handle','gas-block','flashhider','comb-muzzle-device','muzzle-device'):
        g=cv2.GaussianBlur((im[...,:3].mean(2)*(im[...,3]/255)).astype(np.float32),(0,0),2);gx,gy=cv2.Sobel(g,5,1,0),cv2.Sobel(g,5,0,1);m=np.hypot(gx,gy);e=(np.degrees(np.arctan2(gy,gx))+180)%180-90 # direction of the edge, -90 to 90
        h=np.array([m[np.abs((e-a+90)%180-90)<5].sum() for a in range(-90,90)]);side=np.r_[-62:-24,25:63] if k=='ironsight' else np.arange(-62,-24);q=side[np.argmax(h[side+90])]
        if h[q+90]>1.15*max(h[90],h[0]):return -float(q),thin
    return 0.,(1.,1.)
shape={}
def shapeof(i):
    if i in shape:return shape[i]
    im=cv2.imread(f'art/{i}-512.webp',cv2.IMREAD_UNCHANGED)
    if im is None or im.shape[2]<4:shape[i]=None;return None
    ys,xs=np.nonzero(im[...,3]>60)
    if len(xs)<20:shape[i]=None;return None
    p=np.stack([xs,ys],1).astype(float);rot,sq=(0.,(1.,1.)) if i in seen or i not in G['parts'] else tilt(im,np.cov((p-p.mean(0)).T),i)
    th=np.radians(rot);M=np.array([[np.cos(th)*sq[0],-np.sin(th)*sq[0]],[np.sin(th)*sq[1],np.cos(th)*sq[1]]]);q=p@M.T
    shape[i]=dict(rot=rot,sq=sq,lo=q.min(0),hi=q.max(0),w=im.shape[1],h=im.shape[0]);return shape[i]
seen={r[1] for r in R}
# --- scales
P=sorted({r[0] for r in R});Q=sorted({r[1] for r in R});pi={p:n for n,p in enumerate(P)};qi={q:n+len(P) for n,q in enumerate(Q)}
keep=np.ones(len(R),bool)
for it in range(4):
    rows=[r for r,k in zip(R,keep) if k];M=lil_matrix((len(rows)+1,len(P)+len(Q)));y=np.zeros(len(rows)+1)
    for n,r in enumerate(rows):M[n,pi[r[0]]]=1;M[n,qi[r[1]]]=1;y[n]=np.log(r[2])
    M[len(rows),qi['5447a9cd4bdc2dbd208b4567']]=1
    x=lsqr(csr_matrix(M),y,damp=1e-4,iter_lim=5000)[0]
    res=np.array([np.log(r[2])-x[pi[r[0]]]-x[qi[r[1]]] for r in R]);keep=np.abs(res)<(.2,.1,.05,.05)[it]
print('scale: kept',keep.sum(),'of',len(R),'median error %.2f%%'%(100*np.median(np.abs(res[keep]))))
R=[r for r,k in zip(R,keep) if k];z={p:np.exp(x[pi[p]]) for p in P};S={q:float(np.exp(x[qi[q]])) for q in {r[1] for r in R}};seen=set(S);shape.clear()
# Guns that share no part with the others form groups, and each group has its own scale. Set it from the barrels
# with a known length, or else from the real length of the gun as the picture shows it (inches, folded, no barrel parts).
LENGTH={'SR-2M':14.4,'MP9':11.9,'USP .45':7.6,'CR 50DS':9.5,'Vector 9x19':16.,'PM':6.35,'APS':8.9,'M9A3':8.5,'FN 5-7':8.2,'PB':6.7,'TT':7.7,'TT Gold':7.7,'SR-1MP':7.9,
 'M1911A1':7.6,'M45A1':7.6,'PL-15':8.1,'Glock 19X':7.4,'MP-443 Grach':7.8,'Blicky':6.3,'Desert Eagle Mk XIX':10.6,'MP5K-N':9.2}
group={}
def top(i):
    group.setdefault(i,i)
    while group[i]!=i:i=group[i]
    return i
for r in R:group[top('p '+r[0])]=top(r[1])
size=lambda i:float((shapeof(i)['hi']-shapeof(i)['lo'])[0])
isbar=lambda i:i in G['parts'] and cat(i)=='barrel' and inches(i) and shapeof(i)
members=defaultdict(list)
for q in S:members[top(q)].append(q)
main=top('5447a9cd4bdc2dbd208b4567');unit=float(np.median([size(i)*S[i]/inches(i) for i in members[main] if isbar(i)]))
for g,m in members.items():
    if g==main:continue
    k=[inches(i)*unit/(size(i)*S[i]) for i in m if isbar(i)] or [LENGTH[G['guns'][i]['n']]*unit/(size(i)*S[i]) for i in m if i in G['guns'] and G['guns'][i]['n'] in LENGTH and shapeof(i)]
    names=[G['guns'][i]['n'] for i in m if i in G['guns']]
    if not k:print('scale not known for',names);continue
    k=float(np.median(k));print('scale of',names[:3],'%.2f'%k)
    for i in m:S[i]*=k
    for p in P:
        if top('p '+p)==g:z[p]/=k
# --- sizes for the parts that no factory gun shows
# Parts that fit.py fitted by comparing the drawing with the picture.
extra=[];fit=defaultdict(list)
if os.path.exists('fitted.json'):
    for r in json.load(open('fitted.json')):
        if r[0] in z and r[8]>=(.4 if cat(r[1]) in ('stock','barrel','handguard','receiver','magazine','silencer') else .7) and r[9]>=.04 and not(r[1] in G['parts'] and (real(r[1]) or small(r[1]))):fit[r[1]].append((r[2]/z[r[0]],r))
    for i,v in fit.items():
        if i not in S:S[i]=float(np.exp(np.median([np.log(x) for x,_ in v])))
        extra+=[r for x,r in v if abs(np.log(x/S[i]))<.12]
    print('fitted parts',len(fit),'links used',len(extra),'of',sum(map(len,fit.values())))
measured=set(S)
k=[(size(i)*S[i]/inches(i)) for i in measured if i in G['parts'] and cat(i)=='barrel' and inches(i) and shapeof(i)]
perinch=float(np.median(k));print('barrels',len(k),'units per inch %.1f, spread %.0f%%'%(perinch,100*np.std(np.log(k))))
grp=defaultdict(list)
# Tubes (muzzle parts, gas blocks) agree best on their thickness; other parts on the width of the picture.
TUBE={'flashhider','comb-muzzle-device','silencer','gas-block','muzzle-device'}
def dim(i):
    s=shapeof(i);return float(min(s['hi']-s['lo'])) if cat(i) in TUBE else float(s['w'])
for i in measured:
    if i in G['parts'] and shapeof(i):
        for key in ((cat(i),W(i)),(cat(i),),(W(i),)):grp[key].append(np.log(S[i]*dim(i)))
hosts=defaultdict(set)
for own in (G['guns'],G['parts']):
    for h,g in own.items():
        for x in g.get('s',[]):
            for n in G['lists'][x[1]]:hosts[G['ids'][n]].add(h)
guess=set();THICK={'flashhider':.95,'comb-muzzle-device':1.05,'muzzle-device':1.,'gas-block':1.6}
for i in G['guns']:
    if shapeof(i) and i not in S:
        like=[S[j] for j in G['guns'] if j in S and G['guns'][j]['k']==G['guns'][i]['k']];S[i]=float(np.median(like or [S[j] for j in G['guns'] if j in S]));print('size of a similar gun for',G['guns'][i]['n'])
for i in G['parts']:
    if i in S or not shapeof(i):continue
    guess.add(i)
    if cat(i)=='barrel' and inches(i):S[i]=perinch*inches(i)/size(i);continue
    # Real sizes in inches, where the kind of part has one usual size: thickness of tubes, length of some other parts.
    t=THICK.get(cat(i)) or (1.3 if hosts[i] and all(cat(h) in TUBE|{'barrel'} for h in hosts[i]) and cat(i) in ('mount','auxiliary-mod') else None);name=G['parts'][i]['f'].lower()
    if small(i):S[i]=perinch*small(i)/float(max(shapeof(i)['hi']-shapeof(i)['lo']));continue
    if real(i):S[i]=perinch*real(i)/size(i);continue
    if t:S[i]=perinch*t/float(min(shapeof(i)['hi']-shapeof(i)['lo']));continue
    if sum(shapeof(i)['sq'])<2:
        if cat(i)=='stock':S[i]=perinch*5.2/float((shapeof(i)['hi']-shapeof(i)['lo'])[1]);continue
        S[i]=perinch*min(inches(i) or 99,{1:2.4,2:4.5,3:7.}.get(W(i)[0],9.))/size(i);continue
    if cat(i)=='stock' and W(i)[0]==1:S[i]=perinch*2.6/size(i) if re.search('adapter|lock|knuckle|hinge',name) else perinch*5/float(max(shapeof(i)['hi']-shapeof(i)['lo']));continue
    if cat(i)=='mount' and W(i)[0]==1:S[i]=perinch*2.6/size(i);continue
    if cat(i)=='barrel':S[i]=perinch*.9/float(min(shapeof(i)['hi']-shapeof(i)['lo']));continue
    for key in ((cat(i),W(i)),(cat(i),),(W(i),)):
        if len(grp[key])>=3:S[i]=float(np.exp(np.median(grp[key])))/dim(i);break
for key in sorted((k for k in grp if len(k)==2),key=lambda k:-len(grp[k]))[:14]:print(key,len(grp[key]),'spread %.0f%%'%(100*np.std(grp[key])))
json.dump(dict(S=S,z=z,R=R,extra=extra,guess=sorted(guess),thandle=[i for i in G['parts'] if thandle(i)],tube=[i for i in G['parts'] if real(i)==7.3],gas=[i for i in G['parts'] if cat(i)=='gas-block' and real(i)],perinch=perinch,shape={i:(None if not s else {k:(v.tolist() if hasattr(v,'tolist') else v) for k,v in s.items()}) for i,s in shape.items()}),open('scales.json','w'))
print('parts with a size',len([i for i in S if i in G['parts']]),'guessed',len(guess),'tilted',sum(1 for s in shape.values() if s and s['rot']))
print(Counter(cat(i) for i in guess).most_common(12))
