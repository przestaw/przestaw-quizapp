"""UI regression on a dedicated emulator with Polish QuizApp and Android DocumentsUI."""

import argparse
import os
from pathlib import Path
import re
import subprocess
from tempfile import TemporaryDirectory
import time
from uuid import uuid4
from xml.etree import ElementTree

from cases import generate


parser = argparse.ArgumentParser()
parser.add_argument("serial", type=str)
parser.add_argument("output", type=Path)
args = parser.parse_args()
if not re.fullmatch(r"emulator-\d+", args.serial):
    parser.error("Use a test emulator, not a phone")
args.output.mkdir(parents=True, exist_ok=True)
package = "przestaw.learn.base"
run = uuid4().hex[:6]
adb_path = os.environ.get("ADB", "adb")


def adb(*cmd):
    return subprocess.check_output([adb_path, "-s", args.serial, *cmd], timeout=30)


def label(n):
    return n.get("content-desc") or n.get("text", "")


def screen(pattern, save=None):
    end = time.monotonic() + 25
    while time.monotonic() < end:
        xml = adb("exec-out", "uiautomator", "dump", "/dev/tty").partition(b"</hierarchy>")[0]
        if not xml.startswith(b"<?xml"):
            continue
        xml += b"</hierarchy>"
        nodes = list(ElementTree.fromstring(xml).iter("node"))
        hits = [n for n in nodes if re.search(pattern, label(n), re.I)]
        if hits:
            if save:
                (args.output / f"{save}.xml").write_bytes(xml)
                (args.output / f"{save}.png").write_bytes(adb("exec-out", "screencap", "-p"))
            return nodes
    raise AssertionError(f"Timed out waiting for {pattern}")


def tap(pattern, nodes=None):
    nodes = nodes or screen(pattern)
    matches = [n for n in nodes if re.search(pattern, label(n), re.I) and n.get("enabled") == "true"]
    hits = [n for n in matches if n.get("clickable") == "true"] or matches
    assert len(hits) == 1, (pattern, len(hits))
    x, y, xx, yy = map(int, re.findall(r"\d+", hits[0].get("bounds")))
    adb("shell", "input", "tap", str((x + xx) // 2), str((y + yy) // 2))


def courses():
    adb("shell", "am", "force-stop", package)
    adb("shell", "am", "start", "-W", "-n", f"{package}/.MainActivity")
    tap("^Menu$")
    tap(", Kursy$")
    return count()


def count():
    pattern = r"^KURSY · (\d+)$"
    return next(int(m[1]) for n in screen(pattern) if (m := re.match(pattern, label(n), re.I)))


def choose(path, expected):
    name = f"qa-{run}-{path.stem}.apkg"
    remote = f"/sdcard/Download/{name}"
    adb("push", str(path), remote)
    try:
        adb("shell", "am", "broadcast", "-a", "android.intent.action.MEDIA_SCANNER_SCAN_FILE", "-d", f"file://{remote}")
        tap("Importuj talię Anki")
        picker = screen("Show roots|Pokaż katalogi|Pokaż lokalizacje|Downloads|Pobrane")
        pattern = f"^{re.escape(name)}$"
        if not any(re.match(pattern, label(n)) for n in picker):
            tap("Show roots|Pokaż katalogi|Pokaż lokalizacje", picker)
            tap("^Downloads$|^Pobrane$")
        tap(pattern)
        dialog = screen("Dodano kurs|Nie dodano kursu", f"{path.stem}-{expected}")
        assert any(re.search(expected, label(n)) for n in dialog), path.name
        return dialog
    finally:
        adb("shell", "rm", remote)


def lesson(title, dialog):
    assert any(f"{title} · 6 pytań" in label(n) for n in dialog)
    tap("^Otwórz kurs$", dialog)
    tap(f"^{re.escape(title)}, Opanowane")
    key = {"Stolica Czech?": "Praga", "Północ": "North", "North": "Północ",
           "Łódź & żagiel\nKolor punktu?": "Czarny", "[...] plus trzy = pięć.": "Dwa", "Dwa plus trzy = [...].": "pięć"}
    for i in range(1, 7):
        nodes = screen(f"^{i}/6$", f"question-{i}")
        question = next(label(n) for n in nodes if label(n) in key)
        right = key.pop(question)
        options = [n for n in nodes if re.match(r"^[A-D], ", label(n))]
        assert len(options) >= 2
        option = next(n for n in options if (label(n)[3:] == right) == (i != 1))
        tap("^" + re.escape(label(option)) + "$", nodes)
        tap("^Sprawdź$")
        feedback = screen("Dobrze!|Błędna odpowiedź", f"answer-{i}")
        assert any(label(n) == "Dobrze!" for n in feedback) == (i != 1)
        tap("^Dalej$|^Zakończ$", feedback)
    result = {label(n) for n in screen("Sesja ukończona", "result")}
    assert {"5 / 6", "+77 XP", "Do powtórki jutro: 6"} <= result, result


def roundtrip(folder, total):
    subprocess.run(["node", str(Path(__file__).with_name("quizapp.cjs")), str(folder), run], check=True)
    tap("^OK$", choose(folder / "back-image.apkg", "Nie udało się zaimportować"))
    assert count() == total
    tap("^Otwórz kurs$", choose(folder / "multi.apkg", "Dodano kurs"))
    tap(f"^QuizApp {run}, Opanowane")
    for index in (1, 2):
        nodes = screen(f"^{index}/2$", f"multi-{index}")
        question, = [label(n) for n in nodes if label(n) in ("Parzyste?", "Nieparzyste?")]
        options = [label(n) for n in nodes if re.match(r"^[A-D], ", label(n))]
        assert sorted(o[3:] for o in options) == ["1", "2", "3", "4"]
        assert not any("Sprawdź resztę" in label(n) for n in nodes)
        for value in (("2", "4") if question == "Parzyste?" else ("1", "3")):
            tap(f"^[A-D], {value}$")
        tap("^Sprawdź$")
        feedback = screen("Sprawdź resztę z dzielenia", f"multi-checked-{index}")
        assert any(label(n) == "Dobrze!" for n in feedback)
        tap("^Dalej$|^Zakończ$", feedback)
    assert any(label(n) == "2 / 2" for n in screen("Sesja ukończona", "multi-result"))
    assert courses() == total + 1
    print("QuizApp round trip: multi-select and feedback OK, image on back rejected", flush=True)


with TemporaryDirectory() as tmp:
    total = courses()
    roundtrip(Path(tmp), total)
    total += 1
    for version in ("v1", "v2", "v3"):
        folder = Path(tmp) / version
        folder.mkdir()
        title = f"E2E {run} {version}"
        with TemporaryDirectory() as work:
            generate(folder, Path(work), title)
        for path in sorted(folder.glob(f"{version}-*.apkg")):
            if path.stem in {"v1-gaps", "v1-stale", "v2-no-meta", "v3-extra"}:
                continue
            tap("^OK$", choose(path, "Nie udało się zaimportować"))
            assert count() == total
            print("rejected:", path.name, flush=True)
        name = {"v1": "v1-gaps", "v2": "v2-no-meta", "v3": "v3-extra"}[version]
        dialog = choose(folder / f"{name}.apkg", "Dodano kurs")
        total += 1
        if version == "v3":
            lesson(title, dialog)
        else:
            assert any(f"{title} · 6 pytań" in label(n) for n in dialog)
            tap("^OK$", dialog)
        assert courses() == total
        tap("^OK$", choose(folder / f"{version}.apkg", "Ta talia jest już"))
        assert count() == total
        print("accepted, persisted, duplicate prevented:", version, flush=True)
