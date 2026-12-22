"""What the Mac looks like, for the page (Selkeä): the accent colour chosen in System
Settings, and whether the system is in dark mode when the window opens.

The page (src/services/systemAccent.js) turns the accent into its colours at the lightness
the themes were tuned for. CSS ``AccentColor`` is not relied on: whether a web view reports
the person's choice is up to the engine, while AppKit's ``controlAccentColor`` is the choice.
"""

from __future__ import annotations

import logging
import sys
from typing import Any

log = logging.getLogger("youthumber.appearance")

#: ``--surface-app`` of the two themes (src/styles/selkea-tokens.css), for the moment before
#: the page has drawn.
LIGHT = "#b4bbc1"
DARK = "#0f1214"


def _byte(component: float) -> int:
    return round(min(1.0, max(0.0, float(component))) * 255)


def system_accent(*, platform: str | None = None, appkit: Any = None) -> str | None:
    """``#rrggbb`` of the system accent in sRGB, or None off macOS or when AppKit cannot
    say. Never raises: without an answer the page keeps its own accent."""
    if (sys.platform if platform is None else platform) != "darwin":
        return None
    try:
        if appkit is None:
            import AppKit as appkit  # type: ignore[import-not-found]
        color = appkit.NSColor.controlAccentColor()
        rgb = color.colorUsingColorSpace_(appkit.NSColorSpace.sRGBColorSpace())
        if rgb is None:
            return None
        parts = (rgb.redComponent(), rgb.greenComponent(), rgb.blueComponent())
        return "#" + "".join(f"{_byte(c):02x}" for c in parts)
    except Exception as exc:  # noqa: BLE001 - any AppKit failure means "no accent"
        log.debug("system accent: %s", exc)
        return None


def window_background(*, platform: str | None = None, appkit: Any = None) -> str:
    """The window's colour until the page has drawn: the page's own in the system's theme."""
    if (sys.platform if platform is None else platform) != "darwin":
        return DARK
    try:
        if appkit is None:
            import AppKit as appkit  # type: ignore[import-not-found]
        defaults = appkit.NSUserDefaults.standardUserDefaults()
        style = defaults.stringForKey_("AppleInterfaceStyle")
    except Exception as exc:  # noqa: BLE001 - a wrong first frame is no reason to fail
        log.debug("system appearance: %s", exc)
        return DARK
    return DARK if str(style or "") == "Dark" else LIGHT
