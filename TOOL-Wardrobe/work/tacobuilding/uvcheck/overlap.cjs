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
const blocks={373:[[548,500,555,511],[572,392,609,403]],12626:[[316,472,351,475],[724,92,747,95]]}
for(let [key,boxes] of Object.entries(blocks)){
 let o=require('./'+key+'.json'),{width:w,height:h}=o, [id,name]=configs[key],{evalSets}=metrics(key)
 for(let r of o.ranges){
  let a=asset(r.id).geo(r.mesh),uv=a.uv.map(([x,y])=>[x*w,y*h]),sets=evalSets(r.mesh),setNum=[]
  sets.forEach((s,i)=>s.verts.forEach(v=>setNum[v]=i))
  let other=new Set(o.other.slice(r.otherStart,r.otherStart+r.otherCount).map(x=>x.join(',')))
  let matches=boxes.map(()=>new Map())
  for(let [triN,tri] of a.tris.entries()){
   const xy=tri.flatMap(v=>uv[v]),[a1,b1,a2,b2,a3,b3]=xy,dx=Math.floor((a1+a2+a3)/3/w)*w,dy=Math.floor((b1+b2+b3)/3/h)*h,q=xy.map((v,j)=>+(v-(j%2?dy:dx)).toFixed(4)),[ax,ay,bx,by,cx,cy]=q
   if(!other.has(q.join(',')))continue
   let x1=Math.min(ax,bx,cx),x2=Math.max(ax,bx,cx),y1=Math.min(ay,by,cy),y2=Math.max(ay,by,cy)
   for(let [i,[l,t,r,b]] of boxes.entries())if(x1<r+2&&x2>l-1&&y1<b+2&&y2>t-1){
    let dist=Infinity,n=0,bg=0
    function seg(i,j,x,y,u,v){const a=u-x,c=v-y,d=Math.max(0,Math.min(1,((i-x)*a+(j-y)*c)/(a*a+c*c||1)));return (i-x-d*a)**2+(j-y-d*c)**2}
    for(let y=t+.5;y<=b+.5;y++)for(let x=l+.5;x<=r+.5;x++){
     let e=(bx-ax)*(y-ay)-(by-ay)*(x-ax),f=(cx-bx)*(y-by)-(cy-by)*(x-bx),g=(ax-cx)*(y-cy)-(ay-cy)*(x-cx)
     let d=Math.min(seg(x,y,ax,ay,bx,by),seg(x,y,bx,by,cx,cy),seg(x,y,cx,cy,ax,ay))
     if((e>0&&f>0&&g>0)||(e<0&&f<0&&g<0)){n++;d=0}
     if(d<=.65)bg++
     dist=Math.min(dist,d)
    }
    if(dist>2.5)continue
    let sn=setNum[tri[0]],m=matches[i].get(sn)||{n:0,bg:0,dist:10,ts:[],uv:[],verts:[]};m.n+=n;m.bg+=bg;m.dist=Math.min(m.dist,dist);m.ts.push(triN);m.uv.push([ax,ay],[bx,by],[cx,cy]);m.verts.push(...tri.map(t=>a.verts[t]));matches[i].set(sn,m)
   }
  }
  for(let [i,map] of matches.entries())for(let [sn,m] of map){
   console.log(key,i,r.mesh,sn,'pixels',m.n,'close',m.bg,'tris',m.ts.length,'uv',uvbounds(m.uv),'at',region(m.verts),'isle',sets[sn].loc)
  }
 }
}
