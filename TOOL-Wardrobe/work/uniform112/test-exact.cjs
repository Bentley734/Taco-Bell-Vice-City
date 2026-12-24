const fs=require('fs'),z=require('zlib'),assert=require('node:assert/strict'),cp=require('node:child_process'),path=require('node:path')
const input=z.inflateSync(fs.readFileSync('page-bak.zlib'))
input.writeUInt32LE(0xf878ec80,15252)
fs.writeFileSync('test-shop.raw',input)
const raw=z.inflateSync(fs.readFileSync('page-bak.zlib'))
const exe=process.execPath
for(let base of ['../../tools/catalog/exact.cjs','../../../Threadline/tools/catalog/exact.cjs']) {
 const personal=base.startsWith('../../tools')
 function run(src,dest,size){
  const r=cp.spawnSync(exe,[base,src,dest,String(size)],{windowsHide:true,env:{...process.env,Path:'',PATH:'',PYTHONPATH:__dirname}})
  console.log(base,r.status,r.stderr.toString().trim().slice(0,130))
  return r.status
 }
 const out='test-'+Date.now()+'.zlib'
 let status=run('test-shop.raw',out,10852)
 if(personal){
  assert.equal(status,0)
  const stream=fs.readFileSync(out), r=z.inflateSync(stream,{info:true})
  assert.equal(stream.length,10852);assert.equal(r.engine.bytesWritten,10852);assert.deepEqual(r.buffer,input)
 }else{
  assert.equal(status,1);assert(!fs.existsSync(out))
 }
 const easy=out+'-easy'
 assert.equal(run('test-shop.raw',easy,12000),0)
 assert.deepEqual(z.inflateSync(fs.readFileSync(easy)),input)
 assert.equal(run('test-shop.raw',easy,12030),1)
}
// Test the public code as if an installed Python had the optional package.
// Substitute only the existing package location in this test process.
const original=cp.spawnSync
let pyCalls=0
cp.spawnSync=function(exe,args,opts){
 if(exe.endsWith('python.exe')){
  assert(path.isAbsolute(exe));assert.equal(args[0],'-I')
  pyCalls++
  args[3]='import sys; sys.path.insert(0,'+JSON.stringify(path.resolve('../tb-interior/deps'))+')\n'+args[3]
 }
 return original(exe,args,opts)
}
const {compress}=require('../../../Threadline/tools/catalog/exact.cjs')
let stream=compress(input,[4778221680,10852,65536]),r=z.inflateSync(stream,{info:true})
assert.equal(stream.length,10852);assert.equal(r.engine.bytesWritten,10852);assert.deepEqual(r.buffer,input)
console.log('Public simulated optional dependency passed. Python calls',pyCalls)
