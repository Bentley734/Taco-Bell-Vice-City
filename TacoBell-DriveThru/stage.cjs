'use strict'
// This command only reads the game. Sign.ps1 applies the resulting delta ranges.
const fs=require('node:fs'),path=require('node:path'),z=require('node:zlib')
const assert=require('node:assert/strict'),{createHash}=require('node:crypto')
const {config,tb}=require('./base.cjs'),{specs}=require('./distance.cjs')
const {generate}=require('./drive.cjs'),{generateLow}=require('./lod.cjs')
const {compress}=require(tb+'/author/streams.cjs')
const sha=b=>createHash('sha256').update(b).digest('hex')
const here=name=>path.resolve(__dirname,name)
const previous=require('../TacoBell-Sign/Ranges.json')
const prior=new Map(previous.entries.map(e=>[e.offset,e]))
const jobs=[...Object.keys(config).map(id=>[id,generate]),...Object.keys(specs).map(id=>[id,generateLow])]
assert.equal(Object.keys(config).length,4)
assert.equal(Object.keys(specs).length,6)
assert.equal(new Set(jobs.map(([id])=>id)).size,10)
assert(!fs.existsSync(here('Original')),'Keep the existing installation and backups.')
const fd=fs.openSync(here('../levels.rpf'),'r')
const plan={archive:'levels.rpf',size:fs.fstatSync(fd).size,entries:[]}
const outputs=new Map()
let buffers=0,protectedBuffers=0

function readStream(stream){
  const [offset,length,u]=stream
  assert([offset,length,u].every(Number.isSafeInteger)&&offset>=0&&length>0&&offset+length<=plan.size&&u>0)
  const bytes=Buffer.alloc(length)
  assert.equal(fs.readSync(fd,bytes,0,length,offset),length)
  const originalHash=sha(bytes)
  const former=prior.get(offset)
  if(former){
    assert.equal(former.length,length)
    assert.equal(originalHash,former.installedHash,'Previous storefront update is missing or changed at '+offset)
  }
  const {buffer:raw,engine}=z.inflateSync(bytes,{info:true,maxOutputLength:u})
  assert.equal(raw.length,u)
  assert.equal(engine.bytesWritten,length)
  return {raw,originalHash,former}
}
function stageModel(id,build){
  const {asset,patches}=build(id),{model,dir}=asset
  assert.equal(model.source.id,'levels.rpf@'+id)
  const sys=fs.statSync(path.join(dir,'sys.bin')).size
  const streams=model.source.streams
  const parts=[],selected=[]
  let end=0
  for(const [index,stream] of streams.entries()){
    const start=end
    end+=stream[2]
    parts.push({index,stream,start,end,slices:[]})
  }
  for(const {offset,data} of patches){
    const index=model.drawable.buffers.findIndex(b=>b.gfx_off===offset)
    assert(index>=0&&Buffer.isBuffer(data),'Unrecognized buffer on '+id)
    const descriptor=model.drawable.buffers[index]
    const before=fs.readFileSync(path.join(dir,model.buffer_files[index]))
    assert.equal(data.length,descriptor.bytes,'Expected a complete buffer on '+id)
    assert.equal(before.length,data.length)
    if(before.equals(data))continue
    const start=sys+offset
    assert(Number.isSafeInteger(start)&&start>=sys&&start+data.length<=end)
    selected.push({index,start,before,data})
  }
  assert(selected.length,'No changed buffers for '+id)
  let cursor=sys
  for(const {index,start,before,data} of selected.sort((a,b)=>a.start-b.start)){
    assert(start>=cursor,'Overlapping model buffers on '+id)
    cursor=start+data.length
    let covered=0
    for(const part of parts){
      const left=Math.max(part.start,start),right=Math.min(part.end,cursor)
      if(right<=left)continue
      const lo=left-start,hi=right-start
      part.slices.push({index,at:left-part.start,before:before.subarray(lo,hi),after:data.subarray(lo,hi)})
      covered+=right-left
    }
    assert.equal(covered,data.length)
    buffers++
  }
  for(const {index,stream,slices} of parts){
    if(!slices.length)continue
    const [offset,length,u]=stream
    const {raw,originalHash,former}=readStream(stream),next=Buffer.from(raw)
    const spans=[]
    let pos=0
    for(const s of slices){
      const {at,before,after}=s
      assert(at>=pos&&at+after.length<=u)
      assert(raw.subarray(at,at+before.length).equals(before),'Live buffer differs from reference on '+id+' buffer '+s.index)
      if(before.equals(after))continue
      assert(next.subarray(pos,at).equals(raw.subarray(pos,at)))
      assert.equal(after.copy(next,at),after.length)
      pos=at+after.length
      spans.push({buffer:s.index,at,size:after.length,before:sha(before),after:sha(after)})
    }
    assert(next.subarray(pos).equals(raw.subarray(pos)))
    if(!spans.length)continue
    if(former){
      assert.equal(former.id,id)
      for(const p of former.spans){
        assert(!spans.some(s=>s.at<p.at+p.size&&s.at+s.size>p.at),'Would overwrite a previous storefront buffer on '+id)
        assert.equal(sha(next.subarray(p.at,p.at+p.size)),p.after)
        protectedBuffers++
      }
    }
    const file=id+'-'+index+'.z'
    const packed=compress(next,stream)
    const check=z.inflateSync(packed,{info:true,maxOutputLength:u})
    assert(packed.length===length&&check.engine.bytesWritten===length&&check.buffer.equals(next))
    plan.entries.push({id,offset,length,file,spans,originalHash,installedHash:sha(packed)})
    outputs.set(file,packed)
    console.log(file,'verified',length,'bytes,',spans.length,'buffer spans')
  }
}
try{
  assert.equal(plan.size,previous.size)
  for(const [id,build] of jobs)stageModel(id,build)
}finally{fs.closeSync(fd)}
assert.equal(new Set(plan.entries.map(e=>e.id)).size,jobs.length)
let pos=0
for(const e of plan.entries.sort((a,b)=>a.offset-b.offset)){
  assert(e.offset>=pos)
  pos=e.offset+e.length
}
const json=JSON.stringify(plan,null,2)
const installer=fs.readFileSync(tb+'/Exterior.ps1','utf8').replace('PLAN_DIGEST',sha(json))
  .replace("'..\\..'","'..'").replace("'Taco Bell'","'Model'")
  .replace('Taco Bell exterior','Taco Bell drive-thru signs')
  .replace('Americas,Threadline -ErrorAction',"Americas,Threadline,ViceLineStudio,'ViceLine Studio',game_scarlett_master -ErrorAction")
  .replace('Close the game and Threadline','Close the game and the editor')
assert(installer.includes(sha(json))&&installer.includes('Taco Bell drive-thru signs')&&
  installer.includes("Join-Path $PSScriptRoot '..'")&&installer.includes("Join-Path $PSScriptRoot 'Model'")&&
  installer.includes('game_scarlett_master -ErrorAction'),'Unexpected installer template')
assert(!fs.existsSync(here('Original')),'Keep the existing installation and backups.')
fs.mkdirSync(here('Model'),{recursive:true})
for(const [file,data] of outputs)fs.writeFileSync(here('Model/'+file),data)
fs.writeFileSync(here('Ranges.json'),json)
fs.writeFileSync(here('Sign.ps1'),installer)
console.log('Staged',buffers,'buffers across',jobs.length,'models and',outputs.size,'streams. Preserved',protectedBuffers,'storefront buffers.')
console.log('Manifest',sha(json))
