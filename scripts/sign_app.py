"""Sign the finished app with the Developer ID, with Sparkle in it when there is a key.

    APPLE_SIGNING_IDENTITY=... python3 scripts/sign_app.py release/YouThumber.app

Runs on the machine that has the signing keys. The app comes from another one, where
npm and PyPI packages ran, so this uses Python's own library only and starts nothing
from the app. SPARKLE_FRAMEWORK and SPARKLE_PUBLIC_KEY (scripts/sparkle_env.sh) turn
updates on.
"""

from __future__ import annotations

import os
import plistlib
import shutil
import struct
import subprocess
import sys
from pathlib import Path

#: The `appcast` branch, served by GitHub Pages. Versions up to 26.12.26.1 read the same
#: file from raw.githubusercontent.com, so the branch must stay.
FEED_URL = "https://ollisulopuisto.github.io/youthumber/appcast.xml"
_MACHO_64 = b"\xcf\xfa\xed\xfe"
_MACHO_FAT = b"\xca\xfe\xba\xbe"
_MH_OBJECT = 1  # a compiler's intermediate file: never loaded, and cannot be signed
#: Each path is about 150 characters, and a command may be 1 MB long on macOS.
_PER_COMMAND = 100


def _codesign(targets: list[Path], identity: str, run) -> None:
    run(
        ["codesign", "--force", "--options", "runtime", "--timestamp"]
        + ["--sign", identity, *map(str, targets)],
        check=True,
    )


def _is_library(path: Path) -> bool:
    if path.is_symlink() or not path.is_file():
        return False
    with path.open("rb") as f:
        head = f.read(16)
    if head[:4] == _MACHO_FAT:
        return True
    return (
        head[:4] == _MACHO_64
        and len(head) == 16
        and struct.unpack("<I", head[12:])[0] != _MH_OBJECT
    )


def _refuse_links(app: Path) -> None:
    """What is written into the app must stay in it."""
    contents = app / "Contents"
    for path in (app, contents, *contents.iterdir()):
        if path.is_symlink():
            raise SystemExit(f"{path.name} is a link; the app was not signed")


def bundle_sparkle(
    app: Path,
    framework: Path | None,
    public_key: str,
    identity: str,
    run=subprocess.run,
) -> bool:
    """Embeds Sparkle.framework and stamps the update settings into Info.plist.

    Inert (returns False) without the framework or a public key. The framework goes
    to Contents/Library/Frameworks, not Contents/Frameworks, where packagers sign in
    parallel and race Sparkle's nested code. An app outside the sandbox needs no XPC
    services. Nested code is signed inside-out, without --deep, before the caller signs
    the outer app.
    """
    key = public_key.strip()
    if not key or framework is None:
        print("==> Sparkle skipped (no public key or framework): updates off.")
        return False
    target = app / "Contents" / "Library" / "Frameworks" / "Sparkle.framework"
    target.parent.mkdir(parents=True, exist_ok=True)
    run(["ditto", str(framework), str(target)], check=True)
    version = target / "Versions" / "B"
    # The pinned distribution points the top-level XPCServices link at the
    # versioned directory. Remove both so the signed app has no dangling link.
    for xpc in (target / "XPCServices", version / "XPCServices"):
        if xpc.is_symlink():
            xpc.unlink()
        elif xpc.exists():
            shutil.rmtree(xpc)
    for item in (version / "Autoupdate", version / "Updater.app", target):
        _codesign([item], identity, run)
    run(["codesign", "--verify", "--deep", "--strict", str(target)], check=True)
    licence = framework.parent / "LICENSE"
    if licence.exists():
        dest = app / "Contents" / "Resources" / "licenses" / "sparkle"
        dest.mkdir(parents=True, exist_ok=True)
        shutil.copy(licence, dest / "LICENSE")
    plist_path = app / "Contents" / "Info.plist"
    info = plistlib.loads(plist_path.read_bytes())
    info["SUFeedURL"] = FEED_URL
    info["SUPublicEDKey"] = key
    info["SUEnableAutomaticChecks"] = True
    plist_path.write_bytes(plistlib.dumps(info))
    print("✓ Sparkle bundled.")
    return True


def sign(
    app: Path,
    identity: str,
    framework: Path | None,
    public_key: str,
    run=subprocess.run,
) -> None:
    """Signs from the inside out: the libraries, Sparkle, then the app around them."""
    _refuse_links(app)
    launchers = app / "Contents" / "MacOS"  # signed with the app itself
    libraries = [
        path
        for path in sorted((app / "Contents").rglob("*"))
        if launchers not in path.parents and _is_library(path)
    ]
    for start in range(0, len(libraries), _PER_COMMAND):
        _codesign(libraries[start : start + _PER_COMMAND], identity, run)
    print(f"✓ {len(libraries)} libraries signed.")
    bundle_sparkle(app, framework, public_key, identity, run)
    _codesign([app], identity, run)


def main() -> None:
    identity = os.environ.get("APPLE_SIGNING_IDENTITY", "")
    if not identity:
        raise SystemExit("APPLE_SIGNING_IDENTITY is not set")
    if len(sys.argv) != 2:
        raise SystemExit("usage: sign_app.py <YouThumber.app>")
    framework = os.environ.get("SPARKLE_FRAMEWORK")
    sign(
        Path(sys.argv[1]),
        identity,
        Path(framework) if framework else None,
        os.environ.get("SPARKLE_PUBLIC_KEY", ""),
    )


if __name__ == "__main__":
    main()
