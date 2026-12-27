"""Synthetic APKG inputs, independent of the QuizApp exporter. No user collection is opened."""

import base64
import os
import sqlite3
import sys
from contextlib import closing
from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import ZIP_DEFLATED, ZipFile

from anki.collection import Collection
from anki import import_export_pb2 as api
import zstandard


def write(path, entries):
    with ZipFile(path, "x", compression=ZIP_DEFLATED) as archive:
        for name, data in entries.items():
            archive.writestr(name, data)


def generate(folder, work, title="Quiz próbny"):
    # One note can produce multiple independently answerable quiz questions.
    original = Path.cwd()
    col = Collection(str(work / "source.anki2"))
    try:
        col.media.write_data("punkt.png", base64.b64decode(
            "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII="))
        deck = col.decks.id(title)
        for model, fields in [
            ("Basic", ['<b>Łódź</b> &amp; żagiel<br>Kolor punktu?<img src="punkt.png">', "Czarny"]),
            ("Basic (and reversed card)", ["Północ", "North"]),
            ("Cloze", ["{{c1::Dwa}} plus trzy = {{c2::pięć}}.", "Dodawanie"]),
            ("Basic", ["Stolica Czech?", "Praga"]),
        ]:
            note = col.new_note(col.models.by_name(model))
            note.fields = fields
            col.add_note(note, deck)
        for legacy, name in [(True, "v2"), (False, "v3")]:
            count = col.export_anki_package(
                out_path=str(folder / f"{name}.apkg"),
                options=api.ExportAnkiPackageOptions(legacy=legacy, with_media=True),
                limit=api.ExportLimit(deck_id=deck),
            )
            assert count == 4
    finally:
        col.close()
        os.chdir(original)

    with ZipFile(folder / "v2.apkg") as archive:
        legacy = {k: archive.read(k) for k in archive.namelist()}
    with ZipFile(folder / "v3.apkg") as archive:
        latest = {k: archive.read(k) for k in archive.namelist()}
    assert api.PackageMetadata.FromString(legacy["meta"]).version == 2
    assert api.PackageMetadata.FromString(latest["meta"]).version == 3
    # Anki 2.0 had no meta or compatibility stub. Both legacy containers use schema 11.
    old = {"collection.anki2": legacy["collection.anki21"], "media": legacy["media"], "0": legacy["0"]}
    write(folder / "v1.apkg", old)
    write(folder / "v2-no-meta.apkg", {k: v for k, v in legacy.items() if k != "meta"})
    write(folder / "v3-extra.apkg", {**latest, "readme.txt": b"optional", "meta": latest["meta"] + b"\x78\x01"})
    write(folder / "v1-gaps.apkg", {"collection.anki2": old["collection.anki2"], "7": old["0"],
                                    "media": b' { "7" : "punkt.png" } '})

    def mutate(name, sql):
        with closing(sqlite3.connect(":memory:")) as db:
            db.deserialize(old["collection.anki2"])
            db.executescript(sql)
            write(folder / f"{name}.apkg", {**old, "collection.anki2": db.serialize()})

    mutate("v1-stale", "UPDATE notes SET sfld='old', csum=0; UPDATE cards SET due=99;")
    mutate("v1-empty-back", "UPDATE notes SET flds='Stolica Czech?'||char(31)||'  ' WHERE flds LIKE 'Stolica Czech?%';")
    mutate("v1-orphan", "UPDATE cards SET nid=-1 WHERE id=(SELECT max(id) FROM cards);")
    mutate("v1-lost-card", "DELETE FROM cards WHERE nid=(SELECT id FROM notes WHERE flds LIKE 'Stolica Czech?%');")
    mutate("v1-lost-cloze", "DELETE FROM cards WHERE ord=1 AND nid IN (SELECT id FROM notes WHERE flds LIKE '%{{c2::%');")
    write(folder / "v1-truncated-image.apkg", {**old, "0": old["0"][:33]})
    write(folder / "v1-no-iend.apkg", {**old, "0": old["0"][:-12]})
    write(folder / "v2-no-image.apkg", {k: v for k, v in legacy.items() if k != "0"})
    write(folder / "v2-broken.apkg", {**legacy, "collection.anki21": b"not SQLite"})
    write(folder / "v3-broken.apkg", {**latest, "collection.anki21b": latest["collection.anki21b"][:30]})
    write(folder / "v3-no-image.apkg", {k: v for k, v in latest.items() if k != "0"})
    write(folder / "v3-future.apkg", {**latest, "meta": api.PackageMetadata(version=250).SerializeToString()})
    # Inspect the database, not the decoy collection.anki2 in recent exports.
    raw = zstandard.ZstdDecompressor().stream_reader(latest["collection.anki21b"]).read()
    for data, version in [(old["collection.anki2"], 11), (raw, 18)]:
        path = work / str(version)
        path.write_bytes(data)
        with closing(sqlite3.connect(path.as_uri() + "?immutable=1", uri=True)) as db:
            assert db.execute("SELECT ver FROM col").fetchone() == (version,)
            assert db.execute("SELECT count(*) FROM cards").fetchone() == (6,)


if __name__ == "__main__":
    target = Path(sys.argv[1]).resolve()
    target.mkdir(parents=True, exist_ok=True)
    if any(target.iterdir()):
        raise SystemExit("Expected an empty output directory")
    with TemporaryDirectory() as tmp:
        generate(target, Path(tmp))
