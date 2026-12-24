'use strict'
const PI=Math.PI
// Planar profiles in design coordinates (x to the right, y down).
function profiles(lite=false){
 const paths=[]
 function face(points,triangles){
  paths.push({points,triangles})
 }
 function bands(a,b,loop=false){
  const pts=a.concat(b),n=a.length,T=[]
  for(let i=0;i<(loop?n:n-1);i++){
   const j=(i+1)%n
   T.push([i,j,i+n],[j,j+n,i+n])
  }
  face(pts,T)
 }
 const rect=(x,y,w,h)=>bands([[x,y],[x+w,y]],[[x,y+h],[x+w,y+h]])
 const samples=(n,fn,closed=false)=>Array.from({length:n+!closed},(_,k)=>fn(k/n))
 const normal=([x,y],[u,v])=>{let l=Math.hypot(u-x,v-y);return [(y-v)/l,(u-x)/l]}
 function stroke(p,w,loop=false){
  let n=p.length
  let side=k=>p.map((v,i)=>{
   let a=i||loop?normal(p[(i+n-1)%n],v):normal(v,p[1]),b=(i<n-1||loop)?normal(v,p[(i+1)%n]):a
   return v.map((x,j)=>x+k*w*.5*(a[j]+b[j])/(1+a[0]*b[0]+a[1]*b[1]))
  })
  bands(side(1),side(-1),loop)
 }
 const arc=(cx,cy,rx,ry,a,b,n,closed=false)=>samples(n,t=>[cx+rx*Math.cos(a+(b-a)*t),cy+ry*Math.sin(a+(b-a)*t)],closed)
 function curve(p,a,b,q,n){
  return samples(n,t=>p.map((v,i)=>(1-t)**3*v+3*t*(1-t)**2*a[i]+3*t*t*(1-t)*b[i]+t**3*q[i]))
 }
 const n=(a,b)=>lite?a:b
 // Rounded window, handle, tilted skirt, lower lip and clapper.
 stroke([[43,586],...arc(320,325,277,275,PI,2*PI,n(13,30)),[597,586]],24,true)
 stroke(curve([211,168],[192,104],[280,72],[294,150],n(6,13)),22)
 const bell=[...curve([114,493],[143,454],[151,413],[147,335],n(4,10)),
 ...curve([147,335],[134,155],[299,95],[377,217],n(9,20)).slice(1),
 ...curve([377,217],[415,276],[442,315],[517,349],n(4,10)).slice(1)]
 stroke(bell,25)
 const tilt=-.355
 stroke(arc(0,0,242,65,0,2*PI,n(21,41),true).map(([x,y])=>[321+x*Math.cos(tilt)-y*Math.sin(tilt),451+x*Math.sin(tilt)+y*Math.cos(tilt)]),24,true)
 // The clapper sits entirely inside the mouth.
 stroke(curve([280,446],[318,518],[230,563],[213,517],n(6,12)).concat(curve([213,517],[204,484],[234,460],[280,446],n(4,9)).slice(1,-1)),20,true)
 const logo=paths.splice(0)
 // Uppercase geometric lettering. One unit cap height = 100 design points.
 rect(0,0,80,19);rect(30,19,20,81)
 face([[76,100],[115,0],[136,0],[175,100],[153,100],[145,79],[106,79],[98,100],[113,61],[138,61],[125.5,27]],
 [[0,1,6],[0,6,7],[1,8,6],[1,10,8],[1,2,10],[10,2,9],[9,2,5],[2,3,5],[5,3,4],[8,9,6],[6,9,5]])
 function ring(x,a,b,closed){
  const points=r=>arc(x,50,r,r+1,a,b,n(closed?11:10,closed?22:17),closed)
  bands(points(50),points(30),closed)
 }
 ring(227,.245*PI,1.755*PI,false)
 ring(329,0,2*PI,true)
 let x=420
 rect(x,0,20,100)
 function bowl(y,h,w){
  let half=h/2,cy=y+half
  let line=(inset)=>[[x+20,y+inset],...arc(x+w-half,cy,half-inset,half-inset,-PI/2,PI/2,n(5,9)),[x+20,y+h-inset]]
  bands(line(0),line(18))
 }
 bowl(0,50,73);bowl(50,50,77)
 x=513; rect(x,0,20,100);rect(x+20,0,51,19);rect(x+20,40,43,18);rect(x+20,81,51,19)
 for(let x of [601,683]){rect(x,0,20,100);rect(x+20,81,46,19)}
 const type=paths.splice(0)
 return {logo,type}
}
module.exports={profiles}

