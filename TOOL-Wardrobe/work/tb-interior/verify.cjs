'use strict'
const assert=require('node:assert/strict'),fs=require('fs'),path=require('path')
const {model}=require('../tacobuilding/read.cjs')
process.chdir(__dirname)
let {report}=JSON.parse(fs.readFileSync('../tacobuilding/author/check-YFEg0o/report.json'))
let plan=JSON.parse(fs.readFileSync('packed/manifest.json'))
const purple=[44,6,67,255]
for(const r of report){
 let s=plan.models.find(x=>x.id===r.id.split('@')[1])
 assert.equal(s.rawHash,r.rawHash)
 let before=model(path.resolve('export/models/levels/'+s.name+'_'+s.id+'/model.glb')),after=model(r.model)
 assert.equal(before.j.meshes.length,after.j.meshes.length)
 let purpleCount=0
 for(let i=0;i<r.meshes;i++){
   const a=before.geo(i),b=after.geo(i)
   assert.deepEqual(a.verts,b.verts);assert.deepEqual(a.tris,b.tris);assert.deepEqual(a.normal,b.normal)
   assert.deepEqual(a.uv2,b.uv2);assert.deepEqual(a.col1,b.col1)
   if(i===0&&s.id==='100876010'){
     assert(after.j.materials[i].tint_weight.full_palette)
     assert.equal(after.j.materials[i].textures.filter(t=>t.param_name=='tintpalettetex')[0].hash64,s.palette)
     for(let k=0;k<300;k++){
       if(k<296){assert.deepEqual(a.uv[k],b.uv[k]);assert.deepEqual(b.ink[k],[255,255,255,255])}
       else {assert.deepEqual(b.ink[k],purple);assert(b.uv[k][0]>.46&&b.uv[k][0]<.54&&b.uv[k][1]>.86&&b.uv[k][1]<.94);purpleCount++}
     }
   }else{
     assert.deepEqual(a.uv,b.uv);assert.deepEqual(a.col,b.col)
     for(let k=0;k<a.ink.length;k++){
        if(a.ink[k].join()==b.ink[k].join())continue
        assert.deepEqual(b.ink[k],purple);purpleCount++
     }
   }
 }
 assert.equal(purpleCount,s.changes.reduce((n,c)=>n+c.vertices,0))
 console.log(s.target, purpleCount, 'tinted vertices, geometry and other surfaces preserved')
}
for(let id of [5543,8944,16233,2427]){
 let j=JSON.parse(fs.readFileSync('../tb-blind-research/'+id+'-wall.json'))
 const dst=fs.readFileSync('distant/'+id+'-0.rgba'),old=fs.readFileSync('booth/'+id+'-0.rgba')
 for(let l=0;l<7;l++)assert(fs.readFileSync('distant/'+id+'-'+l+'.rgba').equals(fs.readFileSync('booth/'+id+'-'+l+'.expected')))
 for(const [name,n,x,y,u,v] of j.types){
  if(!['wall','blind'].includes(name))continue
  let hits=0,changed=0
  for(let i=0;i<65536;i++){
   let a=i%256+.5,b=(i>>8)+.5
   if(a<x||a>u||b<y||b>v)continue
   let [r,g,bl]=old.subarray(4*i,4*i+3)
   if(r>g*1.45&&r>bl*1.45&&bl>=g*.8&&r-g>17){
     hits++;if(dst[4*i+2]>dst[4*i]+5)changed++
   }
  }
  console.log('Distant',id,name,changed,'/',hits)
  assert(hits>0&&hits===changed)
 }
}
