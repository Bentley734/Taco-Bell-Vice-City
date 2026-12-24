@echo off
setlocal
pushd "%~dp0" || exit /b 1
if not exist Release mkdir Release
"%SystemRoot%\Microsoft.NET\Framework64\v4.0.30319\csc.exe" /nologo /codepage:65001 /optimize+ /platform:x64 /warnaserror+ /target:winexe /win32icon:Artwork\Bell.ico /win32manifest:app.manifest /r:System.Drawing.dll /r:System.Windows.Forms.dll /r:System.Web.Extensions.dll /r:System.IO.Compression.dll /resource:Artwork\TacoBell-Crew.jpeg,crew.jpeg /resource:Artwork\Bell.png,bell.png /resource:payload.zip,tacobell.zip "/out:Release\Taco Bell Standalone 2.0.exe" Engine.cs Program.cs Window.cs Digest.cs
if errorlevel 1 exit /b 1
popd


