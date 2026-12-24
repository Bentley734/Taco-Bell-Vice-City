'use strict';
const fs=require('fs'), path=require('path'), zlib=require('zlib'), crypto=require('crypto'), assert=require('assert/strict');
const {compress}=require('../tb-interior/streams.cjs');
const index=require('./cache/index/packs.json'), before=require('./before.json');
const target=path.resolve(__dirname,'input','TOOL-Wardrobe','Taco Bomb black uniforms');
const cases=[
  {gender:'Female', resource:'packs.rpf@6be3010', red:'b781bac5', black:'36912ed0', outfit:'5983a664', alternate:'479d0297', offset:0x1fa78, other:0x1fa98},
  {gender:'Male', resource:'packs.rpf@804d010', red:'786572f9', black:'4f30a9dc', outfit:'66531fbb', alternate:'7410bb36', offset:0x211e0, other:0x211c0}
];
const expected=JSON.parse(JSON.stringify(before));
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
const source=path.resolve(__dirname,'input','packs.rpf');
assert.strictEqual(index.path,source);
const fd=fs.openSync(source,'r');
const plan={version:1,archive:'packs.rpf',size:index.size,entries:[]};
const original=path.join(target,'Original'), replaced=path.join(target,'Black');
fs.mkdirSync(replaced,{recursive:true});
for(let c of cases){
 const {gender,resource,red,black,outfit,alternate,offset,other}=c;
 const data=index.entries.find(e=>e.id===resource);
 assert.equal(data.sub,'7a');
 let base=0;
 for(let stream of data.streams){
   const [archiveOffset,stored,raw]=stream;
   if(offset<base||offset>=base+raw){base+=raw;continue}
   const b=Buffer.alloc(stored);
   assert.equal(fs.readSync(fd,b,0,stored,archiveOffset),stored);
   const p=zlib.inflateSync(b);assert.equal(p.length,raw);
   assert.equal(p.readUInt32LE(offset-base).toString(16),red);
   assert.equal(p.readUInt32LE(other-base).toString(16),black);
   for(let o of [offset,other])assert.equal(p.readUInt32LE(o-base+4),0x8b3a54bc);
   const a=expected[resource].find(w=>w.id===outfit), d=before[resource].find(w=>w.id===alternate);
   const i=a.items.findIndex(x=>x.item===red), mate=d.items.find(x=>x.item===black);
   const src=a.items[i];
   assert.equal(src.preset,'7a7c9492');assert.equal(mate.preset,'f878ec80');
   for(let k of ['guid','drawable','skins','hides','hides_sub','state','state_guids','rig_asset_guids','rig_presets','tags'])assert.deepEqual(src[k],mate[k]);
   a.items[i]=mate;
   a.preset_colours[mate.drawable]=d.preset_colours[mate.drawable];
   const newRaw=Buffer.from(p);newRaw.writeUInt32LE(parseInt(black,16),offset-base);
   const packed=compress(newRaw,stream);
   assert.deepEqual(zlib.inflateSync(packed),newRaw);assert.equal(packed.length,stored);
   const file=gender+'.zlib';
   fs.writeFileSync(path.join(replaced,file),packed);
   plan.entries.push({file,offset:archiveOffset,length:stored,originalHash:sha(b),installedHash:sha(packed),resource,outfit,red,black,rawOffset:offset});
   break;
 }
}
fs.closeSync(fd);
assert.equal(plan.entries.length,cases.length);
fs.writeFileSync(path.join(__dirname,'expected.json'),JSON.stringify(expected));
const manifest=JSON.stringify(plan,null,2)+'\n';
fs.writeFileSync(path.join(target,'Ranges.json'),manifest);
let ps=fs.readFileSync(path.resolve(__dirname,'../tb-interior/Interior.ps1'),'utf8').replace(/\r/g,'')
.replace(/\$distance=.+\nif \(-not \[IO.File\]::Exists\(\$distance\).+\n/g,'')
.replace('$PSScriptRoot,$distance,$PlanPath','$PSScriptRoot,$PlanPath')
.replace("'levels.rpf'","'packs.rpf'").replace("'Taco Bell'","'Black'")
.replace('have the Taco Bell interior."; & $distance -Action Status; return','select black Taco Bomb polos."; return')
.replace('        & $distance -Action $Action\n','')
.replace('PLAN_DIGEST',sha(manifest))
.replace('        $before=Read-Region',`        foreach($filePath in @($original,$new)) {
            if ((Test-Path -LiteralPath $filePath) -and (([IO.File]::GetAttributes($filePath) -band [IO.FileAttributes]::ReparsePoint) -ne 0)) {throw 'Unexpected linked file.'}
        }
        $before=Read-Region`);
assert(!/\$distance|levels\.rpf|PLAN_DIGEST/.test(ps));
fs.writeFileSync(path.join(target,'Uniform.ps1'),ps.replace(/\n/g,'\r\n'));
for(const action of ['Install','Restore','Status']){
  const cmd=['@echo off','powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File "%~dp0Uniform.ps1" -Action '+action,'if errorlevel 1 echo Operation failed. Read the message above.','pause',''].join('\r\n');
  fs.writeFileSync(path.join(target,action+'.cmd'),cmd)
}
fs.writeFileSync(path.join(target,'Read me.txt'),[
 'Taco Bomb staff - black polos',
 '',
 'Keep this folder directly under TOOL-Wardrobe inside the game directory.',
 'Exit the game and Threadline, then use Install.cmd. Start a fresh session and visit the counter.',
 'Restore.cmd reverses this change. Status.cmd reports the number of black uniform overrides.',
 'Keep the Original folder. It contains the two compressed ranges backed up before installation.',
 '',
 'This package selects the existing black polo for both red uniform options. Hat, other garments,',
 'front and back logo textures, and the underlying material palette stay in place.',
 'Only the polo item IDs in the female and male staff outfit records change. On disk, each',
 'compressed stream is rewritten at its original length. A changed stream stops installation.',
 'This targets the local build with a 4,798,213,264-byte packs.rpf.',
 ''
].join('\r\n'));
console.log(manifest);
