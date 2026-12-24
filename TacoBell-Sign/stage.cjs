'use strict'
// Stage only. The game archive is opened for reading. Reapply the original geometry
// plan in memory to establish the exact current state of each buffer being replaced.
const fs=require('fs'),path=require('path'),z=require('zlib'),assert=require('assert/strict'),crypto=require('crypto')
const {build,tb}=require('./model.cjs'),{open}=require(tb+'/sign/mesh.cjs'),{ids,files}=require(tb+'/trim/palettes.cjs')
const oldBuild=require(tb+'/signs.cjs').build, {compress}=require(tb+'/author/streams.cjs')
const sha=b=>crypto.createHash('sha256').update(b).digest('hex')
const archive=path.resolve(__dirname,'../levels.rpf'),fd=fs.openSync(archive,'r'),out=path.join(__dirname,'Model')
assert(!fs.existsSync(path.join(__dirname,'Original')),'Keep the original installation and backups.')
fs.mkdirSync(out,{recursive:true})
const plan={archive:'levels.rpf',size:fs.fstatSync(fd).size,entries:[]}
let buffers=0
for(const id of ids){
 const {dir}=files(id),old=open(dir),asset=open(dir)
 const sys=fs.statSync(path.join(dir,'sys.bin')).size
 oldBuild(old,id)
 const prior=old.patches(),current=build(asset,id),patches=asset.patches(),views=current.check()
 assert.equal(prior.length,patches.length)
 const groups=new Map()
 for(const p of patches){
   const match=prior.find(q=>q.offset===p.offset)
   assert(match&&match.data.length===p.data.length)
   let base=0
   const index=asset.model.source.streams.findIndex((s,i)=>{
     if(sys+p.offset<base+s[2])return true
     base+=s[2];return false
   })
   assert(index!==-1)
   const at=sys+p.offset-base
   assert(at>=0&&at+p.data.length<=asset.model.source.streams[index][2])
   if(!groups.has(index))groups.set(index,[])
   groups.get(index).push({at,before:match.data,after:p.data})
 }
 assert.equal(groups.size,1)
 for(const [index,group] of groups){
  const stream=asset.model.source.streams[index], [offset,length,u]=stream
  const oldBytes=Buffer.alloc(length)
  assert.equal(fs.readSync(fd,oldBytes,0,length,offset),length)
  const raw=z.inflateSync(oldBytes,{maxOutputLength:u}),next=Buffer.from(raw)
  assert.equal(raw.length,u)
  let cursor=0
  const spans=[]
  for(const {at,before,after} of group.sort((a,b)=>a.at-b.at)){
    assert(at>=cursor)
    assert(raw.subarray(at,at+before.length).equals(before),'Live sign differs from known mesh '+id)
    assert(next.subarray(cursor,at).equals(raw.subarray(cursor,at)))
    after.copy(next,at)
    cursor=at+after.length
    spans.push({at,size:before.length,before:sha(before),after:sha(after)})
    buffers++
  }
  assert(next.subarray(cursor).equals(raw.subarray(cursor)))
  const file=id+'-'+index+'.z'
  const b=compress(next,stream)
  const check=z.inflateSync(b,{info:true,maxOutputLength:u})
  assert(b.length===length&&check.buffer.equals(next)&&check.engine.bytesWritten===length)
  fs.writeFileSync(path.join(out,file),b)
  plan.entries.push({id,offset,length,file,spans,originalHash:sha(oldBytes),installedHash:sha(b),meshes:current.log})
  console.log(file,'ready',length,'bytes,',group.length,'verified buffers')
 }
 fs.writeFileSync(path.join(__dirname,id+'.json'),JSON.stringify(views.find(v=>!v.isLight&&!v.isPole&&v.width>2.91)))
}
fs.closeSync(fd)
assert.equal(buffers,28)
assert.equal(plan.entries.length,9)
const json=JSON.stringify(plan,null,2)
fs.writeFileSync('Ranges.json',json)
const installer=fs.readFileSync(tb+'/Exterior.ps1','utf8').replace('PLAN_DIGEST',sha(json))
 .replace("'..\\..'","'..'").replace("'Taco Bell'","'Model'").replace('Taco Bell exterior','revised Taco Bell sign')
 .replace('Americas,Threadline -ErrorAction',"Americas,Threadline,ViceLineStudio,'ViceLine Studio',game_scarlett_master -ErrorAction")
 .replace('Close the game and Threadline','Close the game and the editor')
fs.writeFileSync('Sign.ps1',installer)
const validator=fs.readFileSync(tb+'/author/validate.cjs','utf8')
 .replace("path.resolve(__dirname, '../../..')",JSON.stringify(path.resolve(tb,'../..')))
 .replace('path.dirname(wardrobe)',"path.resolve(__dirname,'..')")
 .replace('path.resolve(path.dirname(manifest), patch.file)',"path.resolve(path.dirname(manifest),'Model',patch.file)")
 .replace("require('./streams.cjs')","require("+JSON.stringify(tb+'/author/streams.cjs')+")")
fs.writeFileSync('validate.cjs',validator)
console.log('Staged',buffers,'buffers in',plan.entries.length,'streams. Manifest',sha(json))

