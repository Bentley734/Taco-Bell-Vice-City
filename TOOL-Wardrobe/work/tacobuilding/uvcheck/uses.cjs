const fs=require('fs'),path=require('path'),z=require('zlib'),rl=require('readline')
const ids=['6be8e8010','49f457010','5b28f7010','6bf83f010','4f56ae010','6bb8cd010','49c51c010','4f4d80010','5b2305010']
const hashMap={}
for(let i=0;i<8;i++){
const pack='ttdb_maps_'+i+'_7.ttpf',fd=fs.openSync('../data/ttdb/maps/'+pack,'r')
function bytes(off,n){let b=Buffer.alloc(n);if(fs.readSync(fd,b,0,n,off)!=n)throw Error();return b}
const off=(bytes(0,32).readUInt32LE(16)&0x3ffffff)*256,n=bytes(off,16).readUInt32LE(8),m=bytes(off+16,n*24);for(let j=0;j<n;j++){let a=m.readUInt32LE(16*j),w=(a&16383)+1,h=((a>>14)&16383)+1,k=m.readBigUInt64LE(16*n+8*j).toString(16).padStart(16,'0');hashMap[k]=[i,j,w,h]}fs.closeSync(fd)
}
async function main(){let mats=[], hits={}, us={}, uses={}, targets=new Set(["1-11095","0-11358","2-17639","3-11399","0-4106","6-373","5-12626","3-16225"])
for await (let line of rl.createInterface({input:fs.createReadStream('work/objectindex/cache/index/texture_users.jsonl.gz').pipe(z.createGunzip()),crlfDelay:Infinity})){
if(line.includes('"m":')){let l=JSON.parse(line).m[1].find(([k])=>k==='diffusetex')?.[1];mats.push(hashMap[l]&&targets.has(hashMap[l].slice(0,2).join("-"))?l:null);continue}
let r=JSON.parse(line);if(!r.mats)continue;let id=r.id.split('@')[1].split('#')[0];for(let mi of r.mats)if(mats[mi])(uses[hashMap[mats[mi]][1]]??=new Set()).add(r.id+' '+r.name);if(!ids.includes(id))continue;if(!hits[id])hits[id]={};hits[id][r.name]=r.mats.map(i=>mats[i]);for(let h of hits[id][r.name])if(h&&hashMap[h])us[h]=hashMap[h]}
for(let [k,v] of Object.entries(uses))console.log(k,[...v].join('; '))}main()
