'use strict'
const fs=require('fs'),path=require('path'),crypto=require('crypto'),assert=require('assert/strict'),{spawnSync}=require('child_process')
const manifest=require('./packed/manifest.json'),sha=b=>crypto.createHash('sha256').update(b).digest('hex')
const p=path.resolve(__dirname,'../../Taco Bell Interior'),base=fs.mkdtempSync(path.join(__dirname,'restore-check-'))
function deliver(dir,plan){
 fs.mkdirSync(dir,{recursive:true})
 const put=(name,buf)=>fs.writeFileSync(path.join(dir,name),buf,{flag:'wx'})
 fs.mkdirSync(path.join(dir,'Taco Bell'))
 for(let e of plan.entries){
  let b=fs.readFileSync('packed/'+e.file)
  assert.equal(sha(b),e.installedHash)
  put('Taco Bell/'+e.file,b)
 }
 const json=JSON.stringify(plan,null,2)
 put('Ranges.json',json)
 put('Interior.ps1',fs.readFileSync('Interior.ps1','utf8').replace('Distant textures/Distance.ps1',dir===p?'Distant textures/Distance.ps1':'DistanceTest.ps1').replace('PLAN_DIGEST',sha(json)))
 for(let cmd of ['Install','Restore'])put(cmd+'.cmd',['@echo off','powershell.exe -NoProfile -File "%~dp0Interior.ps1" -Action '+cmd,'if errorlevel 1 echo Please check the error above.','pause',''].join('\r\n'))
}
let buf=[Buffer.alloc(1024,0xac)],len=1024
const fd=fs.openSync('../../../levels.rpf','r'),test=structuredClone(manifest)
for(let e of test.entries){
 const bytes=Buffer.alloc(e.length)
 assert.equal(fs.readSync(fd,bytes,0,e.length,e.offset),e.length)
 assert.equal(sha(bytes),e.originalHash)
 e.offset=len;buf.push(bytes,Buffer.alloc(1024,0xac));len+=e.length+1024
}
fs.closeSync(fd)
const before=Buffer.concat(buf),file=path.join(base,'levels.rpf')
test.size=len
fs.writeFileSync(file,before,{flag:'wx'})
const scratch=path.join(base,'test','Taco Bell Interior')
deliver(scratch,test)
fs.writeFileSync(path.join(scratch,'DistanceTest.ps1'),'')
function trial(action,ok=true){
 const a=spawnSync('powershell.exe',['-NoProfile','-File',path.join(scratch,'Interior.ps1'),'-Action',action],{windowsHide:true,encoding:'utf8'})
 console.log(action,a.status,a.stdout.trim(),a.stderr.slice(0,95))
 assert.equal(a.status===0,ok)
}
trial('Install')
trial('Status')
let check=Buffer.from(before)
for(let e of test.entries)fs.readFileSync('packed/'+e.file).copy(check,e.offset)
assert(check.equals(fs.readFileSync(file)))
trial('Install')
trial('Restore')
assert(before.equals(fs.readFileSync(file)))
fs.writeFileSync(path.join(scratch,'DistanceTest.ps1'),"throw 'simulated staging refusal'")
trial('Install',false)
assert(before.equals(fs.readFileSync(file)))
let tamper=Buffer.from(before)
tamper[test.entries.at(-1).offset+2]^=1
fs.writeFileSync(file,tamper)
trial('Install',false)
assert(tamper.equals(fs.readFileSync(file)))
console.log('Temporary install, idempotence, full restore and mismatch refusal OK.')
if(process.argv.includes('--deliver')){
 deliver(p,manifest)
 fs.copyFileSync('../tb-blind-research/interior-comparison.png',path.join(p,'Model preview.png'),fs.constants.COPYFILE_EXCL)
 console.log('Staged',p)
}
