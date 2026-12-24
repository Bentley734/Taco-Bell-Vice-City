'use strict'
const fs=require('node:fs'),z=require('node:zlib'),path=require('node:path')
const assert=require('node:assert/strict'),{spawnSync}=require('node:child_process')
const sha=b=>require('node:crypto').createHash('sha256').update(b).digest('hex')
const {compress,slackBytes,bitFit}=require('./streams.cjs')
const tb=require("node:path").resolve(__dirname, "../TOOL-Wardrobe/work/tacobuilding")
const {files}=require(tb+'/trim/palettes.cjs')
const {main,lod}=require(tb+'/frames.cjs')
process.chdir(__dirname)
// Each row is [mesh, original, target, expected uncompressed system offset].
// The TW5 distant sign already has the reference multiplier. Verify but leave it alone.
const cfg={
 '69f4c5010':[[54,5,1,137608],[55,5,1.5,137720]],
 '6bb8cd010':[[89,5,1,153352],[90,5,1.5,153464]],
 '5aef38010':[[2,500,3.8,96448]],'5b2305010':[[38,3.8,3.8,138400]],
 '479cd3010':[[33,500,3.8,380480]],'49c51c010':[[15,500,3.8,14032]],
 '4ef7bf010':[[31,500,3.8,82208],[45,2,.5,113224]],
 '4f4d80010':[[28,500,3.8,41152]],'4f56ae010':[[34,500,3.8,112080]]
}
function pack(data,stream){
 try{return compress(data,stream)}catch(e){if(!e.message.startsWith('No exact fit'))throw e}
 const code="import sys;sys.path.insert(0,'tools');import zopfli.zlib;sys.stdout.buffer.write(zopfli.zlib.compress(sys.stdin.buffer.read(),numiterations=30))"
 const r=spawnSync('python',['-I','-c',code],{windowsHide:true,input:data,maxBuffer:2097152})
 if(r.error||r.status)throw r.error||Error(r.stderr.toString())
 const b=r.stdout
 assert(z.inflateSync(b).equals(data))
 const budget=stream[1]-b.length
 console.log('Zopfli fit',b.length,stream[1],budget)
 const pad=slackBytes(budget),d=b.subarray(2,-4)
 const body=pad?Buffer.concat([pad,d]):bitFit(d,budget,data)
 assert(body,'compressed size mismatch')
 return Buffer.concat([b.subarray(0,2),body,b.subarray(-4)])
}
function locate(id,j,sys,mi,expected){
 const geom=j.meshes[mi],group=j.drawable.models[geom.model],si=geom.shader_index
 const users=j.meshes.flatMap((x,k)=>x.model===geom.model&&x.shader_index===si?[k]:[])
 assert.deepEqual(users,[mi])
 const ptr=p=>{const n=sys.readUInt32LE(p)-0x50000000;assert(n>=0&&n<sys.length);return n}
 // Shader indices are local to each dictionary member. Follow that member's table.
 const rec=main[id]?j.drawable.shaders[si].record_off:group.struct_off-8-64*(group.shader_indices.length-si)
 assert.equal(sys.readUInt32LE(rec+4),0x6d657461)
 const glow=sys.readUInt32LE(rec)
 const mult=glow===0xf119f925
 if(mult)assert.equal(mi,main[id]??lod[id][1])
 else assert.equal(glow,0x00b1ecac)
 const meta=ptr(rec+32),params=ptr(ptr(rec+8)),key=mult?0x5eebed48:0xefcd993d
 const candidate=[]
 for(let i=0;i<sys.readUInt16LE(meta+4);i++){
   const d=meta+8+i*8
   if(sys.readUInt32LE(d)===key){
     const w=sys.readUInt32LE(d+4)
     assert.equal(w&255,3)
     assert.equal(w>>>22,1)
     candidate.push(params+((w>>>8)&0x3fff))
   }
 }
 assert.deepEqual(candidate,[expected])
 return {at:expected,mesh:mi,shader:si,parameter:mult?'emissivemultiplier':'intensity'}
}
function stage(){
 assert(!fs.existsSync('Original'),'Keep existing backup intact')
 const fd=fs.openSync('../levels.rpf','r'),plan={archive:'levels.rpf',size:fs.fstatSync(fd).size,entries:[]}
 const outputs=new Map()
 const untouched=['../TacoBell-Sign','../TacoBell-DriveThru'].flatMap(p=>require(p+'/Ranges.json').entries)
 try{
 for(const [id,config] of Object.entries(cfg)){
   const source=files(id),j=require(source.json),sys=fs.readFileSync(source.dir+'/sys.bin')
   assert.equal(j.source.id,'levels.rpf@'+id)
   const stream=j.source.streams[0],[offset,length,size]=stream,b=Buffer.alloc(length)
   assert(untouched.every(s=>s.offset>=offset+length||s.offset+s.length<=offset))
   assert.equal(fs.readSync(fd,b,0,length,offset),length)
   const raw=z.inflateSync(b,{maxOutputLength:size}),next=Buffer.from(raw)
   assert(raw.length===size&&raw.equals(sys.subarray(0,size)),'system changed '+id)
   const spans=[]
   for(const [mesh,from,to,expected] of config){
     const info=locate(id,j,sys,mesh,expected),{at}=info
     assert.equal(raw.readFloatLE(at),Math.fround(from))
     assert(at+4<=size)
     if(from===to)continue
     next.writeFloatLE(to,at)
     spans.push({...info,size:4,from,to,before:sha(raw.subarray(at,at+4)),after:sha(next.subarray(at,at+4))})
   }
   if(!spans.length)continue
   const out=pack(next,stream),decoded=z.inflateSync(out,{info:true,maxOutputLength:size})
   assert(out.length===length&&decoded.engine.bytesWritten===length&&decoded.buffer.equals(next))
   const file=id+'-0.z'
   outputs.set(file,out)
   plan.entries.push({id,file,offset,length,originalHash:sha(b),installedHash:sha(out),spans})
   console.log(id,spans.map(s=>s.parameter+' '+s.from+' -> '+s.to).join(', '))
 }
 }finally{fs.closeSync(fd)}
 plan.entries.sort((a,b)=>a.offset-b.offset)
 assert.equal(outputs.size,8)
 assert.equal(plan.entries.flatMap(e=>e.spans).length,11)
 const json=JSON.stringify(plan,null,2)
 const template=fs.readFileSync('../TacoBell-DriveThru/Sign.ps1','utf8')
 const prev=sha(fs.readFileSync('../TacoBell-DriveThru/Ranges.json'))
 const installer=template.replace(prev,sha(json)).replace('Taco Bell drive-thru signs','Taco Bell night lighting')
 assert(installer.includes(sha(json))&&installer.includes('Taco Bell night lighting'))
 fs.mkdirSync('Model',{recursive:true})
 for(let [file,b] of outputs)fs.writeFileSync(path.join('Model',file),b)
 fs.writeFileSync('Ranges.json',json)
 fs.writeFileSync('Sign.ps1',installer)
}
if(require.main===module)stage()
module.exports={cfg,locate,files,sha}
