'use strict'
const fs=require('fs'),path=require('path'),z=require('zlib'),assert=require('node:assert/strict')
const spawn=require('child_process').spawnSync,sha=b=>require('crypto').createHash('sha256').update(b).digest('hex')
const plan=require('./Ranges.json'),fd=fs.openSync('../levels.rpf','r')
const verify=process.argv[2]==='--live'
const scratch=verify?null:fs.mkdtempSync(path.resolve('roundtrip-'))
const seq=[Buffer.alloc(2631,53)],result=[seq[0]]
let off=seq[0].length,nb=0,unchanged=0
for(const e of plan.entries){
 const live=Buffer.alloc(e.length),next=fs.readFileSync('Model/'+e.file)
 assert.equal(fs.readSync(fd,live,0,e.length,e.offset),e.length)
 assert.equal(sha(next),e.installedHash)
 assert.equal(sha(live),verify?e.installedHash:e.originalHash)
 const prev=verify?fs.readFileSync('Original/'+e.file):live
 assert.equal(sha(prev),e.originalHash)
 const a=z.inflateSync(prev),b=z.inflateSync(next)
 assert.equal(a.length,b.length)
 let at=0
 for(let span of e.spans){
   const end=span.at+span.size
   assert(a.subarray(at,span.at).equals(b.subarray(at,span.at)))
   unchanged+=span.at-at
   assert.equal(sha(a.subarray(span.at,end)),span.before)
   assert.equal(sha(b.subarray(span.at,end)),span.after)
   at=end;nb++
 }
 assert(a.subarray(at).equals(b.subarray(at)))
 unchanged+=a.length-at
 if(!verify){
   e.offset=off
   const padding=Buffer.alloc(2074,0xab)
   seq.push(live,padding);result.push(next,padding)
   off+=e.length+padding.length
 }
}
fs.closeSync(fd)
console.log('Verified',nb,'buffers and',unchanged,'unchanged bytes in the same streams.')
if(verify)process.exit(0)
const dir=path.join(scratch,'test'),archive=path.join(scratch,'levels.rpf')
fs.mkdirSync(path.join(dir,'Model'),{recursive:true})
plan.size=off
const json=JSON.stringify(plan),oldsha=sha(fs.readFileSync('Ranges.json'))
fs.writeFileSync(path.join(dir,'Ranges.json'),json)
fs.writeFileSync(path.join(dir,'Sign.ps1'),fs.readFileSync('Sign.ps1','utf8').replace(oldsha,sha(json)))
for(let e of plan.entries)fs.copyFileSync('Model/'+e.file,path.join(dir,'Model',e.file))
fs.writeFileSync(archive,Buffer.concat(seq))
function run(action){
 const r=spawn('powershell.exe',['-NoProfile','-NonInteractive','-File',path.join(dir,'Sign.ps1'),'-Action',action],{cwd:dir,windowsHide:true,encoding:'utf8'})
 if(r.status!==0)throw Error(r.stderr||r.stdout)
 console.log(r.stdout.trim())
}
run('Install')
assert(fs.readFileSync(archive).equals(Buffer.concat(result)))
run('Restore')
assert(fs.readFileSync(archive).equals(Buffer.concat(seq)))
console.log('Complete byte-for-byte round trip, including gaps.')

