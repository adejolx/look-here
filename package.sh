#!/bin/sh
# Writes the zip to upload to the Chrome Web Store.
set -e
cd "$(dirname "$0")"
v=$(sed -n 's/.*"version": "\([^"]*\)".*/\1/p' extension/manifest.json)
mkdir -p dist
rm -f "dist/look-here-$v.zip"
cd extension
zip -qrX "../dist/look-here-$v.zip" . -x '.*' 'icons/icon.svg'
echo "dist/look-here-$v.zip"
