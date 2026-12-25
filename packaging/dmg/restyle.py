"""Apply direction A before signing/notarizing a DMG. macOS system tools only."""

from __future__ import annotations

import argparse
import os
import plistlib
import re
import shutil
import subprocess
import sys
import tempfile
import time
from pathlib import Path

# Finder owns both real icons and their labels. None are painted into welcome.png.
APPLESCRIPT = """on run argv
    set rootPath to item 1 of argv
    set appName to item 2 of argv
    tell application "Finder"
        set rootFolder to POSIX file rootPath as alias
        open rootFolder
        set w to container window of rootFolder
        set current view of w to icon view
        set toolbar visible of w to false
        set statusbar visible of w to false
        set bounds of w to {80, 80, 855, 620}
        set opts to icon view options of w
        set arrangement of opts to not arranged
        set icon size of opts to 128
        set text size of opts to 16
        -- Preserve a matching colour if Finder uses it beyond the picture.
        -- The large picture, not this fallback, is the primary coverage method.
        set background color of opts to {5911, 6682, 8224}
        set picturePath to rootPath & "/.background/welcome.png"
        set background picture of opts to POSIX file picturePath
        set position of item appName of rootFolder to {199, 247}
        set position of item "Applications" of rootFolder to {576, 247}
        close w
        open rootFolder
        delay 2
        set bounds of container window of rootFolder to {80, 80, 855, 620}
        update rootFolder without registering applications
        delay 3
        close container window of rootFolder
    end tell
end run
"""


def run(*args: str) -> bytes:
    executables = {
        "hdiutil": "/usr/bin/hdiutil",
        "osascript": "/usr/bin/osascript",
        "sync": "/bin/sync",
    }
    command = [executables[args[0]], *args[1:]]
    # Fixed system executable, owned flags and paths, never a shell command.
    return subprocess.check_output(command, stderr=subprocess.STDOUT)


DETACH_ATTEMPTS = 5
DETACH_DELAY_SECONDS = 3


def attached_device(image: Path) -> str | None:
    """The disk (/dev/diskN) the image file is attached as, or None when it is not."""
    try:
        images = plistlib.loads(run("hdiutil", "info", "-plist")).get("images", [])
    except (OSError, ValueError, subprocess.SubprocessError):
        return None
    for entry in images:
        if os.path.realpath(entry.get("image-path", "")) != os.path.realpath(image):
            continue
        names = [e.get("dev-entry", "") for e in entry.get("system-entities", [])]
        disks = [
            int(m[1]) for m in (re.fullmatch(r"/dev/disk(\d+)", n) for n in names) if m
        ]
        # An APFS image is its own disk plus a container made from it, numbered later.
        if disks:
            return f"/dev/disk{min(disks)}"
    return None


def detach(mounted: Path, image: Path) -> None:
    """Detach the styling volume and its disk image, retrying a short-lived refusal.

    hdiutil can unmount the volume and still fail to eject the image ("couldn't eject
    disk5 - Resource busy"). CI once took that as detached, and every convert after it
    failed on the attached image. So it is done only when the volume is unmounted and
    the image is no longer attached. A volume that is already gone counts as detached.

    A mounted volume is never forced. An image without one is, as the last attempt: the
    layout was saved and synced before this point, so there is nothing left to lose.
    """
    target, force = str(mounted), []
    for attempt in range(1, DETACH_ATTEMPTS + 1):
        try:
            run("hdiutil", "detach", target, *force)
            return
        except subprocess.CalledProcessError as exc:
            detail = exc.output.decode(errors="replace").strip()
            if not os.path.ismount(mounted):
                device = attached_device(image)
                if device is None:
                    print(f"hdiutil detach said {detail!r}; {mounted} is gone")
                    return
                target = device
                if attempt == DETACH_ATTEMPTS - 1:
                    force = ["-force"]
            if attempt == DETACH_ATTEMPTS:
                # Make the cause visible next time: which images and volumes exist now.
                try:
                    print(run("hdiutil", "info").decode(errors="replace"))
                except (OSError, subprocess.SubprocessError):
                    pass
                raise
            print(
                f"hdiutil detach attempt {attempt}/{DETACH_ATTEMPTS} failed "
                f"({detail!r}); retrying {target} in {DETACH_DELAY_SECONDS}s"
            )
            time.sleep(DETACH_DELAY_SECONDS)


CONVERT_ATTEMPTS = 5
CONVERT_DELAY_SECONDS = 5


def create_image(staging: Path, image: Path, volname: str) -> bytes:
    """Build the first compressed image from a staging folder, retrying a busy disk.

    The v26.12.18.2 tag build failed here ("hdiutil: create failed - Resource busy")
    though the same step passed on main. A failed attempt can leave a partial image and
    hdiutil will not overwrite one, so it is removed before each attempt. After the last
    attempt the error is raised.
    """
    for attempt in range(1, CONVERT_ATTEMPTS + 1):
        image.unlink(missing_ok=True)
        try:
            return run(
                "hdiutil",
                "create",
                "-volname",
                volname,
                "-srcfolder",
                str(staging),
                "-ov",
                "-format",
                "UDZO",
                str(image),
            )
        except subprocess.CalledProcessError as exc:
            if attempt == CONVERT_ATTEMPTS:
                raise
            detail = exc.output.decode(errors="replace").strip()
            print(
                f"hdiutil create attempt {attempt}/{CONVERT_ATTEMPTS} failed "
                f"({detail!r}); retrying in {CONVERT_DELAY_SECONDS}s"
            )
            time.sleep(CONVERT_DELAY_SECONDS)
    raise AssertionError("unreachable")


def convert(writable: Path, final: Path) -> bytes:
    """Compress the styled image. A short-lived "Resource temporarily unavailable" is retried.

    CI failed here twice in three days on main ("hdiutil: convert failed - Resource
    temporarily unavailable") right after the volume was detached, while the disk node
    could still be busy; the identical tag builds passed. Nothing is forced: after the last
    attempt the error is raised and the original image stays untouched. Any partial
    output from a failed attempt is removed before the next one.

    ULMO is LZMA, about a third smaller than zlib (UDZO). It needs macOS 10.15; the app
    needs 12.
    """
    for attempt in range(1, CONVERT_ATTEMPTS + 1):
        # A failed attempt can leave a partial output, and hdiutil will not overwrite one.
        final.unlink(missing_ok=True)
        try:
            return run(
                "hdiutil",
                "convert",
                str(writable),
                "-format",
                "ULMO",
                "-o",
                str(final),
            )
        except subprocess.CalledProcessError as exc:
            if attempt == CONVERT_ATTEMPTS:
                raise
            detail = exc.output.decode(errors="replace").strip()
            print(
                f"hdiutil convert attempt {attempt}/{CONVERT_ATTEMPTS} failed "
                f"({detail!r}); retrying in {CONVERT_DELAY_SECONDS}s"
            )
            time.sleep(CONVERT_DELAY_SECONDS)
    raise AssertionError("unreachable")


def restyle(image: Path, app_name: str, background: Path) -> None:
    if sys.platform != "darwin":
        raise RuntimeError("Finder DMG styling requires macOS; no image was changed")
    image = image.resolve(strict=True)
    background = background.resolve(strict=True)
    if Path(app_name).name != app_name or not app_name.endswith(".app"):
        raise ValueError("Expected the exact top-level .app filename")
    # A sibling temporary directory makes final replacement atomic. A failure at
    # any earlier stage leaves the original DMG intact, including its signature.
    with tempfile.TemporaryDirectory(prefix=".dmg-welcome-", dir=image.parent) as td:
        work = Path(td)
        writable = work / "writable.dmg"
        mounted = work / "mounted"
        mounted.mkdir()
        print(
            run(
                "hdiutil", "convert", str(image), "-format", "UDRW", "-o", str(writable)
            ).decode()
        )
        attached = False
        try:
            result = plistlib.loads(
                run(
                    "hdiutil",
                    "attach",
                    str(writable),
                    "-readwrite",
                    "-nobrowse",
                    "-noautoopen",
                    "-mountpoint",
                    str(mounted),
                    "-plist",
                )
            )
            attached = True
            if not any(
                e.get("mount-point") == str(mounted)
                for e in result.get("system-entities", [])
            ):
                raise RuntimeError("hdiutil did not mount the requested image")
            if not (mounted / app_name).is_dir():
                raise RuntimeError(f"Mounted image is missing {app_name}")
            applications = mounted / "Applications"
            if applications.is_symlink():
                if os.readlink(applications) != "/Applications":
                    raise RuntimeError("Unexpected Applications link target")
            elif applications.exists():
                raise RuntimeError(
                    "Applications exists but is not the expected symlink"
                )
            else:
                applications.symlink_to("/Applications")
            extras = [
                p.name
                for p in mounted.iterdir()
                if not p.name.startswith(".")
                and p.name not in (app_name, "Applications")
            ]
            if extras:
                raise RuntimeError(
                    f"Unexpected visible payload files need an explicit layout: {extras}"
                )
            bg_dir = mounted / ".background"
            if bg_dir.is_symlink():
                raise RuntimeError("Refusing a symlinked background directory")
            bg_dir.mkdir(exist_ok=True)
            picture = bg_dir / "welcome.png"
            if picture.is_symlink():
                raise RuntimeError("Refusing a symlinked background image")
            shutil.copyfile(background, picture)
            script = work / "layout.applescript"
            script.write_text(APPLESCRIPT)
            print(run("osascript", str(script), str(mounted), app_name).decode())
            ds_store = mounted / ".DS_Store"
            if not ds_store.is_file() or ds_store.stat().st_size == 0:
                raise RuntimeError("Finder did not save the layout")
            run("sync")
            detach(mounted, writable)
            attached = False
            final = work / "styled.dmg"
            print(convert(writable, final).decode())
            print(run("hdiutil", "verify", str(final)).decode())
            os.replace(final, image)
        finally:
            if attached:
                # A mounted volume is never forced. Failure is visible.
                detach(mounted, writable)
    print(f"DMG welcome layout saved: {image.name}; sign/notarize only after this step")
    if (
        os.environ.get("DMG_WELCOME_CAPTURE_LOG") == "1"
        and os.environ.get("GITHUB_ACTIONS") == "true"
    ):
        # Evidence runs after atomic replacement, outside the packaging transaction.
        from capture import capture_image

        try:
            capture_image(image)
        except (OSError, RuntimeError, subprocess.SubprocessError) as exc:
            print(f"DMG_WELCOME_CAPTURE_UNAVAILABLE: {exc}")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("image", type=Path)
    parser.add_argument("app_name")
    parser.add_argument("background", type=Path)
    parser.add_argument(
        "--create-from",
        type=Path,
        metavar="STAGING",
        help="first build the image from this folder (retrying a busy disk)",
    )
    parser.add_argument("--volname", default="YouThumber")
    args = parser.parse_args()
    try:
        if args.create_from is not None:
            create_image(args.create_from, args.image, args.volname)
        restyle(args.image, args.app_name, args.background)
    except (OSError, ValueError, RuntimeError, subprocess.SubprocessError) as exc:
        if isinstance(exc, subprocess.CalledProcessError):
            print(exc.output.decode(errors="replace"), file=sys.stderr)
        parser.exit(1, f"DMG styling failed: {exc}\n")


if __name__ == "__main__":
    main()
