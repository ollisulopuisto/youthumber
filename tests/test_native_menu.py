"""macOS menu bar (the mirror of the page's menu), tested with a fake AppKit."""

from __future__ import annotations

import json
import sys
import threading

import pytest

from youthumber import native_menu


@pytest.fixture(autouse=True)
def _fresh_module_state():
    native_menu._kept.update({"edit": [], "view": []})
    native_menu._target = None
    native_menu._watcher = None
    native_menu._drawn.clear()


COMMAND, OPTION, SHIFT = 1 << 20, 1 << 19, 1 << 17


class FakeItem:
    def __init__(self, title="", action=None, key="", separator=False):
        self._title, self._action, self._key = title, action, key
        self._separator = separator
        self._sub = None
        self._menu = None
        self.target = None
        self.represented = None
        self.enabled = True
        self.state = 0
        self.tag_value = 0
        self.mask = COMMAND

    def setKeyEquivalent_(self, key):
        self._key = key

    def setKeyEquivalentModifierMask_(self, mask):
        self.mask = mask

    @classmethod
    def alloc(cls):
        return cls()

    def initWithTitle_action_keyEquivalent_(self, title, action, key):
        self._title, self._action, self._key = title, action, key
        return self

    def init(self):
        return self

    @classmethod
    def separatorItem(cls):
        return cls(separator=True)

    def title(self):
        return self._title

    def setTitle_(self, title):
        self._title = title

    def action(self):
        return self._action

    def keyEquivalent(self):
        return self._key

    def isSeparatorItem(self):
        return self._separator

    def setSubmenu_(self, menu):
        self._sub = menu

    def submenu(self):
        return self._sub

    def menu(self):
        return self._menu

    def setTarget_(self, target):
        self.target = target

    def setRepresentedObject_(self, obj):
        self.represented = obj

    def representedObject(self):
        return self.represented

    def setEnabled_(self, flag):
        self.enabled = flag

    def setState_(self, state):
        self.state = state

    def setTag_(self, tag):
        self.tag_value = tag

    def tag(self):
        return self.tag_value


class FakeMenu:
    def __init__(self, title=""):
        self._title = title
        self.items: list[FakeItem] = []
        self.autoenables = True

    @classmethod
    def alloc(cls):
        return cls()

    def init(self):
        return self

    def initWithTitle_(self, title):
        self._title = title
        return self

    def title(self):
        return self._title

    def setAutoenablesItems_(self, flag):
        self.autoenables = flag

    def addItem_(self, item):
        item._menu = self
        self.items.append(item)

    def insertItem_atIndex_(self, item, index):
        item._menu = self
        self.items.insert(index, item)

    def removeItem_(self, item):
        self.items.remove(item)
        item._menu = None

    def itemArray(self):
        return list(self.items)


class FakeApp:
    def __init__(self, main):
        self.main = main

    def mainMenu(self):
        return self.main


class FakeAppKit:
    NSMenu = FakeMenu
    NSMenuItem = FakeItem

    def __init__(self, main):
        self._app = FakeApp(main)

        outer = self

        class NSApplication:
            @staticmethod
            def sharedApplication():
                return outer._app

        self.NSApplication = NSApplication


#: What AppKit calls an item that was given no title. pywebview titles only its submenus.
UNTITLED = "NSMenuItem"


def pywebview_menu():
    """What pywebview builds with no custom menu: app menu, Edit, View."""
    main = FakeMenu("main")
    for title, entries in (
        (
            "YouThumber",
            [
                ("About YouThumber", "orderFrontStandardAboutPanel:"),
                ("Quit", "terminate:"),
            ],
        ),
        (
            "Edit",
            [
                ("Cut", "cut:"),
                ("Copy", "copy:"),
                ("Paste", "paste:"),
                ("Select All", "selectAll:"),
            ],
        ),
        ("View", [("Enter Full Screen", "toggleFullScreen:", "f")]),
    ):
        top = FakeItem(UNTITLED)
        sub = FakeMenu(title)
        for entry in entries:
            name, action = entry[0], entry[1]
            key = entry[2] if len(entry) > 2 else ""
            sub.addItem_(FakeItem(name, action, key))
        top.setSubmenu_(sub)
        main.addItem_(top)
    return main


def item(id_, label=None, **extra):
    return {
        "kind": "item",
        "id": id_,
        "label": label or id_,
        "keys": "",
        "enabled": True,
        **extra,
    }


#: The same shape nativeMenu.ts builds from SHORTCUTS.
SPEC = [
    {
        "id": "file",
        "label": "File",
        "items": [
            item("projects", "Open projects", keys="⌘O"),
            item("save", "Save project", keys="⌘S"),
            item("export", "Export thumbnail", keys="⌘E"),
        ],
    },
    {
        "id": "edit",
        "label": "Edit",
        "items": [
            item("undo", "Undo", keys="⌘Z"),
            item("redo", "Redo", keys="⇧⌘Z"),
            {"kind": "separator"},
            item("edit.cut", "Cut", keys="⌘X"),
            item("edit.copy", "Copy", keys="⌘C"),
            item("edit.paste", "Paste", keys="⌘V"),
            item("edit.select_all", "Select All", keys="⌘A"),
        ],
    },
    {
        "id": "window",
        "label": "Window",
        "items": [
            item("window.minimize", "Minimize"),
            item("window.close", "Close Window"),
        ],
    },
    {
        "id": "help",
        "label": "Help",
        "items": [
            item("palette", "Find a command", keys="⌘K"),
            item("help", "Show keyboard shortcuts", keys="⇧?"),
        ],
    },
]


def run_install(main, spec=SPEC, runs=None, **kw):
    runs = runs if runs is not None else []
    made = {}

    def target_factory(run):
        made["target"] = type("T", (), {"run": staticmethod(run)})()
        return made["target"]

    ok = native_menu.install(
        spec,
        runs.append,
        platform="darwin",
        appkit=FakeAppKit(main),
        main_thread=lambda fn: fn(),
        target_factory=target_factory,
        **kw,
    )
    return ok, made.get("target"), runs


def titles(menu):
    """What the user reads: the bar shows a submenu's own title."""
    return [i.submenu().title() if i.submenu() else i.title() for i in menu.items]


def test_normalize_spec_rejects_garbage_and_keeps_good_items():
    assert native_menu.normalize_spec(None) == []
    assert native_menu.normalize_spec("x") == []
    assert native_menu.normalize_spec([{"label": "A", "items": "no"}]) == []
    spec = native_menu.normalize_spec(
        [{"id": "a", "label": "A", "items": [item("x", "X"), {"kind": "bogus"}, 5]}]
    )
    assert [i["id"] for i in spec[0]["items"]] == ["x"]


def test_normalize_spec_caps_size_and_text():
    many = [item(f"c{n}") for n in range(native_menu.MAX_ITEMS + 10)]
    spec = native_menu.normalize_spec([{"id": "a", "label": "A", "items": many}])
    assert len(spec[0]["items"]) == native_menu.MAX_ITEMS
    long = native_menu.normalize_spec(
        [{"id": "a", "label": "L" * 500, "items": [item("x", "Y" * 500)]}]
    )
    assert len(long[0]["label"]) <= native_menu.MAX_LABEL
    assert len(long[0]["items"][0]["label"]) <= native_menu.MAX_LABEL


def test_off_macos_nothing_is_touched():
    ok = native_menu.install(
        SPEC, lambda _c: None, platform="linux", appkit=FakeAppKit(pywebview_menu())
    )
    assert ok is False


def test_the_menus_follow_the_app_menu_and_replace_pywebviews_edit_and_view():
    main = pywebview_menu()
    ok, _target, _runs = run_install(main)
    assert ok is True
    assert titles(main) == ["YouThumber", "File", "Edit", "Window", "Help"]


def test_the_native_clipboard_items_stay_pywebviews_and_ours_for_them_are_dropped():
    main = pywebview_menu()
    run_install(main)
    edit = main.items[2].submenu()
    assert [i.title() for i in edit.items if not i.isSeparatorItem()] == [
        "Undo",
        "Redo",
        "Cut",
        "Copy",
        "Paste",
        "Select All",
    ]
    assert [
        i.action()
        for i in edit.items
        if i.title() in ("Cut", "Copy", "Paste", "Select All")
    ] == ["cut:", "copy:", "paste:", "selectAll:"]


def test_the_native_clipboard_items_take_the_pages_language():
    main = pywebview_menu()
    labels = ["Leikkaa", "Kopioi", "Liitä", "Valitse kaikki"]
    ids = ["edit.cut", "edit.copy", "edit.paste", "edit.select_all"]
    entries = [item(i, label) for i, label in zip(ids, labels, strict=True)]
    spec = [{"id": "edit", "label": "Muokkaa", "items": entries}]
    for _ in range(2):  # a change of language installs again
        run_install(main, spec=spec)
        edit = main.items[1].submenu()
        assert titles(edit) == labels
        assert [i.action() for i in edit.items] == [
            "cut:",
            "copy:",
            "paste:",
            "selectAll:",
        ]


def test_window_items_are_os_actions_with_real_key_equivalents():
    main = pywebview_menu()
    _ok, _target, _runs = run_install(main)
    window = main.items[3].submenu()
    minimize, close = window.items[:2]
    assert minimize.action() == "miniaturize:"
    assert minimize.keyEquivalent() == "m"
    assert close.action() == "performClose:"
    assert close.keyEquivalent() == "w"
    # AppKit resolves them through the responder chain: no target, no payload.
    assert minimize.target is None
    assert minimize.representedObject() is None


def test_items_carry_the_command_to_run():
    main = pywebview_menu()
    _ok, target, runs = run_install(main)
    file_menu = main.items[1].submenu()
    save = file_menu.items[1]
    assert save.action() == "invoke:"
    assert save.target is target
    assert json.loads(save.representedObject()) == {"id": "save"}
    assert file_menu.autoenables is False
    assert runs == []


def test_choosing_an_item_hands_its_command_to_the_runner():
    main = pywebview_menu()
    _ok, target, runs = run_install(main)
    save = main.items[1].submenu().items[1]
    native_menu.dispatch(target, save)
    assert runs == [{"id": "save"}]


def test_pywebviews_fullscreen_lands_in_the_window_menu_when_there_is_no_view():
    """The page's spec has no View menu; Enter Full Screen moves to Window."""
    main = pywebview_menu()
    run_install(main)
    window = main.items[3].submenu()
    last = window.items[-1]
    assert last.title() == "Enter Full Screen"
    assert last.action() == "toggleFullScreen:"
    assert last.keyEquivalent() == "f"
    assert window.items[-2].isSeparatorItem()


def test_a_second_install_replaces_the_first_and_keeps_the_native_items():
    main = pywebview_menu()
    run_install(main)
    run_install(main, spec=[SPEC[1]])
    assert titles(main) == ["YouThumber", "Edit"]
    edit = main.items[1].submenu()
    assert [i.title() for i in edit.items if i.action() in ("cut:", "copy:")]


def test_a_failed_draw_restores_pywebviews_menus():
    main = pywebview_menu()

    class BrokenAppKit(FakeAppKit):
        pass

    appkit = BrokenAppKit(main)

    class BreakingMenu(FakeMenu):
        def addItem_(self, item):
            raise RuntimeError("draw failed")

    appkit.NSMenu = BreakingMenu
    ok = native_menu.install(
        SPEC,
        lambda _c: None,
        platform="darwin",
        appkit=appkit,
        main_thread=lambda fn: fn(),
    )
    assert ok is False
    assert titles(main) == ["YouThumber", "Edit", "View"]
    edit = main.items[1].submenu()
    assert [i.title() for i in edit.items] == ["Cut", "Copy", "Paste", "Select All"]


def test_install_reports_the_drawn_result_not_the_queue():
    main = pywebview_menu()
    ok = native_menu.install(
        SPEC,
        lambda payload: None,
        platform="darwin",
        appkit=FakeAppKit(main),
        main_thread=lambda fn: threading.Thread(target=fn).start(),
        target_factory=lambda run: type("T", (), {"run": staticmethod(run)})(),
        draw_timeout=2.0,
    )
    assert ok is True
    assert any(i.title() == "File" for i in main.items)


def test_a_jammed_main_thread_reports_not_drawn():
    main = pywebview_menu()
    ok = native_menu.install(
        SPEC,
        lambda _c: None,
        platform="darwin",
        appkit=FakeAppKit(main),
        main_thread=lambda fn: None,  # never runs: the queue is jammed
        draw_timeout=0.05,
    )
    assert ok is False
    assert titles(main) == ["YouThumber", "Edit", "View"]


def test_gui_set_native_menu_installs_and_runs_commands_on_the_page(monkeypatch):
    """DesktopApi.set_native_menu draws the bar; a chosen item runs on the page."""
    from youthumber import gui

    calls = {}

    def fake_install(spec, run, **kw):
        calls["spec"] = spec
        calls["run"] = run
        return True

    monkeypatch.setattr(gui.native_menu, "install", fake_install)
    api = gui.DesktopApi()
    assert api.set_native_menu(SPEC) is True
    assert calls["spec"] == SPEC

    evaluated = []
    ran = threading.Event()

    def record(script):
        evaluated.append(script)
        ran.set()

    monkeypatch.setattr(api, "_evaluate_js", record)
    calls["run"]({"id": "save"})
    assert ran.wait(2.0), "the command never reached the page"
    assert evaluated == [
        'window.__youthumberNativeRun && window.__youthumberNativeRun("save")'
    ]


def test_a_menu_command_returns_without_waiting_for_the_page(monkeypatch):
    """The Cocoa evaluator waits on the main thread; the menu callback must not."""
    import time

    from youthumber import gui

    api = gui.DesktopApi()
    entered = threading.Event()
    release = threading.Event()

    def blocking(script):
        entered.set()
        release.wait(2.0)

    monkeypatch.setattr(api, "_evaluate_js", blocking)
    start = time.monotonic()
    api._run_menu_command({"id": "save"})
    assert time.monotonic() - start < 1.0, "the menu callback blocked on the page"
    assert entered.wait(1.0), "the evaluation never started"
    release.set()


def readd_pywebview_menus(main):
    """pywebview rebuilding its default menus after ours were drawn: they land at the end."""
    for title, action in (("Edit", "cut:"), ("View", "toggleFullScreen:")):
        top = FakeItem(UNTITLED)
        sub = FakeMenu(title)
        sub.addItem_(FakeItem("x", action))
        top.setSubmenu_(sub)
        main.addItem_(top)


def test_pywebviews_edit_and_view_added_after_ours_are_removed():
    main = pywebview_menu()
    run_install(
        main,
        spec=[SPEC[1], {"id": "view", "label": "View", "items": [item("palette")]}],
    )
    readd_pywebview_menus(main)
    assert titles(main).count("Edit") == 2
    assert native_menu.prune_duplicate_menus(main) == 2
    assert titles(main).count("Edit") == 1 and titles(main).count("View") == 1
    assert all(i.tag() == native_menu.MENU_TAG for i in main.items[1:])


def test_a_default_menu_we_did_not_replace_stays():
    main = pywebview_menu()
    run_install(main, spec=[SPEC[0]])  # no Edit or View of ours
    readd_pywebview_menus(main)
    assert native_menu.prune_duplicate_menus(main) == 0
    assert titles(main).count("Edit") == 1


def test_finnish_menus_replace_pywebviews_english_ones_too():
    """The titles differ, so only the id tells that ours stand in for Edit and View."""
    main = pywebview_menu()
    spec = [
        {**SPEC[1], "label": "Muokkaa"},
        {"id": "view", "label": "Näytä", "items": [item("palette")]},
    ]
    run_install(main, spec=spec)
    readd_pywebview_menus(main)
    assert native_menu.prune_duplicate_menus(main) == 2
    assert titles(main) == ["YouThumber", "Muokkaa", "Näytä"]


def test_settings_go_in_the_application_menu_once():
    main = pywebview_menu()
    app = {"id": "app", "label": "YouThumber", "items": [item("settings", "Settings…")]}
    _, _, runs = run_install(main, spec=[app, SPEC[0]])
    run_install(
        main,
        spec=[{**app, "items": [item("settings", "Asetukset…")]}, SPEC[0]],
        runs=runs,
    )
    assert titles(main).count("YouThumber") == 1
    menu = main.items[0].submenu()
    assert titles(menu) == ["About YouThumber", "", "Asetukset…", "Quit"]
    native_menu.dispatch(menu.items[2].target, menu.items[2])
    assert runs == [{"id": "settings"}]


def test_the_bar_is_watched_so_late_duplicates_go_without_another_install():
    main = pywebview_menu()
    seen = {}

    class Center:
        @staticmethod
        def defaultCenter():
            return Center

        @staticmethod
        def addObserver_selector_name_object_(watcher, selector, name, obj):
            seen.update(watcher=watcher, selector=selector, name=name)

    class NSObject:
        @classmethod
        def alloc(cls):
            return cls()

        def init(self):
            return self

    kit = FakeAppKit(main)
    kit.NSNotificationCenter = Center
    kit.NSMenuDidAddItemNotification = "NSMenuDidAddItemNotification"
    kit.NSObject = NSObject
    ok = native_menu.install(
        [SPEC[1]],
        lambda payload: None,
        platform="darwin",
        appkit=kit,
        main_thread=lambda fn: fn(),
        target_factory=lambda run: type("T", (), {"run": staticmethod(run)})(),
    )
    assert ok and seen["name"] == "NSMenuDidAddItemNotification"
    readd_pywebview_menus(main)
    seen["watcher"].menuChanged_(None)
    assert titles(main) == ["YouThumber", "Edit", "View"]


def test_key_hints_are_in_the_macs_own_column_only_while_a_menu_is_open():
    """Drawn as text they stood left of the Mac's own ⌘H and ⌘Q. Bound for good they would
    take keys from text fields, so they are there only while the user looks at the menu."""
    main = pywebview_menu()
    spec = [{"id": "edit", "label": "Edit", "items": []}]
    keys = {"undo": "⌘Z", "redo": "⇧⌘Z", "delete": "⌦", "deselect": "Esc", "help": "?"}
    spec[0]["items"] = [item(id_, keys=text) for id_, text in keys.items()]
    run_install(main, spec=spec)
    drawn = main.items[1].submenu().items[: len(keys)]
    assert [i.title() for i in drawn] == list(keys)
    assert [i.keyEquivalent() for i in drawn] == [""] * 5
    native_menu.show_keys(True)
    assert [(i.keyEquivalent(), i.mask) for i in drawn] == [
        ("z", COMMAND),
        ("z", COMMAND | SHIFT),
        ("\uf728", 0),
        ("\x1b", 0),
        ("?", 0),
    ]
    native_menu.show_keys(False)
    assert [i.keyEquivalent() for i in drawn] == [""] * 5


@pytest.mark.skipif(sys.platform != "darwin", reason="AppKit is macOS-only")
def test_appkit_shows_and_hides_the_keys_as_a_menu_opens_and_closes():
    import AppKit

    app = AppKit.NSApplication.sharedApplication()
    before = app.mainMenu()
    main = AppKit.NSMenu.alloc().init()
    top = AppKit.NSMenuItem.alloc().init()
    top.setSubmenu_(AppKit.NSMenu.alloc().initWithTitle_("YouThumber"))
    main.addItem_(top)
    app.setMainMenu_(main)
    try:
        spec = [{"id": "app", "label": "", "items": [item("settings", keys="⌘,")]}]
        assert native_menu.install(
            spec, lambda payload: None, platform="darwin", main_thread=lambda fn: fn()
        )
        settings = next(i for i in top.submenu().itemArray() if i.title() == "settings")
        post = AppKit.NSNotificationCenter.defaultCenter().postNotificationName_object_
        assert settings.keyEquivalent() == ""
        post(AppKit.NSMenuDidBeginTrackingNotification, main)
        assert settings.keyEquivalent() == ","
        assert settings.keyEquivalentModifierMask() == AppKit.NSEventModifierFlagCommand
        post(AppKit.NSMenuDidEndTrackingNotification, main)
        assert settings.keyEquivalent() == ""
    finally:
        app.setMainMenu_(before)


def test_the_watcher_defers_pruning_to_the_main_thread_and_its_selector_matches():
    """AppKit may post the notification from any thread and calls the method named by
    the selector string. The prune must be handed to the main-thread hook rather than run
    inline, and "menuChanged:" must be a method the watcher really has."""
    main = pywebview_menu()
    seen = {}
    queued = []

    class Center:
        @staticmethod
        def defaultCenter():
            return Center

        @staticmethod
        def addObserver_selector_name_object_(watcher, selector, name, obj):
            seen.update(watcher=watcher, selector=selector)

    class NSObject:
        @classmethod
        def alloc(cls):
            return cls()

        def init(self):
            return self

    kit = FakeAppKit(main)
    kit.NSNotificationCenter = Center
    kit.NSMenuDidAddItemNotification = "NSMenuDidAddItemNotification"
    kit.NSObject = NSObject
    native_menu.install(
        [SPEC[1]],
        lambda payload: None,
        platform="darwin",
        appkit=kit,
        main_thread=queued.append,
        target_factory=lambda run: type("T", (), {"run": staticmethod(run)})(),
    )
    for job in queued:  # run the install's own queued work
        job()
    queued.clear()
    assert callable(getattr(seen["watcher"], seen["selector"].replace(":", "_")))
    readd_pywebview_menus(main)
    seen["watcher"].menuChanged_(None)
    assert titles(main).count("Edit") == 2, (
        "pruned inline instead of on the main thread"
    )
    assert len(queued) == 1
    queued[0]()
    assert titles(main) == ["YouThumber", "Edit", "View"]


def test_without_an_injected_hook_the_main_thread_hand_off_is_apphelper_callafter(
    monkeypatch,
):
    """The default hook is PyObjCTools.AppHelper.callAfter, for both the first draw and
    the watcher's later prunes. A stand-in module proves the wiring without PyObjC."""
    import sys
    import types

    calls = []
    helper = types.ModuleType("PyObjCTools.AppHelper")
    helper.callAfter = lambda fn: (calls.append(fn), fn())
    package = types.ModuleType("PyObjCTools")
    package.AppHelper = helper
    monkeypatch.setitem(sys.modules, "PyObjCTools", package)
    monkeypatch.setitem(sys.modules, "PyObjCTools.AppHelper", helper)

    main = pywebview_menu()
    ok = native_menu.install(
        [SPEC[1]],
        lambda payload: None,
        platform="darwin",
        appkit=FakeAppKit(main),
        target_factory=lambda run: type("T", (), {"run": staticmethod(run)})(),
    )
    assert ok
    assert len(calls) == 1, "the first draw did not go through AppHelper.callAfter"
