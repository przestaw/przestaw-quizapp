"""Independent repository fixture: python3 scripts/make_fixture_db.py [path]."""
import hashlib
import json
import sqlite3
import struct
import sys
import zlib
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.dont_write_bytecode = True
from seed_content_db import SCHEMA_VERSION

DEFAULT_OUT = ROOT / "node_modules" / ".cache" / "fixture" / "content.db"
PROTECTED = (ROOT / "assets" / "db" / "content.db").resolve()

COURSE = "fixture-course"
MODULE = "fixture-module"
Q1, Q2, Q3 = "fixture-q1", "fixture-q2", "fixture-q3"
CHAPTER = "fixture-chapter"
FIG_WIDGET, FIG_TEXT = "fixture-fig-widget", "fixture-fig-text"
AVATAR = "fixture-avatar"


def tiny_png() -> bytes:
    """Minimalny PNG 1x1 (RGBA) bez zależności od PIL."""
    def chunk(kind: bytes, data: bytes) -> bytes:
        return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data) & 0xFFFFFFFF)
    ihdr = struct.pack(">IIBBBBB", 1, 1, 8, 6, 0, 0, 0)
    idat = zlib.compress(b"\x00\xff\xff\xff\xff")
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", idat) + chunk(b"IEND", b"")


def build(out: Path) -> Path:
    out = out.resolve()
    if out == PROTECTED:
        raise SystemExit("Nie nadpisuję assets/db/content.db")
    out.parent.mkdir(parents=True, exist_ok=True)
    db = sqlite3.connect(":memory:")
    db.executescript((ROOT / "db" / "schema_content.sql").read_text(encoding="utf-8"))

    png = tiny_png()
    img = db.execute(
        "INSERT INTO images (sha256, mime, width, height, bytes, data, alt_text, source, rights) VALUES (?,?,?,?,?,?,?,?,?)",
        (hashlib.sha256(png).hexdigest(), "image/png", 1, 1, len(png), png, "Dot", "fixture", "own"),
    ).lastrowid

    db.execute(
        "INSERT INTO courses (id, slug, lang, source_bank, title, description, kind, icon_image_id, sort_order,"
        " exam_questions, exam_minutes, exam_pass_percent) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)",
        (COURSE, "fixture", "en", "fixture", "Fixture", "A tiny test course", "quiz", img, 0, 3, 2, 50),
    )
    db.execute(
        "INSERT INTO modules (id, course_id, title, description, kind, image_id, sort_order) VALUES (?,?,?,?,?,?,?)",
        (MODULE, COURSE, "Basics", "First module", "quiz", None, 0),
    )
    questions = [
        (Q1, "Which colour is the sky on a clear day?", "single", [("Blue", 1), ("Green", 0), ("Red", 0)]),
        (Q2, "Which of these are even numbers?", "multi", [("Two", 1), ("Three", 0), ("Four", 1)]),
        (Q3, "How many days are in a week?", "single", [("Seven", 1), ("Five", 0)]),
    ]
    for pos, (qid, text, qtype, opts) in enumerate(questions):
        db.execute(
            "INSERT INTO questions (id, text, type, hint, explanation, status, glossary_suppress_until_answered)"
            " VALUES (?,?,?,?,?,?,?)",
            (qid, text, qtype, "Think twice", "Because it is so.", "published", json.dumps(["widget"] if qid == Q1 else [])),
        )
        db.execute("INSERT INTO module_questions (module_id, question_id, position) VALUES (?,?,?)", (MODULE, qid, pos))
        for i, (otext, ok) in enumerate(opts):
            db.execute(
                "INSERT INTO answer_options (id, question_id, text, is_correct, sort_order) VALUES (?,?,?,?,?)",
                (f"{qid}-o{i}", qid, otext, ok, i),
            )
    db.execute(
        "INSERT INTO explanation_images (question_id, image_id, caption, alt_text, sort_order) VALUES (?,?,?,?,?)",
        (Q1, img, "A dot", "Dot", 0),
    )

    db.execute(
        "INSERT INTO theory_chapters (id, parent_id, lang, title, description, icon_image_id, position, options)"
        " VALUES (?,?,?,?,?,?,?,?)",
        (CHAPTER, None, "en", "Reference", "Things to know", img, 0, json.dumps({"itemLabel": "Item"})),
    )
    widget = {"widget": "bar-chart", "params": {
        "title": "T", "max": 2, "series": [{"name": "a", "color": "#fff"}], "groups": [{"label": "g", "values": [1]}],
    }}
    db.execute(
        "INSERT INTO theory_figures (id, chapter_id, title, body, image_id, status, position) VALUES (?,?,?,?,?,?,?)",
        (FIG_WIDGET, CHAPTER, "Chart card", json.dumps([widget]), None, "published", 0),
    )
    db.execute(
        "INSERT INTO theory_figures (id, chapter_id, title, subtitle, tag, body, image_id, status, position)"
        " VALUES (?,?,?,?,?,?,?,?,?)",
        (FIG_TEXT, CHAPTER, "Text card", "Sub", json.dumps({"label": "L", "tone": "gold"}),
         json.dumps([{"text": "Plain words."}]), img, "published", 1),
    )
    db.execute(
        "INSERT INTO question_theory_links (question_id, target_type, target_id, source) VALUES (?,?,?,?)",
        (Q1, "figure", FIG_TEXT, "manual"),
    )

    db.execute("INSERT INTO avatars (id, name, image_id, alt_text, position, status) VALUES (?,?,?,?,?,?)",
               (AVATAR, "Robin", img, "Robin", 0, "published"))
    db.execute("INSERT INTO mascot_images (avatar_id, pose, image_id, situation, alt_text, status) VALUES (?,?,?,?,?,?)",
               (AVATAR, "wave", img, "greeting", "Robin waves", "published"))
    db.execute("INSERT INTO mascot_situations (situation, pose) VALUES (?,?)", ("default", "wave"))

    sound = b"RIFF\x00\x00\x00\x00WAVE"
    db.execute("INSERT INTO sounds (name, mime, bytes, data, source) VALUES (?,?,?,?,?)",
               ("beep", "audio/wav", len(sound), sound, "fixture"))

    db.executemany("INSERT INTO ranks (id, min_level) VALUES (?,?)", [("expert", 5), ("novice", 1)])
    db.executemany("INSERT INTO ui_texts (lang, key, value) VALUES (?,?,?)",
                   [("en", "rank.novice", "Novice"), ("en", "rank.expert", "Expert")])
    db.execute(
        "INSERT INTO glossary_terms (id, lang, term, aliases, definition, category) VALUES (?,?,?,?,?,?)",
        ("widget", "en", "widget", json.dumps(["widgets", " "]), "A small generic thing.", "general"),
    )

    db.executemany("INSERT INTO meta (key, value) VALUES (?,?)",
                   [("schema_version", str(SCHEMA_VERSION)), ("content_version", "fixture")])
    db.execute(f"PRAGMA user_version = {SCHEMA_VERSION}")
    db.commit()
    out.write_bytes(db.serialize())
    db.close()
    return out


if __name__ == "__main__":
    path = build(Path(sys.argv[1]) if len(sys.argv) > 1 else DEFAULT_OUT)
    print(f"fixture: {path}")
