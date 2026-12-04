"""ffmpeg fallback for videos AVFoundation cannot play (stub)."""

from __future__ import annotations

EXTRA_VIDEO_SUFFIXES: tuple[str, ...] = ()
SEARCH_DIRS: tuple[str, ...] = ()


def find_tool(name, path_env=None, extra_dirs=SEARCH_DIRS):
    return None


def frame_command(ffmpeg, video, seconds, max_side=None):
    return [ffmpeg, "-i", video]


def duration_command(ffprobe, video):
    return [ffprobe, video]


def choose_backend(avfoundation_can_play, ffmpeg_path):
    return "unsupported"


class FfmpegSource:
    def __init__(self, ffmpeg, ffprobe, video, run=None):
        pass

    def duration(self):
        return 0.0

    def frame_png(self, seconds, max_side=None):
        return None
