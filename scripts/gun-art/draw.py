# Draws a gun in the same way as src/lib/gunArt.ts.
import json,re,cv2,numpy as np,sys
from functools import lru_cache
base=lambda s:re.sub(r'(_?\d+)+$','',s)
ORDER=['mod_charge','mod_barrel','mod_magazine','mod_stock','mod_gas_block','mod_hammer','mod_trigger','mod_muzzle','GUN','mod_pistol_grip','mod_reciever','mod_handguard','mod_sight_rear','mod_sight_front','mod_mount','mod_scope','mod_foregrip','mod_bipod','mod_launcher','mod_tactical']
rank=lambda s:ORDER.index(base(s)) if base(s) in ORDER else 12
@lru_cache(4000)
def pic(i):return cv2.imread(f'art/{i}-512.webp',cv2.IMREAD_UNCHANGED)
SHAPE=json.load(open('scales.json'))['shape']
def layout(art,gun,tree):
    out=[] # layer, id, place, path, box
    def add(k,i,q,path):s=SHAPE[i];z=art['S'][i];out.append([k,i,q,path,q+np.array(s['lo'])*z,q+np.array(s['hi'])*z])
    def walk(rows,par,o,path):
        for f in rows:
            b=art['b'].get(par+' '+f['slot']);a=art['a'].get(f['id']+' '+base(f['slot']))
            if b is None or a is None or f['id'] not in art['S'] or not SHAPE.get(f['id']):continue
            q=o+np.array(b)-np.array(a);here=path+'/'+f['slot'];add(rank(f['slot']),f['id'],q,here);walk(f['children'],f['id'],q,here)
    if SHAPE.get(gun):add(rank('GUN'),gun,np.zeros(2),'')
    walk(tree,gun,np.zeros(2),'');by={p[3]:p for p in out}
    # A part that touches nothing outside its own branch moves until it touches the part that holds it.
    for p in out:
        own=by.get(p[3].rsplit('/',1)[0]) if p[3] else None
        if own is None or any(np.all(q[4]<=p[5]) and np.all(p[4]<=q[5]) for q in out if q[3]!=p[3] and not q[3].startswith(p[3]+'/')):continue
        d=np.maximum(own[4]-p[5],0)-np.maximum(p[4]-own[5],0)
        for q in out:
            if q[3]==p[3] or q[3].startswith(p[3]+'/'):q[2]=q[2]+d;q[4]=q[4]+d;q[5]=q[5]+d
    return [(k,i,q) for k,i,q,*_ in sorted(out,key=lambda x:x[0])]
def draw(art,gun,tree,zoom,origin,size):
    W,H=size;acc=np.zeros((H,W,4),np.float32)
    cut=art.get('cut',{}).get(gun);L=layout(art,gun,tree)
    if cut and not any(base(f['slot'])=='mod_stock' for f in tree):L=[(-1,i,q) for _,i,q in L if i==gun]+L
    for k,i,q in L:
        im=pic(i)
        if im is None:continue
        if i==gun and cut:im=im.copy();im[:,(slice(0,cut) if k<0 else slice(cut,None))]=0
        s=art['S'][i]*zoom;th=np.radians(art['rot'].get(i,0));t=q*zoom+origin
        u,v=art['sq'].get(i,(1,1));M=np.float32([[s*np.cos(th)*u,-s*np.sin(th)*u,t[0]],[s*np.sin(th)*v,s*np.cos(th)*v,t[1]]])
        p=im.astype(np.float32);p[...,:3]*=p[...,3:]/255
        l=cv2.warpAffine(p,M,(W,H),flags=cv2.INTER_AREA if s<1 else cv2.INTER_LINEAR);acc=l+acc*(1-l[...,3:]/255)
    return acc
