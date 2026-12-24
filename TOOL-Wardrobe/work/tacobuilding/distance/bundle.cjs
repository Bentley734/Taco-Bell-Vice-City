'use strict'
const fs=require('fs'),crypto=require('crypto'),path=require('path'),assert=require('assert/strict')
const m={0:[4106],1:[11095],2:[17639],3:[11399,16225],5:[12626],6:[373]}
const out=path.resolve('../../../Taco Bell Exterior/Distant textures')
const live=path.resolve('../../../../data/ttdb/maps')
const hist=JSON.parse(fs.readFileSync('../../../Editor/WorldHistory/8FC66D895AA9D1DC434713F0/state.json'))
function archive(file){
 const fd=fs.openSync(file,'r')
 function read(p,n){let b=Buffer.allocUnsafe(n);assert.equal(fs.readSync(fd,b,0,n,p),n);return b}
 const head=read(0,16)
 assert.equal(head.toString('ascii',0,4),'RDS5')
 const n=head.readUInt32LE(4),tbl=read(16,8*n)
 const off=Array.from({length:n},(_,i)=>(tbl.readUInt32LE(i*8)&0x3ffffff)*256)
 assert.equal(fs.statSync(file).size,off.at(-1))
 off.unshift(0)
 const hash=crypto.createHash('sha256')
 function part(i){return read(off[i],off[i+1]-off[i])}
 return {off,read,hash,fd,part}
}
function write(filename,b){fs.writeFileSync(path.join(out,filename),b,{flag:'wx'})}
const plan=[]
fs.mkdirSync(out,{recursive:true})
for(let [n,ids] of Object.entries(m)){
 let file='ttdb_maps_'+n+'_7.ttpf'
 let a=archive(path.join(live,file)),b=archive(path.join(process.argv[2],file))
 const ranges=[],A=[],B=[]
 assert.equal(a.off.length,b.off.length)
 for(let i=0;i<a.off.length-1;i++){
   const p=a.part(i),q=b.part(i)
   a.hash.update(p);b.hash.update(q)
   if(!p.equals(q)){
    ranges.push([a.off[i],p.length,b.off[i],q.length])
    A.push(p);B.push(q)
   }
 }
 assert(ranges.length>1)
 const before=a.hash.digest('hex').toUpperCase(),after=b.hash.digest('hex').toUpperCase()
 const entry=hist.Files['maps/'+file]
 if(entry){assert.equal(entry.Current,before);assert(ids.every(i=>!entry.Changed.includes(i)))}
 const original=Buffer.concat(A),updated=Buffer.concat(B)
 write(n+'.original',original);write(n+'.purple',updated)
 console.log(file,'regions',ranges.length,'backup bytes',original.length)
 plan.push({n,file,ids,before,after,ranges})
 fs.closeSync(a.fd);fs.closeSync(b.fd)
}
write('Manifest.json',JSON.stringify(plan,null,2))
