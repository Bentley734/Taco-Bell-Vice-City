const f=require('fs'),z=require('zlib'),assert=require('node:assert/strict'),{compress}=require('../../tools/catalog/exact.cjs')
const rows=f.readFileSync('shirts.tsv','utf8').trim().split('\n').map(l=>l.split('\t')).filter(l=>l[2].endsWith('11ccb2000'))
const fd=f.openSync('input/packs.rpf','r')
for(let off of new Set(rows.map(r=>+r[6]))){
 const selected=rows.filter(r=>+r[6]===off), l=selected[0],orig=Buffer.alloc(+l[7]);assert.equal(f.readSync(fd,orig,0,orig.length,off),orig.length)
 const b=z.inflateSync(orig)
 b.writeUInt32LE(0xf878ec80,+l[9])
 try{
 const c=compress(b,[off,orig.length,b.length]);assert.deepEqual(z.inflateSync(c),b);assert.equal(c.length,orig.length)
 console.log(off,selected.length,l[4],'success')
 }catch(e){console.log(off,selected.length,l[4],e.message)}
}
