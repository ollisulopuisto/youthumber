"""Sparkle updates for the packaged Mac app.

Sparkle (https://sparkle-project.org) checks a feed for a newer signed build, shows its
own windows and replaces the app. This module only wires it up:

- it runs in a packaged ``YouThumber.app`` that carries ``Sparkle.framework`` under
  ``Contents/Library/Frameworks`` and whose Info.plist names the feed (``SUFeedURL``, https) and the
  EdDSA public key (``SUPublicEDKey``); the build adds these (``scripts/sign_app.py``);
- anywhere else (Linux, Windows, a source checkout, a build made without a key) it does
  nothing and says why;
- it adds "Check for Updates…" to the application menu and starts Sparkle's own schedule
  of automatic checks;
- test versions, built from every change to the app, are on the feed's ``beta`` channel,
  which Sparkle reads only if the user asked for them in Settings;
- it never raises and never stalls the window: any failure is logged and the app runs
  without updates.

Cocoa is injectable so tests need no Mac.
"""

from __future__ import annotations

import logging
import sys
import threading
from collections.abc import Callable, Mapping
from pathlib import Path
from typing import Any

from . import words

log = logging.getLogger("youthumber.updater")

FRAMEWORK = Path("Contents") / "Library" / "Frameworks" / "Sparkle.framework"

#: Kept alive for the whole run: a collected controller stops checking.
_controller: Any = None
#: Sparkle does not keep its delegate alive; this does.
_delegate: Any = None
_appkit: Any = None
_main_thread: Any = None

#: The channel of the test versions (scripts/make_appcast.py), and the user's choice of them.
CHANNEL = "beta"
_DEFAULTS_KEY = "TestVersions"


def configuration(info: Mapping[str, Any] | None) -> tuple[str, str] | None:
    """(feed URL, public key) from an Info.plist dict, or None when either is missing.

    The feed must be https: an update channel is no place for plain http."""
    if not info:
        return None
    feed = str(info.get("SUFeedURL") or "").strip()
    key = str(info.get("SUPublicEDKey") or "").strip()
    if not feed.startswith("https://") or not key:
        return None
    return feed, key


def _main_bundle() -> tuple[Path | None, Mapping[str, Any] | None]:
    from Foundation import NSBundle  # type: ignore[import-not-found]

    bundle = NSBundle.mainBundle()
    info = bundle.infoDictionary()
    return Path(str(bundle.bundlePath())), dict(info) if info is not None else None


def _add_menu_item(appkit: Any, controller: Any) -> None:
    title = words.text("check_updates")
    menu = appkit.NSApplication.sharedApplication().mainMenu().itemAtIndex_(0).submenu()
    if menu.indexOfItemWithTitle_(title) >= 0:
        return
    item = appkit.NSMenuItem.alloc().initWithTitle_action_keyEquivalent_(
        title, "checkForUpdates:", ""
    )
    item.setTarget_(controller)
    # Right after "About", where Mac apps keep it.
    menu.insertItem_atIndex_(item, 1 if menu.numberOfItems() > 0 else 0)


def _chosen(appkit: Any) -> bool:
    return bool(appkit.NSUserDefaults.standardUserDefaults().boolForKey_(_DEFAULTS_KEY))


def _make_delegate(appkit: Any) -> Any:
    """What Sparkle asks for the channels it may read, on every check."""
    global _delegate
    if _delegate is None:

        class YouThumberUpdaterDelegate(appkit.NSObject):
            def allowedChannelsForUpdater_(self, updater):
                return appkit.NSSet.setWithArray_([CHANNEL] if _chosen(appkit) else [])

        _delegate = YouThumberUpdaterDelegate.alloc().init()
    return _delegate


def test_versions() -> bool | None:
    """Whether the user takes test versions; None when this app does not update itself."""
    return None if _controller is None or _delegate is None else _chosen(_appkit)


def set_test_versions(on: bool) -> bool | None:
    """Keeps the choice and lets Sparkle check anew with it. Returns what is now chosen."""
    if _controller is None or _delegate is None:
        return None
    _appkit.NSUserDefaults.standardUserDefaults().setBool_forKey_(
        on is True, _DEFAULTS_KEY
    )
    _main_thread(lambda: _controller.updater().resetUpdateCycle())
    return _chosen(_appkit)


def install(
    *,
    platform: str | None = None,
    bundle_path: Path | None = None,
    info: Mapping[str, Any] | None = None,
    objc: Any = None,
    appkit: Any = None,
    main_thread: Callable[[Callable[[], None]], None] | None = None,
    timeout: float = 2.0,
) -> str:
    """Starts Sparkle when this is a configured packaged app. Returns what happened:
    ``started``, ``already-started``, ``off-platform``, ``not-packaged``, ``no-framework``,
    ``not-configured`` or ``unavailable``. Never raises."""
    platform = sys.platform if platform is None else platform
    if platform != "darwin":
        return "off-platform"
    if _controller is not None:
        return "already-started"
    try:
        if bundle_path is None or info is None:
            found_path, found_info = _main_bundle()
            bundle_path = found_path if bundle_path is None else bundle_path
            info = found_info if info is None else info
        if bundle_path is None or Path(bundle_path).suffix != ".app":
            return "not-packaged"
        framework = Path(bundle_path) / FRAMEWORK
        if not framework.is_dir():
            return "no-framework"
        if configuration(info) is None:
            log.info("Updates are off: the app names no https feed or public key.")
            return "not-configured"
        if objc is None:
            import objc  # type: ignore[import-not-found]
        if appkit is None:
            import AppKit as appkit  # type: ignore[import-not-found]
        if main_thread is None:
            from PyObjCTools import AppHelper

            main_thread = AppHelper.callAfter
    except Exception as exc:  # noqa: BLE001 - no PyObjC or a broken bundle means no updates, never a crash
        log.warning("Updates unavailable (%s).", exc)
        return "unavailable"

    result = {"state": "unavailable"}
    done = threading.Event()

    def work() -> None:
        global _controller, _appkit, _main_thread
        try:
            objc.loadBundle("Sparkle", {}, bundle_path=str(framework))
            try:
                _make_delegate(appkit)
            except Exception as exc:  # noqa: BLE001 - releases must still reach the app
                log.warning("No choice of test versions (%s).", exc)
            cls = objc.lookUpClass("SPUStandardUpdaterController")
            controller = (
                cls.alloc().initWithStartingUpdater_updaterDelegate_userDriverDelegate_(
                    True, _delegate, None
                )
            )
            _appkit, _main_thread = appkit, main_thread
            _controller = controller
            result["state"] = "started"
            try:
                _add_menu_item(appkit, controller)
            except Exception as exc:  # noqa: BLE001 - the schedule still works without the menu item
                log.warning("Could not add the Check for Updates menu item (%s).", exc)
        except Exception as exc:  # noqa: BLE001 - a framework that will not load must not stall the window
            log.warning("Updates unavailable (%s).", exc)
        finally:
            done.set()

    main_thread(work)
    done.wait(timeout)
    return result["state"]


def _default_load(framework: Path) -> None:
    import objc

    objc.loadBundle("Sparkle", {}, bundle_path=str(framework))
    objc.lookUpClass("SPUStandardUpdaterController")


def check(
    *,
    platform: str | None = None,
    bundle_path: Path | None = None,
    info: Mapping[str, Any] | None = None,
    load: Callable[[Path], Any] | None = None,
) -> list[str]:
    """Self-test: problems with the embedded Sparkle, empty when fine or not applicable.

    A build made with a key must carry a framework that loads; a framework the build
    dropped, or one macOS refuses to load, would leave users on their version for good.
    """
    if (sys.platform if platform is None else platform) != "darwin":
        return []
    if bundle_path is None:
        try:
            bundle_path, info = _main_bundle()
        except Exception:  # noqa: BLE001 - not running in a bundle
            return []
    if bundle_path is None or bundle_path.suffix != ".app":
        return []
    framework = bundle_path / FRAMEWORK
    keyed = configuration(info) is not None
    if not framework.is_dir():
        if keyed:
            return [f"Sparkle.framework is not in the app ({framework})"]
        return []
    try:
        (load or _default_load)(framework)
    except Exception as exc:  # noqa: BLE001
        return [f"Sparkle.framework does not load: {exc}"]
    return []
