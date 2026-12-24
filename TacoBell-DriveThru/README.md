# Taco Bell drive-thru signs

This update is installed in levels.rpf. The comparison shows the old and new right-arrow meshes with studio lighting. Drive-Thru.glb is an optional model preview with simplified materials. The game uses the native models and shaders.

The four detailed signs keep the original lettering and directions. Three point right and one points left. Six distant versions use simplified geometry, including one 68-triangle sign with a simplified bell. Two distant versions reuse the DRIVE THRU text from the existing texture sheets.

## Restore or reinstall

1. Close VODKA and the editor.
2. Run Restore.cmd here to undo just this update. Keep Original, Model, Sign.ps1 and Ranges.json together.
3. Run Install.cmd here to put it back.

If reverting the storefront as well, restore the drive-thru first, then the storefront in TacoBell-Sign. To reinstall both, install the storefront first. They share several archive regions. The scripts stop if another edit has changed one of those regions.

## Verification

All ten installed models matched the tested extractions in Verified-models.json. The test install, repeat install, and restore ran on a separate temporary archive. The game was not launched for this test.
