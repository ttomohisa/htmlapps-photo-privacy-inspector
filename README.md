# Photo Privacy Inspector

[![GitHub Pages](https://github.com/ttomohisa/htmlapps-photo-privacy-inspector/actions/workflows/deploy-pages.yml/badge.svg)](https://github.com/ttomohisa/htmlapps-photo-privacy-inspector/actions/workflows/deploy-pages.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![Single HTML](https://img.shields.io/badge/distribution-single%20HTML-0ea5e9)](https://ttomohisa.github.io/htmlapps-photo-privacy-inspector/)

[日本語版 README](README.ja.md)

A privacy-focused single-HTML app that inspects GPS, capture time, device identifiers, creator fields, editing software, and other hidden photo metadata without uploading your images.

It leaves the original alone and inspects each cleaned copy again before you save it.

![Application screenshot in English](assets/screenshot-en.png)

The **About this app** section at the end of Help lists the version, UTC build time, MIT license and bundled libraries. The desktop footer links to this repository. On phones, tap **Choose photos** or **Choose files**.

## 🚀 Live demo

### [Open Photo Privacy Inspector on GitHub Pages](https://ttomohisa.github.io/htmlapps-photo-privacy-inspector/)

After the initial HTML is loaded, metadata parsing, hashing, cleaning, verification, and ZIP creation run locally on your device. Selected images and GPS coordinates are not sent by the app.

## Photo filters and reports

Click **Needs review** or **With GPS** to filter the photo list. **All photos** restores it. The open photo stays selected until you pick a different one. Batch ZIP and all-photo reports still cover the full loaded set. Find the reports in **More** on the batch bar.

Each photo shows its total tag count. The metadata panel shows how many tags match the current search and **Sensitive only** filter out of that total. If no sensitive tags appear, turn off the filter and clear the search to see all tags.

**Shareable summary** exports counts only: the inspection findings and the latest individual saved-copy checks. Unreadable or unsupported imports and batch-ZIP checks are not included. A failed or cancelled copy check is not counted as verified. The summary includes no filenames, paths, coordinates, timestamps, hashes or raw metadata, and does not certify a photo as safe. **Detailed JSON** still includes original values and can reveal private information. Review it before sharing.

## Embedded AI and provenance records

The app checks supported JPEG, PNG and WebP metadata for AI generation/editing declarations, tool names and generation settings. It also detects C2PA provenance containers, separately from AI records. This is a metadata inspection, not a visual AI detector or cryptographic signature verifier. Records can be changed; their absence does not prove a photo is real.

Cleaning removes supported embedded records from the saved copy and checks the result again. **C2PA signatures, provenance and edit history will be lost.** Removal of invisible pixel watermarks such as SynthID is not guaranteed. Unknown proprietary metadata may remain; the original file is unchanged.

## HEIC photos

The app checks that the container identifies a primary image and its data fits within the file. A header alone or a truncated data block produces an unreadable-file warning and no score. This structural check cannot verify every encoded pixel.

HEIC metadata can be inspected even if the browser cannot decode the pixels. On browsers with native HEIC decoding (such as supported Safari versions), **Convert to JPEG & save** uses the built-in image decoder, re-encodes the displayed main image, and verifies the saved JPEG. No HEVC codec is bundled. The source HEIC stays unchanged. HDR, additional images, transparency and specialized color/depth information are not preserved. Unsupported browsers can inspect metadata but may not preview or convert HEIC. HEIC is excluded from the lossless batch ZIP.

## HDR and multi-image JPEGs

Complete concatenated JPEG images, including MPF/HDR gain-map containers, are inspected image by image. Auxiliary metadata contributes to the findings. For these files, **Save an SDR still image** is the explicit supported cleanup route: it re-encodes the primary image and loses HDR brightness and auxiliary images. The original is unchanged, and the saved single-image output is inspected again. No-recompression cleanup is disabled rather than silently damaging HDR linkage. Bulk ZIP omits these files and lists their names; export them individually after reading the warning. Non-JPEG trailers and damaged auxiliary images remain unsupported.

## Features

- Inspect GPS, timestamps, camera/phone model, serial IDs, creator/owner, software, comments, unique IDs, and thumbnails
- Plain-language “What this photo can reveal” summary
- 0–100 exposure score and pre-share checklist
- Offline coordinate visualization with no map-tile requests
- Lossless Privacy Clean for JPEG / PNG / WebP
- Canvas-based Deep Clean fallback
- Optional **Choose files** input alongside photo selection; filenames are used exactly as supplied by the device/provider, without guessing the original name.
- Automatic post-clean re-inspection with Before → After verification
- Explicit original-image labels and a per-photo notice after a cleaned copy is verified; the main view keeps the original findings and does not claim a download has occurred.
- Batch analysis and risk triage
- Batch Privacy Clean to ZIP
- Per-photo and batch JSON privacy reports
- Local SHA-256 fingerprinting
- Metadata inspection for JPEG / PNG / WebP / TIFF / HEIC / AVIF / GIF
- Japanese / English UI
- Responsive mobile-first layout

## Quick start

Run `build-standalone.bat` on Windows. The first build downloads the exact dependency versions pinned in `dependencies.json`; later builds reuse the package cache. The generated `dist/index.html` can be opened directly with `file://` and needs no local server, Python, or Node.js.

## Cleaning modes

After verification, **Save image** starts the download. The button then reads **Download started** and is disabled for that filename. You can still save the verification JSON or enter another filename to download the image again.

**Privacy Clean** edits JPEG/PNG/WebP container metadata without recompressing the encoded image payload. Common EXIF, GPS, XMP, IPTC, text, and comment metadata is removed while color-management data is preserved where possible. JPEG and WebP retain only a newly generated minimal EXIF Orientation tag when needed; viewer support for orientation varies. PNG eXIf is removed entirely, including orientation. The output is always parsed again to report any remaining sensitive fields.

**Deep Clean** redraws the image through Canvas and exports a fresh image. This is more aggressive but can recompress JPEG/WebP data and depends on browser decoding support.

## Privacy and runtime network protection

The generated HTML contains a Content Security Policy with `connect-src 'none'`. ExifReader and fflate are embedded at build time, with no runtime CDN. GPS visualization is an offline coordinate grid rather than an external map.

## Dependencies

| Library | Version | License | Purpose |
| --- | ---: | --- | --- |
| ExifReader | 4.41.3 | MPL-2.0 | EXIF / GPS / IPTC / XMP / ICC parsing |
| fflate | 0.8.3 | MIT | ZIP creation for batch cleaned files |

See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

## Verification during development

With Node.js 20 or newer available, run `scripts/check-repository.ps1` to build both HTML artifacts and check metadata safety and photo lifecycle behavior against the source, readable release and restored self-extract payload. To repeat the source tests after the build populates the pinned dependency cache, run `node --test scripts/test-metadata-failures.cjs scripts/test-photo-lifecycle.cjs scripts/test-photo-clean.cjs` with Node.js 20 or newer for metadata-failure, lifecycle and lossless-clean regressions. Node.js is only needed for these development tests.

## Limitations

Metadata removal cannot hide information visible in the pixels themselves, such as faces, addresses, signs, plates, or recognizable locations. Lossless cleaning is limited to JPEG/PNG/WebP. Deep Clean depends on browser decoding support. Proprietary metadata may not always be recognized, which is why post-clean verification is part of the workflow.

If metadata parsing fails, the photo receives no score and is excluded from counts and reports. Its name stays in the warning as you add photos. **Dismiss warning** clears only these names, even if no photo could be opened. **Clear all** also clears the photos and results. If post-clean parsing fails, saving the unverified copy is blocked. ZIP creation omits failed outputs and lists the affected files.

## GitHub Releases

After a new `app.config.json` version is merged into `main`, the GitHub Pages workflow builds and validates the standalone HTML, then deploys the site. **Only after successful deployment**, it creates the `vX.Y.Z` tag and GitHub Release automatically. Each release includes the standalone HTML, self-extracting HTML, distribution ZIP (documentation, manifests, license and notices), and `SHA256SUMS.txt`. An existing tag or release is never overwritten. The release job uses GitHub Actions `contents: write` permission; any publishing failure is reported by the workflow.

## License

Copyright © 2026 ttomohisa

Licensed under the [MIT License](LICENSE).

## Removing photos and cancelling work

Choose **More → Remove this photo** to remove only the selected photo and its analysis. The in-app confirmation names the photo. Cancel or Esc leaves it unchanged; confirmation selects the next photo, or the previous one if it was last. Original files are never modified.

Confirmed removal and **Clear All** cancel pending imports, cleaning and ZIP creation, discard temporary verification results, reset progress and release discarded previews. An interrupted batch never downloads a partial ZIP. Remaining photos keep their analyses and can still be cleaned or reported. Closing the cleaning dialog also cancels its pending verification.

### Independent pixel verification

The synthetic fixtures cover WebP orientations 1–8, lossless alpha, animation and a retained sRGB color profile, plus JPEG/PNG controls. The Node tests use the pinned ExifReader and compare encoded payloads. Node has no DOMParser, so EXIF is parsed normally while XMP removal is checked structurally by chunk absence. The sRGB fixture explicitly preserves its current ICC-derived warnings; it is not treated as a metadata-free output. For an independent decoder check, install Pillow in your development environment, run `PHOTO_CLEAN_OUTPUT_DIR=./test-output node --test scripts/test-photo-clean.cjs` (PowerShell: `$env:PHOTO_CLEAN_OUTPUT_DIR="./test-output"` before the Node command), then `python scripts/verify-photo-pixels.py ./test-output`. This checks orientation-aware dimensions and every decoded RGBA pixel, including every animation frame. These checks complement actual browser download/reopen QA; they do not claim that all viewers honor WebP orientation.

Help keeps the background page still while open. Narrow headers retain the language switch and Help. About this app displays the current version.

## Version and licensing

In Help, open **About this app** for the version, UTC build time, full app license and source address. This works even in a saved HTML file with no connection. **Copy version info** copies only public build details. Input and filenames stay out of the clipboard. Review the separate credits and licenses for bundled software or assets.

## v1.1.2

Photo import now uses the visible picker for keyboard input. Tab skips invisible controls. Enter or Space opens the picker once.

## v1.1.3

Use a native button for photo selection. Keyboard and pointer activation open one file chooser. Dropping and pasting images remain available.

After building, run `node scripts/verify-ux.cjs` with Playwright available to check these interactions in Japanese and English.

## v1.1.4

The photo list now has a name for assistive technology.
