# Exercise swaps, editor history, a forced rollback and reversion on private copies.
$ErrorActionPreference='Stop'
$editor='D:\ViceLine Studio\Data\Editor'
$source=Split-Path -Parent $PSScriptRoot
$root=Join-Path $PSScriptRoot ('fixture-'+[guid]::NewGuid().ToString('N'))
$mod="$root\BackPrint"
$ed="$root\Studio\Data\Editor"
$peds="$root\data\ttdb\peds"
$pack='decorations_2_3.ttpf'
$old='850f8d575396431dbc0fe6e6ca676a48'
$other='68274febd19f4f29a01f95ce8c1a857e'
try {
    foreach($path in $mod,"$ed\History\$old",$peds){$null=[IO.Directory]::CreateDirectory($path)}
    foreach($f in 'Artwork.zlib','TacoBomb.zlib','Original.png','White.png','White.slot','Original.slot'){
        [IO.File]::Copy("$PSScriptRoot\$f","$mod\$f",$false)
    }
    [IO.File]::Copy("$editor\wardrobe.exe","$ed\wardrobe.exe",$false)
    [IO.File]::Copy("$PSScriptRoot\White.png","$ed\History\$old\2-631.png",$false)
    [IO.File]::WriteAllText("$root\Studio\Data\game-folder.txt",$root)
    [IO.File]::Copy("$source\data.rpf","$root\data.rpf",$false)
    [IO.File]::Copy("$source\data\ttdb\peds\$pack","$peds\$pack",$false)
    $state=Get-Content "$editor\History\$other\after.json" -Raw|ConvertFrom-Json
    foreach($i in 0,1,3){
        $file="$peds\decorations_$($i)_3.ttpf"
        [IO.File]::WriteAllText($file,"Fixture $i")
        $state.Hashes[$i]=(Get-FileHash $file).Hash
    }
    [IO.File]::WriteAllText("$ed\installed.json",($state|ConvertTo-Json -Compress -Depth 6))
    $files=@("$ed\installed.json","$root\data.rpf","$peds\$pack")
    $original=(Get-FileHash -LiteralPath $files).Hash
    $text=[IO.File]::ReadAllText("$PSScriptRoot\BackPrint.ps1").Replace($editor,$ed).Replace('Local\Threadline-Install','Local\Print-Fixture-Install')
    $text=$text.Replace("'ViceLine Studio','ViceLineStudio','Threadline'","'ViceLine-Fixture'")
    if(!$text.Contains($ed) -or $text.Contains($editor)){throw 'Fixture root mismatch.'}
    $script="$mod\Run.ps1"
    $injected=$text.Replace('$done.Push($step)','$done.Push($step); if($done.Count -eq 2){throw "Injected failure"}')
    if($injected -eq $text){throw 'No failure test.'}
    [IO.File]::WriteAllText($script,$injected)
    try { & $script Install; throw 'Missed injected failure' } catch {if($_.Exception.Message -ne 'Injected failure'){throw}}
    if(((Get-FileHash -LiteralPath $files).Hash -join '') -ne ($original -join '')){throw 'Rollback failed'}
    Write-Output 'Rollback is byte exact.'
    [IO.File]::WriteAllText($script,$text)
    & $script Install
    & $script Install
    $now=Get-Content "$ed\installed.json" -Raw|ConvertFrom-Json
    if($now.Hashes[2] -ne '89015B59603AE6C67EE06C1685078E11AEB7FA0FBD76BB424C2B1054B8A87C1C' -or
       $now.Changes.'3-854' -ne $other -or $now.Changes.'2-631' -ne $now.Last -or
       (Get-Content "$ed\History\$($now.Last)\before.json" -Raw|ConvertFrom-Json).Last -ne $other){throw 'History error'}
    & $script Restore
    $restored=(Get-FileHash -LiteralPath $files).Hash
    if($restored[1] -ne $original[1] -or $restored[2] -ne $original[2]){throw 'Restore mismatch'}
    Write-Output 'PASS. Install, repeated install, separate ViceLine edits, history and byte-exact archive restore.'
} finally {
    $here=(Resolve-Path -LiteralPath $root).ProviderPath
    if($here -eq $root -and (Split-Path -Parent $here) -eq $PSScriptRoot -and (Split-Path -Leaf $here) -match '^fixture-[a-f0-9]{32}$'){
        Remove-Item -LiteralPath $here -Recurse -Force
    }
}
