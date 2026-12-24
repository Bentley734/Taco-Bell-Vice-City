const m=require('../StoreMap115/scan.cjs'),fs=require('fs'),a=m.get('levels').entries,fd=fs.openSync('../../../levels.rpf','r'),assert=require('assert/strict'),z=require('zlib'),{compress}=require('./author/streams.cjs'),sha=b=>require('crypto').createHash('sha256').update(b).digest('hex')
let entries=[],delta=[],dir='../../Taco Bell Lights',count=0
fs.mkdirSync(dir+'/Purple',{recursive:true})
for(let s of require('./night/sets.json')){
let e=a.find(e=>e.id===s.id),[offset,length,size]=e.streams[0],raw=Buffer.alloc(length)
assert.equal(fs.readSync(fd,raw,0,length,offset),length)
let b=z.inflateSync(raw),c=Buffer.from(b),spots=[]
for(let l of s.lights.filter(l=>['ff0207','ff2318','ff0d00','ff0c00'].includes(l.colour))){
 let p=Buffer.from(new Float32Array(l.position).buffer),i=b.indexOf(p)
 assert(i>=0&&b.indexOf(p,i+24)<0)
 assert.equal(b.toString('hex',i+360,i+363),l.colour)
 c.write('9829ff',i+360,'hex');spots.push(i+360);count++
}
let out=compress(c,e.streams[0]),file=offset+'.z'
assert.equal(out.length,length);assert.deepEqual(z.inflateSync(out),c)
assert.equal(c.reduce((n,v,i)=>n+(b[i]!==v),0),spots.length*3)
fs.writeFileSync(dir+'/Purple/'+file,out)
entries.push({file,offset,length,originalHash:sha(raw),installedHash:sha(out)})
delta.push(out.map((v,i)=>v^raw[i]))
console.log(s.id,spots.length)
}
assert.equal(count,45)
let plan={archive:'levels.rpf',size:fs.fstatSync(fd).size,entries},json=JSON.stringify(plan,null,2)
fs.writeFileSync(dir+'/Ranges.json',json)
fs.writeFileSync(dir+'/Lights.ps1',fs.readFileSync('Exterior.ps1','utf8').replace('PLAN_DIGEST',sha(json)).replace("'Taco Bell'","'Purple'").replaceAll('Threadline -ErrorAction','Threadline,ViceLineStudio -ErrorAction'))
for(let op of ['Install','Restore','Status'])fs.writeFileSync(dir+'/'+op+'.cmd','@echo off\r\npowershell.exe -NoProfile -File "%~dp0Lights.ps1" '+op+'\r\npause\r\n')
fs.writeFileSync('night/lights.delta',Buffer.concat(delta))
