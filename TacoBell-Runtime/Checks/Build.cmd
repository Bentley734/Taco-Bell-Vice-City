@echo off
setlocal
pushd "%~dp0" || exit /b 1
if not exist build mkdir build
set "TEMP=%CD%\build"
set "TMP=%TEMP%"
call "%ProgramFiles(x86)%\Microsoft Visual Studio\18\BuildTools\VC\Auxiliary\Build\vcvars64.bat" >nul || exit /b 1
set "SRC=%CD%\..\..\LMB-Mod-Migration\CardLoot-flicker\VISE-0.9.9\plugins\vise-textures\src"
cl /nologo /W4 /WX /permissive- /std:c++20 /utf-8 /EHsc /O2 /MT /DNOMINMAX /I"%SRC%" /Fo:build\ CheckTextures.cpp "%SRC%\dgtex.cpp" "%SRC%\planner.cpp" "%SRC%\pool_io.cpp" /Fe:CheckTextures.exe || exit /b 1
popd
