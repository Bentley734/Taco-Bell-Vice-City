const fs=require('fs'),path=require('path'),{model,groups,box,show}=require('../read.cjs'),{files}=require('../trim/palettes.cjs'),diff=require('../trim/diff.json')
const models={}
const asset=id=>models[id]??=model(path.join(files(id).dir,'model.glb'))
const region=(ar)=>box(ar).map(([a,b])=>[a,b].map(x=>+x.toFixed(2)).join('..')).join(' ')
const uvbounds=(ar)=>region(ar.map(([x,y])=>[x,y,0])).replace(' 0..0','')
const keys={'a1f4fb8cd79483b1':[1,11095,1024,1024],'a2b3b9c035e5c5f8':[0,11358,512,512],'ff66e69e496aeca2':[2,17639,512,512],'a4be581f703ede73':[3,11399,512,512],'3ab7e0d5d6b0d460':[0,4106,256,512]}
const A=asset('4f4d80010'),B=asset('4f56ae010')
const shift=box(B.geo(34).verts).map(([x,y],i)=>{let [x1,y1]=box(A.geo(28).verts)[i];return (x-x1+y-y1)*.5})
const moved=(v)=>v.map((x,i)=>x+shift[i])
const pts=A.geo(24).verts.map(moved).concat(A.geo(25).verts.map(moved))
const key=(p)=>p.map(x=>Math.floor(x)).join(',')
let grid={}; for(let p of pts)(grid[key(p)]??=[]).push(p)
const nearDist=(u)=>{let d=1e3;const [x,y,z]=u.map(Math.floor);for(let i=x-1;i<=x+1;i++)for(let j=y-1;j<=y+1;j++)for(let k=z-1;k<=z+1;k++)for(let v of grid[[i,j,k].join(',')]||[]){let s=(u[0]-v[0])**2+(u[1]-v[1])**2+(u[2]-v[2])**2;if(s<d)d=s}return Math.sqrt(d)}
const nearCache=new Map()
function getDists(i){if(!nearCache.has(i))nearCache.set(i,B.geo(i).verts.map(nearDist));return nearCache.get(i)}
let bb=box(pts),inFoot=p=>p.every((v,k)=>v>=bb[k][0]-.08&&v<=bb[k][1]+.08)
let ext=(x,y)=>[x<0?Math.floor(x):Math.floor(x),Math.floor(y)]
let evalSets=(i)=>{let a=B.geo(i),ds=getDists(i),sets=groups(a).map(s=>({verts:s,n:s.length,near:s.filter(t=>ds[t]<.12).length,inside:s.filter(t=>inFoot(a.verts[t])).length,loc:region(s.map(t=>a.verts[t])),uv:uvbounds(s.map(t=>a.uv[t].map(v=>1024*(v-Math.floor(v)))))}));sets.sort((a,b)=>b.n-a.n);return sets}
const outputs={}
for(let id of ['49c51c010','4f4d80010','5b2305010','4f56ae010','6bb8cd010']){
  let {d,j,g,geo}=asset(id)
  for(let [i,m] of j.meshes.entries()){
    let name=d.members[d.models[m.model].member],hash=diff[id][name][m.shader_index]
    if(!keys[hash])continue
    let [pack,key,w,h]=keys[hash],a=geo(i)
    let out=outputs[key]??={width:w,height:h,pack:'ttdb_maps_'+pack+'_7.ttpf',key,hash,triangles:[],other:[],ranges:[]}
    let part={id,mesh:i,name,shader:m.shader_index,from:out.triangles.length,otherStart:out.other.length}
    let uv=a.uv.map(([x,y])=>[x*w,y*h])
    let bad=0,max=0,deg=0;
    const road=new Set()
    // The freestanding Taco Bomb pylons are outside the restaurant footprint.
    // Match their trigger geometry and both sides of each raised sign by location.
    if(key===11095&&id==='4f56ae010'&&(i===26||i===35)){
      for(let s of groups(a)){
        const vs=s.map(v=>a.verts[v])
        if(vs.some(([x,y,z])=>z>10&&x>-95&&x<10&&y<-65))for(let v of s)road.add(v)
      }
    }
    for(let tri of a.tris){
      let eligible=key!=11095||id==='4f56ae010'&&tri.every(t=>inFoot(a.verts[t])||road.has(t))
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

