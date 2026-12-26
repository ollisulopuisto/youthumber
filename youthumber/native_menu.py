"""macOS menu bar: the page's menu drawn as native menus.

The page sends its finished menu (``nativeMenu.ts``); this module draws it after
pywebview's application menu. A native item does nothing by itself: when chosen it hands
``{"id"}`` to ``run``, which sends it back to the page to be run by the same
command the toolbar buttons and keyboard shortcuts use. Its key is set only while a menu
is open: macOS then draws it in the same column as its own, and ``SHORTCUTS`` stays the
single owner of the keys (a bound ⌘Z would undo the project while the user types).

pywebview's own Edit and View are dismantled: their Cut, Copy, Paste and Select All (a
text field needs them) replace ours, and Enter Full Screen lands at the end of the View
menu. The page's ``app`` menu (Settings…) goes into the application menu. Nothing here may stall the window: errors are logged and the default menus stay.
"""

from __future__ import annotations

import json
import logging
import sys
import threading
from collections.abc import Callable
from typing import Any

log = logging.getLogger("youthumber.native_menu")

MAX_ITEMS = 800
MAX_LABEL = 120

#: Marks this module's top-level items, so the next install removes them.
MENU_TAG = 0x4B4D

#: Our commands that pywebview's native items replace (a text field needs them).
_NATIVE_EDIT_ACTIONS = {
    "cut:": "edit.cut",
    "copy:": "edit.copy",
    "paste:": "edit.paste",
    "selectAll:": "edit.select_all",
}
NATIVE_EDIT_IDS = frozenset(_NATIVE_EDIT_ACTIONS.values())

#: Modifier signs in a key hint, as NSEvent modifier flags.
_MODIFIERS = {"⌘": 1 << 20, "⌥": 1 << 19, "⌃": 1 << 18, "⇧": 1 << 17}
#: Keys whose sign is not the character AppKit wants (NSDeleteFunctionKey, backspace, escape).
_KEYS = {"⌦": "\uf728", "⌫": "\x08", "Esc": "\x1b"}

#: Window menu items AppKit runs itself through the responder chain (target is nil):
#: action and the proper keyEquivalent, no command back to the page. AppKit decides
#: usability, so the item is always drawn enabled.
OS_WINDOW_ACTIONS = {
    "window.minimize": ("miniaturize:", "m"),
    "window.close": ("performClose:", "w"),
}

#: What pywebview's menus held; survives across installs (an install moves them).
_kept: dict[str, list[Any]] = {"edit": [], "view": []}
#: Ids of the page's menus now on the bar.
_drawn: set[str] = set()
_target: Any = None
#: Our items that have a key, with the key and its modifiers.
_keyed: list[tuple[Any, str, int]] = []


def _text(value: Any) -> str:
    return str(value)[:MAX_LABEL] if isinstance(value, (str, int, float)) else ""


def normalize_spec(raw: Any) -> list[dict]:
    """The page's menu, sanitized: a list of ``{id, label, items}``, else ``[]``."""
    budget = [MAX_ITEMS]

    def items(entries: Any) -> list[dict]:
        out: list[dict] = []
        if not isinstance(entries, list):
            return out
        for entry in entries:
            if budget[0] <= 0:
                break
            if not isinstance(entry, dict):
                continue
            kind = entry.get("kind")
            if kind == "separator":
                out.append({"kind": "separator"})
            elif kind == "item":
                ident = entry.get("id")
                if not isinstance(ident, str) or not ident:
                    continue
                budget[0] -= 1
                out.append(
                    {
                        "kind": "item",
                        "id": ident[:MAX_LABEL],
                        "label": _text(entry.get("label")),
                        "keys": _text(entry.get("keys")),
                        "enabled": bool(entry.get("enabled")),
                    }
                )
        return out

    menus: list[dict] = []
    for menu in raw if isinstance(raw, list) else []:
        if not isinstance(menu, dict):
            continue
        inner = items(menu.get("items"))
        if inner:
            menus.append(
                {
                    "id": _text(menu.get("id")),
                    "label": _text(menu.get("label")),
                    "items": inner,
                }
            )
    return menus


def key_equivalent(keys: str) -> tuple[str, int]:
    """A key hint ("⇧⌘Z") as AppKit's key and modifier flags."""
    mask = 0
    while len(keys) > 1 and keys[0] in _MODIFIERS:
        mask |= _MODIFIERS[keys[0]]
        keys = keys[1:]
    return _KEYS.get(keys, keys.lower()), mask


def show_keys(shown: bool) -> None:
    """Gives our items their keys as a menu opens, and takes them away as it closes."""
    for node, key, mask in _keyed:
        node.setKeyEquivalentModifierMask_(mask)
        node.setKeyEquivalent_(key if shown else "")


def dispatch(target: Any, sender: Any) -> None:
    """A native item was chosen: hand its command to the runner."""
    try:
        payload = json.loads(str(sender.representedObject()))
    except (TypeError, ValueError):
        return
    if isinstance(payload, dict) and isinstance(payload.get("id"), str):
        target.run(payload)


def _make_target(appkit: Any, run: Callable[[dict], None]) -> Any:
    """The object menu items call: one PyObjC class per process."""
    global _target
    if _target is None:

        class YouThumberMenuTarget(appkit.NSObject):
            def invoke_(self, sender):
                dispatch(self, sender)

        _target = YouThumberMenuTarget.alloc().init()
    _target.run = run
    return _target


def _leaf(appkit: Any, entry: dict, target: Any) -> Any:
    if entry["id"] in OS_WINDOW_ACTIONS:
        action, key = OS_WINDOW_ACTIONS[entry["id"]]
        node = appkit.NSMenuItem.alloc().initWithTitle_action_keyEquivalent_(
            entry["label"], action, key
        )
        node.setEnabled_(True)
        return node
    node = appkit.NSMenuItem.alloc().initWithTitle_action_keyEquivalent_(
        entry["label"], "invoke:", ""
    )
    if entry["keys"]:
        # The page matches the typed character, so macOS must not show another for the layout.
        if hasattr(node, "setAllowsAutomaticKeyEquivalentLocalization_"):
            node.setAllowsAutomaticKeyEquivalentLocalization_(False)
        _keyed.append((node, *key_equivalent(entry["keys"])))
    node.setTarget_(target)
    node.setRepresentedObject_(json.dumps({"id": entry["id"]}))
    node.setEnabled_(entry["enabled"])
    return node


def _fill(
    appkit: Any,
    menu: Any,
    entries: list[dict],
    target: Any,
    native: list[Any],
    *,
    swap: bool = False,
) -> None:
    """``swap``: pywebview's clipboard items take the place of ours (if it had any)."""
    labels = {e["id"]: e["label"] for e in entries if e["kind"] == "item"}
    for entry in entries:
        if entry["kind"] == "separator":
            menu.addItem_(appkit.NSMenuItem.separatorItem())
        elif swap and entry["id"] in NATIVE_EDIT_IDS:
            if native:
                for kept in native:
                    _detach(kept)
                    label = labels.get(_NATIVE_EDIT_ACTIONS[str(kept.action())])
                    if label:
                        kept.setTitle_(label)
                    menu.addItem_(kept)
                native.clear()
        else:
            menu.addItem_(_leaf(appkit, entry, target))


def _detach(node: Any) -> None:
    parent = node.menu()
    if parent is not None:
        parent.removeItem_(node)


def bar_title(item: Any) -> str:
    """What the bar shows for a top-level item. pywebview titles only the submenu; the item
    itself then answers with AppKit's placeholder, "NSMenuItem"."""
    sub = item.submenu()
    return str(item.title() if sub is None else sub.title())


def _take_pywebview_menus(main: Any, taken: list | None = None) -> None:
    """Moves pywebview's Edit and View contents off the bar into ``_kept``. ``taken``
    collects ``(top item, submenu, its items, position)`` so a failure can restore them."""
    original = list(main.itemArray())
    for item in original:
        sub = item.submenu()
        if sub is None or item.tag() == MENU_TAG:
            continue
        name = bar_title(item)
        if taken is not None and name in ("Edit", "View"):
            taken.append((item, sub, list(sub.itemArray()), original.index(item)))
        if name == "Edit":
            _kept["edit"] = [
                i for i in sub.itemArray() if str(i.action()) in _NATIVE_EDIT_ACTIONS
            ]
            main.removeItem_(item)
        elif name == "View":
            _kept["view"] = list(sub.itemArray())
            main.removeItem_(item)


def prune_duplicate_menus(main: Any) -> int:
    """Removes pywebview's Edit and View from the bar once ours exist. They come back
    when pywebview rebuilds its menu after our install, and the bar then shows each
    twice. Ours are known by id: their titles follow the page's language, pywebview's stay
    English. Returns how many were removed."""
    stray = [
        i
        for i in main.itemArray()
        if i.tag() != MENU_TAG
        and i.submenu() is not None
        and bar_title(i).lower() in _drawn & {"edit", "view"}
    ]
    for item in stray:
        main.removeItem_(item)
    return len(stray)


_watcher: Any = None  # the notification center holds observers weakly


def _watch_for_duplicates(appkit: Any, main_thread: Callable) -> None:
    """Prunes again whenever something adds a top-level menu to the bar, and shows our keys
    while a menu is open. Once per process."""
    global _watcher
    center = getattr(appkit, "NSNotificationCenter", None)
    name = getattr(appkit, "NSMenuDidAddItemNotification", None)
    if _watcher is not None or center is None or name is None:
        return

    class YouThumberMenuWatcher(appkit.NSObject):
        def menuChanged_(self, note):
            def prune() -> None:
                main = appkit.NSApplication.sharedApplication().mainMenu()
                if main is not None and prune_duplicate_menus(main):
                    log.info("removed pywebview's duplicate Edit/View menus")

            main_thread(prune)

        # Not deferred: AppKit posts these on the main thread, before the menu is laid out.
        def menuOpened_(self, note):
            show_keys(True)

        def menuClosed_(self, note):
            show_keys(False)

    _watcher = YouThumberMenuWatcher.alloc().init()
    center.defaultCenter().addObserver_selector_name_object_(
        _watcher, "menuChanged:", name, None
    )
    for selector, event in (
        ("menuOpened:", "NSMenuDidBeginTrackingNotification"),
        ("menuClosed:", "NSMenuDidEndTrackingNotification"),
    ):
        if hasattr(appkit, event):
            center.defaultCenter().addObserver_selector_name_object_(
                _watcher, selector, getattr(appkit, event), None
            )


def _build(
    spec: list[dict],
    run: Callable[[dict], None],
    appkit: Any,
    target_factory: Callable[[Callable[[dict], None]], Any] | None,
) -> bool:
    main = appkit.NSApplication.sharedApplication().mainMenu()
    if main is None:
        return False
    target = target_factory(run) if target_factory else _make_target(appkit, run)
    _remove_ours(main)
    taken: list = []
    _take_pywebview_menus(main, taken)
    try:
        _draw(spec, main, appkit, target)
    except Exception:
        _restore(main, taken)
        raise
    prune_duplicate_menus(main)
    return True


def _remove_ours(main: Any) -> None:
    """Takes away what an earlier draw added: the menus, and the application menu's items."""
    _drawn.clear()
    _keyed.clear()
    bar = list(main.itemArray())
    for menu in [main, *(i.submenu() for i in bar[:1] if i.submenu() is not None)]:
        for old in [i for i in menu.itemArray() if i.tag() == MENU_TAG]:
            menu.removeItem_(old)


def _draw_in_app_menu(entries: list[dict], main: Any, appkit: Any, target: Any) -> None:
    """The page's settings items go in the application menu, set off below About."""
    bar = list(main.itemArray())
    menu = bar[0].submenu() if bar else None
    if menu is None:
        return
    ours = [appkit.NSMenuItem.separatorItem()]
    ours += [_leaf(appkit, e, target) for e in entries if e["kind"] == "item"]
    # The first group holds About and, once Sparkle has started, the update check.
    items = list(menu.itemArray())
    first_group = next((i for i, n in enumerate(items) if n.isSeparatorItem()), 1)
    for position, node in enumerate(ours, start=min(first_group, len(items))):
        node.setTag_(MENU_TAG)
        menu.insertItem_atIndex_(node, position)


def _restore(main: Any, taken: list) -> None:
    """Puts pywebview's own Edit and View menus back after a failed draw."""
    _remove_ours(main)
    for top, sub, items, position in sorted(taken, key=lambda t_: t_[3]):
        for node in items:
            _detach(node)
            sub.addItem_(node)
        _detach(top)
        main.insertItem_atIndex_(top, min(position, len(main.itemArray())))


def _draw(spec: list[dict], main: Any, appkit: Any, target: Any) -> None:
    position = 1  # after the application menu
    # pywebview's kept View items (Enter Full Screen) live in a View menu when the
    # page has one, else in Window, where macOS puts Full Screen anyway.
    kept_home = "view" if any(m["id"] == "view" for m in spec) else "window"
    for menu in spec:
        if menu["id"] == "app":
            _draw_in_app_menu(menu["items"], main, appkit, target)
            continue
        top = appkit.NSMenuItem.alloc().init()
        top.setTitle_(menu["label"])
        top.setTag_(MENU_TAG)
        sub = appkit.NSMenu.alloc().initWithTitle_(menu["label"])
        sub.setAutoenablesItems_(False)
        native = list(_kept["edit"]) if menu["id"] == "edit" else []
        _fill(appkit, sub, menu["items"], target, native, swap=bool(native))
        if menu["id"] == kept_home and _kept["view"]:
            sub.addItem_(appkit.NSMenuItem.separatorItem())
            for kept in _kept["view"]:
                _detach(kept)
                sub.addItem_(kept)
        top.setSubmenu_(sub)
        main.insertItem_atIndex_(top, position)
        _drawn.add(menu["id"])
        position += 1


def install(
    spec: Any,
    run: Callable[[dict], None],
    *,
    platform: str | None = None,
    appkit: Any = None,
    main_thread: Callable[[Callable[[], None]], None] | None = None,
    target_factory: Callable[[Callable[[dict], None]], Any] | None = None,
    draw_timeout: float = 2.0,
) -> bool:
    """Draws ``spec`` as native menus. True once drawn; False off macOS, on an empty
    spec, without AppKit, when the draw fails, or when the main thread's queue stays
    jammed past ``draw_timeout``. Never raises. The page trusts the return value: only a
    drawn menu may replace the page's own affordances."""
    platform = sys.platform if platform is None else platform
    if platform != "darwin":
        return False
    menus = normalize_spec(spec)
    if not menus:
        return False
    try:
        if appkit is None:
            import AppKit as appkit
        if main_thread is None:
            from PyObjCTools import AppHelper

            main_thread = AppHelper.callAfter
    except Exception as e:  # noqa: BLE001 - any AppKit absence or PyObjC failure means "no native menus", never a crash
        log.warning(
            "Native menu bar unavailable (%s); the page keeps its own controls.", e
        )
        return False
    result = {"ok": False}
    done = threading.Event()

    def work() -> None:
        try:
            result["ok"] = _build(menus, run, appkit, target_factory)
            if result["ok"]:
                _watch_for_duplicates(appkit, main_thread)
        except Exception as e:  # noqa: BLE001 - a menu must never stall the window; log and keep the defaults
            log.warning(
                "Native menu bar unavailable (%s); the page keeps its own controls.", e
            )
        finally:
            done.set()

    main_thread(work)
    done.wait(draw_timeout)
    return result["ok"]
