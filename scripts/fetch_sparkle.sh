#!/bin/bash
# Fetch Sparkle, the Mac app updater, into a folder: Sparkle.framework (embedded
# in YouThumber.app by scripts/build_binaries.py) and bin/sign_update (the release workflow signs each
# .dmg with it).
#
#   scripts/fetch_sparkle.sh <folder>
#
# A pinned release with a pinned checksum: a changed archive stops the build.
# Licence: MIT (shipped as Resources/licenses/sparkle/LICENSE).
set -euo pipefail

dest="${1:?usage: fetch_sparkle.sh <folder>}"
version="2.11.1"
sha256="d1ab0b72bb04127d1bc3c530a65521a69399149c772d18937e4b5a18a73ade98"
url="https://github.com/sparkle-project/Sparkle/releases/download/$version/Sparkle-$version.tar.xz"

mkdir -p "$dest"
archive="$dest/Sparkle-$version.tar.xz"
if [ ! -f "$archive" ]; then
  # The default environment may route curl through a local proxy that refuses this host.
  env -u HTTPS_PROXY -u HTTP_PROXY curl -fsSL --retry 3 -o "$archive.part" "$url"
  mv "$archive.part" "$archive"
fi
echo "$sha256  $archive" | shasum -a 256 -c -
tar -xJf "$archive" -C "$dest"
test -d "$dest/Sparkle.framework"
test -x "$dest/bin/sign_update"
echo "Sparkle $version in $dest"
