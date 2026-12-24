const fs=require('fs'),path=require('path'),M=require('../tb-blind-research/mats.json'),{model,groups,box,show}=require('../tacobuilding/read.cjs'),{files}=require('../tacobuilding/trim/palettes.cjs');
const lods=Object.values(M).filter(e=>e.name.startsWith('int_ffd_5_gfa_bespoke_')&&e.name.endsWith('_lod'));
const nums={'506422733c4559f9':'1-5543','82573a65db070f41':'1-8944','ea4a557a2a589fbd':'5-16233','2294c496d1917a6e':'6-2427'}
function each(fn){for(let e of lods){
let id=e.id.split('@')[1].split('#')[0],diff=e.bindings[0][1][0][1],num=nums[diff],{dir}=files(id)
let a=model(path.join(dir,'model.glb')), {j,g,d,geo}=a;
for(let [i,m] of j.meshes.entries()){let nm=d.members[d.models[m.model].member];if(nm!==e.name)continue;
let f=geo(i);fn({id,num,diff,i,m,nm,f,g,d,j,geo})}
}}
function pixels(path){
  const buf=fs.readFileSync(path),z=require('node:zlib')
  let pos=8,info=[],raw=[];while(pos<buf.length){let len=buf.readUInt32BE(pos),chunk=buf.subarray(pos+8,pos+8+len),name=buf.toString('ascii',pos+4,pos+8); pos+=12+len;
  if(name==='IHDR')info=[chunk.readUInt32BE(0),chunk.readUInt32BE(4),chunk[8],chunk[9]];
  if(name==='IDAT')raw.push(chunk);}
  let data=z.inflateSync(Buffer.concat(raw));
  let [w,h,bits,c]=info; c=({6:4,2:3})[c];
  if(!c||bits!==8)throw Error(info);
  let rows=[];
  for(let y=0;y<h;y++){
    let i=(w*c+1)*y,filter=data[i],buf=data.subarray(i+1,i+1+w*c);let prev=y?rows[y-1]:[];
    for(let x=0;x<w*c;x++){let p=x>=c?buf[x-c]:0,q=prev[x]||0,r=x>=c?(prev[x-c]||0):0,t=p+q-r,da=Math.abs(t-p),db=Math.abs(t-q),dc=Math.abs(t-r);
    buf[x]=buf[x]+[0,p,q,(p+q)>>1,da<=db&&da<=dc?p:db<=dc?q:r][filter];}
    rows.push(buf);
  }
  return (x,y)=>Array.from(rows[y].subarray(c*x,c*x+3))
}
function red(px){let [r,g,b]=px; return r>g*1.45&&r>b*1.45&&b>=g*.8&&r-g>17}
function raster(f,fn){
let {verts,uv,tris}=f; for(let [n,t] of tris.entries()){
  let [[x1,y1],[x2,y2],[x3,y3]]=t.map(i=>uv[i].map(v=>v*256));
  let [a,b,c]=t.map(i=>verts[i]),d=(y2-y3)*(x1-x3)+(x3-x2)*(y1-y3);
  if(Math.abs(d)<.001)continue;
  for(let x=Math.floor(Math.min(x1,x2,x3));x<=Math.max(x1,x2,x3);x++)for(let y=Math.floor(Math.min(y1,y2,y3));y<=Math.max(y1,y2,y3);y++){
    let u=((y2-y3)*(x+.5-x3)+(x3-x2)*(y+.5-y3))/d,v=((y3-y1)*(x+.5-x3)+(x1-x3)*(y+.5-y3))/d,w=1-u-v;if(Math.min(u,v,w)<-1e-5)continue;
    fn({n,t,x,y,p:a.map((val,i)=>u*val+v*b[i]+w*c[i])});
  }
}}
function classify(tr){let [X,Y,Z]=box(tr);
if(X[0]>3.55&&X[1]<4.25&&Y[0]>.07&&Y[1]<.75&&Z[1]-Z[0]>.05&&(X[1]-X[0]>.54||Y[1]-Y[0]>.54)){
 if(X[1]<3.61)return "columnX";if(Y[1]<.12)return "columnY1";if(Y[0]>.69)return "columnY2";
}
if(Z[0]>2.70&&Z[0]<2.75&&Z[1]>3.3&&Z[1]<3.35&&X[1]<.1&&((X[1]-X[0]>2.14&&X[1]-X[0]<2.21&&Y[1]-Y[0]<.02)||(Y[1]-Y[0]>2.14&&Y[1]-Y[0]<2.21&&X[1]-X[0]<.02)))return "blind";
return "other";}


const manifest=JSON.parse(fs.readFileSync('../../Taco Bell Exterior/Ranges.json'));
each(({num,f,id,nm,i})=>{
 const {json}=files(id),j=JSON.parse(fs.readFileSync(json)),vb=j.drawable.buffers[j.drawable.geometries[j.meshes[i].geometry].vertex_buffer]
 const t=f.tris.filter(row=>classify(row.map(k=>f.verts[k]))!=='other'), ids=new Set(t.flat())
 const neighbors=f.tris.filter(row=>!t.includes(row)&&row.some(k=>ids.has(k)))
 let start=0;console.log(num,id,i,j.meshes[i].vertex_count,'V',Object.keys(vb),vb.gfx_off,'rows',ids.size,'shared',neighbors.length)
 console.log(j.source.streams.map(([a,b,n],k)=>{let r=k+' '+start+'..'+(start+n)+(manifest.entries.some(e=>e.offset===a)?' patched':'');start+=n;return r}).join(' | '))
 let selected=new Set(neighbors.flat().filter(k=>ids.has(k)))
 console.log([...selected].map(k=>[k,f.uv[k],f.verts[k]]))
})