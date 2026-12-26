"""What script in the page can reach in the app, through pywebview's own dispatcher.

pywebview leaves names with an underscore out of the page's list but still calls them, and
follows dots: ``_write`` and ``_pending.add`` let the page write any file (2026-12-25).
"""

import base64
import threading
import types

import pytest

from youthumber import gui

DATA_URL = "data:image/jpeg;base64," + base64.b64encode(b"x").decode()


class _Events:
    """pywebview's events, as far as launch_gui uses them."""

    class Event(threading.Event):
        def __init__(self):
            super().__init__()
            self.handlers = []

        def __iadd__(self, handler):
            self.handlers.append(handler)
            return self

        def fire(self):
            for handler in self.handlers:
                handler()
            self.set()

    def __init__(self):
        self.loaded, self.closed = self.Event(), self.Event()


@pytest.fixture
def window(monkeypatch, tmp_path):
    """The window launch_gui opens, with everything but the bridge left out."""
    import webview
    from webview.window import Window

    opened = types.SimpleNamespace(
        _functions={},
        _expose_lock=threading.Lock(),
        events=_Events(),
        evaluate_js=lambda script: None,
    )
    opened.expose = lambda *functions: Window.expose(opened, *functions)

    def create_window(**options):
        opened._js_api = options.get("js_api")
        return opened

    server = types.SimpleNamespace(
        url="http://127.0.0.1:1",
        start=lambda: None,
        stop=lambda: None,
        thread=types.SimpleNamespace(join=lambda timeout: None),
    )
    monkeypatch.setattr(webview, "create_window", create_window)
    monkeypatch.setattr(webview, "start", lambda **options: None)
    monkeypatch.setattr(gui, "DesktopServer", lambda *args, **options: server)
    monkeypatch.setattr(gui, "bind_free_socket", lambda *args: None)
    monkeypatch.setattr(gui.diagnostics, "setup_diagnostics", lambda version: None)
    monkeypatch.setattr(gui.diagnostics, "install_bridge_probe", lambda window: None)
    gui.launch_gui(dist_dir=tmp_path)
    return opened


def call(window, name, *params):
    """The page calls ``window.pywebview.api.<name>``; waits for the call's thread."""
    from webview.util import js_bridge_call

    before = set(threading.enumerate())
    js_bridge_call(window, name, list(params), "1")
    for thread in set(threading.enumerate()) - before:
        thread.join(5)


def test_the_page_cannot_write_where_the_save_panel_did_not_say(window, tmp_path):
    target = tmp_path / "victim"
    call(window, "_write", DATA_URL, str(target))
    call(window, "_pending.add", str(target))
    call(window, "save_image_to", DATA_URL, str(target), "replace")
    assert not target.exists()


def test_the_page_reaches_what_it_uses(window):
    assert set(window._functions) == {
        "system_accent",
        "save_image",
        "save_image_to",
        "pick_video_file",
        "set_native_menu",
        "test_versions",
        "set_test_versions",
    }


def test_a_video_can_be_dropped_again_after_the_page_reloads(window, monkeypatch):
    # pywebview forgets its handlers on every load.
    registered = []
    monkeypatch.setattr(gui, "register_video_drop", registered.append)
    window.events.loaded.fire()
    window.events.loaded.fire()
    assert registered == [window, window]
