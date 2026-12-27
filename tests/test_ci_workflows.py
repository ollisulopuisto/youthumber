"""CI workflow contracts.

A push run on main must not be cancelled by the next merge: the macOS leg and the
setup-uv cache are saved in the job's post step, so a cancelled run saves nothing
and the following run starts cold. Pull requests still cancel their older runs.
"""

import re
import tomllib
from pathlib import Path

WORKFLOWS = Path(__file__).resolve().parents[1] / ".github" / "workflows"
WORKFLOW = WORKFLOWS / "ci.yml"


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


FILTERS = Path(__file__).resolve().parents[1] / ".github" / "filters.yml"


def _filter_paths(name: str) -> list[str]:
    lines = FILTERS.read_text().splitlines()
    start = lines.index(f"{name}:")
    paths = []
    for line in lines[start + 1 :]:
        if line and not line.startswith(" "):
            break
        if line.strip().startswith("- "):
            paths.append(line.strip()[2:].strip("'\""))
    return paths


def test_only_the_build_workflow_itself_triggers_a_macos_build() -> None:
    # Bumping a pinned action in security-pilot.yml used to rebuild, sign and notarize
    # the whole app. No other workflow can change what ends up in the DMG.
    github = [p for p in _filter_paths("packaging") if p.startswith(".github")]
    assert github == [".github/workflows/build-binaries.yml"]


def test_every_workflow_change_still_runs_the_linux_tests() -> None:
    for name in ("frontend", "backend"):
        assert ".github/workflows/**" in _filter_paths(name)


def test_a_newer_merge_really_replaces_an_older_macos_build() -> None:
    # `if: always()` ignores cancellation: GitHub ran a superseded build to its end.
    # !cancelled() still lets the job start when the skipped "changes" job is a need.
    text = (WORKFLOW.parent / "build-binaries.yml").read_text()
    job = text[text.index("  build-macos:") :].split("    runs-on:")[0]
    assert "!cancelled()" in job
    assert "always()" not in job


def test_the_browser_tests_run_when_the_frontend_or_they_change() -> None:
    # Component tests replace the canvas with a stand-in, so a pull request that breaks
    # selecting, dragging or exporting is caught only by these.
    text = WORKFLOW.read_text()
    job = text[text.index("\n  frontend:\n") : text.index("\n  backend:\n")]
    assert job.index("playwright install") < job.index("npm run test:browser")
    assert "browser-tests/**" in _filter_paths("frontend")


def _checkouts(text: str) -> list[str]:
    return re.findall(r"uses: actions/checkout@.*(?:\n(?!\s*- ).*)*", text)


def test_every_action_is_pinned_to_a_commit() -> None:
    # A tag can be moved to other code; the release build holds the signing keys.
    for path in WORKFLOW.parent.glob("*.yml"):
        for ref in re.findall(r"uses: +(\S+)", path.read_text()):
            assert re.fullmatch(r"[\w./-]+@[0-9a-f]{40}", ref), f"{path.name}: {ref}"


def test_no_checkout_leaves_the_token_where_packages_can_read_it() -> None:
    # Only the appcast job pushes, and it installs nothing.
    for path in WORKFLOW.parent.glob("*.yml"):
        if path.name != "appcast.yml":
            for step in _checkouts(path.read_text()):
                assert "persist-credentials: false" in step, path.name


def test_the_appcast_job_asks_pages_to_publish_the_feed() -> None:
    """A push made with GITHUB_TOKEN starts no Pages build: without the request the
    installed apps would read the same old feed for ever, and nothing would be red."""
    text = (WORKFLOWS / "appcast.yml").read_text()
    assert re.search(r"^  pages: write\b", text, re.MULTILINE)
    push = text.index("git push --force origin HEAD:appcast")
    ask = text.index('gh api -X POST "repos/$GITHUB_REPOSITORY/pages/builds"')
    served = text.index("https://ollisulopuisto.github.io/youthumber/appcast.xml", ask)
    assert push < ask < served


def test_what_the_build_runs_is_written_down() -> None:
    """The next steps sign the app: a new release of a build tool must not get there
    before anyone has seen it in a pull request."""
    for path in WORKFLOWS.glob("*.yml"):
        text = path.read_text()
        assert "latest" not in re.findall(
            r'^ +version: "?([\w.]+)', text, re.MULTILINE
        ), path
        for line in re.findall(r"uv sync.*", text):
            assert "--locked" in line, f"{path.name}: {line}"
    config = tomllib.loads((WORKFLOWS.parents[1] / "pyproject.toml").read_text())
    pinned = config["tool"]["uv"]["build-constraint-dependencies"]
    assert all("==" in entry for entry in pinned)
    names = {entry.split("==")[0] for entry in pinned}
    assert {
        "hatchling",
        "pathspec",
        "pluggy",
        "packaging",
        "trove-classifiers",
    } <= names
