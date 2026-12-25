"""The packaged app needs pywebview's injected JS files (api.js, finish.js, ...).

PyInstaller only bundles them when asked to collect the *import* package
``webview``. The distribution name ``pywebview`` is not importable, so
``--collect-all pywebview`` collects nothing (only a build-log warning), and the
frozen app raises FileNotFoundError in get_js_dir when it tries to inject the
bridge: window.pywebview never appears, so the native menus never install and
every bridge feature (video picker, native save) is dead in the packaged build.
"""

import importlib.util
import runpy
import sys
import types
from pathlib import Path


def _load_module():
    spec = importlib.util.spec_from_file_location(
        "build_binaries",
        Path(__file__).resolve().parents[1] / "scripts" / "build_binaries.py",
    )
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def _collect_all_args(cmd: list) -> list:
    return [cmd[i + 1] for i, flag in enumerate(cmd) if flag == "--collect-all"]


def test_webview_import_package_is_collected() -> None:
    module = _load_module()
    collected = _collect_all_args(module.pyinstaller_command())
    assert "webview" in collected
    assert "pywebview" not in collected


def test_transformers_runtime_dependency_kernels_is_collected(monkeypatch) -> None:
    """transformers 5 loads ``kernels`` data files at import time; without them the
    frozen app's self-test fails with "Cannot load dependency data, is `kernels`
    correctly installed?" (seen after the all-uv dependency bump)."""
    monkeypatch.setattr(sys, "platform", "darwin")  # the model packages are macOS-only
    module = _load_module()
    collected = _collect_all_args(module.pyinstaller_command())
    assert "kernels" in collected


def _mac_command(monkeypatch) -> list:
    monkeypatch.setattr(sys, "platform", "darwin")
    return _load_module().pyinstaller_command()


def test_the_mac_app_leaves_out_what_only_other_systems_use(monkeypatch) -> None:
    """The Mac cuts out with PyTorch; ONNX Runtime is 79 MB it never loads. hf_xet only
    speeds up downloads from Hugging Face's own client, which the app does not use."""
    cmd = _mac_command(monkeypatch)
    excluded = [cmd[i + 1] for i, flag in enumerate(cmd) if flag == "--exclude-module"]
    assert excluded == ["onnxruntime", "hf_xet"]
    monkeypatch.setattr(sys, "platform", "linux")
    assert "--exclude-module" not in _load_module().pyinstaller_command()


def test_transformers_comes_without_its_models(monkeypatch, tmp_path) -> None:
    """Our hook replaces --collect-all transformers, which took every model it knows:
    47 MB of source and 22 MB of compiled code. BiRefNet brings its own model code."""
    cmd = _mac_command(monkeypatch)
    assert "transformers" not in _collect_all_args(cmd)
    hook = Path(cmd[cmd.index("--additional-hooks-dir") + 1]) / "hook-transformers.py"

    # The hook of pyinstaller-hooks-contrib, which ours takes the place of.
    contrib = tmp_path / "contrib"
    (contrib / "stdhooks").mkdir(parents=True)
    (contrib / "stdhooks" / "hook-transformers.py").write_text(
        "datas = [('/x/METADATA', 'tqdm.dist-info')]\nmodule_collection_mode = 'pyz+py'\n"
    )
    names = [
        "transformers",
        "transformers.modeling_utils",
        "transformers.models",
        "transformers.models.auto.modeling_auto",
        "transformers.models.bert.modeling_bert",
        "transformers.models.autoformer",
    ]
    files = [
        ("/s/transformers/modeling_utils.py", "transformers"),
        ("/s/transformers/models/__init__.py", "transformers/models"),
        ("/s/transformers/models/auto/modeling_auto.py", "transformers/models/auto"),
        ("/s/transformers/models/bert/modeling_bert.py", "transformers/models/bert"),
        ("/s/transformers-5.dist-info/METADATA", "transformers-5.dist-info"),
    ]

    def collect_all(package, filter_submodules):
        assert package == "transformers"
        return files, [], [n for n in names if filter_submodules(n)]

    hooks_module = types.ModuleType("PyInstaller.utils.hooks")
    hooks_module.collect_all = collect_all
    package = tmp_path / "transformers"
    for name in ("auto", "bert", "autoformer", "__pycache__"):
        (package / "models" / name).mkdir(parents=True)
    hooks_module.get_package_paths = lambda name: (str(tmp_path), str(tmp_path / name))
    contrib_module = types.ModuleType("_pyinstaller_hooks_contrib")
    contrib_module.__file__ = str(contrib / "__init__.py")
    monkeypatch.setitem(sys.modules, "PyInstaller.utils.hooks", hooks_module)
    monkeypatch.setitem(sys.modules, "_pyinstaller_hooks_contrib", contrib_module)

    result = runpy.run_path(str(hook))
    assert result["hiddenimports"] == names[:4]
    assert result["datas"] == [*files[:3], files[4], ("/x/METADATA", "tqdm.dist-info")]
    assert result["excludedimports"] == [
        "transformers.models.autoformer",
        "transformers.models.bert",
    ]
    assert result["module_collection_mode"] == "pyz+py"


def _app_with(tmp_path: Path, files: dict[str, bytes]) -> Path:
    app = tmp_path / "YouThumber.app"
    for name, data in files.items():
        path = app / "Contents" / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(data)
    return app


MACHO = b"\xcf\xfa\xed\xfe"


def test_big_libraries_are_stripped_and_signed_again(tmp_path) -> None:
    """Local symbols are 80 MB of libtorch. Stripping breaks a signature, so each library
    is signed after it, and before the app around it is."""
    module = _load_module()
    big = MACHO + bytes(module.STRIP_FROM_BYTES)
    app = _app_with(
        tmp_path,
        {
            "Frameworks/torch/lib/libtorch_cpu.dylib": big,
            "Frameworks/small.dylib": MACHO,
            "Resources/data.bin": bytes(len(big)),
            "MacOS/YouThumber": big,
        },
    )
    link = app / "Contents" / "Resources" / "libtorch_cpu.dylib"
    link.symlink_to("../Frameworks/torch/lib/libtorch_cpu.dylib")
    calls = []
    module.slim(app, "ID", run=lambda cmd, **kw: calls.append((cmd, kw)))
    lib = str(app / "Contents/Frameworks/torch/lib/libtorch_cpu.dylib")
    # Not the launcher: PyInstaller keeps the Python code at its end.
    assert [c[0] for c, _ in calls] == ["strip", "codesign"]
    assert calls[0][0] == ["strip", "-x", lib]
    assert calls[1][0][-1] == lib and "ID" in calls[1][0]
    assert all(kw.get("check") for _, kw in calls)


def test_pytorchs_compiler_is_left_out_but_not_its_memory_manager(tmp_path) -> None:
    """Without torch_shm_manager, in the same folder, `import torch` fails."""
    module = _load_module()
    app = _app_with(
        tmp_path,
        {
            "Frameworks/torch/bin/protoc": MACHO,
            "Frameworks/torch/bin/protoc-3.13.0.0": MACHO,
            "Frameworks/torch/bin/torch_shm_manager": MACHO,
        },
    )
    other = app / "Contents" / "Resources" / "torch" / "bin"
    other.mkdir(parents=True)
    for name in ("protoc", "torch_shm_manager"):
        (other / name).symlink_to(f"../../../Frameworks/torch/bin/{name}")
    module.slim(app, None, run=lambda *a, **kw: None)
    for folder in (app / "Contents/Frameworks/torch/bin", other):
        # A link to nothing would make the app's signature invalid.
        assert [path.name for path in folder.iterdir()] == ["torch_shm_manager"]
