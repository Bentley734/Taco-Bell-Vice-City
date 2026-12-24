'use strict'
// Read-only check of slot coverage using the per-member material bindings. In
// drawable dictionaries, global glTF material indices can alias other members.
const fs=require('node:fs')
const path=require('node:path')
const zlib=require('node:zlib')
const readline=require('node:readline')
const assert=require('node:assert/strict')
const {plan,ids,files}=require('./palettes.cjs')
const report=path.resolve(__dirname,'../../objectindex/cache/index/texture_users.jsonl.gz')

async function bindings(){
  const rows=readline.createInterface({input:fs.createReadStream(report).pipe(zlib.createGunzip()),crlfDelay:Infinity})
  const mats=[],uses=new Map()
  for await (const line of rows) {
    if(line.includes('"m":')){
      const tint=line.includes('tintpalettetex') && JSON.parse(line).m[1].find(([slot])=>slot==='tintpalettetex')
      mats.push(tint?tint[1]:null)
    }else if(ids.some(id=>line.includes('levels.rpf@'+id))){
      const row=JSON.parse(line)
      uses.set(row.id.split('#')[0]+'#'+row.name,row.mats.map(i=>mats[i]))
    }
  }
  return uses
}

function rawColors(dir,file='model.glb') {
  const glb=fs.readFileSync(path.join(dir,file))
  const length=glb.readUInt32LE(12),g=JSON.parse(glb.toString('utf8',20,20+length))
  return name=>{
    const primitive=g.meshes.find(m=>m.name===name).primitives[0]
    const a=g.accessors[primitive.attributes._COLOR0],v=g.bufferViews[a.bufferView]
    assert.equal(a.componentType,5121)
    assert.equal(a.type,'VEC4')
    const start=28+length+(v.byteOffset||0)+(a.byteOffset||0)
    return Array.from({length:a.count},(_,i)=>glb[start+i*(v.byteStride||4)+2])
  }
}

async function check(){
  const uses=await bindings()
  const summary=[]
  for(const id of ids){
    const {raw,json,dir}=files(id),resource=fs.readFileSync(raw),j=JSON.parse(fs.readFileSync(json,'utf8'))
    const read=rawColors(dir),readParts=j.parts_glb?rawColors(dir,j.parts_glb):null
    const rows=plan(id,resource),slots=new Map(rows.map(r=>[r.index,r]))
    const first=rows[0]
    const sys=fs.statSync(path.join(dir,'sys.bin')).size
    const e=j.drawable.embedded_textures.find(x=>x.data_off+sys+4*first.index===first.offset)
    const key=resource.readUInt32LE(e.struct_off+48)-0x50000000
    const hash=resource.readBigUInt64LE(key+8).toString(16).padStart(16,'0')
    const hit=new Set()
    for(const mesh of j.meshes){
      const member=j.drawable.members[j.drawable.models[mesh.model].member]||j.name
      const palettes=uses.get(j.source.id+'#'+member)
      assert(palettes && mesh.shader_index<palettes.length,'Missing material binding '+member)
      if(palettes[mesh.shader_index]!==hash)continue
      assert.equal(member,first.member,'Shared palette across members')
      const colors=(mesh.lod==null?readParts:read)(mesh.name)
      const counts={}
      for (const index of colors){
        if(!slots.has(index))continue
        const slot=slots.get(index)
        hit.add(index)
        counts[slot.role]=(counts[slot.role]||0)+1
      }
      if(Object.keys(counts).length)summary.push([id,member,mesh.name,JSON.stringify(counts)])
    }
    assert.equal(hit.size,slots.size,'Unused palette slot '+id)
  }
  console.log(summary.map(v=>v.join('\t')).join('\n'))
}
check().catch(e=>{console.error(e);process.exitCode=1})
