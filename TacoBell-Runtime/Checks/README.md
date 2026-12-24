# Texture planner check

Run this offline Windows x64 utility from PowerShell. Give it the folder that contains the game's `data\ttdb` directory and the specific folder containing the Taco Bell replacements.

```powershell
.\CheckTextures.exe $GameRoot $TextureFolder
.\CheckTextures.exe $GameRoot $TextureFolder --baseline
```

Both modes only read files and write results to the console. The second mode reads the original ViceLine pool backups from `D:\ViceLine Studio\Data` by default. To select another copy of those backups, append the path of the ViceLine Data folder after `--baseline`. No game or plugin is started.

The checker links the unmodified VISE 0.9.9 parser, pool reader and planner. It requires exactly 47 unique replacement files and verifies each pool key, record, tiled mip size, planned payload, inserted chunk address and end marker. It also verifies that records outside the intended replacements stay unchanged. It allows a reported change between BC7 linear and sRGB for decoration sheets only. A pass returns exit code 0. Invalid inputs return 1 and incorrect usage returns 2.

The check confirms how VISE plans the supplied bytes against the chosen pools. It does not identify the artwork, inspect live rendering or test the launcher's game folder discovery. Use the pack's file hashes to detect changes to the artwork.

Run `Build.cmd` to rebuild with the local Visual Studio 18 Build Tools installation and VISE source tree under `LMB-Mod-Migration\CardLoot-flicker\VISE-0.9.9`. The executable uses the static MSVC runtime. The [VISE license](../../LMB-Mod-Migration/CardLoot-flicker/VISE-0.9.9/LICENSE) accompanies the source.
