const fs=require('fs'),assert=require('assert/strict'),z=require('zlib'),sha=b=>require('crypto').createHash('sha256').update(b).digest('hex'),dir='../../Taco Bell Road Sign',d='./trim/extract/models/levels/tw5_11_ffood_01_road_sign_5af00f010',j=require(d+'/model.json'),q=require('./sign/uvreader.cjs').open(d).mesh(8),b=q.vb,o=(b.readUInt32LE(12)>>>8)*2,stream=j.source.streams[1],[offset,length]=stream,fd=fs.openSync('../../../levels.rpf','r'),old=Buffer.alloc(length)
fs.readSync(fd,old,0,length,offset)
let raw=z.inflateSync(old),edit=Buffer.from(raw)
assert.equal(q.vertexOffset,0);assert(raw.subarray(0,b.length).equals(b))
const glyph={T:1,A:4,O:6,B:8,E:14,L:15}
for(let face of [0,1]){
let base=148+190*face,sign=face?-1:1
for(let n=0;n<19;n++){
let dst=base+10*n,k=n<4?n:n>=5&&n<=8?n-1:-1
if(k<0){for(let i=1;i<10;i++)b.copy(edit,128+8*(dst+i),128+8*dst,136+8*dst);continue}
let c='TACOBELL'[k],src=base+10*(glyph[c]??4),x=.012+sign*((k-3.5)*.184+(k<4?-.066:.066))
for(let i=0;i<10;i++){
let a=src+i,v=dst+i,dx=x+q.verts[a][0]-(q.verts[src][0]+q.verts[src+2][0])/2,p=128+8*v
let ux=Math.round((dx-q.min[1])/q.scale[1]),uy=Math.round((q.verts[a][1]-.0085*(dx-q.verts[a][0])-q.min[2])/q.scale[2])
assert(ux>0&&ux<16777216);edit[p+1]=ux&255;edit.writeUInt16LE(ux>>>8,p+4);edit.writeUInt16LE(uy,p+6)
b.copy(edit,o+4*v,o+4*a,o+4*a+4)
if(c==='C')edit.writeInt16LE(edit.readInt16LE(o+4*v)+2048,o+4*v)
}
}
}
let out=require('./author/streams.cjs').compress(edit,stream)
assert.equal(out.length,length);assert.deepEqual(z.inflateSync(out),edit)
let file='road.z',json=JSON.stringify({archive:'levels.rpf',size:fs.fstatSync(fd).size,entries:[{file,offset,length,originalHash:sha(old),installedHash:sha(out)}]},null,2)
fs.mkdirSync(dir+'/Bell',{recursive:true});fs.writeFileSync(dir+'/Bell/'+file,out);fs.writeFileSync(dir+'/Ranges.json',json)
fs.writeFileSync(dir+'/Road.ps1',fs.readFileSync('../../Taco Bell Windows/Windows.ps1','utf8').replace(sha(fs.readFileSync('../../Taco Bell Windows/Ranges.json')),sha(json)).replaceAll('Taco Bell windows','Taco Bell road sign'))
for(let op of ['Install','Restore','Status'])fs.writeFileSync(dir+'/'+op+'.cmd',fs.readFileSync('../../Taco Bell Windows/'+op+'.cmd','utf8').replace('Windows.ps1','Road.ps1'))
console.log(json)
