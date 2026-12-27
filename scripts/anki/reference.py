"""Reference reader for the controlled test corpus only, not a mobile importer."""

import hashlib
import json
import os
import re
import sqlite3
import sys
from contextlib import closing
from html import unescape
from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import ZipFile

from anki.collection import Collection
from anki.errors import InvalidInput
from anki import import_export_pb2 as api
import zstandard


def source_counts(package, work):
    # A successful import is insufficient: Anki may skip a broken note or recreate a card.
    with ZipFile(package) as archive:
        if "meta" in archive.namelist():
            version = api.PackageMetadata.FromString(archive.read("meta")).version
        else:
            version = 2 if "collection.anki21" in archive.namelist() else 1
        if version not in (1, 2, 3):
            raise ValueError("unsupported package version")
        data = archive.read({1: "collection.anki2", 2: "collection.anki21", 3: "collection.anki21b"}[version])
        if version == 3:
            data = zstandard.ZstdDecompressor().stream_reader(data).read()
    db_file = work / "source.db"
    db_file.write_bytes(data)
    with closing(sqlite3.connect(db_file.as_uri() + "?immutable=1", uri=True)) as db:
        counts = db.execute("""
            SELECT (SELECT count(*) FROM notes), (SELECT count(*) FROM cards),
                   count(DISTINCT notes.id), count(cards.id)
            FROM notes JOIN cards ON cards.nid=notes.id
        """).fetchone()
        if counts[:2] != counts[2:] or not counts[0]:
            raise ValueError("incomplete card links")
        for fields, ords in db.execute("SELECT flds, group_concat(ord) FROM notes JOIN cards ON cards.nid=notes.id GROUP BY notes.id"):
            gaps = {int(n) - 1 for n in re.findall(r"{{c(\d+)::", fields)}
            if gaps and gaps != set(map(int, ords.split(","))):
                raise ValueError("missing cloze")
        return counts[:2]


def text(html):
    return unescape(re.sub("<[^>]*>", "", re.sub(r"<br\s*/?>", "\n", html))).strip()


def render(card, media, images):
    front = card.question().split("</style>")[-1]
    back = card.answer().split("</style>")[-1]
    explanation = None
    if "<hr id=answer>" in back:
        answer = text(back.split("<hr id=answer>")[-1])
    else:
        active = re.findall(r'<span class="cloze" [^>]*>(.*?)</span>', back)
        if len(active) != 1:
            raise ValueError("ambiguous answer")
        answer = text(active[0])
        explanation = text(back)
    image = re.search(r'<img src="([^"]+)">', front)
    if image:
        path = media / image[1]
        if path.parent != media or not path.is_file():
            raise ValueError("missing image")
        data = path.read_bytes()
        if not data.endswith(b"IEND\xaeB`\x82"):
            raise ValueError("truncated PNG")
        images[image[1]] = dict(hash=hashlib.sha256(data).hexdigest(), mime="image/png", hex=data.hex())
    return dict(key=f"{card.note().guid}:{card.ord}", front=text(front), answers=[answer],
                explanation=explanation, image=image[1] if image else None)


def read(package, work):
    counts = source_counts(package, work)
    original = Path.cwd()
    col = Collection(str(work / "target.anki2"))
    try:
        col.import_anki_package(api.ImportAnkiPackageRequest(
            package_path=str(package), options=api.ImportAnkiPackageOptions()))
        cards = col.find_cards("")
        if counts != (len(col.find_notes("")), len(cards)):
            raise ValueError("lost notes or cards")
        images = {}
        title = col.decks.name(col.get_card(cards[0]).did)
        return dict(title=title, cards=[render(col.get_card(cid), Path(col.media.dir()), images) for cid in cards],
                    images=images)
    finally:
        col.close()
        os.chdir(original)


if __name__ == "__main__":
    try:
        with TemporaryDirectory() as tmp:
            print(json.dumps(read(Path(sys.argv[1]).resolve(), Path(tmp))))
    except (ValueError, sqlite3.DatabaseError, InvalidInput, zstandard.ZstdError) as error:
        print(str(error), file=sys.stderr)
        sys.exit(2)
