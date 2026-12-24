# Taco Bell night lighting

These settings affect only the wall and pole signs. The patch keeps the daytime colors, model geometry, drive-thru, canopy lights, local lamps and global graphics settings intact.

The three main sign materials with an emissive multiplier of 500 now use 3.8, matching the existing distant TW5 sign. Their other distance versions use the same multiplier. The separate NB overlay intensities are 1 for the bell and 1.5 for text. The LO pole has a supplemental text overlay at 0.5.

## Undo or reinstall

Close VODKA and the editor. Run Restore.cmd to bring back the earlier lighting, or Install.cmd to reapply the dimmer version. Keep the Model and Original folders, Sign.ps1 and Ranges.json together. The installer verifies the data before writing. A changed archive may cause it to stop.

The patch uses separate archive regions from TacoBell-Sign and TacoBell-DriveThru. Restore this lighting patch before removing the custom signs if you want the previous lighting back as well.

## Checks

Verified.json lists the eight re-extracted models and the brightness values checked on disk. All eight models extracted without warnings. The installer was tested for installation, repeated installation and restoration on a temporary file. The live results were verified by reading the installed resources back from levels.rpf. The final appearance under in-game exposure and HDR still needs a visual check.
