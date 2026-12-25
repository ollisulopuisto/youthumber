"""Build script for YouThumber standalone desktop binaries.

Packages the React/Vite web studio and FastAPI backend into standalone
executables / application bundles using PyInstaller.
"""

from __future__ import annotations

import argparse
import os
import platform
import plistlib
import shutil
import subprocess
import sys
import tomllib
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parents[1]
DIST_DIR = ROOT_DIR / "dist"
RELEASE_DIR = ROOT_DIR / "release"
BUNDLE_ID = "io.github.ollisulopuisto.youthumber"
MODEL_PACKAGES = [
    "torchvision",
    "timm",
    "kornia",
    "einops",
    "safetensors",
    "kernels",
]
# transformers has a hook of its own, which leaves its models out.
HOOKS_DIR = ROOT_DIR / "packaging" / "hooks"
# What the Mac app never loads: it cuts out with PyTorch, and downloads its model itself.
MAC_UNUSED = ["onnxruntime", "hf_xet"]
#: Libraries from this size on are worth stripping.
STRIP_FROM_BYTES = 1_000_000
_MACHO_64 = b"\xcf\xfa\xed\xfe"
# Drawn by scripts/make_icon.py. PyInstaller converts the PNG for Windows/Linux.
APP_ICON = (
    ROOT_DIR / "assets" / "YouThumber.icns"
    if sys.platform == "darwin"
    else ROOT_DIR / "public" / "favicon.png"
)


def build_frontend() -> None:
    """Ensures frontend assets in dist/ are built and up to date."""
    print("==> Building frontend web studio via Vite...")
    npm_cmd = shutil.which("npm")
    if not npm_cmd:
        raise RuntimeError("npm is required to build the frontend assets.")
    subprocess.run([npm_cmd, "run", "build"], cwd=ROOT_DIR, check=True)
    if not (DIST_DIR / "index.html").is_file():
        raise RuntimeError(f"Build failed: {DIST_DIR / 'index.html'} not found.")
    print("✓ Frontend build complete.")


def project_version() -> str:
    with (ROOT_DIR / "pyproject.toml").open("rb") as f:
        return tomllib.load(f)["project"]["version"]


FEED_URL = (
    "https://raw.githubusercontent.com/ollisulopuisto/youthumber/appcast/appcast.xml"
)


def sparkle_public_key() -> str:
    """The key comes from the release secret (scripts/sparkle_env.sh); never committed."""
    return os.environ.get("SPARKLE_PUBLIC_KEY", "").strip()


def _sign(target: Path, identity: str | None, run) -> None:
    cmd = ["codesign", "--force", "--options", "runtime"]
    if identity:
        cmd += ["--timestamp", "--sign", identity]
    else:
        cmd += ["--sign", "-"]
    run([*cmd, str(target)], check=True)


def slim(app: Path, identity: str | None, run=subprocess.run) -> None:
    """Takes out what the packaged app carries but never uses. Before the app is signed.

    Local symbols, which only a debugger reads, are a quarter of libtorch. Stripping
    breaks a library's signature, so each one is signed again. The launcher is left
    alone: PyInstaller keeps the Python code at its end.
    """
    contents = app / "Contents"
    # PyTorch's protobuf compiler. One of the two is a link to the other.
    for tools in (contents / "Resources/torch/bin", contents / "Frameworks/torch/bin"):
        if tools.is_symlink():
            tools.unlink()
        elif tools.exists():
            shutil.rmtree(tools)
    for path in sorted((contents / "Frameworks").rglob("*")):
        if path.is_symlink() or not path.is_file():
            continue
        if path.stat().st_size < STRIP_FROM_BYTES:
            continue
        with path.open("rb") as f:
            if f.read(4) != _MACHO_64:
                continue
        run(["strip", "-x", str(path)], check=True)
        _sign(path, identity, run)


def bundle_sparkle(
    app: Path,
    framework: Path | None,
    public_key: str,
    identity: str | None,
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
        _sign(item, identity, run)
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


def stamp_version(app: Path) -> None:
    """Puts the CalVer version and the languages in Info.plist, and restores the signature."""
    plist_path = app / "Contents" / "Info.plist"
    info = plistlib.loads(plist_path.read_bytes())
    info["CFBundleShortVersionString"] = project_version()
    info["CFBundleVersion"] = project_version()
    # macOS runs the app, and tells the page its language, in one of these.
    info["CFBundleDevelopmentRegion"] = "en"
    info["CFBundleLocalizations"] = ["en", "fi"]
    plist_path.write_bytes(plistlib.dumps(info))
    identity = os.environ.get("APPLE_SIGNING_IDENTITY")
    if identity:
        # The collected binaries were signed by PyInstaller with this identity.
        # Only the app bundle's outer signature needs to be refreshed here.
        subprocess.run(
            [
                "codesign",
                "--force",
                "--options",
                "runtime",
                "--timestamp",
                "--sign",
                identity,
                str(app),
            ],
            check=True,
        )
    else:
        subprocess.run(
            ["codesign", "--force", "--deep", "-s", "-", str(app)], check=True
        )


def pyinstaller_command() -> list:
    """Builds the PyInstaller command line.

    Every ``--collect-all`` argument must be an *importable* package name:
    PyInstaller warns and collects nothing for anything else, so a wrong name
    silently drops that package's data files from the app. ``webview`` (not
    the distribution name ``pywebview``) carries the JS files the bridge
    injection reads; without them window.pywebview never appears in the
    packaged app, which kills the native menus and every bridge feature.
    """
    data_separator = ";" if sys.platform == "win32" else ":"
    data_arg = f"{DIST_DIR}{data_separator}dist"

    cmd = [
        sys.executable,
        "-m",
        "PyInstaller",
        "--name",
        "YouThumber",
        "--noconfirm",
        "--clean",
        "--icon",
        str(APP_ICON),
        "--distpath",
        str(RELEASE_DIR),
        "--add-data",
        data_arg,
        "--collect-all",
        "webview",
        "--collect-all",
        "uvicorn",
        "--collect-all",
        "fastapi",
        "--collect-all",
        "starlette",
        "--collect-all",
        "PIL",
        "--hidden-import",
        "uvicorn.logging",
        "--hidden-import",
        "uvicorn.loops",
        "--hidden-import",
        "uvicorn.loops.auto",
        "--hidden-import",
        "uvicorn.protocols",
        "--hidden-import",
        "uvicorn.protocols.http",
        "--hidden-import",
        "uvicorn.protocols.http.auto",
        "--hidden-import",
        "uvicorn.lifespan",
        "--hidden-import",
        "uvicorn.lifespan.on",
        "--hidden-import",
        "webview",
    ]

    if sys.platform == "darwin":
        cmd.extend(
            [
                "--windowed",
                "--osx-bundle-identifier",
                BUNDLE_ID,
                "--hidden-import",
                "webview.platforms.cocoa",
                "--hidden-import",
                "Vision",
                "--hidden-import",
                "Quartz",
                "--hidden-import",
                "Foundation",
                "--hidden-import",
                "AVFoundation",
                "--hidden-import",
                "CoreMedia",
            ]
        )
        # BiRefNet's model code is loaded at runtime (see youthumber/matting.py), so
        # PyInstaller can't see what it imports; bundle those packages whole. Without
        # this the app ran but every cutout failed: "torchvision::nms does not exist",
        # "No module named 'kornia'" (2026-09-23). `--self-test` checks for them.
        for package in MODEL_PACKAGES:
            cmd.extend(["--collect-all", package])
        cmd.extend(["--additional-hooks-dir", str(HOOKS_DIR)])
        cmd.extend(["--hidden-import", "transformers"])
        for module in MAC_UNUSED:
            cmd.extend(["--exclude-module", module])
        identity = os.environ.get("APPLE_SIGNING_IDENTITY")
        if identity:
            cmd.extend(["--codesign-identity", identity])
    elif sys.platform == "win32":
        cmd.extend(
            [
                "--windowed",
                "--hidden-import",
                "webview.platforms.winforms",
            ]
        )
    else:  # Linux
        cmd.extend(
            [
                "--onedir",
                "--hidden-import",
                "webview.platforms.gtk",
                "--hidden-import",
                "webview.platforms.qt",
            ]
        )

    cmd.append(str(ROOT_DIR / "launcher.py"))
    return cmd


def run_pyinstaller() -> None:
    """Executes PyInstaller to create the standalone desktop bundle."""
    print("==> Packaging desktop application with PyInstaller...")

    cmd = pyinstaller_command()
    subprocess.run(cmd, cwd=ROOT_DIR, check=True)

    if sys.platform == "darwin":
        app = RELEASE_DIR / "YouThumber.app"
        slim(app, os.environ.get("APPLE_SIGNING_IDENTITY"))
        env_fw = os.environ.get("SPARKLE_FRAMEWORK")
        bundle_sparkle(
            app,
            Path(env_fw) if env_fw else None,
            sparkle_public_key(),
            os.environ.get("APPLE_SIGNING_IDENTITY"),
        )
        stamp_version(app)
    print("✓ PyInstaller build complete.")


def create_archive() -> Path:
    """Creates a compressed archive of the packaged application."""
    print("==> Creating release archive...")
    arch = platform.machine().lower()
    os_name = sys.platform

    if os_name == "darwin":
        app_path = RELEASE_DIR / "YouThumber.app"
        zip_base = RELEASE_DIR / f"YouThumber-macOS-{arch}"
        if not app_path.exists():
            raise FileNotFoundError(f"Expected {app_path} to exist.")
        # Zip macOS .app bundle preserving symlinks and permissions
        zip_path = Path(f"{zip_base}.zip")
        if zip_path.exists():
            zip_path.unlink()
        subprocess.run(
            [
                "ditto",
                "-c",
                "-k",
                "--sequesterRsrc",
                "--keepParent",
                str(app_path),
                str(zip_path),
            ],
            check=True,
        )
        print(f"✓ Created macOS archive: {zip_path}")
        return zip_path
    elif os_name == "win32":
        folder_path = RELEASE_DIR / "YouThumber"
        zip_base = RELEASE_DIR / f"YouThumber-Windows-{arch}"
        archive = shutil.make_archive(str(zip_base), "zip", root_dir=folder_path)
        print(f"✓ Created Windows archive: {archive}")
        return Path(archive)
    else:
        folder_path = RELEASE_DIR / "YouThumber"
        tar_base = RELEASE_DIR / f"YouThumber-Linux-{arch}"
        archive = shutil.make_archive(str(tar_base), "gztar", root_dir=folder_path)
        print(f"✓ Created Linux archive: {archive}")
        return Path(archive)


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Build YouThumber standalone binaries."
    )
    parser.add_argument(
        "--skip-frontend",
        action="store_true",
        help="Skip rebuilding frontend assets with npm",
    )
    parser.add_argument(
        "--skip-archive",
        action="store_true",
        help="Skip compressing into release zip/tar archive",
    )
    args = parser.parse_args()

    if not args.skip_frontend:
        build_frontend()

    run_pyinstaller()

    if not args.skip_archive:
        create_archive()

    print("\n🎉 All binary packaging steps completed successfully!")
    return 0


if __name__ == "__main__":
    sys.exit(main())
