const f=require('fs'),cp=require('child_process'),z=require('zlib'),improve=require('./dp2.cjs')
const raw=f.readFileSync('tricky.raw')
for(let settings of ['zlib','7zip','zopfli','orig']){
 let b
 if(settings==='zlib')b=z.deflateRawSync(raw,{level:9})
 if(settings==='7zip')b=cp.spawnSync('C:/Program Files/7-Zip/7z.exe',['a','-tgzip','-si','-so','-bd','-mx9','stdout.gz'],{input:raw}).stdout.subarray(10,-8)
 if(settings==='zopfli')b=f.readFileSync('tricky.20').subarray(2,-4)
 if(settings==='orig')b=f.readFileSync('tricky.orig').subarray(2,-4)
 console.log(settings,b.length+6,b[0]&7,(improve(b,raw)?.length||0)+6)
}
