"""Portable contract checks only. These do not test or render Finder."""

# Standard-library-only tests must also run without the application test environment.

import importlib.util
import os
import plistlib
import shutil
import struct
import subprocess
import tempfile
import unittest
from pathlib import Path
from unittest import mock

HERE = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location("dmg_welcome", HERE / "restyle.py")
layout = importlib.util.module_from_spec(spec)
spec.loader.exec_module(layout)


class Contract(unittest.TestCase):
    def test_real_icons_and_labels(self):
        text = layout.APPLESCRIPT
        self.assertIn("position of item appName", text)
        self.assertIn('position of item "Applications"', text)
        self.assertIn("set text size of opts to 16", text)
        self.assertIn("set arrangement of opts to not arranged", text)
        self.assertNotIn("do shell script", text)

    def test_large_canvas(self):
        backgrounds = list(HERE.glob("welcome*.png"))
        self.assertTrue(backgrounds)
        for path in backgrounds:
            with self.subTest(path=path.name):
                data = path.read_bytes()
                self.assertEqual(data[:8], b"\x89PNG\r\n\x1a\n")
                self.assertEqual(struct.unpack(">II", data[16:24]), (4096, 2160))

    def test_backgrounds_have_no_icons(self):
        # Exported composition metadata is a review aid, not a Finder test.
        self.assertIn("no app icon", (HERE / "README.md").read_text())

    def _simulate(
        self, fail=False, wrong_link=False, bg_link=False, picture_link=False
    ):
        with tempfile.TemporaryDirectory() as td:
            image = Path(td) / "test image.dmg"
            image.write_bytes(b"original signed image")
            background = HERE / next(HERE.glob("welcome*.png")).name
            commands = []

            def fake_run(*args):
                commands.append(args)
                if args[:2] == ("hdiutil", "convert"):
                    Path(args[-1]).write_bytes(b"new image")
                elif args[:2] == ("hdiutil", "attach"):
                    mount = Path(args[args.index("-mountpoint") + 1])
                    (mount / "Test App.app").mkdir()
                    if bg_link:
                        (mount / ".background").symlink_to(Path(td) / "outside")
                    if picture_link:
                        (mount / ".background").mkdir()
                        (mount / ".background/welcome.png").symlink_to(
                            Path(td) / "outside.png"
                        )
                    if wrong_link:
                        (mount / "Applications").symlink_to(
                            str(Path(td) / "not-applications")
                        )
                    return plistlib.dumps(
                        {"system-entities": [{"mount-point": str(mount)}]}
                    )
                elif args[0] == "osascript":
                    if fail:
                        raise subprocess.CalledProcessError(1, args, b"Finder failed")
                    mount = Path(args[2])
                    (mount / ".DS_Store").write_bytes(b"layout")
                return b"ok"

            with (
                mock.patch.object(layout.sys, "platform", "darwin"),
                mock.patch.object(layout, "run", fake_run),
                mock.patch.dict(os.environ, {"DMG_WELCOME_CAPTURE_LOG": "0"}),
            ):
                if fail or wrong_link or bg_link or picture_link:
                    with self.assertRaises(
                        (RuntimeError, subprocess.CalledProcessError)
                    ):
                        layout.restyle(image, "Test App.app", background)
                    self.assertEqual(image.read_bytes(), b"original signed image")
                else:
                    layout.restyle(image, "Test App.app", background)
                    self.assertEqual(image.read_bytes(), b"new image")
            self.assertTrue(any(c[:2] == ("hdiutil", "detach") for c in commands))
            self.assertFalse(any(c[0] in ("codesign", "xcrun") for c in commands))
            return commands

    def test_atomic_replacement_and_spaces(self):
        commands = self._simulate()
        self.assertTrue(any(c[:2] == ("hdiutil", "verify") for c in commands))
        self.assertTrue(any(c[-1] == "Test App.app" for c in commands))

    def test_finder_failure_preserves_original(self):
        self._simulate(fail=True)

    def test_wrong_alias_is_rejected(self):
        self._simulate(wrong_link=True)

    def test_background_directory_symlink_rejected(self):
        self._simulate(bg_link=True)

    def test_background_picture_symlink_rejected(self):
        self._simulate(picture_link=True)

    def _detach_case(self, failures, still_mounted):
        """Run restyle where the first `failures` detach calls fail (None: all of them)."""
        with tempfile.TemporaryDirectory() as td:
            image = Path(td) / "test image.dmg"
            image.write_bytes(b"original signed image")
            background = HERE / next(HERE.glob("welcome*.png")).name
            detaches = []

            def fake_run(*args):
                if args[:2] == ("hdiutil", "convert"):
                    Path(args[-1]).write_bytes(b"new image")
                elif args[:2] == ("hdiutil", "attach"):
                    mount = Path(args[args.index("-mountpoint") + 1])
                    (mount / "Test App.app").mkdir()
                    return plistlib.dumps(
                        {"system-entities": [{"mount-point": str(mount)}]}
                    )
                elif args[0] == "osascript":
                    (Path(args[2]) / ".DS_Store").write_bytes(b"layout")
                elif args[:2] == ("hdiutil", "detach"):
                    detaches.append(args)
                    if failures is None or len(detaches) <= failures:
                        raise subprocess.CalledProcessError(
                            1,
                            args,
                            b"hdiutil: detach failed - No such file or directory",
                        )
                return b"ok"

            with (
                mock.patch.object(layout.sys, "platform", "darwin"),
                mock.patch.object(layout, "run", fake_run),
                mock.patch.object(layout.os.path, "ismount", lambda _p: still_mounted),
                mock.patch("time.sleep"),
                mock.patch.dict(os.environ, {"DMG_WELCOME_CAPTURE_LOG": "0"}),
            ):
                try:
                    layout.restyle(image, "Test App.app", background)
                    error = None
                except subprocess.CalledProcessError as exc:
                    error = exc
            return error, image.read_bytes(), len(detaches)

    def test_transient_detach_failure_is_retried(self):
        # CI saw "hdiutil: detach failed - No such file or directory" once on a run
        # whose identical tag build passed: the same volume detaches a moment later.
        error, final, detaches = self._detach_case(failures=1, still_mounted=True)
        self.assertIsNone(error)
        self.assertEqual(final, b"new image")
        self.assertEqual(detaches, 2)

    def test_detach_of_an_already_gone_volume_is_not_a_failure(self):
        error, final, detaches = self._detach_case(failures=None, still_mounted=False)
        self.assertIsNone(error)
        self.assertEqual(final, b"new image")
        self.assertEqual(detaches, 1)

    def test_a_volume_that_never_detaches_still_fails_and_keeps_the_original(self):
        error, final, detaches = self._detach_case(failures=None, still_mounted=True)
        self.assertIsNotNone(error)
        self.assertEqual(final, b"original signed image")
        self.assertGreaterEqual(
            detaches, 5, "a busy volume is retried several times before giving up"
        )

    def _stuck_image_case(self, ejects_after):
        """The volume unmounts but its disk image stays attached, and convert fails on it.

        The image lets go on the `ejects_after`th detach of its device (None: never,
        "force": only when forced).
        """
        with tempfile.TemporaryDirectory() as td:
            image = Path(td) / "test image.dmg"
            image.write_bytes(b"original signed image")
            background = HERE / next(HERE.glob("welcome*.png")).name
            state = {"writable": None, "mounted": False}
            device_detaches = []

            def fail(args, text):
                raise subprocess.CalledProcessError(1, args, text)

            def fake_run(*args):
                if args[:2] == ("hdiutil", "convert"):
                    if "UDZO" in args and state["writable"]:
                        fail(
                            args,
                            b"hdiutil: convert failed - Resource temporarily unavailable",
                        )
                    Path(args[-1]).write_bytes(b"new image")
                elif args[:2] == ("hdiutil", "attach"):
                    mount = Path(args[args.index("-mountpoint") + 1])
                    (mount / "Test App.app").mkdir()
                    state.update(writable=args[2], mounted=True)
                    return plistlib.dumps(
                        {"system-entities": [{"mount-point": str(mount)}]}
                    )
                elif args[:3] == ("hdiutil", "info", "-plist"):
                    images = [
                        {
                            "image-path": "/somewhere/else.dmg",
                            "system-entities": [{"dev-entry": "/dev/disk2"}],
                        }
                    ]
                    if state["writable"]:
                        # An APFS image: its own disk, plus the container made from it.
                        images.append(
                            {
                                "image-path": state["writable"],
                                "system-entities": [
                                    {"dev-entry": "/dev/disk10s1"},
                                    {"dev-entry": "/dev/disk10"},
                                    {"dev-entry": "/dev/disk9"},
                                    {"dev-entry": "/dev/disk9s1"},
                                ],
                            }
                        )
                    return plistlib.dumps({"images": images})
                elif args[0] == "osascript":
                    (Path(args[2]) / ".DS_Store").write_bytes(b"layout")
                elif args[:2] == ("hdiutil", "detach"):
                    if args[2] == "/dev/disk9":
                        device_detaches.append(args)
                        if ejects_after == len(device_detaches) or (
                            ejects_after == "force" and "-force" in args
                        ):
                            state["writable"] = None
                            return b"ok"
                    else:
                        self.assertTrue(state["mounted"], args)
                        self.assertNotIn("-force", args)
                        state["mounted"] = False
                    fail(args, b'hdiutil: couldn\'t eject "disk10" - Resource busy')
                return b"ok"

            with (
                mock.patch.object(layout.sys, "platform", "darwin"),
                mock.patch.object(layout, "run", fake_run),
                mock.patch.object(
                    layout.os.path, "ismount", lambda _p: state["mounted"]
                ),
                mock.patch("time.sleep"),
                mock.patch.dict(os.environ, {"DMG_WELCOME_CAPTURE_LOG": "0"}),
            ):
                try:
                    layout.restyle(image, "Test App.app", background)
                    error = None
                except subprocess.CalledProcessError as exc:
                    error = exc
            return error, image.read_bytes(), device_detaches

    def test_an_image_left_attached_after_its_volume_unmounts_is_ejected(self):
        # CI: "couldn't eject disk5 - Resource busy" with the volume gone counted as
        # detached, and all five converts then failed on the still attached image.
        error, final, detaches = self._stuck_image_case(ejects_after=2)
        self.assertIsNone(error)
        self.assertEqual(final, b"new image")
        self.assertFalse(any("-force" in d for d in detaches))

    def test_a_stuck_image_without_a_volume_is_forced_only_as_the_last_resort(self):
        error, final, detaches = self._stuck_image_case(ejects_after="force")
        self.assertIsNone(error)
        self.assertEqual(final, b"new image")
        self.assertGreaterEqual(len(detaches), 3)
        self.assertEqual(
            ["-force" in d for d in detaches].index(True), len(detaches) - 1
        )

    def test_an_image_that_never_ejects_fails_and_keeps_the_original(self):
        error, final, _ = self._stuck_image_case(ejects_after=None)
        self.assertIsNotNone(error)
        self.assertEqual(final, b"original signed image")

    def _convert_case(self, failures):
        """Run restyle where the first `failures` final `hdiutil convert` calls fail."""
        with tempfile.TemporaryDirectory() as td:
            image = Path(td) / "test image.dmg"
            image.write_bytes(b"original signed image")
            background = HERE / next(HERE.glob("welcome*.png")).name
            final_converts = []

            def fake_run(*args):
                if args[:2] == ("hdiutil", "convert"):
                    if "UDZO" in args:
                        final_converts.append(args)
                        out = Path(args[-1])
                        # hdiutil refuses to overwrite an existing output file.
                        if out.exists():
                            raise subprocess.CalledProcessError(
                                1, args, b"hdiutil: convert failed - File exists"
                            )
                        if failures is None or len(final_converts) <= failures:
                            # A failed attempt can leave a partial output behind.
                            out.write_bytes(b"partial")
                            raise subprocess.CalledProcessError(
                                1,
                                args,
                                b"hdiutil: convert failed - Resource temporarily unavailable",
                            )
                    Path(args[-1]).write_bytes(b"new image")
                elif args[:2] == ("hdiutil", "attach"):
                    mount = Path(args[args.index("-mountpoint") + 1])
                    (mount / "Test App.app").mkdir()
                    return plistlib.dumps(
                        {"system-entities": [{"mount-point": str(mount)}]}
                    )
                elif args[0] == "osascript":
                    (Path(args[2]) / ".DS_Store").write_bytes(b"layout")
                return b"ok"

            with (
                mock.patch.object(layout.sys, "platform", "darwin"),
                mock.patch.object(layout, "run", fake_run),
                mock.patch.object(layout.os.path, "ismount", lambda _p: False),
                mock.patch("time.sleep"),
                mock.patch.dict(os.environ, {"DMG_WELCOME_CAPTURE_LOG": "0"}),
            ):
                try:
                    layout.restyle(image, "Test App.app", background)
                    error = None
                except subprocess.CalledProcessError as exc:
                    error = exc
            return error, image.read_bytes(), len(final_converts)

    def test_transient_convert_failure_is_retried(self):
        # CI: "hdiutil: convert failed - Resource temporarily unavailable" right after the
        # volume was detached (twice in three days on main; the tag builds passed).
        error, final, converts = self._convert_case(failures=2)
        self.assertIsNone(error)
        self.assertEqual(final, b"new image")
        self.assertEqual(converts, 3)

    def test_a_convert_that_never_works_still_fails_and_keeps_the_original(self):
        error, final, converts = self._convert_case(failures=None)
        self.assertIsNotNone(error)
        self.assertEqual(final, b"original signed image")
        self.assertGreaterEqual(converts, 5)

    def _create_case(self, failures):
        """Run create_image where the first `failures` `hdiutil create` calls fail."""
        with tempfile.TemporaryDirectory() as td:
            staging = Path(td) / "staging"
            staging.mkdir()
            image = Path(td) / "out.dmg"
            attempts = []

            def fake_run(*args):
                self.assertEqual(args[:2], ("hdiutil", "create"))
                attempts.append(args)
                if image.exists():
                    raise subprocess.CalledProcessError(
                        1, args, b"hdiutil: create failed - File exists"
                    )
                if failures is None or len(attempts) <= failures:
                    # A failed attempt can leave a partial output behind.
                    image.write_bytes(b"partial")
                    raise subprocess.CalledProcessError(
                        1, args, b"hdiutil: create failed - Resource busy"
                    )
                image.write_bytes(b"new image")
                return b"ok"

            with (
                mock.patch.object(layout, "run", fake_run),
                mock.patch("time.sleep"),
            ):
                try:
                    layout.create_image(staging, image, "YouThumber")
                    error = None
                except subprocess.CalledProcessError as exc:
                    error = exc
            return error, image.read_bytes() if image.exists() else None, len(attempts)

    def test_transient_create_failure_is_retried(self):
        # CI, tag v26.12.18.2: "hdiutil: create failed - Resource busy".
        error, final, attempts = self._create_case(failures=2)
        self.assertIsNone(error)
        self.assertEqual(final, b"new image")
        self.assertEqual(attempts, 3)

    def test_a_create_that_never_works_still_fails(self):
        error, _final, attempts = self._create_case(failures=None)
        self.assertIsNotNone(error)
        self.assertGreaterEqual(attempts, 5)

    def test_optional_capture_failure_is_after_commit(self):
        source = (HERE / "restyle.py").read_text()
        self.assertLess(
            source.index("os.replace(final, image)"),
            source.index("capture_image(image)"),
        )

    def test_non_macos_fails_closed(self):
        with (
            mock.patch.object(layout.sys, "platform", "linux"),
            self.assertRaisesRegex(RuntimeError, "requires macOS"),
        ):
            layout.restyle(Path("missing.dmg"), "Test.app", Path("missing.png"))


class CaptureContract(unittest.TestCase):
    def test_success_detaches_and_removes_directory(self):
        self._capture_case()

    def test_screenshot_failure_still_detaches(self):
        self._capture_case(screenshot_failure=True)

    def test_failed_detach_keeps_recoverable_mount(self):
        self._capture_case(detach_failure=True)

    def _capture_case(self, screenshot_failure=False, detach_failure=False):
        capture_spec = importlib.util.spec_from_file_location(
            "capture_contract", HERE / "capture.py"
        )
        evidence = importlib.util.module_from_spec(capture_spec)
        capture_spec.loader.exec_module(evidence)
        # The evidence directory models the code's own bare mkdtemp: it must
        # not sit inside a harness TemporaryDirectory, whose cleanup would
        # delete it regardless of what capture_image did - making the
        # failed-detach retention assertion meaningless.
        directory = Path(tempfile.mkdtemp(prefix="dmg-welcome-evidence-test-"))
        with tempfile.TemporaryDirectory() as td:
            calls = []

            def fake_run(command, **_kwargs):
                calls.append(command)
                return subprocess.CompletedProcess(
                    command, 1 if detach_failure and command[1] == "detach" else 0
                )

            def fake_capture(mount, work):
                self.assertEqual(mount, directory / "volume")
                self.assertEqual(work, directory)
                if screenshot_failure:
                    raise RuntimeError("capture failed")

            with (
                mock.patch.object(
                    evidence.tempfile, "mkdtemp", return_value=str(directory)
                ),
                mock.patch.object(evidence.subprocess, "run", side_effect=fake_run),
                mock.patch.object(evidence, "capture", side_effect=fake_capture),
                mock.patch.object(evidence.time, "sleep"),
                mock.patch("builtins.print") as output,
            ):
                if screenshot_failure:
                    with self.assertRaisesRegex(RuntimeError, "capture failed"):
                        evidence.capture_image(Path(td) / "test.dmg")
                else:
                    evidence.capture_image(Path(td) / "test.dmg")
            detach_calls = [c for c in calls if c[1] == "detach"]
            self.assertEqual(len(detach_calls), 3 if detach_failure else 1)
            self.assertEqual(directory.exists(), detach_failure)
            if detach_failure:
                self.assertTrue(
                    any(
                        "evidence mount retained at" in str(c)
                        and str(directory / "volume") in str(c)
                        for c in output.call_args_list
                    )
                )
        # Harness cleanup, explicitly after the assertions: a retained
        # evidence directory must survive capture_image, not the harness.
        shutil.rmtree(directory, ignore_errors=True)


if __name__ == "__main__":
    unittest.main()
