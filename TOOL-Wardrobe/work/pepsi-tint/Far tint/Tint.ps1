param([Parameter(Mandatory=$true)][ValidateSet('Install','Restore','Status')][string]$Action)
$ErrorActionPreference='Stop'
Set-StrictMode -Version Latest

# prop_am_drinks_dispenser_247_01a_batchlod, embedded tint palette, slot 2.
# Only the original-sized compressed graphics stream of this one model is written.
$root=[IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..\..\..'))
$file=Join-Path $root 'levels.rpf'
$patch=Join-Path $PSScriptRoot 'blue.z'
$backup=Join-Path $PSScriptRoot 'original.z'
[long]$fileLength=76155065056
[long]$offset=67793277968
[int]$length=1579
[long]$sysOffset=67793276944
[int]$sysLength=1016
$sysHash='5e2cd38dc131cc9ba59925d7d8de2b42e5896187d992dacb557328ca5aea0d4c'
$originalHash='d27545c0594e5d9379bf449e85500cfc16ee6a2a8a164443f98a64e12f1146d1'
$installedHash='a73dff5bd44dff01d09d65fdd5ce9cad8ee7d282b799c9221ded17460f100b26'

if($Action -ne 'Status' -and (Get-Process -Name vodka,larp,Americas,Threadline,game_scarlett_master -ErrorAction SilentlyContinue)){
    throw 'Close the game and Threadline before changing the distant fountain tint.'
}
foreach($item in @($PSScriptRoot,$file,$backup,$patch)){
    if((Test-Path -LiteralPath $item) -and (([IO.File]::GetAttributes($item) -band [IO.FileAttributes]::ReparsePoint) -ne 0)){
        throw "Unexpected linked path for the distant fountain tint."
    }
}
function Get-TintHash([byte[]]$Bytes){
    $sha=[Security.Cryptography.SHA256]::Create()
    try {return [BitConverter]::ToString($sha.ComputeHash($Bytes)).Replace('-','').ToLowerInvariant()}
    finally {$sha.Dispose()}
}
function Read-TintRange([long]$Start,[int]$Count){
    $stream.Position=$Start
    $buffer=[byte[]]::new($Count)
    $i=0
    while($i -lt $Count){
        $n=$stream.Read($buffer,$i,$Count-$i)
        if($n -le 0){throw 'Incomplete read from levels.rpf.'}
        $i+=$n
    }
    return ,$buffer
}
function Read-CheckedTintFile([string]$Path,[string]$Digest){
    if(-not [IO.File]::Exists($Path) -or [IO.FileInfo]::new($Path).Length -ne $length){
        throw "Missing or wrong size for $Path."
    }
    $bytes=[IO.File]::ReadAllBytes($Path)
    if((Get-TintHash $bytes) -ne $Digest){throw "Hash mismatch for $Path."}
    return ,$bytes
}
function Write-TintRange([byte[]]$Bytes,[string]$Digest){
    if($Bytes.Length -ne $length){throw 'Unexpected tint stream length.'}
    $stream.Position=$offset
    $stream.Write($Bytes,0,$length)
    $stream.Flush($true)
    if((Get-TintHash (Read-TintRange $offset $length)) -ne $Digest){throw 'Fountain tint read-back failed.'}
}
$access=if($Action -eq 'Status'){[IO.FileAccess]::Read}else{[IO.FileAccess]::ReadWrite}
$stream=[IO.File]::Open($file,[IO.FileMode]::Open,$access,[IO.FileShare]::None)
try{
    if($stream.Length -ne $fileLength -or (Get-TintHash (Read-TintRange $sysOffset $sysLength)) -ne $sysHash){
        throw 'The game build or fountain model differs from the tested version. No tint written.'
    }
    $before=Read-TintRange $offset $length
    $current=Get-TintHash $before
    if($current -eq $installedHash){$state='Installed'}
    elseif($current -eq $originalHash){$state='Original'}
    else{throw 'The distant fountain model is already modified. No tint written.'}
    if($Action -eq 'Status'){return $state}
    if($Action -eq 'Restore' -and $state -eq 'Original'){return}
    if($Action -eq 'Install'){
        $after=Read-CheckedTintFile $patch $installedHash
        $target=$installedHash
        if($state -eq 'Original' -and -not [IO.File]::Exists($backup)){
            $save=[IO.File]::Open($backup,[IO.FileMode]::CreateNew,[IO.FileAccess]::Write,[IO.FileShare]::None)
            try{$save.Write($before,0,$length);$save.Flush($true)}finally{$save.Dispose()}
        }
        [void](Read-CheckedTintFile $backup $originalHash)
    }else{
        $after=Read-CheckedTintFile $backup $originalHash
        $target=$originalHash
    }
    if($current -eq $target){return}
    try{Write-TintRange $after $target}
    catch{
        $failure=$_
        try{Write-TintRange $before $current}
        catch{throw "Fountain rollback failed. Keep $backup and do not start the game."}
        throw "Fountain tint rolled back. $failure"
    }
}finally{$stream.Dispose()}
