"""The Sparkle release scripts, shared in convention with the Kuulas repository."""

import base64
import importlib.util
import json
from pathlib import Path

SCRIPTS = Path(__file__).resolve().parents[1] / "scripts"


def _load(name: str):
    spec = importlib.util.spec_from_file_location(name, SCRIPTS / f"{name}.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def test_public_key_matches_rfc8032_vector() -> None:
    seed = bytes.fromhex(
        "9d61b19deffd5a60ba844af492ec2cc44449c5697b326919703bac031cae7f60"
    )
    expected = bytes.fromhex(
        "d75a980182b10ab7d54bfed3c964073a0ee172f3daa62325af021a68f707511a"
    )
    module = _load("sparkle_public_key")
    got = module.public_key(base64.b64encode(seed).decode())
    assert base64.b64decode(got) == expected


def test_item_checks_length_and_build(tmp_path) -> None:
    module = _load("sparkle_item")
    dmg = tmp_path / "a.dmg"
    dmg.write_bytes(b"x" * 10)
    sig = "A" * 86 + "=="
    line = f'sparkle:edSignature="{sig}" length="10"'
    item = module.record(dmg, "26.12.18.1", "26.12.18.1", line)
    assert item["file"] == "a.dmg" and item["length"] == 10
    try:
        module.record(dmg, "26.12.18.1", "26.12.18.1", line.replace("10", "11"))
    except SystemExit:
        pass
    else:
        raise AssertionError("length mismatch must stop")


def test_appcast_lists_published_newest_first_and_skips_drafts() -> None:
    module = _load("make_appcast")
    records = {
        "r1": {
            "file": "a.dmg",
            "version": "26.12.16.1",
            "build": "26.12.16.1",
            "edSignature": "S1",
            "length": 5,
            "minimumSystemVersion": "13.0",
        },
        "r2": {
            "file": "a.dmg",
            "version": "26.12.18.1",
            "build": "26.12.18.1",
            "edSignature": "S2",
            "length": 6,
            "minimumSystemVersion": "13.0",
        },
    }

    def rel(n, draft=False):
        return {
            "draft": draft,
            "published_at": "2026-12-18T10:00:00Z",
            "html_url": "u",
            "body": "- thing",
            "assets": [
                {"name": "sparkle.json", "browser_download_url": f"r{n}"},
                {"name": "a.dmg", "browser_download_url": f"d{n}"},
            ],
        }

    xml = module.appcast(
        [rel(1), rel(2), rel(1, draft=True)],
        lambda url: json.loads(json.dumps(records[url])),
    )
    assert xml.count("<item>") == 2
    assert xml.index("26.12.18.1") < xml.index("26.12.16.1")
    assert "YouThumber" in xml


def test_a_test_version_has_a_fifth_number_and_the_beta_channel(tmp_path) -> None:
    module = _load("sparkle_item")
    dmg = tmp_path / "a.dmg"
    dmg.write_bytes(b"x" * 10)
    line = f'sparkle:edSignature="{"A" * 86}==" length="10"'
    item = module.record(dmg, "26.12.26.1.57", "26.12.26.1.57", line)
    assert item["channel"] == "beta"
    assert "channel" not in module.record(dmg, "26.12.26.1", "26.12.26.1", line)


def _releases(builds: dict[str, bool]) -> tuple[list[dict], dict]:
    """(releases, their records) for {build: prerelease}."""
    records = {
        f"r{build}": {
            "file": "a.dmg",
            "version": build,
            "build": build,
            "edSignature": "S",
            "length": 5,
            "minimumSystemVersion": "13.0",
        }
        for build in builds
    }
    return [
        {
            "draft": False,
            "prerelease": pre,
            "published_at": "2026-12-26T10:00:00Z",
            "assets": [
                {"name": "sparkle.json", "browser_download_url": f"r{build}"},
                {"name": "a.dmg", "browser_download_url": "d"},
            ],
        }
        for build, pre in builds.items()
    ], records


def test_a_prerelease_is_offered_only_on_the_beta_channel() -> None:
    """An item without a channel goes to everyone, so the release's own mark is enough."""
    releases, records = _releases({"26.12.26.1": False, "26.12.26.1.57": True})
    beta, stable = (
        _load("make_appcast").appcast(releases, records.get).split("<item>")[1:]
    )
    assert "26.12.26.1.57" in beta
    assert "<sparkle:channel>beta</sparkle:channel>" in beta
    assert "sparkle:channel" not in stable


def test_test_versions_do_not_push_releases_out_of_the_feed() -> None:
    builds = {f"26.12.26.1.{n}": True for n in range(20)} | {"26.12.26.1": False}
    releases, records = _releases(builds)
    xml = _load("make_appcast").appcast(releases, records.get)
    assert xml.count("<sparkle:channel>") == 3
    assert "<sparkle:version>26.12.26.1</sparkle:version>" in xml


def test_release_notes_are_the_versions_own_section() -> None:
    notes = _load("release_notes").notes
    text = "# Log\n\n## [Unreleased]\n\n- new\n\n## [1.2] - d\n\n- old\n\n## [1.1]\n\n- x\n"
    assert notes(text, "1.2") == "- old"
    assert notes(text, "1.2.57", test=True) == "- new"
    # Just after a version was bumped, nothing is unreleased: say what the version has.
    assert notes(text.replace("- new\n", ""), "1.2.57", test=True) == "- old"
    try:
        notes(text, "9.9")
    except SystemExit:
        pass
    else:
        raise AssertionError("a release without a section must stop")


def test_appcast_notes_render_headings_without_hashes() -> None:
    module = _load("make_appcast")
    html = module.notes_html("## What's new\n\n- one\n- two")
    assert "#" not in html
    assert "What&#x27;s new" in html or "What's new" in html
    assert html.count("<li>") == 2


def test_appcast_notes_render_code_without_backticks() -> None:
    html = _load("make_appcast").notes_html("- The library `@a/b<c>` is gone")
    assert "<li>The library <code>@a/b&lt;c&gt;</code> is gone</li>" in html


def test_appcast_fetch_retries_a_refused_connection(monkeypatch) -> None:
    import urllib.error

    module = _load("make_appcast")
    calls = []

    class Response:
        def __enter__(self):
            return self

        def __exit__(self, *exc):
            return False

        def read(self):
            return b"ok"

    def flaky(request, timeout):
        calls.append(1)
        if len(calls) < 3:
            raise urllib.error.URLError("[Errno 111] Connection refused")
        return Response()

    monkeypatch.setattr(module.urllib.request, "urlopen", flaky)
    monkeypatch.setattr(module.time, "sleep", lambda s: None)
    assert module._get("https://example.com/x") == b"ok"
    assert len(calls) == 3
