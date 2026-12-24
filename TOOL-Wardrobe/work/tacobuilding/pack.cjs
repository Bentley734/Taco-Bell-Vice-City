'use strict'
const {open}=require('./sign/mesh.cjs')
const {build}=require('./signs.cjs')
const {plan,ids,files}=require('./trim/palettes.cjs')
const {compress}=require('./author/streams.cjs')
const fs=require('fs'),path=require('path'),assert=require('assert/strict'),zlib=require('zlib'),crypto=require('crypto')
const sha=b=>crypto.createHash('sha256').update(b).digest('hex')
const pack=path.join(__dirname,'packed')
fs.mkdirSync(pack,{recursive:true})
const fd=fs.openSync(path.resolve(__dirname,'../../../levels.rpf'),'r')
const result={archive:'levels.rpf',size:fs.fstatSync(fd).size,entries:[],models:[]}
for(const id of ids){
 const {dir,raw}=files(id)
 const asset=open(dir),src=fs.readFileSync(raw),dest=Buffer.from(src)
 const sys=fs.statSync(path.join(dir,'sys.bin')).size
 const pal=plan(id,src,{trim:'732C8C',sign:'893FCC'})
 for(const item of pal)item.after.copy(dest,item.offset)
 const entry=build(asset,id)
 const patches=asset.patches()
 for(const {offset,data} of patches){
  const start=sys+offset
  assert(dest.subarray(start,start+data.length).equals(src.subarray(start,start+data.length)))
  assert.equal(data.copy(dest,start),data.length)
 }
 assert(src.subarray(0,sys).equals(dest.subarray(0,sys)))
 const md={id,member:pal[0].member,colors:pal.map(({index,role,after})=>[index,role,after.toString('hex')]),...entry}
 let pos=0
 for(const [idx,stream] of asset.model.source.streams.entries()){
  const [offset,length,u]=stream
  const old=src.subarray(pos,pos+u),next=dest.subarray(pos,pos+u)
  pos+=u
  const existing=Buffer.alloc(length)
  assert.equal(fs.readSync(fd,existing,0,length,offset),length)
  assert(zlib.inflateSync(existing).equals(old),'original differs for '+id)
  if(old.equals(next))continue
  const file=id+'-'+idx+'.z'
  console.log('Encoding',file,offset,length,u)
  fs.writeFileSync(path.join(pack,file+'.raw'),next); if(process.argv.includes("--dry"))continue; const encoded=compress(next,stream)
  assert.equal(encoded.length,length)
  assert(zlib.inflateSync(encoded).equals(next))
  fs.writeFileSync(path.join(pack,file),encoded)
  result.entries.push({offset,length,name:md.member,file,originalHash:sha(existing),installedHash:sha(encoded)})
 }
 assert.equal(pos,src.length)
 md.rawHash=sha(dest)
 result.models.push(md)
}
fs.closeSync(fd)
if(!process.argv.includes('--dry'))fs.writeFileSync(path.join(pack,'manifest.json'),JSON.stringify(result,null,2))
console.log('Ready',result.entries.length,'streams',result.entries.reduce((s,e)=>s+e.length,0),'bytes')


