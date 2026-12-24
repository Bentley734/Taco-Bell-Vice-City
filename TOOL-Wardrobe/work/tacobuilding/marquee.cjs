const fs=require('fs'),assert=require('assert/strict'),z=require('zlib'),sha=b=>require('crypto').createHash('sha256').update(b).digest('hex'),prev='../../Taco Bell Road Sign',dir='../../Taco Bell Marquees',root='./trim/extract/models/levels/',fd=fs.openSync('../../../levels.rpf','r'),entries=[]
fs.mkdirSync(dir+'/Bell',{recursive:true})
const rows=['THINK OUTSIDE','THE BUN','LIVE MAS','- TACO BELL'],alpha=['EFILOS1!-','ABCDGHJK','MNPQRTUV','WXYZ0234'],cuts=[0,57,114,171,228,285,342,399,455,512]
for(let name of fs.readdirSync(root)){
let d=root+name,j=require(d+'/model.json')
for(let [n,m] of j.meshes.entries()){
if(!j.drawable.shaders[m.shader_index].textures.some(t=>t.hash64==='142419d9f253ba33'))continue
let r=require('./sign/uvreader.cjs').open(d),q=r.mesh(n),stream=j.source.streams[1],[offset,length]=stream,old=Buffer.alloc(length)
fs.readSync(fd,old,0,length,offset)
let raw=z.inflateSync(old),edit=Buffer.from(raw)
assert.equal(m.vertex_count,528)
if(name.includes('5af00f010'))assert(old.equals(fs.readFileSync(prev+'/Bell/road.z')))
else assert(raw.subarray(q.vertexOffset,q.vertexOffset+q.vb.length).equals(q.vb))
assert(raw.subarray(q.indexOffset,q.indexOffset+q.ib.length).equals(q.ib))
for(let side of [0,1]){
let base=148+190*side,v=q.verts,a=v[74*side],b=v[74*side+14],pos=[],uv=[],tr=[],src=[],h=v[base+8][2]-v[base+1][2],pitch=v[16][2]-v[0][2],w=Math.hypot(b[0]-a[0],b[1]-a[1])
for(let [row,line] of rows.entries()){
for(let [k,c] of [...line].entries()){
if(c===' ')continue
let y=alpha.findIndex(l=>l.includes(c)),x=alpha[y].indexOf(c),i=pos.length
tr.push([i,i+1,i+2],[i+2,i+3,i])
for(let [right,down] of [[0,0],[0,1],[1,1],[1,0]]){
let t=.5+(k-(line.length-1)/2+(right-.5)*.94)*.064
let p=[0,1].map(l=>a[l]+t*(b[l]-a[l])+(l===0?b[1]-a[1]:a[0]-b[0])*.006)
p.push(a[2]+(1.5-row)*pitch+(.5-down)*h*.87)
pos.push(p);src.push(base+4+right)
uv.push([(y===0?cuts[x+right]:64*(x+right))+(right?-1:1),25+97*(y+down)+(down?-1:1)])
}
}}
let ids=q.replace(Array.from({length:190},(_,i)=>base+i),pos,tr,{source:src})
ids.forEach((id,i)=>q.setAttr('TEXCOORD_0',id,uv[i].map(x=>x/512)))
console.log(name,side,ids.length,w)
}
for(let patch of r.patches())patch.data.copy(edit,patch.offset)
let out=require('./author/streams.cjs').compress(edit,stream)
assert.equal(out.length,length);assert.deepEqual(z.inflateSync(out),edit)
let file=name.split('_').pop()+'.z'
entries.push({file,offset,length,originalHash:sha(old),installedHash:sha(out)})
fs.writeFileSync(dir+'/Bell/'+file,out)
}}
assert.equal(entries.length,4)
let json=JSON.stringify({archive:'levels.rpf',size:fs.fstatSync(fd).size,entries},null,2)
fs.writeFileSync(dir+'/Ranges.json',json)
fs.writeFileSync(dir+'/Road.ps1',fs.readFileSync(prev+'/Road.ps1','utf8').replace(sha(fs.readFileSync(prev+'/Ranges.json')),sha(json)).replaceAll('road sign','marquee'))
for(let op of ['Install','Restore','Status'])fs.copyFileSync(prev+'/'+op+'.cmd',dir+'/'+op+'.cmd')
