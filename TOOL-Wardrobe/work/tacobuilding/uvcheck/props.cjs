const fs=require('fs'),path=require('path'),{model,groups,box,show}=require('../read.cjs'),{files}=require('../trim/palettes.cjs'),{diff,keys}=require('./far.json')
const models={}
const asset=id=>models[id]??=model(path.join(fs.globSync(path.resolve(__dirname,'extract/models/levels/*'+id))[0]||files(id).dir,'model.glb'))
const region=(ar)=>box(ar).map(([a,b])=>[a,b].map(x=>+x.toFixed(2)).join('..')).join(' ')
const uvbounds=(ar)=>region(ar.map(([x,y])=>[x,y,0])).replace(' 0..0','')
const configs={16225:['49f457010','fh_shl_05_c_slod','49c51c010',[14,15]],12626:['6be8e8010','nb_lel_01_str1_slod','6bb8cd010',[82,83]],373:['5b28f7010','tw5_11_structures_slod1','5b2305010',[37,38]]}
function binding(id,i){let {d,j}=asset(id),m=j.meshes[i],name=d.members[d.models[m.model].member],hash=diff[id][name][m.shader_index],t=keys[hash]||[]
return {name,hash,t}} 
function relevant(id,key){let {j}=asset(id);return j.meshes.map((m,i)=>i).filter(i=>binding(id,i).t[1]==key)}
const align={
 '69f4c5010': [16,31,'6bb8cd010',83,'6be8e8010',[75.6,-57.4,-16.1]],
 '479cd3010':[33,26,'49c51c010',15,'49f457010',[22.5,14.4,-6.1]],
 '5aef38010':[2,3,'5b2305010',38,'5b28f7010',[-8,-55.1,-1.4]],
 '4ef7bf010':[31,22,'4f4d80010',28,'4f56ae010',[-59.66,-47.94,5.99]]
}
for(let [id,[sign,prop,lod,lsign,dst,shift]] of Object.entries(align)){
 let center=(v)=>box(v).map(([a,b])=>(a+b)/2)
 let a=asset(id).geo(sign).verts,b=asset(lod).geo(lsign).verts
 let A=center(a),B=center(b),delta=B.map((x,i)=>x-A[i])
 let p=asset(id).geo(prop),v=center(p.verts)
 console.log(id,'delta',delta.map(x=>x.toFixed(2)),'prop',region(p.verts))
 for(let [k,offset] of [[lod,delta],[dst,delta.map((x,i)=>x+shift[i])]]){
  let aim=v.map((x,i)=>x+offset[i])
  console.log('seek',k,aim.map(x=>x.toFixed(2)))
  for(let [i,m] of asset(k).j.meshes.entries()){
   let mat=binding(k,i)
   if(![373,12626,16225,17639,4106,11399,11358,11095].includes(mat.t[1]))continue
   let q=asset(k).geo(i),sets=groups(q)
   for(let s of sets){
    let vs=s.map(t=>q.verts[t])
    let near=vs.filter(v=>Math.hypot(...v.map((x,k)=>x-aim[k]))<2.4).length
    if(near>0)console.log(k,i,s[0],s.length,near,region(vs))
   }
  }
 }
}
