# Single-use helper. No service, scheduled task or startup entry.
param([Parameter(Mandatory)][int]$EditorId)
$ErrorActionPreference='Stop'
$report=Join-Path $PSScriptRoot "install-$EditorId.txt"
$log=[IO.StreamWriter]::new([IO.File]::Open($report,'CreateNew','Write','Read'))
$log.AutoFlush=$true
try {
    $installer=Join-Path $PSScriptRoot 'BackPrint.ps1'
    $app=Get-Process -Id $EditorId -ErrorAction SilentlyContinue
    if($app){
        if($app.Path -ne 'D:\ViceLine Studio\ViceLine Studio.exe'){throw 'Editor session changed.'}
        $log.WriteLine('Waiting for ViceLine Studio to close normally.')
        $app.WaitForExit()
    }
    foreach($game in (Get-Process -Name 'vodka','game_scarlett_master' -ErrorAction SilentlyContinue)){
        $log.WriteLine('Waiting for the game to close normally.')
        $game.WaitForExit()
    }
    if((Get-FileHash -LiteralPath $installer).Hash -ne '551A26883D5EA9168EDD3576A562FA3251492AFFAAAF5103B91DDD84A4780E3F'){
        throw 'The verified installer changed.'
    }
    $log.WriteLine('Checking current game and ViceLine files.')
    & $installer Install | ForEach-Object {$log.WriteLine($_)}
    & $installer Status | ForEach-Object {$log.WriteLine($_)}
    $log.WriteLine('Completed.')
} catch {
    $log.WriteLine("Stopped. $($_.Exception.Message)")
    throw
} finally {
    $log.Dispose()
}
