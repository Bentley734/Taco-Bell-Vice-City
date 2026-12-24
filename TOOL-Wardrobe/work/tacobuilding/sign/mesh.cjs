const fs = require('fs'), path=require('path'), assert=require('assert');
const XYZ=[0,1,2], V=(a,b,fn)=>a.map((x,k)=>fn(x,b[k])), add=(a,b)=>V(a,b,(x,y)=>x+y), sub=(a,b)=>V(a,b,(x,y)=>x-y), mul=(a,c)=>a.map(x=>x*c), dot=(a,b)=>a.reduce((s,x,k)=>s+x*b[k],0), cross=([x,y,z],[u,v,w])=>[y*w-z*v,z*u-x*w,x*v-y*u], norm=a=>Math.hypot(...a), unit=a=>mul(a,1/(norm(a)||1));
function bbox(points){
 let min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];
 for (const point of points) for(const k of XYZ){min[k]=Math.min(min[k],point[k]);max[k]=Math.max(max[k],point[k])}
 return {min,max,size:sub(max,min),center:mul(add(max,min),.5)};
}
function open(dir){
 const model=JSON.parse(fs.readFileSync(path.join(dir,'model.json'))),g=fs.readFileSync(path.join(dir,'model.glb')),t=JSON.parse(g.subarray(20,20+g.readUInt32LE(12))),glbo=28+g.readUInt32LE(12),cache=new Map;
 function mesh(index) {
  if(cache.has(index))return cache.get(index);
  const info=model.meshes[index],geo=model.drawable.geometries[info.geometry],vertexOffset=model.drawable.buffers[geo.vertex_buffer].gfx_off,indexOffset=model.drawable.buffers[geo.index_buffer].gfx_off;
  const vb=fs.readFileSync(path.join(dir,model.buffer_files[geo.vertex_buffer])),ib=fs.readFileSync(path.join(dir,model.buffer_files[geo.index_buffer]));
  const p=t.meshes.find(o=>o.name===info.name)?.primitives[0];
  function attr(name,i){
   const h=t.accessors[name==='indices'?p.indices:p.attributes[name]];if(!h)return;
   const r=t.bufferViews[h.bufferView],x=glbo+(r.byteOffset||0)+(h.byteOffset||0),n=h.type==='SCALAR'?1:+h.type.slice(-1);
   const [rd,len]=({5121:['readUInt8',1],5123:['readUInt16LE',2],5125:['readUInt32LE',4],5126:['readFloatLE',4]})[h.componentType];
   return Array.from({length:n},(_,j)=>g[rd](x+i*(r.byteStride||n*len)+j*len));
  }
  const min=XYZ.map(i=>vb.readFloatLE(96+4*i)),scale=XYZ.map(i=>vb.readFloatLE(112+4*i));
  const axis=info.position_axis_order||XYZ;
  const verts=Array.from({length:info.vertex_count},(_,i)=>{
    let off=128+i*8;
    const u=[vb[off]+256*vb.readUInt16LE(off+2),vb[off+1]+256*vb.readUInt16LE(off+4),vb.readUInt16LE(off+6)];
    const v=[0,0,0];XYZ.forEach(k=>v[axis[k]]=min[k]+scale[k]*u[k]);
    if(p){const [x,z,y]=attr('POSITION',i);assert(norm(sub(v,[x,-y,z]))<0.0001,'decode position '+index+': '+v+' '+[x,-y,z])}
    return v;
  });
  const n=ib.readUInt32LE()&0x7fffffff,nt=ib.readUInt32LE(4),nv=ib.readUInt32LE(8),tr=12+16*n,vr=tr+4*nt;
  assert(vr+nv*2<=ib.length && nt===info.triangle_count,'unexpected index format for '+info.name);
  const chunks=Array.from({length:n},(_,i)=>{
    let off=12+16*i,vo=ib.readUInt16LE(off+4),to=ib.readUInt16LE(off+6),vc=(ib[off]&127)+1,tc=((ib.readUInt16LE(off)>>7)&127)+1;
    let map=Array.from({length:vc},(_,j)=>ib.readUInt16LE(vr+2*(vo+j)));
    assert(map.every(x=>x<verts.length));let faces=Array.from({length:tc},(_,j)=>XYZ.map(s=>map[(ib.readUInt32LE(tr+4*(to+j))>>(s*7))&127]));
    return {id:i,off,vo,to,vc,tc,map,faces};
  });
  const tris=chunks.flatMap(c=>c.faces);
  assert(tris.length===nt && tris.flat().every(x=>x!==undefined),'index count mismatch');
  const streams=[];
  for(let s=1;s<=22;s++){
   let code=vb.readUInt32LE(s*4);if(!code)continue;
   let off=(code>>>8)*2,fmt=code&255;
   const stride=fmt===66?8:4;
   streams.push({s,off,fmt,stride});
  }
  const initial=Buffer.from(vb),slots={_COLOR0:1,_COLOR1:12,NORMAL:2,TEXCOORD_0:3,TEXCOORD_1:4,TEXCOORD_2:5};
  function setAttr(name,i,values){
   const a=streams.find(z=>z.s===slots[name]); assert(a,'unavailable attribute '+name);
   assert(Number.isInteger(i)&&i>=0&&i<verts.length&&values.every(Number.isFinite));
   const off=a.off+a.stride*i;
   if(name==='NORMAL'){
    assert(a.fmt===33&&values.length===3&&norm(values)>0);
    const [x,y,z]=values, sum=Math.abs(x)+Math.abs(y)+Math.abs(z);
    let u=z<0?(x<0?-1:1)*(1-Math.abs(y/sum)):x/sum,v=z<0?(y<0?-1:1)*(1-Math.abs(x/sum)):y/sum;
    const bits=Math.round(511.5*(u+1))|(Math.round(511.5*(v+1))<<10);
    vb.writeUInt32LE(((vb.readUInt32LE(off)&0xfff00000)|bits)>>>0,off);
   }else if(name.startsWith('_COLOR')){
    assert(a.fmt===38&&values.length===4);
    values.forEach((v,k)=>{assert(v>=0&&v<=255);vb[off+k]=Math.round(v)});
   }else{
    assert(values.length===2);
    if(a.fmt===66)values.forEach((v,k)=>vb.writeFloatLE(v,off+4*k));
    else {assert(a.fmt===40);values.forEach((v,k)=>vb.writeInt16LE(Math.round(v*8192),off+2*k))}
   }
  }
  const dirty=new Set;
  const maxInt=[16777215,16777215,65535];
  function setPosition(i,pos){
   assert(Number.isInteger(i)&&i>=0&&i<verts.length&&pos.length===3&&pos.every(Number.isFinite));
   verts[i]=pos.slice();dirty.add(i);
  }
  function encodePositions(){
   const box=bbox(verts);
   XYZ.forEach(k=>{
    let lo=box.min[axis[k]],hi=box.max[axis[k]];
    if(lo<min[k]-.49*scale[k]||hi>min[k]+scale[k]*(maxInt[k]+.49)){
     const low=Math.floor((lo-.00001)*2048)/2048,high=Math.ceil((hi+.00001)*2048)/2048;
     min[k]=Math.fround(low);scale[k]=Math.fround((high-low)/maxInt[k]);
     vb.writeFloatLE(min[k],96+4*k);vb.writeFloatLE(scale[k],112+4*k);
     verts.forEach((_,i)=>dirty.add(i));
    }
   });
   for(let i of dirty){
    const u=axis.map((a,k)=>Math.round((verts[i][a]-min[k])/scale[k])||0);
    assert(u.every((v,k)=>v>=0&&v<=maxInt[k]),'position out of range');
    const off=128+i*8;
    vb[off]=u[0]&255;vb[off+1]=u[1]&255;
    vb.writeUInt16LE(u[0]>>>8,off+2);vb.writeUInt16LE(u[1]>>>8,off+4);vb.writeUInt16LE(u[2],off+6);
   }
  }
  const obj={info,verts,tris,chunks,attr,setAttr,setPosition,vb,ib,vertexOffset,indexOffset,min,scale,attrs:p?Object.keys(p.attributes):[]};
  const taken=new Set, pending=[], unused=new Map;
  obj.replace=function(vertexIDs,newPositions,newTriangles,{source}={}){
   const arr=[...new Set(vertexIDs)],group=new Set(arr);
   assert(arr.every(i=>Number.isInteger(i)&&i>=0&&i<verts.length&&!taken.has(i)),'bad or duplicate replacement ID');
   assert(arr.length>=newPositions.length,'need '+newPositions.length+' vertices, have '+arr.length);
   const reuse=arr.slice(0,newPositions.length);
   const affected=tris.filter(f=>f.some(i=>group.has(i)));
   assert(affected.every(f=>f.every(i=>group.has(i))),'replacement would split a connected triangle');
   assert(newTriangles.length<=affected.length,'need '+newTriangles.length+' triangles, have '+affected.length);
   assert(newTriangles.every(f=>f.length===3&&f.every(x=>Number.isInteger(x)&&x>=0&&x<reuse.length)));
   for(const i of arr)taken.add(i);
   reuse.forEach((id,k)=>{
    const src=Array.isArray(source)?source[k]:source;
    if(src!=null){
     assert(Number.isInteger(src)&&src>=0&&src<verts.length);
     for(let {off,stride} of streams)initial.copy(vb,off+stride*id,off+stride*src,off+stride*(src+1));
    }
    setPosition(id,newPositions[k]);
   });
   for(let id of arr.slice(newPositions.length))unused.set(id,arr[0]);
   pending.push(...newTriangles.map(f=>f.map(x=>reuse[x])));
   return reuse;
  };
  function sphere(c,ids){
   const points=[...new Set(ids)].map(i=>verts[i]), b=bbox(points);
   const packed=b.center.map(x=>Math.min(4095,Math.max(0,Math.round(x*16+2048)))),center=packed.map(x=>(x-2048)/16);
   const r=Math.max(...points.map(v=>norm(sub(v,center))))+.12;
   // Positive half-precision conservative bounding sphere. A zeroed normal cone
   // is the native representation used for mixed-facing geometry in this model.
   const exp=Math.floor(Math.log2(r)),half=(exp+15)*1024+Math.ceil((r/(2**exp)-1)*1024);
   ib.writeUInt16LE(half,c.off+2);
   ib.writeUInt32LE(packed[0]|(packed[1]<<12),c.off+8);
   ib.writeUInt32LE(packed[2],c.off+12);
  }
  function pack(){
   const targets=[];
   for(let c of chunks){
    let keep=new Set,holes=[];
    c.faces.forEach((f,j)=>{
     if(taken.has(f[0]))holes.push(j);
     else f.forEach(x=>keep.add(x));
    });
    if(!holes.length){if(c.map.some(v=>dirty.has(v)))sphere(c,c.map);continue}
    const map=c.map.slice(),free=[],lookup=new Map;
    map.forEach((v,k)=>{if(keep.has(v)&&!lookup.has(v))lookup.set(v,k);else free.push(k)});
    targets.push({c,holes,lookup,free,map,fill:[]});
   }
   // Work within the original meshlet records and counts. Start near the
   // original target as long as there is room to avoid very large culling bounds.
   let slots=targets.reduce((s,a)=>s+a.holes.length,0);
   let maxFaces=targets.reduce((s,a)=>s+Math.min(a.free.length,a.holes.length),0);
   let remain=pending.length;let last;
   for(const face of pending){
    let best=null,bestScore=-1e9;
    for(const a of targets){
     if(a.fill.length>=a.holes.length)continue;
     const add=face.reduce((s,x)=>s+(!a.lookup.has(x)?1:0),0);
     if(add>a.free.length)continue;
     const nn=a.holes.length-a.fill.length;
     const score=(3-add)*10000+(last===a?500:0)+Math.min(nn,a.free.length)+Math.min(0,nn-a.free.length)*.1;
     if(score>bestScore){bestScore=score;best=a;}
    }
    assert(best,'meshlet budget exhausted with '+remain+' of '+pending.length+' triangles left, '+slots+' slots, '+maxFaces+' balanced slots');
    last=best;remain--;
    const local=face.map(x=>{
     let k=best.lookup.get(x);
     if(k===undefined){k=best.free.shift();best.map[k]=x;best.lookup.set(x,k)}
     return k;
    });
    best.fill.push(local);
   }
   for(let a of targets){
    const {c,holes,map,fill,free}=a;
    const anchor=a.lookup.values().next().value??0;
    for(const k of free)map[k]=map[anchor];
    holes.forEach((j,k)=>{
     const v=fill[k]||[anchor,anchor,anchor];
     ib.writeUInt32LE((v[0]|(v[1]<<7)|(v[2]<<14)|(c.id<<21))>>>0,tr+4*(c.to+j));
    });
    map.forEach((v,k)=>ib.writeUInt16LE(v,vr+2*(c.vo+k)));
    sphere(c,map);
   }
  }
  function verify(){
   const expected=new Map;
   for(const f of [...tris.filter(v=>!taken.has(v[0])),...pending]){
    if(f[0]===f[1]||f[1]===f[2]||f[0]===f[2])continue;
    let key=f.join(',');
    expected.set(key,(expected.get(key)||0)+1);
   }
   const decodedVertices=verts.map((v,i)=>{
    const off=128+i*8;
    const u=[vb[off]+256*vb.readUInt16LE(off+2),vb[off+1]+256*vb.readUInt16LE(off+4),vb.readUInt16LE(off+6)];
    const decoded=[];
    for(let k of XYZ){
     let value=vb.readFloatLE(96+4*k)+vb.readFloatLE(112+4*k)*u[k];
     assert(Math.abs(value-v[axis[k]])<=.501*scale[k]+1e-8,'position error on vertex '+i);
     decoded[axis[k]]=value;
    }
    return decoded;
   });
   const decodedTris=[];
   for(let c of chunks){
    const t=c.off,raw=ib.readUInt16LE(t),vo=ib.readUInt16LE(t+4),to=ib.readUInt16LE(t+6),vc=(raw&127)+1,tc=((raw>>7)&127)+1;
    assert(vo===c.vo&&to===c.to&&vc===c.vc&&tc===c.tc&&vo+vc<=nv&&to+tc<=nt);
    const ids=Array.from({length:vc},(_,k)=>ib.readUInt16LE(vr+2*(vo+k)));
    assert(ids.every(x=>x<verts.length));
    if(c.map.some(v=>dirty.has(v)||taken.has(v))){
     const half=ib.readUInt16LE(t+2),r=(1+(half&1023)/1024)*(2**((half>>>10)-15));
     const center=[ib.readUInt16LE(t+8)&4095,ib.readUInt16LE(t+9)>>>4,ib.readUInt16LE(t+12)&4095].map(x=>x/16-128);
     assert(ids.every(v=>norm(sub(decodedVertices[v],center))<r),'meshlet sphere too small');
    }
    for(let k=0;k<tc;k++){
     const word=ib.readUInt32LE(tr+4*(to+k)),face=XYZ.map(s=>ids[(word>>>(7*s))&127]);
     assert(word>>>21===c.id&&face.every(x=>Number.isInteger(x)));
     if(face[0]===face[1]||face[1]===face[2]||face[0]===face[2])continue;
     let key=face.join(','),left=expected.get(key);
     assert(left,'unexpected packed triangle '+key+' on '+info.name);
     if(left===1)expected.delete(key);else expected.set(key,left-1);
     decodedTris.push(face);
    }
   }
   assert(!expected.size,'lost '+expected.size+' triangles on '+info.name);
   obj.decodedVerts=decodedVertices;
   obj.decodedTris=decodedTris;
  }
  obj.flush=function(){
   if(!dirty.size&&!taken.size)return;
   // Unreferenced vertex slots repeat a nearby vertex to keep the fixed-size
   // compressed stream within budget. They are never used by a live face.
   for(let [id,src] of unused){
    if(id===src)continue;
    setPosition(id,verts[src]);
    for(const {off,stride} of streams)vb.copy(vb,off+stride*id,off+stride*src,off+stride*(src+1));
   }
   encodePositions();pack();verify();
  };
  cache.set(index,obj);return obj;
 }
 function patches(){return [...cache.values()].flatMap(q=>{q.flush();return [{offset:q.vertexOffset,data:q.vb},{offset:q.indexOffset,data:q.ib}]})}
 return {dir,model,mesh,patches};
}
module.exports={open,bbox,add,sub,mul,norm,dot,cross,unit,XYZ};
