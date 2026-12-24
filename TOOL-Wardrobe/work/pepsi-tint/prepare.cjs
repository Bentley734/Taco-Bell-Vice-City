'use strict'
// Read source in read-only mode. All generated files and tests live in this scratch folder.
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict')
const { inflateSync } = require('node:zlib'), { createHash } = require('node:crypto'), {spawnSync} = require('node:child_process')
const { model } = require('../tacobuilding/read.cjs'), { compress } = require('../tb-interior/streams.cjs')
process.chdir(__dirname)
const src = '../pepsi-model/ex/models/levels/prop_am_drinks_dispenser_247_01a_batchlod_fc8cb5010'
const { j, geo } = model(src+'/model.glb'), id='levels.rpf@fc8cb5010'
assert.equal(j.source.id,id)
assert.equal(j.name,'prop_am_drinks_dispenser_247_01a_batchlod')
assert.equal(j.drawable.members.length,0)
assert.equal(j.meshes.length,1)
assert.equal(j.materials.length,1)
assert.deepEqual(j.source.streams,[[67793276944,1016,2832],[67793277968,1579,3072]])
const f=geo(0), indices=f.col.flatMap((c,i)=>c[2]===2?[i]:[])
assert.deepEqual(indices,[56,57,58,59])
const tris=f.tris.filter(t=>t.some(i=>indices.includes(i)))
assert.equal(tris.length,2)
assert(tris.flat().every(i=>indices.includes(i)))
assert(indices.every(i=>f.verts[i][1]<-.45&&f.verts[i][2]>.42&&f.verts[i][2]<.53))
const sha=b=>createHash('sha256').update(b).digest('hex')
const fd=fs.openSync('../../../levels.rpf','r')
const read=(off,n)=>{let b=Buffer.alloc(n); assert.equal(fs.readSync(fd,b,0,n,off),n); return b}
const size=fs.fstatSync(fd).size
const [a,b]=j.source.streams
const system=read(a[0],a[1]),before=read(b[0],b[1]),sys=inflateSync(system),gfx=inflateSync(before)
assert.equal(sys.length,a[2]); assert.equal(gfx.length,b[2]); assert(sys.equals(fs.readFileSync(src+'/sys.bin')))
assert.deepEqual(j.drawable.embedded_textures.length,1)
const p=j.drawable.embedded_textures[0]
assert.equal(p.swizzle,'verified'); assert.equal(p.format,'R8G8B8A8_UNORM_SRGB')
assert.equal(p.data_off,2816); assert.equal(p.struct_off,1136); assert.equal(p.height,1); assert.equal(p.width,13)
assert.equal(sys.readUInt32LE(p.struct_off+24),0x60000000+p.data_off)
const pointer=sys.readUInt32LE(p.struct_off+48)-0x50000000
assert.equal(sys.readBigUInt64LE(pointer+8).toString(16),'e7f2a2c4da061a56')
assert.equal(gfx.subarray(2816,2828).toString('hex'),'4d4e4eff3a3737ffb15d65ff')
const next=Buffer.from(gfx)
next.write('1033c5',p.data_off+2*4,3,'hex')
const after=compress(next,b),encoded=inflateSync(after,{info:true,maxOutputLength:b[2]})
assert.equal(after.length,b[1]);assert.equal(encoded.engine.bytesWritten,after.length)
assert(encoded.buffer.equals(next))
assert.deepEqual(Array.from(gfx.keys()).filter(i=>gfx[i]!==encoded.buffer[i]),[2824,2825,2826])
// Prove a fresh index, extraction and model rendering see only the targeted tint change.
const tmp=fs.mkdtempSync(path.join(__dirname,'validation-'))
const start=a[0]-a[0]%4096,lead=read(0,0x1d000),slice=read(start,4096)
fs.closeSync(fd)
const run=args=>{
  const proc=spawnSync(path.resolve('../../tools/sixng/sixng.exe'),[...args,'--game',tmp,'--work',path.join(tmp,'cache'),'--quiet'],{cwd:tmp,windowsHide:true,encoding:'utf8',maxBuffer:2e6})
  if(proc.error)throw proc.error
  assert.equal(proc.status,0,proc.stderr+' '+proc.stdout)
  const {ok,result}=JSON.parse(proc.stdout)
  assert(ok); return result
}
const projected=Buffer.from(slice);after.copy(projected,b[0]-start)
const fixture=Buffer.concat([lead,projected])
fs.writeFileSync(path.join(tmp,'levels.rpf'),fixture,{flag:'wx'})
run(['index','levels'])
const srcid=(lead.length+a[0]-start).toString(16)
const test=run(['extract','levels','--out',path.join(tmp,'ex'),'--raw','--id',srcid])
assert.equal(test.exported,1);assert.equal(test.error_count,0)
const exported=JSON.parse(fs.readFileSync(path.join(tmp,'ex','manifest.jsonl'),'utf8').trim())
assert.equal(exported.status,'ok')
const actual=fs.readFileSync(path.join(tmp,'ex',exported.files.find(x=>x.endsWith('.rsc'))))
assert(actual.equals(Buffer.concat([sys,next])))
const decoded=model(path.join(tmp,'ex',exported.files.find(x=>x.endsWith('model.glb'))))
const g=decoded.geo(0)
for(let prop of ['verts','tris','col','col1','uv','uv2','normal'])assert.deepEqual(f[prop],g[prop])
const changes=f.ink.flatMap((v,i)=>v.join()===g.ink[i].join()?[]:[i])
assert.deepEqual(changes,indices)
for(let i of indices){assert.deepEqual(f.ink[i],[112,28,33,255]);assert.deepEqual(g.ink[i],[1,8,142,255])}
const meta={size,offset:b[0],length:b[1],sysOffset:a[0],sysLength:a[1],sysHash:sha(system),originalHash:sha(before),installedHash:sha(after)}
const info={id,name:j.name,palette:'e7f2a2c4da061a56',rgb:'#1033C5',changedVertices:indices,affectedTriangles:tris,unrelatedVertices:f.verts.length-indices.length,range:meta}
console.log(info)
fs.writeFileSync(path.join(tmp,'report.json'),JSON.stringify(info,null,2))
fs.writeFileSync('plan.json',JSON.stringify(meta,null,2))
fs.writeFileSync('blue.z',after)
