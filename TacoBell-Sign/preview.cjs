// Orthographic studio view of the decoded storefront mesh. Unit scale is metres.
// node preview.cjs mesh.json preview.png [horizontal angle in degrees] [night]
'use strict';
const fs = require('node:fs'), z = require('node:zlib');
const [source, dest, degrees = '0', mode] = process.argv.slice(2);
const {vertices, faces, width = 3.05} = JSON.parse(fs.readFileSync(source, 'utf8'));
const angle = +degrees * Math.PI / 180, night = mode === 'night';
if (!faces.length || !(width > 0) || !(Math.abs(angle) < Math.PI / 2))
  throw Error('Expected a nonempty sign and an angle between -90 and 90 degrees');

const clamp = t => Math.min(1, Math.max(0,t)), byte = t => Math.round(255*clamp(t/255));
const dot = (a,b) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const minus = (a,b) => a.map((t,k)=>t-b[k]);
const cross = ([x,y,z],[u,v,w]) => [y*w-z*v,z*u-x*w,x*v-y*u];
const norm = a => a.map(t=>t/(Math.hypot(...a)||1));
const elevation = -0.10*Math.sin(Math.abs(angle));
const right = [Math.cos(angle),0,-Math.sin(angle)];
const eye = [Math.sin(angle)*Math.cos(elevation), Math.sin(elevation), Math.cos(angle)*Math.cos(elevation)];
const up = cross(eye,right);
const key = norm([-.53,.72,1]), fill = norm([.87,.18,.34]);
const used = new Set(faces.flatMap(([a,b,c])=>[a,b,c]));
const limits = a => {
  let lo=Infinity, hi=-Infinity;
  for(const i of used){const v=dot(vertices[i],a);lo=Math.min(lo,v);hi=Math.max(hi,v);}
  return [lo,hi];
};
const [l,r]=limits(right), [b,t]=limits(up), [back,front]=limits([0,0,1]);
const wall=Math.min(back-.009,front-.095), cx=(l+r)/2, cy=(t+b)/2-.007*width;
const W=1680, A=3, scale=W/(r-l+.153*width);
const H=2*Math.round((t-b+.142*width)*scale/2), size=W*H;
const screen = p => [W*.5+scale*(dot(p,right)-cx),H*.5-scale*(dot(p,up)-cy),dot(p,eye)];
const projected=vertices.map(screen);
const onWall = light => vertices.map(([x,y,d])=>screen([
  x+(wall-d)*light[0]/light[2], y+(wall-d)*light[1]/light[2], wall]));
const opacity=new Float32Array(size), cast=new Float32Array(size);
const depth=new Float32Array(size*A*A).fill(-Infinity), material=new Uint8Array(size*A*A);

// Triangle rasterizer shared by the camera and the two shadow projections.
function raster(P, mask){
  const factor=mask?1:A,w=W*factor,h=H*factor;
  for(const [a,b,c,role] of faces){
    const [ax,ay,ad]=P[a],[bx,by,bd]=P[b],[cx,cy,cd]=P[c];
    const x=ax*factor-.5,y=ay*factor-.5,u=bx*factor-.5,v=by*factor-.5,p=cx*factor-.5,q=cy*factor-.5;
    const left=Math.max(0,Math.ceil(Math.min(x,u,p))),right=Math.min(w-1,Math.floor(Math.max(x,u,p)));
    const top=Math.max(0,Math.ceil(Math.min(y,v,q))),bottom=Math.min(h-1,Math.floor(Math.max(y,v,q)));
    const det=(v-q)*(x-p)+(p-u)*(y-q);
    if (left>right || top>bottom || Math.abs(det)<1e-9) continue;
    let color=role==='purple'?1:role==='white'?2:0;
    if(!mask && !color){
      if(role!=='edge') throw Error('Unknown face role: '+role);
      let n=norm(cross(minus(vertices[b],vertices[a]),minus(vertices[c],vertices[a])));
      if(dot(n,eye)<0)n=n.map(k=>-k);
      color=byte(24+67*clamp(dot(n,key))+29*clamp(dot(n,fill))+12*clamp(n[1]));
    }
    const dx=(v-q)/det,dy=(p-u)/det,du=(q-y)/det,dv=(x-p)/det;
    for(let j=top;j<=bottom;j++){
      let m=(left-p)*dx+(j-q)*dy,n=(left-p)*du+(j-q)*dv;
      for(let i=left;i<=right;i++,m+=dx,n+=du){
        if(m < -1e-7 || n < -1e-7 || m+n>1.0000001) continue;
        const k=j*w+i;
        if(mask){mask[k]=1;continue;}
        const d=cd+(ad-cd)*m+(bd-cd)*n;
        if(d<depth[k])continue;
        depth[k]=d;material[k]=color;
      }
    }
  }
}
raster(projected);
raster(onWall([0,0,1]),opacity);
if(!night)raster(onWall(key),cast);

// Three separable box passes approximate a soft area light. All masks have
// clear borders; samples beyond the rendered wall contribute zero.
function blur(a,metres){
  const d=Math.max(1,Math.round(scale*metres)),den=1/(d*2+1);
  const tmp=new Float32Array(size);
  for(let pass=0;pass<3;pass++){
    for(let y=0;y<H;y++){
      let s=0,j=y*W;
      for(let x=-d;x<W;x++){
        if(x+d<W)s+=a[j+x+d];
        if(x>d)s-=a[j+x-d-1];
        if(x>=0)tmp[j+x]=s*den;
      }
    }
    for(let x=0;x<W;x++){
      let s=0;
      for(let y=-d;y<H;y++){
        if(y+d<H)s+=tmp[x+(y+d)*W];
        if(y>d)s-=tmp[x+(y-d-1)*W];
        if(y>=0)a[x+y*W]=s*den;
      }
    }
  }
  return a;
}
blur(opacity,.036);
if(!night)blur(cast,.012);
const purple=new Float32Array(size), white=new Float32Array(size);
const sides=new Float32Array(size), coverage=new Float32Array(size);
for(let y=0;y<H;y++)for(let x=0;x<W;x++){
  let p=0,f=0,n=0,s=0;
  for(let j=0;j<A;j++){
    const start=((y*A+j)*W+x)*A;
    for(let i=0;i<A;i++){
      const k=material[start+i];
      if(k===1)p++;else if(k===2)f++;else if(k){n++;s+=k;}
    }
  }
  const idx=x+y*W;
  purple[idx]=p/(A*A);white[idx]=f/(A*A);
  sides[idx]=s/(A*A);coverage[idx]=(p+f+n)/(A*A);
}
function halo(src){
  const near=blur(src.slice(),.009),far=blur(src.slice(),.056);
  for(let i=0;i<size;i++)near[i]=near[i]*.42+far[i]*1.21;
  return near;
}
const violet=night&&halo(purple),warm=night&&halo(white);
const raw=Buffer.alloc((3*W+1)*H);
let seed=0xc4a7;
const grain=()=>((seed=Math.imul(seed,1664525)+1013904223|0)/4294967296);
// Louver sections behind the sign. Reproject by height so pitch is stable
// under the alternate camera, including its slight upward viewing angle.
function louver(py){
  const a=(py+.043)/.109, f=a-Math.floor(a);
  if(f<.105)return 17+23*f;
  if(f<.146)return 19.4+(f-.105)*1000;
  if(f<.202)return 60.4-(f-.146)*264;
  if(f<.82)return 45.6-(f-.202)*9;
  return 17+23*(1-f)/.18;
}
for(let y=0;y<H;y++){
  const h=(cy+(H/2-y-.5)/scale-wall*up[2])/Math.cos(elevation);
  const wallColor=(louver(h-.34/scale)+louver(h)+louver(h+.34/scale))/3;
  for(let x=0;x<W;x++){
    const i=y*W+x,dx=x/W-.5,dy=y/H-.5;
    const daylight=1.06-.17*dx-.21*dy-.44*(dx*dx+dy*dy);
    const noise=grain()*3.6+grain()*1.5;
    const v=(wallColor+noise)*(night?.41:daylight)*(1-.38*cast[i]-.27*opacity[i]);
    const bg=1-coverage[i], s=sides[i]*(night?.52:1), p=purple[i], w=white[i];
    let m=0;
    if(p+w>0){
      const tilt=(a)=>.43*(a[i+1]-a[i-1])+.78*(a[i+W]-a[i-W]);
      m=tilt(purple)+tilt(white);
    }
    const edge=clamp(m)*38-clamp(-m)*48;
    const gloss=night?0:edge-18*dx-17*dy+noise*.24;
    const lit=night?1:daylight;
    const a=night?violet[i]*(1-p):0, b=night?warm[i]*(1-w):0;
    const k=y*(3*W+1)+1+x*3;
    raw[k]  =byte(bg*v*.97+s*.94*lit+p*((night?174:150)+gloss)+w*((night?255:244)+gloss)+a*115+b*105);
    raw[k+1]=byte(bg*v+s*.92*lit+p*((night?90:73)+gloss)+w*((night?250:241)+gloss)+a*39+b*88);
    raw[k+2]=byte(bg*(v*1.07+1)+s*1.04*lit+p*((night?255:192)+gloss)+w*((night?238:232)+gloss)+a*174+b*69);
  }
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
console.log(dest,W,H,faces.length,'triangles',night?'night':'day');
