param([ValidateSet('Install','Restore','Check')]$Action='Check',[string]$Game)
$ErrorActionPreference='Stop'
if(!$Game){
 $Game=(Get-Item $PSScriptRoot).Parent.FullName
 if(!(Test-Path "$Game/levels.rpf")){
 Add-Type -AssemblyName System.Windows.Forms
 $pick=New-Object Windows.Forms.FolderBrowserDialog
 $pick.Description='Select the game folder containing levels.rpf and packs.rpf'
 if($pick.ShowDialog() -ne 'OK'){exit 1}
 $Game=$pick.SelectedPath
 }}
$Game=(Resolve-Path -LiteralPath $Game).Path
function CheckClosed {if(Get-Process vodka,Americas,larp,ViceLineStudio,Threadline,game_scarlett_master -ErrorAction Ignore){throw 'Close the game and editor first.'}}
CheckClosed
function Digest($f){(Get-FileHash -LiteralPath $f -Algorithm SHA256).Hash}
function Verify($f,$h){if((Digest $f) -ne $h){throw "Unexpected file $f"}}
$exe="$PSScriptRoot/wardrobe.exe"
Verify $exe '53D7BBEAE272474504C1C7C352823E9DF9C30630367D8536F86561842178BA0D'
Verify "$PSScriptRoot/models.json" '083EDDAF76C56241AD1A52266E9631110D3AE632FC421D55151F3A3AF2CC586C'
Verify "$PSScriptRoot/slots.json" '885016574A4A2D5553046CAFD47C40B05A829E5329F4A6C790D79F54C1652F13'
$sets=Get-Content "$PSScriptRoot/models.json" -Raw|ConvertFrom-Json
$slots=Get-Content "$PSScriptRoot/slots.json" -Raw|ConvertFrom-Json
Add-Type -TypeDefinition @'
using System;
using System.IO;
using System.Security.Cryptography;
public static class BellRegion {
 public static string Hash(byte[] data){using(var sha=SHA256.Create())return BitConverter.ToString(sha.ComputeHash(data)).Replace("-","").ToLowerInvariant();}
 public static byte[] Read(string path,long pos,int size){
 using(var f=File.OpenRead(path)){f.Position=pos;var b=new BinaryReader(f).ReadBytes(size);if(b.Length!=size)throw new IOException();return b;}}
 public static byte[] Flip(byte[] b,byte[] patch,int cursor){var x=new byte[b.Length];for(int i=0;i<x.Length;i++)x[i]=(byte)(b[i]^patch[cursor+i]);return x;}
 public static void Put(string path,long pos,byte[] before,byte[] after){
 using(var f=File.Open(path,FileMode.Open,FileAccess.ReadWrite,FileShare.None)){
 f.Position=pos;var r=new BinaryReader(f);if(Hash(r.ReadBytes(before.Length))!=Hash(before))throw new IOException("Model changed");
 try{f.Position=pos;f.Write(after,0,after.Length);f.Flush(true);f.Position=pos;if(Hash(r.ReadBytes(after.Length))!=Hash(after))throw new IOException("Model verification failed");}
 catch{f.Position=pos;f.Write(before,0,before.Length);f.Flush(true);throw;}}}
}
'@
$base=Join-Path $Game 'TacoBell-Ink-Backup'
$restore=$Action -eq 'Restore'
if($restore){$log=Get-Content "$base/installed.json" -Raw|ConvertFrom-Json}
$ops=@()
foreach($s in $sets){
 $path=Join-Path $Game $s.archive
 if((Get-Item -LiteralPath $path).Length -ne $s.size){throw "Unsupported archive $path"}
 $d="$PSScriptRoot/$($s.delta)"
 Verify $d $s.sha
 $bytes=[IO.File]::ReadAllBytes($d)
 $i=0
 foreach($e in $s.entries){
 $b=[BellRegion]::Read($path,$e.offset,$e.length)
 $h=[BellRegion]::Hash($b)
 $x=[BellRegion]::Flip($b,$bytes,$i)
 $i+=$e.length
 $other=[BellRegion]::Hash($x)
 if(!(($h -eq $e.originalHash -and $other -eq $e.installedHash) -or ($h -eq $e.installedHash -and $other -eq $e.originalHash))){throw "Conflicting model at $path $($e.offset)"}
 if($restore -and $e.offset -notin $log.offsets){continue}
 if(($h -eq $e.installedHash) -ne $restore){continue}
 $ops+=[pscustomobject]@{path=$path;offset=$e.offset;b=$b;x=$x}
 }}
if([BellRegion]::Hash([BellRegion]::Read("$Game/levels.rpf",67793276944,1016)) -ne '5e2cd38dc131cc9ba59925d7d8de2b42e5896187d992dacb557328ca5aea0d4c'){throw 'Fountain model mismatch'}
function RunTool { & $exe @args | Out-Null; if($LASTEXITCODE){throw "Texture operation failed $args"} }
$tmp=Join-Path $Game ("TacoBell-Ink-Work-"+[guid]::NewGuid())
[void](New-Item -ItemType Directory $tmp)
$changes=@()
$done=@()
$written=@()
try{
foreach($r in $slots){
 $p=Join-Path $Game $r.path
 $a=Join-Path $PSScriptRoot $r.file
 Verify $a $r.sha
 $snap="$tmp/$($r.file)"
 RunTool world-snapshot $p $snap $r.id
 if(![Linq.Enumerable]::SequenceEqual([byte[]]([IO.File]::ReadAllBytes($a)[0..39]),[byte[]]([IO.File]::ReadAllBytes($snap)[0..39]))){throw "Incompatible texture $p $($r.id)"}
 if((Digest $snap) -ne $r.sha){$changes+=$r}
}
Write-Host "Texture and model checks passed. $($changes.Count) differing textures, $($ops.Count) model changes."
if($Action -eq 'Check'){return}
if($restore){
 $changes=@()
 foreach($record in $log.files){
 $row=$slots|Where-Object path -eq $record.path|Select-Object -First 1
 if(!$row){throw 'Unknown backup'}
 $p=Join-Path $Game $row.path
 $name=Split-Path $p -Leaf
 Verify $p $record.after
 Verify "$base/$name" $record.before
 $changes+=$row
 }
}else{
 if(!$changes.Count -and !$ops.Count){Write-Host 'Already installed. No changes.';return}
 if(Test-Path $base){throw 'Existing backup found. Restore first.'}
}
$files=@()
foreach($group in ($changes|Group-Object path)){
 $p=Join-Path $Game $group.Name
 $name=Split-Path $p -Leaf
 Write-Host "Preparing $name"
 if($restore){$src="$base/$name"}else{
 $before=Digest $p
 $src=$p
 foreach($r in $group.Group){
 $out="$tmp/$($r.file).ttpf"
 RunTool world-reinstate $src $out $r.id "$PSScriptRoot/$($r.file)"
 if($src -ne $p){Remove-Item -LiteralPath $src}
 $src=$out
 }
 foreach($r in ($slots|Where-Object path -eq $group.Name)){
 $read="$tmp/$($r.file).verify"
 RunTool world-snapshot $src $read $r.id
 Verify $read $r.sha
 }
 [IO.File]::Move($src,"$tmp/$name")
 $files+=[pscustomobject]@{path=$group.Name;before=$before;after=(Digest "$tmp/$name")}
 }}
if($restore){$files=$log.files}else{
 [void](New-Item -ItemType Directory $base)
 @{files=@($files);offsets=@($ops|ForEach-Object offset)}|ConvertTo-Json -Depth 5|Set-Content "$base/installed.json"
}
CheckClosed
foreach($record in $files){
 $p=Join-Path $Game $record.path
 $name=Split-Path $p -Leaf
 $src="$tmp/$name";$dst="$base/$name";$expected=$record.before
 if($restore){$src,$dst=$dst,$src;$expected=$record.after}
 Verify $p $expected
 [IO.File]::Move($p,$dst)
 try{[IO.File]::Move($src,$p)}catch{[IO.File]::Move($dst,$p);throw}
 $done=@(@{p=$p;src=$src;dst=$dst})+$done
}
foreach($o in $ops){[BellRegion]::Put($o.path,$o.offset,$o.b,$o.x);$written=@($o)+$written}
if($restore){[IO.Directory]::Move($base,"$base-restored-"+[guid]::NewGuid())}
Write-Host "$Action complete."
}catch{
 $keepWork=$true
 foreach($o in $written){[BellRegion]::Put($o.path,$o.offset,$o.x,$o.b)}
 foreach($f in $done){[IO.File]::Move($f.p,$f.src);[IO.File]::Move($f.dst,$f.p)}
 throw
}finally{
 if(!$keepWork -and (Split-Path $tmp -Leaf) -like 'TacoBell-Ink-Work-*' -and (Split-Path $tmp -Parent) -eq $Game){Remove-Item -LiteralPath $tmp -Force -Recurse}
}



