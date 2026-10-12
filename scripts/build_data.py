"""Kopiuje plansze teorii (PNG) z content/test/plansze do assets i generuje src/data/plansze.ts.

Pytania i ich grafiki nie przechodzą już tędy — trafiają do bazy przez scripts/seed_content_db.py.
Uruchom:  python scripts/build_data.py
"""
import json
import shutil
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PLANSZE_SRC = ROOT / "content" / "test" / "plansze"
OUT_DATA = ROOT / "src" / "data"
OUT_P = ROOT / "assets" / "plansze"
OUT_DATA.mkdir(parents=True, exist_ok=True)
OUT_P.mkdir(parents=True, exist_ok=True)

lines = ["// Plik generowany przez scripts/build_data.py", "/* eslint-disable */",
         "export const plansze: { title: string; source: number }[] = ["]
count = 0
for p in sorted(PLANSZE_SRC.glob("*.png")):
    shutil.copy2(p, OUT_P / p.name)
    title = p.stem.replace("_", " ")
    lines.append(f"  {{ title: {json.dumps(title, ensure_ascii=False)}, source: require('../../assets/plansze/{p.name}') }},")
    count += 1
lines.append("];\n")
(OUT_DATA / "plansze.ts").write_text("\n".join(lines), encoding="utf-8")
print(f"plansze={count}")
