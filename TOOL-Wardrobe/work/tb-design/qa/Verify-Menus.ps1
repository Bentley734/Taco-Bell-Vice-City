param([Parameter(Mandatory,Position=0)][string]$InputFolder)
$ErrorActionPreference='Stop'
Set-StrictMode -Version Latest

# No installation commands. All new files are in a fresh directory next to this script.
$game=[IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..\..\..\..'))
$props=Join-Path $game 'data\ttdb\props'
$engine=Join-Path $game 'TOOL-Wardrobe\Editor\wardrobe.exe'
$images=(Resolve-Path -LiteralPath $InputFolder).Path
$ids=@(4003,3188,4873,1251,11228,8494)
$packs=@(3,1,0,2,3,1)

function Confirm-RegularPath([string]$Path) {
    for ($here=$Path; $here; $here=[IO.Path]::GetDirectoryName($here)) {
        if ([IO.File]::GetAttributes($here) -band [IO.FileAttributes]::ReparsePoint) {
            throw "Unexpected link at $here"
        }
    }
}
Confirm-RegularPath $PSScriptRoot
Confirm-RegularPath $engine
Confirm-RegularPath $props
if ([IO.DriveInfo]::new([IO.Path]::GetPathRoot($PSScriptRoot)).AvailableFreeSpace -lt 3GB) {
    throw 'At least 3 GB of free space is needed for the temporary pack copies.'
}

Add-Type -AssemblyName System.Drawing
if (!('CounterScreenComparison' -as [type])) {
    Add-Type -TypeDefinition @'
using System;
public static class CounterScreenComparison {
    public static void Opaque(byte[] data) {
        for (int i=3; i<data.Length; i+=4)
            if (data[i]!=255) throw new ArgumentException("Unexpected transparency at pixel " + (i/4));
    }
    public static double[] Measure(byte[] a,byte[] b) {
        if (a.Length!=b.Length) throw new ArgumentException("Different image sizes");
        long sum=0, squares=0;
        int peak=0, count=0;
        for (int i=0;i<a.Length;i++) {
            if ((i&3)==3) continue;
            int d=Math.Abs((int)a[i]-b[i]);
            sum+=d; squares+=d*d; peak=Math.Max(peak,d); count++;
        }
        return new double[]{Math.Sqrt((double)squares/count), (double)sum/count, peak};
    }
}
'@
}

function Get-ScreenPixels([string]$Path) {
    $b=[Drawing.Bitmap]::new($Path)
    try {
        if ($b.RawFormat.Guid -ne [Drawing.Imaging.ImageFormat]::Png.Guid -or $b.Width -ne 1024 -or $b.Height -ne 512) {
            throw "Expected 1024 x 512 PNG at $Path"
        }
        $lock=$b.LockBits([Drawing.Rectangle]::new(0,0,1024,512),[Drawing.Imaging.ImageLockMode]::ReadOnly,[Drawing.Imaging.PixelFormat]::Format32bppArgb)
        try {
            if ($lock.Stride -ne 4096) {throw "Unexpected image stride at $Path"}
            $data=[byte[]]::new(4096*512)
            [Runtime.InteropServices.Marshal]::Copy($lock.Scan0,$data,0,$data.Length)
        } finally {$b.UnlockBits($lock)}
        try {[CounterScreenComparison]::Opaque($data)} catch {throw "$Path - $_"}
        return ,$data
    } finally {$b.Dispose()}
}
function Get-Digest([string]$Path) {
    (Get-FileHash -Algorithm SHA256 -LiteralPath $Path).Hash
}
$all=@(Get-ChildItem -LiteralPath $images -File -Filter '*.png')
$boards=for ($i=0;$i -lt $ids.Length;$i++) {
    $num=($i+1).ToString('00')
    $choice=@($all | Where-Object { $_.Name.StartsWith($num) })
    if ($choice.Count -ne 1) {throw "Expected exactly one $num*.png in $images, got $($choice.Count)."}
    $file=$choice[0].FullName
    Confirm-RegularPath $file
    [pscustomobject]@{
        Number=$num; Pack=$packs[$i]; Id=$ids[$i]; Source=$file; Hash=Get-Digest $file; Pixels=Get-ScreenPixels $file
    }
}
if (@($boards.Hash | Sort-Object -Unique).Count -ne 6) {throw 'Duplicate panel files.'}
$out=Join-Path $PSScriptRoot ('run-'+[guid]::NewGuid().ToString('N'))
$null=New-Item -ItemType Directory -Path $out
Write-Output "QA folder: $out"

function Invoke-PackCheck([string]$Command,[string]$Source,[string]$Destination,[int]$Id,[string]$Art) {
    if ($Command -notin 'world-build','world-read' -or [IO.Path]::GetDirectoryName($Destination) -ne $out -or (Test-Path -LiteralPath $Destination)) {
        throw "Unexpected output path or command: $Destination"
    }
    Confirm-RegularPath $out
    if ($Command -eq 'world-build') { & $engine $Command $Source $Destination $Id $Art | Out-Null }
    else { & $engine $Command $Source $Destination $Id | Out-Null }
    if ($LASTEXITCODE -ne 0 -or ![IO.File]::Exists($Destination)) {throw "$Command failed for #$Id"}
}

$report=@()
foreach($n in 3,1,0,2) {
    $pack="ttdb_props_$($n)_3.ttpf"
    $live=Join-Path $props $pack
    Confirm-RegularPath $live
    $before=Get-Digest $live
    $group=@($boards | Where-Object Pack -eq $n)
    $temp=@()
    $source=$live
    $witness=$null
    try {
        foreach($b in $group) {
            if ((Get-Digest $b.Source) -ne $b.Hash) { throw "Source changed for $($b.Number)" }
            $step=Join-Path $out ('stage-'+$b.Number+'.ttpf')
            if(Test-Path -LiteralPath $step){throw 'Unexpected existing scratch file'}
            $temp+=$step
            Invoke-PackCheck world-build $source $step $b.Id $b.Source
            $source=$step
            if ($group.Count -eq 2 -and $b -eq $group[0]) {
                $witness=Join-Path $out ('first-edit-'+$b.Number+'.png')
                Invoke-PackCheck world-read $source $witness $b.Id
            }
        }
        # For shared packs read BOTH panels out of the final, doubly edited pack.
        foreach ($b in $group) {
            $file=Join-Path $out ($b.Number+'-decoded-'+$b.Id+'.png')
            Invoke-PackCheck world-read $source $file $b.Id
            $hash=Get-Digest $file
            if ($witness -and $b -eq $group[0] -and (Get-Digest $witness) -ne $hash) {
                throw "First edit did not survive the second in $pack"
            }
            $metrics=[CounterScreenComparison]::Measure($b.Pixels,(Get-ScreenPixels $file))
            $report+=[pscustomobject]@{
                Panel=$b.Number; Pack=$pack; ID=$b.Id; Source=[IO.Path]::GetFileName($b.Source)
                SHA256=$b.Hash; Readback=$hash; RMSE=[Math]::Round($metrics[0],4)
                MAE=[Math]::Round($metrics[1],4); MaxError=$metrics[2]; EditsInPack=$group.Count
            }
        }
    } finally {
        foreach ($path in $temp) {
            if ([IO.File]::Exists($path) -and [IO.Path]::GetDirectoryName($path) -eq $out -and [IO.Path]::GetFileName($path) -match '^stage-0[1-6]\.ttpf$') {
                Confirm-RegularPath $path
                Remove-Item -LiteralPath $path
            }
        }
    }
    if ((Get-Digest $live) -ne $before) {throw "Live pack changed during test: $pack"}
    Write-Output "Verified $($group.Count) staged screen(s) in $pack. Live pack unchanged."
}
$report=@($report | Sort-Object Panel)
$report | Export-Csv -LiteralPath (Join-Path $out 'report.csv') -Encoding UTF8
$report | Format-Table Panel,Pack,ID,RMSE,MAE,MaxError,EditsInPack -AutoSize | Out-String
if ($report.Count -ne 6 -or @($report | Where-Object RMSE -gt 16).Count) {throw 'Readback check failed. Inspect the decoded panels and report.csv.'}
Write-Output 'PASS. Six opaque full-resolution panels read back. All source packs unchanged.'
