const fs=require('fs'),assert=require('assert/strict')
for(let id of [373,4106,11095,11399,12626,16225,17639]){
 let c=fs.readFileSync("stage-c/"+id+".bgra"),o=fs.readFileSync(id+".bgra"),m=fs.readFileSync(id+".mask"),w=require('../uvcheck/'+id+'.json').width
 let dn=0,same=0,red=0,miss=[]
 for(let i=0;i<c.length;i+=4){
  let k=i/4
  assert.equal(c[i+3],o[i+3])
  const diff=c[i]!==o[i]||c[i+1]!==o[i+1]||c[i+2]!==o[i+2]
  if(m[k]>=12){assert(!diff);same++}
  if(diff)dn++
  if((m[k]&3)===3&&c[i+2]>c[i+1]+65&&c[i+2]>c[i]+56&&c[i]>=c[i+1]-8){red++;if(miss.length<4)miss.push([k%w,k/w|0])}
 }
 console.log(id,dn,'updated',same,'unrelated protected',red,'red inc posters',miss)
}
