'use strict'
const fs=require('node:fs'),assert=require('node:assert/strict'),path=require('node:path'),z=require('node:zlib'),crypto=require('node:crypto')
const {model,groups,show}=require('../tacobuilding/read.cjs')
const {compress}=require('./streams.cjs')
const hash=b=>crypto.createHash('sha256').update(b).digest('hex')
const specs=[
 {id:'100876010',name:'int_ffd_5b_branding',target:'Upper wall accent',palette:'f9225c2662f4b0e1',mesh:0},
 {id:'1008eb010',name:'int_ffd_5b_details',target:'Window blind fabric',palette:'c42a7c8be1b1d560',mesh:2,shader:'84027b84',slots:{5:['ad4040',108]}},
 {id:'100924010',name:'int_ffd_5b_shell',target:'Painted wall return',palette:'61bd3bf2b6cce7c4',mesh:4,shader:'77d8ab27',slots:{4:['a52c2c',46],5:['a52f2f',2]}}
]
const purple='732c8c'
const pack=path.resolve(__dirname,'packed'),game=path.resolve(__dirname,'../../../levels.rpf')
const fromGame=process.argv.includes('--verify')
const fd=fs.openSync(game,'r')
const result={archive:'levels.rpf',size:fs.fstatSync(fd).size,entries:[],models:[]}
fs.mkdirSync(pack,{recursive:true})
const release=path.resolve(__dirname,'../../Taco Bell Interior')
for(const spec of specs){
 const key=spec.name+'_'+spec.id
 const dir=path.join(__dirname,'export/models/levels',key),f=model(path.join(dir,'model.glb'))
 const src=fs.readFileSync(path.join(__dirname,'export/raw/levels',key+'.rsc')),dest=Buffer.from(src)
 const sys=fs.statSync(path.join(dir,'sys.bin')).size
 assert.equal(f.j.source.id,'levels.rpf@'+spec.id)
 const [tex]=f.d.embedded_textures
 assert.equal(f.d.embedded_textures.length,1)
 assert(tex.dxgi_format===29 && tex.height===1 && tex.mips===1 && tex.swizzle==='verified')
 assert.equal(src.readUInt32LE(tex.struct_off+24),0x60000000+tex.data_off)
 const ptr=src.readUInt32LE(tex.struct_off+48)-0x50000000
 assert(ptr>=0&&ptr+16<=sys)
 assert.equal(src.readBigUInt64LE(ptr+8),BigInt('0x'+spec.palette))
 const base=sys+tex.data_off
 const stats={},areas=[],changes=[]
 if(spec.mesh===0)require('./panel.cjs')({f,src,dest,sys,dir,base,purple,areas,changes,spec})
 else {
 for (const mesh of f.j.meshes){
  const mat=f.j.materials[mesh.shader_index]
  if (!mat.textures.some(p=>p.param_name==='tintpalettetex'&&p.hash64===spec.palette))continue
  const geo=f.geo(f.g.meshes.findIndex(m=>m.name===mesh.name))
  const hit=k=>Object.hasOwn(spec.slots,geo.col[k][2])
  const points=geo.verts.filter((v,i)=>hit(i))
  if(!points.length)continue
  assert(mesh.tint_applied && mesh.shader_index===spec.mesh && mat.shader_name_hash===spec.shader)
  for(const tri of geo.tris)if(tri.some(hit))assert(tri.every(hit),'Mixed materials at paint boundary')
  for(const c of geo.col)if(Object.hasOwn(spec.slots,c[2]))stats[c[2]]=(stats[c[2]]||0)+1
  if(spec.mesh===2){
   for(let indices of groups(geo).filter(g=>g.some(hit))){
    assert(indices.every(hit)&&indices.length===12)
    areas.push(show(indices.map(k=>geo.verts[k])))
   }
  }else areas.push(show(points))
 }
 assert.equal(areas.length,spec.mesh===2?9:1)
 for(let [i,[color,expected]] of Object.entries(spec.slots)){
  const q=base+4*i
  assert.equal(stats[i],expected)
  assert(i<tex.width)
  assert.equal(src.toString('hex',q,q+4),color+'ff')
  dest.write(purple,q,3,'hex')
  changes.push({slot:+i,offset:q,before:color,after:purple,vertices:stats[i]})
 }
}
 const diff=src.reduce((n,v,i)=>n+(v!==dest[i]),0)
 if(spec.mesh!==0)assert.equal(diff,changes.reduce((s,c)=>s+[0,2,4].filter(k=>c.before.slice(k,k+2)!==purple.slice(k,k+2)).length,0))
 console.log(spec.target,stats,areas.length+' surfaces',diff+' byte differences')
 let pos=0
 for (const [idx,stream] of f.j.source.streams.entries()){
  const [offset,length,u]=stream,before=src.subarray(pos,pos+u),after=dest.subarray(pos,pos+u)
  pos+=u
  const live=Buffer.alloc(length)
  assert.equal(fs.readSync(fd,live,0,length,offset),length)
  if(before.equals(after)){assert(z.inflateSync(live).equals(before));continue}
  const file=spec.id+'-'+idx+'.z'
  const old=fromGame?fs.readFileSync(path.join(release,'Original',file)):live
  assert(z.inflateSync(old).equals(before),'Restored bytes differ')
  const packed=fromGame?live:compress(after,stream)
  const read=z.inflateSync(packed,{info:true})
  assert.equal(read.engine.bytesWritten,length)
  assert(read.buffer.equals(after))
  if(!fromGame)fs.writeFileSync(path.join(pack,file),packed)
  else assert(packed.equals(fs.readFileSync(path.join(release,'Taco Bell',file))))
  result.entries.push({offset,length,name:spec.name,file,originalHash:hash(old),installedHash:hash(packed)})
 }
 assert.equal(pos,src.length)
 result.models.push({name:spec.name,id:spec.id,target:spec.target,palette:spec.palette,areas,changes,rawHash:hash(dest),originalRawHash:hash(src)})
}
fs.closeSync(fd)
assert.equal(result.entries.length,5)
const exterior=JSON.parse(fs.readFileSync(path.resolve(__dirname,'../../Taco Bell Exterior/Ranges.json')))
for(const a of result.entries)for(const b of exterior.entries)assert(a.offset+a.length<=b.offset||a.offset>=b.offset+b.length)
if(fromGame){
 assert.deepEqual(result,JSON.parse(fs.readFileSync(path.join(release,'Ranges.json'))))
 console.log('Verified installed model colors and original backup contents.')
}else fs.writeFileSync(path.join(pack,'manifest.json'),JSON.stringify(result,null,2))
console.log('No overlap with the existing exterior patch.')
