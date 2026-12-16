"""Benchmark mask cleanup against a saved baseline module.

Run from the repository root:
  git show <base>:youthumber/segmentation.py > /tmp/segmentation-base.py
  uv run python scripts/benchmark_mask_region.py /tmp/segmentation-base.py
"""

import importlib.util
import statistics
import sys
import time

import numpy as np
from PIL import Image, ImageDraw

from youthumber.segmentation import keep_largest_region

spec = importlib.util.spec_from_file_location("base", sys.argv[1])
base = importlib.util.module_from_spec(spec)
spec.loader.exec_module(base)
for w, h, kind in [
    (480, 270, "portrait"),
    (1920, 1080, "portrait"),
    (1920, 1080, "fragmented"),
]:
    if kind == "portrait":
        im = Image.new("L", (w, h), 0)
        draw = ImageDraw.Draw(im)
        draw.ellipse((w * 0.38, h * 0.08, w * 0.65, h * 0.46), fill=252)
        draw.ellipse((w * 0.22, h * 0.35, w * 0.81, h * 1.43), fill=230)
        draw.ellipse((w * 0.87, h * 0.12, w * 0.91, h * 0.27), fill=170)
        draw.ellipse((w * 0.04, h * 0.65, w * 0.09, h * 0.73), fill=200)
    else:
        im = Image.fromarray(
            np.random.default_rng(229).choice(
                np.array([0, 200], dtype=np.uint8), (h, w), p=[0.65, 0.35]
            )
        )
    points = [(w * 0.89, h * 0.2)]
    before = base.keep_largest_region(im, points)
    after = keep_largest_region(im, points)
    assert before.tobytes() == after.tobytes()
    times = [[], []]
    funcs = [base.keep_largest_region, keep_largest_region]
    for trial in range(21):
        for i in (0, 1) if trial % 2 else (1, 0):
            start = time.perf_counter_ns()
            funcs[i](im, points)
            times[i].append((time.perf_counter_ns() - start) / 1e6)
    print(w, h, kind, *(round(statistics.median(v), 3) for v in times))
