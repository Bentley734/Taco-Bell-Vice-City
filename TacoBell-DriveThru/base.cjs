'use strict'
const fs=require('fs'),path=require('path'),assert=require('node:assert/strict')
const tb=require("node:path").resolve(__dirname, "../TOOL-Wardrobe/work/tacobuilding")
const {files}=require(tb+'/trim/palettes.cjs'), mesh=require(tb+'/sign/mesh.cjs')
const {open,add,sub,dot,norm,unit,cross,mul,bbox}=mesh
const earcut=require(require("node:path").resolve(__dirname, "../TOOL-Wardrobe/BK-Studio/node_modules/earcut"))
const {emblem}=require('../TacoBell-Sign/profile.cjs')
const config={
 '69f4c5010':[31,32,33,34,51,53,52,15],
 '5aef38010':[3,5,4,28,35,45,46,18],
 '479cd3010':[26,27,28,29,45,47,46,13],
 '4ef7bf010':[22,23,24,25,38,40,39,16]
}
function frame(centre,right,front){
 const up=[0,0,1], vector=([x,y,z])=>add(add(mul(right,x),mul(up,y)),mul(front,z))
 const position=p=>add(centre,vector(p))
 const local=p=>{let d=sub(p,centre);return [dot(d,right),d[2],dot(d,front)]}
 return {centre,right,front,vector,position,local}
}
function principal(points){
 let [x,y]=points.reduce((s,p)=>add(s,mul(p,1/points.length)),[0,0,0]),dx=0,dy=0
 for(let p of points){const a=p[0]-x,b=p[1]-y;dx+=a*a-b*b;dy+=2*a*b}
 let r=Math.atan2(dy,dx)/2
 return [Math.cos(r),Math.sin(r),0]
}
function state(id){
 const [shell,feet,art,plate,bolts,wear,marks,purple]=config[id], a=open(files(id).dir)
 const body=a.mesh(shell),face=a.mesh(plate),letters=a.mesh(art)
 const right=principal(face.verts),front=cross(right,[0,0,1])
 const dir=dot(front,sub(bbox(letters.verts).center,bbox(body.verts).center))>0?1:-1
 const t=frame([0,0,0],mul(right,dir),mul(front,dir))
 const f=frame(t.position(bbox(body.verts.map(t.local)).center),t.right,t.front)
 const red=body.attr('_COLOR0',0)[2],dark=face.attr('_COLOR0',0)[2]
 const white=letters.attr('_COLOR0',letters.verts.findIndex((p,i)=>letters.attr('_COLOR1',i)[0]===236&&letters.attr('_COLOR0',i)[2]!==red))[2]
 return {a,id,f,shell,feet,art,plate,bolts,wear,marks,purple,red,white,dark}
}
function preview(st,before){
 const {a,f,shell,feet,art,plate,bolts,white,dark,red,purple}=st
 const vertices=[],faces=[]
 for(const index of [shell,feet,art,plate,bolts]){
   const q=a.mesh(index),base=vertices.length
   vertices.push(...(q.decodedVerts||q.verts).map(f.local))
   for(const tri of q.decodedTris||q.tris){
    if(new Set(tri).size<3)continue
    const k=tri[0],c=before?q.attr('_COLOR0',k)[2]:q.vb[(q.vb.readUInt32LE(4)>>>8)*2+4*k+2]
    const role=c===red?'red':index===plate?'black':index===art?(c===white?'white':c===purple?'purple':'edge'):c===dark?'black':index===bolts?'metal':'trim'
    faces.push([...tri.map(i=>i+base),role])
   }
 }
 return {vertices,faces,width:1.846}
}
if(require.main===module){
 for(const id of Object.keys(config)){
  const st=state(id), {a,f,shell,feet,art,plate,bolts,wear,marks}=st
  const xy=a.mesh(art).verts.map(f.local)
  const arrow=xy.filter(p=>p[1]<-.35)
  console.log(id,'front',f.front,'arrow',arrow.length,bbox(arrow).center,'tip',arrow.reduce((s,p)=>s+p[0]/arrow.length,0))
  fs.writeFileSync('before-'+id+'.json',JSON.stringify(preview(st,true)))
 }
}
module.exports={tb,files,mesh,config,state,preview,principal,frame,earcut,emblem,assert}

