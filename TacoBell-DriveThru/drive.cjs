'use strict'
const {mesh,state,earcut,emblem,assert,config,preview}=require('./base.cjs')
const {sub,add,dot,unit,mul,norm,bbox,cross}=mesh,fs=require('fs')
const tau=Math.PI*2
function perimeter(d=0,n=12,c=3){
 const path=[],arc=(x,y,r,start,end,steps)=>{
  for(let k=0;k<=steps;k++){const a=start+(end-start)*k/steps;path.push([x+r*Math.cos(a),y+r*Math.sin(a)])}
 }
 // Traverse the continuous violet crown and board clockwise.
 const R=.376, H=.292, shoulder=.129, hw=.923, low=-.668, rad=.063
 arc(0,H,R-d,Math.PI,0,n)
 path.push([R-d,shoulder+.021],[R+.006-d,shoulder+.006-d],[R+.021,shoulder-d])
 arc(hw-rad,shoulder-rad,rad-d,tau*.25,0,c)
 arc(hw-rad,low+rad,rad-d,0,-tau*.25,c)
 arc(-hw+rad,low+rad,rad-d,-tau*.25,-tau*.5,c)
 arc(-hw+rad,shoulder-rad,rad-d,tau*.5,tau*.25,c)
 path.push([-R-.021,shoulder-d],[-R-.006+d,shoulder+.006-d],[-R+d,shoulder+.021])
 return path
}
function solid(q,f,st){
 const V=[],T=[],attrs=[], {white,purple,dark}=st
 function v(p,z,normal,role){
  V.push(f.position([p[0],p[1],z]))
  attrs.push({p,N:f.vector(normal),role})
  return V.length-1
 }
 function triangle(a,b,c){
  const N=cross(sub(V[b],V[a]),sub(V[c],V[a]))
  assert(norm(N)>1e-10,'degenerate triangle')
  if(dot(N,attrs[a].N)<0)[b,c]=[c,b]
  T.push([a,b,c])
 }
 function flat(pts,z,role,sign=1,faces=null){
   const ix=pts.map(p=>v(p,z,[0,0,sign],role))
   const tri=faces||earcut(pts.flat())
   for(let j=0;j<tri.length;j+=3)triangle(ix[tri[j]],ix[tri[j+1]],ix[tri[j+2]])
 }
 function ring(p1,z1,p2,z2,role){
  const n=p1.length
  assert.equal(n,p2.length)
  for(let i=0;i<n;i++){
   const j=(i+1)%n
   const [a,b,c,d]=[[...p1[i],z1],[...p1[j],z1],[...p2[j],z2],[...p2[i],z2]]
   const normal=unit(cross(sub(d,a),sub(b,a)))
   const r=[a,b,c,d].map(p=>v(p.slice(0,2),p[2],normal,role))
   triangle(r[0],r[1],r[2]);triangle(r[0],r[2],r[3])
  }
 }
 function badge(tol,depth,base=.0652,width=.64){
  const shapes=emblem(tol),boundary=new Map()
  for(const p of shapes){
    const pts=p.points.map(([x,y])=>[(x-121.365)*width/242.73,.290+(110.36-y)*width/242.73])
    flat(pts,depth,p.role,1,p.triangles.flat())
    if(base===null)continue
    // Isolate the shell boundary. No side wall along the white inlay.
    for(let tri of p.triangles)for(let i=0;i<3;i++){
     const u=tri[i],s=tri[(i+1)%3]
     if(!p.walls(p.points[u],p.points[s]))continue
     const a=pts[u],b=pts[s]
     boundary.set(a.join(),[a,b])
    }
  }
  if(base!==null){
   const edges=[...boundary.values()]
   for(const [a,b] of edges){
    const dx=b[0]-a[0],dy=b[1]-a[1],N=unit([-dy,dx,0])
    const i=v(a,depth,N,'edge'),j=v(b,depth,N,'edge'),k=v(b,base,N,'edge'),l=v(a,base,N,'edge')
    triangle(i,j,k);triangle(i,k,l)
   }
  }
 }
 function apply(vertexIDs,src,style){
   const ids=q.replace(vertexIDs,V,T,{source:src})
   ids.forEach((i,j)=>{
    const {p,N,role}=attrs[j]
    if(q.attrs.includes('NORMAL'))q.setAttr('NORMAL',i,N)
    style(i,p,role,j)
   })
   return {v:ids.length,t:T.length,V,T,ids}
 }
 return {v,triangle,flat,ring,badge,apply}
}
const ix=q=>q.verts.map((_,i)=>i)
function generate(id){
 const st=state(id),{f,a,shell,art,feet,bolts,plate,wear,marks,purple,dark,white,red}=st
 const checks=[]
 const finish=(q,shape,ids,src,fn)=>{const info=shape.apply(ids,src,fn);checks.push({q,...info})}
 const body=a.mesh(shell),black=a.mesh(plate),face=a.mesh(art)
 const cover=solid(body,f,st),pane=solid(black,f,st),symbol=solid(face,f,st)
 const frontPlane=bbox(black.verts.map(f.local)).center[2]
 assert(Math.abs(frontPlane-.0654)<.001)
 const rim=(d)=>perimeter(d,26,5)
 const sections=[[.004,-.095],[0,-.090],[0,.084],[.004,.092],[.021,.092],[.025,.086],[.025,frontPlane-.003]]
 for(let i=1;i<sections.length;i++){
   const [da,za]=sections[i-1],[db,zb]=sections[i]
   cover.ring(rim(da),za,rim(db),zb,'trim')
 }
 cover.flat(rim(.004),-.095,'trim',-1)
 finish(body,cover,ix(body),0,(k,[u,y])=>{
   body.setAttr('_COLOR0',k,[255,20,purple,59])
   body.setAttr('TEXCOORD_0',k,[.44+u*.32,.84-y*.16])
   body.setAttr('TEXCOORD_1',k,[u*1.43,.45-y*1.43])
 })
 pane.flat(id==='5aef38010'?perimeter(.011,8,2):perimeter(.012),frontPlane,'black')
 finish(black,pane,ix(black),0,(k,[u,y])=>{
   black.setAttr('_COLOR0',k,[255,16,dark,255])
   black.setAttr('TEXCOORD_0',k,[u*.64+.48,.5-y*.64])
   black.setAttr('TEXCOORD_1',k,[u*1.31,.5-y*1.31])
 })
 const old=ix(face).filter(i=>f.local(face.verts[i])[1]>-.033)
 assert(old.length>2810&&old.length<2850)
 const originalText=ix(face).filter(i=>f.local(face.verts[i])[1]<=-.033)
 const oldLetterPositions=originalText.map(i=>face.verts[i])
 const cut=face.tris.filter(tri=>tri.every(i=>f.local(face.verts[i])[1]<=-.033))
 // The original sign has two orientations. Keep the ten letter/arrow components and their UVs.
 const tip=oldLetterPositions.map(f.local).filter(p=>p[1]<-.35)
 assert.equal(tip.length,65)
 for(const i of originalText){
  const c=face.attr('_COLOR0',i)
  if(c[2]===red){face.setAttr('_COLOR0',i,[c[0],c[1],white,c[3]]);face.setAttr('_COLOR1',i,[236,236,236,255])}
 }
 const depth=bbox(old.map(i=>f.local(face.verts[i]))).max[2]
 symbol.badge(.09,depth,frontPlane-.0005,.641)
 finish(face,symbol,old,old[0],(k,[x,y],role)=>{
  const c=role==='white'?white:purple
  face.setAttr('_COLOR0',k,[255,255,c,59])
  face.setAttr('_COLOR1',k,role==='white'?[236,236,236,255]:[137,63,204,255])
  face.setAttr('TEXCOORD_0',k,[.50+x*.55,.89-y*.22])
  face.setAttr('TEXCOORD_1',k,[x+.50,.76-y])
 })
 // Reuse the purple palette entry already verified on this store's facade.
 for(let idx of [feet,bolts]){
  const q=a.mesh(idx)
  for(const k of ix(q)){const c=q.attr('_COLOR0',k);assert.equal(c[2],red);q.setAttr('_COLOR0',k,[c[0],c[1],purple,c[3]])}
 }
 // Pull pre-existing edge wear inside the new outline. Leave lower weathering and bolts alone.
 for(const idx of [wear,marks]){
   const q=a.mesh(idx)
   for(const k of ix(q)){
    const [x,y,z]=f.local(q.verts[k])
    let nx=x,ny=y
    if(y>.105){
     const r=z<0?.365:.343, d=Math.hypot(x,Math.max(0,y-.292))
     if(d>r&&Math.abs(x)<.48){
       nx*=r/d
       if(y>.292)ny=.292+(y-.292)*r/d
     }else if(Math.abs(x)>=.48)ny=Math.min(.114,ny)
    }
    if(idx===wear&&z<0)q.setPosition(k,f.position([nx,ny,-.09665]))
    else if(nx!==x||ny!==y)q.setPosition(k,f.position([nx,ny,z]))
   }
 }
 const patches=a.patches()
 for(const {q,V,T,ids} of checks){
   for(const [j,k] of ids.entries())assert(norm(sub(q.decodedVerts[k],V[j]))<.00035)
   for(const [i,j,k] of T){
    const n=pts=>cross(sub(pts[j],pts[i]),sub(pts[k],pts[i]))
    const decoded=[i,j,k].map(k=>q.decodedVerts[ids[k]])
    const actual=cross(sub(decoded[1],decoded[0]),sub(decoded[2],decoded[0]))
    assert(norm(actual)>1e-11&&dot(unit(actual),unit(n(V)))>.94,'bad packed face')
   }
 }
 assert(originalText.every((k,j)=>norm(sub(face.decodedVerts[k],oldLetterPositions[j]))<.0001))
 const real=new Set(face.decodedTris.map(t=>t.join()))
 assert(cut.every(t=>real.has(t.join())),'lost lettering or arrow')
 const pic=preview(st,false)
 assert(!pic.faces.some(t=>t[3]==='red'))
 return {asset:a,patches,pic,count:old.length,kept:cut.length,dir:tip.reduce((s,t)=>s+t[0],0)>0?'right':'left'}
}
if(require.main===module)for(let id of Object.keys(config)){
 try{const {patches,pic,count,kept,dir}=generate(id); console.log(id,patches.length,count,'original badge vertices,',kept,'unchanged triangles',dir)
 fs.writeFileSync('after-'+id+'.json',JSON.stringify(pic))}
 catch(e){console.log(id,e.stack.split('\n').slice(0,5).join('\n'))}
}
module.exports={generate,perimeter,solid}

