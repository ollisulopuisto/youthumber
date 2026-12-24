"""ffmpeg fallback for videos AVFoundation cannot play.

AVFoundation stays the first choice. Only a file it cannot play (an .mkv, .webm,
.avi and so on) goes through ffmpeg, and only to grab single frames: each frame is a
fast seek (``-ss`` before ``-i``) that decodes from the nearest keyframe, so a long
video is never transcoded or remuxed. The frames feed the same Vision pipeline.
"""

from __future__ import annotations

import os
import shutil
import subprocess
from collections.abc import Callable, Sequence

# Containers AVFoundation does not play. Whether a given file works still depends on
# ffmpeg; a file ffmpeg cannot read fails the scan with a clear error. No .ts: that is
# also TypeScript, and a dropped source file must not open the video scan.
EXTRA_VIDEO_SUFFIXES: tuple[str, ...] = (
    ".mkv",
    ".webm",
    ".avi",
    ".mts",
    ".m2ts",
    ".mpg",
    ".mpeg",
    ".wmv",
    ".flv",
    ".ogv",
    ".3gp",
    ".mxf",
    ".vob",
)

# A Finder-launched app has a minimal PATH that misses Homebrew and MacPorts.
SEARCH_DIRS: tuple[str, ...] = (
    "/opt/homebrew/bin",
    "/usr/local/bin",
    "/opt/local/bin",
)

# ffmpeg goes by a file's content, not its name: a playlist called clip.mkv would send it
# to any address or file the playlist names. Only containers that hold the video themselves.
INPUT_LIMITS: tuple[str, ...] = (
    "-format_whitelist",
    "matroska,webm,avi,mpegts,mpeg,mpegvideo,asf,flv,ogg,mov,mp4,m4a,3gp,3g2,mj2,mxf",
    "-protocol_whitelist",
    "file",
)

FRAME_TIMEOUT_SECONDS = 60
PROBE_TIMEOUT_SECONDS = 30


def find_tool(
    name: str,
    path_env: str | None = None,
    extra_dirs: Sequence[str] = SEARCH_DIRS,
) -> str | None:
    """Path of an executable on PATH or in the usual package-manager directories."""
    search = path_env if path_env is not None else os.environ.get("PATH", "")
    found = shutil.which(name, path=search)
    if found:
        return found
    for directory in extra_dirs:
        candidate = os.path.join(directory, name)
        if os.path.isfile(candidate) and os.access(candidate, os.X_OK):
            return candidate
    return None


def frame_command(
    ffmpeg: str, video: str, seconds: float, max_side: int | None = None
) -> list[str]:
    """One frame at ``seconds`` as PNG on stdout. ``-ss`` before ``-i`` is a fast seek.

    The path is its own argument (never a shell string). ``max_side`` caps the longer
    side for scanning; leave it out for a full-size grab.
    """
    cmd = [
        ffmpeg,
        "-nostdin",
        "-v",
        "error",
        "-ss",
        str(seconds),
        *INPUT_LIMITS,
        "-i",
        video,
        "-frames:v",
        "1",
        "-an",
        "-sn",
    ]
    if max_side:
        side = int(max_side)
        cmd += [
            "-vf",
            f"scale='if(gt(iw,ih),min({side},iw),-2)':'if(gt(iw,ih),-2,min({side},ih))'",
        ]
    return [*cmd, "-f", "image2pipe", "-c:v", "png", "-"]


def duration_command(ffprobe: str, video: str) -> list[str]:
    return [
        ffprobe,
        "-v",
        "error",
        *INPUT_LIMITS,
        "-show_entries",
        "format=duration",
        "-of",
        "default=noprint_wrappers=1:nokey=1",
        video,
    ]


def choose_backend(avfoundation_can_play: bool, ffmpeg_path: str | None) -> str:
    """AVFoundation first; ffmpeg only for what it cannot play."""
    if avfoundation_can_play:
        return "avfoundation"
    return "ffmpeg" if ffmpeg_path else "unsupported"


class FfmpegSource:
    """Duration and single frames of one video, read with ffmpeg and ffprobe."""

    def __init__(
        self,
        ffmpeg: str,
        ffprobe: str,
        video: str,
        run: Callable[..., subprocess.CompletedProcess] | None = None,
    ) -> None:
        self._ffmpeg = ffmpeg
        self._ffprobe = ffprobe
        self._video = video
        self._run = run or subprocess.run

    def duration(self) -> float:
        try:
            result = self._run(
                duration_command(self._ffprobe, self._video),
                capture_output=True,
                timeout=PROBE_TIMEOUT_SECONDS,
                check=False,
            )
            return float(result.stdout.decode().strip().splitlines()[0])
        except (OSError, subprocess.SubprocessError, ValueError, IndexError):
            return 0.0

    def frame_png(self, seconds: float, max_side: int | None = None) -> bytes | None:
        """PNG bytes of the frame at ``seconds``, or None if ffmpeg could not produce one."""
        try:
            result = self._run(
                frame_command(self._ffmpeg, self._video, seconds, max_side),
                capture_output=True,
                timeout=FRAME_TIMEOUT_SECONDS,
                check=False,
            )
        except (OSError, subprocess.SubprocessError):
            return None
        if result.returncode != 0 or not result.stdout:
            return None
        return result.stdout
