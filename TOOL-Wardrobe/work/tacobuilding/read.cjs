const fs=require('fs'),path=require('path')
function model(id='69f4c5010'){
 const str=id.endsWith('.glb')?path.join(path.dirname(id),'model.json'):fs.globSync('**/*'+id+'/model.json')[0]||fs.globSync('../WorldModels/cache/levels-'+id+'/**/model.json')[0]
 if(!str)throw Error(id+' not found')
 const dir=path.dirname(str),j=JSON.parse(fs.readFileSync(str)),d=j.drawable
 const b=fs.readFileSync(dir+'/model.glb'),size=b.readUInt32LE(12),g=JSON.parse(b.toString('utf8',20,size+20)),bin=b.subarray(28+size)
 function data(i){
 if(i==null)return []
 const a=g.accessors[i],v=g.bufferViews[a.bufferView],o=(v.byteOffset||0)+(a.byteOffset||0),n=a.type==='SCALAR'?1:+a.type[3],size={5126:4,5121:1,5123:2,5125:4}[a.componentType],read={5126:'readFloatLE',5121:'readUInt8',5123:'readUInt16LE',5125:'readUInt32LE'}[a.componentType]
 return Array.from({length:a.count},(_,i)=>Array.from({length:n},(_,j)=>bin[read](o+i*(v.byteStride||n*size)+j*size)))
 }
 function geo(i){
 const m=g.meshes[i],p=m.primitives[0],a=p.attributes
 const verts=data(a.POSITION).map(([x,z,my])=>[x,-my,z]),t=data(p.indices).flat()
 const tris=Array.from({length:t.length/3},(_,k)=>t.slice(k*3,k*3+3))
 return {verts,tris,col:data(a._COLOR0),col1:data(a._COLOR1),ink:data(a.COLOR_0),uv:data(a.TEXCOORD_0),uv2:data(a.TEXCOORD_1),mat:p.material,m,normal:data(a.NORMAL).map(([x,z,my])=>[x,-my,z])}
 }
 return {dir,j,d,g,geo,data}
}
function groups({verts,tris},weld=true){
 const leader=verts.map((_,i)=>i),map=new Map()
 function root(i){return i===leader[i]?i:leader[i]=root(leader[i])}
 function join(a,b){leader[root(a)]=root(b)}
 if(weld)verts.forEach((v,i)=>{let k=v.map(c=>Math.round(c*5000)).join();if(map.has(k))join(map.get(k),i);map.set(k,i)})
 for(let [a,b,c] of tris){join(a,b);join(a,c)}
 const sets=new Map()
 for(let i=0;i<verts.length;i++){let k=root(i);if(!sets.has(k))sets.set(k,[]);sets.get(k).push(i)}
 return [...sets.values()]
}
function box(ps){return [0,1,2].map(i=>[Math.min(...ps.map(p=>p[i])),Math.max(...ps.map(p=>p[i]))])}
function show(ps){return box(ps).map(r=>r.map(e=>+e.toFixed(4)).join('..')).join(' ')}
module.exports={model,groups,box,show}

