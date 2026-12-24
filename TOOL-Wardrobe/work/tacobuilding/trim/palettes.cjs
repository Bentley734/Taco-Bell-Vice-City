'use strict'
// Offsets are into the uncompressed, concatenated resource, including sys.bin.
// The hash is the embedded tint palette's key. Checked with SixNG's member-specific
// texture-users index and the original _COLOR0 blue component for each geometry.
// The other red (#bf1e2e) belongs to a separate prop and is intentionally excluded.
const fs = require('node:fs')
const path = require('node:path')
const assert = require('node:assert/strict')
const targets = {
  '69f4c5010':['nb_lel_01_ffood_01','4c53b974bd61be93',0x1e0700,{10:'b31e29',11:'b41d2a',12:'b41e2a'},{15:'da202d'}],
  '5aef38010':['tw5_11_ffood_01','c384fc0cee97456d',0x1ec000,{11:'b31d29',12:'b31e29',13:'b41d2a',14:'b41e2a'},{17:'da202c',18:'da202d'}],
  '479cd3010':['fh_shl_05_fastfood','13faac444b3ce103',0x1e4b00,{10:'b31e29'},{13:'da202c'}],
  '4ef7bf010':['lo_int1_02_lo_int1_fastfood_shell','684de9b5101c8c0d',0x193900,{14:'b31e29'},{16:'da202d'}],
  '6bb8cd010':['nb_lel_01_coffee_lod','ab3c6b2167f28b4e',0x882900,{},{3:'da202d'}],
  '5b2305010':['tw5_11_ffood_01_lod','1119eb7671569b71',0x2aac00,{},{1:'da202d'}],
  '49c51c010':['fh_shl_05_fastfood_lod','820b0a49a3acf18d',0xc6a00,{},{4:'da202c',5:'da202d'}],
  '4f4d80010':['lo_int1_02_lo_int1_fastfood_lod','a05df1af28a01cf2',0x230800,{},{2:'da202d'}],
  '4f56ae010':['lo_int1_02_sloda','c8f0c8bad1f33dd4',0x419f00,{},{4:'da202d'}]
}
const ids = Object.keys(targets)
function files(id){
  assert(Object.hasOwn(targets,id),'Unsupported storefront '+id)
  const root=path.resolve(__dirname,['69f4c5010','5aef38010','6bb8cd010'].includes(id)?'../sign/main':'extract')
  const models=path.join(root,'models/levels')
  const names=fs.readdirSync(models).filter(s=>s.endsWith('_'+id))
  assert.equal(names.length,1,'Missing or ambiguous model '+id)
  const dir=path.join(models,names[0])
  return {dir,raw:path.join(root,'raw/levels',names[0]+'.rsc'),json:path.join(dir,'model.json')}
}
function plan(id,raw,colors={trim:'702082',sign:'8b3dbc'}){
  id=id.replace(/^levels\.rpf@/,'').toLowerCase()
  const file=files(id),j=JSON.parse(fs.readFileSync(file.json,'utf8'))
  const [member,hash,base,trim,sign]=targets[id]
  assert.equal(j.source.id,'levels.rpf@'+id)
  assert(j.drawable.members.length?j.drawable.members.includes(member):j.name===member)
  const sys=fs.statSync(path.join(file.dir,'sys.bin')).size
  assert.equal(j.source.streams.reduce((n,s)=>n+s[2],0),raw.length,'Resource size differs')
  const e=j.drawable.embedded_textures.find(x=>x.data_off===base)
  assert(e && e.dxgi_format===29 && e.height===1 && e.mips===1 && e.swizzle==='verified')
  assert.equal(raw.readUInt32LE(e.struct_off+24),0x60000000+base)
  const key=raw.readUInt32LE(e.struct_off+48)-0x50000000
  assert(key>=0 && key+16<=sys)
  assert.equal(raw.readBigUInt64LE(key+8),BigInt('0x'+hash),'Unexpected embedded palette')
  const out=[]
  for(const [role,slots] of Object.entries({trim,sign})){
    if(colors[role]==null)continue
    const value=colors[role].replace(/^#/,'')
    assert(/^[a-f\d]{6}$/i.test(value),'Expected RGB hex')
    for(const [slot,hex] of Object.entries(slots)){
      const index=Number(slot),offset=sys+base+4*index
      assert(index<e.width)
      assert.equal(raw.toString('hex',offset,offset+4),hex+'ff',id+' palette index '+index+' differs')
      out.push({offset,before:Buffer.from(hex,'hex'),after:Buffer.from(value,'hex'),role,index,member})
    }
  }
  return out
}
module.exports={plan,ids,files}
if(require.main===module){
  for(const id of ids){
    const raw=fs.readFileSync(files(id).raw)
    console.log(id,plan(id,raw).map(p=>p.role+' '+p.index+' @0x'+p.offset.toString(16)).join(', '))
  }
}
