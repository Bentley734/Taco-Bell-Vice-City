const {open,bbox,add,sub,mul,norm,dot,cross,unit}=require('./sign/mesh.cjs')
const {groups,box}=require('./read.cjs')
const {files}=require('./trim/palettes.cjs')
const assert=require('assert')
const main={'69f4c5010':16,'5aef38010':2,'479cd3010':33,'4ef7bf010':31}
const lod={'6bb8cd010':['69f4c5010',83],'5b2305010':['5aef38010',38],'49c51c010':['479cd3010',15],'4f4d80010':['4ef7bf010',28],'4f56ae010':['4ef7bf010',34]}
const up=[0,0,1],xy=v=>[v[0],v[1],0]
function axes(id){
 let s=open(files(id).dir).mesh(main[id]),a=groups(s).filter(a=>a.length>12).map(ids=>({ids,v:ids.map(i=>s.verts[i]),n:ids.length,mid:bbox(ids.map(i=>s.verts[i])).center}))
 let big=a.filter(a=>a.n>1000)
 assert.equal(big.length,4)
 let results=big.map(c=>{
   let near=a.filter(o=>norm(sub(o.mid,c.mid))<2.48)
   let os=near.filter(o=>[228,272].includes(o.n)),t=near.find(o=>[58,66,67].includes(o.n))
   assert(os.length===2&&t&&near.length===10,id+' segment '+[os.length,t?.n,near.map(x=>x.n)])
   os.sort((a,b)=>norm(sub(a.mid,t.mid))-norm(sub(b.mid,t.mid)))
   const right=unit(xy(sub(os[1].mid,os[0].mid))),front=cross(right,up)
   function bounds(list){
    let local=list.flatMap(o=>o.v).map(v=>[dot(v,right),dot(v,front),v[2]])
    return bbox(local)
   }
   const hi=bounds(near.filter(o=>o.n>400)),lo=bounds(near.filter(o=>o.n<400))
   assert(hi.size[1]<.09&&lo.size[1]<.09,'Depth overflow')
   function origin(r){return add(add(mul(right,r.center[0]),mul(front,r.max[1])),mul(up,r.center[2]))}
   return {right,front,logo:origin(hi),type:origin(lo),w:lo.size[0],h:hi.size[2],thick:lo.size[1],back:hi.size[1],isPole:lo.center[2]<-1.5}
 })
 return {frames:results,center:bbox(s.verts).center}
}
function placements(id,asset){
 const [base,mi]=lod[id]||[id,main[id]]
 const {frames,center}=axes(base)
 if(!lod[id])return frames
 const s=asset.mesh(mi)
 let shift=sub(bbox(s.verts).center,center)
 return frames.map(f=>{
   const shifted={...f}
   for(let key of ['type','logo']){
    let approx=add(f[key],shift)
    let vs=s.verts.filter(v=>{
      let r=sub(v,approx)
      return Math.abs(dot(r,f.front))<.205&&Math.abs(dot(r,f.right))<(key==='type'?f.w*.56:f.h*.58)&&Math.abs(r[2])<(key==='type'?f.h*.151:f.h*.53)
    })
    assert(vs.length>60,'No lod '+key+' '+id)
    let local=vs.map(v=>[dot(v,f.right),dot(v,f.front),v[2]])
    const b=bbox(local)
    assert(Math.abs(b.size[0]-(key==='type'?f.w:f.h))<.14 && b.size[1]<.12 && Math.abs(b.size[2]-(key==='type'?f.w/6.7:f.h))<.08,id+' '+key+' size mismatch '+JSON.stringify(b.size))
    shifted[key]=add(add(mul(f.right,b.center[0]),mul(f.front,b.max[1])),mul(up,b.center[2]))
   }
   return shifted
 })
}
module.exports={main,lod,axes,placements}
