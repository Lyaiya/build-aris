#!/usr/bin/env python3
"""Rename NF/NFM fonts inside a built Maple Mono archive zip to SNFM in place."""

from __future__ import annotations

import argparse
import io
import re
import zipfile
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

from fontTools.ttLib import TTFont


NF_MARKER_RE = re.compile(r"\bNF(?:Mono|M)?\b")


def _rename_nf_to_snfm(text: str) -> str:
    return NF_MARKER_RE.sub("SNFM", text)


def _repack_ttf_bytes(item: tuple[str, bytes]) -> tuple[str, bytes]:
    filename, data = item
    new_filename = _rename_nf_to_snfm(filename)
    font = TTFont(io.BytesIO(data))
    try:
        for rec in font["name"].names:
            if rec.nameID in (1, 3, 4, 6, 16):
                old_text = rec.toUnicode()
                new_text = _rename_nf_to_snfm(old_text)
                if new_text != old_text:
                    rec.string = new_text
        if "DSIG" in font:
            del font["DSIG"]
        buf = io.BytesIO()
        font.save(buf)
        return new_filename, buf.getvalue()
    finally:
        font.close()


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive", help="Path to the archive zip to repack in place")
    parser.add_argument("--jobs", type=int, default=4, help="Parallel workers (default: 4)")
    args = parser.parse_args()

    archive = Path(args.archive)
    if not archive.is_file():
        raise FileNotFoundError(f"Archive not found: {archive}")

    ttf_items: list[tuple[str, bytes]] = []
    other_items: list[tuple[str, bytes]] = []
    with zipfile.ZipFile(archive, "r") as zin:
        for info in zin.infolist():
            if info.is_dir():
                continue
            raw = zin.read(info.filename)
            if info.filename.lower().endswith(".ttf"):
                ttf_items.append((info.filename, raw))
            else:
                other_items.append((info.filename, raw))

    jobs = max(1, min(args.jobs, len(ttf_items)))
    if jobs > 1:
        with ProcessPoolExecutor(max_workers=jobs) as pool:
            renamed_ttfs = list(pool.map(_repack_ttf_bytes, ttf_items))
    else:
        renamed_ttfs = [_repack_ttf_bytes(item) for item in ttf_items]

    tmp_zip = archive.with_suffix(".zip.tmp")
    with zipfile.ZipFile(tmp_zip, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=6) as zout:
        for name, raw in other_items:
            zout.writestr(name, raw)
        for name, raw in renamed_ttfs:
            zout.writestr(name, raw)

    tmp_zip.replace(archive)
    print(f"[snfm] Repacked {len(renamed_ttfs)} TTF(s) in {archive}")


if __name__ == "__main__":
    main()
