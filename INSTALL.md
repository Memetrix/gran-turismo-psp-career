# Install Gran Turismo PSP Career

You need your own unmodified Gran Turismo PSP ISO: the USA version 1.00 or 2.00, the European version 2.00, or the Russian-localized European version 1.01. The patch does not include the game.

The patches are on the [release page](https://github.com/Memetrix/gran-turismo-psp-career/releases/tag/v1.2) (see [Supported ISOs](#supported-isos)).

For a USA ISO take `Gran-Turismo-PSP-Career-v1.2.xdelta`. It works with all three known USA dumps of the game.

For a European ISO (UCES01245) take `Gran-Turismo-PSP-Career-v1.2-Europe.xdelta`. The career is translated into the disc's eight languages: English, French, German, Italian, Spanish, Dutch, Portuguese and Russian.

For the Russian-localized European ISO (UCES01245 v1.01) take `Gran-Turismo-PSP-Career-v1.2-Russian.xdelta`. It preserves the disc's Russian localization.

## Install in your browser

1. Open the [browser installer](https://memetrix.github.io/gran-turismo-psp-career/) and choose your original ISO: USA, Europe or Russian-localized Europe, or the ISO you made with Career 1.1 or 1.1.1 to update it. The installer picks the patch for your file.
2. Keep the page open while it checks the ISO, downloads the patch and applies it. Your ISO stays on your device and the original file is not changed.
3. Click **Save patched ISO**. Open the saved file in PPSSPP or copy it to your PSP's `ISO` folder.

If your browser cannot finish, use one of the manual methods below.

## Windows and macOS (Delta Patcher)

1. Download the `.xdelta` for your region, plus the free [Delta Patcher](https://deltapatcher.net/) for Windows or macOS.
2. Make a copy of your original ISO. In Delta Patcher, choose the copy under **Original file**.
3. Choose the downloaded `.xdelta` under **XDelta patch** and click **Apply patch**. Delta Patcher changes the selected ISO copy. When it reports success, copy that ISO to your PSP's `ISO` folder or open it in PPSSPP.

These are screenshots from an actual installation; your file paths will differ.

![Original ISO and the career patch selected in Delta Patcher](screenshots/delta-patcher-ready.jpg)

![Delta Patcher confirming the patch was applied](screenshots/delta-patcher-success.jpg)

If Delta Patcher reports a checksum error, the patch does not match your ISO: a modified ISO, the other region's patch or the patch for another version fails. Keep checksum validation on. The finished USA ISO has SHA-256 `defe5669b210300a40e3c8df888c83df8d7a176d3ec1c2527e96f2f36da749c6` with every supported source. The finished European ISO has SHA-256 `d93a39e0ecfc3218a3bf903fd8c5bde990d52a74c2c2943f1226448f331f32d5`. The finished Russian-localized ISO has SHA-256 `2db1c81957de1ad20ff84c26205764a9b6260f18fece202c61aac61d3f96b759`.

## Android (UniPatcher)

1. Install UniPatcher 0.17 or newer (0.17.3 on 32-bit phones).
2. Put your unmodified ISO on the phone as a plain `.iso`. In PPSSPP, long-press the game, open **Game info** and note the **CRC**. It must be one of the CRCs in the table below.
3. Keep at least 3.5 GB free on internal storage besides the ISO and the patch.
4. In UniPatcher choose **Apply patch**: patch = `Gran-Turismo-PSP-Career-v1.2.xdelta` for a USA ISO, `Gran-Turismo-PSP-Career-v1.2-Europe.xdelta` for a European ISO or `Gran-Turismo-PSP-Career-v1.2-Russian.xdelta` for the Russian-localized European ISO, ROM = your ISO, output = a normal folder PPSSPP can see (Download, Documents or your PSP games folder), not `Android/data`.
5. Leave **Ignore checksum** off and keep the app open for several minutes until it finishes.
6. "ROM is not compatible" means your ISO is not one of the supported originals, or the patch is for another disc. "Not enough space" means you need to free space and retry.
7. Check the result in PPSSPP **Game info**: the CRC must be `5C3DC3FA` for the USA version, `8B6C0FA2` for the European version or `521F8022` for the Russian-localized European version.

## Supported ISOs

| You have | CRC32 | Patch |
| --- | --- | --- |
| USA UMD v2.00 | `1EADB6B4` | `Gran-Turismo-PSP-Career-v1.2.xdelta` |
| USA UMD v1.00 | `9613AC93` | `Gran-Turismo-PSP-Career-v1.2.xdelta` |
| USA v2.00 image | `71DCC467` | `Gran-Turismo-PSP-Career-v1.2.xdelta` |
| Europe UMD v2.00 (UCES01245) | `DA79C7C1` | `Gran-Turismo-PSP-Career-v1.2-Europe.xdelta` |
| Russian-localized Europe v1.01 (UCES01245) | `14F55B46` | `Gran-Turismo-PSP-Career-v1.2-Russian.xdelta` |
| Career 1.1 ISO (USA) | `A034807E` | `Gran-Turismo-PSP-Career-v1.1-to-v1.2.xdelta` |
| Career 1.1.1 ISO (USA) | `709DCC77` | `Gran-Turismo-PSP-Career-v1.1.1-to-v1.2.xdelta` |
| Career 1.1.1 ISO (Europe) | `DE8DDC32` | `Gran-Turismo-PSP-Career-EU-v1.1.1-to-v1.2.xdelta` |

The USA patch turns each of the three USA ISOs into the same ISO.

| File | Size | CRC32 | SHA-256 |
| --- | --- | --- | --- |
| Gran-Turismo-PSP-Career-v1.2.xdelta | 52,973,499 bytes | `27C9970B` | `8125d94aaf60d65272575599775f4178e5c17d3c75513d4e91860d79641e8cc6` |
| Gran-Turismo-PSP-Career-v1.2-Europe.xdelta | 48,948,506 bytes | `14FE6556` | `db4597dfa58de3cc63729f12998f1dcf972f1ee33b32f37e78d4ba3396cd2084` |
| Gran-Turismo-PSP-Career-v1.2-Russian.xdelta | 51,279,697 bytes | `9125C151` | `2df90e6c3d8cad70906c049066f3c2182c3d704eac08b6f7ac6e39d5acc6a21c` |
| Gran-Turismo-PSP-Career-v1.1-to-v1.2.xdelta | 36,554,112 bytes | `CE4D5EF8` | `f897129b77d297c23ce532da4c56a168473a493ac8d7ff621c86d18bdad47286` |
| Gran-Turismo-PSP-Career-v1.1.1-to-v1.2.xdelta | 40,260,476 bytes | `9CE95466` | `4fc6814119f0ff03467ed8629edacfca6ee45a32b895d866a0da02e597c189d6` |
| Gran-Turismo-PSP-Career-EU-v1.1.1-to-v1.2.xdelta | 31,403,427 bytes | `5D1FFB3A` | `af211b5b1507c1c8f05cbf12d70c0c01ffb30ca5327d7339353ce27207a80fae` |
| Patched ISO (USA) | 1,152,876,544 bytes | `5C3DC3FA` | `defe5669b210300a40e3c8df888c83df8d7a176d3ec1c2527e96f2f36da749c6` |
| Patched ISO (Europe) | 1,237,614,592 bytes | `8B6C0FA2` | `d93a39e0ecfc3218a3bf903fd8c5bde990d52a74c2c2943f1226448f331f32d5` |
| Patched ISO (Russian-localized Europe) | 1,148,846,080 bytes | `521F8022` | `2db1c81957de1ad20ff84c26205764a9b6260f18fece202c61aac61d3f96b759` |
| GT-Career-Save-Converter-1.2.zip | 303,263 bytes | `8CD24342` | `7df72dfcc4cbbdd433b9efd8c245e58efe215624f98415d2ba5bdeac71bad93e` |

## Updating and saves

You can update the ISO you made with Career 1.1 or 1.1.1. In the [browser installer](https://memetrix.github.io/gran-turismo-psp-career/) choose that ISO instead of the original. With Delta Patcher or UniPatcher, take the update patch for your version from the table above. It must be the unmodified file the older patch produced.

Career 1.0.0 stored the game data differently, so its ISO cannot be updated with a small patch. Install 1.2 from your original ISO.

Back up your savedata first.

The career uses its own save: `UCUS98632-CAREER` on the USA version, `UCES01245-CAREER` on the European and Russian-localized European versions. On first launch it can copy your garage and credits from the stock save (`UCUS98632-GAMEDAT` or `UCES01245-GAMEDAT`) without overwriting it. Career saves from 1.1 and 1.1.1 continue in 1.2.

The career remembers paid setups for up to **128 car model/colour combinations** at once.

### Moving your save between the USA and European versions

**From USA to Europe you usually need nothing.** Start the European version while it has no career save of its own. It finds your USA career save, tells you it has copied it, and saves to its own slot from then on. Your USA save is not changed.

**Use GT Career Save Converter** (a small PSP app, attached to the release) when you want to:
- take a save from the European version back to the USA version;
- replace a career you have already started in the other version;
- take a save of the original game, without the mod, to the other version.

How to use it: unzip `GT-Career-Save-Converter-1.2.zip`, copy the `GTCSAVE` folder to `PSP/GAME` on the Memory Stick and run it from the Game menu. It asks before it replaces a save. The replaced save is kept in the `BACKUP` folder inside `GTCSAVE`, so move that folder out before you delete the app.

**You converted a save of the original game, but your cars and credits are not in the career?** The career reads that save only when it starts for the first time. If you have already started a career in that version, delete the career save in the PSP menu (Game, Saved Data Utility) and start the game again: your cars and credits come over and the career begins at day 1. Do this only if you don't need the career you started.

### FAQ

**I chose 8 cars but I race 4 (or the Extended Grid row is greyed).**
Eight cars need the extra memory of a PSP-2000 or later. The PSP-1000 races four, and Città di Aria races four on every console.
- PPSSPP: Settings → System → PSP settings → PSP model must be PSP-2000/3000. Restart the game after changing it.
- PSP on custom firmware: on its first start the game asks ARK for the extra memory and tells you to restart. If the row stays greyed, open the CFW settings, change High Memory from Auto to Forced and start the game again.

**PS Vita / Adrenaline freezes, or the second eight-car race does not load.**
A player traced this to the "Suspend threads" option of Adrenaline Bubble Booter (Booter tab): turn it off. Plain Adrenaline has no such option.

**The game runs slowly with eight cars on my PSP.**
Choose 5 or 6 cars in Options → Extended Grid, or set the CPU clock above 333 MHz in your custom firmware settings.

## Questions

- **PS Vita (Adrenaline):** players reported that 1.0 runs with UMD Mode **Inferno**, Force High Memory **Stable** and CPU 333/166. M33 could stop at a black screen after the intro. These reports are from 1.0.
- **CHD:** extract it to an ISO before patching.
- **UMD disc:** dump your own disc to an ISO, then patch that ISO.
- **USA v1.00:** no v2.00 update is needed; the same patch supports both versions.
- **Language:** the USA version is in English. The European version has the career in the disc's eight languages. The Russian-localized European version keeps the disc's Russian text.
- **Check the result:** choose the finished ISO on the [patch page](https://memetrix.github.io/gran-turismo-psp-career/), or check PPSSPP **Game info**. Its CRC must be `5C3DC3FA` (USA), `8B6C0FA2` (Europe) or `521F8022` (Russian-localized Europe).

[Report a problem](https://github.com/Memetrix/gran-turismo-psp-career/issues) with the console model or PPSSPP version, event and round, and what happened.
