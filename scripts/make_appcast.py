"""Write Sparkle's feed, ``appcast.xml``, from the repository's releases.

Run by ``.github/workflows/appcast.yml`` whenever a release is published, edited or
deleted. An item is a published (not draft) release that carries ``sparkle.json``
(``sparkle_item.py``, written by the release build) and the .dmg it names; the newest
``KEEP`` builds are kept. Sparkle compares ``sparkle:version``, the app's build number
(CFBundleVersion, the CalVer), so the newest build wins whatever its tag says.

    make_appcast.py --repo owner/name --out appcast.xml   (GITHUB_TOKEN optional)
"""

from __future__ import annotations

import argparse
import html
import json
import os
import re
import time
import urllib.error
import urllib.request
from collections.abc import Callable
from datetime import datetime
from email.utils import format_datetime
from pathlib import Path
from xml.sax.saxutils import escape, quoteattr

KEEP = 10
KEEP_TEST = 3  # test versions, counted apart so they push no release out
SPARKLE_NS = "http://www.andymatuschak.org/xml-namespaces/sparkle"
RECORD = "sparkle.json"


def _inline(text: str) -> str:
    """Escape, then **bold**, `code` and [text](url): all the CHANGELOG uses."""
    out = html.escape(text, quote=False)
    out = re.sub(r"\*\*(.+?)\*\*", r"<b>\1</b>", out)
    out = re.sub(r"`([^`]+)`", r"<code>\1</code>", out)
    return re.sub(
        r"\[([^\]]+)\]\((https?://[^)\s]+)\)",
        lambda m: f'<a href="{m.group(2)}">{m.group(1)}</a>',
        out,
    )


def notes_html(body: str) -> str:
    """The release notes (Markdown bullets and paragraphs) as the little HTML Sparkle's
    window shows."""
    parts: list[str] = []
    bullets: list[str] = []
    paragraph: list[str] = []

    def flush() -> None:
        if bullets:
            parts.append(
                "<ul>" + "".join(f"<li>{_inline(b)}</li>" for b in bullets) + "</ul>"
            )
            bullets.clear()
        if paragraph:
            parts.append(f"<p>{_inline(' '.join(paragraph))}</p>")
            paragraph.clear()

    for raw in (body or "").splitlines():
        line = raw.strip()
        if not line:
            flush()
        elif line.startswith("#"):
            flush()
            parts.append(f"<p><b>{_inline(line.lstrip('#').strip())}</b></p>")
        elif line.startswith(("- ", "* ")):
            if paragraph:
                flush()
            bullets.append(line[2:])
        elif bullets:
            bullets[-1] += " " + line
        else:
            paragraph.append(line)
    flush()
    return "".join(parts)


def _date(iso: str) -> str:
    return format_datetime(datetime.fromisoformat(iso))


def items(releases: list[dict], fetch: Callable[[str], dict]) -> list[dict]:
    found = []
    for rel in releases:
        if rel.get("draft"):
            continue
        assets = {a["name"]: a["browser_download_url"] for a in rel.get("assets", [])}
        if RECORD not in assets:
            continue
        record = fetch(assets[RECORD])
        if record.get("file") not in assets:
            continue
        # Without a channel an item goes to everyone, so either mark is enough.
        test = rel.get("prerelease") or "channel" in record
        found.append(
            {**record, "url": assets[record["file"]], "release": rel, "test": test}
        )
    found.sort(key=lambda r: tuple(int(p) for p in r["build"].split(".")), reverse=True)
    kept = [r for r in found if not r["test"]][:KEEP]
    kept += [r for r in found if r["test"]][:KEEP_TEST]
    return [r for r in found if r in kept]


def appcast(releases: list[dict], fetch: Callable[[str], dict]) -> str:
    lines = [
        '<?xml version="1.0" encoding="utf-8"?>',
        f'<rss version="2.0" xmlns:sparkle="{SPARKLE_NS}">',
        "<channel>",
        "<title>YouThumber</title>",
    ]
    for item in items(releases, fetch):
        rel = item["release"]
        notes = notes_html(rel.get("body", ""))
        lines += [
            "<item>",
            f"<title>{escape('YouThumber ' + item['version'])}</title>",
            f"<pubDate>{_date(rel['published_at'])}</pubDate>",
            f"<sparkle:version>{escape(item['build'])}</sparkle:version>",
            (
                f"<sparkle:shortVersionString>{escape(item['version'])}"
                "</sparkle:shortVersionString>"
            ),
            (
                f"<sparkle:minimumSystemVersion>{escape(item['minimumSystemVersion'])}"
                "</sparkle:minimumSystemVersion>"
            ),
            *(["<sparkle:channel>beta</sparkle:channel>"] if item["test"] else []),
            f"<link>{escape(rel.get('html_url', ''))}</link>",
            f"<description>{escape(notes)}</description>",
            (
                f'<enclosure url={quoteattr(item["url"])} length="{int(item["length"])}" '
                'type="application/octet-stream" '
                f"sparkle:edSignature={quoteattr(item['edSignature'])}/>"
            ),
            "</item>",
        ]
    lines += ["</channel>", "</rss>", ""]
    return "\n".join(lines)


def _get(url: str, attempts: int = 4) -> bytes:
    if not url.startswith("https://"):
        raise SystemExit(f"not an https address: {url}")
    request = urllib.request.Request(url, headers={"User-Agent": "youthumber-appcast"})
    token = os.environ.get("GITHUB_TOKEN")
    if token and url.startswith("https://api.github.com/"):
        request.add_header("Authorization", f"Bearer {token}")
    for attempt in range(1, attempts + 1):
        try:
            with urllib.request.urlopen(request, timeout=60) as response:
                return response.read()
        except (urllib.error.URLError, TimeoutError):
            # A runner can lose its first connections; a rerun of the whole job is
            # not needed for that.
            if attempt == attempts:
                raise
            time.sleep(2**attempt)
    raise AssertionError("unreachable")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    parser.add_argument("--repo", required=True)
    parser.add_argument("--out", type=Path, required=True)
    args = parser.parse_args()
    releases: list[dict] = []
    for page in range(1, 6):
        batch = json.loads(
            _get(
                f"https://api.github.com/repos/{args.repo}/releases"
                f"?per_page=100&page={page}"
            )
        )
        releases += batch
        if len(batch) < 100:
            break
    text = appcast(releases, lambda url: json.loads(_get(url)))
    args.out.write_text(text, encoding="utf-8")
    print(f"{args.out}: {text.count('<item>')} items")


if __name__ == "__main__":
    main()
