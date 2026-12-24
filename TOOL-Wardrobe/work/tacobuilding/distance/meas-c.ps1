Add-Type -AssemblyName System.Drawing
foreach($id in @(4106,11399,17639,11095,12626,16225,373)){
 $p="stage-c/$id.png"
 if(-not(Test-Path -LiteralPath $p)){$p="../uvcheck/$id.png"}
 $b=[Drawing.Bitmap]::new((Resolve-Path $p).Path)
 $rect=[Drawing.Rectangle]::new(0,0,$b.Width,$b.Height)
 $s=$b.LockBits($rect,[Drawing.Imaging.ImageLockMode]::ReadOnly,[Drawing.Imaging.PixelFormat]::Format32bppArgb)
 $data=[byte[]]::new($s.Stride*$b.Height)
 [Runtime.InteropServices.Marshal]::Copy($s.Scan0,$data,0,$data.Length)
 $b.UnlockBits($s);$b.Dispose()
 [IO.File]::WriteAllBytes((Join-Path (Get-Location) "stage-c/$id.bgra"),$data)
}



