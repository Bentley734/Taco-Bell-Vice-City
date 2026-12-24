'use strict'
const fs=require('fs'),path=require('path'),crypto=require('crypto'),assert=require('assert/strict')
const home=path.resolve(__dirname,'../../Pepsi Fountain')
const out=path.join(home,'Changes')
const read=n=>fs.readFileSync(path.join(out,n))
const hash=n=>crypto.createHash('sha256').update(read(n)).digest('hex').toUpperCase()
const manifest=JSON.parse(read('Manifest.json'))
let ps=fs.readFileSync(path.resolve(__dirname,'../../Taco Bell Interior/Distant textures/Distance.ps1'),'utf8').replace(/\r\n/g,'\n')
let digests=[]
for (const row of manifest){
 for(const ext of ['original','pepsi']){
   const name=row.n+'.'+ext
   digests.push("'"+name+"'='"+hash(name)+"'")
 }
}
ps=ps.replaceAll('maps','props').replaceAll('.purple','.pepsi').replaceAll('Purple','Pepsi')
ps=ps.replace(/Confirm-File \$manifest '[0-9A-F]+'/,()=>"Confirm-File $manifest '"+hash('Manifest.json')+"'")
ps=ps.replace(/\$digests=@\{[\s\S]*?\n\}/,()=>"$digests=@{\n"+digests.join('\n')+"\n}")
assert.equal(digests.length,4)
assert(digests.every(v=>ps.includes(v))&&ps.includes(hash('Manifest.json')))
fs.mkdirSync(path.join(home,'Far tint'),{recursive:true})
for(const n of ['blue.z','Tint.ps1'])
 fs.copyFileSync(path.resolve(__dirname,'../pepsi-tint/Far tint',n),path.join(home,'Far tint',n))
ps=ps.replace("if ($Action -eq 'Test')",() =>
  "$tintDir=Join-Path (Split-Path $PSScriptRoot -Parent) 'Far tint'\n"+
  "$tint=Join-Path $tintDir 'Tint.ps1'\n"+
  "Confirm-File $tint '"+hash('../Far tint/Tint.ps1')+"'\n"+
  "Confirm-File (Join-Path $tintDir 'blue.z') '"+hash('../Far tint/blue.z')+"'\n"+
  "$tintState=& $tint -Action Status\n"+
  "if ($tintState -eq 'Installed') {Confirm-File (Join-Path $tintDir 'original.z') 'D27545C0594E5D9379BF449E85500CFC16EE6A2A8A164443F98A64E12F1146D1'}\n"+
  'Write-Output "24/7 distant panel  $tintState"\n'+
  "if ($Action -eq 'Test')")
ps=ps.replace(/        \$first=\$null -eq \$entry[\s\S]*?        if \(\$entry\.Current/,()=>
   '        if ($null -eq $entry) {throw "Missing Threadline history for $key"}\n        if ($entry.Current')
ps=ps.replace("$copy=$first -and ![IO.File]::Exists($stock)","$copy=$false")
ps=ps.replace("if (!$jobs.Count) {Write-Output 'No changes needed.';return}",()=>
 "if ($Action -eq 'Status') {return}\n"+
 "    if (!$jobs.Count) {Confirm-Closed; & $tint -Action $Action; Write-Output 'Texture packs are already up to date.';return}")
ps=ps.replace("        $complete=$true",()=>
 "        Confirm-Closed\n        & $tint -Action $Action\n        $complete=$true")
assert(!ps.includes('$first')&&ps.includes('data\\ttdb\\props')&&ps.includes('props/')&&ps.includes("props-")&&ps.includes('24/7 distant panel')&&ps.includes('& $tint -Action $Action\n        $complete=$true'))
fs.writeFileSync(path.join(out,'Fountain.ps1'),ps)
for(const a of ['Install','Restore']){
 fs.writeFileSync(path.join(home,a+'.cmd'),'@echo off\r\npowershell.exe -NoProfile -File "%~dp0Changes\\Fountain.ps1" -Action '+a+'\r\nif errorlevel 1 echo Please check the error above.\r\npause\r\n')
}
fs.mkdirSync(path.join(home,'Previews'),{recursive:true})
for(const [n,name] of Object.entries({studio:'Both machines',panels:'All angles',standard:'Taco Bomb',247:'24-7',front:'Front view'}))
 fs.copyFileSync(path.resolve(__dirname,'../pepsi-proof/pepsi-'+n+'.png'),path.join(home,'Previews',name+'.png'))
