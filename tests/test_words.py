"""The native side's own words, and the languages the app declares to macOS."""

from __future__ import annotations

import plistlib
from string import Formatter

import pytest

from scripts import build_binaries
from youthumber import words


def test_every_language_has_every_word_with_the_same_values():
    names = {
        code: {
            key: sorted(f for _, f, _, _ in Formatter().parse(text) if f)
            for key, text in table.items()
        }
        for code, table in words.WORDS.items()
    }
    assert names["fi"] == names["en"]


@pytest.mark.parametrize(
    ("preferred", "expected"),
    [
        (["fi-FI", "en-US"], "fi"),
        (["sv-SE", "fi"], "fi"),
        (["fi_FI"], "fi"),
        (["de"], "en"),
        ([], "en"),
    ],
)
def test_the_first_known_system_language_is_used(preferred, expected):
    assert words.language(preferred) == expected


def test_pywebviews_edit_and_view_keep_the_titles_native_menu_looks_for(monkeypatch):
    monkeypatch.setattr(words, "_preferred", lambda: ["fi-FI"])
    menu = words.webview_localization()
    assert menu["cocoa.menu.quit"] == "Lopeta"
    assert "cocoa.menu.edit" not in menu and "cocoa.menu.view" not in menu


def test_the_app_declares_its_languages(tmp_path, monkeypatch):
    plist = tmp_path / "YouThumber.app" / "Contents" / "Info.plist"
    plist.parent.mkdir(parents=True)
    plist.write_bytes(plistlib.dumps({"CFBundleName": "YouThumber"}))
    monkeypatch.setattr(build_binaries.subprocess, "run", lambda *a, **k: None)
    monkeypatch.setenv("YOUTHUMBER_BUILD", "26.12.26.1.57")
    build_binaries.stamp_version(tmp_path / "YouThumber.app")
    info = plistlib.loads(plist.read_bytes())
    assert info["CFBundleVersion"] == "26.12.26.1.57"
    assert info["CFBundleLocalizations"] == sorted(words.WORDS)
