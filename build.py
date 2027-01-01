"""Build the offline document and self-contained macOS launcher. No network access."""

import base64
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent
DATA = ROOT / "data"
UI = ROOT / "src/ui"
SERVER = ROOT / "src/server"
OUT = ROOT / "dist"
PAGE = "新芽 xinya.html"
LAUNCHER = "启动新芽.command"
STYLES = [
    "app", "lab", "req", "studio", "layout", "explore", "commercial", "development", "spec",
    "sales", "pyramid", "cohorts", "validation", "landscape", "supply", "gates", "project", "technology", "team", "assets", "exchange", "art-reference",
]
SCRIPTS = [
    "storage",
    "engine",
    "notes",
    "experiment",
    "combine",
    "economics",
    "routes",
    "commercial",
    "opportunity",
    "spec",
    "category",
    "venue-pass",
    "platform-ledger",
    "device-ledger",
    "enterprise",
    "aid",
    "sales",
    "landscape",
    "supply",
    "gates",
    "technology",
    "team",
    "device-updates",
    "assets",
    "exchange",
    "project",
    "development",
    "validation",  # commercial portfolio validator runs as the project shelf opens
    "lab",
    "analog",
    "req-core",
    "relations",
    "order",
    "pyramid",
    "cohorts",
    "receipts",
    "automatic",
    "req-files",
    "req-input",
    "req-view",
    "req-events",
    "preview",
    "studio",
    "api",
    "models",
    "features",
    "photo",
    "flow",
    "explore",
    "legacy",
]


def read(path):
    return path.read_text(encoding="utf-8")


def picture(key):
    if not re.fullmatch(r"[A-Za-z0-9]+", key):
        raise ValueError(f"Invalid image identifier: {key}")
    data = (DATA / "images" / f"{key}.webp").read_bytes()
    if data[:4] != b"RIFF" or data[8:12] != b"WEBP":
        raise ValueError(f"Invalid WebP: {key}")
    return "data:image/webp;base64," + base64.b64encode(data).decode("ascii")


def script_json(value):
    return json.dumps(value, ensure_ascii=False, separators=(",", ":")).replace(
        "<", r"\u003c"
    )


def document():
    cases = json.loads(read(DATA / "cases.json"))
    kit = json.loads(read(DATA / "kit.json"))
    for key, entry in kit["pics"].items():
        entry.append(picture(key))
    for key, entry in kit["external"].items():
        entry["img"] = picture(key)
    # The offline app shares a lexical scope. Duplicate declarations would
    # silently redirect callers to the last implementation in the bundle.
    functions = {}
    sources = []
    for name in SCRIPTS:
        body = read(UI / (name + ".js"))
        for function in re.findall(r"^(?:async )?function[ ]+([\w$]+)\(", body, re.MULTILINE):
            if function in functions:
                raise ValueError(f"Duplicate function {function} in {functions[function]} and {name}")
            functions[function] = name
        sources.append(body)
    scripts = "\n;\n".join(sources)
    app = (
        read(UI / "app.js")
        .replace("__DATABASE__", read(UI / "database.js"))
        .replace("__LAB__", scripts)
        .replace("__SCENE__", picture("coffee"))
        .replace("__STORE__", picture("snackStore"))
        .replace("__FRESH__", picture("freshStore"))
        .replace("'__FRESH_PROMPT__'", script_json(read(DATA / "images/freshStore.txt").strip()))
    )
    styles = "\n".join(read(UI / (name + ".css")) for name in STYLES)
    parts = {
        "CSS": styles,
        "JS": app,
        "KIT": script_json(kit),
        "RESEARCH": script_json(cases),
    }
    return re.sub(r"__([A-Z]+)__", lambda m: parts[m[1]], read(UI / "app.html"))


def launcher():
    code = read(SERVER / "bridge.py").replace(
        '"__SWIFT__"', repr(read(SERVER / "read.swift"))
    )
    compile(code, "bridge.py", "exec")
    shell = read(SERVER / "launch.zsh")
    return shell + code + "\nXINYA_PY_EOF\n"


def build():
    html, command = document(), launcher()
    OUT.mkdir(exist_ok=True)
    for name, body, mode in [(PAGE, html, 0o644), (LAUNCHER, command, 0o755)]:
        temp = OUT / (name + ".tmp")
        temp.write_text(body, encoding="utf-8")
        temp.chmod(mode)
        temp.replace(OUT / name)
        print(f"dist/{name}")


if __name__ == "__main__":
    build()
