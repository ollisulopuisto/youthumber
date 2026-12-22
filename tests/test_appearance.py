"""The Mac's own look for the page (Selkeä): the accent colour chosen in System Settings, and
a window that opens in the light or dark the system uses, so it does not flash the other one."""

from __future__ import annotations

from types import SimpleNamespace

import pytest

from youthumber import appearance, gui


class FakeColor:
    def __init__(self, rgb, *, convertible=True):
        self._rgb = rgb
        self._convertible = convertible

    def colorUsingColorSpace_(self, space):
        assert space == "sRGB"
        return FakeColor(self._rgb) if self._convertible else None

    def redComponent(self):
        return self._rgb[0]

    def greenComponent(self):
        return self._rgb[1]

    def blueComponent(self):
        return self._rgb[2]


def fake_appkit(color, style=None):
    def accent():
        if isinstance(color, Exception):
            raise color
        return color

    defaults = SimpleNamespace(stringForKey_=lambda key: style)
    return SimpleNamespace(
        NSColor=SimpleNamespace(controlAccentColor=accent),
        NSColorSpace=SimpleNamespace(sRGBColorSpace=lambda: "sRGB"),
        NSUserDefaults=SimpleNamespace(standardUserDefaults=lambda: defaults),
    )


def test_the_accent_is_read_as_srgb_hex_on_macos():
    appkit = fake_appkit(FakeColor((0.0, 122 / 255, 1.0)))
    assert appearance.system_accent(platform="darwin", appkit=appkit) == "#007aff"


def test_components_outside_zero_to_one_are_clamped():
    appkit = fake_appkit(FakeColor((1.2, -0.1, 0.5)))
    assert appearance.system_accent(platform="darwin", appkit=appkit) == "#ff0080"


def test_no_accent_off_macos_or_when_appkit_fails():
    good = fake_appkit(FakeColor((0.0, 0.5, 1.0)))
    assert appearance.system_accent(platform="linux", appkit=good) is None
    failing = fake_appkit(RuntimeError("boom"))
    assert appearance.system_accent(platform="darwin", appkit=failing) is None
    odd = fake_appkit(FakeColor((0, 0, 0), convertible=False))
    assert appearance.system_accent(platform="darwin", appkit=odd) is None


@pytest.mark.parametrize(("style", "dark"), [("Dark", True), (None, False)])
def test_the_window_opens_in_the_systems_theme(style, dark):
    appkit = fake_appkit(FakeColor((0, 0, 0)), style)
    background = appearance.window_background(platform="darwin", appkit=appkit)
    assert background == (appearance.DARK if dark else appearance.LIGHT)


def test_the_window_opens_dark_where_the_system_cannot_say():
    assert appearance.window_background(platform="linux") == appearance.DARK


def test_the_window_backgrounds_are_the_pages_own():
    css = (gui.Path(__file__).parent.parent / "src/styles/selkea-tokens.css").read_text(
        encoding="utf-8"
    )
    light, dark = css.split('[data-theme="dark"]', 1)
    assert f"--surface-app: {appearance.LIGHT};" in light
    assert f"--surface-app: {appearance.DARK};" in dark


def test_the_bridge_offers_the_accent_to_the_page(monkeypatch):
    monkeypatch.setattr(appearance, "system_accent", lambda: "#e0383e")
    assert gui.DesktopApi().system_accent() == "#e0383e"
