'use strict'
const fs=require('fs'),zlib=require('zlib'),assert=require('assert/strict'),crypto=require('crypto')
const {files}=require('./trim/palettes.cjs')
const root='../../Taco Bell Exterior/',archive='../../../levels.rpf'
const manifest=JSON.parse(fs.readFileSync(root+'Ranges.json'))
const fd=fs.openSync(archive,'r')
const sha=b=>crypto.createHash('sha256').update(b).digest('hex')
assert.equal(fs.fstatSync(fd).size,manifest.size)
let matched=0
for(let e of manifest.models){
 const {json,raw}=files(e.id),{source}=JSON.parse(fs.readFileSync(json))
 let restored=[],live=[]
 for(let [offset,size,uncompressed] of source.streams){
  const b=Buffer.alloc(size)
  assert.equal(fs.readSync(fd,b,0,size,offset),size)
  const region=manifest.entries.find(p=>p.offset===offset)
  const old=region?fs.readFileSync(root+'Original/'+region.file):b
  if(region){
   assert.equal(sha(old),region.originalHash)
   assert.equal(sha(b),region.installedHash)
   matched++
  }
  const {engine,buffer}=zlib.inflateSync(b,{info:true})
  assert.equal(engine.bytesWritten,size)
  assert.equal(buffer.length,uncompressed)
  restored.push(zlib.inflateSync(old));live.push(buffer)
 }
 assert.equal(sha(Buffer.concat(live)),e.rawHash)
 assert(Buffer.concat(restored).equals(fs.readFileSync(raw)))
 console.log(e.member,'live + rollback verified')
}
fs.closeSync(fd)
assert.equal(matched,manifest.entries.length)
