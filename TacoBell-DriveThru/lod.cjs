'use strict'
const {specs,local,get}=require('./distance.cjs')
const {mesh,assert}=require('./base.cjs'),{solid,perimeter}=require('./drive.cjs')
const {sub,cross,norm,unit,dot,bbox,add}=mesh,fs=require('fs')
function sparePalette(a){
 const {dir,model:j}=a, index=236
 for(const m of j.meshes){
   const r=j.drawable.geometries[m.geometry].vertex_buffer, vb=fs.readFileSync(dir+'/'+j.buffer_files[r])
   if((vb.readUInt32LE(4)&255)!==38) continue
   for(let i=0;i<m.vertex_count;i++)assert.notEqual(get({vb},1,i)[2],index,'shared palette entry')
 }
 const offset=6053632,b=j.drawable.buffers.findIndex(b=>b.gfx_off===offset)
 const data=fs.readFileSync(dir+'/'+j.buffer_files[b])
 assert.equal(data.toString('hex',index*4,index*4+4),'ffbbffff')
 data.set([137,63,204],index*4)
 return {offset,data}
}
function simple(d,n){
 const p=Array.from({length:n+1},(_,i)=>[-(.376-d)*Math.cos(i*Math.PI/n),.292+(.376-d)*Math.sin(i*Math.PI/n)])
 return [...p,[.376-d,.129-d],[.917-d,.129-d],[.917-d,-.675+d],[-.917+d,-.675+d],[-.917+d,.129-d],[-.376+d,.129-d]]
}
function shell(s,outer,inner,front){
 const back=-.083, N=outer.length
 const pair=outer.map((p,i)=>{
   const outward=(a,b)=>unit([a[1]-b[1],b[0]-a[0],0])
   const normal=unit(add(outward(outer[(i+N-1)%N],p),outward(p,outer[(i+1)%N])))
   return [back,front].map(z=>s.v(p,z,normal,'trim'))
 })
 for(let i=0;i<N;i++){
   const [a,b]=pair[i],[c,d]=pair[(i+1)%N]
   s.triangle(a,b,d);s.triangle(a,d,c)
 }
 s.flat(outer,back,'trim',-1)
 if(!inner){s.flat(outer,front,'purple');return}
 const rim=outer.map((p,i)=>[p,inner[i]].map(v=>s.v(v,front,[0,0,1],'trim')))
 for(let i=0;i<N;i++){
   const [a,b]=rim[i],[c,d]=rim[(i+1)%N]
   s.triangle(a,b,d);s.triangle(a,d,c)
 }
 s.flat(inner,front,'black')
}
function distanceText(s,small){
 const box=(x,y,h,z,role)=>s.flat([[-x,y],[x,y],[x,y+h],[-x,y+h]],z,role)
 if(small){
  box(.886,-.644,.738,.059,'black')
  // The smallest proxy has 68 triangles in total. Keep a legible tilted bell silhouette.
  s.flat([[-.245,.066],[-.215,.276],[-.218,.415],[-.138,.54],[-.026,.565],[.078,.521],[.211,.372],[.316,.33],[.237,.215],[-.08,.057]],.064,'white')
  s.flat([[-.159,.086],[-.06,.186],[.224,.309],[.267,.294],[.04,.136]],.072,'purple')
 }else s.badge(2.7,.075,null,.641)
 box(.84,-.337,.303,.078,'text')
 s.flat([[-.56,-.431],[.415,-.431],[.415,-.359],[.565,-.461],[.415,-.563],[.415,-.491],[-.56,-.491]],.08,'white')
}
function generateLow(id){
 const {a,f,body,art,patch,posts,pu,wh,bk,dim,pi}=local(id)
 const small=id==='49f457010', nb=id==='6be8e8010', lo=id==='4f56ae010'
 const records=[], extra=[]
 const vb=Buffer.from(body.vb)
 const shape=solid(body,f,{})
 const swatch=role=>(role==='white'?wh:role==='black'?bk:pu).map(v=>(v+.5)/dim)
 const n=small?5:id==='6bb8cd010'?8:nb?10:art?18:10
 const curve=d=>art&&!nb&&id!=='6bb8cd010'?perimeter(d,n,2).map(([x,y])=>[x*.995,y<-.5?y-.008:y]):simple(d,n).map(([x,y])=>[id==='6bb8cd010'?x*.994:x,y])
 shell(shape,curve(0),small?null:curve(.025),small?.05:.063)
 if(!art)distanceText(shape,small)
 const originalColor=get(body,1,posts[0])
 records.push([body,shape.apply(patch,patch[0],(k,[x,y],role)=>{
  body.setAttr('_COLOR0',k,originalColor.slice(0,3).concat(get({vb},1,patch[0])[3]))
  const uv=role!=='text'?swatch(role):small?
    [(33.4+(y+.1855)*45)/dim,(244.6+x*34)/dim]:
    [(142.1-x*60)/dim,(196.3+(y+.1855)*78)/dim]
  body.setAttr('TEXCOORD_0',k,uv)
 })])
 for(const k of posts)body.setAttr('TEXCOORD_0',k,swatch('trim'))
 const originalWords=[]
 if(art){
   const take=art.verts.map((_,i)=>i).filter(i=>f.local(art.verts[i])[1]>-.033)
   const set=new Set(take)
   for(let k=0;k<art.verts.length;k++)if(!set.has(k))originalWords.push([k,art.verts[k]])
   const depths=bbox(take.map(i=>f.local(art.verts[i])))
   const s=solid(art,f,{})
   s.badge(lo?4.2:nb?.70:.48,depths.max[2],null,.641)
   if(nb)extra.push(sparePalette(a))
   const white=nb?80:pi===3?4:14, violet=nb?236:pi
   const uv1=get(art,4,take[0])
   records.push([art,s.apply(take,take[0],(k,[x,y],role)=>{
     const w=role==='white'
     art.setAttr('_COLOR0',k,lo?[255,0,6,255]:[255,255,w?white:violet,59])
     art.setAttr('_COLOR1',k,lo?[255,255,255,255]:w?[236,236,236,255]:[137,63,204,255])
     art.setAttr('TEXCOORD_0',k,lo?swatch(role):[.50+x*.55,.89-y*.22])
     art.setAttr('TEXCOORD_1',k,lo?uv1:[x+.5,.76-y])
   })])
 }
 const patches=[...a.patches(),...extra]
 assert(vb.subarray(96,128).equals(body.vb.subarray(96,128)),'whole body rescaled')
 const own=new Set(patch)
 for(let k=0;k<body.verts.length;k++)if(!own.has(k))assert(vb.subarray(128+k*8,136+k*8).equals(body.vb.subarray(128+k*8,136+k*8)))
 for(const [k,p] of originalWords)assert(norm(sub(art.decodedVerts[k],p))<.00005)
 for(let [q,{ids,T,V}] of records)for(let [i,j,k] of T){
   const a=cross(sub(V[j],V[i]),sub(V[k],V[i])),[r,s,t]=[i,j,k].map(x=>q.decodedVerts[ids[x]]),b=cross(sub(s,r),sub(t,r))
   assert(norm(b)>1e-10&&dot(unit(a),unit(b))>.93,'quantized triangle')
 }
 return {asset:a,patches,counts:records.map(([,r])=>[r.v,r.t]),kept:originalWords.length}
}
if(require.main===module)for(const id of process.argv.length>2?process.argv.slice(2):Object.keys(specs)){
 try{const {counts,kept}=generateLow(id);console.log(id,counts,kept,'letter and arrow vertices')}
 catch(e){process.exitCode=1;console.log(id,e.stack.split('\n').slice(0,7).join('\n'))}
}
module.exports={generateLow}
