# Solves the joining points of each part and slot. Usage: place.py gun-parts.json
import json,sys,re,numpy as np
from collections import defaultdict
from scipy.sparse import lil_matrix,csr_matrix
from scipy.sparse.linalg import lsqr
G=json.load(open(sys.argv[1]));D=json.load(open('scales.json'));T=json.load(open('trees.json'));S=D['S'];z=D['z'];shape=D['shape']
I=json.load(open('items.json'))['data'];C=I['itemCategories'];I=I['items']
cat=lambda i:C[I[i]['categories'][0]]['normalizedName'] if i in I and I[i]['categories'][0] in C else ('gun' if i in G['guns'] else '?')
base=lambda s:re.sub(r'(_?\d+)+$','',s)
def box(i): # world size box in the part's own (upright) frame, relative to picture pixel 0,0
    s=shape.get(i)
    return None if not s or i not in S else (np.array(s['lo'])*S[i],np.array(s['hi'])*S[i])
for g in G['guns'].values():
    for x in g.get('s',[]):
        r=[G['ids'][n] for n in G['lists'][x[1]]];r=[i for i in r if x[0]=='mod_reciever' and 'slide' in G['parts'][i]['f'] and box(i)];w=lambda i:float((box(i)[1]-box(i)[0])[0])
        known=[w(i) for i in r if i not in D['guess']]
        for i in r:
            if known and i in D['guess']:S[i]*=float(np.median(known))/w(i)
# Where a part is held, as a share of its box.
A={'mod_muzzle':(1,.5),'mod_stock':(0,.3),'mod_magazine':(.5,.0),'mod_pistol_grip':(.3,0),'mod_pistolgrip':(.3,0),'mod_handguard':(1,.5),'mod_barrel':(1,.5),'mod_reciever':(.5,.5),
 'mod_scope':(.5,1),'mod_sight_front':(.5,1),'mod_sight_rear':(.5,1),'mod_foregrip':(.5,0),'mod_charge':(.5,.5),'mod_gas_block':(.5,.6),'mod_bipod':(.5,0),'mod_launcher':(.5,0),'mod_stock_akms':(0,.3),'mod_stock_axis':(0,.3)}
PAD=re.compile(r'butt ?pad|recoil pad|stock extension|pad$',re.I)
pad=lambda i:i in G['parts'] and cat(i)=='stock' and bool(PAD.search(G['parts'][i]['f']))
TH=set(D['thandle']);TB=set(D['tube'])
def aprior(slot,i):
    b=box(i)
    if b is None:return np.zeros(2)
    if pad(i):return b[0]+np.array((0.,.5))*(b[1]-b[0])+(.15*D['perinch'],0.)
    f=np.array(A.get(base(slot),(.5,.5)));
    if i in TH:f=np.array((.95,.5))
    if i in TB:f=np.array((0.,.5))
    if i in D['gas']:f=np.array((.5,.62)) # the hole for the barrel is below the middle
    if i in G['parts'] and 'carry handle' in G['parts'][i]['f']:f=np.array((.84,.8)) # its screws hang beside the rail
    if cat(i)=='mount' and base(slot)=='mod_scope':f=np.array((.5,1))
    return b[0]+f*(b[1]-b[0])
obs=defaultdict(dict)
for r in D['R']:obs[r[0]][r[1]]=(np.array([r[4],r[5]])/z[r[0]],1.)
for r in D['extra']:obs[r[0]].setdefault(r[1],(np.array([r[4],r[5]])/z[r[0]],.3))
sure=[];hidden={}
eq=[] # (list of (sign,var)), value
for p,t in T.items():
    if p not in obs:continue
    g=G['presets'][p][0];cnt=defaultdict(int)
    def count(r):
        for f in r:cnt[f['id']]+=1;count(f['children'])
    count(t)
    def walk(rows,parent,anc,path):
        for f in rows:
            q=path+[(1,('b',parent,f['slot'])),(-1,('a',f['id'],base(f['slot'])))]
            if f['id'] in obs[p] and cnt[f['id']]==1 and anc is not None:
                eq.append((q,obs[p][f['id']][0]-obs[p][anc][0],p,f['id']));sure.append(min(obs[p][f['id']][1],obs[p][anc][1]));walk(f['children'],f['id'],f['id'],[])
            elif f['id'] in obs[p] and cnt[f['id']]==1:walk(f['children'],f['id'],f['id'],[])
            else:walk(f['children'],f['id'],anc,q)
    if g in obs[p]:walk(t,g,g,[]);continue
    # The gun itself is hidden: tie its parts to the first one that shows.
    first=[]
    def top(rows,parent,path):
        for f in rows:
            q=path+[(1,('b',parent,f['slot'])),(-1,('a',f['id'],base(f['slot'])))]
            if f['id'] in obs[p] and cnt[f['id']]==1:
                if first:eq.append((q+[(-s,k) for s,k in first[0][1]],obs[p][f['id']][0]-obs[p][first[0][0]][0],p,f['id']));sure.append(.5)
                else:first.append((f['id'],q))
                walk(f['children'],f['id'],f['id'],[])
            else:top(f['children'],f['id'],q)
    top(t,g,[])
    if first:hidden[p]=first[0]
V={}
for q,_,_,_ in eq:
    for _,v in q:V.setdefault(v,len(V))
for i,q in hidden.values():
    for _,v in q:V.setdefault(v,len(V))
print('links',len(eq),'unknowns',len(V))
bfrac=defaultdict(list)
def key(par,slot):return [(cat(par),slot),(cat(par),base(slot)),(base(slot),)]
def bprior(par,slot):
    b=box(par)
    if b is None:return np.zeros(2),False
    if par in TB and base(slot)=='mod_stock' :return b[0]+np.array((.12,.5))*(b[1]-b[0]),True
    for k in key(par,slot):
        if len(bfrac[k])>=3:return b[0]+np.median(bfrac[k],0)*(b[1]-b[0]),True
    f={'mod_muzzle':(0,.5),'mod_stock':(1,.3),'mod_magazine':(.4,.8),'mod_pistol_grip':(.8,.8),'mod_handguard':(0,.5),'mod_barrel':(0,.5),'mod_scope':(.5,0),'mod_sight_front':(.1,0),'mod_sight_rear':(.9,0),'mod_foregrip':(.5,1),'mod_tactical':(.3,.5),'mod_bipod':(.3,1)}.get(base(slot),(.5,.5))
    return b[0]+np.array(f)*(b[1]-b[0]),False
sure=np.array(sure);w=sure.copy();sol={}
for it in range(6):
    n=len(eq)+len(V);M=lil_matrix((n,len(V)));Y=np.zeros((n,2))
    for r,(q,v,_,_) in enumerate(eq):
        for s,k in q:M[r,V[k]]+=s*w[r]
        Y[r]=v*w[r]
    for k,j in V.items():
        r=len(eq)+j
        if k[0]=='a':wt=.05;pr=aprior(k[2],k[1])
        else:pr,ok=bprior(k[1],k[2]);wt=.02 if ok else .004
        M[r,j]=wt;Y[r]=wt*pr
    M=csr_matrix(M);X=np.stack([lsqr(M,Y[:,c],iter_lim=8000,atol=1e-10,btol=1e-10)[0] for c in (0,1)],1)
    sol={k:X[j] for k,j in V.items()}
    res=np.array([np.hypot(*(sum(s*sol[k] for s,k in q)-v)) for q,v,_,_ in eq]);w=np.where(res<30,1,.05)*np.minimum(1,8/np.maximum(res,1e-6))**.5*sure
    bfrac.clear()
    for (t,par,slot),v in [(k,v) for k,v in sol.items() if k[0]=='b']:
        b=box(par)
        if b is None:continue
        f=(v-b[0])/np.maximum(b[1]-b[0],1)
        if np.all(np.abs(f-.5)<1.5):
            for k in key(par,slot):bfrac[k].append(f)
print('offset error: median %.2f, 90%% %.1f, over 30: %d (M4 length about %d)'%(np.median(res),np.percentile(res,90),(res>30).sum(),2528/z['5af08cf886f774223c269184']))
for r in np.argsort(-res)[:8]:print('  ',round(res[r]),G['presets'][eq[r][2]][1][:40],'|',G['parts'][eq[r][3]]['f'][:45])
origin={p:(obs[p][G['presets'][p][0]][0]*z[p]).tolist() for p in T if p in obs and G['presets'][p][0] in obs[p]}
for p,(i,q) in hidden.items():
    if p in obs:origin[p]=((obs[p][i][0]-sum(s*sol[k] for s,k in q))*z[p]).tolist()
out={'sq':{i:s['sq'] for i,s in shape.items() if s and sum(s['sq'])<2},'o':origin,'S':S,'rot':{i:s['rot'] for i,s in shape.items() if s and s['rot']},'a':{},'b':{},'z':z}
for k,v in sol.items():out[k[0]][k[1]+' '+k[2]]=v.tolist()
# A recoil pad always sits on the back edge of the stock, so the rule is better than a few factory pictures.
for k in out['a']:
    i=k.split(' ')[0]
    if pad(i):out['a'][k]=aprior(k.split(' ')[1],i).tolist()
# every other part and slot from the rules
def slots(s):return [x[0] for x in s]
import cv2
from functools import lru_cache
@lru_cache(None)
def edge(i): # top and bottom of the outline for each column of the upright picture
    im=cv2.imread(f'art/{i}-512.webp',cv2.IMREAD_UNCHANGED);s=shape[i];lo,hi=np.array(s['lo']),np.array(s['hi']);w,h=(hi-lo+2).astype(int);th=np.radians(s['rot']);u,v=s['sq']
    M=np.float32([[np.cos(th)*u,-np.sin(th)*u,-lo[0]],[np.sin(th)*v,np.cos(th)*v,-lo[1]]]);a=cv2.warpAffine(im[...,3],M,(int(w),int(h)))>90;c=a.any(0)
    return lo,np.where(c,a.argmax(0),-1),np.where(c,h-1-a[::-1].argmax(0),-1)
def snap(i,slot,v):
    k=base(slot)
    if k=='mod_mount' and cat(i)=='receiver':k='mod_scope'
    if k not in('mod_scope','mod_sight_front','mod_sight_rear','mod_foregrip','mod_bipod') or not shape.get(i):return v
    lo,top,bot=edge(i);x=int(np.clip(v[0]/S[i]-lo[0],0,len(top)-1));e=(top if k in('mod_scope','mod_sight_front','mod_sight_rear') else bot)[max(0,x-6):x+7];e=e[e>=0]
    return np.array([v[0],(np.median(e)+lo[1])*S[i]]) if len(e) else v
hold=defaultdict(set)
for own in (G['guns'],G['parts']):
    for i,g in own.items():
        for s in g.get('s',[]):
            k=i+' '+s[0]
            can=[G['ids'][n] for n in G['lists'][s[1]]];q=box(i);pads=bool(can) and all(map(pad,can)) and q is not None
            if k not in out['b'] or pads:
                if pads:v=q[0]+np.array((1.,.5))*(q[1]-q[0])
                else:v=snap(i,s[0],bprior(i,s[0])[0])
                out['b'][k]=v.tolist()
            for n in G['lists'][s[1]]:hold[G['ids'][n]].add(base(s[0]))
for i,ss in hold.items():
    for s in ss:
        if f'{i} {s}' not in out['a']:out['a'][f'{i} {s}']=aprior(s,i).tolist()
# T handles: the back end is at the back of the upper receiver, near its top.
for i,g in G['guns'].items():
    s=dict((x[0],x[1]) for x in g.get('s',[]));c=[k for k in s if base(k)=='mod_charge' and any(G['ids'][n] in TH for n in G['lists'][s[k]])]
    if not c or 'mod_reciever' not in s:continue
    e=[]
    for n in G['lists'][s['mod_reciever']]:
        r=G['ids'][n];q=box(r);a=out['a'].get(r+' mod_reciever');b=out['b'].get(i+' mod_reciever')
        if q is None or a is None or b is None or r in D['guess']:continue
        o=np.array(b)-np.array(a);e.append((o[0]+q[1][0],o[1]+q[0][1]+.3*(q[1]-q[0])[1]))
    if e:out['b'][i+' '+c[0]]=np.median(e,0).tolist()
# Gas blocks: the middle of the barrel, which is the height of the muzzle.
for i,g in G['parts'].items():
    for x in g.get('s',[]):
        if base(x[0])=='mod_gas_block' and cat(i)=='barrel' and any(G['ids'][n] in D['gas'] for n in G['lists'][x[1]]) and shape.get(i):
            lo,top,bot=edge(i);n=max(4,len(top)//12);m=(top[2:n]+bot[2:n])/2;out['b'][i+' '+x[0]][1]=float((np.median(m)+lo[1])*S[i])
for k in out['a']:
    i,s=k.split(' ')
    if i in TH|set(D['gas']):out['a'][k]=aprior(s,i).tolist()
# Muzzle parts follow the middle line of the barrel, or of the muzzle part that holds them.
TUBES={'flashhider','comb-muzzle-device','muzzle-device','silencer'}
def line(i,left):
    lo,top,bot=edge(i);n=max(4,len(top)//25);c=slice(1,n) if left else slice(-n,-1);t,b=top[c],bot[c];ok=t>=0
    return float((np.median((t[ok]+b[ok])/2)+lo[1])*S[i]) if ok.any() else None
for k in out['b']:
    i,s=k.split(' ')
    if base(s)=='mod_muzzle' and cat(i) in TUBES|{'barrel'} and shape.get(i):
        y=line(i,True)
        if y is not None:out['b'][k][1]=y
for k in out['a']:
    i,s=k.split(' ')
    if s=='mod_muzzle' and cat(i) in TUBES and shape.get(i):
        q=box(i);out['a'][k][1]=float((q[0][1]+q[1][1])/2)
        # A barrel screws into the muzzle part for about a third of an inch.
IN=D['perinch']
for k in out['b']:
    i,s=k.split(' ')
    if base(s)=='mod_muzzle' and cat(i)=='barrel' and shape.get(i) and i in D['guess']:out['b'][k][0]=float(box(i)[0][0]+.35*IN)
for k in out['a']:
    i,s=k.split(' ')
    if s=='mod_muzzle' and cat(i) in TUBES and shape.get(i) and i in D['guess']:out['a'][k][0]=float(box(i)[1][0])
# A short stock slides to the end of the buffer tube.
for t in TB:
    for x in G['parts'][t].get('s',[]):
        for n in G['lists'][x[1]]:
            i=G['ids'][n];k=i+' '+base(x[0])
            if i in D['guess'] and i not in TB and box(i) and (box(i)[1]-box(i)[0])[0]<6.3*IN and k in out['a']:out['a'][k][0]=float(box(i)[1][0]-6.4*IN)
# Pistols with a slide: the barrel lies in the slide, and small parts have fixed places in the frame.
def put(host,slot,part):return np.array(out['b'][host+' '+slot])-np.array(out['a'][part+' '+base(slot)])
for i,g in G['guns'].items():
    s={x[0]:[G['ids'][n] for n in G['lists'][x[1]]] for x in g.get('s',[])};q=box(i)
    if g['n'] in('TT','TT Gold'):out['b'][i+' mod_barrel'][1]=float(q[0][1]+.1*(q[1]-q[0])[1]) # the slide is part of the gun
    if g['n'] in('TT','TT Gold'):
        for r in s['mod_barrel']:out['a'][r+' mod_barrel'][1]=line(r,True)
    for slot,f in (('mod_trigger',(.56,.33)),('mod_hammer',(.87,.03)),('mod_catch',(.68,.13))):
        if slot in s and g['n'] in('M1911A1','M45A1','USP .45'):
            out['b'][i+' '+slot]=(q[0]+np.array(f)*(q[1]-q[0])).tolist()
            for r in s[slot]:
                if box(r):out['a'][r+' '+slot]=((box(r)[0]+box(r)[1])/2).tolist()
    slides=[r for r in s.get('mod_reciever',[]) if 'slide' in G['parts'][r]['f'] and r not in D['guess'] and r+' mod_reciever' in out['a']]
    bars=[r for r in s.get('mod_barrel',[]) if re.search(r'\d{3}mm',G['parts'][r]['f']) and box(r)]
    if not slides or not bars or 'Desert' in g['n']:continue
    e=[(put(i,'mod_reciever',r)+box(r)[0],put(i,'mod_reciever',r)+box(r)[1]) for r in slides];lo=np.median([x[0] for x in e],0);hi=np.median([x[1] for x in e],0)
    mm=min(int(re.search(r'(\d{3})mm',G['parts'][r]['f'])[1]) for r in bars)
    if g['n']!='M9A3':
        out['b'][i+' mod_barrel']=[float(lo[0]+mm/25.4*IN),float(lo[1]+.42*(hi-lo)[1])]
        for r in bars:out['a'][r+' mod_barrel']=[float(box(r)[1][0]),line(r,True) or float((box(r)[0]+box(r)[1])[1]/2)]
    for slot,c in s.items():
        for r in c:
            n=G['parts'][r]['f']
            if box(r) and re.search('Weig|Aimtech',n): # these reach from the frame to the top of the slide
                k=i+' '+slot;out['a'][r+' '+base(slot)]=[float(box(r)[0][0]*.5+box(r)[1][0]*.5+out['b'][k][0]-(lo[0]+.45*(hi-lo)[0])),float(box(r)[1][1]+out['b'][k][1]-lo[1])]
# Sights and plates rest on what holds them. Keep a learned height only when it is near the outline.
RING=re.compile(r'\d\d ?mm|\bring',re.I) # these hold a scope by its tube
SIGHT=('mod_scope','mod_sight_front','mod_sight_rear')
moved=[0,0]
for k in out['b']:
    i,s=k.split(' ')
    if i in G['parts'] and base(s) in SIGHT and shape.get(i) and cat(i)!='handguard' and not RING.search(G['parts'][i]['f']):
        y=snap(i,'mod_scope',np.array(out['b'][k]))[1]
        if abs(y-out['b'][k][1])>.03*IN:out['b'][k][1]=float(y);moved[0]+=1
for k in out['a']:
    i,s=k.split(' ')
    if s in SIGHT and shape.get(i) and 'carry handle' not in G['parts'][i]['f']:
        lo,top,bot=edge(i);x=int(np.clip(out['a'][k][0]/S[i]-lo[0],0,len(bot)-1));e=bot[max(0,x-len(bot)//6):x+len(bot)//6+1];e=e[e>=0]
        if not len(e):continue
        y=float((np.median(e)+lo[1])*S[i])-.05*IN
        if abs(y-out['a'][k][1])>.03*IN and (i in D['guess'] or cat(i) in('reflex-sight','compact-reflex-sight','mount')):out['a'][k][1]=y;moved[1]+=1
print('sights set on the outline: slots %d, parts %d'%tuple(moved))
# The game's picture of these bare guns shows the recoil buffer behind the receiver. It belongs inside the stock.
out['cut']={}
for i,g in G['guns'].items():
    if g['n'] not in('M4A1','ADAR 2-15','RSASS','STM-9','Mk47','G28','HK 417A2'):continue
    a=cv2.imread(f'art/{i}-512.webp',cv2.IMREAD_UNCHANGED)[...,3]>90;R=int(np.nonzero(a.any(0))[0][-1]);t=np.array([np.ptp(np.nonzero(a[:,x])[0])+1 if a[:,x].any() else 0 for x in range(R+1)])
    x=R
    while t[x]<.33*t.max():x-=1
    out['cut'][i]=x+1;print('buffer cut',g['n'],x+1,'of',R)
json.dump(out,open('art.json','w'))
