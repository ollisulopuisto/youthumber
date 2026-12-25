"""Tests for cleaning up person-segmentation masks."""

import base64

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

from youthumber.segmentation import (
    choke_edge,
    cut_out,
    image_to_data_url,
    keep_largest_region,
)


def _mask_with_person_and_mic() -> Image.Image:
    # Mirrors a real cutout (2026-09-23): Vision's person mask also kept a floating
    # piece of the microphone in front of the host, separate from the body.
    mask = Image.new("L", (400, 300), 0)
    draw = ImageDraw.Draw(mask)
    draw.rectangle([50, 40, 200, 299], fill=255)  # the person
    draw.rectangle([260, 120, 300, 150], fill=255)  # the stray mic blob
    return mask


def test_keep_largest_region_drops_a_separate_blob() -> None:
    cleaned = keep_largest_region(_mask_with_person_and_mic())

    assert cleaned.getpixel((280, 135)) == 0
    assert cleaned.getpixel((120, 200)) == 255


def test_keep_largest_region_keeps_soft_edges_of_the_person() -> None:
    mask = _mask_with_person_and_mic()
    ImageDraw.Draw(mask).rectangle([201, 40, 203, 299], fill=128)  # anti-aliased edge

    cleaned = keep_largest_region(mask)

    # Right next to the body the edge is kept (within rounding of the fade's tail).
    assert cleaned.getpixel((202, 200)) >= 124


def test_keep_largest_region_keeps_a_semi_opaque_object_touching_the_body() -> None:
    # A mic touching the host's shoulder (alpha 40-145 vs 255 for the body) was cut off
    # in .62/.63, but it had been hiding the shirt behind it, so removing it left a hole
    # in the person (2026-09-23). Things touching the body stay.
    mask = Image.new("L", (400, 300), 0)
    draw = ImageDraw.Draw(mask)
    draw.rectangle([50, 40, 200, 299], fill=255)
    draw.rectangle([201, 100, 300, 140], fill=120)

    cleaned = keep_largest_region(mask)

    assert cleaned.getpixel((280, 120)) == 120
    assert cleaned.getpixel((120, 200)) == 255


def test_keep_largest_region_fades_edges_instead_of_cutting_blocky_steps() -> None:
    # The region search runs on a 4x-downscaled copy of a 1080p mask; cutting with it
    # directly left 4px square stair steps along soft edges ("gritty", 2026-09-23).
    import numpy as np

    width = 1920
    row = np.zeros(width, dtype=np.float64)
    row[:100] = 255
    row[100:140] = np.linspace(
        255, 0, 40
    )  # a wide soft edge, like hair or a dark chair
    mask = Image.fromarray(np.tile(row, (64, 1)).astype(np.uint8), mode="L")

    out = np.asarray(keep_largest_region(mask), dtype=np.int32)[32]

    largest_drop = int(np.max(out[:-1] - out[1:]))
    assert largest_drop <= 40, (
        f"edge drops by {largest_drop} between neighbouring pixels"
    )


def test_keep_largest_region_keeps_size_and_mode() -> None:
    cleaned = keep_largest_region(_mask_with_person_and_mic())

    assert cleaned.size == (400, 300)
    assert cleaned.mode == "L"


def test_keep_largest_region_leaves_an_empty_mask_alone() -> None:
    empty = Image.new("L", (100, 100), 0)

    assert keep_largest_region(empty).getbbox() is None


def test_keep_largest_region_keeps_a_separate_piece_holding_a_detected_hand() -> None:
    # A raised hand whose arm leaves the frame is not connected to the body inside the
    # picture, and was deleted like a stray mic (2026-09-23). Vision's mask is just as
    # sure of both (255), so the tell is Vision's hand detector: pieces holding a hand stay.
    mask = _mask_with_person_and_mic()
    ImageDraw.Draw(mask).rectangle([330, 20, 380, 90], fill=255)  # the raised hand

    cleaned = keep_largest_region(mask, keep_points=[(355, 50)])

    assert cleaned.getpixel((355, 50)) == 255
    assert cleaned.getpixel((280, 135)) == 0  # the mic still goes
    assert cleaned.getpixel((120, 200)) == 255


def test_choke_edge_pulls_the_edge_in_about_3px_at_full_hd() -> None:
    # Vision's mask runs 1-2 px past the person at full strength, so a dark studio wall
    # showed as a rim around the fingers (2026-09-23). A 1 px choke on a 685 px preview
    # removed it; 2 px ate the fingertips. Scaled with width, ~3 px at 1920.
    mask = Image.new("L", (1920, 1080), 0)
    ImageDraw.Draw(mask).rectangle([500, 300, 1400, 1079], fill=255)

    out = choke_edge(mask)

    assert out.size == mask.size and out.mode == "L"
    assert out.getpixel((500, 700)) < 64  # the old outer edge pixel is now background
    assert out.getpixel((506, 700)) == 255  # a few pixels in is untouched
    assert out.getpixel((950, 700)) == 255


def test_choke_edge_never_erodes_more_than_1px_on_small_images() -> None:
    mask = Image.new("L", (685, 400), 0)
    ImageDraw.Draw(mask).rectangle([100, 100, 400, 399], fill=255)

    out = choke_edge(mask)

    assert out.getpixel((103, 200)) == 255


def test_keep_largest_region_concave_union_and_multiple_keep_points() -> None:
    # Verifies that a concave/U-shaped component whose branches merge in lower scanlines
    # is correctly unified as the largest region, while a stray detached blob is dropped
    # and a separate kept component (e.g. hand) is preserved.
    mask = Image.new("L", (500, 400), 0)
    draw = ImageDraw.Draw(mask)
    # Left pillar of U-shape
    draw.rectangle([50, 50, 120, 350], fill=255)
    # Right pillar of U-shape
    draw.rectangle([200, 50, 270, 350], fill=255)
    # Bottom connector linking both pillars
    draw.rectangle([50, 300, 270, 350], fill=255)

    # Detached stray noise blob
    draw.rectangle([350, 50, 390, 90], fill=255)

    # Detached hand blob
    draw.rectangle([350, 200, 420, 270], fill=255)

    cleaned = keep_largest_region(mask, keep_points=[(385, 235)])

    # Both pillars and connector of the U-shape must be preserved
    assert cleaned.getpixel((85, 100)) == 255
    assert cleaned.getpixel((235, 100)) == 255
    assert cleaned.getpixel((160, 325)) == 255

    # Hand blob must be preserved because of keep_points
    assert cleaned.getpixel((385, 235)) == 255

    # Stray noise blob must be dropped
    assert cleaned.getpixel((370, 70)) == 0


def _legacy_mask(mask, points):
    """Small-mask oracle: retain the previous raster labels and tie breaking."""
    import numpy as np
    from PIL import ImageFilter

    full = np.asarray(mask)
    h, w = full.shape
    scale = min(1.0, 480 / w)
    ww, wh = max(1, round(w * scale)), max(1, round(h * scale))
    solid = np.asarray(mask.resize((ww, wh), Image.Resampling.NEAREST)) > 64
    labels = np.zeros(solid.shape, dtype=np.int32)
    parent = [0]

    def root(i):
        while parent[i] != i:
            i = parent[i]
        return i

    for y, x in zip(*np.nonzero(solid), strict=True):
        left = labels[y, x - 1] if x else 0
        up = labels[y - 1, x] if y else 0
        if left and up:
            labels[y, x] = root(left) if left != up else left
            parent[root(up)] = root(left)
        elif left or up:
            labels[y, x] = left or up
        else:
            labels[y, x] = len(parent)
            parent.append(len(parent))

    if len(parent) == 1:
        return full.tobytes()
    labels = np.array([root(i) for i in range(len(parent))])[labels]
    keep = {1 + np.bincount(labels.ravel())[1:].argmax()}
    for x, y in points:
        hand = labels[
            min(wh - 1, max(0, int(y * scale))), min(ww - 1, max(0, int(x * scale)))
        ]
        if hand:
            keep.add(hand)
    grown = np.isin(labels, list(keep))
    for _ in range(3):
        padded = np.pad(grown, 1)
        grown |= (
            padded[:-2, 1:-1] | padded[2:, 1:-1] | padded[1:-1, :-2] | padded[1:-1, 2:]
        )
    weight = (
        Image.fromarray(grown.astype(np.uint8) * 255)
        .resize(mask.size, Image.Resampling.BILINEAR)
        .filter(ImageFilter.GaussianBlur(radius=0.5 / scale))
    )
    return (
        np.round(full.astype(np.float32) * (np.asarray(weight, dtype=np.float32) / 255))
        .astype(np.uint8)
        .tobytes()
    )


def test_mask_label_scan_matches_legacy_pixels_across_generated_masks():
    import numpy as np

    rng = np.random.default_rng(260913)
    for i in range(180):
        w = [1, 2, 19, 37, 480, 483][i % 6]
        h = int(rng.integers(1, 30))
        density = [0, 0.1, 0.4, 0.6, 0.9, 1][(i // 6) % 6]
        fg = rng.random((h, w)) < density
        pixels = np.where(
            fg, rng.integers(65, 256, fg.shape), rng.integers(0, 65, fg.shape)
        )
        mask = Image.fromarray(pixels.astype(np.uint8))
        points = [
            (float(rng.uniform(-3, w + 3)), float(rng.uniform(-3, h + 3)))
            for _ in range(i % 4)
        ]
        assert keep_largest_region(mask, points).tobytes() == _legacy_mask(
            mask, points
        ), i


def test_equal_area_uses_raster_label_tie_break_after_union():
    # The right leg of the U starts first, then the detached bar, then the
    # left leg. At the join, the U inherits the left leg's later label, so
    # the equal-area bar wins. Flipping the union direction flips the result.
    mask = Image.new("L", (42, 15), 0)
    draw = ImageDraw.Draw(mask)
    draw.line([(7, 1), (7, 5), (2, 5), (2, 2)], fill=255)
    draw.line([(21, 1), (33, 1)], fill=255)
    actual = keep_largest_region(mask)
    assert actual.getpixel((3, 5)) == 0
    assert actual.getpixel((25, 1)) == 255
    assert actual.tobytes() == _legacy_mask(mask, [])


def test_choke_edge_is_the_smallest_value_nearby_also_on_a_noisy_mask() -> None:
    # Pillow's MinFilter gives the same, but took seconds on a phone's photo.
    noise = np.random.default_rng(1).integers(0, 256, (90, 1920), dtype=np.uint8)
    mask = Image.fromarray(noise)
    expected = mask.filter(ImageFilter.MinFilter(7)).filter(
        ImageFilter.GaussianBlur(0.5)
    )
    assert choke_edge(mask).tobytes() == expected.tobytes()


def test_a_cutout_leaves_out_the_pixels_nobody_sees() -> None:
    """They were a third of the file, and most of the time it took to write it."""
    photo = Image.new("RGB", (3, 1), (200, 100, 50))
    mask = Image.new("L", (3, 1), 0)
    mask.putpixel((1, 0), 1)
    mask.putpixel((2, 0), 255)
    cutout = cut_out(photo, mask)
    assert list(cutout.getdata()) == [
        (0, 0, 0, 0),
        (200, 100, 50, 1),
        (200, 100, 50, 255),
    ]


def test_pictures_for_the_page_are_packed_fast() -> None:
    # They only go to the page on the same computer: the time spent on making them smaller
    # was most of the wait for a cutout. The byte after 0x78 says how hard zlib tried.
    url = image_to_data_url(Image.new("RGBA", (4, 4)))
    png = base64.b64decode(url.split(",")[1])
    assert png[png.index(b"IDAT") + 4 :][:2] == b"\x78\x01"
