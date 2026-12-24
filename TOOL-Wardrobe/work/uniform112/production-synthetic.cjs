const fs=require('node:fs'),z=require('node:zlib'),assert=require('node:assert/strict'),solver=require('../../../Threadline/tools/catalog/reparse.cjs')
const rows=fs.readFileSync('shirts.tsv','utf8').trim().split('\n').map(l=>l.split('\t')).filter(l=>l[2].endsWith('11ccb2000'))
const fd=fs.openSync('input/packs.rpf','r')
let found=0,checked=0,comps=0
function test(src,raw){
 const b=solver(src,raw)
 if(b){
  const check=z.inflateRawSync(b,{info:true,maxOutputLength:raw.length})
  assert.deepEqual(check.buffer,raw);assert.equal(check.engine.bytesWritten,b.length)
  comps++
 }
 checked++
 return b
}
for(let off of new Set(rows.map(r=>+r[6]))){
 const selected=rows.filter(r=>+r[6]===off), l=selected[0],orig=Buffer.alloc(+l[7]);assert.equal(fs.readSync(fd,orig,0,orig.length,off),orig.length)
 const b=z.inflateSync(orig)
 for(let i=0;i<4;i++){
   let r=selected[Math.min(selected.length-1,Math.floor(i*selected.length/4))]
   let source=Buffer.from(b);source.writeUInt32LE([0xf878ec80,0x68df00e5,0x80ab78b7,0x7a7c9492][i],+r[9])
   let candidate=test(orig.subarray(2,-4),source),normal=test(z.deflateRawSync(source,{level:9}),source)
   let fit=[candidate,normal].some(c=>c&&c.length<=orig.length-6)
   if(fit)found++
   console.log(off,r[4],candidate?candidate.length+6-orig.length:'n/a',normal?normal.length+6-orig.length:'n/a')
 }
}
console.log('real archive',found,'/32')
let state=0xe88178
const rand=()=>state=(Math.imul(state,1664525)+1013904223)>>>0
for(let k=0;k<300;k++){
 const len=k<50?65536:400+rand()%4000,buf=Buffer.alloc(len)
 const freq=rand()%40;
 for(let j=0;j<len;j++){
   let r=rand()%100
   buf[j]=r<freq?rand()>>>24:r<70?0:r<85?j%37:j<150?0:buf[j-144];
 }
 test(z.deflateRawSync(buf,{level:9}),buf)
}
console.log({found,checked,comps})

