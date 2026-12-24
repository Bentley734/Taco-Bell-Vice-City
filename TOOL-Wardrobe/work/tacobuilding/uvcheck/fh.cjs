const fs=require('fs'),path=require('path'),{model,groups,box,show}=require('../read.cjs'),{files}=require('../trim/palettes.cjs'),{diff,keys}=require('./far.json')
const models={}
const asset=id=>models[id]??=model(path.join(fs.globSync(path.resolve(__dirname,'extract/models/levels/*'+id))[0]||files(id).dir,'model.glb'))
const region=(ar)=>box(ar).map(([a,b])=>[a,b].map(x=>+x.toFixed(2)).join('..')).join(' ')
const uvbounds=(ar)=>region(ar.map(([x,y])=>[x,y,0])).replace(' 0..0','')
const configs={16225:['49f457010','fh_shl_05_c_slod','49c51c010',[14,15]],12626:['6be8e8010','nb_lel_01_str1_slod','6bb8cd010',[82,83]],373:['5b28f7010','tw5_11_structures_slod1','5b2305010',[37,38]]}
function binding(id,i){let {d,j}=asset(id),m=j.meshes[i],name=d.members[d.models[m.model].member],hash=diff[id][name][m.shader_index],t=keys[hash]||[]
return {name,hash,t}} 
function relevant(id,key){let {j}=asset(id);return j.meshes.map((m,i)=>i).filter(i=>binding(id,i).t[1]==key)}
function samples(id,ix,w,h,bgra){
 let a=asset(id).geo(ix),uv=a.uv.map(([x,y])=>[x*w,y*h]),samples=new Map()
 for(let [k,t] of a.tris.entries()){
 let [ax,ay,bx,by,cx,cy]=t.flatMap(v=>uv[v]),det=(by-cy)*(ax-cx)+(cx-bx)*(ay-cy)
 if(Math.abs(det)<.001)continue
 let [l,r,T,b]=[Math.floor(Math.min(ax,bx,cx)),Math.ceil(Math.max(ax,bx,cx)),Math.floor(Math.min(ay,by,cy)),Math.ceil(Math.max(ay,by,cy))]
 for(let y=T;y<b;y++)for(let x=l;x<r;x++){
   let x0=((x%w)+w)%w,y0=((y%h)+h)%h,o=y0*w+x0
   let bl=bgra[4*o],g=bgra[4*o+1],red=bgra[4*o+2],alpha=bgra[4*o+3]
   if(alpha<100||red<g+27||red<bl+20||bl<g-10)continue
   let u=((by-cy)*(x+.5-cx)+(cx-bx)*(y+.5-cy))/det,v=((cy-ay)*(x+.5-cx)+(ax-cx)*(y+.5-cy))/det
   if(u<0||v<0||u+v>1)continue
   let p=a.verts[t[0]].map((k,i)=>k*u+a.verts[t[1]][i]*v+a.verts[t[2]][i]*(1-u-v))
   if(!samples.has(o))samples.set(o,[]);samples.get(o).push(p)
 }
 }
 return samples
}
function cluster(map,w,h){
 let unseen=new Set(map.keys()),out=[]
 for(let pixel of map.keys()){if(!unseen.has(pixel))continue
 let q=[pixel];unseen.delete(pixel)
 for(let a of q){let x=a%w,y=(a/w)|0;for(let i=-2;i<=2;i++)for(let j=-2;j<=2;j++){if(x+i<0||x+i>=w)continue;let k=a+i+j*w;if(unseen.delete(k))q.push(k)}}
 if(q.length>5)out.push({pixel:q,loc:q.flatMap(o=>map.get(o)),bbox:uvbounds(q.map(o=>[o%w,(o/w)|0]))})
 }
 return out.sort((a,b)=>b.pixel.length-a.pixel.length)
}
let key=16225,bgra=fs.readFileSync(path.resolve(__dirname,'../distance/'+key+'.bgra'))
let mm=samples('49f457010',47,512,512,bgra),sets=cluster(mm,512,512)
let hi=asset('479cd3010').geo(11),boxes=groups(hi).map(s=>box(s.map(t=>hi.verts[t])))
function near(v){let p=v.map((x,i)=>x-[22.5,14.4,-6.1][i]);let d=1e10;for(let b of boxes){let l=0;for(let i=0;i<3;i++)l+=Math.max(0,b[i][0]-p[i],p[i]-b[i][1])**2;d=Math.min(l,d)}return Math.sqrt(d)}
for(let s of sets.filter(o=>o.pixel.length>15)){let d=s.loc.map(near).sort((a,b)=>a-b);console.log(s.pixel.length,s.bbox,region(s.loc),+d[0].toFixed(2),+d[Math.floor(d.length*.6)].toFixed(2),+d.at(-1).toFixed(2))}
