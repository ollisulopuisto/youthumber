# Work log

## 2026-12-28: Settings on the grid of Selkeä

The rows now follow Settings and Forms in Selkeä: a setting's words beside its box, help in the
smallest text, 12 px (compact 8 px) between the columns, a thin rule between subjects, a sun for
Appearance (from Lucide, as Selkeä has none) and names above their fields under 520 px. The search
field is left out on purpose while there are three settings: all of them show at a glance.

## 2026-12-28: version 26.12.28.1

Releases #240 to #243, #245 and #246. On a real Mac the owner approved the flash after Undo (test
version 329), writing in the picture (331) and the width of a text's box (332). The dependency
updates came after 332 and are in test version 334. Tag `v26.12.28.1` is created by hand.

## 2026-12-28: a text wider than its box in the Mac app

After a change of font, letters measured before it had arrived kept the fallback's widths. In WebKit
`document.fonts.check()` says yes while the font is still loading, and Fabric's own measuring starts
the load, so nothing measured them again. `webFonts.js` now remembers itself which fonts have come.
Seen and checked in WebKitGTK; Chromium's `check()` waits, so the browser tests could not see it.

## 2026-12-27: a new text was locked in its place

The change below began the writing as soon as a text was added. Fabric locks a text while it is
written, and arrows and Delete go to the letters, so the new text could not be moved or deleted. Now
the first letter begins the writing. A press outside the picture ends it: before, the text stayed
locked with the focus elsewhere. Also tried in WebKitGTK through its WebDriver, not only Chromium.

## 2026-12-27: writing in the picture

Fabric sets `selectable = false` on a text while it is being written. The sync after each change
took that for a layer with nothing to grab and dropped the selection, which ended the writing at the
first key. Two more things came to light behind it: an emptied text was given a space in the middle
of the writing, and leaving a text counted as moving it, which made an extra undo step.

## 2026-12-27: drop-down lists drawn by the app

WebKit on a Mac draws a `<select>` in the system's look and passes over `min-height`, so the lists
were lower than the controls beside them. The browser tests run in Chromium, which honours it, and
saw nothing. Every list now goes through `components/Select.jsx` with `appearance: none`; the test
asks for that, since it cannot see the height a Mac gives.

## 2026-12-27: Undo shows what it did

From Selkeä's Motion and Messages. `stepChange` compares the two states and gives the words and the
layers; the flash is drawn over the canvas on the page, so it can never be in an exported file. The
Undo or Redo in a message is the plain command, so the message goes at the next change: it would
take back something else then. Left out: Selkeä's coloured strip over a deleted row (made for long
lists; here the layer is also seen to leave the picture) and an animation setting of our own (the
app follows the system's Reduce motion).

## 2026-12-27: version 26.12.27.1

Releases #233 to #238. On a real Mac an installed test version (322) updated itself over the beta
channel, once its feed address was pointed at GitHub Pages with `defaults write`; before that GitHub
answered 429 again. Installed 26.12.26.1 still reads the old address, so a check there can fail and
has to be tried again. Tag `v26.12.27.1` is created by hand.

## 2026-12-27: Person 1, not Host and Guest

The default names guessed who hosts, and were saved in the project in the language of that day.
Projects are now version 3: opening an older one renames Host, Guest and their Finnish names once,
and "Person n" follows the app's language. A show preset has no version, so those role names in one
are always passed over; someone who wants "Host" in every episode has to use another word.

## 2026-12-27: small pictures in the layers list

A row starts with what the layer looks like: the whole photo, and after a removal all that was cut
out, without its empty edges. The first version showed the head of the person who reaches highest;
with two people in a cutout that was a guess, and the owner asked for the picture itself. It is
drawn once at 96 × 64 pixels, not a 2560-pixel photo per row. Text layers and Graphics keep their
icon: a white headline in 32 pixels says less than its name.

## 2026-12-27: the update feed is on GitHub Pages

A check for updates failed on a real Mac: raw.githubusercontent.com answered 429 (too many
requests from that network). The feed is now https://ollisulopuisto.github.io/youthumber/appcast.xml,
served from the same `appcast` branch. Versions up to 26.12.26.1 and test version 322 still read
the raw address, so the branch stays. A push with the workflow token starts no Pages build:
`appcast.yml` asks for one and fails if the new feed is not live in about five minutes.
The first test version from main (26.12.26.1.322) was published and is in the feed on the beta
channel only. Not yet run: the Pages step, and an update from one test version to the next.

## 2026-12-26: test versions as in-app updates

Every green Mac build of main is published as a prerelease (`beta-26.12.26.1.<run number>`), and the
last three are kept. Its item in the appcast has `sparkle:channel` beta, which Sparkle 2 skips
unless the updater's delegate allows it; the choice is in Settings, off by default, in
NSUserDefaults. The fifth number is above the release and below the next, so a tester moves on to
releases by themself. What is merged to main therefore reaches testers, signed, without a tag.
Sparkle does not go back: out of a broken one only by the next one or the release's disk image.
Not yet run: publishing from main, and an update over the beta channel.

## 2026-12-26: menu shortcuts in one column

Our key hints were text at a tab stop, 300 points in; macOS puts real keys in a column of their own
after the widest title, so the two never lined up. Items now have real keys, but only from
NSMenuDidBeginTracking to NSMenuDidEndTracking: bound for good, ⌘Z would undo the project from a
text field and ⌦ would be taken from typing. Not yet seen on a real Mac.

## 2026-12-26: version 26.12.26.1, faster cutouts and Undo in whole steps

Releases #229 and #230. The build with separate signing was tried by hand on the branch: 154
libraries, Sparkle and the app signed by `scripts/sign_app.py`, notarized, and the app installed
from the disk image passed Gatekeeper and its self-test. The `publish` job runs only for a tag, so
this version is its first real run. If it fails, the signed disk image is still in the run's
artifacts. Not yet tried by a person on a Mac: Feather in WebKit, Undo after a removal, and the
new times. Tag `v26.12.26.1` is created by hand.

## 2026-12-25: faster cutouts, and Undo in whole steps

Measured on Linux, so the seconds differ on a Mac: a whole `/remove` request went from 1.6 to
0.3 s for 1080p, from 6.1 to 1.0 s for 12 MP, and from 7.8 to 1.3 s for a 12 MP photo with a
rotation tag (without Vision's and BiRefNet's own time). Most of it was packing PNGs that only go to
the page on the same computer. `choke_edge` gives the same mask as before without Pillow's
MinFilter (12-18 s for a noisy 12 MP mask, now under 1 s). `/grab-frame` no longer runs on the
server's event loop. The page's own fault list: `ctx.filter` does not exist in WebKit, so Feather
is computed in `composite.ts`; progress is out of the project, and a computed result goes into
its edit's undo step (`UndoTree.amend`). Photos,
backgrounds and video frames are now at most 2560 pixels on their longest side (`fitPhoto`, the
owner's decision): the largest export is 1920, and a 4K frame goes from 12.5 to 0.7 MB. The
original is not kept, so a speaker zoomed in very far is softer. Not measured on a real Mac.

## 2026-12-25: the signing keys are where no packages run

The release job ran npm and PyPI packages, and the packaged app, on the machine that held the
Developer ID certificate, the Apple password and the Sparkle key. `build-binaries.yml` now has four
jobs. `build-macos` installs, tests and packages, without keys. `sign-macos` has the keys and runs
only this repository's scripts (`scripts/sign_app.py`, Python's own library) and Apple's and
Sparkle's tools. `check-signed` installs the app from the finished disk image and starts it.
`publish`, for tags only, is the one job that can write to the repository. This protects the keys,
not the app: a bad package can still put something in the app that is then signed. A build now
needs three Mac machines after each other, so it waits longer for free ones.

## 2026-12-25: unused code removed

Each item was checked before it went: no caller in the app, or a condition that is never true.
The largest is BiRefNet through ONNX Runtime. The server uses BiRefNet only where Vision is, on a
Mac, and there it always runs in PyTorch, so `onnxruntime` is no longer a dependency. The self-test
now tests PyTorch on every Mac, also when it is missing altogether. Others: the mask's `invert`
(it never had a control), submenus and check marks in the native menu, photos as Blobs, the mock
remover and the helpers that only tests called. The tests for shows now go through the functions
the app uses. `autoprefixer` added only `-moz-column-gap` and `-o-object-fit`, which no browser that
runs Tailwind 4 needs. Kept, though little used: the actions API, `uvicorn[standard]`,
`scripts/apple_silicon_remover.py`, the benchmark, and the archive step of `build_binaries.py`.

## 2026-12-25: version 26.12.25.1, a smaller app and a second security audit

Releases #226 and #227. The disk image went from 274.7 to 148.5 MB: unused parts of transformers,
ONNX Runtime and PyTorch's compiler are left out, libraries are stripped, and the image is LZMA.
`torch_shm_manager` has to stay, or PyTorch does not import; `--self-test` found that. The audit's
fixes: the page gets five named functions (pywebview also called `_write`), the app's server takes
only its own page, the model's code has a cache of its own, imported projects are checked, Sparkle
is 2.11.1, and the build tools have fixed versions. Still open: the release job installs packages
on the machine that then gets the signing keys. Not yet tried on a real Mac, nor has Sparkle 2.11.1
updated a real installation. 26.12.24.2 was not released; its changes are in this version.
Tag `v26.12.25.1` is created by hand.

## 2026-12-24: version 26.12.24.2, the studio fonts and a check before export

Releases #224. The studio fonts had never loaded in the app since the content security policy came
(2026-11-09): it refused the inline `onload` in `index.html`. The policy is now in
`youthumber/csp.py`, and the browser tests run under it. `@imgly/background-removal` (AGPL-3.0) is
gone, so the web version has no background removal. New: Check picture, Safe areas and Fit inside,
after ideas from OpenTempl, CreatorCanvas and OpenDesign. The first try on a real Mac showed pywebview's
English Edit and View next to ours: pywebview titles the submenu and not the item, and the tests'
stand-in had titled both. What's new also showed raw Markdown. Both are fixed before the tag.
Tag `v26.12.24.2` is created by hand.

## 2026-12-24: version 26.12.24.1, fixes found by tests in a browser

Releases #222: exports are 1920 px wide, compact controls have their height, photos do not share
cutouts, and the headline waits for its font. `browser-tests/` runs the built app in Chromium in
CI. A security audit led to three fixes: the server refuses other sites' requests (Host and
Origin), ffmpeg opens only real containers, and the workflows pin every action and keep the token
off the disk. Not yet tried on a real Mac. 26.12.23.4 was not released; its changes are in this version.
Tag `v26.12.24.1` is created by hand.

## 2026-12-23: version 26.12.23.4, basic commands in the top row

Releases #220: Projects, Commands and Settings are in the top row on every step, and the
selection bar follows the picture when the toolbar changes height (`watchPlace`). Checked in
Chromium only, not yet on a real Mac. Tag `v26.12.23.4` is created by hand.

## 2026-12-23: version 26.12.23.3, controls beside the picture

Releases #218: Selkeä's decisions of 2026-12-23 (soft buttons, controls on a surface of their
own, quiet layer rows, white marks on the picture) and the fix for the bar that covered the
rotate handle in 26.12.23.2. `controlsAndContent.test.jsx` holds the rules. Not yet tried on a
real Mac. Tag `v26.12.23.3` is created by hand.

## 2026-12-23: version 26.12.23.2, Finnish, settings and density

Releases #216 together with #215. Version 26.12.23.1 was never tagged, so this is the
first release with Selkeä. Words live in `src/i18n`, the native side's few in
`youthumber/words.py`. Not yet tried on a real Mac: the Finnish menu bar, Settings… in
the app menu and the language macOS gives the page. Tag `v26.12.23.2` is created by hand.

## 2026-12-23: version 26.12.23.1, aligned with Selkeä

The interface takes its colours, radii, shadows and type from Selkeä. `src/styles/selkea-tokens.css`
is Selkeä's `tokens-vars.css` copied as it is; `index.css` maps it to Tailwind and removes the stock
scales; `content-tokens.css` holds what is drawn on the user's picture. `selkeaTokens.test.ts` and
`uiSmells.test.ts` are Selkeä's checks 1 to 3. Not done: locale files and Finnish (check 4),
a choice of density and 32 px controls, Title Case on the page's own buttons, a hint and an icon for
every command (check 5). Tag `v26.12.23.1` is created by hand.

## 2026-12-16: version 26.12.16.1

Bump for a fresh signed Mac build with #182 (faster person-mask cleanup), the Dependabot updates
#183 to #186 and #187 (retry a transient `hdiutil convert` failure; main builds on c6c0310 and
aab761b had failed in Create DMG, the main build after #187 passed). Tag `v26.12.16.1` is
created by hand; the proxy blocks tag creation from the session.

## 2026-12-07: version 26.12.7.2

The 26.12.7.1 main build failed the app self-test: the all-uv bump (#175) added `kernels`, which
transformers 5 needs, and the frozen app lacked its data files. #178 adds `kernels` to the
PyInstaller collect-all list. This bump is the release after that fix; `v26.12.7.1` was tagged on
the broken commit and has no release. Tag `v26.12.7.2` is created by hand.

## 2026-12-07: version 26.12.7.1

Bump for a fresh signed Mac build with #176 (plain UI copy, guarded by `src/test/uiSmells.test.ts`)
and the Dependabot updates #173 to #175. The tag `v26.12.7.1` is created by hand; the proxy blocks
tag creation from the session.

## 2026-12-05: version 26.12.4.3

Bump for a fresh signed Mac build with #165 to #169 (drop feedback and auto-scan, drop on a
speaker card, duplicate headline, compact font list, show presets keep logos and texts). The
tag `v26.12.4.3` is created by hand; the proxy blocks tag creation from the session.

## 2026-12-04: version 26.12.4.2 (hand-painted mask layer)

Bump for a fresh signed Mac build with #161 (hdiutil detach retry), #162 (nightly macOS
tests) and #163 (hand-painted mask layer). Tag `v26.12.4.2` is created by hand; the
proxy blocks tag creation from the session.

## 2026-12-04: ffmpeg fallback for containers AVFoundation cannot play (#152)

Branch `ffmpeg-fallback-152`. AVFoundation stays first. A file it cannot play
(no playable video track) is read with a system ffmpeg and ffprobe, one fast-seek
frame per sampled timestamp (`-ss` before `-i`, one PNG, scaled to 1280 for the
scan, full size for the picked frame). No transcode, no remux. The suffix lists
(server, window drop, picker) gain .mkv .webm .avi and similar, not .ts (also
TypeScript). No ffmpeg: the scan fails with a message that says to install it.
ffmpeg is looked up on PATH and in the Homebrew and MacPorts directories, since a
Finder-launched app has a minimal PATH.

Test-first: tests/test_ffmpegframes.py was red on its own assertions against a stub.
Checked on Linux with a real 120 s 1080p h264 .mkv: 24 frames in 2.3 s.
Not verified: the macOS path (AVFoundation playability check, PNG to CGImage,
Vision on ffmpeg frames), real footage timing on a Mac, the Dock icon drop,
bundling ffmpeg in the DMG.

## 2026-12-01: Bump to 26.12.1.2

Branch `chore/bump-26.12.1.2`. Align version metadata to 26.12.1.2 and add the
release changelog heading. Covers the cross-spawn 7.1.2 security update (#150,
GHSA-ghv9-86vm-4v8m); no other changes.


## 2026-12-01: Bump to 26.12.1.1

Branch `chore/bump-26.12.1.1`. Align the frontend/Python/lock version metadata
to 26.12.1.1 and add the matching release changelog heading so the morning
workflow accepts the build. No code changes; dependency-only merges since
26.11.29.1 (#145, #147).


## 2026-11-25: Mac shortcut modifier ownership

Prepared a separate PR for kb-audit-youthumber. Existing SHORTCUTS remains the
single registry for dispatch, hints, help and native-menu command mapping.
On Mac the shared matcher rejects physical Control, including Control+Command,
so Control-K/E reach focused text fields. Command equivalents stay assigned;
other-platform compatibility and existing input/modal guards are unchanged.

Failing-first regression reproduced Control-K incorrectly opening the palette.
Focused shortcut/command tests: 57 pass. Full frontend suite: 397 pass;
typecheck and production build pass; lint has 19 existing warnings, no errors.
Own adversarial review RAN: traced App keydown dispatch, command registry,
native-menu bridge, help/tooltip/aria consumers and modifier/typing rules.
No open findings. No physical Mac runtime or packaged acceptance test here.
Local npm10 needed legacy-peer-deps for the existing lockfile; no dependency
resolution change included. Existing CI uses Node24, and must pass before merge.


## 2026-11-21: offline action transport

Branch: `feat/offline-action-stdin`. Scope: the agent/CLI automation roadmap,
limited to the already-existing project action engine. No GUI, HTTP listener,
remote provider, image rendering or job system changes.

Added process-level regressions before the implementation: stdin continuation,
long inline input, invalid shapes, size/action limits, mode conflicts and catalog
parity. Initial run: 23 failed, 1 passed. The old CLI already supported discovery
and file/inline actions, so this work does not claim a new action engine or full
roadmap completion. Version metadata is aligned for a fresh release.

Own adversarial review found two further failure paths: numeric exponent overflow
in action parameters and escaped lone Unicode surrogates during stdout encoding.
Added failing process regressions for both, then fixed error handling/serialization.
Full Python 3.13 suite before those additions: 194 passed, 16 platform skips.
Ruff lint and format checks passed. Mac runtime, GUI and packaged DMG not run here.

Independent pre-push review confirmed the overflow/output-encoding issues already
fixed, and found stdin still depended on locale. A new process test reproduced it
under PYTHONIOENCODING=ascii; stdin now reads bounded UTF-8 bytes. Added exact
1 MiB/100-action acceptance, invalid file/inline JSON, and late-step-failure tests.
Clarified parameter aliases, explicit null handling, and argparse usage errors.

Devin found bracket-prefixed relative filenames regressed. Added two failing
process tests, then restored existing-file precedence with an ENAMETOOLONG-only
fallback for long inline JSON. All file reads remain bounded.

## 2026-11-21: further review follow-up

Three process regressions reproduced the pasted findings: early-closed stdout,
process-substitution paths, and continuation of an embedded-photo project above
1 MiB. Fixed all three. Input remains finite at 64 MiB; exactly-limit input is
tested. FIFO/process-substitution paths use the same bounded byte reader.
Full Python 3.13 suite: 206 passed, 16 platform skips. Frontend: 396 tests passed,
lint, typecheck and production build passed. Local Chrome editor smoke checked
landscape/portrait canvas, headline edit, layout selection, save/reload, JPG
1920x1080 and PNG 1280x720 exports. Screenshots and exported pixels inspected.
This was not the entire CONTRIBUTING interactive matrix: native Mac webview,
all image-upload routes, shortcut actions, all browsers, model downloads and
packaged DMG were not verified. No full-GUI coverage claim is made.

Devin follow-up: a directory named like inline JSON could shadow the batch.
Added a failing process test, then limited path precedence to regular files and
FIFOs using one stat call. Existing file, process-substitution and long-inline
regressions remain in the suite.

Devin Windows follow-up: reproduced WinError 123 filename probe rejecting valid
inline JSON. Only that Windows error now falls through; permission errors still
fail closed. Two new tests, full suite 209 passed and 16 platform skips.

App-only Devin note recovered: the early-closed-pipe regression left a closed
stdout handle attached when calling communicate. Windows starts reader threads
for non-None handles, unlike the POSIX implementation. Detach the intentionally
closed pipe before communicate; preserve the exit-code and empty-stderr checks.
This changes the test harness only. Native Windows execution not available here.
Full GUI matrix remains incomplete; the prior Chromium smoke is not a substitute.

## 2026-11-21: Free-only security pilot

Review: Instinct, branch `agent/security-pilot-free`, isolated security-pilot worktree. Adds report-only, pinned scanners and weekly staggered public-hosted runs. See `docs/security-pilot.md` for coverage, output and limits. No app behavior/version change, fixes, releases, private CI, or merges.

Security pilot review follow-up: include merge-resolution patches, tolerate null RustSec advisory warnings, fix native Go scan tags, and conform to repository lint. Added two regressions (both failed against the old implementation). CodeQL pin resolves in hosted CI; no change based solely on an external 404 claim.


## Security advisory fixes, 2026-11-21

Branch: `agent/security-advisory-fixes`. Owner: Instinct. Status: Review pending.

Refresh the lockfile to remove the five npm advisory records without changing application code or direct dependency ranges. ESLint and its maintained parser dependency graph supply the patched minimatch. No merge or release is requested.


<details><summary>Verification and limits</summary>

- npm audit --package-lock-only: five moderate affected packages before, zero after, using npm 12.2.3. No force or app-facing major bump. The maintained ESLint update includes minimatch 10 to 11 internally, rather than overriding ESLint internals.
- Clean install with npm 12.2.3 passes. Devin correctly identified a new npm 10 lock validation failure from the optional TypeScript 7.1 peer. Regenerated with npm 10; npm 10 dry-run validation now passes.
- Lint passes with 19 warnings; typecheck and production build pass. The full Vitest run exceeded a 35-second local limit, not a pass; hosted CI remains the completion check.
- No Python dependencies, scanner-pilot files, native packaging, releases or visuals changed. Native Mac/desktop and optional AI inference were not tested.
- Own review: inspected all lock changes and confirmed direct dependency ranges unchanged. Devin review requested separately.

</details>

Main sync: preserved both independent WORK-LOG.md additions on conflict; retained
main's merged package-lock dependency security update and security-pilot files.
No main feature or dependency change was dropped. Fresh CI and Devin required.

## 2026-11-22: focused Windows CLI pipe coverage

Added a GitHub-hosted windows-latest job for the existing early-closing-pipe
process regression. It uses Python 3.13 with only pytest and Pydantic (versions
matching uv.lock), not the full GUI/ML environment. The job follows the existing
backend changed-path filter and feeds the CI required aggregator, so a failed or
cancelled Windows regression blocks the gate. Ten-minute timeout, no artifacts,
no dependency cache upload, and no larger or self-hosted runner.

Consumer trace: the test starts the real offline CLI in a child interpreter;
__main__ routes to action_cli, whose actions import requires Pydantic. The test
closes stdout, detaches the closed handle before communicate, then checks exit 0
and empty stderr. The added job exercises the Windows reader-thread path rather
than mocking it. Local Python 3.13 with the exact minimal dependency command:
1 passed on Linux. Native Windows execution awaits hosted CI. No production,
version, packaging, or browser-matrix changes. Full GUI coverage remains open.

Native Windows CI reproduced a real output failure: the closed consumer raises
OSError EINVAL at the stdout write, not BrokenPipeError. Six injected-error cases
were added first (three failed). Output handling now accepts Windows EINVAL or
BrokenPipeError only at output write/close; other errors and non-Windows EINVAL
still propagate. The Windows job explicitly disables setup-uv cache handling.

## 2026-11-29: palette Option-digit rows

Branch `feat/palette-option-rows`. Checked current main, all open/recent PRs and
branches before building; no overlapping palette implementation. Cmd+K remains
the same palette. Add outlined Enter/Option2..9 row pills and physical Option-digit
activation of the current filtered rows before search text insertion. Disabled
rows keep their positions but do not run; repeats and missing rows are consumed.
Other modifier chords and IME composition are left alone. Existing selection,
arrow navigation, Enter and editor shortcuts remain unchanged outside the palette.

Consumer trace and own adversarial review: paletteCommands/searchCommands produce
the exact rendered order; disabled state is checked again at execution; capture
handler cancels default text and stops the event reaching App's window listener.
App already suppresses editor shortcuts while any palette is open. No native-menu
or global shortcut matcher changes. Six interaction tests failed first, seven
pass after the change. Full frontend suite: 404 passed. Lint: zero errors, 19
existing warnings; typecheck and production build passed. Actual Chromium editor
smoke: filtered Option2 saved a project, Option8 added text, no page exceptions;
full and filtered palette screenshots inspected. Mac physical keyboard, native
webview and packaged DMG were not tested. No claim of full CONTRIBUTING matrix.

Clean npm ci also reproduced an existing main lockfile defect: the optional native
TypeScript peer now resolved by the lint dependency was missing. Lock-only npm
install adds just that optional peer subtree, leaving direct ranges and all
existing resolved versions intact. Clean npm ci then passes without legacy flags;
lint, typecheck and focused 64 tests pass after that clean install. Version bump
is a separate PR; this feature is not authorized for merge without a fresh yes.


## 2026-11-29: separate version bump

Branch `chore/bump-26.11.29.1`, stacked on the palette feature PR. Align the
frontend/Python/lock version metadata to 26.11.29.1 and add the matching release
notes. No tag, release or packaged build created. Merge only after the feature
and with user approval; retarget to main after the feature merges.

## 2026-12-04: version bump for a signed Mac build

Bump to 26.12.4.1 (pyproject, package.json and lock, uv.lock) with release notes for the
design pass and the shortcut registry work that landed after v26.12.1.2. Tag v26.12.4.1
only after this merges, on the merge commit, and only on the owner's word.

## 2026-12-18: Sparkle update support

Branch `claude/sparkle-updates`, following the owner-wide convention from the Kuulas
reference (read from its main: fetch_sparkle.sh, sparkle_public_key.py, sparkle_env.sh,
sparkle_item.py, make_appcast.py, appcast.yml, build_dmg.sh).
- Sparkle 2.6.4, sha256-pinned (`scripts/fetch_sparkle.sh`), in `Contents/Library/Frameworks`
  (packagers sign `Contents/Frameworks` in parallel and race Sparkle), XPC services removed,
  signed inside-out: Autoupdate, Updater.app, framework, then verified.
- Public key derived at build time from secret `SPARKLE_ED_PRIVATE_KEY` (never committed).
  No secret: build passes, "updates off".
- Release job signs the notarised DMG with `sign_update`, uploads `sparkle.json`; workflow
  `appcast.yml` writes `appcast.xml` to the `appcast` branch on release events.
- CFBundleVersion is the CalVer (always increasing); selftest checks the framework loads.
- Not verified on macOS here: only a CI build and two published keyed releases will prove it.
  The first keyed release must be installed by hand. Owner sets the secret from a Mac.

## 2026-12-18: version bump 26.12.18.1

First release with Sparkle keys (secret `SPARKLE_ED_PRIVATE_KEY` set by the owner). Tag v26.12.18.1 only after
this merges, on the owner's word; check the macOS build's Sparkle steps before publishing.

## 2026-12-18: version bump 26.12.18.2

Second keyed release, for the first real Sparkle update test (26.12.18.1 -> 26.12.18.2).
Tag v26.12.18.2 only after this merges, on the owner's word. First run of the tag build's
changelog release notes and appcast dispatch steps.

## 2026-12-19: version bump 26.12.18.3

Replaces 26.12.18.2, whose tag build failed in Create DMG (hdiutil create "Resource busy")
and published nothing. Tag v26.12.18.2 is to be deleted from the remote by the owner.
Tag v26.12.18.3 only after this merges, on the owner's word.

## 2026-12-20: version bump 26.12.20.1

Rename layers, speaker-card selection, mask refinement on the card, head-size matching
(Apple Vision `/detect-faces`), and the fix for photo swaps re-framing every host.
Tag v26.12.20.1 only after this merges, on the owner's word.

## 2026-12-22: version bump 26.12.22.1

EXIF-rotated phone photos in `/remove` and `/detect-faces`, and hosts placed by hand keep
their place through background removal and photo swaps (#210). Not yet tried on a Mac.
Tag v26.12.22.1 only after this merges, on the owner's word.
