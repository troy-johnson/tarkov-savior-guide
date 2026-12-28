// Writes which part is in which slot for each factory gun.
import {readFileSync,writeFileSync} from 'node:fs';
const R=new URL('../../src/',import.meta.url).href;
const {Armory}=await import(R+'lib/gunData.ts');const {assemble}=await import(R+'lib/gunEdit.ts');
const j=f=>JSON.parse(readFileSync(new URL(`data/${f}.json`,R),'utf8'));const a=new Armory(j('gun-parts'),j('gun-offers-seasonal'));
const out={};let bad=0;for(const [p,[g,,parts]] of Object.entries(a.file.presets)){const t=assemble(a,g,parts.flatMap(([i,n])=>Array(n).fill(i)));if(t)out[p]=t;else bad++}
writeFileSync('trees.json',JSON.stringify(out));console.log(Object.keys(out).length,'trees; no tree',bad);
