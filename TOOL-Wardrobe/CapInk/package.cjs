const fs=require('fs'),assert=require('assert/strict'),z=require('zlib'),sha=b=>require('crypto').createHash('sha256').update(b).digest('hex'),dir='../TacoBellBlack/'
fs.cpSync('../TacoBellLayers',dir,{recursive:true,errorOnExist:true,force:false})
let m=require(dir+'models.json'),u=m.find(s=>s.archive==='packs.rpf'),d=fs.readFileSync(dir+u.delta),[ink,hat]=require('./models.json'),v=fs.readFileSync(hat.delta),p=0
for(let e of u.entries){
let t=hat.entries.find(t=>t.offset===e.offset)
if(t){let start=t.offset===113127440?0:15592;assert.equal(e.installedHash,t.originalHash)
for(let i=0;i<t.length;i++)d[p+i]^=v[start+i]
e.installedHash=t.installedHash}
p+=e.length}
u.sha=sha(d);fs.writeFileSync(dir+u.delta,d);m.push(ink);fs.copyFileSync(ink.delta,dir+ink.delta)
for(let s of [ink,u]){let fd=fs.openSync('../../'+s.archive,'r'),p=0,buf=fs.readFileSync(dir+s.delta)
for(let e of s.entries){let b=Buffer.alloc(e.length);fs.readSync(fd,b,0,b.length,e.offset);assert.equal(sha(b),e.installedHash);assert.equal(sha(b.map((n,i)=>n^buf[p+i])),e.originalHash);p+=b.length;let r=z.inflateSync(b)
if(e.offset===450957648)console.log('icons',r.subarray(9668,9680).toString('hex'))
if(e.offset===451068224)console.log('chest',r.readUInt32LE(19972).toString(16),r.readUInt32LE(41092).toString(16))
}}
let slots=require(dir+'slots.json'),r=slots.find(r=>r.file==='decorations_3_3.ttpf-144.slot');fs.copyFileSync('icons.slot',dir+r.file);r.sha=sha(fs.readFileSync('icons.slot'))
let code=fs.readFileSync(dir+'Bell.ps1','utf8')
for(let [f,a] of [['slots.json',slots],['models.json',m]]){let json=JSON.stringify(a,null,2);code=code.replace(sha(fs.readFileSync(dir+f)).toUpperCase(),sha(json).toUpperCase());fs.writeFileSync(dir+f,json)}
fs.writeFileSync(dir+'Bell.ps1',code)
fs.appendFileSync(dir+'README.txt','\r\nIncludes three side inks, white chest logos and black cap presets. Also patches two verified data.rpf regions. The shop cap shares these side inks.\r\n')
