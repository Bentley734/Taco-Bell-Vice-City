const assert=require('assert/strict'),z=require('zlib'),fs0=require('fs'),fd=fs0.openSync('../../../levels.rpf','r'),dir='../../Taco Bell Windows',sha=b=>require('crypto').createHash('sha256').update(b).digest('hex'),entries=[]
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
assert(raw.subarray(at,at+m.vertex_count*4).equals(b.subarray(o,o+m.vertex_count*4)))
for(let a of sel){
if(a.x===135)assert(near(a,2)>.25)
for(let i of a.t){
let [x,y]=read(i),right=x>a.x+20,bottom=y>(a.x===153?400:470)
let [X,Y]=a.x===153?[right?117.4:77.8,bottom?503:443]:[right?262:219.7,bottom?430.6:369.2]
let pos=at+4*i,wrap=id==='49c51c010'?8192:0
edit.writeInt16LE(Math.round(X*16)+wrap,pos);edit.writeInt16LE(Math.round(Y*16),pos+2);seen.add(pos)
}}
assert.equal(seen.size,verts.size)
for(let pos of seen)assert(!edit.subarray(pos,pos+4).equals(raw.subarray(pos,pos+4)))
let file=id+'.z',out=require('./author/streams.cjs').compress(edit,stream)
assert.equal(out.length,length);assert.deepEqual(z.inflateSync(out),edit)
entries.push({file,offset,length,originalHash:sha(old),installedHash:sha(out)})
fs.writeFileSync(dir+'/Bell/'+file,out);console.log(id,verts.size,offset)
}}
assert.equal(entries.length,6)
let json=JSON.stringify({archive:'levels.rpf',size:fs0.fstatSync(fd).size,entries},null,2)
fs0.writeFileSync(dir+'/Ranges.json',json)
fs0.writeFileSync(dir+'/Windows.ps1',fs0.readFileSync('Exterior.ps1','utf8').replace('PLAN_DIGEST',sha(json)).replace("'Taco Bell'","'Bell'").replace('Taco Bell exterior','Taco Bell windows').replace('Threadline -ErrorAction','Threadline,ViceLineStudio -ErrorAction'))
for(let op of ['Install','Restore','Status'])fs0.writeFileSync(dir+'/'+op+'.cmd','@echo off\r\npowershell.exe -NoProfile -File "%~dp0Windows.ps1" '+op+'\r\npause\r\n')
