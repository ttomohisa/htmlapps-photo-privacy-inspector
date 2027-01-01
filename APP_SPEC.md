# APP_SPEC.md

## 1. Product identity

- **Name:** Photo Privacy Inspector
- **Purpose:** Reveal privacy-sensitive metadata in photos, explain what it can expose, and create verified share-safe copies locally.
- **Primary users:** Anyone sharing phone/camera photos publicly, especially photos from home, travel, work sites, children, events, or confidential projects.
- **Release artifacts:** `dist/index.html` and `dist/index.self-extract.html`

## 2. Differentiated outcome

The app is not only an EXIF viewer. It converts hidden fields into an exposure score and plain-language privacy findings, offers batch triage, creates clean copies, and re-inspects the result so the user can verify what actually disappeared.

## 3. Core flow

1. Drop one or many photos, or paste an image.
2. Parse EXIF/GPS/IPTC/XMP/ICC/file metadata locally.
3. Prioritize exact location, timestamps, serial IDs, identities, unique IDs, comments, software, device model, and thumbnails.
4. Show an exposure score and pre-share checklist.
5. Optionally create a lossless Privacy Clean copy (JPEG/PNG/WebP) or a Canvas-based Deep Clean copy.
6. Re-scan the cleaned bytes and show before/after verification.
7. Download the clean image, JSON report, batch report, or ZIP of cleaned files.
8. If metadata parsing fails, show an unavailable-analysis error naming the file and do not assign a risk score. Keep failed names across imports and language changes until the user dismisses the warning or chooses Clear all. Only successfully inspected photos contribute to counts and reports.
9. Failed output verification blocks saving. Batch ZIPs omit outputs that cannot be parsed and identify the skipped files. Once a verified image download starts, disable duplicate saves under the same name while keeping the verification result and JSON available. A different filename or a new verification enables saving again.

## 4. Privacy and network

- Photo bytes remain in browser memory.
- No runtime network access, analytics, telemetry, accounts, uploads, or map tiles.
- GPS visualization uses a local coordinate grid only.
- Built artifacts must contain `connect-src 'none'`.

## 5. Cleaning behavior

- JPEG Privacy Clean removes APP1 (EXIF/XMP), APP13 (IPTC/Photoshop), APP12 and COM segments while preserving encoded image scan data and common color/application segments.
- PNG Privacy Clean removes eXIf, tEXt, zTXt, iTXt and tIME chunks.
- JPEG and WebP Privacy Clean retain only a newly generated minimal EXIF Orientation tag (values 2–8) when needed; all original EXIF is discarded. This preserves display orientation in viewers that support it without recompressing pixels. PNG eXIf is removed entirely, including orientation.
- WebP Privacy Clean removes XMP, rebuilds the optional Orientation-only EXIF chunk, and updates both metadata flags while preserving image, color and animation chunks.
- Zero-valued JFIF thumbnail width/height describe absence and are not sensitive tags. Real thumbnail entries and positive dimensions remain classified and reported, including after cleaning.
- Deep Clean redraws the image through Canvas; it can change compression and file bytes.
- Every clean result is parsed again and the remaining sensitive metadata is shown.

## HEIC (native decoder only)

Check the HEIF container before scoring a photo. A file type signature alone is insufficient. Require a primary image item and data ranges within the file. Treat incomplete containers as unavailable even when the metadata reader reports a file type. This check does not decode pixels or require EXIF tags.

HEIC metadata can be inspected even if the browser cannot decode the pixels. On browsers with native HEIC decoding (such as supported Safari versions), **Convert to JPEG & save** uses the built-in image decoder, re-encodes the displayed main image, and verifies the saved JPEG. No HEVC codec is bundled. The source HEIC stays unchanged. HDR, additional images, transparency and specialized color/depth information are not preserved. Unsupported browsers can inspect metadata but may not preview or convert HEIC. HEIC is excluded from the lossless batch ZIP.

## 6. Non-goals

- Face/address/plate detection in visible pixels.
- Forensic authenticity or C2PA verification.
- Metadata editing/writing.
- Cloud backup or sharing.

## 7. UX

- Mobile-first from 320px.
- Light-only UI matching `htmlapps-template`.
- Japanese/English.
- A concise sharing headline, plain drop-panel background, and green SVG exposure icons keep the interface consistent.
- Metadata search and filters stay in normal document flow on mobile so they never cover the first result.
- Photo and batch More menus dismiss on outside click or Escape. Escape restores trigger focus, and only one menu stays open. The sticky batch menu opens above its trigger so both report actions are reachable.
- Localize finding severity, sensitive tag markers and dialog close buttons. The list shows total tag counts. The metadata panel shows the number matching the current search and filter out of that total, and distinguishes no matches from no metadata.
- Batch list, current-photo detail, sticky bulk actions on mobile.
- Destructive clear uses an in-app dialog.

## 8. Photo removal and interrupted work

- “Remove this photo” opens an in-app confirmation naming the selected photo and explaining that the original file is unchanged. Cancel and Esc do not alter photos or ongoing work.
- Confirm removes only that photo and its preview URL. Keep the other photos and their analyses. Select the next photo, or the previous one when removing the last; removing the only photo returns to the empty state.
- Confirmed removal and Clear All invalidate pending imports, clean verification and batch work, reset progress, close obsolete dialogs and discard transient clean results. Old success/error callbacks must not restore photos, results, names, dialogs or downloads, or alter a newer operation.
- Interrupted batches never download a partial ZIP. This differs from ordinary per-file verification failure, which still excludes only failed outputs and reports their names.
- Superseded imports discard and revoke late preview URLs. Repeated single cleans and batches publish only their latest operation; dismissing the clean dialog cancels its pending verification.

## 9. Embedded AI and provenance records

- Inspect supported JPEG, PNG and WebP structures and parsed metadata for AI generation/editing declarations, generation settings and recognized tool records.
- Report C2PA provenance separately: its presence is not evidence of AI generation, and signatures are not cryptographically verified.
- Absence of records does not prove real photography. Do not classify image pixels or make authenticity claims. Unknown formats and damaged records must not be presented as an absence.
- Privacy Clean removes recognized C2PA containers as well as existing EXIF/XMP/text metadata without recompressing image payloads. Reinspect both individual and batch output and block unverified saving.
- Explain before cleaning that C2PA signatures, provenance and edit history are lost. Pixel-based invisible watermarks (including SynthID) are not guaranteed to be removed. Original files remain unchanged.
- Include before/after record findings in JSON reports. The module is inlined at build time; the release remains one HTML file with no network connections.

## 10. Multi-image JPEG compatibility and explicit SDR export

- Walk bounded, complete concatenated JPEG images (including MPF/HDR gain-map containers) and parse each image sequentially. Include auxiliary metadata in risk findings and clearly label its source image. Non-JPEG trailers and damaged auxiliary images remain unavailable.
- Do not describe multi-image JPEG cleanup as lossless: MPF/HDR linkage reconstruction is not implemented. Disable that option and provide the explicit primary action “Save an SDR still image.”
- Before that action, explain loss of HDR brightness and auxiliary images, JPEG recompression, and that the original file is unchanged. Prepare only the primary image for an sRGB Canvas export and re-inspect the resulting single image before saving.
- Batch ZIP must never silently perform SDR conversion; unsupported multi-image files are omitted and listed for individual handling.
- The unique-ID chain has inset geometry that leaves stroke padding; the editing-software icon is a simple editor window.

## Responsive shell and Help

- Opening Help locks document scrolling; dismissal restores the normal page. Existing dialog flex sizing, body scrolling and Close and Escape remain available; tapping outside the Help dialog also dismisses it. Reopening starts at the top with its sections collapsed.
- At widths up to 430px, the app title can wrap while language and Help controls remain nonshrinking.
- Native short/narrow geometry, keyboard and wheel checks are required in addition to source contracts. Loaded-photo privacy inspection, cleaning and save verification remain separate gates.

The 完全ローカル処理 badge uses the shared English wording “Fully local processing”. On mobile, the badge, drag/drop hint and desktop footer are hidden. Both file pickers remain available. About this app at the end of Help shows the app version, UTC build timestamp, license text and embedded libraries. The desktop footer includes version, license and repository link.


## Photo list filters and shareable reports

- The All photos, Needs review (score ≥12), and With GPS counters are keyboard-accessible toggle buttons. They reflect the loaded set and filter only the list. The current photo is not automatically changed. The filter resets on All photos, on pressing the active filter again, or when clearing the workspace.
- Batch ZIP and the all-photo report always use the full loaded set; keep existing ZIP filenames and detailed exports. A per-photo summary uses only the open photo.
- The shareable report is a count-only JSON with fixed schema version, static report ID, aggregates for loaded originals, and latest individual copy inspections. Do not include raw input metadata, paths, names, timestamps, hashes, identifiers, dates, raw scores or the detailed report object. Unreadable inputs and batch results are not represented as verified copies.
- Only a successful reinspection of an individual copy contributes a verified outcome. An unsuccessful new attempt does not retain a previous successful shareable result. Count an originally detected location as not found in the verified copy only when the reinspection found no supported sensitive metadata. This is not a safety guarantee for the entire image.

## Offline application information

- Keep the app title, language switch and Help in the header. Use the desktop footer for the version, the app license and the configured GitHub link. At 820 CSS pixels or less hide the informational footer, preserving controls and operational notices.
- Finish Help with a collapsed **アプリ情報 / About this app** section. Show the same release version, a UTC build timestamp and the original license. Keep the source address readable offline. A repository link opens only at the user's request.
- Copy only the public app name, version, build time, variant and source revision when available. If clipboard access fails, offer the same text for manual copying. Never read the clipboard or include file paths or user input in this operation.
- Test both languages with a keyboard, a narrow viewport and a clean offline browser. Verify the last line of the license is reachable, Escape closes Help and keyboard focus returns to the trigger.
- Keep `src/app-info.json` aligned with `LICENSE`, the repository configuration and the actual distributed components. The builder reads these files locally through `scripts/expand-app-info.ps1`. Review the original attribution, license, notice, applicable source and distribution terms before changing a component or its recorded digest. Bundled text hashes use UTF-8 without BOM, trimmed and with LF line endings.

## v1.1.2 — Interaction requirements

Photo import now uses the visible picker for keyboard input. Tab skips invisible controls. Enter or Space opens the picker once.

## v1.1.3 — Interaction requirements

Use a native button for photo selection. Keyboard and pointer activation open one file chooser. Dropping and pasting images remain available.

## v1.1.4 — Interaction requirements

The photo list now has a name for assistive technology.
