"""Runs the Java helper that turns source code into facts. This never runs the student's code; runner.py does."""
import hashlib
import json
import os
import re
import shutil
import subprocess
import tempfile
from pathlib import Path

JDK_VERSION = 25  # The helper uses an internal javac option, so the version is fixed.
TIMEOUT_SECONDS = 10
SOURCE = Path(__file__).resolve().parent.parent / "extractor" / "FactExtractor.java"
BUILD = SOURCE.parent / "build"
EXPORTS = [arg for package in ("api", "util")
           for arg in ("--add-exports", f"jdk.compiler/com.sun.tools.javac.{package}=ALL-UNNAMED")]


class ExtractorError(Exception):
    """The Java helper could not analyze the code."""


def tool(name):
    home = os.environ.get("PEDES_JAVA_HOME") or os.environ.get("JAVA_HOME")
    path = shutil.which(name, path=str(Path(home) / "bin")) if home else shutil.which(name)
    if not path:
        raise ExtractorError(f"'{name}' was not found. Install JDK {JDK_VERSION} or set PEDES_JAVA_HOME.")
    return path


def _run(command, **options):
    try:
        done = subprocess.run(command, capture_output=True, timeout=TIMEOUT_SECONDS, **options)
    except subprocess.TimeoutExpired as error:
        raise ExtractorError(f"Java did not finish within {TIMEOUT_SECONDS} seconds.") from error
    if done.returncode != 0:
        raise ExtractorError(done.stderr.decode("utf-8", "replace")[-2000:])
    return done.stdout


def build():
    """Compile the helper once per version of its source and return the folder with its classes.

    It is compiled in a temporary folder and then renamed, so another process never sees half of it.
    """
    target = BUILD / hashlib.sha256(SOURCE.read_bytes()).hexdigest()[:16]
    if target.exists():
        return target
    version = _run([tool("javac"), "-version"]).decode()
    if not re.search(rf"\b{JDK_VERSION}\b", version):
        raise ExtractorError(f"JDK {JDK_VERSION} is required, found: {version.strip()}. Set PEDES_JAVA_HOME.")
    BUILD.mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory(dir=BUILD) as folder:
        classes = Path(folder) / "classes"
        _run([tool("javac"), *EXPORTS, "-d", str(classes), str(SOURCE)])
        try:
            classes.rename(target)
        except OSError:
            if not target.exists():  # Otherwise another process finished first, which is fine.
                raise
    return target


def extract(code, output=None):
    """Return {kind, line, message, facts} for each error and observation, ordered by line.

    Within a line, syntax errors come first, as javac reports them first.
    With an `output` folder, code without errors is also compiled into it.
    """
    classes = build()
    facts = _run([tool("java"), "-Xmx256m", *EXPORTS, "-cp", str(classes), "FactExtractor",
                  *([str(output)] if output else [])], input=code.encode("utf-8"))
    return sorted(json.loads(facts), key=lambda p: p["line"])
