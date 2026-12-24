'use strict'
// Dispenser proofs: render supplied texture atlases on both exported SixNG GLBs.
// Node 22+, no third-party packages. Output stays in this file's directory.
const fs=require('node:fs'),z=require('node:zlib'),path=require('node:path')
const {model,box}=require('../tacobuilding/read.cjs')
const {dot,add,sub,mul,cross,unit}=require('../tacobuilding/sign/mesh.cjs')
const root=path.resolve(__dirname,'../pepsi-tex')
const [a=path.join(root,'1-3710.png'),b=path.join(root,'2-2762.png'),name='original']=process.argv.slice(2)
if(!/^[a-zA-Z0-9_-]+$/.test(name))throw Error('Supply a filename prefix only')
function paeth(a,b,c){
 const da=Math.abs(b-c),db=Math.abs(a-c),dc=Math.abs(a+b-2*c)
 return da<=db&&da<=dc?a:db<=dc?b:c
}
function texture(file,w,h){
 const src=fs.readFileSync(file),ch=({2:3,6:4})[src[25]],stride=w*ch,parts=[]
 if(src.readUInt32BE(16)!==w || src.readUInt32BE(20)!==h || !ch || src[24]!==8 || src[28]!==0)
   throw Error(file+' must be a non-interlaced RGB(A) PNG '+w+'x'+h)
 for(let i=8;i<src.length;){
   let n=src.readUInt32BE(i)
   if(src.toString('ascii',i+4,i+8)==='IDAT')parts.push(src.subarray(i+8,i+8+n))
   i+=n+12
 }
 const raw=z.inflateSync(Buffer.concat(parts)),data=Buffer.alloc(w*h*4,255)
 for(let y=0,ptr=0;y<h;y++){
   const filter=raw[ptr++]
   for(let j=0;j<stride;j++,ptr++){
     let l=j<ch?0:raw[ptr-ch],t=!y?0:raw[ptr-stride-1],p=j<ch||!y?0:raw[ptr-stride-1-ch]
     raw[ptr]+=filter===1?l:filter===2?t:filter===3?((l+t)>>1):filter===4?paeth(l,t,p):0
     data[(y*w+Math.floor(j/ch))*4+j%ch]=raw[ptr]
   }
 }
 return {w,h,data}
}
function save(filename,w,h,raw){
 const u=n=>{let b=Buffer.alloc(4);b.writeUInt32BE(n);return b}
 const chunk=(k,v)=>{const c=Buffer.concat([Buffer.from(k),v]);return Buffer.concat([u(v.length),c,u(z.crc32(c))])}
 const rows=Buffer.alloc(h*(1+3*w))
 for(let j=0;j<h;j++)raw.copy(rows,1+j*(1+3*w),j*3*w,(j+1)*3*w)
 const file=path.join(__dirname,name+'-'+filename+'.png')
 fs.writeFileSync(file,Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),chunk('IHDR',Buffer.concat([u(w),u(h),Buffer.from([8,2,0,0,0])])),chunk('IDAT',z.deflateSync(rows)),chunk('IEND',Buffer.alloc(0))]))
 console.log(file)
}
const atlases=[texture(a,1024,512),texture(b,1024,1024)]
function load(dir){
 const d=model(path.join(root,'ex','models','levels','prop_am_drinks_dispenser_'+dir,'model.glb'))
 const meshes=[1,0].map(i=>({...d.geo(i),material:d.j.meshes[i].shader_index}))
 const center=box(meshes[0].verts).map(([l,h])=>(l+h)*.5)
 meshes.forEach(m=>m.verts=m.verts.map(v=>sub(v,center)))
 return meshes
}
const models=[load('01a_fc94d3010'),load('247_01a_fc952e010')]
const ss=2,sw=864,sh=768,W=sw*ss,H=sh*ss,images=[[],[]]
const sat=t=>Math.max(0,Math.min(255,t))

function shadowLights(mesh){
 const size=644,scale=size/1.025,c=size*.5
 const lights=[]
 for(let l=0;l<13;l++){
   const phi=l*2.399963,d=Math.sqrt(l/13)
   const f=unit([-.46+Math.cos(phi)*.76*d,-1.15,1.15+Math.sin(phi)*.88*d])
   const r=mul(unit(cross([0,0,1],f)),scale),s=mul(unit(cross(f,r)),scale)
   const vs=mesh.verts.map(p=>[c+dot(r,p),c+dot(s,p),dot(f,p)])
   const zbuf=new Float32Array(size*size).fill(-1)
   for(const t of mesh.tris){
     const [a,b,g]=t.map(j=>vs[j])
     const dx=b[0]-a[0],dy=b[1]-a[1],ex=g[0]-a[0],ey=g[1]-a[1],det=dx*ey-dy*ex
     if(Math.abs(det)<1e-6)continue
     const lx=Math.floor(Math.min(a[0],b[0],g[0])),ly=Math.floor(Math.min(a[1],b[1],g[1]))
     const hx=Math.ceil(Math.max(a[0],b[0],g[0])),hy=Math.ceil(Math.max(a[1],b[1],g[1]))
     for(let y=ly;y<=hy;y++)for(let x=lx;x<=hx;x++){
       const u=((x+.5-a[0])*ey-(y+.5-a[1])*ex)/det,v=((y+.5-a[1])*dx-(x+.5-a[0])*dy)/det,h=1-u-v
       if(u<0||v<0||h<0)continue
       const n=y*size+x
       zbuf[n]=Math.max(zbuf[n],a[2]*h+b[2]*u+g[2]*v)
     }
   }
   lights.push({f,r,s,size,c,zbuf})
 }
 return lights
}

function render(meshes,angle,elevation){
 const pitch=elevation*Math.PI/180,yaw=angle*Math.PI/180
 const eye=[Math.sin(yaw)*Math.cos(pitch),-Math.cos(yaw)*Math.cos(pitch),Math.sin(pitch)]
 const right=unit(cross([0,0,1],eye)),up=cross(eye,right)
 const distance=angle===0?5.1:2.15
 function project(v){
   const dz=distance-dot(v,eye)
   return [dot(v,right)*distance/dz,-dot(v,up)*distance/dz,1/dz]
 }
 const [[x0,x1],[y0,y1]]=box(meshes[0].verts.map(project))
 const focal=Math.min(W*.912/(x1-x0),H*.865/(y1-y0)),xc=(W-focal*(x0+x1))*.5,yc=(H*.98-focal*(y0+y1))*.5
 const lights=meshes.lights??=shadowLights(meshes[0])
 const depth=new Float32Array(W*H),color=Buffer.alloc(3*W*H),out=Buffer.alloc(sw*sh*3)
 const key=unit([-.52,-.76,.72]),fill=unit([.7,-.35,.22]),half=unit(add(key,eye)),kick=unit(add([.8,.5,.7],eye))
 for(const m of meshes){
   const {w,h,data}=atlases[m.material],decal=m.material===0
   let verts=m.verts.map((v,i)=>{
      let [x,y,q]=project(v),n=m.normal[i]
      let diffuse=.66+.40*Math.max(0,dot(n,key))+.14*Math.max(0,dot(n,fill))
      let s=decal?0:43*Math.pow(Math.max(0,dot(n,half)),36)+34*Math.pow(Math.max(0,dot(n,kick)),20)
      let lit=decal?(.65+.35*diffuse):diffuse
      return [xc+x*focal,yc+y*focal,q,m.uv[i][0]*w*q,m.uv[i][1]*h*q,lit*q,s*q]
   })
   for(const tri of m.tris){
     let [a,b,c]=tri.map(i=>verts[i])
     const lowX=Math.max(0,Math.floor(Math.min(a[0],b[0],c[0]))),highX=Math.min(W-1,Math.ceil(Math.max(a[0],b[0],c[0])))
     const lowY=Math.max(0,Math.floor(Math.min(a[1],b[1],c[1]))),highY=Math.min(H-1,Math.ceil(Math.max(a[1],b[1],c[1])))
     const dx=b[0]-a[0],dy=b[1]-a[1],ex=c[0]-a[0],ey=c[1]-a[1],det=dx*ey-dy*ex
     if(Math.abs(det)<1e-7)continue
     for(let y=lowY;y<=highY;y++)for(let x=lowX;x<=highX;x++){
       const i=y*W+x,j=i*3
       const u=((x+.5-a[0])*ey-(y+.5-a[1])*ex)/det,v=((y+.5-a[1])*dx-(x+.5-a[0])*dy)/det,r=1-u-v
       if(u<0||v<0||r<0)continue
       const q=a[2]*r+b[2]*u+c[2]*v,rawZ=1+distance-1/q
       if(rawZ+(decal?.0007:0)<depth[i])continue
       const tx=(a[3]*r+b[3]*u+c[3]*v)/q-.5,ty=(a[4]*r+b[4]*u+c[4]*v)/q-.5
       const ix=Math.floor(tx),iy=Math.floor(ty),fx=tx-ix,fy=ty-iy
       const l=ix&(w-1),t=iy&(h-1),ri=(ix+1)&(w-1),bo=(iy+1)&(h-1)
       const p0=4*(t*w+l),p1=4*(t*w+ri),p2=4*(bo*w+l),p3=4*(bo*w+ri)
       const f0=(1-fx)*(1-fy),f1=fx*(1-fy),f2=(1-fx)*fy,f3=fx*fy
       const alpha=decal?(data[p0+3]*f0+data[p1+3]*f1+data[p2+3]*f2+data[p3+3]*f3)/255:1
       if(alpha===0)continue
       const d=(a[5]*r+b[5]*u+c[5]*v)/q,s=(a[6]*r+b[6]*u+c[6]*v)/q
       depth[i]=rawZ
       for(let k=0;k<3;k++){
         const val=data[p0+k]*f0+data[p1+k]*f1+data[p2+k]*f2+data[p3+k]*f3
         color[j+k]=sat(color[j+k]*(1-alpha)+alpha*(val*d+s)+.5)
       }
     }
   }
 }
 const shaded=new Float32Array(W*H)
 const dirs=[]
 for(let k=0;k<8;k++)for(const t of [.003,.012,.032,.070]){
   let theta=k*.785398+t*6
   dirs.push([Math.round(focal*t*Math.cos(theta))+W*Math.round(focal*t*Math.sin(theta)),t])
 }
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){
   let i=y*W+x,j=3*i
   if(depth[i]){
      let shade=0
      for(let k=0;k<dirs.length;k++){
        let dist=dirs[k][1],dz=depth[i+dirs[k][0]]-depth[i]
        if(dz>dist*.64 && dz<.13)shade+=Math.min(1,dz/dist-.64)*(.15-dz)*.90
      }
      const range=depth[i]-1,fp=(distance-range)/(focal*distance),px=(x+.5-xc)*fp,py=(yc-y-.5)*fp
      const X=range*eye[0]+px*right[0]+py*up[0],Y=range*eye[1]+px*right[1]+py*up[1],Z=range*eye[2]+py*up[2]
      let blocked=0
      for(let k=0;k<lights.length;k++){
        const {f,r,s,size,c,zbuf}=lights[k]
        const l=(c+X*r[0]+Y*r[1])|0,t=(c+X*s[0]+Y*s[1]+Z*s[2])|0
        if(zbuf[t*size+l]>X*f[0]+Y*f[1]+Z*f[2]+.0045)blocked++
      }
      shaded[i]=Math.max(.57,1-shade*.25)*(1-.30*blocked/lights.length)
   }else{
      const yy=y/H,xx=x/W-.5
      const ix=(x-xc)/focal/distance,iy=(yc-y)/focal/distance
      const s=(distance*eye[2]+.3056)/(eye[2]-iy*up[2])
      const X=(distance-s)*eye[0]+s*(ix*right[0]+iy*up[0]),Y=(distance-s)*eye[1]+s*(ix*right[1]+iy*up[1])
      const dx=Math.max(0,Math.abs(X)-.249),dy=Math.max(0,Math.abs(Y)-.192),diff=dx*dx+dy*dy
      const shade=65*Math.exp(-diff/.001)+41*Math.exp(-diff/.012)
      const base=231+8*yy-9*Math.cos(2*Math.PI*yy)-14*xx*xx-shade
      color[j]=sat(base-8);color[j+1]=sat(base-2);color[j+2]=sat(base+5)
   }
 }
 const scratch=new Float32Array(W*H)
 for(const step of [1,W]){
    const src=step===1?shaded:scratch
    for(let i=0;i<depth.length;i++)if(depth[i]){
       let total=0,weight=0
       for(let k=-7;k<=7;k++){
         const j=i+k*step
         if(Math.abs(depth[j]-depth[i])>.02)continue
         const w=8-Math.abs(k)
         total+=src[j]*w
         weight+=w
       }
       if(step===1)scratch[i]=total/weight
       else for(let k=0;k<3;k++)color[i*3+k]=Math.round(color[i*3+k]*total/weight)
    }
 }
 if(angle===0) {
    const cw=1160,ch=430,cut=Buffer.alloc(cw*ch*3)
    for(let row=0;row<ch;row++){
      const i=((row+260)*W+(W-cw)/2)*3
      color.copy(cut,row*cw*3,i,i+cw*3)
    }
    save(meshes===models[0]?'standard':'247',cw,ch,cut)
 }
 for(let y=0;y<sh;y++)for(let x=0;x<sw;x++)for(let k=0;k<3;k++){
   let start=(ss*y*W+x*ss)*3+k,sum=0
   for(let v=0;v<ss;v++)for(let u=0;u<ss;u++)sum+=color[start+3*(v*W+u)]
   out[(y*sw+x)*3+k]=Math.round(sum/(ss*ss))
 }
 return out
}
function sheet(title,rows){
 const width=sw*rows[0].length,height=sh*rows.length,canvas=Buffer.alloc(width*height*3)
 rows.forEach((row,j)=>row.forEach(([m,view],i)=>{
   const tile=images[m][view]??=render(models[m],[-55,0,55,-22,24][view],[11,5,11,10,9][view])
   for(let y=0;y<sh;y++)tile.copy(canvas,((j*sh+y)*width+i*sw)*3,sw*y*3,sw*(y+1)*3)
 }))
 save(title,width,height,canvas)
}
sheet('front',[[[0,1],[1,1]]])
sheet('panels',[[[0,0],[0,1],[0,2]],[[1,0],[1,1],[1,2]]])

sheet('studio',[[[0,3],[1,4]]])

