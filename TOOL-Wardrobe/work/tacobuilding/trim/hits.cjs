const fs=require('fs'),z=require('zlib'),rl=require('readline')
async function main(){let mats=[], hits=[]
for await (let line of rl.createInterface({input:fs.createReadStream('work/objectindex/cache/index/texture_users.jsonl.gz').pipe(z.createGunzip()),crlfDelay:Infinity})){
if(line.includes('"m":')){let i=mats.length; mats.push(null);if(/886b996a77691a4f|f6c56262754072a5|bc84e0ecefc67aef|dcd06c6d4b098112|894e05d6eda7ffec|a2b3b9c035e5c5f8|802119f9889ab758|e69d50cc43703529|cc7e712b8682c4c3|563fec9d15ea37b9/.test(line))mats[i]=line;continue}
let r=JSON.parse(line);if(!r.mats)continue;let q=r.mats.map(i=>mats[i]).filter(Boolean);if(q.length&&(!/f6c56262754072a5/.test(q)||q.length>1||/ffood|fastfood/i.test(r.name)))hits.push([r.id,r.name,q.length])}
console.log(hits.length,hits.slice(0,30));fs.writeFileSync(__dirname+'/hits.json',JSON.stringify(hits))}
main()
