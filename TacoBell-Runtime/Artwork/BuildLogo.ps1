$ErrorActionPreference='Stop'
Add-Type -AssemblyName WindowsBase,PresentationCore
[xml]$svg=Get-Content -LiteralPath "$PSScriptRoot\Taco_Bell_2023.svg" -Raw
$bell=[Windows.Media.Geometry]::Parse($svg.svg.path[0].d)
function New-VectorBell([int]$size,[bool]$icon){
    $drawing=[Windows.Media.DrawingVisual]::new()
    $ctx=$drawing.RenderOpen()
    $white=[Windows.Media.Brushes]::White
    $paint=[Windows.Media.LinearGradientBrush]::new([Windows.Media.Color]::FromRgb(255,204,119),[Windows.Media.Color]::FromRgb(235,60,208),90.0)
    $paint.GradientStops.Insert(1,[Windows.Media.GradientStop]::new([Windows.Media.Color]::FromRgb(255,106,144),0.56))
    $ctx.PushTransform([Windows.Media.ScaleTransform]::new($size/256.0,$size/256.0))
    if($icon){
        $base=[Windows.Media.LinearGradientBrush]::new([Windows.Media.Color]::FromRgb(255,72,154),[Windows.Media.Color]::FromRgb(71,16,174),70.0)
        $ctx.DrawRoundedRectangle($base,$null,[Windows.Rect]::new(0,0,256,256),56,56)
        $ctx.PushTransform([Windows.Media.TranslateTransform]::new(32,38))
        $ctx.PushTransform([Windows.Media.ScaleTransform]::new(.795,.795))
        $ctx.DrawGeometry($white,$null,$bell)
    }else{
        $ctx.PushTransform([Windows.Media.TranslateTransform]::new(6,17))
        $ctx.DrawGeometry($paint,$null,$bell)
    }
    $ctx.Close()
    $bitmap=[Windows.Media.Imaging.RenderTargetBitmap]::new($size,$size,96,96,[Windows.Media.PixelFormats]::Pbgra32)
    $bitmap.Render($drawing)
    $png=[Windows.Media.Imaging.PngBitmapEncoder]::new()
    $png.Frames.Add([Windows.Media.Imaging.BitmapFrame]::Create($bitmap))
    $stream=[IO.MemoryStream]::new()
    $png.Save($stream)
    return ,$stream.ToArray()
}
[IO.File]::WriteAllBytes("$PSScriptRoot\Bell.png",(New-VectorBell 384 $false))
$sizes=@(16,24,32,48,64,128,256)
$blocks=@{}
$output=[IO.BinaryWriter]::new([IO.File]::Create("$PSScriptRoot\Bell.ico"))
try{
    $output.Write([uint16]0);$output.Write([uint16]1);$output.Write([uint16]$sizes.Count)
    $offset=6+$sizes.Count*16
    foreach($size in $sizes){
        $block=New-VectorBell $size $true
        $blocks[$size]=$block
        $output.Write([byte]($size%256));$output.Write([byte]($size%256));$output.Write([uint16]0)
        $output.Write([uint16]1);$output.Write([uint16]32);$output.Write([int]$block.Length);$output.Write([int]$offset)
        $offset+=$block.Length
    }
    foreach($size in $sizes){$output.Write([byte[]]$blocks[$size])}
}finally{$output.Dispose()}
