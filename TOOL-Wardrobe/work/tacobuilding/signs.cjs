'use strict'
const assert=require('assert')
const {add,mul,dot,sub,cross,unit,norm}=require('./sign/mesh.cjs')
const {main,lod,placements}=require('./frames.cjs')
const {profiles}=require('./art.cjs')
const up=[0,0,1]
const purple=[137,63,204]
const refs={
 '69f4c5010':[15,179,2],'5aef38010':[18,80,2],'479cd3010':[13,255,1],'4ef7bf010':[16,49,2],
 '6bb8cd010':[3,5,1],'5b2305010':[1,2],'49c51c010':[5,15,0],'4f4d80010':[2,3],'4f56ae010':[4,6]}
function build(asset,id){
 const fs=placements(id,asset),detail=!!main[id],meshId=detail?main[id]:lod[id][1]
 const log=[]
 function render(mi,frames,mode,keys,glow=false){
  const mesh=asset.mesh(mi),tint=refs[id], V=[],T=[],attrs=[]
  let indices=mesh.verts.map((v,i)=>i)
  let sample=glow?[0,0]:tint.map(c=>indices.find(k=>mesh.attr('_COLOR0',k)[2]===c))
  assert(sample.every(Number.isInteger),'missing color source')
  const art=profiles(mode==='low'||mode==='mid')
  for(const f of frames)for(const key of keys){
   const bell=key==='logo',role=bell?0:1
   const center=f[key],front=f.front,right=f.right
   const size=bell?f.h/585:f.w/759
   const local=([u,v],d)=>add(add(center,mul(right,size*(u-(bell?320:374.5)))),add(mul(up,size*((bell?318:50)-v)),mul(front,d)))
   const depth=f.thick*(detail?2.04:1.02)
   const vert=(pt,d,N,side)=>{
    const pos=local(pt,d),c=side?2:role,src=sample[c]
    let uv=glow?(bell?[.81005859375,.55126953125]:[.7421875,.875]):[.52+(pt[0]-315)*.00025,.48+pt[1]*.00016]
    let c0=mesh.attr('_COLOR0',src),c1=mesh.attr('_COLOR1',src)
    if(glow&&bell){c0=[255,255,36,255];c1=[102,25,211,255]}
    if(!glow&&bell&&!side&&c1){
     c1=[...purple,255]
    }
    attrs.push({c0,c1,src,N,uv})
    V.push(pos)
    return V.length-1
   }
   for(let [j,p] of art[key].entries()){
    const faceDepth=(glow?.0022:-.001)+(bell?j*.00019:0)
    const face=p.points.map(pt=>vert(pt,faceDepth,front,false)),edges=new Map()
    for(let tri of p.triangles){
     let [a,b,c]=tri
     const N=cross(sub(V[face[b]],V[face[a]]),sub(V[face[c]],V[face[a]]))
     assert(norm(N)>1e-7,'zero area')
     if(dot(N,front)<0)[b,c]=[c,b]
     T.push([face[a],face[b],face[c]])
     for(let [u,v] of [[a,b],[b,c],[c,a]]){
      let k=u+'-'+v,r=v+'-'+u
      if(edges.has(r))edges.delete(r)
      else{assert(!edges.has(k),'inconsistent triangulation');edges.set(k,[u,v])}
     }
    }
    if(mode==='hd'||mode==='mid'){
     const shared=new Map()
     const sidePair=(i,N)=>{
      if(mode==='mid'&&shared.has(i)){const pair=shared.get(i); for(const k of pair){const n=add(attrs[k].N,N);if(norm(n)>.01)attrs[k].N=unit(n)} return pair}
      let r=[vert(p.points[i],faceDepth,N,true),vert(p.points[i],-depth,N,true)]
      shared.set(i,r);return r
     }
     for(let [a,b] of edges.values()){
      let n=unit(cross(sub(V[face[b]],V[face[a]]),front))
      const [a1,a2]=sidePair(a,n),[b1,b2]=sidePair(b,n)
      T.push([a1,a2,b2],[a1,b2,b1])
     }
    }
   }
  }
  const out=mesh.replace(indices,V,T,{source:attrs.map(a=>a.src)})
  out.forEach((k,i)=>{
    const a=attrs[i]
    mesh.setAttr('_COLOR0',k,a.c0)
    if(a.c1)mesh.setAttr('_COLOR1',k,a.c1)
    if(mesh.attrs.includes('NORMAL'))mesh.setAttr('NORMAL',k,a.N)
    for(let key of ['TEXCOORD_0','TEXCOORD_1'])if(mesh.attrs.includes(key))mesh.setAttr(key,k,a.uv)
  })
  log.push({index:mi,v:V.length,t:T.length,mode})
 }
 render(meshId,fs,detail?'hd':id==='5b2305010'?'low':id.startsWith('4f')?'flat':'mid',['logo','type'])
 if(['69f4c5010','6bb8cd010'].includes(id)){
   render(detail?54:89,fs,'light',['logo'],true)
   render(detail?55:90,fs,'light',['type'],true)
 }
 if(id==='4ef7bf010')render(45,fs.filter(f=>f.isPole),'light',['type'],true)
 return {meshes:log,frames:fs}
}
module.exports={build}



