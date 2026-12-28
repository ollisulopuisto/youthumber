# Changelog

All notable changes to YouThumber will be documented in this file.

## [Unreleased]

### Changed

- Settings: Install test versions is now called Offer test versions too, beside its box and under Updates. The names go above their settings in a narrow window.

## [26.12.28.1] - 2026-12-28

### Added

- Undo and Redo say what they changed, and it flashes once in the picture and in the layers list.
- Deleting a text, logo, element or a speaker's photo shows a message with Undo.

### Changed

- Messages ease in and out, and a layer slides to its new place in the list. With Reduce motion on in System Settings nothing moves.

### Fixed

- A text can be written straight in the picture. It used to stop listening after the first key. A new text can be moved, deleted or written over as soon as it is added, and using a control beside the picture ends the writing.
- In the Mac app the box of a text is as wide as its letters, and no letter is cut off, also when its font has just been chosen.
- In the Mac app the drop-down lists are as high as the other controls, and the names over the controls are in line.

## [26.12.27.1] - 2026-12-27

### Added

- Settings has Install test versions: with it the Mac app gets each change as an update before it is in a release. It is off until you turn it on.
- The layers list shows a small picture of each speaker (the photo, or the cutout once there is one), background, logo and element.

### Changed

- Speakers are called Person 1, Person 2 and so on until you name them. The app called the first one Host and the others Guest, also when that was wrong. Names you have given stay.

### Fixed

- Checking for updates no longer fails now and then with "An error occurred in retrieving update information".
- The buttons beside the selected layer no longer show on top of Settings.
- In the Mac menus every keyboard shortcut is in the same column at the right edge. Settings and the other commands of the app had theirs further left.

## [26.12.26.1] - 2026-12-26

### Changed

- Removing a background is about four to six times faster after the person has been found, most of all with photos from a phone.
- Taking a frame from a video is faster, and the rest of the app keeps working meanwhile.
- The mask brush follows the pointer without lagging.
- New photos, backgrounds and video frames over 2560 pixels are made smaller when they are added. Cutouts and mask sliders take about half the time, and projects are smaller. Pictures already in a project stay as they are.

### Fixed

- Feather softens the edge of the cutout. In the Mac app it did nothing.
- One Undo takes back a background removal, also where it placed the speaker. It used to go through every step of the progress bar, and could leave the speaker stuck at 100%.
- One Undo takes back a step of a mask slider. It took two.
- If you change the photo while its background is being removed, the new photo no longer gets the old one's cutout.
- The list of shows gives the number of speakers in Finnish too, and a portrait project's background says 720 × 1280.
- A project saved while a background was being removed no longer opens with the removal stuck.

## [26.12.25.1] - 2026-12-25

### Changed

- The Mac app and its disk image are smaller: parts of PyTorch and transformers that the app never uses are left out, and the image is packed more tightly.

### Fixed

- Tab stays inside an open window (elements, mask brush, projects, shows, video frames). It used to go on to the editor behind it.
- A layer you have renamed has its new name in the menus and in Check picture too, not only in the layers list.
- The arrows in the layers list no longer put a layer below the background, where it could not be seen.
- After the page reloads, dropping a video on the window still opens the scan.

### Security

- Code in the app's page can write a file only where the Save panel said. It could have written anywhere the user can.
- The app's own server answers only the app's own page, not pages of other programs on the same computer.
- An imported project is checked: a broken file can no longer make the list of projects unusable, and pictures on the web are refused.
- The background model's code runs from a folder of its own on every start, not from a cache shared with other programs.
- Only JPG, PNG and WebP photos are decoded. Other kinds could start another program.
- The updater, Sparkle, is version 2.11.1. The old one had known holes, one of them a way to administrator rights during an update.

## [26.12.24.2] - 2026-12-24

### Added

- **Check picture…** (Export step): shows the thumbnail as small as YouTube lists it, and says which texts are hard to read, outside the picture or under YouTube's own marks, and which images are soft. The idea is from [OpenTempl](https://github.com/noah-thing/opentempl).
- **Safe areas** (Export step): shows the parts that YouTube covers. They are never in the exported file. The idea is from [CreatorCanvas](https://github.com/MarielCarlosFrias/creatorcanvas).
- **Fit inside**: shrinks and moves a text so that all of it is in the picture. The idea is from [OpenDesign](https://github.com/clawnify/OpenDesign).

### Removed

- The background removal menu. Its "Built-in engine" could not work in the app, and another choice was only for tests. The Mac's own engine always makes the cutouts.
- The library `@imgly/background-removal`, whose licence (AGPL-3.0) did not fit the app's MIT licence. The web version, which used it, no longer removes backgrounds.

### Fixed

- The studio fonts show in the Mac app. The app's own security policy had stopped them, so texts were drawn in the system's font unless the font was installed on the Mac.
- When the engine does not answer, the message says so.
- The menu bar no longer has a second Edit and View in English, and Cut, Copy, Paste and Select All follow the app's language.
- What's new shows headings and links, not their Markdown marks.

## [26.12.24.1] - 2026-12-24

### Fixed

- Exported pictures are exactly 1920×1080 or 1080×1920. They were one pixel too narrow.
- With compact density the controls are as low as they should be, so more fits in the window.
- Two different photos can no longer get the same cutout.
- The headline always gets its own font. With a slow connection it could stay in the system's font, or be measured with it, until the next edit.

### Security

- Other websites can no longer reach the app's own server while the app is open: not read or change show presets, take frames of a video, or start the model's download.
- A file that only calls itself a video, such as a playlist, can no longer make ffmpeg fetch other addresses.

## [26.12.23.4] - 2026-12-23

### Changed

- Projects, Commands and Settings are always in the top row, in the same place in every step. In a narrow window they show as icons.

### Fixed

- The small bar of commands stays with its object when the toolbar grows or shrinks.

## [26.12.23.3] - 2026-12-23

### Changed

- The controls and the picture are told apart: the panels are one light surface, and their buttons have a fill instead of an outline.
- A layer's buttons show when you point at it or select it. A hidden layer always shows its crossed-out eye, and an icon says what kind of layer each one is.
- The outline and handles of the selected object are white with a dark edge, so they show on any photo.
- The accent colour is kept for Export and for what is selected.
- Settings has its panes in a toolbar at the top and opens on the one you used last. ⌘1 and ⌘2 choose a pane.

### Fixed

- The small bar of commands no longer covers the handle that rotates the object.
- A new text layer starts with a Finnish text when the app is in Finnish.

## [26.12.23.2] - 2026-12-23

### Added

- YouThumber speaks Finnish. It follows the system's language, and Settings has a choice of its own.
- Settings (⌘,): the language, and how roomy the window is. Compact shows more at once, with smaller text and controls.

### Changed

- Every command says what it does: in the tooltip of its button, under the list in the command palette, and in the keyboard shortcuts list. The palette also finds a command by the words of that sentence, and shows an icon for each.
- On a Mac, buttons are written in Title Case in English, like the menus.
- Buttons, fields and menus are larger and all of one height.
- What the photo tools are doing, and what went wrong, is told in plain words.

### Fixed

- The small bar of commands sits above the selected object again, not on top of it.

## [26.12.23.1] - 2026-12-23

### Changed

- YouThumber follows the Mac's light and dark appearance, and uses the accent colour chosen in System Settings.
- Colours, type, corners and shadows now come from Selkeä, the design system shared with the other apps. Text is a little larger.
- Deleting a project, a show preset or a speaker no longer asks first: it happens at once, and the message that tells you has an Undo button. So does replacing a show preset.
- Errors and results show as messages at the bottom of the window instead of system alerts.
- The Mac menus are written in Title Case, as in other Mac apps, and the background removal engines have plain names.

## [26.12.22.1] - 2026-12-22

### Fixed

- Portrait phone photos no longer come out sideways when the background is removed, and "Match head sizes" measures them correctly.
- A speaker you have moved or resized keeps that place and size when the remover runs again or the photo is replaced. "Auto-frame" still puts them back in their slot.

## [26.12.20.1] - 2026-12-20

### Added

- Match head sizes: scales every speaker so their heads are the same size on the canvas, each head staying where it is. Face sizes come from Apple Vision on the engine (macOS); the face on a speaker's cutout is theirs even when the photo holds several people. Button above the speaker cards, and in the command palette and View menu.
- Layers can be renamed: double-click a layer's name or press F2. An empty name restores the default; a speaker layer edits the speaker's own name.
- Clicking a speaker card under the canvas selects that speaker's layer for moving and adjusting.
- The mask refinement ("Edit mask by hand…") moved to the speaker card, next to Re-run remover.

### Fixed

- Swapping one host's photo no longer re-frames the other hosts; only that host is placed again.
- A layer's custom name is removed together with the layer.

## [26.12.18.3] - 2026-12-19

- The Mac installer image is built more reliably.
- The update window shows these release notes, and the update feed refreshes itself after each release.

## [26.12.18.1] - 2026-12-18

- The Mac app can now update itself: "Check for Updates…" in the app menu, plus a daily automatic check. The first version with this must be installed by hand.
- Hand-painted mask edits blend into the existing mask faster.

## [26.12.16.1] - 2026-12-16

- Faster cleanup of the person mask when cutting out a speaker.
- Updated dependencies (Python and JavaScript packages, GitHub Actions).
- The Mac installer image is built more reliably.

## [26.12.13.1] - 2026-12-13

- Update thumbnail editor icons and improve accessibility in the project gallery, show presets, layers, and speaker controls.

## [26.12.7.2] - 2026-12-07

- Fix: the packaged Mac app failed its own start-up check after the dependency update (missing `kernels` data). Same content as 26.12.7.1, which was never released.

## [26.12.7.1] - 2026-12-07

- Plainer wording and styling: no decorative emoji on buttons and headings, no model name in the sharp-edges note, solid instead of gradient buttons, and the Core ML dot no longer pulses.
- Updated dependencies (Python and JavaScript packages, GitHub Actions).

## [26.12.6.1] - 2026-12-06

- Security: filelock 4.3.3 and minimatch 11.0.10 (Dependabot alerts #142-#149, #171). No other changes.

## [26.12.4.3] - 2026-12-05

- Drop a video on the window and you see it at once: a drop target while dragging, "Opening…" on drop, and the scan starts right away. Drop it on a speaker card and the frames you pick go to that position, without a left-or-right question.
- The headline layer can be duplicated, like the other texts.
- The headline font list is one line that opens a short scrolling list instead of filling the panel.
- Show presets now keep logos (image, size, place, opacity) and extra texts with their words, and the headline's words and full look.

## [26.12.4.2] - 2026-12-04

- Edit a cutout by hand: Mask Refinement has a new "Edit mask by hand…" button. Erase takes parts away (a microphone the automatic mask kept) and Restore brings them back, with brush size and Undo/Redo, over the original photo. The edits are a separate layer, so running background removal again keeps them, and "Use hand edits" switches them off and on.

## [26.12.4.1] - 2026-12-04

- A calmer, more consistent look: one blue accent instead of five competing colors, softer corners, clearer secondary text, and no emoji icons. Export is the single filled action, and dialogs blur the page behind them.
- Keyboard shortcuts: Redo now reads ⇧⌘Z everywhere on a Mac (tooltips, the shortcuts sheet and the menu bar), and the menu shows Delete and Esc like the tooltips do. The command palette's Option2 to Option9 result keys are now part of the shortcut list, and Ctrl/⌘N (new project) is documented.
- The command palette closes with whichever key the shortcut list gives it.

## [26.12.1.2] - 2026-12-01

- Security: cross-spawn updated to 7.1.2 (GHSA-ghv9-86vm-4v8m). (#150)

## [26.12.1.1] - 2026-12-01

- Version bump for a fresh signed Mac build. No code changes since 26.11.29.1; dependency updates only (#145, #147).

## [26.11.29.1] - 2026-11-29

- The command palette shows outlined Enter and Option-digit row shortcuts. Option2 through Option9 activate the corresponding visible result without typing a layout-specific character in search. Disabled rows do not run.

## [26.11.26.1] - 2026-11-26

- Version bump for a fresh signed Mac build. No code changes since 26.11.25.1.

## [26.11.25.1] - 2026-11-25

- On Mac, app commands require Command instead of accepting physical Control aliases. Control-K/E and other text-editing keys stay with the field. Existing Command shortcuts and other-platform behavior are unchanged.

## [26.11.21.1] - 2026-11-21

### Changed
- Offline action batches accept JSON on stdin with `--run-actions -`, handle long inline batches without filename errors, and report invalid batches as JSON on stderr with exit code 2. Input is bounded to 64 MiB and 100 actions.
- Action discovery, action execution and self-test modes reject conflicting combinations instead of silently ignoring one.
- Align Python and frontend version metadata for the next packaged build.

## [26.11.20.2] - 2026-11-20

Covers everything merged since 26.11.10.2.

### Added
- Crop speaker photos and logos, and rotate them freely with a number field (PR #131).
- Portrait projects can stack panels with the wide panel on top or on the bottom (PR #132).
- The header now has four step tabs, Setup, Faces, Edit and Export, each showing only its own controls, instead of one crowded band (PR #133).
- A native macOS menu bar on the desktop window, with every editor command in it and File > New Project (PRs #115, #116).
- Delete speaker layers, with a delete button on every deletable layer row (PR #118).
- Import videos by dropping them on the window or from the toolbar (PR #123).
- A manual portrait/landscape orientation toggle.
- A packaged-build bridge diagnostics log (PR #126).
- A Finder DMG welcome layout with bilingual artwork (PR #103).

### Changed
- The save confirmation no longer blocks the window (PR #113).
- Toolbar buttons, font and weight options and the speaker-count control show a visible focus outline (PRs #102, #104 and the toolbar focus change).

### Fixed
- Export shows every failure and asks before replacing an existing file (PR #130).
- The More... button opens the selected object's command menu, and the duplicate Edit and View menus are gone (PR #129).
- The video-scan buttons appear when the pywebview bridge arrives late (PR #117).
- New Project alerts visibly when it cannot save first (PR #120).
- The packaged build includes the webview import package (PR #121), allows pywebview's eval bridge in its CSP and calls multiprocessing.freeze_support().

### Security
- Limit concurrent video speaker scan jobs, so a burst of requests cannot exhaust the server (PR #106).

### Performance
- Faster mask combining, using a separable box blur with a bounded reach (PR #105).

## [26.11.10.2] - 2026-11-10

### Fixed
- Let the Layers and Text Properties column use the full window height beside both the thumbnail and the speaker/background controls. Keep the two cards separate and their shared scrolling, so the font list is no longer cut off halfway down the window.

- Bound the desktop speaker controls to a scrollable row so four speakers cannot collapse the canvas or push the editor offscreen on short windows.

### Changed
- Default exports to 1920×1080 (1080×1920 for portrait projects). Manual 720p selections and saved project dimensions are unchanged.

## [26.11.10.1] - 2026-11-10

### Added
- Keyboard-operable preset handling with validated show-preset endpoints and Escape dismissal with focus management (PRs #79, #80).

### Performance
- Faster cutout bounding-box scanning in auto-frame (PR #78).

## [26.11.5.1] - 2026-11-05

### Fixed
- Reject malformed base64 and invalid image payloads in the background-removal API (PR #77).

### Packaging
- Sign and notarize the Apple Silicon DMG, then staple and verify its notarization ticket.

## [26.11.4.2] - 2026-11-04

### Added
- Add a documented programmatic actions API, OpenAI/Anthropic tool schemas, and CLI support for listing and executing actions (PR #75).

### Changed
- Keep the thumbnail preview visible while editing in a scrollable side panel; remove nested scrolling from the editor controls.
- Make the Manage Shows modal keyboard-operable (PR #74).

### Performance
- Hoist the scanline y-distance calculation in the Voronoi shader (PR #73).

### Packaging
- Build an Apple Silicon DMG from the latest `main` state.

## [26.11.4.1] - 2026-11-04

### Added
- Make the project gallery modal keyboard-operable, with focus management and focus return (PR #71).

### Performance
- Optimize voronoi procedural background generation (PR #70).

### Packaging
- Build an Apple Silicon DMG from the latest `main` state.

## [26.11.3.1] - 2026-11-03

### Added
- Add adjustable line spacing for headline and additional text layers.

### Packaging
- Build an Apple Silicon DMG from the latest `main` state.

## [26.11.2.1] - 2026-11-02

### Fixed
- Fix the backend formatting gate: one `ruff format` regression in `youthumber/server.py` (call reflow) that the main-branch format check rejected.

## [26.11.1.3] - 2026-11-01

### Added
- Make Layers panel rows keyboard-operable with focus, selection semantics, and Enter/Space activation (PR #59).

### Packaging
- Build an Apple Silicon DMG from the latest `main` state.

## [26.11.1.2] - 2026-11-01

### Packaging
- Rebuild the Apple Silicon DMG from the complete post-App-Nap-fix master state, including the App Nap documentation.

## [26.11.1.1] - 2026-11-01

### Documentation
- Document App Nap behavior, covered operations, and fallback behavior in `docs/app-nap.md`.

### Packaging
- Build a new Apple Silicon DMG with the documented App Nap behavior.

## [26.10.31.1] - 2026-10-31

### Fixed
- Correctly classify video scans, background removal and the matting-model download as user-initiated App Nap activities while still allowing normal system and display sleep.

### Packaging
- Build a new Apple Silicon DMG with the App Nap behavior fix.

## [26.10.30.1] - 2026-10-30

### Fixed
- Strengthen canonical path checks for video inputs and static assets so CodeQL recognizes the containment guards (PR #55).

### Packaging
- Build a new Apple Silicon DMG from the latest merged master state.

## [26.10.29.2] - 2026-10-29

### Fixed
- Include the merged path-injection hardening for video and static-file paths (PR #52).

### Packaging
- Prepare a new Apple Silicon release without replacing the published 26.10.29.1 DMG. The existing desktop build passed on the security-fix source; this new version still needs its own tag build, download verification and native acceptance.

## [26.10.28.1] - 2026-10-28

### Added
- Uncapped branching undo for the current editing session, retaining alternate branches until the app closes.

### Changed
- Include the merged React 19 component migration and ESLint 10/Fabric 7 compatibility work.

### Fixed
- Reject unsafe video paths, including embedded null bytes.

### Packaging
- Prepare a fresh Apple Silicon DMG from the merged feature state. Native packaging and download verification remain separate release steps.

## [26.10.27.1] - 2026-10-27

### Changed
- **Fabric 7.4.0**: Portattu Fabric 5.x:stä — `fabric.util.createClass` korvattu ES6-luokilla (`fabric.classRegistry`-rekisteröinnin kera), `callSuper` ES6 `super`-kutsuin, poistetut canvas-metodit uusilla nimillä (`sendObjectToBack`, `moveObjectTo`, `backgroundColor`/`backgroundImage` ominaisuuksina), `_findTargetCorner` → `findControl`, ja `fabric.Image.fromURL` palauttaa nyt Promise'n.
- **ESLint 10**: Päivitetty `eslint` 9 → 10.13.0, `@eslint/js` 10.0.1 ja `globals` 17.13.0; flat-konfiguraatio ei vaatinut muutoksia.

## [26.10.25.126] - 2026-10-25

### Added
- **Selection action bar & Command Registry**: Floating action bar above selected canvas objects with context-aware quick actions (duplicate, layer order, delete, edit text, open properties), backed by a unified command registry for shortcuts, menus, and the palette. Keyboard navigation polish with arrow nudge (1px / Shift: 10px), layer reordering (`⌘[` / `⌘]`), Esc to deselect.
- **Keyboard Shortcuts modal & UI hints**: Visual shortcut help modal and badge hints across toolbar and controls.
- **DMG packaging**: macOS standalone releases now package as a `.dmg` disk image.
- **IndexedDB project persistence**: Projects are now saved in IndexedDB, retaining desktop window storage across launches.

### Changed
- **Performance & memory optimizations**:
  - Bound undo history and background remover cache by image bytes to reduce memory pressure.
  - Automatically release offscreen canvases, dispose replaced background photos, and expire unfetched video scans.
  - Faster startup and canvas sync: lazy-load heavy modules, non-blocking fonts, coalesced renders, idle autosave, and early dark background paint before stylesheets load.
  - Canvas responsiveness: alpha-map hit testing for cutouts, decor/splash geometry caching, and coalesced live mask recomposites.
  - Speed up Facets and Contours procedural background generation.
- **Dependencies**: Bumped GitHub Actions to v7/v3 and uv Python dependencies; added Dependabot automated version updates.

## [26.10.21.86] - 2026-10-21

### Changed
- Frame scoring and the ranking weights come from the shared `framescore` package, also used by pycapslap. The local copy and its tests are gone; the sharpness measure stays here, so the ranking is unchanged
- Python 3.13 is the minimum, because `framescore` requires it. CI and the binary build use 3.13

### Fixed
- Lint and format checks that were already red on master: import order and formatting in `server.py`, and a documented ESLint exception for the control-character range in the export file-name cleaner

## [26.10.10.85] - 2026-10-10

### Added
- **Procedural backgrounds**: 8 generated backgrounds in the Texture picker (Background panel), available everywhere, not only in the desktop app: Mesh glow, Low-poly, Contours, Flow lines, Rings, Truchet, Waves and Facets. They use the two picker colours (dark base, bright accent) and **Shuffle** gives a new variation of each. Picking one sets it as the background photo, so blur, darken and vignette work on it
- The texture picker no longer disappears when the desktop engine isn't reachable; the engine's textures are simply added to the list when it is

## [26.10.08.84] - 2026-10-08

### Added
- **Extra text layers**: **+ Text** in Layers adds another text block besides the headline, with the same font, colour, look, stroke, shadow, 3D and splash controls. Move, resize and rotate it on the canvas; duplicate or delete it in its properties
- **Bugs**: **+ Bug** adds a logo or other image (resized to at most 600px). Move, resize, rotate and flip it on the canvas; set size, opacity and a drop shadow in its properties

## [26.09.24.83] - 2026-09-24

### Added
- **Elements**: a library of 38 vector elements, added with **+ Element** in Layers. Each is its own layer: move, resize, rotate and flip it on the canvas
  - **With the headline**: brush stroke, torn paper, pill, slanted box, burst, hand-drawn box, corner brackets, scribble circle, underline swoosh, zigzag underline, highlighter, tape
  - **Reactions**: exclamation, question mark, ?!, shock lines, sweat drop, anger mark, pointing and loop arrows, sparkle, heart
  - **Debate**: VS badge, lightning divider, speech and thought bubbles, quote marks, check, cross, scales
  - **Podcast**: microphone, headphones, waveform, equaliser, ON AIR, LIVE, NEW sticker, episode badge
- Elements fit the headline: backgrounds are stretched behind it, frames go around it, underlines under it, sparkles and tape at its corner, an exclamation at its end, an arrow pointing at it. **Fit to headline** re-fits one after the text changes; **Behind text / In front** moves it
- Every element recolours (two colours with loud swatches), and has line weight, opacity, a die-cut sticker border with its own colour, and a drop shadow. Badges and bubbles have editable text that squeezes to fit
- Stretching an element keeps its lines even: resizing changes its size, not its scale

## [26.09.24.82] - 2026-09-24

### Changed
- The Graphics layer looks much less rough. Flat, single-colour shapes are replaced with light, glow and depth:
  - Light rays fade out from a glowing centre (white by default)
  - Speed lines fade in from the frame's edge
  - The rising chart is a neon line with a hot core, fading bars and area, and a glowing arrowhead
  - The big arrow is 3D: a lit gradient face over a shaded side, with a highlight, the shaft running into the head
  - Slashes glow, halftone dots fade with distance, sparkles are soft lens flares
  - Glow is scaled with the canvas zoom, so the preview matches the export
- The headline's rays splash fades out in its own colour instead of ending in flat wedges

## [26.09.24.81] - 2026-09-24

### Added
- **Graphics layer**: loud decorations drawn above the background, in their own layer that can be moved in front of the speakers. Light rays, manga speed lines, a rising chart (grid, bars and a glowing line with an arrowhead), a big zigzag arrow, halftone dots, "///" slashes and sparkles. Each has its own colour, opacity and left / centre / right placement. **Shuffle** redraws the random shapes; **Surprise me** picks a random loud combination
- Accent lines can sit on a slanted **bar** (the yellow "NEW STRATEGY" strip) with their own text colour
- **Rays** splash: a sunburst behind the headline
- Two more looks: Banner and Sunburst

## [26.09.24.80] - 2026-09-24

### Added
- Loud headline effects, drawn with the text so they move, slant and export with it:
  - **Slant** (skew, leaning forward or back) and a **Tilt** slider for rotation
  - **3D depth**: a solid extruded side with its own colour, depth and direction
  - **Fade**: a top-to-bottom two-colour gradient fill
  - **Accent lines**: paint the first, last or every other line in a second colour ("NEW STRATEGY" in yellow over "MAKE IT VIRAL" in white)
  - **Splash** behind the text: comic burst, paint splat or brush stroke, with colour, size and a Shuffle button for a new random shape
- One-click headline looks: Plain, Hype, Comic, Neon Pop and Brush
- A row of loud colour swatches for fill, accent and splash colours
- Six garish background gradients: Hazard, Acid, Hot Magenta, Electric, Nuclear and Lava

## [26.09.23.79] - 2026-09-23

### Added
- README: downloading the Mac app, and how to open it although it isn't signed with an Apple Developer ID (Open Anyway in Privacy & Security on macOS 15+, right-click → Open on 14 and earlier, or `xattr -dr com.apple.quarantine`)

## [26.09.23.78] - 2026-09-23

### Fixed
- The packaged app couldn't cut anything out: BiRefNet's code is loaded at runtime, so PyInstaller missed torchvision's compiled ops, kornia, timm, einops and transformers ("torchvision::nms does not exist"). They're now bundled whole
- A failing BiRefNet no longer fails the cutout (500); it falls back to Vision's
- The app bundle had version 0.0.0 and no bundle id; it now carries the CalVer version and `io.github.ollisulopuisto.youthumber`
- Two long-standing TypeScript errors

### Added
- `youthumber --self-test`: checks an install (source or packaged app) has everything it needs, without downloading the model
- The desktop app is now built and tested on every push to master (self-test and a server smoke test of the packaged app), not only on tags; a `v*` tag still publishes the Release and must match the version
- Frontend typecheck in CI; ESLint ignores build output

## [26.09.23.77] - 2026-09-23

### Added
- `scripts/make_launcher.py` creates `~/Applications/YouThumber.app`, a launcher for the checkout, so the Dock and ⌘-Tab show the YouThumber name and icon instead of a generic "python" process. Its executable is a tiny compiled program (a script executable was refused by macOS with error -10669) that runs `uv run youthumber` in the repo and logs to `~/Library/Logs/YouThumber.log`

## [26.09.23.76] - 2026-09-23

### Changed
- New app icon: a person lifted out of a photo, leaving a see-through checkerboard hole. Simpler art for 16 and 32 pt (the tile is the photo, bigger shapes, no shadows) so it still reads in a browser tab or a Finder list; the detailed version from 64 px up

## [26.09.23.75] - 2026-09-23

### Fixed
- The app-bundle icon was set in the generated, git-ignored `YouThumber.spec`, so it never shipped (and CI failed); the build script now passes it to PyInstaller

## [26.09.23.74] - 2026-09-23

### Added
- App icon: a thumbnail card with a speaker, headline bars and a play badge on the red→amber tile. Drawn from vector shapes by `scripts/make_icon.py` into `public/icon.svg` (favicon, toolbar logo), `public/favicon.png` (dock) and `assets/YouThumber.icns` (app bundle)

## [26.09.23.73] - 2026-09-23

### Changed
- BiRefNet cutouts run on the Mac's GPU (PyTorch/Metal): ~1.5–2 s per full-HD cutout instead of 10–14 s on the CPU, with the same edge quality. The model download shrinks to 445 MB (pinned Hugging Face revision; every file, including the model's own code, checked against a pinned SHA-256)
- The model loads in the background when the app starts, so the first cutout doesn't wait ~15 s for it
- PyTorch and its helpers are installed on macOS only; elsewhere BiRefNet still runs through ONNX Runtime on the CPU (973 MB download)

## [26.09.23.72] - 2026-09-23

### Added
- Sharper cutouts with BiRefNet: fingers and hair now match Pixelcut. A one-time 973 MB model download (button above the speaker cards, checked against a pinned SHA-256, deleted if it doesn't match), then about 10–14 s per full-HD cutout on the CPU. Apple Vision still decides what is the person, so the mic stand and chair stay out
- "Keep objects (mic, stand, chair)" toggle under Mask Refinement: switches to the full cutout instantly, without re-running the model
- `/matting-model` and `/matting-model/download` engine endpoints

### Fixed
- Background removal blocked the engine while it ran; it now runs in a worker thread, so health checks keep answering

## [26.09.23.71] - 2026-09-23

### Fixed
- Background removal deleted a raised hand whose arm leaves the frame: it isn't joined to the body in the picture, so the stray-object cleanup treated it like a floating mic. Apple Vision's hand detector now marks hands, and pieces holding one are kept
- A dark rim of the studio wall around fingers and edges: Vision's mask runs a pixel or two past the person, so the edge is now pulled in slightly (about 3 px at 1080p)

## [26.09.23.70] - 2026-09-23

### Fixed
- Video scans longer than 60 seconds failed with "Load failed" and nothing in the log: the desktop window's WebKit drops any request after 60 s, while the scan finished unseen in the engine. A scan is now a background job the page polls, so it works at any length

### Added
- Scan progress bar with percentage

## [26.09.23.69] - 2026-09-23

### Added
- CI job on a macOS runner (pushes to main) that runs the backend tests with the Apple frameworks present, so Vision/AVFoundation/Core Image tests fail instead of skipping

## [26.09.23.68] - 2026-09-23

### Fixed
- On machines without AVFoundation (CI's Linux runner), the video endpoints answered "needs macOS" before "file not found"; a missing file is now reported first everywhere. Their tests now run both ways on every platform

## [26.09.23.67] - 2026-09-23

### Added
- GPU texture backgrounds made with Apple Core Image (Metal) on the local engine: Film grain, Smoke, Sunbeams, Light halo, Stained glass, Hex tiles, Halftone and Bokeh. Pick two colours, preview all eight live, Shuffle for new variations, click to use one at 1920×1080. It becomes the background photo, so blur, darken and vignette apply to it
- `/textures` and `/texture` engine endpoints

### Fixed
- CI had failed on every push since 26.09.23.60 at the `ruff format --check` step, so it never reached the Python tests; the code is now formatted
- Parallel requests on a freshly started engine could fail: PyObjC loads Quartz functions lazily and that isn't thread-safe; texture renders now run one at a time
- An unexpected texture error showed in the page as "Failed to fetch" (the error response had no CORS headers); it now reports the actual error

## [26.09.23.66] - 2026-09-23

### Added
- Font picker with 28 headline fonts in four groups (Bold & condensed, Sans-serif, Serif, Fun), each shown in its own typeface; adds Inter, League Spartan, Bangers and Luckiest Guy
- Regular / Bold / Black weight buttons, limited to the weights each font actually has
- Background: 16 gradient presets (including radial Spotlight, Studio Blue, Warm Glow), a custom gradient (two colours, angle, linear or radial), photo blur and darken, one-click "blurred speaker photo" backgrounds, and a vignette
- Show presets keep photo blur, darken and vignette

### Fixed
- Layout presets asked for Montserrat 900 but only 400/700 were loaded, so the browser faked the black weight; 800/900 are loaded now (a test checks every offered font and weight is loaded)
- The font list offered Inter, which was never loaded and silently fell back
- A newly picked font could draw in the fallback font until something else redrew the canvas; the headline now redraws once the font has loaded
- Gradient swatches drew at a different angle from the canvas (CSS measures 0° as up, the canvas as left-to-right)
- The Layers/Properties strip was a fixed 208px; it now grows with its content

## [26.09.23.65] - 2026-09-23

### Added
- Video picker sorts by **Best quality**, **Most expressive** or **Gesturing**, without rescanning. Expression is scored from Apple Vision face landmarks (smile, open mouth, raised eyebrows); gestures from hand pose (hand raised to chest height or above, most of all a pointing index finger). Hands are credited to their owner through body pose, so an arm reaching across the frame counts for the right person
- Picker thumbnails are head-and-shoulders crops, so hands in front of the chest are visible
- "No gestures/expressions found" note when a person has none, instead of an arbitrary order

### Changed
- The scan samples a frame every 5 seconds instead of every 30, since smiles and gestures only last a second or two. About 0.4 s per sampled frame on this Mac — roughly 5 minutes per hour of video
- Face grouping clusters a sample of up to 300 faces and assigns the rest, so the ~10x more faces from denser sampling don't make it take hours
- The scan request runs in a worker thread, so the app stays responsive during a scan

## [26.09.23.64] - 2026-09-23

### Fixed
- Background removal cut away a microphone touching the host, leaving a hole in their shirt where the mic had been. Objects touching the person are kept again; only pieces floating free of the body are removed, and edges still fade smoothly

## [26.09.23.63] - 2026-09-23

### Fixed
- Gritty, stair-stepped cutout edges: the stray-object cleanup (added in .62) cut soft edges along the blocky outline of a 4x-downscaled mask. It now fades the cut out smoothly; the worst jump between neighbouring edge pixels went from 156 to 24
- Hard to select or move layers on the canvas: a click always went to the topmost object, even on transparent parts of a cutout and even when another layer was already selected. Cutouts are now hit-tested per pixel, and the selected layer keeps clicks that land on it

## [26.09.23.62] - 2026-09-23

### Added
- 1–4 speakers per project, with a layout per speaker count (Solo Centre, the three existing two-speaker layouts, Panel of Three, Panel of Four). New layouts are one entry in `src/modules/thumbnail/layouts.ts`
- Speaker cards show position + editable name ("Left · Olli") and ← → buttons to swap positions; auto-frame re-fits cutouts to their new slots
- Video picker: scan once, choose how many people are in the video, see up to 12 frames per person, click a frame to view it large (← → to browse), and put it on any speaker position. The scan is remembered, so filling the next speaker doesn't rescan
- Show presets save and restore speaker count and names

### Fixed
- The per-speaker "Scan Video" always returned the same (largest) face whichever slot it was opened from; it now opens the same per-person picker
- Canvas was cut off at the top and bottom in short windows; it now fits both width and height and always gets at least half the window
- Background removal kept semi-transparent objects touching the person (a microphone came out as a grey blob); only the main body and its soft edge are kept now

### Changed
- Projects and show presets saved by earlier versions are converted automatically on load
- Removed the old single-person `/scan-video` endpoint; `/scan-video-speakers` returns `frames` per person and takes `framesPerPerson`, sampling every 30s by default

## [26.09.23.61] - 2026-09-23

### Fixed
- Scan Video for All Speakers split a real two-person render into 6 "people". Faces are now grouped into exactly the number of speakers (2) by average-linkage clustering instead of a fixed similarity threshold, with a tighter face crop for identity and each person's thumbnail picked from the core of their group so a stray face can't become it
- Export did nothing in the desktop app (pywebview disables downloads); it now opens a native Save dialog, defaulting to Downloads, and confirms the saved path

### Changed
- Speaker picker buttons say "Left (Host)" / "Right (Guest)" to match the speaker cards
- `/scan-video-speakers` takes `numPeople` (default 2) instead of `maxPeople`

## [26.09.23.60] - 2026-09-23

### Added
- Scan Video for All Speakers: pick one final-render video, detect every face per sampled frame, group faces by identity (Vision `VNGenerateImageFeaturePrintRequest`), and assign each detected person to a speaker slot (`/scan-video-speakers`, `MultiSpeakerScanModal`)
- Scan Video for Best Frame per speaker slot: sample a video every 60s and rank frames by Vision face capture quality + sharpness (`/scan-video`, `/grab-frame`, `VideoScanModal`)
- Native macOS video file picker exposed to the frontend via pywebview `js_api` (desktop app only)
- Auto-Frame: after background removal, size and position each speaker from the cutout's alpha bounds (left/right thirds, headroom for the headline)
- Gradient background presets in Background Properties
- 1920×1080 export option alongside 1280×720
- `ROADMAP.md`

### Changed
- New dependencies (macOS only): `pyobjc-framework-AVFoundation`, `pyobjc-framework-CoreMedia`
- Show presets now save and restore gradient backgrounds

## [26.09.12.59] - 2026-09-12

### Added
- Automated GitHub Actions binary build & release workflow (`.github/workflows/build-binaries.yml`)
- Standalone packaging build script (`scripts/build_binaries.py`) generating native macOS `.app` and compressed `.zip` releases
- Dedicated PyInstaller desktop launcher (`launcher.py`) with support for frozen bundle resource resolution via `sys._MEIPASS`
- Convenience npm scripts for desktop execution (`npm run desktop`, `npm run desktop:dev`, `npm run build:binaries`)

## [26.09.12.58] - 2026-09-12

### Security
- Hardened `.gitignore` to explicitly ignore sensitive configuration and credentials (`config.yaml`, `access.json`, private keys) prior to public release

## [26.09.12.57] - 2026-09-12

### Added
- Core ML status indicator badge in Toolbar with live `/health` check and visual status dot
- Automatic backend auto-detection (`autoDetectBestRemover`) to seamlessly default to Apple Neural Engine acceleration when available
- GitHub Actions CI workflow (`.github/workflows/ci.yml`) with Node.js 24 runtime, linting, tests, and Python quality checks via `uv`

### Changed
- Enhanced removal engine dropdown with engine icons and dynamic `(Online)` / `(Offline)` availability tags

## [26.09.12.56] - 2026-09-12

### Documentation
- Updated README with desktop GUI instructions (`uv run youthumber`) and options
- Configured Vite reverse proxy to backend service on port 5055 for dev hot-reloading

## [26.09.12.55] - 2026-09-12

### Added
- Native macOS desktop GUI architecture (`Approach A` based on `autoraffkat` pattern)
- Standalone CLI command `uv run youthumber` launching native desktop window via `pywebview`
- Embedded FastAPI server hosting both the compiled React Studio and Apple Silicon Core ML APIs
- Headless and developer flags (`--no-gui`, `--dev`, `--debug`, `--port`, `--host`)
- Automatic origin detection in `LocalCoreMLRemover` for seamless desktop and browser execution
- Full Python test suite covering backend endpoints and static asset delivery

## [26.09.12.54] - 2026-09-12

### Added
- Real Apple Vision (`VNGeneratePersonSegmentationRequest`) person segmentation in `scripts/apple_silicon_remover.py`
- Apple Neural Engine / Metal hardware acceleration on macOS for sub-second offline segmentation
- Dedicated `pyproject.toml` configuration with `uv` dependencies and dev tooling
- Full support for returning both segmented cutout PNG and binary alpha mask data URLs

## [26.09.12.53] - 2026-09-12

### Added
- Live Mask Refinement UI in Properties Panel (`feather`, `threshold`/choke-expand, `opacity`, and `invert`)
- Instant re-compositing of speaker cutouts with custom feathering and edge thresholding
- Unit test suite for mask refinement edge choke, feathering, and option preservation

## [26.09.12.52] - 2026-09-12

### Changed
- Set default development server port to standard Vite 5173
- Verify active live server running for local interactive testing

## [26.09.12.51] - 2026-09-12

### Changed
- Rename application to **YouThumber** and repository / package identifier to `youthumber`
- Update HTML title, toolbar branding, and project documentation
- Update git remote origin URL to `youthumber.git`

## [26.09.12.50] - 2026-09-12

### Added
- Per-show saved preferences system (`showPreferences.ts`)
- Configurable speaker count (1 vs 2 speakers) with auto-centering layout
- Show-specific background presets (colors/images) and typography styles (fonts, fills, strokes, shadows)
- `ShowPresetModal` UI for saving current thumbnail composition as a recurring show preset
- Toolbar quick show switcher and 1/2 speaker toggle button

## [26.09.12.49] - 2026-09-12

### Added
- Focused MVP UI with 1280x720 canvas preview and direct export
- Preset composition templates (Dual Debate, Host & Guest, Dramatic Clash)
- Toolbar with model backend switcher, template selector, and project management
- Interactive Layers panel supporting reordering and visibility toggles
- Dedicated Properties panel for selected text, speakers, and background
- Bottom Assets dock for Speaker 1, Speaker 2, and Background slots with progress bars
- Project Gallery modal for saving, loading, duplicating, and JSON import/export

## [26.09.12.48] - 2026-09-12

### Added
- LocalCoreMLRemover adapter targeting Apple Silicon Metal / Apple Neural Engine
- Local Apple Silicon Core ML HTTP service script (`scripts/apple_silicon_remover.py`)
- Automated health check and fallback handling between local Core ML and WebAssembly

## [26.09.12.47] - 2026-09-12

### Added
- Core thumbnail data model with fixed 1280x720 canvas
- Dual speaker slots (Speaker 1, Speaker 2) preserving source image, mask, and cutout
- Composition template support to swap assets while maintaining layout
- Local-first project persistence and JSON import/export utilities

## [26.09.12.46] - 2026-09-12

### Changed
- Isolate background removal into service layer with BackgroundRemover abstraction
- Decouple UploadPanel component from direct @imgly/background-removal library dependency
- Add alpha mask extraction and compositing utilities
- Add CachedBackgroundRemover with key hashing and MockBackgroundRemover for tests

## [26.09.12.45] - 2026-09-12

### Added
- Established test suite baseline with Vitest and jsdom
- Added TypeScript configuration for strict modules and tests

### Fixed
- Resolved ESLint unused variable errors and prop-types configuration


### Added
- **Background Removal**: AI-powered background removal running entirely in browser
  - Uses @imgly/background-removal (no server, no API costs)
  - Progress indicator during processing
  - Works offline after initial model download
- **Multiple Layers**: Support for overlay images on canvas
  - Add multiple PNG/JPG images as overlay layers
  - Drag, resize, and rotate layers on canvas
  - Reorder layers with up/down controls
  - Layer positions saved with project
- **Crop Tool**: Integrated image cropping
  - Crop images before adding to canvas
  - Drag to move, resize with corner handle
  - Preview of crop area in real-time
- **Grid & Guides**: Alignment aids for precise positioning
  - Toggle grid overlay (20px spacing)
  - Toggle snap-to-grid functionality
  - Center lines (dashed) for easy alignment
  - Snap to center when moving objects
- **Custom Templates**: Save and reuse your own templates
  - Save current layout as custom template
  - Custom templates shown in sidebar
  - Delete custom templates when no longer needed

### Changed
- Schema version updated to 4 (automatic migration)
- Upload panel now shows Crop and Remove BG buttons
- Canvas controls reorganized with grid/snap toggles

### Dependencies
- Added: @imgly/background-removal ^1.7.0

## [1.2.0] - 2026-01-29

### Added
- **Third Text Line**: Optional extra text field for additional information below subtitle
  - Uses subtitle font with slightly smaller size (85%)
  - Fully draggable on canvas like title and subtitle
- **Keyboard Shortcuts**: Productivity shortcuts for power users
  - Ctrl+S: Quick save (prompts for name if new project)
  - Ctrl+E: Quick export (JPEG 90% quality)
  - Delete: Remove selected canvas object
  - Ctrl+Z/Ctrl+Shift+Z: Undo/Redo (global, even outside input fields)
- **Image Filters**: Real-time image adjustments
  - Brightness (-100 to +100)
  - Contrast (-100 to +100)
  - Saturation (-100 to +100)
  - Blur (0 to 10)
  - Reset button to restore defaults
  - Filters apply only to background image
- **Canvas Zoom**: Zoom controls for detail editing
  - Zoom in/out buttons (50% to 200%)
  - Click percentage to reset to 100%
  - Canvas scrollable when zoomed

### Changed
- Schema version updated to 3 (automatic migration from older versions)

## [1.1.2] - 2026-01-29

### Added
- **Undo/Redo**: History stack for editing actions
  - Ctrl+Z to undo, Ctrl+Shift+Z or Ctrl+Y to redo
  - Visual buttons in header with disabled state indicators
  - Debounced state tracking (500ms) to avoid excessive history entries
- **Duplicate Project**: One-click project duplication in gallery view
  - Creates copy with "(Copy)" suffix in name
  - Available in both grid and list views
- **Error Boundaries**: React error boundary wrapping the app
  - Graceful error display instead of white screen
  - "Try Again" and "Reload App" recovery options
- **Data Migration System**: Automatic schema versioning for backward compatibility
  - Projects now include `schemaVersion` field
  - Automatic migration of old projects on load
  - Ensures user data is preserved across app updates

### Changed
- Header now includes undo/redo buttons next to auto-save indicator

## [1.1.1] - 2026-01-29

### Added
- **Image Compression**: Automatic image compression on upload using browser-image-compression (max 500KB, JPEG conversion)
- **Storage Indicator**: Visual progress bar in sidebar showing localStorage usage with color-coded warnings (green/amber/red)
- **Export/Import JSON**: Backup and restore all projects as JSON files
  - Export downloads all projects as `pix3lcover-backup-YYYY-MM-DD.json`
  - Import supports merge (add new, skip duplicates) and replace modes

### Changed
- Sidebar now displays storage usage at the bottom with project count
- Upload panel shows compression progress spinner during image processing

## [1.1.0] - 2026-01-28

### Added
- **Video Frame Extraction**: Upload video files (MP4, WebM, MOV, OGG, M4V, AVI) and extract any frame as thumbnail background
- Mini video player with timeline slider for precise frame selection
- "Use This Frame" button to extract and use selected frame

## [1.0.0] - 2026-01-28

### Added
- **14 Professional Templates**: Classic Blues, Gritty Guitar, Electric Neon, Vintage Vinyl, Smoky Stage, Cinematic Box, Neon Glow, Minimal Clean, Vintage Film, Bold Impact, Gradient Fade, Split Screen, Corner Badge, Polaroid
- **23 Google Fonts**: Including luxury fonts (EB Garamond, Bodoni Moda, DM Serif Display) and modern fonts (Poppins, Space Grotesk, Archivo Black)
- **Dual Format Support**: 16:9 landscape (1920x1080) and 9:16 portrait (1080x1920) for YouTube Shorts
- **Full HD Export**: Export thumbnails at 1920x1080 or 1080x1920 resolution
- **Project Gallery**: Visual gallery with thumbnails, grid/list view, search, and format filters
- **Auto-save**: Automatic project saving every 30 seconds with restore on load
- **Storage Warning**: Dismissible banner about localStorage limitations
- **Image Upload**: Drag & drop, file upload, or paste from clipboard (Ctrl+V)
- **Text Editing**: Title and subtitle with customizable fonts, colors, and effects
- **Color Picker**: Custom color selection for title and subtitle text
- **Interactive Canvas**: Drag and resize elements with persistent positions
- **AI Generated Badge**: 4 styles with transparent or custom background
- **Pix3lTools Branding**: Footer links to website and X profile
