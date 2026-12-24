'use strict'
// Studio comparison of the two decoded 02a meshes. No GUI or game needed.
const fs=require('node:fs'),path=require('node:path'),z=require('node:zlib'),assert=require('node:assert/strict')
const {model}=require((process.env.WAR||require("node:path").resolve(__dirname, "../TOOL-Wardrobe"))+'/work/tacobuilding/read.cjs')
process.chdir(__dirname)
const debug=process.argv.includes('--test')
function load(dir){
  const [file]=fs.globSync('audit/'+dir+'/models/levels/mint_seating_tacobomb_02a_*/model.glb')
  return model(file)
}
const before=load('before'),after=load(debug?'before':'after')
function texture(file){
  const bytes=fs.readFileSync(file),w=bytes.readUInt32BE(16),h=bytes.readUInt32BE(20)
  assert.equal(bytes[25],6)
  const chunks=[]
  for(let p=8;p<bytes.length;){
    const n=bytes.readUInt32BE(p)
    if(bytes.toString('ascii',p+4,p+8)==='IDAT')chunks.push(bytes.subarray(p+8,p+8+n))
    p+=12+n
  }
  const raw=z.inflateSync(Buffer.concat(chunks)),s=w*4+1
  for(let y=0;y<h;y++)for(let x=0;x<s-1;x++){
    const p=y*s+x+1,a=x<4?0:raw[p-4],b=y?raw[p-s]:0,c=y&&x>=4?raw[p-s-4]:0
    const u=Math.abs(b-c),v=Math.abs(a-c),r=Math.abs(a+b-2*c)
    switch(raw[y*s]){
      case 1:raw[p]+=a;break
      case 2:raw[p]+=b;break
      case 3:raw[p]+=(a+b)>>1;break
      case 4:raw[p]+=u<=v&&u<=r?a:v<=r?b:c;break
    }
  }
  return {raw,at:(u,v)=>1+((Math.floor(u*w)&(w-1))<<2)+(Math.floor(v*h)&(h-1))*s}
}
const meshes=before.g.meshes.map((m,i)=>{
  const a=before.geo(i),b=after.geo(i)
  assert.deepEqual(a.verts,b.verts);assert.deepEqual(a.tris,b.tris)
  if(i!==1)assert.deepEqual(a.ink,b.ink)
  else if(!debug)assert.notDeepEqual(a.ink,b.ink)
  const tex=texture(path.resolve(before.dir,before.j.materials[i].base_color))
  return {...a,ink2:b.ink,tex}
})
const unit=v=>v.map(t=>t/Math.hypot(...v))
const dot=(v,t)=>v[0]*t[0]+v[1]*t[1]+v[2]*t[2]
const clamp=x=>Math.min(1,Math.max(x,0))
const basis=([x,y,z])=>{
  const [p,q]=unit([-y,x,0])
  return [[p,q,0],[z*q,-z*p,-Math.hypot(x,y)],[x,y,z]]
}
const eye=unit([-.455,-1,.48]),view=basis(eye)
const aa=2,width=debug?480:820,height=Math.round(width*.78)
const W=width*aa,H=height*aa,N=W*H,S=W/2.69
const plane=()=>new Float32Array(N)
const depth=plane().fill(-10),nx=plane(),ny=plane(),nz=plane(),shine=plane(),light=plane()
const tier=new Uint8Array(N),rgb=new Float32Array(6*N)
const px=plane(),py=plane(),pz=plane()
function raster(axes,w,h,scale,depthMap,shadow){
  for(const [idx,m] of meshes.entries()){
    if(shadow&&idx>=4)continue
    const projected=m.verts.map(v=>{
      const p=[v[0],v[1],v[2]-.49]
      return [w/2+dot(p,axes[0])*scale,h/2+dot(p,axes[1])*scale,dot(p,axes[2])]
    })
    for(const [a,b,c] of m.tris){
      const [x0,y0,z0]=projected[a],[x1,y1,z1]=projected[b],[x2,y2,z2]=projected[c]
      const det=(x1-x0)*(y2-y0)-(y1-y0)*(x2-x0)
      if(Math.abs(det)<1e-8)continue
      const xMin=Math.max(0,Math.ceil(Math.min(x0,x1,x2))),xMax=Math.min(w-1,Math.floor(Math.max(x0,x1,x2)))
      const yMin=Math.max(0,Math.ceil(Math.min(y0,y1,y2))),yMax=Math.min(h-1,Math.floor(Math.max(y0,y1,y2)))
      for(let y=yMin;y<=yMax;y++)for(let x=xMin;x<=xMax;x++){
        const B=((x-x0)*(y2-y0)-(y-y0)*(x2-x0))/det,C=((x1-x0)*(y-y0)-(y1-y0)*(x-x0))/det,A=1-B-C
        if(A< -1e-8||B< -1e-8||C< -1e-8)continue
        const d=A*z0+B*z1+C*z2,k=x+y*w
        if(d<depthMap[k]-.00002)continue
        if(shadow){depthMap[k]=d;continue}
        const mix=(arr,i)=>A*arr[a][i]+B*arr[b][i]+C*arr[c][i]
        const u=mix(m.uv,0),v=mix(m.uv,1),offset=m.tex.at(u,v),tex=m.tex.raw
        const alpha=idx<4?1:tex[offset+3]/255
        if(alpha<.015)continue
        if(idx<4||depthMap[k]<-5){
          depthMap[k]=d;tier[k]=idx+1
          nx[k]=mix(m.normal,0);ny[k]=mix(m.normal,1);nz[k]=mix(m.normal,2)
        }
        for(let i=0;i<3;i++){
          const base=Math.pow(tex[offset+i]/255,2.2)*alpha/255
          rgb[k*6+i]=rgb[k*6+i]*(1-alpha)+base*mix(m.ink,i)
          rgb[k*6+i+3]=rgb[k*6+i+3]*(1-alpha)+base*mix(m.ink2,i)
        }
      }
    }
  }
}
raster(view,W,H,S,depth,false)
for(let k=0;k<N;k++){
  const x=(k%W-W*.5)/S,y=(Math.floor(k/W)-H*.5)/S
  if(!tier[k]){depth[k]=(-.49-y*view[1][2])/eye[2];nz[k]=1}
  const d=depth[k]
  px[k]=x*view[0][0]+y*view[1][0]+d*eye[0]
  py[k]=x*view[0][1]+y*view[1][1]+d*eye[1]
  pz[k]=x*view[0][2]+y*view[1][2]+d*eye[2]
  light[k]=tier[k]?.22+.07*nz[k]:1
}
// Sample two broad softboxes plus a skylight hemisphere using depth maps.
const R=debug?480:920,sz=R/2.75,map=new Float32Array(R*R)
function sample(direction,weight){
  const axes=basis(direction),[r,t,l]=axes,half=unit(l.map((v,i)=>v+eye[i]))
  map.fill(-9);raster(axes,R,R,sz,map,true)
  for(let k=0;k<N;k++){
    const n=l[0]*nx[k]+l[1]*ny[k]+l[2]*nz[k]
    if(n<=0)continue
    const x=px[k],y=py[k],z=pz[k]
    const i=Math.round(R/2+sz*(x*r[0]+y*r[1]+z*r[2])),j=Math.round(R/2+sz*(x*t[0]+y*t[1]+z*t[2]))
    const delta=(i>=0&&j>=0&&i<R&&j<R)?map[i+j*R]-(x*l[0]+y*l[1]+z*l[2]):-9
    const occluded=delta>.004+.003/Math.max(n,.12)
    if(!tier[k]){
      if(occluded)light[k]-=weight*n*(.18+.92/(1+delta*5))
    }else if(!occluded){
      light[k]+=weight*n
      const s=Math.max(0,half[0]*nx[k]+half[1]*ny[k]+half[2]*nz[k])
      shine[k]+=weight*Math.pow(s,32)*.12
    }
  }
}
for(const [dir,spread,energy,num] of [[[.8,-1,1.45],1.15,.85,25],[[-1,.2,.85],.8,.46,18],[null,0,.8,36]]){
  const count=debug?Math.round(num/3):num
  for(let i=0;i<count;i++){
    const f=(i+.5)/count,a=i*2.39996,c=Math.cos(a),s=Math.sin(a),d=Math.sqrt(f)*spread
    sample(dir?unit([dir[0]+c*d,dir[1]+s*d,dir[2]]):unit([c*Math.sqrt(1-f*f),s*Math.sqrt(1-f*f),f]),energy/count)
  }
}
// Filter the contact shadow on the floor without letting it blur the model.
const shadow=plane(),weight=plane(),scratch=plane()
for(let i=0;i<N;i++)if(!tier[i]){shadow[i]=light[i];weight[i]=1}
function blur(src,step,size,radius){
  for(let j=0;j<N/size;j++){
    const start=step===1?j*W:j
    let sum=0
    for(let q=-radius;q<size;q++){
      if(q+radius<size)sum+=src[start+(q+radius)*step]
      if(q>radius)sum-=src[start+(q-radius-1)*step]
      if(q>=0)scratch[start+q*step]=sum/(radius*2+1)
    }
  }
  src.set(scratch)
}
for(const a of [shadow,weight])for(let pass=0;pass<3;pass++){
  blur(a,1,W,Math.round(.046*S))
  blur(a,W,H,Math.round(.021*S))
}
for(let k=0;k<N;k++)if(!tier[k]){
  const dx=Math.max(Math.abs(px[k])-.02,0),dy=Math.max(Math.abs(py[k])-.595,0)
  const bx=Math.max(Math.abs(Math.abs(px[k])-.747)-.239,0)
  const dist=Math.min(Math.hypot(bx,dy),Math.hypot(dx,py[k]))
  light[k]=.06*light[k]+.94*shadow[k]/weight[k]-.26*Math.exp(-dist*28)
}
const out=Buffer.alloc((width*6+1)*height)
for(let y=0;y<height;y++)for(let x=0;x<width;x++)for(let channel=0;channel<6;channel++){
  let value=0
  const u=x/width-.5,v=y/height-.5,m=channel%3
  for(let j=0;j<aa;j++)for(let i=0;i<aa;i++){
    const k=(aa*y+j)*W+aa*x+i
    if(tier[k]){
      const linear=rgb[k*6+channel]*light[k]+shine[k]+.0004
      value+=255*clamp(linear)**(1/2.2)
    }else{
      value+=([237,236,239][m]-27*u*u-17*v*v+6*v)*Math.sqrt(Math.max(light[k],.08))
    }
  }
  const o=y*(width*6+1)+1+3*(x+(channel>=3?width:0))+m
  out[o]=Math.round(value/(aa*aa))
}
function u32(n){const b=Buffer.alloc(4);b.writeUInt32BE(n);return b}
function chunk(name,data){
  const bytes=Buffer.concat([Buffer.from(name),data])
  return Buffer.concat([u32(data.length),bytes,u32(z.crc32(bytes))])
}
const filename=debug?'test-preview.png':'Comparison.png'
fs.writeFileSync(filename,Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),
  chunk('IHDR',Buffer.concat([u32(2*width),u32(height),Buffer.from([8,2,0,0,0])])),
  chunk('IDAT',z.deflateSync(out)),chunk('IEND',Buffer.alloc(0))]))
console.log(filename)
