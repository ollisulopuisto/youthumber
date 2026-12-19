"""The DMG build job must run the macOS-only tests before it packages or signs.

Vision, AVFoundation and Core Image tests skip on Linux. The macOS build job already
holds a macOS runner, so running them there costs no extra runner queue and stops a
broken app from being signed and released.
"""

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
    assert pytest_at < block.index("Import Developer ID certificate")
    assert pytest_at < block.index("Package macOS Standalone App Bundle")


def test_release_notes_come_from_the_changelog_not_generated() -> None:
    """The Sparkle window shows the release body: the CHANGELOG section, not the
    auto-generated pull request list."""
    block = _job_block("build-macos")
    assert "body_path:" in block
    assert "generate_release_notes: true" not in block
    assert "CHANGELOG.md" in block


def test_publishing_a_release_triggers_the_appcast_workflow() -> None:
    """Releases published with GITHUB_TOKEN raise no `release` event, so the appcast
    workflow never starts by itself; the build dispatches it after publishing."""
    block = _job_block("build-macos")
    assert "actions: write" in block
    publish_at = block.index("Publish to GitHub Releases")
    dispatch_at = block.index("appcast.yml")
    assert dispatch_at > publish_at


def test_the_dmg_is_created_through_the_retrying_helper() -> None:
    """A bare `hdiutil create` failed a tag build with "Resource busy"."""
    block = _job_block("build-macos")
    assert "hdiutil create" not in block
    assert "--create-from" in block
