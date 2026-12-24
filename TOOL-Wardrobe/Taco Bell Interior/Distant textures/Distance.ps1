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
    if (Get-Process -Name vodka,Threadline,larp,Americas,game_scarlett_master -ErrorAction SilentlyContinue) {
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
Confirm-File $manifest 'E8E440E73096638F9C01DAC7C19D723313C4DC5E020024B67EF4B910F2AC6706'
$plan=ConvertFrom-Json -InputObject ([IO.File]::ReadAllText($manifest))

$digests=@{
'1.original'='D36213F8DB04F68DC556129E2BAF89814E85AD5B2F9F90F75496B178273B0B51'
'1.purple'='98701D59144F0992D06DE1A6E47A432C8360AE831E0A046507AB6882F62F3A80'
'5.original'='557B3752E547FD20E872E038623411E699B76EAFC980D91131613ED0FD9DA29F'
'5.purple'='E36431256EC66A5F2D620FADD5C3E35E6282742207108253B951FB7E63DF8204'
'6.original'='D7C4F6457EC2471041444BCBD00AD9FD471B4017110C7F02C95C6391853B452A'
'6.purple'='AAB07A9DCADE98AF68F69F654DD60E6EA24B6A531F37D457DA0829311DF5501D'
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
            if ($first) {throw "Missing Threadline history for $key"}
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
