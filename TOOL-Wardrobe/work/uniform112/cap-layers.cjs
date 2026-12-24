const fs=require('fs'),z=require('zlib'),assert=require('assert/strict'),sha=b=>require('crypto').createHash('sha256').update(b).digest('hex')
const dir='../../Taco Bell Cap Layers',fd=fs.openSync('../../../packs.rpf','r'),entries=[]
fs.mkdirSync(dir+'/Caps',{recursive:true})
for(let [gender,offset,length,pos] of [['Female',113127440,15592,123832],['Male',134533136,15596,119752]]){
let b=Buffer.alloc(length);assert.equal(fs.readSync(fd,b,0,length,offset),length)
let v=z.inflateSync(b),old=Buffer.from('4dcea9f8','hex')
assert.equal(v.lastIndexOf(old),pos);assert.equal(v.indexOf(old),pos);assert.equal(v.readUInt32LE(pos-32),gender==="Male"?0x3588636a:0xb8299a82)
assert.equal(v.readUInt32LE(pos-4),0xb2f35c25)
if(gender==='Female')assert.equal(v.readUInt32LE(129656),0x36912ed0)
v.writeUInt32LE(0x2152bd4e,pos)
let out=require('../tb-interior/streams.cjs').compress(v,[offset,length,v.length])
assert.equal(out.length,length);assert.deepEqual(z.inflateSync(out),v)
let file=gender+'.zlib';fs.writeFileSync(dir+'/Caps/'+file,out)
entries.push({file,offset,length,originalHash:sha(b),installedHash:sha(out)})
}
let json=JSON.stringify({archive:'packs.rpf',size:fs.fstatSync(fd).size,entries},null,2)
fs.writeFileSync(dir+'/Ranges.json',json)
fs.writeFileSync(dir+'/Caps.ps1',fs.readFileSync('../tacobuilding/Exterior.ps1','utf8').replace('PLAN_DIGEST',sha(json)).replace('levels.rpf','packs.rpf').replace("'Taco Bell'","'Caps'").replace('Taco Bell exterior','Taco Bell shop cap').replace('Threadline -ErrorAction','Threadline,ViceLineStudio -ErrorAction'))
for(let op of ['Install','Restore','Status'])fs.writeFileSync(dir+'/'+op+'.cmd','@echo off\r\npowershell.exe -NoProfile -File "%~dp0Caps.ps1" '+op+'\r\npause\r\n')
console.log(entries)



