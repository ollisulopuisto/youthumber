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
