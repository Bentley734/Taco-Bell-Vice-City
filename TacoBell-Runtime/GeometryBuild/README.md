# Taco Bell model audit

The [audit](archive-audit.json) covers all **53 distinct archive regions** in the combined model manifest for local build 1.0.2.1. Its 30 resources occupy 16,262,960 bytes of affected compressed streams. On this installation the archived streams already match the final edits. Removing a runtime texture pack alone would leave those pre-existing model changes in place.

| Archive | Regions | What changes |
| --- | ---: | --- |
| `levels.rpf` | 48 | Storefronts, drive-through and road signs, distant models, windows, lights, booths, interior, 24/7 fountain tint |
| `packs.rpf` | 3 | Two employee outfits and caps |
| `data.rpf` | 2 | Ink selections, including the purple back print |

The four matching high-detail buildings have independently verified purple light counts.

| Asset name | Model ID in levels.rpf | Light set ID | Purple lights |
| --- | --- | --- | ---: |
| `fh_shl_05_fastfood` | `479cd3010` | `4ab5ba010` | 12 |
| `lo_int1_02_lo_int1_fastfood_shell` | `4ef7bf010` | `4f7670010` | 18 |
| `tw5_11_ffood_01` | `5aef38010` | `5b4f96010` | 3 |
| `nb_lel_01_ffood_01` | `69f4c5010` | `6c6ccc010` | 12 |

The audit records each resource ID and stream index alongside its hashes and prior update sequence. For distant drawables stored in a dictionary, the exporter's label can be the first of several building or scenery names. A file named for that first member alone cannot establish a reliable replacement for the full dictionary. Some lighting and wardrobe data are separate resources as well.

## Recheck locally

Run `python -B check_models.py` from this folder using the existing project layout. It checks the current installation against the **final** model state using the saved local editor indexes and project manifests. It opens the game archives read-only and writes only the audit report. Running it on a stock installation will fail the final-state checks.

The audit verified the original and final SHA-256 hashes in [the combined manifest](../ModelBuild/models.json) against the edit history. It checked decompressed sizes and all known edits to wall signs, drive-through signs, night brightness and booths. Ten complete sign models and four complete booth models matched their earlier verified extractions. No game was launched.
