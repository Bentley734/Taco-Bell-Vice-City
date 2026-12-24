const fs=require('fs'),zlib=require('zlib'),direc='work/objectindex/cache/index/', models=[];
let target=new Set(['55b5d336e19d5bb1','425af20e9bbe890a','fc3832072e6592ba'])
for(let [a,b] of require('../objectindex/cache/index/texture_dupes.json').pairs) if(target.has(a)||target.has(b)){target.add(a);target.add(b)}
let m=[],seen=new Set()
;(async()=>{
for await(let l of require('readline').createInterface({input:fs.createReadStream(direc+'texture_users.jsonl.gz').pipe(zlib.createGunzip()),crlfDelay:Infinity})){
 if(l.includes('"m":')) {let mat=JSON.parse(l).m;if(mat[1].some(([k,v])=>target.has(v)))seen.add(m.length);m.push(mat);continue}
 let row=JSON.parse(l);if(!row.mats||!row.mats.some(i=>seen.has(i))&&!/drinks?_dispenser/.test(row.name))continue
 models.push({...row,bound:row.mats.map(i=>m[i])})
}
console.log('targets',target)
fs.writeFileSync('work/pepsi-tex/models.json',JSON.stringify(models,null,1))
for(let row of models){if(!row.mats.some(i=>seen.has(i)))continue;console.log(row.name,row.id,JSON.stringify(row.bound))}
})()