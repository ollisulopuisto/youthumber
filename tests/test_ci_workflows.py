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
