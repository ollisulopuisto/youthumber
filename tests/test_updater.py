"""Sparkle updates: configured only in a packaged app that carries the framework, a feed
and a public key; never raises, never stalls the window. No Mac needed: Cocoa is injected."""

import sys
from pathlib import Path
from typing import ClassVar

import pytest

from youthumber import updater

FEED = "https://example.test/appcast.xml"
KEY = "c2FtcGxlLXB1YmxpYy1rZXktMzItYnl0ZXMtbG9uZw=="
INFO = {"SUFeedURL": FEED, "SUPublicEDKey": KEY}


class FakeMenuItem:
    def __init__(self, title="", action=None):
        self.title, self.action, self.target = title, action, None

    @classmethod
    def alloc(cls):
        return cls()

    def initWithTitle_action_keyEquivalent_(self, title, action, key):
        self.title, self.action = title, action
        return self

    def setTarget_(self, target):
        self.target = target


class FakeMenu:
    def __init__(self, titles=("About YouThumber", "Quit YouThumber")):
        self.items = [FakeMenuItem(t) for t in titles]

    def indexOfItemWithTitle_(self, title):
        return next((i for i, m in enumerate(self.items) if m.title == title), -1)

    def insertItem_atIndex_(self, item, index):
        self.items.insert(index, item)

    def numberOfItems(self):
        return len(self.items)


class FakeObject:
    @classmethod
    def alloc(cls):
        return cls()

    def init(self):
        return self


class FakeSet:
    @staticmethod
    def setWithArray_(items):
        return set(items)


class FakeDefaults:
    values: ClassVar[dict] = {}

    @classmethod
    def standardUserDefaults(cls):
        return cls

    @classmethod
    def boolForKey_(cls, key):
        return cls.values.get(key, False)

    @classmethod
    def setBool_forKey_(cls, value, key):
        cls.values[key] = value


class FakeAppKit:
    def __init__(self, menu=None):
        self.app_menu = menu if menu is not None else FakeMenu()
        self.NSMenuItem = FakeMenuItem
        self.NSObject = FakeObject
        self.NSSet = FakeSet
        self.NSUserDefaults = FakeDefaults
        outer = self

        class _MainMenu:
            def itemAtIndex_(self, _i):
                return type("Item", (), {"submenu": lambda s: outer.app_menu})()

        class _App:
            def mainMenu(self):
                return _MainMenu()

        class _NSApplication:
            @staticmethod
            def sharedApplication():
                return _App()

        self.NSApplication = _NSApplication


class FakeController:
    created: ClassVar[list] = []

    @classmethod
    def alloc(cls):
        return cls()

    def initWithStartingUpdater_updaterDelegate_userDriverDelegate_(
        self, start, ud, dd
    ):
        FakeController.created.append((start, ud, dd))
        self.resets = 0
        return self

    def updater(self):
        return self

    def resetUpdateCycle(self):
        self.resets += 1


class FakeObjc:
    def __init__(self, fail_load=False):
        self.fail_load = fail_load
        self.loaded = []

    def loadBundle(self, name, scope, bundle_path=None):
        if self.fail_load:
            raise ImportError("no such framework")
        self.loaded.append((name, bundle_path))

    def lookUpClass(self, name):
        assert name == "SPUStandardUpdaterController"
        return FakeController


def run_now(fn):
    fn()


@pytest.fixture(autouse=True)
def _reset():
    FakeController.created.clear()
    FakeDefaults.values.clear()
    updater._controller = updater._delegate = None
    yield
    updater._controller = updater._delegate = None


def packaged_app(tmp_path: Path, with_framework=True) -> Path:
    app = tmp_path / "YouThumber.app"
    if with_framework:
        (app / "Contents" / "Library" / "Frameworks" / "Sparkle.framework").mkdir(
            parents=True
        )
    else:
        (app / "Contents").mkdir(parents=True)
    return app


def install(app, **kw):
    kw.setdefault("platform", "darwin")
    kw.setdefault("info", INFO)
    kw.setdefault("objc", FakeObjc())
    kw.setdefault("appkit", FakeAppKit())
    kw.setdefault("main_thread", run_now)
    return updater.install(bundle_path=app, **kw)


def test_configuration_needs_a_feed_and_a_key():
    assert updater.configuration(INFO) == (FEED, KEY)
    assert updater.configuration({"SUFeedURL": FEED}) is None
    assert updater.configuration({"SUPublicEDKey": KEY}) is None
    assert updater.configuration({"SUFeedURL": "", "SUPublicEDKey": KEY}) is None
    assert updater.configuration(None) is None


def test_the_feed_must_be_https():
    assert (
        updater.configuration(
            {"SUFeedURL": "http://x.test/a.xml", "SUPublicEDKey": KEY}
        )
        is None
    )


def test_off_macos_nothing_happens(tmp_path):
    assert install(packaged_app(tmp_path), platform="linux") == "off-platform"
    assert FakeController.created == []


def test_a_source_checkout_is_not_a_packaged_app(tmp_path):
    folder = tmp_path / "python"
    folder.mkdir()
    assert install(folder) == "not-packaged"


def test_without_the_framework_nothing_starts(tmp_path):
    assert install(packaged_app(tmp_path, with_framework=False)) == "no-framework"
    assert FakeController.created == []


def test_without_a_feed_and_key_nothing_starts(tmp_path):
    assert install(packaged_app(tmp_path), info={}) == "not-configured"
    assert FakeController.created == []


def test_a_configured_app_starts_the_updater_and_adds_the_menu_item(tmp_path):
    app = packaged_app(tmp_path)
    objc, appkit = FakeObjc(), FakeAppKit()
    assert install(app, objc=objc, appkit=appkit) == "started"
    assert objc.loaded == [
        (
            "Sparkle",
            str(app / "Contents" / "Library" / "Frameworks" / "Sparkle.framework"),
        )
    ]
    assert FakeController.created == [(True, updater._delegate, None)]
    titles = [m.title for m in appkit.app_menu.items]
    assert titles == ["About YouThumber", "Check for Updates…", "Quit YouThumber"]
    item = appkit.app_menu.items[1]
    assert item.action == "checkForUpdates:"
    assert item.target is updater._controller


def test_test_versions_come_only_to_those_who_asked(tmp_path):
    install(packaged_app(tmp_path))
    channels = updater._delegate.allowedChannelsForUpdater_
    assert updater.test_versions() is False
    assert channels(None) == set()
    assert updater.set_test_versions(True) is True
    assert channels(None) == {"beta"}
    assert updater._controller.resets == 1  # the next check asks with the new choice
    assert updater.set_test_versions(False) is False
    assert channels(None) == set()


def test_without_an_updater_there_is_no_choice_to_offer():
    assert updater.test_versions() is None
    assert updater.set_test_versions(True) is None
    assert FakeDefaults.values == {}


@pytest.mark.skipif(sys.platform != "darwin", reason="AppKit is macOS-only")
def test_appkit_gives_sparkle_the_channels_as_a_set(monkeypatch):
    import AppKit

    delegate = updater._make_delegate(AppKit)
    assert delegate.respondsToSelector_("allowedChannelsForUpdater:")
    for on, expected in ((True, ["beta"]), (False, [])):
        monkeypatch.setattr(updater, "_chosen", lambda _appkit, on=on: on)
        channels = delegate.performSelector_withObject_(
            "allowedChannelsForUpdater:", None
        )
        assert channels.isKindOfClass_(AppKit.NSSet)
        assert sorted(channels.allObjects()) == expected


def test_a_second_install_adds_no_second_item(tmp_path):
    app = packaged_app(tmp_path)
    appkit = FakeAppKit()
    install(app, appkit=appkit)
    assert install(app, appkit=appkit) == "already-started"
    assert [m.title for m in appkit.app_menu.items].count("Check for Updates…") == 1
    assert len(FakeController.created) == 1


def test_a_framework_that_will_not_load_is_not_fatal(tmp_path):
    assert (
        install(packaged_app(tmp_path), objc=FakeObjc(fail_load=True)) == "unavailable"
    )
    assert FakeController.created == []


def test_a_missing_pyobjc_is_not_fatal(tmp_path):
    class NoObjc:
        def __getattr__(self, name):
            raise ImportError("no pyobjc")

    assert install(packaged_app(tmp_path), objc=NoObjc()) == "unavailable"


def test_a_menu_failure_still_keeps_the_updater_running(tmp_path):
    class BrokenAppKit:
        NSMenuItem = FakeMenuItem

        class NSApplication:
            @staticmethod
            def sharedApplication():
                raise RuntimeError("no app")

    assert install(packaged_app(tmp_path), appkit=BrokenAppKit()) == "started"
    assert updater.test_versions() is None
    assert len(FakeController.created) == 1


def test_a_jammed_main_thread_does_not_stall_the_window(tmp_path):
    def never(_fn):
        pass

    assert (
        install(packaged_app(tmp_path), main_thread=never, timeout=0.05)
        == "unavailable"
    )


class TestSelfTestCheck:
    def _app(self, tmp_path, framework=True):
        app = tmp_path / "YouThumber.app"
        (app / "Contents" / "MacOS").mkdir(parents=True)
        if framework:
            (app / "Contents" / "Library" / "Frameworks" / "Sparkle.framework").mkdir(
                parents=True
            )
        return app

    def test_nothing_to_check_off_the_mac_or_outside_a_bundle(self, tmp_path) -> None:
        assert updater.check(platform="linux", bundle_path=None, info={}) == []
        assert updater.check(platform="darwin", bundle_path=None, info={}) == []

    def test_a_keyless_build_without_framework_is_fine(self, tmp_path) -> None:
        app = self._app(tmp_path, framework=False)
        assert updater.check(platform="darwin", bundle_path=app, info={}) == []

    def test_a_key_without_the_framework_is_a_problem(self, tmp_path) -> None:
        app = self._app(tmp_path, framework=False)
        info = {"SUFeedURL": "https://x/a.xml", "SUPublicEDKey": "K"}
        problems = updater.check(platform="darwin", bundle_path=app, info=info)
        assert problems and "Sparkle.framework" in problems[0]

    def test_a_framework_that_does_not_load_is_a_problem(self, tmp_path) -> None:
        app = self._app(tmp_path)

        def broken(path):
            raise OSError("bad signature")

        problems = updater.check(
            platform="darwin", bundle_path=app, info={}, load=broken
        )
        assert problems and "bad signature" in problems[0]

    def test_a_loading_framework_passes(self, tmp_path) -> None:
        app = self._app(tmp_path)
        assert (
            updater.check(
                platform="darwin", bundle_path=app, info={}, load=lambda p: None
            )
            == []
        )
