'use strict'
const {open}=require('../tacobuilding/sign/mesh.cjs')
const assert=require('node:assert/strict')
// Retain the existing material and its maps. Use the existing local tint binding
// of the same type, keep the other four mesh islands on neutral white, and point
// only the four panel vertices at white fabric with their own purple multiplier.
module.exports=function({f,src,dest,sys,dir,base,purple,areas,changes,spec}){
 const d=f.d,p=f.geo(0)
 const s=d.shaders[0], tint=d.shaders[17]
 assert.equal(s.name_hash,tint.name_hash)
 assert.deepEqual(s.param_hashes,tint.param_hashes)
 assert.equal(f.j.materials[0].shader_name_hash,'bcf03fc1')
 assert.equal(s.textures[0].hash64,'e017892000799099')
 assert.equal(f.j.materials[17].tint_weight.full_palette,true)
 const ref=(off,size=8)=>{
    let n=Number(src.readBigUInt64LE(off))-0x50000000
    assert(n>0&&n+size<=sys)
    return n
 }
 const palette=tint.textures.find(x=>x.hash64==spec.palette)
 assert(palette.param===2 && palette.param_hash==='2c8d7182' && !s.textures.some(t=>t.param===2))
 const at=ref(s.record_off+16,48)+16,existing=ref(tint.record_off+16,48)+16
 assert.equal(src.readBigUInt64LE(at),0n)
 assert.equal(src.readBigUInt64LE(ref(ref(existing,80)+48,16)+8),BigInt('0x'+spec.palette))
 src.copy(dest,at,existing,existing+8)
 for(const [hash,off,expected] of [['98c98378',8,-1],['ff11711d',48,1]]){
  const a=ref(ref(s.record_off+8),64)+off, b=ref(ref(tint.record_off+8),64)+off
  for(const shader of [s,tint])assert(shader.constants.some(t=>t.hash===hash&&t.offset===off))
  assert.equal(src.readFloatLE(a),expected);assert.equal(src.readFloatLE(b),0)
  src.copy(dest,a,b,b+4)
 }
 assert.equal(src.toString('hex',base+11*4,base+13*4),'ffffffffffbbffff')
 for (const [i,mat] of f.j.materials.entries())if(mat.textures.some(t=>t.hash64===spec.palette))assert(!f.geo(i).col.some(c=>c[2]===12))
 dest.write(purple,base+12*4,3,'hex')
 const obj=open(dir).mesh(0)
 const vb=sys+obj.vertexOffset
 assert.equal(p.verts.length,300)
 assert(src.subarray(vb,vb+obj.vb.length).equals(obj.vb))
 assert.equal(p.tris.filter(t=>t.every(i=>i>=296)).length,2)
 assert(!p.tris.some(t=>t.some(i=>i>=296)&&t.some(i=>i<296)))
 for(let k=0;k<300;k++){
   const uv=p.uv[k],c=p.col[k],wall=k>=296
   assert(c[2]===255)
   obj.setAttr('_COLOR0',k,[c[0],c[1],wall?12:11,c[3]])
   if(wall){
    assert(p.verts[k][0]<-13.89&&uv[0]>.86&&uv[0]<.93&&uv[1]>.67&&uv[1]<.74)
    obj.setAttr('TEXCOORD_0',k,[uv[0]-.3943,uv[1]+.1935])
   }
 }
 obj.vb.copy(dest,vb)
 areas.push('Upper window wall, -13.9057..-13.8978 1.5303..3.0493 0.7441..2.309')
 changes.push({slot:12,offset:base+12*4,before:'ffbbff',after:purple,vertices:4})
}
