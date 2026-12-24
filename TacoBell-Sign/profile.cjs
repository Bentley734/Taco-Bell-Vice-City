'use strict'
const fs=require('fs'),assert=require('node:assert/strict'),path=require('path')
const earcut=require(require("node:path").resolve(__dirname, "../TOOL-Wardrobe/BK-Studio/node_modules/earcut"))
const svg=fs.readFileSync(path.join(__dirname,'Taco_Bell_2023.svg'),'utf8')
const paths=[...svg.matchAll(/<path\b[^>]*?\sd="([^"]+)"/g)].map(m=>m[1])
assert.equal(paths.length,2)
const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1])
const mid=(a,b)=>[(a[0]+b[0])/2,(a[1]+b[1])/2]
function deviation(p,a,b){
 const dx=b[0]-a[0],dy=b[1]-a[1]
 return Math.abs((p[0]-a[0])*dy-(p[1]-a[1])*dx)/(Math.hypot(dx,dy)||1)
}
// Subdivide the source cubics only where their curvature requires it.
function flatten(d,tol) {
 const t=d.match(/[a-zA-Z]|[-+]?(?:\d*\.)?\d+/g)
 let i=0,cmd='',p=[0,0],ring,rings=[]
 function cubic(a,b,c,d,level=0){
   if(level>12||Math.max(deviation(b,a,d),deviation(c,a,d))<tol){
     ring.push(d);return
   }
   const e=mid(a,b),f=mid(b,c),g=mid(c,d),h=mid(e,f),j=mid(f,g),k=mid(h,j)
   cubic(a,e,h,k,level+1);cubic(k,j,g,d,level+1)
 }
 while(i<t.length){
   if(/[a-z]/i.test(t[i]))cmd=t[i++]
   const rel=cmd===cmd.toLowerCase(), op=cmd.toUpperCase(), n=k=>Number(t[i++])+(rel?p[k]:0),xy=()=>[n(0),n(1)]
   if(op==='M'){ p=xy();ring=[p];rings.push(ring);cmd=rel?'l':'L' }
   else if(op==='Z'){p=ring[0];cmd=''}
   else if(op==='C'){let b=xy(),c=xy(),end=xy();cubic(p,b,c,end);p=end}
   else if(['L','H','V'].includes(op)){p=op==='H'?[n(0),p[1]]:op==='V'?[p[0],n(1)]:xy();ring.push(p)}
   else throw Error('Unknown SVG command '+cmd)
 }
 return rings.map(points=>{
   let a=[]
   for(const p of points) if(!a.length||dist(a.at(-1),p)>.05)a.push(p)
   while(dist(a.at(-1),a[0])<.05)a.pop()
   assert(a.length>=3)
   return a
 })
}
const pair=(a,b)=>a[0]+','+a[1]+'|'+b[0]+','+b[1]
// Swap internal diagonals to avoid thin fans on the rounded parts of the letters.
// No contour may move, including either of the two counters of the B.
function improve(points,tris){
 const quality=([i,j,k])=>{
   const [a,b,c]=[points[i],points[j],points[k]]
   const area=(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0])
   return area/(dist(a,b)**2+dist(b,c)**2+dist(c,a)**2)
 }
 for(let pass=0;pass<100;pass++){
   let swaps=0
   const edges=new Map(),changed=new Set()
   for(let i=0;i<tris.length;i++){
     const face=tris[i]
     for(let j=0;j<3;j++){
       const a=face[j],b=face[(j+1)%3],c=face[(j+2)%3],reverse=edges.get(b+','+a)
       if(!reverse){edges.set(a+','+b,[i,c]);continue}
       let [k,d]=reverse
       if(changed.has(k))continue
       const f=[c,a,d],g=[c,d,b]
       if(Math.min(quality(f),quality(g))<=Math.min(quality(face),quality(tris[k]))+1e-10)continue
       tris[i]=f;tris[k]=g;changed.add(i);changed.add(k);swaps++;break
     }
   }
   if(!swaps)break
 }
 assert(tris.every(t=>quality(t)>0))
}
function profile(role,outline,holes=[],walls=true) {
 const points=outline.concat(...holes),h=[];let at=outline.length
 for(let hole of holes){h.push(at);at+=hole.length}
 const flat=points.flat(),ix=earcut(flat,h),triangles=[]
 assert(earcut.deviation(flat,h,2,ix)<1e-7,'invalid fill '+role)
 assert.equal(ix.length/3,points.length-2+2*holes.length,'degenerate loop '+role)
 for(let i=0;i<ix.length;i+=3)triangles.push(ix.slice(i,i+3))
 improve(points,triangles)
 assert(earcut.deviation(flat,h,2,triangles.flat())<1e-7)
 return {role,points,triangles,walls}
}
function nearest(a,x,y){
 const k=a.findIndex(p=>dist(p,[x,y])<.09)
 if(k===-1)throw Error('missing node '+[x,y])
 return k
}
function link(a,b,n){
 const coords=[]
 for(let j=1;j<n;j++){
   const t=j/n, ox=(a[0]-121.37)*(1-t)+(b[0]-121.37)*t,oy=(a[1]-121.6)*(1-t)+(b[1]-121.6)*t
   const r=(1-t)*dist(a,[121.37,121.6])+t*dist(b,[121.37,121.6])
   coords.push([121.37+ox*r/Math.hypot(ox,oy),121.6+oy*r/Math.hypot(ox,oy)])
 }
 return coords
}
function emblem(tol){
 const [clapper,mouth,left,top,right]=flatten(paths[0],tol)
 const l=nearest(left,37.15,220.71),a=nearest(top,68.58,12.22),b=nearest(right,242.44,113.46),tip=nearest(top,239.52,90.29)
 const n=tol<.28?4:tol<1?2:1
 const topGap=link(top[a],left[1],n)
 const rightGap=link(top[tip],right[b],n)
 // Purple and white tile a single face using identical seam vertices.
 const white=[...left.slice(l),left[0],left[1],...topGap.slice().reverse(),...top.slice(a),...top.slice(0,tip+1),...rightGap,...right.slice(b),right[0]]
 const arch=[...left.slice(1,l+1),right[0],...right.slice(1,b+1),...rightGap.slice().reverse(),...top.slice(tip,a+1),...topGap]
 const wallSet=new Set()
 for(let i=0;i<arch.length;i++){
   const p=arch[i],q=arch[(i+1)%arch.length]
   wallSet.add(pair(p,q));wallSet.add(pair(q,p))
 }
 const P='purple',W='white'
 const result=[profile(P,left),profile(P,top),profile(P,right),profile(W,white,[mouth]),profile(P,mouth,[clapper]),profile(W,clapper)]
 for(const shape of result)shape.walls=(a,b)=>wallSet.has(pair(a,b))
 // The combined area must equal the complete arch, including the two inlays.
 const area=p=>Math.abs(p.reduce((r,v,i)=>r+v[0]*p[(i+1)%p.length][1]-v[1]*p[(i+1)%p.length][0],0)*.5)
 const total=result.reduce((s,p)=>s+p.triangles.reduce((r,t)=>r+area(t.map(i=>p.points[i])),0),0)
 assert(Math.abs(total-area(arch))<1e-5,'overlap or gap in sign')
 return result
}
function lettering(tol){
 const c=flatten(paths[1],tol)
 assert.equal(c.length,12)
 return [[2],[3,10],[0],[1,9],[4,8,11],[5],[6],[7]].map(([outer,...inside])=>profile('white',c[outer],inside.map(i=>c[i])))
}
function stats(shapes){return [shapes.reduce((sum,p)=>sum+p.points.length,0),shapes.reduce((sum,p)=>sum+p.triangles.length,0)]}
if(require.main===module){
 for(const t of [.03,.04,.05,.06,.08,.10,.12,.14,.16,.18,.20,.23,.25,.27,.29,.32,.36,.4,.45,.5,.55,.6,.7,.8,1,1.25,1.6,2,2.5,3,4,5,6]){
  try{console.log(t,stats(emblem(t)),stats(lettering(t)))}catch(e){console.log(t,e.message.slice(0,85))}
 }
}
module.exports={emblem,lettering,stats}

