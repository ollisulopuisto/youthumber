"""Face detection: the pure box conversion and the /detect-faces endpoint."""

import pytest

from youthumber.faces import to_top_left


def test_to_top_left_flips_the_vertical_axis() -> None:
    boxes = to_top_left([(0.1, 0.6, 0.2, 0.3)])
    assert boxes == [{"x": 0.1, "y": pytest.approx(0.1), "width": 0.2, "height": 0.3}]


def test_to_top_left_drops_empty_boxes() -> None:
    assert to_top_left([(0.1, 0.1, 0.0, 0.2), (0.1, 0.1, 0.2, 0.0)]) == []
