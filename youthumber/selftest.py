"""Checks that this install (source or packaged app) has everything it needs.

Run: ``youthumber --self-test`` (exit code 1 on any problem). CI runs it against the
built app: the first packaged build passed CI but couldn't cut anything out, because
BiRefNet's own code (loaded at runtime) imports kornia and torchvision's compiled ops,
which PyInstaller never saw (2026-09-23). No model download is needed.
"""

from __future__ import annotations

import importlib
import json
import sys
import tempfile
from pathlib import Path

from . import updater
from .matting import BACKEND, use_private_code_cache

# What BiRefNet's model code (birefnet.py, pinned in matting.TORCH_FILES) imports.
TORCH_MODULES = [
    "torch",
    "torchvision.ops",
    "torchvision.models",
    "timm.layers",
    "kornia.filters",
    "einops",
    "transformers",
    "safetensors.torch",
]
ONNX_MODULES = ["onnxruntime"]
MAC_MODULES = ["Vision", "Quartz", "AVFoundation", "CoreMedia", "AppKit", "webview"]


def _import(name: str, problems: list[str]) -> object | None:
    try:
        return importlib.import_module(name)
    except Exception as err:  # noqa: BLE001 - report any failure, don't crash
        problems.append(f"{name}: {err}")
        return None


# A model that brings its own code, like BiRefNet, with two weights.
_TINY_MODEL = {
    "tiny_config.py": """from transformers import PretrainedConfig

class TinyConfig(PretrainedConfig):
    model_type = "youthumber_self_test"
""",
    "tiny.py": """from torch import nn
from transformers import PreTrainedModel
from .tiny_config import TinyConfig

class Tiny(PreTrainedModel):
    config_class = TinyConfig

    def __init__(self, config):
        super().__init__(config)
        self.layer = nn.Linear(1, 1)
        self.post_init()

    def forward(self, x):
        return self.layer(x)
""",
    "config.json": json.dumps(
        {
            "architectures": ["Tiny"],
            "auto_map": {
                "AutoConfig": "tiny_config.TinyConfig",
                "AutoModelForImageSegmentation": "tiny.Tiny",
            },
        }
    ),
}


def _load_tiny_model() -> None:
    """Loads a stand-in the way matting.TorchMatter loads BiRefNet. The packaged app has
    only the part of transformers this needs (packaging/hooks/hook-transformers.py)."""
    import torch
    from safetensors.torch import save_file
    from transformers import AutoModelForImageSegmentation

    with tempfile.TemporaryDirectory() as parent:
        # transformers keeps a copy of the code under this name; always the same one.
        folder = Path(parent) / "youthumber_self_test"
        folder.mkdir()
        for name, text in _TINY_MODEL.items():
            (folder / name).write_text(text)
        weights = {"layer.weight": torch.tensor([[2.0]]), "layer.bias": torch.ones(1)}
        save_file(weights, folder / "model.safetensors", {"format": "pt"})
        model = AutoModelForImageSegmentation.from_pretrained(
            str(folder), trust_remote_code=True, local_files_only=True
        )
        result = model(torch.tensor([[3.0]])).item()
    if result != 7.0:
        raise ValueError(f"the weights were not loaded (got {result})")


def run() -> list[str]:
    problems: list[str] = []
    if sys.platform == "darwin":
        for name in MAC_MODULES:
            _import(name, problems)

    if BACKEND == "torch":
        use_private_code_cache()
        modules = {name: _import(name, problems) for name in TORCH_MODULES}
        ops = modules.get("torchvision.ops")
        torch = modules.get("torch")
        if ops is not None and torch is not None:
            # Compiled ops load separately from the Python package; this is what failed.
            try:
                boxes = torch.tensor([[0.0, 0.0, 1.0, 1.0]])
                ops.nms(boxes, torch.tensor([1.0]), 0.5)
                ops.deform_conv2d(
                    torch.zeros(1, 1, 3, 3),
                    torch.zeros(1, 18, 3, 3),
                    torch.zeros(1, 1, 3, 3),
                    padding=1,
                )
            except Exception as err:  # noqa: BLE001 - report any failure, don't crash
                problems.append(f"torchvision compiled ops: {err}")
        try:
            _load_tiny_model()
        except Exception as err:  # noqa: BLE001 - report any failure, don't crash
            problems.append(f"loading a model: {err}")
    else:
        for name in ONNX_MODULES:
            _import(name, problems)
    problems.extend(updater.check())
    return problems


def main() -> int:
    problems = run()
    if problems:
        print("Self-test FAILED:")
        for problem in problems:
            print(f"  - {problem}")
        return 1
    print(f"Self-test OK (matting backend: {BACKEND})")
    return 0
