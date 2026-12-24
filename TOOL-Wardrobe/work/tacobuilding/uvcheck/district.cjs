const fs=require('fs'),path=require('path'),{model,groups,box,show}=require('../read.cjs'),{files}=require('../trim/palettes.cjs'),{diff,keys}=require('./far.json')
const models={}
const asset=id=>models[id]??=model(path.join(fs.globSync(path.resolve(__dirname,'extract/models/levels/*'+id))[0]||files(id).dir,'model.glb'))
const region=(ar)=>box(ar).map(([a,b])=>[a,b].map(x=>+x.toFixed(2)).join('..')).join(' ')
const uvbounds=(ar)=>region(ar.map(([x,y])=>[x,y,0])).replace(' 0..0','')
const configs={16225:['49f457010','fh_shl_05_c_slod','49c51c010',[14,15]],12626:['6be8e8010','nb_lel_01_str1_slod','6bb8cd010',[82,83]],373:['5b28f7010','tw5_11_structures_slod1','5b2305010',[37,38]]}
function binding(id,i){let {d,j}=asset(id),m=j.meshes[i],name=d.members[d.models[m.model].member],hash=diff[id][name][m.shader_index],t=keys[hash]||[]
return {name,hash,t}} 
function relevant(id,key){let {j}=asset(id);return j.meshes.map((m,i)=>i).filter(i=>binding(id,i).t[1]==key)}
const deltas={12626:[75.6,-57.4,-16.1],373:[-8,-55.1,-1.4],16225:[22.5,14.4,-6.1]}
function metrics(key,shift=deltas[key]){
 const [id,name,near,nix]=configs[key]
 const moved=(v)=>v.map((x,i)=>x+shift[i])
 const pts=nix.flatMap(i=>asset(near).geo(i).verts.map(moved))
 let grid={}; for(let p of pts)(grid[p.map(Math.floor).join(',')]??=[]).push(p)
 const nearDist=(u)=>{let d=1e3;const [x,y,z]=u.map(Math.floor);for(let i=x-1;i<=x+1;i++)for(let j=y-1;j<=y+1;j++)for(let k=z-1;k<=z+1;k++)for(let v of grid[[i,j,k].join(',')]||[]){let s=(u[0]-v[0])**2+(u[1]-v[1])**2+(u[2]-v[2])**2;if(s<d)d=s}return Math.sqrt(d)}
 let bb=box(pts),inFoot=p=>p.every((v,k)=>v>=bb[k][0]-.16&&v<=bb[k][1]+.16)
 let evalSets=(i)=>{let a=asset(id).geo(i),ds=a.verts.map(nearDist),sets=groups(a).map(s=>({verts:s,n:s.length,near:s.filter(t=>ds[t]<.2).length,inside:s.filter(t=>inFoot(a.verts[t])).length,loc:region(s.map(t=>a.verts[t])),uv:uvbounds(s.map(t=>a.uv[t].map(v=>(key==16225?512:1024)*(v-Math.floor(v)))))}));sets.sort((a,b)=>b.n-a.n);return sets}
 return {pts,bb,inFoot,evalSets,nearDist}
}
const outputs={}
for(let [target,[id,base]] of Object.entries(configs)){
  let {inFoot,evalSets}=metrics(target)
  let {d,j,g,geo}=asset(id)
  for(let [i,m] of j.meshes.entries()){
    let name=d.members[d.models[m.model].member],hash=diff[id][name][m.shader_index]
    if(keys[hash]?.[1]!=target||keys[hash]?.[0]!=({16225:3,12626:5,373:6})[target])continue
    let [pack,key,w,h]=keys[hash],a=geo(i)
    let out=outputs[key]??={width:w,height:h,pack:'ttdb_maps_'+pack+'_7.ttpf',key,hash,triangles:[],other:[],ranges:[]}
    let part={id,mesh:i,name,shader:m.shader_index,from:out.triangles.length,otherStart:out.other.length}
    let uv=a.uv.map(([x,y])=>[x*w,y*h])
    let bad=0,max=0,deg=0;
    const include=new Set(evalSets(i).filter(s=>name===base&&(s.near>0||target==373&&(i===33||s.verts.every(v=>Math.abs(a.verts[v][0]+41)<3&&Math.abs(a.verts[v][1]+54)<4))||target==12626&&i===57||target==16225&&s.verts.every(v=>Math.abs(a.verts[v][0]+8)<1.2&&Math.abs(a.verts[v][1]+5)<4))).flatMap(s=>s.verts))
    for(let tri of a.tris){
      let eligible=tri.every(t=>include.has(t))
      let coords=tri.flatMap(v=>uv[v]),[x1,y1,x2,y2,x3,y3]=coords;
      let fx=Math.floor((x1+x2+x3)/(3*w)),fy=Math.floor((y1+y2+y3)/(3*h))
      let span=Math.max(Math.abs(x1-x2)/w,Math.abs(x1-x3)/w,Math.abs(y1-y2)/h,Math.abs(y1-y3)/h)
      if(span>.8)bad++;max=Math.max(max,span)
      if(Math.abs((x1-x2)*(y1-y3)-(x1-x3)*(y1-y2))<.005)deg++
      let xy=coords.map((c,k)=>+(c-(k%2?h*fy:w*fx)).toFixed(4));
      ;(eligible?out.triangles:out.other).push(xy)
    }
    out.ranges.push({...part,count:out.triangles.length-part.from,otherCount:out.other.length-part.otherStart})
    console.log(key,id,i,out.triangles.length-part.from,out.other.length-part.otherStart,bad,deg,+max.toFixed(2))
  }
}
for(let [key,out] of Object.entries(outputs))fs.writeFileSync(path.join(__dirname,key+'.json'),JSON.stringify(out))

