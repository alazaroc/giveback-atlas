#!/usr/bin/env python3
"""Embeds the WOFF fonts used by the yearbook image as base64 (src/lib/yearbook/fonts.generated.ts).

Usage: python3 scripts/embed-fonts.py <path-to-node_modules/@fontsource>
Needs @fontsource/inter and @fontsource/fraunces installed somewhere (they are not app dependencies).
"""
import base64
import sys
from pathlib import Path

FONTS = {
    "INTER_400": "inter/files/inter-latin-400-normal.woff",
    "INTER_600": "inter/files/inter-latin-600-normal.woff",
    "FRAUNCES_600": "fraunces/files/fraunces-latin-600-normal.woff",
    "FRAUNCES_400_ITALIC": "fraunces/files/fraunces-latin-400-italic.woff",
}

def main() -> None:
    root = Path(sys.argv[1])
    lines = [
        "// Generated from @fontsource (SIL Open Font License 1.1). Embedded so image rendering never depends on the filesystem.",
        "// Regenerate with scripts/embed-fonts.py if the fonts change.",
    ]
    for name, rel in FONTS.items():
        lines.append(f'export const {name} = "{base64.b64encode((root / rel).read_bytes()).decode()}";')
    out = Path(__file__).resolve().parent.parent / "src/lib/yearbook/fonts.generated.ts"
    out.write_text("\n".join(lines) + "\n")
    print("wrote", out)

if __name__ == "__main__":
    main()
