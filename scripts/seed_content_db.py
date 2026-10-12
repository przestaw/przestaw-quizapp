"""Seeduje content.db (kursy -> moduły -> pytania, grafiki jako BLOB) dla aplikacji.

Użycie:
    python scripts/seed_content_db.py                 # banki z konfiguracji LOADERS poniżej (teraz: content/test/seed.json i theory.json)
    python scripts/seed_content_db.py --strict        # błąd, gdy brakuje grafiki lub dane są niespójne
    python scripts/seed_content_db.py --out assets/db/content.db

Wynik:
    assets/db/content.db          baza ładowana przez aplikację (expo-sqlite)
    src/db/contentVersion.ts      hash treści; aplikacja podmienia zainstalowaną bazę, gdy się zmieni

Dodanie nowego banku = nowa funkcja loadera zarejestrowana w LOADERS (patrz DB_CONTENT_PLAN.md).
Poprawki po walidacji: pliki JSON w content/corrections/ są nakładane po imporcie (historia w question_revisions).
"""
import argparse
import hashlib
import json
import sqlite3
import struct
import sys
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SCHEMA = ROOT / "db" / "schema_content.sql"
SCHEMA_VERSION = 2
DATA_DIR = ROOT / "content" / "test"
MIME = {".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp"}

QUESTION_FIELDS = {"text", "type", "difficulty", "hint", "explanation", "mnemonic", "status", "image_alt_text", "key_status"}
OPTION_FIELDS = {"text", "is_correct", "feedback", "image_alt_text", "sort_order"}


class Ctx:
    def __init__(self, db, strict):
        self.db = db
        self.strict = strict
        self.warnings = []
        self.stats = {"courses": 0, "modules": 0, "questions": 0, "options": 0, "images": 0, "image_refs": 0}

    def warn(self, msg):
        self.warnings.append(msg)
        print("  UWAGA:", msg)

    def add_image(self, path, alt=None, source=None, rights="generated"):
        """Zwraca id grafiki (z deduplikacją po sha256) albo None, gdy pliku brak."""
        if path is None:
            return None
        path = Path(path)
        if not path.is_file():
            self.warn(f"brak pliku grafiki: {path}")
            return None
        data = path.read_bytes()
        sha = hashlib.sha256(data).hexdigest()
        row = self.db.execute("SELECT id FROM images WHERE sha256=?", (sha,)).fetchone()
        self.stats["image_refs"] += 1
        if row:
            return row[0]
        w, h = image_size(data)
        cur = self.db.execute(
            "INSERT INTO images (sha256, mime, width, height, bytes, data, alt_text, source, rights) VALUES (?,?,?,?,?,?,?,?,?)",
            (sha, MIME.get(path.suffix.lower(), "application/octet-stream"), w, h, len(data), data, alt, source or path.name, rights),
        )
        self.stats["images"] += 1
        return cur.lastrowid


def image_size(data):
    if data[:8] == b"\x89PNG\r\n\x1a\n":
        return struct.unpack(">II", data[16:24])
    if data[:2] == b"\xff\xd8":
        i = 2
        while i + 9 < len(data):
            if data[i] != 0xFF:
                i += 1
                continue
            marker = data[i + 1]
            if 0xC0 <= marker <= 0xCF and marker not in (0xC4, 0xC8, 0xCC):
                h, w = struct.unpack(">HH", data[i + 5:i + 9])
                return w, h
            i += 2 + struct.unpack(">H", data[i + 2:i + 4])[0]
    return None, None


# ---------------------------------------------------------------- loadery banków

def load_test_bank(ctx):
    """Dane testowe: seed.json w stylu camelCase (kursy -> moduły -> pytania -> opcje), grafiki po nazwie pliku w content/test/images."""
    seed = DATA_DIR / "seed.json"
    data = json.loads(seed.read_text(encoding="utf-8"))
    images = DATA_DIR / "images"
    db = ctx.db

    for c in data["courses"]:
        icon = ctx.add_image(images / c["icon"] if c.get("icon") else None, source=f"test:icon:{c.get('icon')}")
        hero = ctx.add_image(images / c["hero"] if c.get("hero") else None, source=f"test:hero:{c.get('hero')}")
        db.execute(
            "INSERT INTO courses (id, slug, lang, source_bank, title, description, tagline, quiz_type, kind, icon_image_id, hero_image_id, sort_order)"
            " VALUES (?,?,?,?,?,?,?,?,?,?,?,?)",
            (c["id"], c["slug"], c["lang"], "test", c["title"], c.get("description"), c.get("tagline"),
             c.get("quizType", "standard"), c.get("kind", "quiz"), icon, hero, c.get("sortOrder", 0)),
        )
        ctx.stats["courses"] += 1
        for m in c["modules"]:
            db.execute(
                "INSERT INTO modules (id, course_id, title, description, kind, skills, sort_order) VALUES (?,?,?,?,?,?,?)",
                (m["id"], c["id"], m["title"], (m.get("description") or "").strip() or None, m.get("kind", "quiz"),
                 json.dumps(m.get("skills") or [], ensure_ascii=False), m.get("sortOrder", 0)),
            )
            ctx.stats["modules"] += 1
            for q in m["questions"]:
                image_id = ctx.add_image(images / q["imageUrl"], alt=q.get("imageAltText"), source=f"test:{q['imageUrl']}") if q.get("imageUrl") else None
                db.execute(
                    "INSERT INTO questions (id, module_id, text, type, difficulty, hint, explanation, mnemonic, tags, sort_order, front, back,"
                    " reversible, glossary_suppress_until_answered, image_id, image_alt_text, status, source_ref)"
                    " VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                    (q["id"], m["id"], q["text"], q.get("type", "single"), q.get("difficulty", "medium"), q.get("hint"),
                     (q.get("explanation") or "").strip() or None, q.get("mnemonic"), json.dumps(q.get("tags") or []),
                     q.get("sortOrder", 0), q.get("front"), q.get("back"), int(bool(q.get("reversible"))),
                     json.dumps(q.get("glossarySuppressUntilAnswered") or []), image_id, q.get("imageAltText"),
                     "published", f"test:{q['id']}"),
                )
                ctx.stats["questions"] += 1
                for o in q["answerOptions"]:
                    db.execute(
                        "INSERT INTO answer_options (id, question_id, text, is_correct, sort_order, feedback) VALUES (?,?,?,?,?,?)",
                        (o["id"], q["id"], o["text"], int(bool(o["isCorrect"])), o.get("sortOrder", 0), o.get("feedback")),
                    )
                    ctx.stats["options"] += 1


def load_test_theory(ctx):
    """Rozdziały teorii i plansze z content/test/theory.json; grafiki trafiają do tabeli images."""
    path = DATA_DIR / "theory.json"
    data = json.loads(path.read_text(encoding="utf-8"))
    root = ROOT / data["root"]
    db = ctx.db

    def add_chapter(ch, parent_id, position):
        db.execute(
            "INSERT INTO theory_chapters (id, parent_id, lang, title, description, position) VALUES (?,?,?,?,?,?)",
            (ch["id"], parent_id, data["lang"], ch["title"], ch.get("description"), position),
        )
        for i, fig in enumerate(ch.get("figures", [])):
            image_id = ctx.add_image(root / fig["file"], alt=fig.get("alt"), source=f"theory:{fig['file']}", rights=data["rights"])
            if image_id is None:
                continue  # add_image już zgłosiło brak pliku
            db.execute(
                "INSERT INTO theory_figures (id, chapter_id, title, caption, alt_text, rule_ref, image_id, source, position)"
                " VALUES (?,?,?,?,?,?,?,?,?)",
                (fig["id"], ch["id"], fig["title"], fig.get("caption"), fig.get("alt"), fig.get("rule_ref"), image_id, fig["file"], i),
            )
            ctx.stats["figures"] = ctx.stats.get("figures", 0) + 1
        for i, child in enumerate(ch.get("children", [])):
            add_chapter(child, ch["id"], i)

    for i, ch in enumerate(data["chapters"]):
        add_chapter(ch, None, i)


LOADERS = [load_test_bank, load_test_theory]


# ---------------------------------------------------------------- walidacja i poprawki

def validate(ctx):
    db = ctx.db
    bad = db.execute(
        "SELECT q.id, q.type, SUM(o.is_correct), COUNT(o.id) FROM questions q LEFT JOIN answer_options o ON o.question_id=q.id"
        " GROUP BY q.id HAVING COUNT(o.id) < 2 OR SUM(o.is_correct) < 1 OR (q.type='single' AND SUM(o.is_correct) <> 1)"
    ).fetchall()
    for qid, typ, correct, total in bad:
        ctx.warn(f"pytanie {qid}: typ={typ}, opcji={total}, poprawnych={correct}")
    fk = db.execute("PRAGMA foreign_key_check").fetchall()
    for row in fk:
        ctx.warn(f"naruszenie klucza obcego: {tuple(row)}")
    return len(bad) + len(fk)


def apply_corrections(ctx, folder):
    """Plik JSON = lista {question_id, set:{pole:wartość}, options:{id:{pole:wartość}}, resolve:[kategorie zgłoszeń], reason, author}."""
    db = ctx.db
    applied = 0
    for f in sorted(Path(folder).glob("*.json")):
        for item in json.loads(f.read_text(encoding="utf-8")):
            qid = item["question_id"]
            row = db.execute("SELECT * FROM questions WHERE id=?", (qid,)).fetchone()
            if row is None:
                ctx.warn(f"{f.name}: nie ma pytania {qid}")
                continue
            changes = {}
            for field, new in (item.get("set") or {}).items():
                if field not in QUESTION_FIELDS:
                    ctx.warn(f"{f.name}: pole '{field}' nie podlega poprawce")
                    continue
                old = row[field]
                if old != new:
                    changes[field] = {"old": old, "new": new}
                    db.execute(f"UPDATE questions SET {field}=? WHERE id=?", (new, qid))
            for oid, fields in (item.get("options") or {}).items():
                orow = db.execute("SELECT * FROM answer_options WHERE id=? AND question_id=?", (oid, qid)).fetchone()
                if orow is None:
                    ctx.warn(f"{f.name}: pytanie {qid} nie ma opcji {oid}")
                    continue
                for field, new in fields.items():
                    if field not in OPTION_FIELDS:
                        ctx.warn(f"{f.name}: pole opcji '{field}' nie podlega poprawce")
                        continue
                    if orow[field] != new:
                        changes[f"option:{oid}:{field}"] = {"old": orow[field], "new": new}
                        db.execute(f"UPDATE answer_options SET {field}=? WHERE id=?", (new, oid))
            for category in item.get("resolve") or []:
                db.execute(
                    "UPDATE review_issues SET status='resolved', resolved_at=datetime('now'), resolution=?"
                    " WHERE question_id=? AND category=? AND status='open'",
                    (item.get("reason"), qid, category),
                )
            if changes:
                rev = row["revision"] + 1
                db.execute("UPDATE questions SET revision=?, updated_at=datetime('now') WHERE id=?", (rev, qid))
                db.execute(
                    "INSERT INTO question_revisions (question_id, revision, changes, reason, author) VALUES (?,?,?,?,?)",
                    (qid, rev, json.dumps(changes, ensure_ascii=False), item.get("reason"), item.get("author")),
                )
                applied += 1
    return applied


# ---------------------------------------------------------------- main

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default=str(ROOT / "assets" / "db" / "content.db"))
    ap.add_argument("--corrections", default=str(ROOT / "content" / "corrections"))
    ap.add_argument("--strict", action="store_true")
    args = ap.parse_args()

    out = Path(args.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    if out.exists():
        out.unlink()

    db = sqlite3.connect(out)
    db.row_factory = sqlite3.Row
    db.executescript(SCHEMA.read_text(encoding="utf-8"))
    ctx = Ctx(db, args.strict)

    digest = hashlib.sha256(SCHEMA.read_bytes())
    for loader in LOADERS:
        print(f"Import: {loader.__name__}")
        loader(ctx)

    applied = apply_corrections(ctx, args.corrections)
    problems = validate(ctx)

    # Wersja = hash zawartości gotowej bazy (nie plików wejściowych), żeby każda zmiana treści wymuszała podmianę w aplikacji
    for table in ("courses", "modules", "questions", "answer_options", "explanation_images", "question_revisions", "theory_chapters", "theory_figures"):
        cols = [c[1] for c in db.execute(f"PRAGMA table_info({table})") if c[1] not in ("updated_at", "created_at")]
        for row in db.execute(f"SELECT {', '.join(cols)} FROM {table} ORDER BY 1, 2"):
            digest.update(repr(tuple(row)).encode("utf-8"))
    for row in db.execute("SELECT id, sha256, alt_text FROM images ORDER BY id"):
        digest.update(repr(tuple(row)).encode("utf-8"))
    version = digest.hexdigest()[:16]
    meta = {
        "schema_version": str(SCHEMA_VERSION),
        "content_version": version,
        "built_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
    }
    db.executemany("INSERT INTO meta (key, value) VALUES (?,?)", meta.items())
    db.execute(f"PRAGMA user_version = {SCHEMA_VERSION}")
    db.commit()
    db.execute("VACUUM")
    db.close()

    if out.resolve() == (ROOT / "assets" / "db" / "content.db").resolve():  # wersję zapisujemy tylko dla bazy używanej przez aplikację
        ver_ts = ROOT / "src" / "db" / "contentVersion.ts"
        ver_ts.parent.mkdir(parents=True, exist_ok=True)
        ver_ts.write_text(
            "// Plik generowany przez scripts/seed_content_db.py\n"
            f"export const CONTENT_VERSION = '{version}';\n"
            f"export const SCHEMA_VERSION = {SCHEMA_VERSION};\n",
            encoding="utf-8",
        )
    summary = sqlite3.connect(out)
    status = dict(summary.execute("SELECT status, COUNT(*) FROM questions GROUP BY status"))
    open_issues = summary.execute("SELECT COUNT(*) FROM review_issues WHERE status='open'").fetchone()[0]
    summary.close()
    print(f"Statusy pytań: {status}; otwarte zgłoszenia: {open_issues}")

    s = ctx.stats
    print(
        f"OK: kursy={s['courses']} moduły={s['modules']} pytania={s['questions']} opcje={s['options']} "
        f"grafiki={s['images']} (odwołań {s['image_refs']}) plansze={s.get('figures', 0)} poprawki={applied} wersja={version} "
        f"rozmiar={out.stat().st_size / 1e6:.1f} MB"
    )
    if ctx.warnings:
        print(f"Ostrzeżenia: {len(ctx.warnings)}")
        if args.strict:
            sys.exit(1)


if __name__ == "__main__":
    main()
