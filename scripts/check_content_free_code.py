"""Strażnik „zero treści w kodzie” (doc/PLAN_KROK_2_DATA_DEFINED.md, R1).

Aplikacja jest definiowana bazą: `src/` nie może znać tematu treści (żeglarstwo, węzły, rangi morskie…),
identyfikatorów z content.db ani tekstów merytorycznych. Skan zgłasza:
  1. słowa dziedzinowe (także w komentarzach i domyślnych tekstach i18n),
  2. literały równe identyfikatorom z content.db (kursy, moduły, rozdziały, karty, awatary),
  3. polskie literały poza src/i18n (teksty UI idą przez i18n, treść przez bazę).
Świadome wyjątki: scripts/content_free_exceptions.json (plik, wzorzec, uzasadnienie).
Uruchomienie: python scripts/check_content_free_code.py   (kod wyjścia 1 = naruszenia)
"""
import json
import re
import sqlite3
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / "src"
DB = ROOT / "assets" / "db" / "content.db"
EXCEPTIONS = Path(__file__).with_name("content_free_exceptions.json")

# Słowa dziedzinowe: rdzenie (dowolne miejsce w słowie) i całe słowa (krótkie, łatwo o fałszywe trafienia).
DOMAIN_STEMS = [
    "węz", "wezel", "wezl", "knot", "ahoj", "ahoy", "żegl", "zeglar", "sail", "kapita", "captain", "bosman", "bosun",
    "admira", "komandor", "commodore", "deckhand", "marynarz", "mariner", "colreg", "jacht", "yacht", "rejs", "wacht",
    "kotwic", "mgł", "maszt", "spyglass", "lunet", "lifebuoy", "nautic", "żaglow", "pław", "plaw",
]
DOMAIN_WORDS = ["helm", "fog", "mast", "iala", "burta", "burtowe", "rufa", "rufowe", "dziób", "statek", "vessel", "ster", "anchor"]
DOMAIN_RE = re.compile(
    "(" + "|".join(map(re.escape, DOMAIN_STEMS)) + r")|(?<![\w])(" + "|".join(map(re.escape, DOMAIN_WORDS)) + r")(?![\w])",
    re.IGNORECASE,
)
STRING_RE = re.compile(r"'((?:[^'\\\n]|\\.)*)'|\"((?:[^\"\\\n]|\\.)*)\"|`((?:[^`\\]|\\.)*)`")
POLISH_RE = re.compile(r"[ąćęłńóśźżĄĆĘŁŃÓŚŹŻ]")
COMMENT_RE = re.compile(r"//[^\n]*|/\*.*?\*/", re.DOTALL)
# Komunikaty deweloperskie (wyjątki, logi) nie są tekstami UI — mogą być po polsku.
DEV_MESSAGE_RE = re.compile(r"\b(Error|console\.\w+)\(")


def content_ids():
    """Identyfikatory treści z content.db (puste, gdy bazy jeszcze nie ma)."""
    if not DB.exists():
        return set()
    db = sqlite3.connect(DB)
    ids = set()
    for sql in ("SELECT id FROM courses", "SELECT slug FROM courses", "SELECT id FROM modules", "SELECT id FROM theory_chapters",
                "SELECT id FROM theory_figures", "SELECT id FROM avatars"):
        try:
            ids |= {r[0] for r in db.execute(sql) if r[0] and len(r[0]) >= 3}
        except sqlite3.Error:
            pass
    db.close()
    return ids


def load_exceptions():
    """Lista wyjątków [{file, pattern, reason}]; każdy wyjątek musi mieć uzasadnienie."""
    if not EXCEPTIONS.exists():
        return []
    items = json.loads(EXCEPTIONS.read_text(encoding="utf-8"))
    for e in items:
        if not e.get("reason"):
            raise SystemExit(f"Wyjątek bez uzasadnienia: {e}")
    return items


def scan(path, ids, exceptions):
    """Naruszenia w jednym pliku: lista (nr linii, rodzaj, fragment)."""
    rel = path.relative_to(ROOT).as_posix()
    text = path.read_text(encoding="utf-8")
    in_i18n = rel.startswith("src/i18n/")
    found = []
    for m in DOMAIN_RE.finditer(text):
        found.append((text.count("\n", 0, m.start()) + 1, "słowo dziedzinowe", m.group(0)))
    code = COMMENT_RE.sub(lambda m: re.sub(r"[^\n]", " ", m.group(0)), text)
    for m in STRING_RE.finditer(code):
        literal = next(g for g in m.groups() if g is not None)
        line = code.count("\n", 0, m.start()) + 1
        src_line = text.splitlines()[line - 1] if line - 1 < len(text.splitlines()) else ""
        if literal in ids:
            found.append((line, "id treści", literal))
        elif not in_i18n and POLISH_RE.search(literal) and not DEV_MESSAGE_RE.search(src_line):
            found.append((line, "polski literał", literal[:60]))
    lines = text.splitlines()
    if rel.startswith(("src/app/", "src/components/")):
        for i, ln in enumerate(lines, 1):
            if re.search(r"from '(\.\./)+(db|user)/(?!types')", ln):
                found.append((i, "warstwa: widok importuje model (użyj fasady src/learning)", ln.strip()))

    def allowed(item):
        src_line = lines[item[0] - 1] if item[0] - 1 < len(lines) else ""
        return any(e["file"] == rel and re.search(e["pattern"], src_line) for e in exceptions)

    return [(rel, *f) for f in found if not allowed(f)]


def unused_i18n_keys():
    """Klucze z src/i18n/pl.ts bez użycia w src/ (klucze składane dynamicznie: prefiksy DYNAMIC_PREFIXES)."""
    keys = re.findall(r"^\s+'([\w.]+)':", (SRC / "i18n" / "pl.ts").read_text(encoding="utf-8"), re.M)
    code = "\n".join(p.read_text(encoding="utf-8") for p in SRC.rglob("*") if p.suffix in (".ts", ".tsx") and "i18n" not in p.parts)
    return [k for k in keys if f"'{k}'" not in code and not k.startswith(DYNAMIC_PREFIXES)]


# Prefiksy kluczy składanych w kodzie z wartości (np. t(`goal.${kind}`)).
DYNAMIC_PREFIXES = ("goal.", "accent.", "badge.", "coach.")


def main():
    """Skanuje src/ (i nieużywane klucze i18n), wypisuje naruszenia; kod wyjścia 1 przy naruszeniach, 0 gdy OK."""
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    ids = content_ids()
    exceptions = load_exceptions()
    violations = []
    for path in sorted(SRC.rglob("*")):
        if path.suffix in (".ts", ".tsx"):
            violations += scan(path, ids, exceptions)
    violations += [("src/i18n/pl.ts", 0, "nieużywany klucz i18n", k) for k in unused_i18n_keys()]
    for rel, line, kind, frag in violations:
        print(f"{rel}:{line}: {kind}: {frag}")
    if violations:
        print(f"\nNARUSZENIA: {len(violations)} (treść należy do content.db; wyjątki: {EXCEPTIONS.name})")
        return 1
    print("OK: src/ bez treści dziedzinowej i identyfikatorów treści.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
