"""Build-time Sparkle bundling: copy, sign inside-out, stamp Info.plist.

Inert without a public key, so the pipeline stays unchanged until one exists.
"""

import importlib.util
import plistlib
from pathlib import Path


def _load():
    spec = importlib.util.spec_from_file_location(
        "build_binaries",
        Path(__file__).resolve().parents[1] / "scripts" / "build_binaries.py",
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
    return fw


class Recorder:
    def __init__(self):
        self.calls = []

    def __call__(self, cmd, **kw):
        self.calls.append(list(cmd))
        if cmd[0] == "ditto":
            Path(cmd[2]).mkdir(parents=True, exist_ok=True)
            for sub in ("Versions/B/Autoupdate",):
                (Path(cmd[2]) / sub).parent.mkdir(parents=True, exist_ok=True)
                (Path(cmd[2]) / sub).write_text("bin")
            (Path(cmd[2]) / "Versions/B/Updater.app").mkdir(parents=True, exist_ok=True)
            (Path(cmd[2]) / "Versions/B/XPCServices/Downloader.xpc").mkdir(
                parents=True, exist_ok=True
            )


def test_without_public_key_nothing_happens(tmp_path) -> None:
    module = _load()
    app = _app(tmp_path)
    run = Recorder()
    assert module.bundle_sparkle(app, _framework(tmp_path), "", None, run=run) is False
    assert run.calls == []
    assert "SUFeedURL" not in plistlib.loads((app / "Contents/Info.plist").read_bytes())


def test_without_framework_nothing_happens(tmp_path) -> None:
    module = _load()
    app = _app(tmp_path)
    run = Recorder()
    assert module.bundle_sparkle(app, None, "KEY", None, run=run) is False
    assert run.calls == []


def test_stamps_feed_key_and_checks(tmp_path) -> None:
    module = _load()
    app = _app(tmp_path)
    assert module.bundle_sparkle(
        app, _framework(tmp_path), " KEY\n", None, run=Recorder()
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
    module.bundle_sparkle(app, fw, "KEY", None, run=run)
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
    assert run.calls[-1][:4] == ["codesign", "--verify", "--deep", "--strict"]


def test_feed_is_the_appcast_branch(tmp_path) -> None:
    module = _load()
    assert module.FEED_URL == (
        "https://raw.githubusercontent.com/ollisulopuisto/youthumber/appcast/appcast.xml"
    )


def test_public_key_comes_from_the_environment(monkeypatch) -> None:
    module = _load()
    monkeypatch.setenv("SPARKLE_PUBLIC_KEY", " abc \n")
    assert module.sparkle_public_key() == "abc"
    monkeypatch.delenv("SPARKLE_PUBLIC_KEY")
    assert module.sparkle_public_key() == ""


def test_ad_hoc_when_no_identity(tmp_path) -> None:
    module = _load()
    app = _app(tmp_path)
    run = Recorder()
    module.bundle_sparkle(app, _framework(tmp_path), "KEY", None, run=run)
    for c in run.calls:
        if c[0] == "codesign" and "--force" in c:
            assert c[c.index("--sign") + 1] == "-"
            assert "--timestamp" not in c
