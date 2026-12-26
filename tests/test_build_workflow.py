"""The DMG build job must run the macOS-only tests before it packages or signs.

Vision, AVFoundation and Core Image tests skip on Linux. The macOS build job already
holds a macOS runner, so running them there costs no extra runner queue and stops a
broken app from being signed and released.

Four jobs: `build-macos` runs other people's packages and has no keys; `sign-macos` has
the keys and installs nothing; `check-signed` starts the signed app where no keys are;
`publish` is the only one that can write to the repository.
"""

import re
from pathlib import Path

WORKFLOW = (
    Path(__file__).resolve().parents[1] / ".github" / "workflows" / "build-binaries.yml"
)


def _job_block(name: str) -> str:
    lines = WORKFLOW.read_text().splitlines()
    start = next(i for i, line in enumerate(lines) if line == f"  {name}:")
    block = [lines[start]]
    for line in lines[start + 1 :]:
        if line.startswith("  ") and not line.startswith("   "):
            break
        block.append(line)
    return "\n".join(block)


def test_macos_tests_run_before_packaging_and_signing() -> None:
    block = _job_block("build-macos")
    assert "uv run pytest" in block
    assert 'YOUTHUMBER_REQUIRE_MACOS: "1"' in block
    pytest_at = block.index("uv run pytest")
    assert pytest_at < block.index("scripts/build_binaries.py")
    assert "needs: build-macos" in _job_block("sign-macos")


def test_release_notes_come_from_the_changelog_not_generated() -> None:
    """The Sparkle window shows the release body: the CHANGELOG section, not the
    auto-generated pull request list."""
    block = _job_block("publish")
    assert "body_path:" in block
    assert "generate_release_notes: true" not in block
    assert "scripts/release_notes.py" in block


def test_publishing_a_release_triggers_the_appcast_workflow() -> None:
    """Releases published with GITHUB_TOKEN raise no `release` event, so the appcast
    workflow never starts by itself; the build dispatches it after publishing."""
    block = _job_block("publish")
    assert "actions: write" in block
    publish_at = block.index("Publish to GitHub Releases")
    dispatch_at = block.index("appcast.yml")
    assert dispatch_at > publish_at


def test_the_dmg_is_created_through_the_retrying_helper() -> None:
    """A bare `hdiutil create` failed a tag build with "Resource busy"."""
    block = _job_block("sign-macos")
    assert "hdiutil create" not in block
    assert "--create-from" in block


def _jobs() -> dict[str, str]:
    names = re.findall(r"(?m)^  ([\w-]+):$", WORKFLOW.read_text().split("\njobs:\n")[1])
    return {name: _job_block(name) for name in names}


def test_the_job_with_the_keys_runs_nobody_elses_code() -> None:
    """A package that turned bad could read the signing keys from the same machine."""
    keyed = {name: block for name, block in _jobs().items() if "secrets." in block}
    assert list(keyed) == ["sign-macos"]
    block = keyed["sign-macos"]
    assert not re.search(r"\b(npm|npx|uv|uvx|pip|pytest|brew)\b", block)
    # Nor the app, which is made of those packages.
    assert "smoke_test" not in block and "Contents/MacOS" not in block
    for action in re.findall(r"uses: ([\w./-]+)@", block):
        assert action.startswith("actions/"), action


def test_only_publishing_can_write_to_the_repository() -> None:
    text = WORKFLOW.read_text()
    assert "contents: read" in text.split("\njobs:\n")[0]
    writers = [
        name for name, block in _jobs().items() if re.search(r": write\b", block)
    ]
    assert writers == ["publish"]
    condition = _job_block("publish").split("runs-on:")[0]
    assert "startsWith(github.ref, 'refs/tags/v')" in condition
    # Test versions come from main only: a build started by hand on a branch publishes nothing.
    assert "github.event_name == 'push' && github.ref == 'refs/heads/main'" in condition


def test_what_main_publishes_is_a_prerelease() -> None:
    """Without the mark, GitHub calls it the latest release and Sparkle offers it to all."""
    block = _job_block("publish")
    assert "prerelease: ${{ !startsWith(github.ref, 'refs/tags/v') }}" in block
    assert "format('beta-{0}', needs.build-macos.outputs.build)" in block
    # Only test versions are ever deleted.
    assert 'startswith("beta-")' in block
    assert block.index("gh release delete") < block.index("appcast.yml")


def test_the_signed_app_is_started_before_it_is_published() -> None:
    """A library signed wrong stops the app only once the app itself is signed."""
    assert "smoke_test.sh" in _job_block("build-macos")
    assert "smoke_test.sh" in _job_block("check-signed")
    assert re.search(r"needs: \[.*check-signed.*\]", _job_block("publish"))


def test_a_skipped_job_further_up_does_not_skip_the_rest() -> None:
    """`changes` is skipped for a tag, and GitHub skips everything after a skipped job
    unless the condition says otherwise: the release would silently not happen."""
    for name in ("sign-macos", "check-signed", "publish"):
        condition = _job_block(name).split("runs-on:")[0]
        assert "!cancelled()" in condition, name
        assert ".result == 'success'" in condition, name
