param([ValidateSet('Install','Restore','Test','Status')][string]$Action='Status')
$ErrorActionPreference='Stop'
$wardrobe=[IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..\..'))
$root=[IO.Path]::GetDirectoryName($wardrobe)
$liveDir=Join-Path $root 'data\ttdb\maps'
$historyDir=Join-Path $wardrobe 'Editor\WorldHistory\8FC66D895AA9D1DC434713F0'
$index=Join-Path $historyDir 'state.json'
$token=[guid]::NewGuid().ToString('N')

function Get-VerifiedHash([string]$filePath) {
    if (([IO.File]::GetAttributes($filePath) -band [IO.FileAttributes]::ReparsePoint) -ne 0) { throw "Linked file: $filePath" }
    return (Get-FileHash -Algorithm SHA256 -LiteralPath $filePath).Hash
}
function Confirm-File([string]$filePath,[string]$digest) {
    if ((Get-VerifiedHash $filePath) -ne $digest) {throw "File has changed. Check your backups. $filePath"}
}
function Confirm-Closed {
    if (Get-Process -Name vodka,Threadline,larp,game_scarlett_master -ErrorAction SilentlyContinue) {
        throw 'Please close VODKA and Threadline first.'
    }
}
function New-PatchedPack($item,[string]$source,[string]$destination,[bool]$reverse) {
    $i=0; $j=2; $ext='.purple'; $target=$item.after
    if ($reverse) {$i=2; $j=0; $ext='.original'; $target=$item.before}
    $patch=[IO.File]::ReadAllBytes((Join-Path $PSScriptRoot ($item.n+$ext)))
    $buf=[byte[]]::new(4194304)
    $pos=0
    $from=[IO.File]::OpenRead($source)
    try {
        $to=[IO.File]::Open($destination,[IO.FileMode]::CreateNew,[IO.FileAccess]::Write,[IO.FileShare]::None)
        try {
            foreach ($r in $item.ranges) {
                $gap=[long]$r[$i]-$from.Position
                if ($gap -lt 0) {throw 'Invalid region order'}
                while ($gap -gt 0) {
                    $read=$from.Read($buf,0,[int][Math]::Min($gap,[long]$buf.Length))
                    if ($read -le 0) {throw 'Unexpected end of file'}
                    $to.Write($buf,0,$read)
                    $gap-=$read
                }
                if ($to.Position -ne $r[$j]) {throw 'Invalid region start'}
                $from.Position=[long]$r[$i]+[long]$r[($i+1)]
                $length=[int]$r[($j+1)]
                $to.Write($patch,$pos,$length)
                $pos+=$length
            }
            if ($pos -ne $patch.Length) {throw 'Unexpected patch size'}
            $from.CopyTo($to,4194304)
            $to.Flush($true)
        } finally { $to.Dispose() }
    } finally { $from.Dispose() }
    Confirm-File $destination $target
}
$manifest=Join-Path $PSScriptRoot 'Manifest.json'
Confirm-File $manifest 'A4D5BBC3981286B5877D9F8BC81BCEFA7088F3CAF871339DAC10359821CF1F6A'
$plan=ConvertFrom-Json -InputObject ([IO.File]::ReadAllText($manifest))

$digests=@{
'0.original'='6516F5A6E67952A04A3CD28920CAB76D7AAEBCDBC309C8CD3555D9F2696966E9'
'0.purple'='AADBA71C750BA1E1A39B8FA36C62C9BC74D6CC66B3394182E6578F1876E02DB8'
'1.original'='B2AF196250A6E5566399AF20273B9A04309108731AB9B8360550EA85E1730218'
'1.purple'='1AD0DB51944365C0FC60CBD6009293A0DD21C2E764F2FFE491ED400EED8CD584'
'2.original'='D7AC9885B9B66C425D7BB19339EDFE295670752488C27DD61EE083F797356C77'
'2.purple'='C6FA6782B31B8F9FE63C22612D35F468686B934D8F5548A81AF30D26ADFEC492'
'3.original'='45B215178FB4B26569D58DCEDF82CD1905ECC6BEC83C72055F4E73E79C6DD11E'
'3.purple'='9E56D8A8505FFC0DB8E2A7FEBAB92E81A5F294B808FC96092E01298EEE979A67'
'5.original'='39823DB54AF0CC38B5B27A59471E8B84E35FD0123C253CEA85B65C21F8846103'
'5.purple'='153F3AF36DF4599E6CC425C83854B35409C8DAAFFE61287C53C7F7E620E9120A'
'6.original'='3E45D386105AE7F02FE201CAFBCCB1A3FA36D5D6DB571D3923F8FE4B587757CD'
'6.purple'='64181E7ABB4C11BB8AE8B503DBA45E084EAFDD392421410BCFAAC9077EC81D7A'
}
foreach ($name in $digests.Keys) {Confirm-File (Join-Path $PSScriptRoot $name) $digests[$name]}

if ($Action -eq 'Test') {
    foreach ($item in $plan) {
        $proof=Join-Path $PSScriptRoot ($token+'-'+$item.n+'.check')
        $source=Join-Path $liveDir $item.file
        $actual=Get-VerifiedHash $source
        if ($actual -notin $item.before,$item.after) {throw "Additional edits in $source"}
        try {
            New-PatchedPack $item $source $proof ($actual -eq $item.after)
            Write-Output ("Verified reconstruction for "+$item.file)
        } finally { if ([IO.File]::Exists($proof)) { [IO.File]::Delete($proof) } }
    }
    return
}

function Save-History([string]$content) {
    $temp="$index.$token.tmp"
    $prev="$index.$token.previous"
    try {
        [IO.File]::WriteAllText($temp,$content,[Text.UTF8Encoding]::new($false))
        [IO.File]::Replace($temp,$index,$prev)
    } finally {
        foreach ($path in @($prev,$temp)) {if ([IO.File]::Exists($path)) { [IO.File]::Delete($path) }}
    }
}
function Write-HistoryState {
    Save-History (ConvertTo-Json -InputObject $state -Depth 16 -Compress)
}

$gate=[Threading.Mutex]::new($false,'Local\Threadline-WorldInstall')
$locked=$false
$jobs=@()
$swapped=@()
$complete=$false
try {
    try {$locked=$gate.WaitOne(0)} catch [Threading.AbandonedMutexException] {$locked=$true}
    if (!$locked) {throw 'Threadline is updating the world packs.'}
    if ($Action -ne 'Status') {Confirm-Closed}
    foreach ($leaf in @($liveDir,$historyDir,$PSScriptRoot)) {
        for ($d=$leaf; $d; $d=[IO.Path]::GetDirectoryName($d)) {
            if (([IO.File]::GetAttributes($d) -band [IO.FileAttributes]::ReparsePoint) -ne 0) {throw "Linked folder: $d"}
        }
    }
    $oldIndexHash=Get-VerifiedHash $index
    $saved=[IO.File]::ReadAllText($index)
    $state=ConvertFrom-Json -InputObject $saved
    if ($null -ne $state.Pending -or !$state.Files) {throw 'Check the pending install in Threadline first.'}
    $reverse=$Action -eq 'Restore'
    $required=[long]500000000
    foreach ($item in $plan) {
        $key='maps/'+$item.file
        $live=Join-Path $liveDir $item.file
        $stock=Join-Path $historyDir ('maps-'+$item.file)
        $actual=Get-VerifiedHash $live
        $installed=$actual -eq $item.after
        if (!$installed -and $actual -ne $item.before) {throw "Different version or additional edits in $key. No packs changed."}
        $entry=$state.Files.$key
        $first=$null -eq $entry
        if ($first) {
            if ($installed -or $item.n -notin '5','6') {throw "Missing Threadline history for $key"}
            $entry=[pscustomobject]@{Original=$actual;Current=$actual;Changed=[int[]]@()}
            $state.Files | Add-Member -NotePropertyName $key -NotePropertyValue $entry
        }
        if ($entry.Current -ne $actual) {throw "Threadline history does not match $key"}
        foreach ($id in $item.ids) {
            if (($id -in $entry.Changed) -ne $installed) {throw "Conflicting edit for $key print $id"}
        }
        $label=if ($installed) {'Purple'} else {'Previous'}
        Write-Output "$label  $key"
        if ($Action -eq 'Status' -or $installed -ne $reverse) { continue }
        if ($state.Last.Key -eq $key) {throw "Threadline has a new undo point for $key. Preserve that edit first."}
        $copy=$first -and ![IO.File]::Exists($stock)
        if (!$copy) {Confirm-File $stock $entry.Original}
        $size=(Get-Item -LiteralPath $live).Length
        $required+=$size+1048576
        if ($copy) {$required+=$size}
        if ($reverse) {
            $changed=[int[]]@($entry.Changed | Where-Object {$_ -notin $item.ids})
            $goal=$item.before
        } else {
            $changed=[int[]](@($entry.Changed)+@($item.ids))
            $goal=$item.after
        }
        $next=[pscustomobject]@{Original=$entry.Original;Current=$goal;Changed=$changed}
        $jobs+=[pscustomobject]@{
            Item=$item; Key=$key; Live=$live; Stock=$stock; Copy=$copy; Prior=$actual; Next=$next
            Stage="$live.$token.new"; Rollback="$live.$token.rollback"; StockTmp="$stock.$token.new"
        }
    }
    if (!$jobs.Count) {Write-Output 'No changes needed.';return}
    if ([IO.DriveInfo]::new([IO.Path]::GetPathRoot($root)).AvailableFreeSpace -lt $required) {
        throw 'Insufficient space to prepare all packs safely.'
    }
    $snapshot=Join-Path $PSScriptRoot 'History-before.json'
    if (![IO.File]::Exists($snapshot)) {[IO.File]::Copy($index,$snapshot)}
    foreach ($job in $jobs) {
        if ($job.Copy) {
            [IO.File]::Copy($job.Live,$job.StockTmp)
            Confirm-File $job.StockTmp $job.Prior
            [IO.File]::Move($job.StockTmp,$job.Stock)
        }
        New-PatchedPack $job.Item $job.Live $job.Stage $reverse
        Write-Output ("Rebuilt and verified "+$job.Key)
    }
    Confirm-File $index $oldIndexHash
    Confirm-Closed
    try {
        foreach ($job in $jobs) {
            Confirm-File $job.Live $job.Prior
            Confirm-Closed
            $state.Pending=[pscustomobject]@{Key=$job.Key;After=$job.Next;Undo=$state.Last}
            Write-HistoryState
            [IO.File]::Replace($job.Stage,$job.Live,$job.Rollback)
            $swapped+=$job
            Confirm-File $job.Live $job.Next.Current
            $state.Files.($job.Key)=$job.Next
            $state.Pending=$null
            Write-HistoryState
            Write-Output ("Updated and verified "+$job.Key)
        }
        $complete=$true
    } catch {
        $failure=$_
        foreach ($job in $swapped) {
            Confirm-File $job.Rollback $job.Prior
            Confirm-File $job.Live $job.Next.Current
            [IO.File]::Replace($job.Rollback,$job.Live,$job.Stage)
        }
        Save-History $saved
        throw $failure
    }
    Write-Output "$Action complete. Threadline history updated."
} finally {
    try {
        foreach ($job in $jobs) {
            foreach ($file in @($job.Stage,$job.StockTmp)) {if ([IO.File]::Exists($file)) {[IO.File]::Delete($file)}}
            if ($complete -and [IO.File]::Exists($job.Rollback)) {[IO.File]::Delete($job.Rollback)}
        }
    } finally {
        if ($locked) {$gate.ReleaseMutex()}
        $gate.Dispose()
    }
}
