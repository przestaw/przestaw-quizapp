"""Sprawdza, że wersja treści w src/db/contentVersion.ts zgadza się z bazą assets/db/content.db.

Niezgodność oznacza, że po zmianie treści nie uruchomiono `npm run db:seed` — APK zgłosiłby błąd bazy przy starcie.
"""
import hashlib
import re
import sqlite3
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ts = (ROOT / "src" / "db" / "contentVersion.ts").read_text(encoding="utf-8")
code_version = re.search(r"CONTENT_VERSION = '([0-9a-f]+)'", ts).group(1)
code_schema = int(re.search(r"SCHEMA_VERSION = (\d+)", ts).group(1))
db = sqlite3.connect((ROOT / "assets/db/content.db").as_uri() + "?mode=ro", uri=True)
meta = dict(db.execute("SELECT key, value FROM meta"))
db_schema = db.execute("PRAGMA user_version").fetchone()[0]
problems = []
source = (ROOT / "db/demo.json").read_text(encoding="utf-8")
if meta.get("demo_sha256") != hashlib.sha256(source.encode()).hexdigest():
    problems.append("demo.json nie odpowiada bazie demo")
if meta.get("content_version") != code_version:
    problems.append(f"content_version: baza {meta.get('content_version')} != kod {code_version}")
if db_schema != code_schema or meta.get("schema_version") != str(code_schema):
    problems.append(f"schemat: baza {db_schema}, meta {meta.get('schema_version')}, kod {code_schema}")
if db.execute("PRAGMA integrity_check").fetchone()[0] != "ok":
    problems.append("integrity_check nie przeszedł")
if db.execute("PRAGMA foreign_key_check").fetchone():
    problems.append("foreign_key_check nie przeszedł")
db.close()
if problems:
    sys.exit("Baza treści niezgodna z kodem — uruchom npm run db:seed:\n  " + "\n  ".join(problems))
print(f"OK: baza treści zgodna z kodem (wersja {code_version}, schemat {code_schema})")
