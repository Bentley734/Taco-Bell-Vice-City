# Rebuild Taco Bell Standalone 2.0

## Installer

Use Windows x64 with .NET Framework 4.8 and Python 3.10 or later. The original [v2.0.0 release](https://github.com/Bentley734/Taco-Bell-Vice-City/releases/tag/v2.0.0) contains the compiled mod payload and artwork. Keep access to that release. A game installation is unnecessary for this build.

From PowerShell in this checkout, download the original EXE as a build input, verify it and compile the C# installer.

```powershell
Set-Location TacoBell-Runtime
Invoke-WebRequest -Uri 'https://github.com/Bentley734/Taco-Bell-Vice-City/releases/download/v2.0.0/Taco-Bell-Standalone-2.0.exe' -OutFile 'Taco-Bell-Standalone-2.0.exe'
python restore_resources.py Taco-Bell-Standalone-2.0.exe
if ($LASTEXITCODE) { throw 'Resource verification failed' }
.\build.cmd
if ($LASTEXITCODE) { throw 'Build failed' }
```

You can use an existing copy of the original EXE instead. The restore utility reads the file as bytes, checks its SHA-256 against the release, verifies the artwork and payload, compares the model catalog to the source manifest, and reconstructs the icon from its native frames. It leaves modified resources alone and stops on a mismatch. Use `--check` to verify without creating files.

The result is `Release\Taco Bell Standalone 2.0.exe`. Compiler metadata can change the file hash. The installer checks the payload against Digest.cs. Never run the installer on a live installation for a build test. Keep your original uninstall backup.

## Authoring archive

The legacy scripts preserve the work used to make the release. They expect an isolated developer workspace with copies of the relevant local inputs. They are separate from the installer build above. Some historical install and restore scripts change game files. Their file hashes and placement assumptions are specific to the original version and installation.

- `TacoBell-Runtime` contains the installer, transaction engine, build scripts, texture and model planners, offline tests and [geometry audit](TacoBell-Runtime/GeometryBuild/README.md).
- `TacoBell-Sign`, `TacoBell-DriveThru`, `TacoBell-Night`, `TacoBell-Booths` and `TacoBell-BackPrint` contain individual model builders and validation steps.
- `TOOL-Wardrobe` contains the legacy manifests, uniform and cap tools, sign, menu and interior authoring programs, fountain tint workflow and placement scripts. Historical tools assume these paths sit beside copies of the game archives and an uncompressed original backup. Use Node.js, earcut 2.2.4 in BK-Studio, 7-Zip, Python, .NET, Rust, and the matching local SixNG and TTPF Viewer tools for the relevant stages. The texture planner checker separately uses VISE 0.9.9. The older BackPrint tests expect the original ViceLine Studio working layout.

**Keep the original design workspace.** Regenerating the mod payload from individual art layers also needs the prior model edits, original fixtures, private artwork, original sign SVG, game exports, texture sheets and historical versions. They are excluded from this source archive. The packaged 2.0 resources are sufficient to rebuild and modify the installer, but cannot recreate all intermediate designer files.
