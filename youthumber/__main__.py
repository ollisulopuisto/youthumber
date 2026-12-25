"""CLI entry point: launch YouThumber native desktop window or headless server."""

from __future__ import annotations

import argparse
import multiprocessing
import sys
import threading
import webbrowser

# The GUI and the engine are imported only once it's known which one runs: the desktop
# window opens while the engine is still importing (see gui.launch_gui).
try:
    from .paths import get_dist_dir
except (ImportError, ValueError):
    from youthumber.paths import get_dist_dir


def main(argv: list[str] | None = None) -> int:
    """Entry point for running YouThumber."""
    # multiprocessing spawn re-executes the frozen macOS binary with
    # `-c from multiprocessing.resource_tracker import main;...` arguments.
    # freeze_support() recognises and serves that invocation; without it the
    # child dies in argparse ("unrecognized arguments"). No-op otherwise.
    multiprocessing.freeze_support()
    parser = argparse.ArgumentParser(
        prog="youthumber",
        description="YouThumber: Local-first YouTube thumbnail editor with Apple Silicon background removal.",
    )
    parser.add_argument(
        "--gui",
        action="store_true",
        default=None,
        help="Launch native desktop application window (default)",
    )
    parser.add_argument(
        "--no-gui",
        "--headless",
        dest="gui",
        action="store_false",
        help="Run as local HTTP background server without opening window",
    )
    parser.add_argument(
        "--dev",
        action="store_true",
        help="Attach to Vite dev server (http://localhost:5173) with hot-reloading",
    )
    parser.add_argument(
        "--port",
        type=int,
        help="Port to bind server to (default: 8731, with --dev 5055)",
    )
    parser.add_argument(
        "--host",
        default="127.0.0.1",
        help="Host address to bind to (default: 127.0.0.1)",
    )
    parser.add_argument(
        "--debug",
        action="store_true",
        help="Enable developer tools / WebKit inspector",
    )
    parser.add_argument(
        "--no-browser",
        action="store_true",
        help="Do not automatically open web browser in headless mode",
    )
    offline_modes = parser.add_mutually_exclusive_group()
    offline_modes.add_argument(
        "--self-test",
        action="store_true",
        help="Check this install has everything it needs, then exit (1 on problems)",
    )
    offline_modes.add_argument(
        "--list-actions",
        action="store_true",
        help="Print available thumbnail manipulation actions and LLM tools as JSON, then exit",
    )
    offline_modes.add_argument(
        "--run-actions",
        metavar="JSON_FILE_OR_STRING",
        help="Execute offline actions from a JSON file, inline JSON, or - for stdin; print the project as JSON",
    )

    args = parser.parse_args(argv)
    if args.list_actions:
        import json

        from youthumber.actions import (
            get_anthropic_tools,
            get_openai_tools,
            list_actions,
        )

        print(
            json.dumps(
                {
                    "actions": list_actions(),
                    "tools": {
                        "openai": get_openai_tools(),
                        "anthropic": get_anthropic_tools(),
                    },
                },
                indent=2,
            )
        )
        return 0

    if args.run_actions is not None:
        from youthumber.action_cli import run_actions

        return run_actions(args.run_actions)
    if args.self_test:
        from youthumber.selftest import main as self_test

        return self_test()

    if args.port is None:
        # The dev server's page looks for the engine there (src/services/backend.js).
        args.port = 5055 if args.dev else 8731
    use_gui = args.gui if args.gui is not None else True
    dist_dir = get_dist_dir()

    if use_gui:
        from youthumber.gui import launch_gui

        target_url = "http://localhost:5173" if args.dev else None
        launch_gui(
            dist_dir=dist_dir,
            target_url=target_url,
            host=args.host,
            port=args.port,
            debug=args.debug,
        )
        return 0

    # Headless server mode
    from youthumber.server import create_app

    app = create_app(dist_dir=dist_dir, host=args.host)
    url = f"http://{args.host}:{args.port}/"

    if not args.no_browser:
        threading.Timer(0.6, lambda: webbrowser.open(url)).start()

    print(f"YouThumber server running on {url}")

    import uvicorn

    uvicorn.run(app, host=args.host, port=args.port, log_level="info")
    return 0


if __name__ == "__main__":
    sys.exit(main())
