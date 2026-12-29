# Writes the data file for the site. Usage: export.py gun-parts.json gun-art.json
import json,sys,time
G=json.load(open(sys.argv[1]));A=json.load(open('art.json'));sh=json.load(open('scales.json'))['shape'];out={}
r1=lambda v:[round(x,1) for x in v]
for i in list(G['guns'])+list(G['parts']):
    s=sh.get(i)
    if not s or i not in A['S']:continue
    row={'s':round(A['S'][i],4),'b':[round(x) for x in (*s['lo'],*s['hi'])]}
    if s['w']!=512:row['w']=s['w']
    if A['rot'].get(i):row['r']=round(A['rot'][i],1)
    if i in A['sq']:row['q']=A['sq'][i]
    if i in A['cut']:row['c']=A['cut'][i]
    out[i]=row
for k,name in (('a','a'),('b','p')):
    for key,v in A[k].items():
        i,slot=key.split(' ',1)
        if i in out:out[i].setdefault(name,{})[slot]=r1(v)
json.dump({'built_at':time.strftime('%Y-%m-%d'),'art':out},open(sys.argv[2],'w'),separators=(',',':'));print(len(out),'pictures')
