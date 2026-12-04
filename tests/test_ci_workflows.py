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

