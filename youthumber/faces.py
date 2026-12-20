"""Face boxes in a single image, via Apple Vision (macOS only)."""

from __future__ import annotations

from importlib.util import find_spec

HAS_FACES = find_spec("Vision") is not None


def to_top_left(
    rects: list[tuple[float, float, float, float]],
) -> list[dict[str, float]]:
    """Vision boxes (x, y, w, h; origin bottom-left) as top-left origin boxes."""
    return [
        {"x": x, "y": 1.0 - y - h, "width": w, "height": h}
        for (x, y, w, h) in rects
        if w > 0 and h > 0
    ]


def detect_faces(image_bytes: bytes) -> list[dict[str, float]]:
    """Every face Vision finds, as normalised top-left boxes (largest first)."""
    import Quartz
    import Vision
    from Foundation import NSData

    nsdata = NSData.dataWithBytes_length_(image_bytes, len(image_bytes))
    source = Quartz.CGImageSourceCreateWithData(nsdata, None)
    cg_image = (
        Quartz.CGImageSourceCreateImageAtIndex(source, 0, None) if source else None
    )
    if not cg_image:
        raise ValueError("Could not create CGImage from source data")

    request = Vision.VNDetectFaceRectanglesRequest.alloc().initWithCompletionHandler_(
        None
    )
    handler = Vision.VNImageRequestHandler.alloc().initWithCGImage_options_(
        cg_image, None
    )
    success, _err = handler.performRequests_error_([request], None)
    if not success:
        return []
    rects = []
    for face in request.results() or []:
        b = face.boundingBox()
        rects.append(
            (
                float(b.origin.x),
                float(b.origin.y),
                float(b.size.width),
                float(b.size.height),
            )
        )
    boxes = to_top_left(rects)
    boxes.sort(key=lambda f: f["width"] * f["height"], reverse=True)
    return boxes
