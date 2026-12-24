const assert=require('assert/strict'),z=require('zlib'),fs0=require('fs'),fd=fs0.openSync('../../../levels.rpf','r'),dir='../../Taco Bell Window Type',sha=b=>require('crypto').createHash('sha256').update(b).digest('hex'),entries=[]
fs0.mkdirSync(dir+'/Bell',{recursive:true})
const {files,ids}=require('./trim/palettes.cjs'),{open}=require('./sign/mesh.cjs');for(let [id,n] of [['69f4c5010',56],['5aef38010',50],['479cd3010',49],['4ef7bf010',42],['49c51c010',17],['4f4d80010',29]]){let fs=require('fs'),f=files(id),j=require(f.json),m=j.meshes[n],v=j.drawable.geometries[m.geometry].vertex_buffer,b=fs.readFileSync(f.dir+'/'+j.buffer_files[v]),g=fs.readFileSync(f.dir+'/model.glb'),t=JSON.parse(g.subarray(20,20+g.readUInt32LE(12))),glbo=28+g.readUInt32LE(12),p=t.meshes.find(o=>o.name===m.name)?.primitives[0];if(!p){console.log(id,'no glb');continue}
function at(name){let h=t.accessors[name==='indices'?p.indices:p.attributes[name]],r=t.bufferViews[h.bufferView],o=glbo+(r.byteOffset||0)+(h.byteOffset||0),sz=h.componentType===5123?2:4,k=h.type==='SCALAR'?1:+h.type.slice(-1);return Array.from({length:h.count},(_,i)=>Array.from({length:k},(_,j)=>g[sz===2?'readUInt16LE':h.componentType===5126?'readFloatLE':'readUInt32LE'](o+i*(r.byteStride||k*sz)+j*sz)))}
let uv=at('TEXCOORD_0').map(v=>v.map(x=>Math.round(x*512))),ix=at('indices').flat(),tris=Array.from({length:ix.length/3},(_,i)=>ix.slice(i*3,i*3+3));let q=require('./sign/uvreader.cjs').open(f.dir).mesh(n),o=(b.readUInt32LE(12)>>>8)*2,read=i=>[b.readInt16LE(o+4*i)%8192/16,b.readInt16LE(o+4*i+2)/16];let tri=q.tris.map(t=>{let u=t.map(read),x=Math.round(Math.min(...u.map(r=>r[0]))),y=Math.round(Math.min(...u.map(r=>r[1]))),p=[0,1,2].map(k=>t.reduce((s,i)=>s+q.verts[i][k]/3,0));return {x,y,t,p}});let dist=(a,b)=>Math.hypot(...a.p.map((v,i)=>v-b.p[i])),near=(a,x)=>Math.min(...tri.filter(z=>z.x===x).map(z=>dist(a,z)));
let sel=tri.filter(a=>[135,186].includes(a.x)||a.x===153&&Math.abs(a.p[2]-tri.filter(z=>z.x===186).sort((u,v)=>dist(a,u)-dist(a,v))[0].p[2])<.05),verts=new Set(sel.flatMap(a=>a.t))
assert.equal(sel.length,ix.length===1380?96:48);assert.equal(verts.size,sel.length*2);assert(!tri.some(a=>!sel.includes(a)&&a.t.some(i=>verts.has(i))))
let start=fs.statSync(f.dir+'/sys.bin').size+q.vertexOffset+o,base=0
for(let stream of j.source.streams){
let [offset,length,u]=stream,at=start-base;base+=u;if(at<0||at>=u)continue
let old=Buffer.alloc(length);assert.equal(fs.readSync(fd,old,0,length,offset),length)
let raw=z.inflateSync(old),edit=Buffer.from(raw),seen=new Set()

assert.equal(sha(old),require('../../Taco Bell Windows/Ranges.json').entries.find(e=>e.offset===offset).installedHash)
assert(raw.subarray(at-o+128,at-o+128+m.vertex_count*8).equals(b.subarray(128,128+m.vertex_count*8)))
let all=sel.concat(tri.filter(a=>a.x===136&&near(a,186)<.27))
assert.equal(all.length,sel.length*4/3)
for(let a of all){
let lr=a.t.slice().sort((a,b)=>read(a)[0]-read(b)[0]),v=[0,1].map(k=>q.verts[lr[2]][k]-q.verts[lr[0]][k]),w=Math.hypot(...v)
assert(w>.077&&w<.121)
for(let i of a.t){
if(seen.has(i))continue
seen.add(i)
let shift=({136:.033,153:.020,186:-.013,135:-.032})[a.x]+(read(i)[0]>a.x+20?1:-1)*(.078-w)/2
let pos=at-o+128+8*i
for(let k=0;k<2;k++){
let u=Math.round((q.verts[i][k]+shift*v[k]/w-q.min[k])/q.scale[k])
assert(u>=0&&u<16777216)
edit[pos+k]=u&255;edit.writeUInt16LE(u>>>8,pos+2+2*k)
}
}
}
assert.equal(seen.size,all.length*2)
assert(!tri.some(a=>!all.includes(a)&&a.t.some(i=>seen.has(i))))
assert(raw.subarray(at).equals(edit.subarray(at)))
let file=id+'.z',out=require('./author/streams.cjs').compress(edit,stream)
assert.equal(out.length,length);assert.deepEqual(z.inflateSync(out),edit)
entries.push({file,offset,length,originalHash:sha(old),installedHash:sha(out)})
fs.writeFileSync(dir+'/Bell/'+file,out);console.log(id,seen.size,offset)
}}
assert.equal(entries.length,6)
let json=JSON.stringify({archive:'levels.rpf',size:fs0.fstatSync(fd).size,entries},null,2)
fs0.writeFileSync(dir+'/Ranges.json',json)
fs0.writeFileSync(dir+'/Windows.ps1',fs0.readFileSync('Exterior.ps1','utf8').replace('PLAN_DIGEST',sha(json)).replace("'Taco Bell'","'Bell'").replace('Taco Bell exterior','Taco Bell window typography').replace('Threadline -ErrorAction','Threadline,ViceLineStudio -ErrorAction'))
for(let op of ['Install','Restore','Status'])fs0.writeFileSync(dir+'/'+op+'.cmd','@echo off\r\npowershell.exe -NoProfile -File "%~dp0Windows.ps1" '+op+'\r\npause\r\n')
