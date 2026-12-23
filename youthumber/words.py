"""The words the native side shows itself, in the system's language.

The page has its own words (``src/i18n``) and its own language setting; these are for what
the page never draws: the application menu, file dialogs and errors from saving.
"""

from __future__ import annotations

import locale
import sys

WORDS: dict[str, dict[str, str]] = {
    "en": {
        "check_updates": "Check for Updates…",
        "engine_failed": "YouThumber’s engine didn’t start",
        "timed_out": "It took too long to start.",
        "window_not_ready": "The app window is not ready.",
        "export_failed": "Could not save the export: {error}",
        "export_gone": "That export is no longer waiting.",
        "write_failed": "Could not write {path}: {error}",
        "video_files": "Video files",
        "all_files": "All files",
    },
    "fi": {
        "check_updates": "Tarkista päivitykset…",
        "engine_failed": "YouThumberin moottori ei käynnistynyt",
        "timed_out": "Käynnistys kesti liian kauan.",
        "window_not_ready": "Sovelluksen ikkuna ei ole valmis.",
        "export_failed": "Vientiä ei voitu tallentaa: {error}",
        "export_gone": "Vienti ei enää odota vastausta.",
        "write_failed": "Kohteeseen {path} ei voitu kirjoittaa: {error}",
        "video_files": "Videotiedostot",
        "all_files": "Kaikki tiedostot",
    },
}

#: pywebview's own menu items. Its Edit and View titles are left alone: native_menu.py
#: finds those menus by them and replaces both.
_WEBVIEW_MENU: dict[str, dict[str, str]] = {
    "en": {},
    "fi": {
        "cocoa.menu.about": "Tietoja:",
        "cocoa.menu.services": "Palvelut",
        "cocoa.menu.hide": "Kätke",
        "cocoa.menu.hideOthers": "Kätke muut",
        "cocoa.menu.showAll": "Näytä kaikki",
        "cocoa.menu.quit": "Lopeta",
        "cocoa.menu.fullscreen": "Koko näyttö",
        "cocoa.menu.cut": "Leikkaa",
        "cocoa.menu.copy": "Kopioi",
        "cocoa.menu.paste": "Sijoita",
        "cocoa.menu.selectAll": "Valitse kaikki",
    },
}


def _preferred() -> list[str]:
    if sys.platform == "darwin":
        try:
            from Foundation import NSLocale  # type: ignore[import-not-found]

            return [str(tag) for tag in NSLocale.preferredLanguages()]
        except Exception:  # noqa: BLE001 - no language is worth failing a start over
            return []
    return [locale.getlocale()[0] or ""]


def language(preferred: list[str] | None = None) -> str:
    """The first of the system's languages the app speaks, else English."""
    for tag in _preferred() if preferred is None else preferred:
        code = tag.replace("_", "-").split("-")[0].lower()
        if code in WORDS:
            return code
    return "en"


def text(key: str, **values: object) -> str:
    return WORDS[language()][key].format(**values)


def webview_localization() -> dict[str, str]:
    return dict(_WEBVIEW_MENU[language()])
