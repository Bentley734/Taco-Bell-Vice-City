$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
[Windows.Forms.Application]::EnableVisualStyles()
$base=Split-Path -Parent $PSScriptRoot
$assembly=[Reflection.Assembly]::Load([IO.File]::ReadAllBytes((Join-Path $base 'Release\Taco Bell Standalone 2.0.exe')))
$ui=$assembly.GetType('InstallerWindow')
$art=$assembly.GetManifestResourceStream('crew.jpeg')
$sha=[Security.Cryptography.SHA256]::Create()
if ([BitConverter]::ToString($sha.ComputeHash($art)).Replace('-','') -ne '4B72086C4AC5FA72ECEAAABD6C019DA0617427D0CBD5ABFC3C91254AC84CFE19') {throw 'Embedded artwork mismatch'}
$art.Dispose()
$sha.Dispose()
foreach($size in @(100,82,150)){
$flags=[Reflection.BindingFlags]'Instance,NonPublic'
$w=[Activator]::CreateInstance($ui,$flags,$null,[object[]]@('D:\Games\Americas',[single]($size/100)),$null)
try{
 $w.Opacity=0; $w.ShowInTaskbar=$false; $w.Show(); [Windows.Forms.Application]::DoEvents()
 $w.PerformLayout()
 $bmp=[Drawing.Bitmap]::new($w.Width,$w.Height)
 $w.DrawToBitmap($bmp,[Drawing.Rectangle]::new(0,0,$bmp.Width,$bmp.Height))
 $bmp.Save((Join-Path $PSScriptRoot "Preview$size.png"),[Drawing.Imaging.ImageFormat]::Png)
 $bmp.Dispose()
}finally{$w.Dispose()}
}

