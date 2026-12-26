"""Print a version's section of CHANGELOG.md: what Sparkle's update window shows.

release_notes.py 26.12.26.1          the release's own section
release_notes.py --test 26.12.26.1   what is unreleased so far, for a test version
"""

import re
import sys
from pathlib import Path


def _section(text: str, name: str) -> str | None:
    heading = re.search(r"(?m)^## \[" + re.escape(name) + r"\].*$", text)
    if not heading:
        return None
    return re.split(r"(?m)^## ", text[heading.end() :], maxsplit=1)[0].strip()


def notes(text: str, version: str, test: bool = False) -> str:
    if test:
        # Right after a new version number nothing is unreleased: show the newest version.
        newest = re.search(r"(?m)^## \[(\d[^\]]*)\]", text)
        return (
            _section(text, "Unreleased")
            or (newest and _section(text, newest.group(1)))
            or "A test version."
        )
    found = _section(text, version)
    if found is None:
        raise SystemExit(f"CHANGELOG.md has no section for {version}")
    return found


if __name__ == "__main__":
    changelog = Path("CHANGELOG.md").read_text(encoding="utf-8")
    print(notes(changelog, sys.argv[-1], test="--test" in sys.argv))
