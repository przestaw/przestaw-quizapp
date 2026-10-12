"""Generuje grafiki testowe i branding aplikacji (proste kształty, bez zewnętrznych pakietów).

Użycie:
    python scripts/make_test_assets.py

Wynik (deterministyczny, opis w doc/MIGRACJA.md):
    content/test/images/*.png   ikony kursów i grafiki pytań dla content/test/seed.json
    content/test/plansze/*.png  plansze teorii dla scripts/build_data.py
    content/test/theory/*.png   plansze rozdziałów teorii dla content/test/theory.json
    assets/*.png                ikona, splash i warstwy ikony adaptacyjnej (app.json)
    app/src/main/res/...        ikony launchera i splash natywnej powłoki
"""
import struct
import zlib
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
RES = ROOT / "app" / "src" / "main" / "res"

BG = (11, 11, 15)          # theme.colors.bg
PANEL = (20, 20, 26)       # theme.colors.panel
ACCENT = (121, 80, 242)    # theme.colors.primary
STEEL = (79, 143, 176)     # theme.colors.steelLight
GOLD = (245, 159, 0)       # theme.colors.gold
WHITE = (255, 255, 255)
CLEAR = (0, 0, 0, 0)


def rgba(color):
    return bytes(color) + b"\xff" if len(color) == 3 else bytes(color)


def png(w, h, rows):
    """rows: lista bajtów RGBA (w*4) na wiersz."""
    assert len(rows) == h and all(len(r) == w * 4 for r in rows), "kształt wykracza poza obraz"
    raw = b"".join(b"\x00" + r for r in rows)

    def chunk(tag, data):
        return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)

    return (b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 6, 0, 0, 0))
            + chunk(b"IDAT", zlib.compress(raw, 9)) + chunk(b"IEND", b""))


def canvas(w, h, bg, shapes):
    """Obraz w x h; kształty rysowane po kolei, współrzędne jako ułamki wymiarów.

    ('circle', cx, cy, r, kolor): promień r jest ułamkiem szerokości.
    ('rect', x0, y0, x1, y1, kolor)
    """
    rows = []
    for y in range(h):
        row = bytearray(rgba(bg) * w)
        for s in shapes:
            if s[0] == "circle":
                _, cx, cy, r, color = s
                dy = (y + 0.5) - cy * h
                rest = (r * w) ** 2 - dy * dy
                if rest < 0:
                    continue
                x0, x1 = max(0, int(cx * w - rest ** 0.5)), min(w, int(cx * w + rest ** 0.5) + 1)
            else:
                _, fx0, fy0, fx1, fy1, color = s
                if not fy0 * h <= y < fy1 * h:
                    continue
                x0, x1 = int(fx0 * w), int(fx1 * w)
            if x1 > x0:
                row[x0 * 4:x1 * 4] = rgba(color) * (x1 - x0)
        rows.append(bytes(row))
    return png(w, h, rows)


def save(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(data)


def test_content():
    images = ROOT / "content" / "test" / "images"
    save(images / "course-icon-1.png", canvas(96, 96, PANEL, [("circle", 0.5, 0.5, 0.38, ACCENT)]))
    save(images / "course-icon-2.png", canvas(96, 96, PANEL, [("rect", 0.2, 0.2, 0.8, 0.8, STEEL)]))
    save(images / "question-1.png", canvas(320, 240, PANEL, [("rect", 0.1, 0.2, 0.9, 0.8, STEEL), ("circle", 0.5, 0.5, 0.15, GOLD)]))
    plansze = ROOT / "content" / "test" / "plansze"
    save(plansze / "plansza_testowa_1.png", canvas(400, 300, BG, [("rect", 0.1, 0.1, 0.9, 0.9, PANEL), ("circle", 0.3, 0.5, 0.12, ACCENT)]))
    save(plansze / "plansza_testowa_2.png", canvas(400, 300, BG, [("rect", 0.1, 0.1, 0.9, 0.9, PANEL), ("circle", 0.7, 0.5, 0.12, GOLD)]))


def theory_images():
    theory = ROOT / "content" / "test" / "theory"
    panel = [("rect", 0.1, 0.1, 0.9, 0.9, PANEL)]
    save(theory / "karta_1_1_a.png", canvas(400, 300, BG, panel + [("circle", 0.3, 0.5, 0.12, ACCENT), ("circle", 0.7, 0.5, 0.12, STEEL)]))
    save(theory / "karta_1_1_b.png", canvas(400, 300, BG, panel + [("rect", 0.2, 0.3, 0.8, 0.7, ACCENT)]))
    save(theory / "karta_1_2_a.png", canvas(400, 300, BG, panel + [("circle", 0.5, 0.5, 0.2, GOLD)]))
    save(theory / "karta_2_1_a.png", canvas(400, 300, BG, panel + [("rect", 0.2, 0.2, 0.5, 0.8, STEEL), ("rect", 0.5, 0.2, 0.8, 0.8, GOLD)]))
    save(theory / "rozdzial_3_a.png", canvas(400, 300, BG, panel + [("circle", 0.5, 0.5, 0.3, STEEL), ("circle", 0.5, 0.5, 0.15, GOLD)]))


def brand():
    mark = [("circle", 0.5, 0.5, 0.30, ACCENT), ("circle", 0.5, 0.5, 0.14, WHITE)]
    ring = [("circle", 0.5, 0.5, 0.30, WHITE), ("circle", 0.5, 0.5, 0.14, CLEAR)]
    assets = ROOT / "assets"
    save(assets / "icon.png", canvas(1024, 1024, BG, mark))
    save(assets / "splash-icon.png", canvas(1024, 1024, CLEAR, mark))
    save(assets / "favicon.png", canvas(48, 48, BG, mark))
    save(assets / "android-icon-background.png", canvas(1024, 1024, BG, []))
    save(assets / "android-icon-foreground.png", canvas(1024, 1024, CLEAR, mark))
    save(assets / "android-icon-monochrome.png", canvas(1024, 1024, CLEAR, ring))
    # gęstości Androida; rozmiary w px: ikona 48 dp, warstwy adaptacyjne 108 dp, splash 100 dp
    for density, scale in (("mdpi", 1), ("hdpi", 1.5), ("xhdpi", 2), ("xxhdpi", 3), ("xxxhdpi", 4)):
        legacy, layer, splash = round(48 * scale), round(108 * scale), round(100 * scale)
        mip = RES / f"mipmap-{density}"
        save(mip / "ic_launcher.png", canvas(legacy, legacy, BG, mark))
        save(mip / "ic_launcher_round.png", canvas(legacy, legacy, BG, mark))
        save(mip / "ic_launcher_background.png", canvas(layer, layer, BG, []))
        save(mip / "ic_launcher_foreground.png", canvas(layer, layer, CLEAR, mark))
        save(mip / "ic_launcher_monochrome.png", canvas(layer, layer, CLEAR, ring))
        save(RES / f"drawable-{density}" / "splashscreen_logo.png", canvas(splash, splash, CLEAR, mark))


if __name__ == "__main__":
    test_content()
    theory_images()
    brand()
    print("OK: grafiki testowe i branding wygenerowane")
