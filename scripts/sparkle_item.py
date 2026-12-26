"""Write ``sparkle.json``: what the Sparkle feed needs to know about one release.

The release build (``.github/workflows/build-binaries.yml``) signs the notarised
.dmg with Sparkle's ``sign_update`` and passes its output line here; the record goes
up with the release, and ``make_appcast.py`` reads it once the release is published.

    sparkle_item.py --dmg <file> --version 26.12.17.3 --build 26.12.17.3 \\
        --signature 'sparkle:edSignature="..." length="..."' --out <sparkle.json>
"""

from __future__ import annotations

import argparse
import json
import re
from pathlib import Path

#: The app's own minimum (LSMinimumSystemVersion of the packaged app).
MIN_MACOS = "13.0"

_LINE = re.compile(r'sparkle:edSignature="([A-Za-z0-9+/=]{80,100})"\s+length="(\d+)"')


def record(dmg: Path, version: str, build: str, signature_line: str) -> dict:
    """The record, after checking that the signature is for this very file."""
    found = _LINE.search(signature_line)
    if found is None:
        raise SystemExit(f"sign_update said something else: {signature_line.strip()!r}")
    length = int(found.group(2))
    if length != dmg.stat().st_size:
        raise SystemExit(
            f"the signature is for {length} bytes, {dmg.name} has {dmg.stat().st_size}"
        )
    if not re.fullmatch(r"\d+(\.\d+){3,4}", build):
        raise SystemExit(f"bad build number {build!r} (want CalVer, e.g. 26.12.18.1)")
    # Five numbers: a test version, which only those who asked for them get.
    channel = {"channel": "beta"} if build.count(".") == 4 else {}
    return {
        **channel,
        "file": dmg.name,
        "version": version,
        "build": build,
        "edSignature": found.group(1),
        "length": length,
        "minimumSystemVersion": MIN_MACOS,
    }


def main(argv: list[str] | None = None) -> None:
    parser = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    parser.add_argument("--dmg", type=Path, required=True)
    parser.add_argument("--version", required=True)
    parser.add_argument("--build", required=True)
    parser.add_argument("--signature", required=True)
    parser.add_argument("--out", type=Path, required=True)
    args = parser.parse_args(argv)
    item = record(args.dmg, args.version, args.build, args.signature)
    args.out.write_text(json.dumps(item, indent=2) + "\n", encoding="utf-8")
    print(f"{args.out}: build {item['build']}, {item['length']} bytes")


if __name__ == "__main__":
    main()
