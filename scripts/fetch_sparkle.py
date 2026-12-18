"""Downloads the pinned Sparkle release and prints the path of Sparkle.framework.

The pin lives in packaging/sparkle/sparkle.lock. With an empty sha256 the script
fails and prints the computed hash, so it can be reviewed and committed.
"""

from __future__ import annotations

import hashlib
import sys
import tarfile
import urllib.request
from pathlib import Path

LOCK = Path(__file__).resolve().parents[1] / "packaging" / "sparkle" / "sparkle.lock"


def read_lock(path: Path = LOCK) -> dict[str, str]:
    pairs = (
        line.split("=", 1) for line in path.read_text().splitlines() if "=" in line
    )
    return {k.strip(): v.strip() for k, v in pairs}


def main(dest: str) -> int:
    lock = read_lock()
    version = lock["version"]
    url = (
        "https://github.com/sparkle-project/Sparkle/releases/download/"
        f"{version}/Sparkle-{version}.tar.xz"
    )
    out = Path(dest)
    out.mkdir(parents=True, exist_ok=True)
    archive = out / "sparkle.tar.xz"
    with urllib.request.urlopen(url) as resp:
        archive.write_bytes(resp.read())
    digest = hashlib.sha256(archive.read_bytes()).hexdigest()
    if digest != lock.get("sha256", ""):
        print(f"sha256 mismatch or unpinned: {digest}", file=sys.stderr)
        return 1
    with tarfile.open(archive) as tar:
        tar.extractall(out, filter="data")
    print(out / "Sparkle.framework")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1]))
