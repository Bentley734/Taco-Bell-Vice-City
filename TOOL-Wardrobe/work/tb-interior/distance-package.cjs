'use strict'
const fs=require('fs'),path=require('path'),crypto=require('crypto'),assert=require('assert/strict')
const out=path.resolve(__dirname,'../../Taco Bell Interior/Distant textures')
const read=n=>fs.readFileSync(path.join(out,n))
const hash=n=>crypto.createHash('sha256').update(read(n)).digest('hex').toUpperCase()
const manifest=JSON.parse(read('Manifest.json'))
let ps=fs.readFileSync(path.resolve(__dirname,'../../Taco Bell Exterior/Distant textures/Distance.ps1'),'utf8')
const prior=JSON.parse(fs.readFileSync(path.resolve(__dirname,'../../Taco Bell Exterior/Distant textures/Manifest.json')))
let digests=[]
for(const row of manifest){
 assert.equal(row.before,prior.find(p=>p.file===row.file).after)
 for(let ext of ['original','purple']){
   const name=row.n+'.'+ext
   digests.push("'"+name+"'='"+hash(name)+"'")
 }
}
ps=ps.replace(/Confirm-File \$manifest '[0-9A-F]+'/,()=>"Confirm-File $manifest '"+hash('Manifest.json')+"'")
ps=ps.replace(/\$digests=@\{[\s\S]*?\n\}/,()=>"$digests=@{\n"+digests.join('\n')+"\n}")
ps=ps.replace('vodka,Threadline,larp,game_scarlett_master','vodka,Threadline,larp,Americas,game_scarlett_master')
ps=ps.replace("if ($installed -or $item.n -notin '5','6')","if ($first)")
assert.equal(digests.length,6)
assert(digests.every(v=>ps.includes(v))&&ps.includes(hash('Manifest.json')))
fs.writeFileSync(path.join(out,'Distance.ps1'),ps,{flag:'wx'})
