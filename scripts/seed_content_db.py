"""Build the bundled PL/EN demo from db/demo.json: python3 scripts/seed_content_db.py."""
import hashlib
import json
import sqlite3
import sys
from pathlib import Path

sys.dont_write_bytecode = True
from make_test_assets import ACCENT, CLEAR, GOLD, PANEL, canvas

ROOT = Path(__file__).resolve().parents[1]
SCHEMA_VERSION = 14
CONTENT = ROOT / "assets/db/content.db"
VERSION = ROOT / "src/db/contentVersion.ts"


def avatar(db, name, color):
    png = canvas(96, 96, CLEAR, [
        ("circle", .5, .5, .46, color),
        ("circle", .34, .39, .06, PANEL),
        ("circle", .66, .39, .06, PANEL),
        ("circle", .5, .55, .2, PANEL),
        ("rect", .29, .47, .71, .6, color),
        ("circle", .5, .54, .16, color),
    ])
    image = db.execute(
        "INSERT INTO images (sha256, mime, width, height, bytes, data, alt_text, source, rights)"
        " VALUES (?, 'image/png', 96, 96, ?, ?, ?, 'demo', 'generated')",
        (hashlib.sha256(png).hexdigest(), len(png), png, name),
    ).lastrowid
    db.execute("INSERT INTO avatars (id, name, image_id, position) VALUES (?,?,?,?)", (name, name, image, image))
    db.execute("INSERT INTO mascot_images (avatar_id, pose, image_id) VALUES (?, 'smile', ?)", (name, image))
    return image


def course(db, lang, data, image):
    cid = f"math-{lang}"
    db.execute(
        "INSERT INTO courses (id, slug, lang, source_bank, title, description, icon_image_id, sort_order,"
        " exam_questions, exam_minutes, exam_pass_percent) VALUES (?,?,?,'demo',?,?,?,?,4,3,75)",
        (cid, cid, lang, data["title"], data["description"], image, image),
    )
    db.execute(
        "INSERT INTO theory_chapters (id, lang, title, icon_image_id, position, options) VALUES (?,?,?,?,?,?)",
        (cid, lang, f'{data["title"]} ({lang.upper()})', image, image, json.dumps({"listThumbs": False})),
    )
    for pos, topic in enumerate(data["topics"]):
        term = topic["id"]
        mid = f"{cid}-{term}"
        card = f"card-{mid}"
        db.execute("INSERT INTO modules (id, course_id, title, sort_order) VALUES (?,?,?,?)",
                   (mid, cid, topic["title"], pos))
        body = [{"heading": topic["term"].capitalize(), "text": topic["definition"]}, {"text": topic["example"]}]
        db.execute("INSERT INTO theory_figures (id, chapter_id, title, body, position) VALUES (?,?,?,?,?)",
                   (card, cid, topic["title"], json.dumps(body), pos))
        db.execute("INSERT INTO glossary_terms (id, lang, term, aliases, definition) VALUES (?,?,?,?,?)",
                   (term, lang, topic["term"], json.dumps(topic["aliases"]), topic["definition"]))
        for index, (key, text, options, answers, hint, explanation) in enumerate(topic["questions"]):
            qid = f"{mid}-{key}"
            if not answers or not set(answers) < set(options) or len(options) != len(set(options)) or len(answers) != len(set(answers)):
                raise ValueError(f"Invalid answer key: {qid}")
            db.execute(
                "INSERT INTO questions (id, text, type, hint, explanation, glossary_suppress_until_answered,"
                " status, updated_at) VALUES (?,?,?,?,?,?,'published','2026-01-01 00:00:00')",
                (qid, text, "multi" if len(answers) > 1 else "single", hint, explanation, json.dumps([term])),
            )
            db.execute("INSERT INTO module_questions VALUES (?,?,?)", (mid, qid, index))
            db.execute("INSERT INTO question_theory_links VALUES (?, 'figure', ?, 'manual')", (qid, card))
            db.executemany(
                "INSERT INTO answer_options (id, question_id, text, is_correct, sort_order) VALUES (?,?,?,?,?)",
                [(f"{qid}-{i}", qid, option, option in answers, i) for i, option in enumerate(options)],
            )
    db.execute("INSERT INTO ui_texts VALUES (?, 'challenge.desc', ?)", (lang, data["challenge"]))
    for rank, label in zip(("explorer", "expert"), data["ranks"], strict=True):
        db.execute("INSERT INTO ui_texts VALUES (?,?,?)", (lang, f"rank.{rank}", label))


def build():
    db = sqlite3.connect(":memory:")
    db.executescript((ROOT / "db/schema_content.sql").read_text(encoding="utf-8"))
    source = (ROOT / "db/demo.json").read_text(encoding="utf-8")
    data = json.loads(source)
    db.execute("INSERT INTO meta VALUES ('demo_sha256', ?)", (hashlib.sha256(source.encode()).hexdigest(),))
    db.execute("INSERT INTO mascot_situations VALUES ('default', 'smile')")
    db.execute("INSERT INTO ranks VALUES ('explorer', 1), ('expert', 3)")
    course(db, "pl", data["pl"], avatar(db, "Pico", GOLD))
    course(db, "en", data["en"], avatar(db, "Milo", ACCENT))
    db.execute(f"PRAGMA user_version = {SCHEMA_VERSION}")
    db.execute("INSERT INTO meta VALUES ('schema_version', ?)", (str(SCHEMA_VERSION),))
    version = hashlib.sha256("\n".join(db.iterdump()).encode()).hexdigest()[:16]
    db.execute("INSERT INTO meta VALUES ('content_version', ?)", (version,))
    db.commit()
    if db.execute("PRAGMA integrity_check").fetchone() != ("ok",) or db.execute("PRAGMA foreign_key_check").fetchone():
        raise ValueError("Invalid demo database")
    CONTENT.parent.mkdir(parents=True, exist_ok=True)
    CONTENT.write_bytes(db.serialize())
    db.close()
    VERSION.write_text(
        "// Plik generowany przez scripts/seed_content_db.py\n"
        f"export const CONTENT_VERSION = '{version}';\n"
        f"export const SCHEMA_VERSION = {SCHEMA_VERSION};\n",
        encoding="utf-8",
    )
    print(f"Demo: {CONTENT} ({version}, schema {SCHEMA_VERSION})")


if __name__ == "__main__":
    if len(sys.argv) != 1:
        raise SystemExit("Usage: python3 scripts/seed_content_db.py")
    build()
