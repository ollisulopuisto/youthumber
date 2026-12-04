"""CI workflow contracts.

A push run on main must not be cancelled by the next merge: the macOS leg and the
setup-uv cache are saved in the job's post step, so a cancelled run saves nothing
and the following run starts cold. Pull requests still cancel their older runs.
"""

from pathlib import Path

WORKFLOW = Path(__file__).resolve().parents[1] / ".github" / "workflows" / "ci.yml"


def _concurrency_block() -> str:
    lines = WORKFLOW.read_text().splitlines()
    start = next(i for i, line in enumerate(lines) if line.startswith("concurrency:"))
    block = [lines[start]]
    for line in lines[start + 1 :]:
        if line and not line.startswith(" "):
            break
        block.append(line)
    return "\n".join(block)


def test_push_runs_are_not_cancelled_before_they_save_caches() -> None:
    block = _concurrency_block()
    assert "cancel-in-progress: ${{ github.event_name != 'push' }}" in block


def test_macos_tests_run_in_the_dmg_build_not_on_every_push() -> None:
    # The macOS-only suite runs once per DMG build (build-binaries.yml). A second copy on
    # every push to main only queues for a shared macOS runner (about 30 min measured).
    text = WORKFLOW.read_text()
    assert "runs-on: macos" not in text
    assert "backend-macos" not in text


NIGHTLY = (
    Path(__file__).resolve().parents[1] / ".github" / "workflows" / "macos-nightly.yml"
)


def test_macos_suite_runs_nightly_and_on_demand_but_never_on_prs_or_pushes() -> None:
    # Backend-only changes get no macOS tests until a DMG build, so a scheduled run
    # covers the gap without adding a macOS job to every push or pull request.
    text = NIGHTLY.read_text()
    assert "schedule:" in text and "cron:" in text
    assert "workflow_dispatch:" in text
    assert "pull_request" not in text
    assert "\n  push:" not in text
    assert "runs-on: macos" in text
    assert 'YOUTHUMBER_REQUIRE_MACOS: "1"' in text
    assert "uv run pytest" in text
