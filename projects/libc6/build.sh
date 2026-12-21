#!/usr/bin/env bash
set -euo pipefail

apt-get -qq download libc6
dpkg-deb -x libc6_*.deb raw

mkdir -p dist libc6/bin libc6/lib libc6/share/doc/libc6
for dir in raw/usr/lib/x86_64-linux-gnu raw/lib/x86_64-linux-gnu; do
  [ -d "$dir" ] || continue
  cp -af "$dir"/*.so* libc6/lib/
done
cp raw/usr/share/doc/libc6/copyright libc6/share/doc/libc6/copyright
cp /usr/share/common-licenses/LGPL-2.1 libc6/share/doc/libc6/LGPL-2.1

libc6/lib/ld-linux-x86-64.so.2 --library-path libc6/lib libc6/lib/libc.so.6
tar --owner=0 --group=0 -czf dist/libc6-linux-x86_64.tar.gz libc6
