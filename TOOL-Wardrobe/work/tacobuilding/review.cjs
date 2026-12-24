'use strict'
// Orthographic geometry inspection of SixNG GLBs, flat studio lighting.
const fs=require('fs'),zlib=require('zlib')
const {add,mul,dot,sub,cross,unit,norm}=require('./sign/mesh.cjs')
const {model}=require('./read.cjs')
const {axes}=require('./frames.cjs')
function png(name,w,h,data){
 const u=n=>{let b=Buffer.alloc(4);b.writeUInt32BE(n);return b}
 const chunk=(k,v)=>{const c=Buffer.concat([Buffer.from(k),v]);return Buffer.concat([u(v.length),c,u(zlib.crc32(c))])}
 const a=Buffer.alloc(h*(1+3*w));for(let j=0;j<h;j++)data.copy(a,1+j*(1+3*w),j*3*w,(j+1)*3*w)
 fs.writeFileSync(name,Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),chunk('IHDR',Buffer.concat([u(w),u(h),Buffer.from([8,2,0,0,0])])),chunk('IDAT',zlib.deflateSync(a)),chunk('IEND',Buffer.alloc(0))]))
}
const report=JSON.parse(fs.readFileSync(process.argv[2])),id='69f4c5010'
const file=report.report.find(e=>e.id.endsWith(id)).model,{geo,g}=model(file)
const f=axes(id).frames[+process.argv[4]||3],front=f.front,right=f.right,Z=[0,0,1]
const w=1080,h=820,ss=3,W=w*ss,H=h*ss
const base=add(add(f.type,mul(Z,.09)),mul(right,.70))
const eye=unit(add(front,add(mul(right,-.27),mul(Z,-.18))))
const up=unit(sub(Z,mul(eye,dot(Z,eye)))),horizontal=cross(up,eye)
const light=unit(add(front,add(mul(right,-.62),mul(Z,1.26)))),lu=unit(cross(light,right)),lr=cross(lu,light)
const triangles=[]
const linear=(n)=>255*(Math.max(0,n)/255)**.4545
for(let i=0;i<g.meshes.length;i++){
 const m=geo(i)
 if(i>40)continue
 const points=m.verts.map(v=>sub(v,base))
 for(let inds of m.tris){
  if(inds.every(k=>dot(points[k],front)>3)||inds.every(k=>dot(points[k],front)<-5))continue
  let vs=inds.map(k=>points[k])
  let N=unit(cross(sub(vs[1],vs[0]),sub(vs[2],vs[0])))
  if(norm(N)<.5)continue
  let k=inds[0],col=m.ink[k]?.slice(0,3).map(linear)||[182,173,163]
  const raw=m.col[k]?.[2]
  if(i===16){
   col=raw===15?col:raw===179?[255,252,246]:[22,21,26]
  }else if([6,7,10].includes(i))col=[47,47,55]
  else if(i===15&&[10,11,12].includes(raw))col=m.ink[k].slice(0,3).map(linear)
  else if(i===8)col=[112,110,110]
  else if(i===9)col=[95,97,106]
  else if([3,4,13,14].includes(i))col=[235,230,215]
  if(i===30)col=[125,128,134]
  triangles.push({vs,N,col,i,raw})
 }
}
function rast(dimX,dimY,U,V,D,span,shade){
 const map=new Float32Array(dimX*dimY).fill(-50),k=dimX/span
 for(let tri of triangles){
  let {vs,col,N}=tri
  if(dot(N,D)<-.001)continue
  const p=vs.map(v=>[dimX/2+k*dot(U,v),dimY/2-k*dot(V,v),dot(D,v)])
  const [[a,b,c],[x,y,z],[u,v,t]]=p
  const x0=Math.max(0,Math.ceil(Math.min(a,x,u))),x1=Math.min(dimX-1,Math.floor(Math.max(a,x,u))),y0=Math.max(0,Math.ceil(Math.min(b,y,v))),y1=Math.min(dimY-1,Math.floor(Math.max(b,y,v)))
  const den=(y-v)*(a-u)+(u-x)*(b-v)
  if(Math.abs(den)<.0001||x1<x0||y1<y0)continue
  const lightness=.72+.39*Math.max(0,dot(N,light))+.055*N[2]
  for(let j=y0;j<=y1;j++)for(let i=x0;i<=x1;i++){
   let m=((y-v)*(i-u)+(u-x)*(j-v))/den;if(m<0)continue
   let n=((v-b)*(i-u)+(a-u)*(j-v))/den;if(n<0||m+n>1.0000001)continue
   let dep=t+m*(c-t)+n*(z-t),idx=dimX*j+i
   if(dep<=map[idx])continue
   map[idx]=dep
   if(shade){
    const world=add(mul(D,dep),add(mul(U,(i-dimX/2)/k),mul(V,(dimY/2-j)/k)))
    let si=Math.round(S/2+dot(world,lr)*S/10),sj=Math.round(S/2-dot(world,lu)*S/10)
    const sh=shadow[sj*S+si]>(dot(world,light)+.009)?.67:1
    for(let s=0;s<3;s++)rgb[3*idx+s]=Math.min(255,Math.round(col[s]*sh*lightness+3))
   }
  }
 }
 return map
}
const S=3000,shadow=rast(S,S,lr,lu,light,10,false),rgb=Buffer.alloc(3*W*H,218)
rast(W,H,horizontal,up,eye,6.65,true)
const res=Buffer.alloc(3*w*h)
for(let y=0;y<h;y++)for(let x=0;x<w;x++)for(let c=0;c<3;c++){
 let sum=0;for(let i=0;i<ss;i++)for(let j=0;j<ss;j++)sum+=rgb[3*((y*ss+i)*W+x*ss+j)+c]
 res[3*(y*w+x)+c]=Math.round(sum/ss/ss)
}
png(process.argv[3],w,h,res)

