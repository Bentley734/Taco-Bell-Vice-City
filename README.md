# Taco Bell • Vice City

Turn four Taco Bomb restaurants in **Grand Theft Auto VI** into Taco Bell locations. The standalone installer applies 47 textures, custom 3D models, lighting and staff uniforms together. It runs offline and needs no mod loader.

**[Download the Windows x64 installer](https://github.com/Bentley734/Taco-Bell-Vice-City/releases/download/v2.0.0/Taco-Bell-Standalone-2.0.exe)** · [ZIP with instructions](https://github.com/Bentley734/Taco-Bell-Vice-City/releases/download/v2.0.0/Taco-Bell-Standalone-2.0.zip) · [All releases](https://github.com/Bentley734/Taco-Bell-Vice-City/releases)

![Installer preview showing the Taco Bell storefront, neon sign, and install and uninstall controls](installer-preview.png)

## Before you install

- Use **game build 1.0.2.1** on **64-bit Windows** with **.NET Framework 4.8**.
- Allow **24 GiB of free space on the game drive** for temporary files.
- Close the game, VODKA or LARP, and any game file editors.

**This installer modifies game files directly.** It saves and verifies the affected data before writing changes. Keep the `TacoBell-Backups-v2` folder in your game directory. These backups cover only the parts this mod changes.

## Install

1. Download the **EXE** above, or extract the **ZIP** for the same installer and a plain-text guide. You only need one download. The installer is unsigned. [SHA-256 checksums](https://github.com/Bentley734/Taco-Bell-Vice-City/releases/download/v2.0.0/SHA256SUMS.txt) are available for both files.
2. Open the installer. Confirm the game folder or choose **Browse**. Select the folder containing `levels.rpf`, `packs.rpf`, `data.rpf` and `data\ttdb`.
3. Choose **Check files** for a read-only scan. If it reports an unknown edit, resolve the conflict with the tool that made the edit before continuing.
4. Select **Install full pack** and let verification finish. Keep the installer open until it finishes writing.
5. Choose **Check files** again. A complete installation shows **47/47 textures** and **53/53 archive regions** updated. Start the game as usual.

Already have the full pack? **Install full pack** creates or verifies the backup without rewriting files that already match.

## Uninstall

Close the game and editors. Open the same installer, select the same game folder and choose **Uninstall**. Wait for verification, then choose **Check files**. You should see **47 original textures** and **53 original archive regions**.

Uninstall restores the original Taco Bomb assets, including any recognized Taco Bell changes from earlier versions. If the installer reports a backup mismatch, keep the backup folder intact and [open an issue](https://github.com/Bentley734/Taco-Bell-Vice-City/issues) with the exact error and game build. Remove personal paths from screenshots.

## Source and rebuild

See [BUILD.md](BUILD.md) to rebuild the installer from source using the verified 2.0 release resources. The repository includes the authoring scripts, manifests and offline checks. Keep private artwork, editor history and uninstall backups separately.

## Notes

- The game reuses some assets. The fountain can also appear at 24/7 stores, and other characters can wear the updated caps.
- Installation and restoration were tested offline on copies of the 19 affected texture files and 53 archive regions. The preview above shows the installer.

This is an unofficial fan mod. It is unaffiliated with Rockstar Games or Taco Bell.
