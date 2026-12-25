"""Apple Silicon Vision & Core ML person segmentation engine."""

import base64
import io
import logging
import sys
from importlib.util import find_spec

from PIL import ExifTags, Image, ImageFilter, ImageOps

logger = logging.getLogger(__name__)

# Check if Apple Vision framework is available on macOS. Only checked for, not
# imported: importing Quartz and Vision took ~9 s on a cold start (2026-10-21), which
# kept the app window from opening. They are imported where they are used.
HAS_VISION = False
if sys.platform == "darwin":
    HAS_VISION = all(find_spec(name) for name in ("Quartz", "Vision", "Foundation"))
    if HAS_VISION:
        logger.info(
            "Apple Vision framework found (Apple Neural Engine / Metal enabled)"
        )
    else:
        logger.warning("Apple Vision framework not available. Using fallback mode.")
else:
    logger.info("Non-macOS platform detected (%s). Using fallback mode.", sys.platform)


def decode_base64_image(image_str: str) -> bytes:
    """Decodes raw base64 or data URL formatted image string to bytes."""
    if "," in image_str and image_str.startswith("data:"):
        _, encoded = image_str.split(",", 1)
    else:
        encoded = image_str
    return base64.b64decode(encoded, validate=True)


def open_photo(image_bytes: bytes) -> Image.Image:
    """Opens the kinds of picture the editor takes. Pillow knows many more, and runs
    another program (Ghostscript) for some of them."""
    return Image.open(io.BytesIO(image_bytes), formats=("PNG", "JPEG", "WEBP"))


def upright_image_bytes(image_bytes: bytes) -> bytes:
    """The image with its EXIF rotation applied to the pixels.

    Phones store portrait photos sideways plus a "rotate me" tag. Browsers obey the tag,
    but PIL and CGImage hand out the raw pixels, so masks and face boxes made from them
    would not line up with what the editor shows. Upright images are returned untouched.
    Turned ones become a JPEG, as they were: a 12 MP PNG takes seconds to pack and read.
    """
    with open_photo(image_bytes) as img:
        if img.getexif().get(ExifTags.Base.Orientation, 1) == 1:
            return image_bytes
        upright = ImageOps.exif_transpose(img)
    buf = io.BytesIO()
    upright.convert("RGB").save(buf, format="JPEG", quality=95, subsampling=0)
    return buf.getvalue()


def image_to_data_url(image: Image.Image, format: str = "PNG") -> str:
    """Encodes a PIL Image into a base64 data URL.

    A PNG is packed lightly: it only goes to the page on the same computer, and packing it
    well took most of the wait for a cutout.
    """
    buf = io.BytesIO()
    options = {"compress_level": 1} if format.upper() == "PNG" else {}
    image.save(buf, format=format, **options)
    b64 = base64.b64encode(buf.getvalue()).decode("utf-8")
    mime = "image/png" if format.upper() == "PNG" else "image/jpeg"
    return f"data:{mime};base64,{b64}"


# Mask values above this count as part of a region. At 200 a mic touching the host's
# shoulder (alpha 40-145) came off, but it had been covering the shirt, so it left a
# hole in the person (2026-09-23). At 64 things touching the body stay; only pieces
# floating free of it are dropped.
REGION_CONNECT_THRESHOLD = 64
REGION_EDGE_GROW = 2  # work-scale pixels of soft edge kept at full strength around the body (~8px at 1080p)
# Further work-scale pixels over which the rest fades out instead of a hard cut. On a
# 1080p soft-edge ramp the worst jump between neighbouring pixels was 156 with a hard
# cut, 24 with fade 1 and 14 with fade 2; 1 leaves less haze where a removed object
# touched the body (2026-09-23).
REGION_FADE = 1
REGION_WORK_WIDTH = (
    480  # regions are found on a downscaled copy; 1080p masks otherwise take seconds
)


def keep_largest_region(
    mask: Image.Image, keep_points: list[tuple[float, float]] | None = None
) -> Image.Image:
    """Keeps only the largest connected region of a soft person mask, plus any region
    holding one of ``keep_points`` (pixel x, y; detected hands).

    Vision's person segmentation also keeps objects near the person — a microphone in
    front of the host came out as a floating grey blob (2026-09-23). Anything not
    connected to the main body is dropped; soft edges of the kept region are preserved.
    """
    import numpy as np

    full = np.asarray(mask.convert("L"))
    height, width = full.shape
    scale = min(1.0, REGION_WORK_WIDTH / width)
    work_w, work_h = max(1, round(width * scale)), max(1, round(height * scale))
    small = np.asarray(
        mask.convert("L").resize((work_w, work_h), Image.Resampling.NEAREST)
    )
    solid = small > REGION_CONNECT_THRESHOLD
    if not solid.any():
        return mask.convert("L")

    # Optimization: Two-pass raster scan with disjoint-set (Union-Find) labeling avoids
    # hundreds of thousands of tuple allocations and per-pixel Python queue BFS iterations.
    parent = [0]

    def find(i: int) -> int:
        root = i
        while parent[root] != root:
            root = parent[root]
        curr = i
        while curr != root:
            parent[curr], curr = root, parent[curr]
        return root

    # Give each row a zero-valued left border, so the same offset lookups
    # work for every foreground pixel. Scan in the original raster order:
    # the union direction determines which of two equal-size regions wins.
    stride = work_w + 1
    positions = np.flatnonzero(np.pad(solid, ((1, 0), (1, 0)))).tolist()
    labels_uf = [0] * ((work_h + 1) * stride)
    next_label = 1
    for i in positions:
        left = labels_uf[i - 1]
        up = labels_uf[i - stride]
        if left and up and left != up:
            root = find(left)
            parent[find(up)] = root
            labels_uf[i] = root
        elif left or up:
            labels_uf[i] = left or up
        else:
            labels_uf[i] = next_label
            parent.append(next_label)
            next_label += 1

    lut = np.zeros(next_label, dtype=np.int32)
    for i in range(1, next_label):
        lut[i] = find(i)
    labels = lut[np.asarray(labels_uf, dtype=np.int32).reshape(-1, stride)[1:, 1:]]
    sizes = np.bincount(labels.ravel())

    # Grow past the body so its soft (below-threshold) edge survives, plus a ring to fade in.
    kept = {int(np.argmax(sizes[1:])) + 1 if len(sizes) > 1 else 0}
    for x, y in keep_points or []:
        wx = min(work_w - 1, max(0, int(x * scale)))
        wy = min(work_h - 1, max(0, int(y * scale)))
        if labels[wy, wx]:
            kept.add(int(labels[wy, wx]))
    grown = np.isin(labels, list(kept))
    for _ in range(REGION_EDGE_GROW + REGION_FADE):
        step = grown.copy()
        step[1:] |= grown[:-1]
        step[:-1] |= grown[1:]
        step[:, 1:] |= grown[:, :-1]
        step[:, :-1] |= grown[:, 1:]
        grown = step

    # Scale the kept area back up smoothly and fade it out, rather than cutting with the
    # blocky low-res shape — that left 4px stair steps along soft edges.
    weight = (
        Image.fromarray(grown.astype(np.uint8) * 255)
        .resize((width, height), Image.Resampling.BILINEAR)
        .filter(ImageFilter.GaussianBlur(radius=(REGION_FADE / 2) / scale))
    )
    faded = full.astype(np.float32) * (np.asarray(weight, dtype=np.float32) / 255.0)
    return Image.fromarray(np.round(faded).astype(np.uint8), mode="L")


# Vision's mask runs 1-2 px past the person at full strength, leaving a rim of the
# studio wall around fingers (2026-09-23). 1 px on a 685 px frame removed it and 2 px
# ate fingertips, so the choke scales with width: 3 px at 1920.
CHOKE_PX_AT_FULL_HD = 3


def choke_edge(mask: Image.Image) -> Image.Image:
    """Pulls a soft mask's edge in by a few pixels, scaled to the image width."""
    import numpy as np

    radius = max(1, round(mask.width * CHOKE_PX_AT_FULL_HD / 1920))
    # The smallest value within the radius, down and then across. Pillow's MinFilter gives
    # the same, but looks at the whole square for each pixel: seconds for a phone's photo.
    lowest = np.asarray(mask.convert("L"))
    for _ in range(2):
        padded = np.pad(lowest, ((radius, radius), (0, 0)), mode="edge")
        lowest = padded[: len(lowest)].copy()
        for shift in range(1, 2 * radius + 1):
            np.minimum(lowest, padded[shift : shift + len(lowest)], out=lowest)
        lowest = lowest.T
    return Image.fromarray(np.ascontiguousarray(lowest)).filter(
        ImageFilter.GaussianBlur(0.5)
    )


def cut_out(photo: Image.Image, mask: Image.Image) -> Image.Image:
    """The photo with ``mask`` as its alpha, and black where nothing of it shows: those
    pixels were a third of the file, and slow to pack."""
    cutout = Image.new("RGB", photo.size)
    cutout.paste(photo, mask=mask.point(lambda value: 255 if value else 0))
    cutout.putalpha(mask)
    return cutout


MAX_HANDS = 8
HAND_JOINT_MIN_CONFIDENCE = 0.3


_context = None


def _ci_context():
    """One Core Image context for every cutout: creating one compiles Metal pipelines."""
    global _context
    if _context is None:
        import Quartz

        _context = Quartz.CIContext.context()
    return _context


def _hand_points(observations, width: int, height: int) -> list[tuple[float, float]]:
    """Pixel positions (top-left origin) of every confidently detected hand joint."""
    import Vision

    points = []
    for observation in observations:
        joints, _err = observation.recognizedPointsForGroupKey_error_(
            Vision.VNHumanHandPoseObservationJointsGroupNameAll, None
        )
        for point in (joints or {}).values():
            if point.confidence() >= HAND_JOINT_MIN_CONFIDENCE:
                location = point.location()
                points.append((location.x * width, (1 - location.y) * height))
    return points


def _vision_person(
    image_bytes: bytes,
) -> tuple[Image.Image, Image.Image, list[tuple[float, float]]]:
    """Runs Vision's person segmentation and hand detection.

    Returns (image, person mask at image size, detected hand joints in pixels).
    """
    import Quartz
    import Vision
    from Foundation import NSData

    orig = open_photo(image_bytes).convert("RGB")
    width, height = orig.size

    nsdata = NSData.dataWithBytes_length_(image_bytes, len(image_bytes))
    img_source = Quartz.CGImageSourceCreateWithData(nsdata, None)
    if not img_source:
        raise ValueError("Could not parse image data via Quartz")

    cg_image = Quartz.CGImageSourceCreateImageAtIndex(img_source, 0, None)
    if not cg_image:
        raise ValueError("Could not create CGImage from source data")

    request = (
        Vision.VNGeneratePersonSegmentationRequest.alloc().initWithCompletionHandler_(
            None
        )
    )
    request.setQualityLevel_(
        Vision.VNGeneratePersonSegmentationRequestQualityLevelAccurate
    )

    # Hands tell a raised hand (arm out of frame, so not joined to the body) from a
    # stray object; the region cleanup keeps pieces that hold one.
    hands = Vision.VNDetectHumanHandPoseRequest.alloc().initWithCompletionHandler_(None)
    hands.setMaximumHandCount_(MAX_HANDS)

    handler = Vision.VNImageRequestHandler.alloc().initWithCGImage_options_(
        cg_image, None
    )
    success, err = handler.performRequests_error_([request, hands], None)
    if not success or not request.results():
        raise RuntimeError(f"Vision segmentation request failed: {err}")

    observation = request.results()[0]
    pixel_buffer = observation.pixelBuffer()

    ci_img = Quartz.CIImage.imageWithCVPixelBuffer_(pixel_buffer)
    ci_context = _ci_context()
    cg_mask = ci_context.createCGImage_fromRect_(ci_img, ci_img.extent())

    data = Quartz.CFDataCreateMutable(None, 0)
    dest = Quartz.CGImageDestinationCreateWithData(data, "public.png", 1, None)
    Quartz.CGImageDestinationAddImage(dest, cg_mask, None)
    Quartz.CGImageDestinationFinalize(dest)

    mask_pil = Image.open(io.BytesIO(bytes(data))).convert("L")
    return (
        orig,
        mask_pil.resize((width, height), Image.Resampling.BILINEAR),
        _hand_points(hands.results() or [], width, height),
    )


def segment_with_vision(image_bytes: bytes) -> tuple[Image.Image, Image.Image]:
    """Segments a person using macOS Vision framework (VNGeneratePersonSegmentationRequest).

    Returns (cutout_image, mask_image).
    """
    orig, person, hands = _vision_person(image_bytes)
    mask = choke_edge(keep_largest_region(person, keep_points=hands))
    return cut_out(orig, mask), mask


def segment_with_matting(
    image_bytes: bytes, matter
) -> tuple[Image.Image, Image.Image, Image.Image]:
    """BiRefNet's edges, kept where Vision finds the person.

    Returns (cutout, person-only mask, mask with objects such as a mic stand or chair).
    """
    from .matting import combine_masks

    orig, person, hands = _vision_person(image_bytes)
    person_only, with_objects = combine_masks(matter.matte(orig), person, hands)
    return cut_out(orig, person_only), person_only, with_objects


def segment_fallback(image_bytes: bytes) -> tuple[Image.Image, Image.Image]:
    """Fallback segmenter when Vision framework is unavailable."""
    orig = open_photo(image_bytes).convert("RGB")
    width, height = orig.size

    mask = Image.new("L", (width, height), 0)
    from PIL import ImageDraw

    draw = ImageDraw.Draw(mask)
    draw.ellipse(
        [int(width * 0.15), int(height * 0.05), int(width * 0.85), int(height * 0.95)],
        fill=255,
    )

    return cut_out(orig, mask), mask


def segment_image(
    image_bytes: bytes, model: str = "apple-vision-ane"
) -> tuple[Image.Image, Image.Image, str]:
    """Runs segmentation on input image bytes and returns (cutout, mask, model_id)."""
    if HAS_VISION:
        cutout, mask = segment_with_vision(image_bytes)
        model_id = "apple-vision-ane"
    else:
        cutout, mask = segment_fallback(image_bytes)
        model_id = f"{model}-fallback"

    return cutout, mask, model_id
