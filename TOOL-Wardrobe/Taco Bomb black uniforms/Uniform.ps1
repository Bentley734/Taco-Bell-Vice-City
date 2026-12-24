param([Parameter(Mandatory=$true)][ValidateSet('Install','Restore','Status')][string]$Action)
$ErrorActionPreference='Stop'
Set-StrictMode -Version Latest
$Root=[IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..\..'))
$Archive=Join-Path $Root 'packs.rpf'
$PlanPath=Join-Path $PSScriptRoot 'Ranges.json'
$Backups=Join-Path $PSScriptRoot 'Original'
$Changes=Join-Path $PSScriptRoot 'Black'
foreach ($filePath in @($Archive,$PSScriptRoot,$PlanPath,$Changes,$Backups)) {
    if (Test-Path -LiteralPath $filePath) {
        if (([IO.File]::GetAttributes($filePath) -band [IO.FileAttributes]::ReparsePoint) -ne 0) {throw 'Unexpected linked file or directory.'}
    }
}
$sha=[Security.Cryptography.SHA256]::Create()
function Get-ByteHash([byte[]]$Bytes){
    return [BitConverter]::ToString($sha.ComputeHash($Bytes)).Replace('-','').ToLowerInvariant()
}
function Read-Region([IO.FileStream]$Stream, [long]$Offset,[int]$Length){
    $Stream.Position=$Offset
    $result=[byte[]]::new($Length)
    $n=0
    while($n -lt $Length){
        $count=$Stream.Read($result,$n,$Length-$n)
        if($count -le 0){throw 'Short archive read.'}
        $n+=$count
    }
    return ,$result
}
if((Get-ByteHash ([IO.File]::ReadAllBytes($PlanPath))) -ne '45185e8d038310ae4d577d951ee4b97d2893121ed8068bff3bf6c6eb7612064c'){throw 'The local version manifest has changed. Stopping.'}
$plan=Get-Content -LiteralPath $PlanPath -Raw | ConvertFrom-Json
if($Action -ne 'Status' -and (Get-Process -Name vodka,larp,Americas,Threadline,game_scarlett_master -ErrorAction SilentlyContinue)){
    throw 'Close the game and Threadline before using this tool.'
}
if($Action -eq 'Install'){[void][IO.Directory]::CreateDirectory($Backups)}
$rw=if($Action -eq 'Status'){[IO.FileAccess]::Read}else{[IO.FileAccess]::ReadWrite}
$stream=[IO.File]::Open($Archive,[IO.FileMode]::Open,$rw,[IO.FileShare]::None)
try{
    if($stream.Length -ne $plan.size){throw 'Archive size differs from the tested game build.'}
    $queue=@()
    $previousEnd=0L
    $patched=0
    foreach($e in ($plan.entries | Sort-Object offset)){
        if($e.offset -lt $previousEnd -or $e.length -lt 1 -or ($e.offset+$e.length) -gt $stream.Length){throw 'Invalid archive ranges.'}
        $previousEnd=$e.offset+$e.length
        $original=Join-Path $Backups $e.file
        $new=Join-Path $Changes $e.file
        foreach($filePath in @($original,$new)) {
            if ((Test-Path -LiteralPath $filePath) -and (([IO.File]::GetAttributes($filePath) -band [IO.FileAttributes]::ReparsePoint) -ne 0)) {throw 'Unexpected linked file.'}
        }
        $before=Read-Region $stream $e.offset $e.length
        $hash=Get-ByteHash $before
        if($hash -eq $e.installedHash){$patched++}
        elseif($hash -ne $e.originalHash){throw "Another edit or game version was detected for $($e.file). No data written."}
        if($Action -eq 'Status'){continue}
        if($Action -eq 'Install' -and -not [IO.File]::Exists($original)){
            if($hash -ne $e.originalHash){throw 'Missing original backup for installed data.'}
            $file=[IO.File]::Open($original,[IO.FileMode]::CreateNew,[IO.FileAccess]::Write,[IO.FileShare]::None)
            try{$file.Write($before,0,$before.Length);$file.Flush($true)}finally{$file.Dispose()}
        }
        $backup=[IO.File]::ReadAllBytes($original)
        if((Get-ByteHash $backup) -ne $e.originalHash){throw "Backup mismatch for $($e.file). No data written."}
        if($Action -eq 'Install'){
            $after=[IO.File]::ReadAllBytes($new)
            $target=$e.installedHash
        }else{
            $after=$backup
            $target=$e.originalHash
        }
        if($after.Length -ne $e.length -or (Get-ByteHash $after) -ne $target){throw "Invalid replacement for $($e.file). No data written."}
        if($target -ne $hash){
            $queue+=[pscustomobject]@{Offset=$e.offset;Before=$before;After=$after;Target=$target}
        }
    }
    if($Action -eq 'Status'){Write-Output "$patched of $($plan.entries.Count) verified regions select black Taco Bomb polos."; return}
    $started=@()
    try{
        foreach($item in $queue){
            $started+=$item
            $stream.Position=$item.Offset
            $stream.Write($item.After,0,$item.After.Length)
        }
        $stream.Flush($true)
        foreach($item in $queue){
            if((Get-ByteHash (Read-Region $stream $item.Offset $item.After.Length)) -ne $item.Target){throw 'Archive read-back failed.'}
        }
    }catch{
        $failure=$_
        foreach($item in $started){
            $stream.Position=$item.Offset
            $stream.Write($item.Before,0,$item.Before.Length)
        }
        $stream.Flush($true)
        foreach($item in $started){
            if((Get-ByteHash (Read-Region $stream $item.Offset $item.Before.Length)) -ne (Get-ByteHash $item.Before)){throw 'Rollback failed. Keep the Original folder and do not start the game.'}
        }
        throw "Cancelled and rolled back. $failure"
    }
    Write-Output "$Action complete. Updated $($queue.Count) regions. Verified all $($plan.entries.Count) regions."
}finally{$stream.Dispose();$sha.Dispose()}
