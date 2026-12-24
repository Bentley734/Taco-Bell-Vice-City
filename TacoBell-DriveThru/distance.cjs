'use strict'
const fs=require('fs'),path=require('path')
const {files,config,mesh,assert,tb,frame,state,principal,emblem,earcut}=require('./base.cjs')
const {open}=require(tb+'/../../BK-Studio/mesh.cjs'),{groups,show}=require(tb+'/read.cjs')
const {add,sub,unit,dot,cross,bbox,norm,mul}=mesh
const {solid,perimeter}=require('./drive.cjs')
const specs={
  '6bb8cd010':['69f4c5010',82,84,[-22.68,-12.47,-2.45],124,11399,[280,344],[332,120],[331,363],3,512],
  '49c51c010':['479cd3010',14,13,[13.59,18.13,-2.93],388,17639,[154,315],[36,375],[301,209],5,512],
  '4f4d80010':['4ef7bf010',24,-1,[-10.53,-20.83,-2.75],376,11358,[412,379],[48,164],[500,27],null,512],
  '4f56ae010':['4ef7bf010',26,27,[-70.19,-68.77,3.24],328,11095,[68,537],[483,35],[308,331],null,1024],
  '6be8e8010':['69f4c5010',23,44,[52.92,-69.87,-18.55],140,12626,[788,463],[827,303],[148,584],null,1024],
  '49f457010':['479cd3010',47,-1,[36.09,32.53,-9.03],120,16225,[259,232],[381,367],[136,316],null,512]
}
function local(id){
 const [parent,bi,ai,p,target,tex,pu,wh,bk,pi,dim]=specs[id]
 const dir=id==='6be8e8010'||id==='49f457010'?fs.globSync(tb+'/uvcheck/extract/models/levels/*'+id)[0]:files(id).dir
 const a=open(dir)
 for(let i of [bi,ai])if(i>=0){
   const m=a.model.meshes[i];m.triangle_count+=m.triangles_dropped||0
 }
 const body=a.mesh(bi),art=ai<0?null:a.mesh(ai)
 const close=groups(body).filter(g=>g.some(k=>norm(sub(body.verts[k],p))<1.53))
 const patch=close.filter(g=>g.some(k=>body.verts[k][2]>p[2]-.5)).flat(),posts=close.flat().filter(i=>!patch.includes(i))
 assert.equal(patch.length,target)
 const {right,front}=state(parent).f
 const axes=frame([0,0,0],right,front)
 const bounds=bbox(patch.map(k=>axes.local(body.verts[k])))
 const f=frame(axes.position(bounds.center),right,front)
 return {id,dir,a,f,body,art,patch,posts,bounds,tex,pu,wh,bk,pi,dim}
}
function get(m,k,i){
 const value=m.vb.readUInt32LE(4*k),o=(value>>>8)*2,fmt=value&255
 if(!value)return null
 const start=o+i*(fmt===66?8:4)
 if(fmt===38)return Array.from(m.vb.subarray(start,start+4))
 return [0,1].map(j=>fmt===40?m.vb.readInt16LE(start+j*2)/8192:m.vb.readFloatLE(start+j*4))
}
function info(st){
 const {id,f,patch,posts,body,art,bounds}=st
 function inspect(m,sel){
  const t=new Set(sel)
  const ts=m.tris.filter(t0=>t0.some(k=>t.has(k)))
  assert(ts.every(t0=>t0.every(k=>t.has(k))))
  const report=k=>[...new Set(sel.map(i=>get(m,k,i)?.join()))].slice(0,2)
  console.log(sel.length,ts.length,show(sel.map(i=>f.local(m.verts[i]))),report(1),report(12),get(m,3,sel[0]),m.attrs.join(' '))
 }
 console.log(id,bounds.size.map(n=>+n.toFixed(4)).join(),f.centre.map(n=>n.toFixed(3)).join())
 inspect(body,patch);if(posts.length)inspect(body,posts)
 if(art)inspect(art,art.verts.map((_,i)=>i).filter(k=>f.local(art.verts[k])[1]>-.033))
}
if(require.main===module)for(let id of Object.keys(specs))try{info(local(id))}catch(e){console.log(id,e.stack.split('\n').slice(0,3).join(' '))}
module.exports={specs,local,get}

