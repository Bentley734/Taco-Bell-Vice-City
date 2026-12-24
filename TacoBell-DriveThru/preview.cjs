// Studio render of a decoded drive-thru sign, in metres. No external packages.
// node preview.cjs mesh.json preview.png [horizontal angle in degrees]
'use strict';
const fs=require('node:fs'), z=require('node:zlib');
const [source,dest,degrees='0']=process.argv.slice(2);
const {vertices,faces}=JSON.parse(fs.readFileSync(source,'utf8'));
const pair=process.argv[5];
if(pair){
  const second=JSON.parse(fs.readFileSync(pair,'utf8')),count=vertices.length;
  for(let v of vertices)v[0]-=1.047;
  for(let [x,y,z] of second.vertices)vertices.push([x+1.047,y,z]);
  for(let [i,j,k,role] of second.faces)faces.push([i+count,j+count,k+count,role]);
}
const angle=Number(degrees)*Math.PI/180;
if(!faces.length || !(Math.abs(angle)<Math.PI/2))throw Error('Expected a mesh and angle between -90 and 90 degrees');
const clamp=t=>Math.min(1,Math.max(0,t)),byte=t=>Math.round(255*clamp(t/255));
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const minus=(a,b)=>a.map((v,k)=>v-b[k]);
const cross=([x,y,z],[u,v,w])=>[y*w-z*v,z*u-x*w,x*v-y*u];
const norm=a=>{const l=Math.hypot(...a)||1;return a.map(v=>v/l);};
const elevation=.064+.135*Math.sin(Math.abs(angle));
const right=[Math.cos(angle),0,-Math.sin(angle)];
const eye=[Math.sin(angle)*Math.cos(elevation),Math.sin(elevation),Math.cos(angle)*Math.cos(elevation)];
const up=cross(eye,right),key=norm([-.53,.78,1]),fill=norm([.88,.29,.34]);
const rim=norm([.55,.71,-.81]),half=norm(key.map((v,i)=>v+eye[i]));
const floor=-1.046,center=[0,-.195,0];
const W=1680, H=pair?816:1620, A=3, scale=pair?387:754, size=W*H;
const screen=p=>[W*.5+scale*dot(minus(p,center),right),H*.5-scale*dot(minus(p,center),up),dot(p,eye)];
const materials={
  purple:[137,64,190],white:[247,245,242],black:[43,42,49],
  edge:[40,37,46],trim:[79,37,119],metal:[157,158,164],red:[181,23,37]
};
const depth=new Float32Array(size*A*A).fill(-Infinity),paint=new Uint32Array(size*A*A);
const contact=new Float32Array(size),ambient=new Float32Array(size),cast=new Float32Array(size);
function shade(a,b,c,role){
  if(!Object.hasOwn(materials,role))throw Error('Unrecognized mesh material '+role);
  let n=norm(cross(minus(vertices[b],vertices[a]),minus(vertices[c],vertices[a])));
  if(dot(n,eye)<0)n=n.map(v=>-v);
  const k=clamp(dot(n,key)),f=clamp(dot(n,fill)),r=clamp(dot(n,rim));
  const light=.46+.60*k+.23*f+.22*r+.05*clamp(n[1]);
  const spec=clamp(dot(n,half)), grazing=(1-clamp(dot(n,eye)))**4;
  const shine=(role==='metal'?104*spec**9+25*r+38*grazing:
    (role==='black'?4:11)*spec**16+8*grazing+5*r);
  const rgb=materials[role].map(v=>byte(v*light+shine));
  return 0x1000000|(rgb[0]<<16)|(rgb[1]<<8)|rgb[2];
}

// Orthographic barycentric rasterizer for the camera and two floor projections.
function raster(P,shadow=false){
  const factor=shadow?1:A,w=W*factor,h=H*factor;
  for(const [a,b,c,role] of faces){
    const [ax,ay,ad]=P[a],[bx,by,bd]=P[b],[cx,cy,cd]=P[c];
    const x=ax*factor-.5,y=ay*factor-.5,u=bx*factor-.5,v=by*factor-.5,p=cx*factor-.5,q=cy*factor-.5;
    const left=Math.max(0,Math.ceil(Math.min(x,u,p))),rt=Math.min(w-1,Math.floor(Math.max(x,u,p)));
    const top=Math.max(0,Math.ceil(Math.min(y,v,q))),bottom=Math.min(h-1,Math.floor(Math.max(y,v,q)));
    const det=(v-q)*(x-p)+(p-u)*(y-q);
    if(left>rt||top>bottom||Math.abs(det)<1e-9)continue;
    const color=shadow?0:shade(a,b,c,role);
    const dx=(v-q)/det,dy=(p-u)/det,du=(q-y)/det,dv=(x-p)/det;
    for(let j=top;j<=bottom;j++){
      let m=(left-p)*dx+(j-q)*dy,n=(left-p)*du+(j-q)*dv;
      for(let i=left;i<=rt;i++,m+=dx,n+=du){
        if(m < -1e-7 || n < -1e-7 || m+n>1.0000001)continue;
        const k=j*w+i,d=cd+(ad-cd)*m+(bd-cd)*n;
        if(shadow){
          if(shadow==='broad')cast[k]=1;
          else {
            contact[k]=Math.max(contact[k],clamp(1.3-d*11));
            ambient[k]=Math.max(ambient[k],clamp(1.1-d*2));
          }
        }else if(d>=depth[k]-1e-8){depth[k]=d;paint[k]=color;}
      }
    }
  }
}
raster(vertices.map(screen));
const project=(sx,sz)=>vertices.map(([x,y,z])=>{
  const height=Math.max(0,y-floor),p=screen([x+height*sx,floor,z+height*sz]);
  p[2]=height;
  return p;
});
raster(project(.16,-.38),'broad');
raster(project(.12,-.72),'contact');
raster(project(-.12,.44),'contact');

// The foreshortened floor makes the width and height of each penumbra differ.
const scratch=new Float32Array(size);
function blur(a,rx,ry){
  const dx=Math.round(scale*rx),dy=Math.max(1,Math.round(scale*ry));
  for(let pass=0;pass<3;pass++){
    for(let y=0;y<H;y++){
      let s=0,j=y*W;
      for(let x=-dx;x<W;x++){
        if(x+dx<W)s+=a[j+x+dx];
        if(x>dx)s-=a[j+x-dx-1];
        if(x>=0)scratch[j+x]=s/(dx*2+1);
      }
    }
    for(let x=0;x<W;x++){
      let s=0;
      for(let y=-dy;y<H;y++){
        if(y+dy<H)s+=scratch[x+(y+dy)*W];
        if(y>dy)s-=scratch[x+(y-dy-1)*W];
        if(y>=0)a[x+y*W]=s/(dy*2+1);
      }
    }
  }
}
blur(contact,.009,.0028);
blur(ambient,.058,.006+elevation*.04);
blur(cast,.17,.014+elevation*.095);
const raw=Buffer.alloc((3*W+1)*H),stride=W*A;
let seed=0x51376;
const grain=()=>((seed=Math.imul(seed,1664525)+1013904223|0)/4294967296);
const near=(k,j)=>clamp((depth[k+j]-depth[k]-.002)*85);
for(let y=0;y<H;y++)for(let x=0;x<W;x++){
  let r=0,g=0,b=0,n=0;
  for(let j=0;j<A;j++){
    const start=((y*A+j)*W+x)*A;
    for(let i=0;i<A;i++){
      const col=paint[start+i];
      if(!col)continue;
      n++;r+=(col>>16)&255;g+=(col>>8)&255;b+=col&255;
    }
  }
  const x0=x/W-.5,y0=y/H-.5,t=x+y*W;
  const sweep=222-13*x0-8*y0-24*(x0*x0+y0*y0)+12*clamp((y0-.09)*3);
  const base=sweep*(1-.49*contact[t]-.25*ambient[t]-.136*cast[t]);
  const k=(y*A+1)*stride+x*A+1;
  let gloss=0,ao=0;
  if(paint[k]){
    const luma=j=>(paint[k+j]>>8)&255;
    const delta=.42*(luma(A)-luma(-A))+.75*(luma(A*stride)-luma(-A*stride));
    gloss=Math.max(-12,Math.min(10,delta*.08));
    for(const j of [A*3,A*9,A*18]){
      ao+=near(k,-j)*.025+near(k,-j*stride)*.045+near(k,-j*(stride+1))*.043;
      ao+=(near(k,j)+near(k,j*stride))*.011;
    }
  }
  const exposure=1-.11*x0-.15*y0-.10*(x0*x0+y0*y0)-ao;
  const fg=n/(A*A),bg=1-fg,noise=grain()*.90+grain()*.44;
  const offset=fg*gloss+noise,idx=y*(3*W+1)+1+x*3;
  raw[idx]=byte(bg*(base-2.4)+r*exposure/(A*A)+offset);
  raw[idx+1]=byte(bg*(base-.4)+g*exposure/(A*A)+offset);
  raw[idx+2]=byte(bg*(base+3.1)+b*exposure/(A*A)+offset);
}
function u32(n){const a=Buffer.alloc(4);a.writeUInt32BE(n);return a;}
function chunk(type,data){
  const body=Buffer.concat([Buffer.from(type),data]);
  return Buffer.concat([u32(data.length),body,u32(z.crc32(body))]);
}
fs.writeFileSync(dest,Buffer.concat([
  Buffer.from('89504e470d0a1a0a','hex'),
  chunk('IHDR',Buffer.concat([u32(W),u32(H),Buffer.from([8,2,0,0,0])])),
  chunk('IDAT',z.deflateSync(raw)),chunk('IEND',Buffer.alloc(0))
]));
console.log(dest,W,H,faces.length,'triangles at',degrees,'degrees');
