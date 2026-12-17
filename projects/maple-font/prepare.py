#!/usr/bin/env python3
"""Replace Maple Mono's NF-Base-Mono font with converted SymbolsNerdFontMono."""

from __future__ import annotations

import io
import json
import os
import urllib.request
import zipfile
from pathlib import Path

from fontTools.ttLib import TTFont
from fontTools.ttLib.scaleUpem import scale_upem

BASE_CANDIDATES = (
    Path("sources/MapleMono-NF-Base-Mono.ttf"),
    Path("source/MapleMono-NF-Base-Mono.ttf"),
)


def _find_nf_base() -> Path:
    for candidate in BASE_CANDIDATES:
        if candidate.is_file():
            return candidate
    raise FileNotFoundError(
        f"Cannot find MapleMono-NF-Base-Mono.ttf in {[str(p) for p in BASE_CANDIDATES]}"
    )


def _read_nerd_font_version() -> str | None:
    config_path = Path("config.json")
    if not config_path.is_file():
        return None
    data = json.loads(config_path.read_text(encoding="utf-8"))
    nf = data.get("nerd_font")
    if isinstance(nf, dict) and isinstance(nf.get("version"), str) and nf["version"]:
        return nf["version"].lstrip("v")
    return None


def _download_symbols_mono(version: str | None) -> bytes:
    if version:
        url = f"https://github.com/ryanoasis/nerd-fonts/releases/download/v{version}/NerdFontsSymbolsOnly.zip"
    else:
        url = "https://github.com/ryanoasis/nerd-fonts/releases/latest/download/NerdFontsSymbolsOnly.zip"

    headers = {"User-Agent": "build-aris/maple-font-prepare"}
    token = os.environ.get("GH_TOKEN") or os.environ.get("GITHUB_TOKEN")
    if token:
        headers["Authorization"] = f"Bearer {token}"

    print(f"[snfm] Downloading {url}")
    req = urllib.request.Request(url, headers=headers)
    with urllib.request.urlopen(req, timeout=120) as resp:
        zip_bytes = resp.read()

    with zipfile.ZipFile(io.BytesIO(zip_bytes)) as zf:
        for name in zf.namelist():
            if Path(name).name == "SymbolsNerdFontMono-Regular.ttf":
                return zf.read(name)
    raise FileNotFoundError("SymbolsNerdFontMono-Regular.ttf not found in NerdFontsSymbolsOnly.zip")


def _read_vertical_metrics(font_path: Path) -> dict[str, int]:
    with TTFont(font_path) as ref:
        hhea = ref["hhea"]
        os2 = ref["OS/2"]
        return {
            "hhea_ascent": hhea.ascent,
            "hhea_descent": hhea.descent,
            "hhea_lineGap": hhea.lineGap,
            "typo_ascender": os2.sTypoAscender,
            "typo_descender": os2.sTypoDescender,
            "typo_lineGap": os2.sTypoLineGap,
            "win_ascent": os2.usWinAscent,
            "win_descent": os2.usWinDescent,
        }


def _convert_symbols_to_nf_base(ttf_bytes: bytes, output_path: Path) -> int:
    ref_metrics = _read_vertical_metrics(output_path)
    font = TTFont(io.BytesIO(ttf_bytes))
    try:
        if font["head"].unitsPerEm != 1000:
            scale_upem(font, 1000)

        target_center = (ref_metrics["hhea_ascent"] + ref_metrics["hhea_descent"]) / 2
        source_center = (font["hhea"].ascent + font["hhea"].descent) / 2
        dy = round(target_center - source_center)

        old_order = font.getGlyphOrder()
        name_map = {
            g: (g if g in (".notdef", "space") else f"snfm_{g}")
            for g in old_order
        }

        glyf = font["glyf"]
        hmtx = font["hmtx"]
        new_glyf = {}
        new_hmtx = {}
        for old, new in name_map.items():
            g = glyf[old]
            if g.isComposite():
                for comp in g.components:
                    comp.glyphName = name_map[comp.glyphName]
                    if dy and hasattr(comp, "transform") and hasattr(comp, "y"):
                        (_, xy), (_, yy) = comp.transform
                        comp.x = round(comp.x - xy * dy)
                        comp.y = round(comp.y + (1 - yy) * dy)
            elif dy and g.numberOfContours > 0:
                g.coordinates.translate((0, dy))
            new_glyf[new] = g
            adv, lsb = hmtx[old]
            new_hmtx[new] = (600 if adv != 0 else 0, lsb)

        new_order = [name_map[g] for g in old_order]
        glyf.glyphs = new_glyf
        glyf.glyphOrder = new_order
        if dy:
            for g in new_glyf.values():
                if g.numberOfContours != 0:
                    g.recalcBounds(glyf)
            hhea = font["hhea"]
            hhea.ascent = ref_metrics["hhea_ascent"]
            hhea.descent = ref_metrics["hhea_descent"]
            hhea.lineGap = ref_metrics["hhea_lineGap"]
            os2 = font["OS/2"]
            os2.sTypoAscender = ref_metrics["typo_ascender"]
            os2.sTypoDescender = ref_metrics["typo_descender"]
            os2.sTypoLineGap = ref_metrics["typo_lineGap"]
            os2.usWinAscent = ref_metrics["win_ascent"]
            os2.usWinDescent = ref_metrics["win_descent"]

        hmtx.metrics = new_hmtx
        font.setGlyphOrder(new_order)
        font["maxp"].numGlyphs = len(new_order)
        if "hhea" in font:
            font["hhea"].numberOfHMetrics = len(new_hmtx)

        for table in font["cmap"].tables:
            table.cmap = {cp: name_map[g] for cp, g in table.cmap.items() if g in name_map}

        if "DSIG" in font:
            del font["DSIG"]

        font.save(output_path)
        return dy
    finally:
        font.close()


def main() -> None:
    base_path = _find_nf_base()
    version = _read_nerd_font_version()
    ttf_bytes = _download_symbols_mono(version)
    dy = _convert_symbols_to_nf_base(ttf_bytes, base_path)
    print(
        f"[snfm] Replaced {base_path} with converted SymbolsNerdFontMono "
        f"(v{version or 'latest'}, dy={dy:+d})."
    )


if __name__ == "__main__":
    main()
