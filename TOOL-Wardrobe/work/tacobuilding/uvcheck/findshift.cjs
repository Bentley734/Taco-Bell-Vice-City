const fs=require('fs'),path=require('path'),{model,groups,box,show}=require('../read.cjs'),{files}=require('../trim/palettes.cjs'),{diff,keys}=require('./far.json')
const models={}
const asset=id=>models[id]??=model(path.join(fs.globSync(path.resolve(__dirname,'extract/models/levels/*'+id))[0]||files(id).dir,'model.glb'))
const region=(ar)=>box(ar).map(([a,b])=>[a,b].map(x=>+x.toFixed(2)).join('..')).join(' ')
const uvbounds=(ar)=>region(ar.map(([x,y])=>[x,y,0])).replace(' 0..0','')
const configs={16225:['49f457010','fh_shl_05_c_slod','49c51c010',[14,15]],12626:['6be8e8010','nb_lel_01_str1_slod','6bb8cd010',[82,83]],373:['5b28f7010','tw5_11_structures_slod1','5b2305010',[37,38]]}
function binding(id,i){let {d,j}=asset(id),m=j.meshes[i],name=d.members[d.models[m.model].member],hash=diff[id][name][m.shader_index],t=keys[hash]||[]
return {name,hash,t}} 
function relevant(id,key){let {j}=asset(id);return j.meshes.map((m,i)=>i).filter(i=>binding(id,i).t[1]==key)}
function distinct(vs,step=.04){const a=new Map();for(let v of vs)a.set(v.map(x=>Math.round(x/step)).join(','),v);return [...a.values()]}
for(let [key,[id,name,near,nix]] of Object.entries(configs)){
 let src=distinct(nix.flatMap(i=>asset(near).geo(i).verts)),dest=distinct(relevant(id,key).filter(i=>binding(id,i).name===name).flatMap(i=>asset(id).geo(i).verts));
 let step=.1;console.log(key,src.length,dest.length)
 let dzmap=new Map()
 for(let a of src)for(let b of dest){let dz=Math.round((b[2]-a[2])/step);dzmap.set(dz,(dzmap.get(dz)||0)+1)}
 let zs=[...dzmap.entries()].sort((a,b)=>b[1]-a[1]).slice(0,15).map(x=>x[0])
 let found=[]
 for(let z of zs){let bins=new Map();for(let a of src)for(let b of dest){if(Math.round((b[2]-a[2])/step)!==z)continue;let dx=Math.round((b[0]-a[0])/step),dy=Math.round((b[1]-a[1])/step),k=dx*10000+dy;bins.set(k,(bins.get(k)||0)+1)}
 let best=0,key0;for(let [k,c] of bins)if(c>best){best=c;key0=k}let x=Math.round(key0/10000),y=key0-x*10000;found.push([best,x/10,y/10,z/10])}
 console.log(found.sort((a,b)=>b[0]-a[0]).slice(0,5))
}
