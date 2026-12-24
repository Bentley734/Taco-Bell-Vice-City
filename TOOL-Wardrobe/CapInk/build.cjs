const fs=require('fs'),z=require('zlib'),sha=b=>require('crypto').createHash('sha256').update(b).digest('hex'),assert=require('assert/strict'),{compress}=require('../work/tb-interior/streams.cjs')
const models=[]
for(let [archive,plans] of Object.entries({'data.rpf':[[450957648,8313,[[9668,0xffb3c922,0xff96c9af],[9672,0,0xffaac9c6],[9676,0,0xfff4c614]]],[451068224,7169,[[19972,0xffbcd6fb,0xffff0000],[41092,0xffbcd6fb,0xffff0000]]]],'packs.rpf':[[113127440,15592,[[103284,0x961faf03,0x95735957]]],[134533136,15596,[[98820,0x961faf03,0x95735957]]]]})){
let fd=fs.openSync('../../'+archive,'r'),entries=[],parts=[]
for(let [offset,length,changes] of plans){
let b=Buffer.alloc(length);assert.equal(fs.readSync(fd,b,0,length,offset),length)
let raw=z.inflateSync(b),edit=Buffer.from(raw)
for(let [i,old,val] of changes){assert.equal(raw.readUInt32LE(i),old);edit.writeUInt32LE(val,i)}
let out=compress(edit,[offset,length,raw.length]);assert.equal(out.length,length);assert.deepEqual(z.inflateSync(out),edit)
parts.push(out.map((v,i)=>v^b[i]));entries.push({offset,length,originalHash:sha(b),installedHash:sha(out)})}
let delta=archive+'.delta',buf=Buffer.concat(parts);fs.writeFileSync(delta,buf)
models.push({archive,delta,entries,size:fs.fstatSync(fd).size,sha:sha(buf)})}
fs.writeFileSync('models.json',JSON.stringify(models))
fs.writeFileSync('slots.json',JSON.stringify([{file:'icons.slot',path:'data/ttdb/peds/decorations_3_3.ttpf',id:144,sha:sha(fs.readFileSync('icons.slot'))}]))
let code=fs.readFileSync('../TacoBellLayers/Bell.ps1','utf8').replaceAll('TacoBell-Backup','TacoBell-Ink-Backup').replaceAll('TacoBell-Work','TacoBell-Ink-Work')
for(let f of ['slots.json','models.json'])code=code.replace(sha(fs.readFileSync('../TacoBellLayers/'+f)).toUpperCase(),sha(fs.readFileSync(f)).toUpperCase())
fs.writeFileSync('Bell.ps1',code)
