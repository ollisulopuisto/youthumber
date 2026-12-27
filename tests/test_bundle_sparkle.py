"""Signing the finished app: its libraries, Sparkle, then the app around them.

Sparkle is left out without a public key.
"""

import importlib.util
import plistlib
import re
import shutil
import subprocess
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]


def _load():
    spec = importlib.util.spec_from_file_location(
        "sign_app", ROOT / "scripts" / "sign_app.py"
    )
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def _app(tmp_path: Path) -> Path:
    app = tmp_path / "YouThumber.app"
    (app / "Contents").mkdir(parents=True)
    (app / "Contents" / "Info.plist").write_bytes(plistlib.dumps({"CFBundleName": "x"}))
    return app


def _framework(tmp_path: Path) -> Path:
    fw = tmp_path / "dl" / "Sparkle.framework"
    v = fw / "Versions" / "B"
    (v / "Autoupdate").parent.mkdir(parents=True)
    (v / "Autoupdate").write_text("bin")
    (v / "Updater.app" / "Contents").mkdir(parents=True)
    (v / "XPCServices" / "Downloader.xpc").mkdir(parents=True)
    (fw / "Versions" / "Current").symlink_to("B", target_is_directory=True)
    (fw / "XPCServices").symlink_to(
        "Versions/Current/XPCServices", target_is_directory=True
    )
    return fw


class Recorder:
    def __init__(self):
        self.calls = []

    def __call__(self, cmd, **kw):
        self.calls.append(list(cmd))
        if cmd[0] == "ditto":
            shutil.copytree(cmd[1], cmd[2], symlinks=True)


def test_without_public_key_nothing_happens(tmp_path) -> None:
    module = _load()
    app = _app(tmp_path)
    run = Recorder()
    assert module.bundle_sparkle(app, _framework(tmp_path), "", "ID", run=run) is False
    assert run.calls == []
    assert "SUFeedURL" not in plistlib.loads((app / "Contents/Info.plist").read_bytes())


def test_without_framework_nothing_happens(tmp_path) -> None:
    module = _load()
    app = _app(tmp_path)
    run = Recorder()
    assert module.bundle_sparkle(app, None, "KEY", "ID", run=run) is False
    assert run.calls == []


def test_stamps_feed_key_and_checks(tmp_path) -> None:
    module = _load()
    app = _app(tmp_path)
    assert module.bundle_sparkle(
        app, _framework(tmp_path), " KEY\n", "ID", run=Recorder()
    )
    info = plistlib.loads((app / "Contents/Info.plist").read_bytes())
    assert info["SUFeedURL"].startswith("https://")
    assert info["SUFeedURL"].endswith("/appcast.xml")
    assert info["SUPublicEDKey"] == "KEY"
    assert info["SUEnableAutomaticChecks"] is True


def test_copies_framework_with_ditto(tmp_path) -> None:
    module = _load()
    app = _app(tmp_path)
    fw = _framework(tmp_path)
    run = Recorder()
    module.bundle_sparkle(app, fw, "KEY", "ID", run=run)
    target = app / "Contents" / "Library" / "Frameworks" / "Sparkle.framework"
    assert ["ditto", str(fw), str(target)] in run.calls


def test_signs_inside_out_with_hardened_runtime(tmp_path) -> None:
    module = _load()
    app = _app(tmp_path)
    run = Recorder()
    module.bundle_sparkle(app, _framework(tmp_path), "KEY", "ID", run=run)
    signed = [c[-1] for c in run.calls if c[0] == "codesign" and "--force" in c]
    names = [Path(p).name for p in signed]
    assert names[-1] == "Sparkle.framework"
    assert names == ["Autoupdate", "Updater.app", "Sparkle.framework"]
    for c in run.calls:
        if c[0] == "codesign" and "--force" in c:
            assert "runtime" in c and "--timestamp" in c and "ID" in c


def test_xpc_services_are_dropped_and_verified(tmp_path) -> None:
    module = _load()
    app = _app(tmp_path)
    run = Recorder()
    module.bundle_sparkle(app, _framework(tmp_path), "KEY", "ID", run=run)
    fw = app / "Contents" / "Library" / "Frameworks" / "Sparkle.framework"
    assert not (fw / "Versions" / "B" / "XPCServices").exists()
    assert not (fw / "XPCServices").is_symlink()
    assert run.calls[-1][:4] == ["codesign", "--verify", "--deep", "--strict"]


def test_feed_is_served_by_github_pages() -> None:
    # raw.githubusercontent.com answers 429 to a network that has fetched much from it.
    assert _load().FEED_URL == (
        "https://ollisulopuisto.github.io/youthumber/appcast.xml"
    )


def test_the_pinned_sparkle_has_the_known_holes_closed() -> None:
    # CVE-2025-10016 (a way to root), CVE-2026-47121, -47122 and -115568. Dependabot does
    # not see this version: a shell script fetches it.
    script = (ROOT / "scripts" / "fetch_sparkle.sh").read_text()
    version = re.search(r'^version="([\d.]+)"$', script, re.MULTILINE)[1]
    assert tuple(map(int, version.split("."))) >= (2, 9, 5)


MACHO = b"\xcf\xfa\xed\xfe" + bytes(8)
LIBRARY = MACHO + b"\x06\0\0\0"
OBJECT = MACHO + b"\x01\0\0\0"


def _built_app(tmp_path: Path) -> Path:
    app = _app(tmp_path)
    for name, data in {
        "MacOS/YouThumber": LIBRARY,
        "Frameworks/torch/lib/libtorch_cpu.dylib": LIBRARY,
        "Frameworks/torch/bin/torch_shm_manager": LIBRARY,
        "Frameworks/fat.so": b"\xca\xfe\xba\xbe" + bytes(12),
        "Frameworks/part.o": OBJECT,
        "Resources/data.bin": bytes(16),
    }.items():
        path = app / "Contents" / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(data)
    (app / "Contents/Resources/libtorch_cpu.dylib").symlink_to(
        "../Frameworks/torch/lib/libtorch_cpu.dylib"
    )
    return app


def test_everything_that_runs_is_signed_and_the_app_last(tmp_path) -> None:
    """macOS refuses to load a library that another team signed, or nobody."""
    app = _built_app(tmp_path)
    run = Recorder()
    _load().sign(app, "ID", _framework(tmp_path), "KEY", run=run)
    signing = [c for c in run.calls if c[0] == "codesign" and "--force" in c]
    for command in signing:
        assert "runtime" in command and "--timestamp" in command
        assert command[command.index("--sign") + 1] == "ID"
    signed = [
        str(Path(arg).relative_to(app.parent))
        for command in signing
        for arg in command
        if arg.startswith(str(tmp_path))
    ]
    libraries = {
        f"YouThumber.app/Contents/Frameworks/{name}"
        for name in (
            "torch/lib/libtorch_cpu.dylib",
            "torch/bin/torch_shm_manager",
            "fat.so",
        )
    }
    assert set(signed[:3]) == libraries
    # The launcher is signed with the app, which has to come after what is inside it.
    assert [Path(name).name for name in signed[3:]] == [
        "Autoupdate",
        "Updater.app",
        "Sparkle.framework",
        "YouThumber.app",
    ]


def test_many_libraries_are_signed_in_a_few_commands(tmp_path) -> None:
    app = _built_app(tmp_path)
    for n in range(200):
        (app / f"Contents/Frameworks/lib{n}.dylib").write_bytes(LIBRARY)
    run = Recorder()
    _load().sign(app, "ID", None, "", run=run)
    assert len(run.calls) < 10
    assert sum(arg.endswith(".dylib") for c in run.calls for arg in c) == 201


def test_an_app_whose_folders_lead_elsewhere_is_refused(tmp_path) -> None:
    """The app comes from a machine that ran other people's packages."""
    app = _built_app(tmp_path)
    (tmp_path / "elsewhere").mkdir()
    (app / "Contents" / "Library").symlink_to(tmp_path / "elsewhere")
    run = Recorder()
    with pytest.raises(SystemExit, match="Library"):
        _load().sign(app, "ID", _framework(tmp_path), "KEY", run=run)
    assert run.calls == []


def test_signing_needs_only_python_itself(tmp_path) -> None:
    """The machine with the keys installs no packages."""
    command = [sys.executable, "-I", "-S", str(ROOT / "scripts" / "sign_app.py")]
    result = subprocess.run(
        [*command, str(tmp_path)], capture_output=True, text=True, env={}, check=False
    )
    assert result.returncode != 0
    assert "APPLE_SIGNING_IDENTITY" in result.stderr
