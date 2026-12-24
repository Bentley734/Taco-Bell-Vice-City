# Taco Bell lobby booths

The seat pads and upholstered backrests in both booth layouts now use a muted plum. The target color is approximately #60446C under neutral lighting. It follows the darker backrest in the reference photo, with a little of the cooler purple from the wall. The original textures, wear, shading, frames, dividers and tabletops remain in place.

![Original beige and updated plum booth models](Comparison.png)

The comparison shows the actual single-booth mesh before and after the update under the same studio lighting. In-game lighting may change the apparent color.

## Restore or reapply

Close the game and ViceLine Studio first. Use **Restore.cmd** to return to beige or **Install.cmd** to reapply plum. Keep **Original**, **Model**, **Booths.ps1** and **Ranges.json** together in this folder. The installer checks the six affected regions of levels.rpf before writing and stops on a conflicting edit. For a read-only check, run `./Booths.ps1 -Action Status` from this folder.

## Checks

The local test archive passed install, repeat install and byte-for-byte restoration. Both high-detail models, their three intermediate levels each and their two distant models were checked after extraction from the installed archive. **Verified.json** records the vertex checks. The two rigid dividers that shared the beige upholstery tint in the long row keep their original color. No texture packs or other mods need to be installed.
