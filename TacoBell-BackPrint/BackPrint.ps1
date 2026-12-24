# Targeted local update for the ViceLine Studio 1.0.2.1 game installation.
[CmdletBinding()]
param([ValidateSet('Status','Install','Restore')][string]$Action='Status')
$ErrorActionPreference='Stop'
Set-StrictMode -Version Latest
$game=Split-Path -Parent $PSScriptRoot
$editor='D:\ViceLine Studio\Data\Editor'
$history=Join-Path $editor 'History'
$active=Join-Path $editor 'installed.json'
$reader=Join-Path $editor 'wardrobe.exe'
$peds=Join-Path $game 'data\ttdb\peds'
$data=Join-Path $game 'data.rpf'
$name='decorations_2_3.ttpf'
$pack=Join-Path $peds $name
$offset=451068224
$length=7169
$slots=@('2C9942416CE297B9E729EA92CDF84681822DDFE00D9EE09E54349A29EB6440DC','AAF6E5A160EF55D0A2C276EBCEEE5D671321F42A85FEFE73F0956A65CBEC8EB8')
$inks=@('4B7EC6E0F485D4BD6650B1CA057E9DC6246F6064320D21AA5D27FFB56D1FE935','58F797709B38505DB36C97F1BBF0D3E14A73FBEC4B65C7F5C80C3C6F7156C3A4')
$pictures=@('E609729A95D7BAB19E7BC9C68ABC2A2AE07D81946DFD39E8D6687131A5680DAE','78FE568A259DF35D14D3C05868ABD4F18F2F4A2F6141BA4AEBC0C36607DD4BAC')
$sources=@('White','Original')
$pages=@('TacoBomb.zlib','Artwork.zlib')
function Assert-PrintPath([string]$Path) {
    if ((Get-Item -LiteralPath $Path -Force).Attributes -band [IO.FileAttributes]::ReparsePoint) {
        throw "Linked path refused at $Path"
    }
}
function Get-PrintHash([string]$File) {
    Assert-PrintPath $File
    (Get-FileHash -LiteralPath $File -Algorithm SHA256).Hash
}
function Assert-PrintHash([string]$File,[string]$Expected) {
    if ((Get-PrintHash $File) -ne $Expected) { throw "Unexpected file version at $File" }
}
function Get-PrintPage([string]$File) {
    $s=[IO.File]::OpenRead($File)
    try {
        if($s.Length -ne 481544304){throw 'Unexpected data.rpf size.'}
        $s.Position=$offset
        $bytes=[byte[]]::new($length)
        if ($s.Read($bytes,0,$length) -ne $length) {throw 'Short read.'}
        $sha=[Security.Cryptography.SHA256]::Create()
        try { [BitConverter]::ToString($sha.ComputeHash($bytes)).Replace('-','') } finally {$sha.Dispose()}
    } finally { $s.Dispose() }
}
function Assert-PrintClosed {
    if (Get-Process -Name 'vodka','game_scarlett_master','ViceLine Studio','ViceLineStudio','Threadline' -ErrorAction SilentlyContinue) {
        throw 'Close the game and ViceLine Studio before installing or restoring.'
    }
}
function Invoke-PrintReader {
    & $reader @args
    if ($LASTEXITCODE -ne 0) { throw 'ViceLine could not verify the texture.' }
}
foreach($path in @($PSScriptRoot,$game,$peds,(Split-Path $peds),(Split-Path (Split-Path $peds)),$editor,(Split-Path $editor),(Split-Path (Split-Path $editor)),$history,$data,$pack)) {
    Assert-PrintPath $path
}
if ([IO.File]::ReadAllText((Join-Path (Split-Path $editor) 'game-folder.txt')).Trim() -ne $game) {throw 'ViceLine is linked to a different game.'}
Assert-PrintHash $reader '951004138BF562D2CC5D7644DF6732288C530F7061302955553515CC1656D559'
foreach($i in 0,1) {
    Assert-PrintHash (Join-Path $PSScriptRoot $pages[$i]) $inks[$i]
    Assert-PrintHash (Join-Path $PSScriptRoot ($sources[$i]+'.slot')) $slots[$i]
    Assert-PrintHash (Join-Path $PSScriptRoot ($sources[$i]+'.png')) $pictures[$i]
}
$gate=[Threading.Mutex]::new($false,'Local\Threadline-Install')
$locked=$false
Push-Location -LiteralPath $PSScriptRoot
try {
    try {$locked=$gate.WaitOne(0)} catch [Threading.AbandonedMutexException] {$locked=$true}
    if(!$locked) {throw 'ViceLine is already installing an edit.'}
    if($Action -ne 'Status'){Assert-PrintClosed}
    $recordHash=Get-PrintHash $active
    $state=Get-Content -LiteralPath $active -Raw | ConvertFrom-Json
    $oldPack=$state.Hashes[2]
    foreach($n in 0..3){Assert-PrintHash (Join-Path $peds "decorations_$($n)_3.ttpf") $state.Hashes[$n]}
    $artId=$state.Changes.'2-631'
    if($artId -notmatch '^[a-f0-9]{32}$'){throw 'Missing or nonstandard art record.'}
    $guid=[guid]::NewGuid().ToString('N')
    $probe=Join-Path $PSScriptRoot "probe-$guid.slot"
    try {
        Invoke-PrintReader world-snapshot $pack $probe 631
        $slot=[array]::IndexOf($slots,(Get-PrintHash $probe))
    } finally {if([IO.File]::Exists($probe)){[IO.File]::Delete($probe)}}
    $ink=[array]::IndexOf($inks,(Get-PrintPage $data))
    if($ink -lt 0 -or $slot -lt 0){throw 'Another mod changed the back texture or its palette page. No changes made.'}
    Assert-PrintHash "$history\$artId\2-631.png" $pictures[$slot]
    Write-Output "Back texture = $($sources[$slot]). Ink page = $($pages[$ink]). All four packs match ViceLine."
    if($Action -eq 'Status'){return}
    $target=[int]($Action -eq 'Install')
    if($slot -eq $target -and $ink -eq $target){Write-Output 'Already in requested state.';return}
    if((Get-PSDrive -Name D).Free -lt 2500000000){throw 'Need 2.5 GB of free space for staging.'}
    $job=Join-Path $PSScriptRoot "backup-$guid"
    $entry=Join-Path $history $guid
    if((Test-Path -LiteralPath $job) -or (Test-Path -LiteralPath $entry)){throw 'Backup ID already exists.'}
    $null=[IO.Directory]::CreateDirectory($job)
    $pending=@()
    if($ink -ne $target){
        $oldData=Get-PrintHash $data
        $stage=Join-Path $job 'new.rpf'
        [IO.File]::Copy($data,$stage,$false)
        Assert-PrintHash $stage $oldData
        $page=[IO.File]::ReadAllBytes((Join-Path $PSScriptRoot $pages[$target]))
        if($page.Length -ne $length){throw 'Unexpected page size.'}
        $s=[IO.File]::Open($stage,'Open','Write','None')
        try { $s.Position=$offset; $s.Write($page,0,$length); $s.Flush($true) } finally {$s.Dispose()}
        if((Get-PrintPage $stage) -ne $inks[$target]){throw 'Staged palette check failed.'}
        $pending+=@{File=$data;Next=$stage;Backup="$job\data.rpf";Old=$oldData;New=(Get-PrintHash $stage)}
    }
    if($slot -ne $target){
        $null=[IO.Directory]::CreateDirectory("$entry\replacement")
        $null=[IO.Directory]::CreateDirectory("$entry\backup")
        [IO.File]::Copy($active,"$entry\before.json",$false)
        Assert-PrintHash "$entry\before.json" $recordHash
        $from=Join-Path $PSScriptRoot $sources[$target]
        [IO.File]::Copy("$from.png","$entry\2-631.png",$false)
        [IO.File]::WriteAllText("$entry\edits.txt","2 631 FULL 2-631.png"+[Environment]::NewLine)
        $newPack="$entry\replacement\$name"
        Invoke-PrintReader world-reinstate $pack $newPack 631 "$from.slot"
        Invoke-PrintReader world-snapshot $newPack "$job\checked.slot" 631
        Assert-PrintHash "$job\checked.slot" $slots[$target]
        $state.Hashes[2]=Get-PrintHash $newPack
        $state.Changes.'2-631'=$guid
        $state.Last=$guid
        [IO.File]::WriteAllText("$entry\after.json",($state|ConvertTo-Json -Depth 8 -Compress))
        [IO.File]::Copy("$entry\after.json","$job\new.json",$false)
        $pending+=@{File=$pack;Next=$newPack;Backup="$entry\backup\$name";Old=$oldPack;New=$state.Hashes[2]}
        $pending+=@{File=$active;Next="$job\new.json";Backup="$job\installed.json";Old=$recordHash;New=(Get-PrintHash "$entry\after.json")}
    }
    [IO.File]::WriteAllText("$job\plan.json",($pending|ConvertTo-Json -Depth 4))
    $done=[Collections.Stack]::new()
    try {
        Assert-PrintHash $active $recordHash
        foreach($step in $pending){
            Assert-PrintHash $step.File $step.Old
            Assert-PrintHash $step.Next $step.New
            Assert-PrintClosed
            [IO.File]::Replace($step.Next,$step.File,$step.Backup)
            $done.Push($step)
            Assert-PrintHash $step.Backup $step.Old
            Assert-PrintHash $step.File $step.New
        }
        if((Get-PrintPage $data) -ne $inks[$target]){throw 'Post-install ink check failed.'}
        foreach($n in 0..3){Assert-PrintHash (Join-Path $peds "decorations_$($n)_3.ttpf") $state.Hashes[$n]}
    } catch {
        foreach($step in $done){
            Assert-PrintHash $step.Backup $step.Old
            Assert-PrintHash $step.File $step.New
            [IO.File]::Replace($step.Backup,$step.File,$step.Next)
            Assert-PrintHash $step.File $step.Old
        }
        throw
    }
    Write-Output "Verified $Action. Original files recorded in $job\plan.json"
} finally {
    Pop-Location
    if($locked){$gate.ReleaseMutex()}
    $gate.Dispose()
}
