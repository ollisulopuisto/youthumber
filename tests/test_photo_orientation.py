"""The face and background endpoints must both see the photo as shown (#210)."""

import base64
import io

import pytest
from fastapi.testclient import TestClient
from PIL import Image, ImageDraw

from youthumber import server


@pytest.mark.parametrize(
    ("orientation", "transform"),
    [
        (2, Image.Transpose.FLIP_LEFT_RIGHT),
        (3, Image.Transpose.ROTATE_180),
        (6, Image.Transpose.ROTATE_270),
        (8, Image.Transpose.ROTATE_90),
    ],
    ids=["mirror", "upside-down", "original-quarter-turn", "other-quarter-turn"],
)
@pytest.mark.parametrize("endpoint", ["/remove", "/detect-faces"])
def test_photo_pixels_are_upright_before_detection(
    monkeypatch, endpoint, orientation, transform
):
    # Four different corners catch flips and half turns that do not change dimensions.
    photo = Image.new("RGB", (80, 60), "white")
    draw = ImageDraw.Draw(photo)
    draw.rectangle((0, 0, 39, 29), fill="red")
    draw.rectangle((40, 0, 79, 29), fill="green")
    draw.rectangle((0, 30, 39, 59), fill="blue")
    photo.getexif()[0x0112] = orientation
    buf = io.BytesIO()
    photo.save(buf, format="JPEG", exif=photo.getexif())
    raw = buf.getvalue()
    with Image.open(io.BytesIO(raw)) as stored:
        expected = stored.convert("RGB").transpose(transform)

    seen = []

    def capture(image_bytes):
        with Image.open(io.BytesIO(image_bytes)) as handed_off:
            seen.append(
                (handed_off.convert("RGB"), handed_off.getexif().get(0x0112, 1))
            )
        return seen[-1][0]

    def fake_detect(image_bytes):
        capture(image_bytes)
        return []

    def fake_segment(image_bytes, *, model):
        image = capture(image_bytes)
        return image.convert("RGBA"), Image.new("L", image.size, 255), "test"

    monkeypatch.setattr(server, "HAS_VISION", False)
    monkeypatch.setattr(server, "HAS_FACES", True)
    monkeypatch.setattr(server, "detect_faces", fake_detect)
    monkeypatch.setattr(server, "segment_image", fake_segment)
    data_url = "data:image/jpeg;base64," + base64.b64encode(raw).decode("ascii")
    with TestClient(server.create_app(), base_url="http://127.0.0.1") as client:
        response = client.post(endpoint, json={"image": data_url})
    assert response.status_code == 200
    assert len(seen) == 1
    actual, tag = seen[0]
    assert actual.size == expected.size
    # The middle of each quarter: packed as a JPEG once more, only its edges change visibly.
    for x in (actual.width // 4, actual.width * 3 // 4):
        for y in (actual.height // 4, actual.height * 3 // 4):
            got, want = actual.getpixel((x, y)), expected.getpixel((x, y))
            assert got == pytest.approx(want, abs=3), (
                "detector got the stored pixels instead of the EXIF-oriented pixels"
            )
    assert tag == 1, "a decoder could apply the orientation again"
