"""ffmpeg fallback for containers AVFoundation cannot play (issue #152).

AVFoundation stays first. ffmpeg only grabs single frames by fast seek, so a
long video is never transcoded or remuxed.
"""

import subprocess
import threading
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path

import pytest
from fastapi import HTTPException

from youthumber.ffmpegframes import (
    EXTRA_VIDEO_SUFFIXES,
    FfmpegSource,
    choose_backend,
    duration_command,
    find_tool,
    frame_command,
)
from youthumber.gui import dropped_video_paths
from youthumber.server import resolve_video_path


def test_frame_command_seeks_before_the_input_and_takes_one_frame() -> None:
    cmd = frame_command("/x/ffmpeg", "/v/a b.mkv", 12.5)

    assert cmd[0] == "/x/ffmpeg"
    assert "-ss" in cmd
    assert "-i" in cmd
    assert "-frames:v" in cmd
    assert cmd.index("-ss") < cmd.index("-i")  # fast seek, not decode-and-discard
    assert cmd[cmd.index("-ss") + 1] == "12.5"
    assert (
        cmd[cmd.index("-i") + 1] == "/v/a b.mkv"
    )  # one argument, never a shell string
    assert cmd[cmd.index("-frames:v") + 1] == "1"
    assert "-an" in cmd
    assert "copy" not in cmd  # no remux, no transcode of the file
    assert cmd[-1] == "-"  # the frame comes back on stdout


def test_frame_command_scales_down_only_when_asked() -> None:
    assert "-vf" not in frame_command("ffmpeg", "v.mkv", 1.0)
    scaled = frame_command("ffmpeg", "v.mkv", 1.0, max_side=1280)
    assert "-vf" in scaled
    assert "1280" in scaled[scaled.index("-vf") + 1]


def test_duration_command_asks_ffprobe_for_the_container_duration() -> None:
    cmd = duration_command("/x/ffprobe", "/v/a.mkv")
    assert cmd[0] == "/x/ffprobe"
    assert "format=duration" in " ".join(cmd)
    assert cmd[-1] == "/v/a.mkv"


@pytest.mark.parametrize(
    ("avf_ok", "ffmpeg", "expected"),
    [
        (True, "/x/ffmpeg", "avfoundation"),  # AVFoundation first, even with ffmpeg
        (True, None, "avfoundation"),
        (False, "/x/ffmpeg", "ffmpeg"),
        (False, None, "unsupported"),
    ],
)
def test_choose_backend_prefers_avfoundation(avf_ok, ffmpeg, expected) -> None:
    assert choose_backend(avf_ok, ffmpeg) == expected


def test_find_tool_looks_in_the_homebrew_style_dirs_a_gui_app_misses(
    tmp_path: Path,
) -> None:
    tool = tmp_path / "ffmpeg"
    tool.write_text("#!/bin/sh\n")
    tool.chmod(0o755)

    found = find_tool("ffmpeg", path_env="/nonexistent", extra_dirs=(str(tmp_path),))

    assert found == str(tool)
    assert find_tool("ffmpeg", path_env="/nonexistent", extra_dirs=()) is None


def _fake_run(stdout: bytes, code: int = 0):
    calls: list[list[str]] = []

    def run(cmd, **kwargs):
        calls.append(cmd)
        return subprocess.CompletedProcess(cmd, code, stdout=stdout, stderr=b"")

    return run, calls


def test_source_reads_duration_from_ffprobe() -> None:
    run, calls = _fake_run(b"5432.100000\n")
    source = FfmpegSource("/x/ffmpeg", "/x/ffprobe", "/v/a.mkv", run=run)

    assert source.duration() == pytest.approx(5432.1)
    assert calls[0][0] == "/x/ffprobe"


def test_source_returns_frame_bytes_and_none_when_ffmpeg_gives_nothing() -> None:
    run, calls = _fake_run(b"\x89PNG-bytes")
    source = FfmpegSource("/x/ffmpeg", "/x/ffprobe", "/v/a.mkv", run=run)
    assert source.frame_png(30.0, max_side=1280) == b"\x89PNG-bytes"
    assert len(calls) == 1
    assert "-ss" in calls[0]

    empty, _ = _fake_run(b"")
    assert FfmpegSource("f", "p", "v.mkv", run=empty).frame_png(30.0) is None
    failed, _ = _fake_run(b"junk", code=1)
    assert FfmpegSource("f", "p", "v.mkv", run=failed).frame_png(30.0) is None


def test_extra_suffixes_cover_common_non_apple_containers() -> None:
    for suffix in (".mkv", ".webm", ".avi"):
        assert suffix in EXTRA_VIDEO_SUFFIXES
    assert ".txt" not in EXTRA_VIDEO_SUFFIXES
    # TypeScript files share .ts; a dropped source file must not open the video scan.
    assert ".ts" not in EXTRA_VIDEO_SUFFIXES


def test_a_dropped_mkv_is_opened_and_a_text_file_still_is_not() -> None:
    event = {
        "dataTransfer": {
            "files": [
                {"name": "a.mkv", "pywebviewFullPath": "/x/a.mkv"},
                {"name": "n.txt", "pywebviewFullPath": "/x/n.txt"},
            ]
        }
    }
    assert dropped_video_paths(event) == ["/x/a.mkv"]


def test_resolve_video_path_accepts_mkv_and_still_rejects_text(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setenv("HOME", str(tmp_path))
    mkv = tmp_path / "clip.mkv"
    mkv.write_bytes(b"x")
    txt = tmp_path / "notes.txt"
    txt.write_text("x")

    def accepted(path: Path) -> bool:
        try:
            resolve_video_path(str(path))
        except HTTPException:
            return False
        return True

    assert accepted(mkv)
    assert not accepted(txt)


# What says it is a video can be a playlist that sends ffmpeg elsewhere.
PLAYLISTS = {
    "dash": (
        '<?xml version="1.0"?><MPD xmlns="urn:mpeg:dash:schema:mpd:2011" type="static"'
        ' mediaPresentationDuration="PT1S"'
        ' profiles="urn:mpeg:dash:profile:isoff-on-demand:2011"><Period>'
        '<AdaptationSet mimeType="video/mp4"><Representation id="1" bandwidth="1">'
        '<BaseURL>{url}</BaseURL><SegmentBase indexRange="0-1"/></Representation>'
        "</AdaptationSet></Period></MPD>"
    ),
    "hls": "#EXTM3U\n#EXT-X-TARGETDURATION:1\n#EXTINF:1,\n{url}\n#EXT-X-ENDLIST\n",
    "concat": "ffconcat version 1.0\nfile {url}\n",
}


def test_ffmpeg_and_ffprobe_open_only_real_video_containers() -> None:
    for cmd in (frame_command("ffmpeg", "v.mkv", 1), duration_command("ffprobe", "v")):
        allowed = cmd[cmd.index("-format_whitelist") + 1].split(",")
        assert not {"dash", "hls", "concat", "sdp", "rtsp", "image2"} & set(allowed)
        assert cmd[cmd.index("-protocol_whitelist") + 1] == "file"


needs_ffmpeg = pytest.mark.skipif(
    not (find_tool("ffmpeg") and find_tool("ffprobe")), reason="ffmpeg not installed"
)


@needs_ffmpeg
@pytest.mark.parametrize("kind", PLAYLISTS)
def test_a_playlist_named_mkv_reaches_no_server(tmp_path, kind) -> None:
    asked = []

    class Handler(BaseHTTPRequestHandler):
        def do_GET(self) -> None:
            asked.append(self.path)
            self.send_error(404)

        def log_message(self, *args) -> None:
            pass

    server = HTTPServer(("127.0.0.1", 0), Handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    try:
        video = tmp_path / "clip.mkv"
        url = f"http://127.0.0.1:{server.server_port}/secret.mp4"
        video.write_text(PLAYLISTS[kind].format(url=url))
        source = FfmpegSource(find_tool("ffmpeg"), find_tool("ffprobe"), str(video))
        assert source.duration() == 0.0
        assert source.frame_png(0) is None
    finally:
        server.shutdown()
        server.server_close()
    assert asked == []


@needs_ffmpeg
@pytest.mark.parametrize(
    ("suffix", "codec"),
    [
        (".mkv", "mpeg4"),
        (".webm", "libvpx"),
        (".avi", "mpeg4"),
        (".mts", "mpeg2video"),
        (".m2ts", "mpeg2video"),
        (".mpg", "mpeg2video"),
        (".mpeg", "mpeg1video"),
        (".wmv", "wmv2"),
        (".flv", "flv"),
        (".ogv", "libtheora"),
        (".3gp", "mpeg4"),
        (".mxf", "mpeg2video"),
        (".vob", "mpeg2video"),
        (".mp4", "mpeg4"),
        (".mov", "mpeg4"),
    ],
)
def test_every_kind_of_video_we_offer_still_opens(tmp_path, suffix, codec) -> None:
    ffmpeg, video = find_tool("ffmpeg"), tmp_path / f"clip{suffix}"
    make = [ffmpeg, "-v", "error", "-f", "lavfi", "-i", "testsrc=s=320x240:r=25:d=1"]
    subprocess.run([*make, "-c:v", codec, str(video)], check=True, timeout=30)
    source = FfmpegSource(ffmpeg, find_tool("ffprobe"), str(video))
    assert source.duration() > 0.5
    assert source.frame_png(0).startswith(b"\x89PNG")
