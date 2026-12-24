'use strict'
const fs=require('fs'),path=require('path'),assert=require('assert/strict'),crypto=require('crypto')
const m=require('./packed/manifest.json')
const orig=require('./author/check-GlLr7G/report.json')
const next=JSON.parse(fs.readFileSync(process.argv[2]))
function extract(p){
 let b=fs.readFileSync(p),l=b.readUInt32LE(12),g=JSON.parse(b.toString('utf8',20,l+20)),bin=b.subarray(l+28)
 return g.meshes.map(m=>{
  const p=m.primitives[0],o={name:m.name,material:p.material}
  for(let [k,i] of Object.entries({...p.attributes,indices:p.indices})){
   let a=g.accessors[i],v=g.bufferViews[a.bufferView]
   const size=({5121:1,5123:2,5125:4,5126:4})[a.componentType]*(a.type==='SCALAR'?1:+a.type[3])
   let offset=(a.byteOffset||0)+(v.byteOffset||0)
   assert(!v.byteStride||v.byteStride===size)
   o[k]=crypto.createHash('sha256').update(bin.subarray(offset,offset+a.count*size)).digest('hex')
  }
  o.triangles=g.accessors[p.indices].count/3
  return o
 })
}
let ident=0,tint=0,shape=0
for(let e of next.report){
 let expected=m.models.find(x=>e.id.endsWith(x.id)),old=orig.report.find(x=>x.id===e.id)
 assert.equal(e.rawHash,expected.rawHash)
 let x=extract(old.model),y=extract(e.model)
 assert.equal(x.length,y.length)
 for(let [i,q] of y.entries()){
   let change=expected.meshes.find(o=>o.index===i)
   if(change){
    assert.notEqual(q.POSITION,x[i].POSITION)
    assert.equal(q.triangles,change.t)
    assert.equal(q.material,x[i].material)
    shape++
   }else{
    if(x[i].COLOR_0!==q.COLOR_0){tint++;delete x[i].COLOR_0;delete q.COLOR_0}
    else ident++
    assert.deepEqual(q,x[i])
   }
 }
}
assert.equal(shape,14)
console.log({ident,tint,shape})
