# Taco Bell back print

This local patch restores the original purple “Life is Better with the Bell” graphic to both employee models in VODKA 1.0.2.1. The black and red polo variants share the same graphic. The patch removes the ink overrides on their four back layers and keeps the chest, hat and fabric settings. The back print can then use the colors stored in the art. The original purple placement is about ten pixels lower on the 1024-pixel sheet than the white copy.

The installer uses ViceLine Studio's texture reader and its current installation record. It restores only slot 2-631, including all nine mip levels. The ink change fits the existing compressed page in data.rpf. No scripts run during gameplay.

## Use

Leave this folder under the game directory. Close ViceLine Studio and the game before applying or reversing the patch. In PowerShell, run one command from this folder.

- `.\BackPrint.ps1 Status` checks the active texture, palette page and ViceLine record.
- `.\BackPrint.ps1 Install` applies the purple artwork and enables full color.
- `.\BackPrint.ps1 Restore` returns to the previous white print and Taco Bomb inks. Use this before reverting older Taco Bell packs that expect the previous ink page.

The installer adds a wardrobe history entry and saves the previous game files at the locations recorded in each backup folder's plan.json. Keep the backups. ViceLine's own wardrobe undo handles the print only. Use Restore above to undo both pieces together. A later edit to the same print or compressed palette page stops the installer to protect that work.

After installation, start a new game session and look at the backs of newly loaded staff. A completed update reports Original and Artwork.zlib. In-game lighting can affect the apparent color.
