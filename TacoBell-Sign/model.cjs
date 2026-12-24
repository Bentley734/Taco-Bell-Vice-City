'use strict'
const assert=require('node:assert/strict')
const tb=require("node:path").resolve(__dirname, "../TOOL-Wardrobe/work/tacobuilding")
const {add,mul,dot,sub,cross,unit,norm}=require(tb+'/sign/mesh.cjs')
const {main,lod,placements}=require(tb+'/frames.cjs')
const {emblem,lettering,stats}=require('./profile.cjs')
const up=[0,0,1]
const refs={
 '69f4c5010':[15,179,2],'5aef38010':[18,80,2],'479cd3010':[13,255,1],'4ef7bf010':[16,49,2],
 '6bb8cd010':[3,5,1],'5b2305010':[1,2],'49c51c010':[5,15,0],'4f4d80010':[2,3],'4f56ae010':[4,6]}
const quality={
  '69f4c5010':[.10,.05,'hd'],'5aef38010':[.09,.045,'hd'],'479cd3010':[.09,.045,'hd'],'4ef7bf010':[.10,.05,'hd'],
  '6bb8cd010':[.6,.28,'mid'],'5b2305010':[1.62,1.00,'flat'],'49c51c010':[.91,.425,'mid'],
  '4f4d80010':[.36,.15,'flat'],'4f56ae010':[.43,.18,'flat']
}
function build(asset,id){
 const frames=placements(id,asset),detail=!!main[id],meshId=detail?main[id]:lod[id][1]
 const [emTol,typeTol,mode]=quality[id], log=[],tests=[]
 function render(mi,placements,isLight,part,logoTol,textTol){
  const mesh=asset.mesh(mi),tint=refs[id], V=[],T=[],attrs=[]
  const indices=mesh.verts.map((v,i)=>i)
  const sample=isLight?[0,0]:tint.map(c=>indices.find(k=>mesh.attr('_COLOR0',k)[2]===c))
  assert(sample.every(Number.isInteger),'missing color source')
  const art={logo:part==='type'?[]:emblem(logoTol),type:part==='logo'?[]:lettering(textTol)}
  for(const f of placements){
   const start=V.length,startT=T.length
   for(const key of ['logo','type']){
    if(!art[key].length)continue
    const bell=key==='logo',front=f.front,right=f.right
    const center=bell?add(f.logo,mul(up,-.022*f.h)):f.type
    const scale=bell?f.h*.988/242.73:f.w*(749/759)/(242.66-.22070313)
    const local=([u,v],d)=>add(add(center,mul(right,scale*(u-(bell?121.365:121.44035)))),add(mul(up,scale*((bell?110.36:253.525)-v)),mul(front,d)))
    const depth=f.thick*(detail?2.04:1.02),faceDepth=isLight?.0022:-.001
    function vert(pt,d,N,role){
     const edge=role==='edge',purple=role==='purple'
     const src=sample[edge?2:purple?0:1]
     assert(src!==undefined)
     const u=bell?320+(pt[0]-121.365)*2.38:374.5+(pt[0]-121.44)*3.09
     const v=bell?318+(pt[1]-110.36)*2.38:50+(pt[1]-253.525)*3.09
     const uv=isLight?(purple?[.81005859375,.55126953125]:[.7421875,.875]):[.52+(u-315)*.00025,.48+v*.00016]
     let c0=mesh.attr('_COLOR0',src),c1=mesh.attr('_COLOR1',src)
     if(isLight&&purple){c0=[255,255,36,255];c1=[102,25,211,255]}
     if(isLight&&bell&&!purple){c0=[255,255,255,255];c1=[255,255,255,255]}
     if(!isLight&&purple&&c1)c1=[137,63,204,255]
     attrs.push({c0,c1,src,N,uv,role})
     V.push(local(pt,d))
     return V.length-1
    }
    const border=new Map()
    for(const p of art[key]){
     const face=p.points.map(pt=>vert(pt,faceDepth,front,p.role))
     for(let [a,b,c] of p.triangles){
      const N=cross(sub(V[face[b]],V[face[a]]),sub(V[face[c]],V[face[a]]))
      assert(norm(N)>1e-9,'collapsed face')
      if(dot(N,front)<0)[b,c]=[c,b]
      T.push([face[a],face[b],face[c]])
      for(let [u,v] of [[a,b],[b,c],[c,a]]){
       const A=p.points[u],B=p.points[v],k=A+'|'+B,r=B+'|'+A
       if(border.has(r))border.delete(r)
       else{assert(!border.has(k),'duplicate edge');border.set(k,[A,B,face[u],face[v],p.walls===true||p.walls(A,B)])}
      }
     }
    }
    assert([...border.values()].every(e=>e[4]),'unjoined seam')
    if(!isLight&&mode!=='flat'){
     const shared=new Map()
     function wall(pt,n){
      // Smooth around the curves while retaining sharp edges on the stems.
      const k=pt.join(','),prev=shared.get(k)
      if(prev&&dot(attrs[prev[0]].N,n)>.82){
       const smooth=unit(add(attrs[prev[0]].N,n))
       for(const i of prev)attrs[i].N=smooth
       return prev
      }
      const pair=[vert(pt,faceDepth,n,'edge'),vert(pt,-depth,n,'edge')]
      shared.set(k,pair);return pair
     }
     for(let [A,B,i,j] of border.values()){
      const n=unit(cross(sub(V[j],V[i]),front))
      const [a,b]=wall(A,n),[c,d]=wall(B,n)
      T.push([a,b,d],[a,d,c])
     }
    }
   }
   tests.push({mi,f,start,end:V.length,startT,endT:T.length,isLight,part})
  }
  const out=mesh.replace(indices,V,T,{source:attrs.map(a=>a.src)})
  out.forEach((k,i)=>{
   const a=attrs[i]
   mesh.setAttr('_COLOR0',k,a.c0)
   if(a.c1)mesh.setAttr('_COLOR1',k,a.c1)
   if(mesh.attrs.includes('NORMAL'))mesh.setAttr('NORMAL',k,a.N)
   for(let key of ['TEXCOORD_0','TEXCOORD_1'])if(mesh.attrs.includes(key))mesh.setAttr(key,k,a.uv)
  })
  for(const test of tests.filter(t=>t.mi===mi)){
    Object.assign(test,{T,attrs,V})
  }
  log.push({index:mi,v:V.length,t:T.length,mode:isLight?'illuminated':mode,part})
 }
 render(meshId,frames,false,'both',emTol,typeTol)
 if(['69f4c5010','6bb8cd010'].includes(id)){
   render(detail?54:89,frames,true,'logo',detail?.58:emTol,.18)
   render(detail?55:90,frames,true,'type',.49,detail?.14:typeTol)
 }
 if(id==='4ef7bf010')render(45,frames.filter(f=>f.isPole),true,'type',.49,typeTol)
 function check(){
  const previews=[]
  for(const {f,mi,start,end,startT,endT,V,T,attrs,isLight,part} of tests){
   const m=asset.mesh(mi),points=m.decodedVerts
   const vertices=points.slice(start,end).map((p,i)=>{
    assert(norm(sub(p,V[i+start]))<.001,'vertex quantization')
    const r=sub(p,f.type);return [dot(r,f.right),r[2],dot(r,f.front)]
   })
   let faces=[]
   for(let i=startT;i<endT;i++){
    const t=T[i], [a,b,c]=t.map(k=>points[k]),n=cross(sub(b,a),sub(c,a))
    const role=attrs[t[0]].role
    assert(t.every(k=>k>=start&&k<end&&attrs[k].role===role))
    assert(norm(n)>1e-10&&dot(unit(n),attrs[t[0]].N)>.6,'inverted or collapsed packed face '+[mi,i,role,n])
    faces.push([...t.map(k=>k-start),role])
   }
   previews.push({vertices,faces,width:f.w,isLight,part,isPole:f.isPole})
  }
  return previews
 }
 return {log,check}
}
module.exports={build,tb}

