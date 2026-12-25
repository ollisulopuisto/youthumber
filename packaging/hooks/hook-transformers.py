"""PyInstaller hook: transformers without the hundreds of models it knows.

BiRefNet brings its own model code (see youthumber/matting.py) and needs only the
library's core and ``models/auto``. ``--collect-all transformers`` took the rest too:
69 MB in the app. This hook takes the place of the one in pyinstaller-hooks-contrib, so
it hands on what that one collects. ``--self-test`` loads a small model the same way.
"""

import importlib.util
from pathlib import Path

import _pyinstaller_hooks_contrib
from PyInstaller.utils.hooks import collect_all, get_package_paths


def _kept(parts) -> bool:
    parts = tuple(parts)
    return parts[:2] != ("transformers", "models") or (
        len(parts) < 3 or parts[2] in ("auto", "__init__.py")
    )


_spec = importlib.util.spec_from_file_location(
    "contrib_hook_transformers",
    Path(_pyinstaller_hooks_contrib.__file__).parent
    / "stdhooks"
    / "hook-transformers.py",
)
_contrib = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_contrib)

datas, binaries, hiddenimports = collect_all(
    "transformers", filter_submodules=lambda name: _kept(name.split("."))
)
datas = [
    (source, target)
    for source, target in datas
    if _kept((*Path(target).parts, Path(source).name))
] + _contrib.datas
# transformers/models/__init__.py names every model in imports meant for type checkers,
# and PyInstaller follows those. This holds for the imports of all of transformers.
excludedimports = [
    f"transformers.models.{path.name}"
    for path in sorted(
        (Path(get_package_paths("transformers")[1]) / "models").iterdir()
    )
    if path.is_dir() and path.name not in ("auto", "__pycache__")
]
module_collection_mode = _contrib.module_collection_mode
