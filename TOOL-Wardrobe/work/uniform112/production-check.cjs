const fs=require('node:fs'),z=require('node:zlib'),assert=require('node:assert/strict'),cp=require('node:child_process')
const bases=['../../../Threadline/tools/catalog','../../tools/catalog']
const helpers=bases.map(base=>require(base+'/exact.cjs').compress)
const rows=fs.readFileSync('shirts.tsv','utf8').trim().split('\n').map(l=>l.split('\t')).filter(l=>l[2].endsWith('11ccb2000'))
const fd=fs.openSync('input/packs.rpf','r');let checked=0
for(let off of new Set(rows.map(r=>+r[6]))){
 const selected=rows.filter(r=>+r[6]===off), l=selected[0],orig=Buffer.alloc(+l[7]);assert.equal(fs.readSync(fd,orig,0,orig.length,off),orig.length)
 const b=z.inflateSync(orig)
 for(let i=0;i<4;i++){
   let r=selected[Math.min(selected.length-1,Math.floor(i*selected.length/4))]
   let source=Buffer.from(b);source.writeUInt32LE([0xf878ec80,0x68df00e5,0x80ab78b7,0x7a7c9492][i],+r[9])
   let results=helpers.map(enc=>enc(source,[off,orig.length,source.length],orig))
   assert.deepEqual(results[0],results[1])
   let test=z.inflateSync(results[0],{info:true,maxOutputLength:b.length})
   assert.deepEqual(test.buffer,source);assert.equal(test.engine.bytesWritten,orig.length)
   checked+=results.length
 }
 console.log('Stream',off,'passed')
}
console.log(checked,'paired exact size round trips')
for(let base of bases){
 let out='cli-'+Date.now()+'.zlib'
 let args=[base+'/exact.cjs','tricky.raw',out,'11913','tricky.orig']
 const run=(cmd)=>cp.spawnSync(process.execPath,cmd,{windowsHide:true,env:{...process.env,PATH:'',Path:''}})
 let result=run(args)
 assert.equal(result.status,0,result.stderr.toString())
 let buf=fs.readFileSync(out);assert.equal(buf.length,11913);assert.deepEqual(z.inflateSync(buf),fs.readFileSync('tricky.raw'))
 assert.equal(run(args).status,1)
 let bad=Buffer.from(fs.readFileSync('tricky.orig'));bad[bad.length-2]^=1;fs.writeFileSync('bad-trailer.zlib',bad)
 for(let malformed of ['bad-trailer.zlib','page-bak.zlib']){
   args[2]='blocked-'+out;args[4]=malformed
   const x=run(args);assert.equal(x.status,1);assert(!fs.existsSync(args[2]))
   console.log('Rejected',malformed,x.stderr.toString().trim())
 }
}
