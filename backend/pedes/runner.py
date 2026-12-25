"""Runs a student's compiled program in its own process and passes text in and out.

The limits stop accidents such as endless loops. They are not a sandbox: a program has the same rights as
the person who started the backend, as in any code editor. Never offer this to the public internet.
"""
import atexit
import codecs
import shutil
import subprocess
import tempfile
import threading
import time
import uuid
from pathlib import Path

from .extractor import tool

MAX_SECONDS = 300  # Long, because the program may be waiting for the student to type.
MAX_OUTPUT = 200_000  # characters
MAX_RUNS = 4
READ_WAIT = 5  # How long one request waits for new output, in seconds.
ABANDONED = 20  # Stop when the page has not asked for output for this long, in seconds.
OPTIONS = ["-Xmx128m", "-XX:+UseSerialGC", "-XX:TieredStopAtLevel=1",
           *(f"-D{name}.encoding=UTF-8" for name in ("file", "stdin", "stdout", "stderr"))]

_runs = {}
_lock = threading.Lock()


class Run:
    def __init__(self, folder, main_class):
        self.folder = folder
        self.output = ""
        self.ending = None  # finished, stopped, time_limit or output_limit
        self.done = False
        self.changed = threading.Condition()
        self.started = self.last_read = time.monotonic()
        work = folder / "work"  # Files the program writes land here and are deleted with it.
        work.mkdir()
        self.process = subprocess.Popen(
            [tool("java"), *OPTIONS, "-cp", str(folder), main_class],
            cwd=work, stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
        threading.Thread(target=self._collect, daemon=True).start()
        threading.Thread(target=self._watch, daemon=True).start()

    def _collect(self):
        decoder = codecs.getincrementaldecoder("utf-8")("replace")
        while chunk := self.process.stdout.read1(8192):
            with self.changed:
                self.output = (self.output + decoder.decode(chunk))[:MAX_OUTPUT]
                self.changed.notify_all()
                full = len(self.output) == MAX_OUTPUT
            if full:
                self.stop("output_limit")
                break
        self.process.wait()
        remove(self.folder)
        with self.changed:
            self.ending = self.ending or "finished"
            self.done = True
            self.changed.notify_all()

    def _watch(self):
        while not self.done:
            now = time.monotonic()
            if now - self.started > MAX_SECONDS:
                self.stop("time_limit")
            elif now - self.last_read > ABANDONED:
                self.stop("stopped")
            time.sleep(0.5)

    def read(self, start):
        """Return the output after position `start`, waiting a moment if there is none yet."""
        with self.changed:
            self.last_read = time.monotonic()
            self.changed.wait_for(lambda: self.done or len(self.output) > start, READ_WAIT)
            self.last_read = time.monotonic()
            return {"output": self.output[max(start, 0):], "next": len(self.output), "done": self.done,
                    "ending": self.ending if self.done else None,
                    "exit_code": self.process.returncode if self.done else None}

    def write(self, text):
        try:
            self.process.stdin.write(text.encode("utf-8", "replace"))
            self.process.stdin.flush()
        except OSError:
            pass  # The program ended while the student was typing.

    def stop(self, ending):
        with self.changed:
            if self.process.poll() is None:
                self.ending = self.ending or ending
                self.process.kill()


def new_folder():
    return Path(tempfile.mkdtemp(prefix="pedes-"))


def remove(folder):
    shutil.rmtree(folder, ignore_errors=True)


def start(folder):
    """Run the program compiled into `folder`. Return (status, run id or None).

    The status is "running", "mistakes" (it did not compile) or "no_main" (nothing to start).
    A started run deletes its folder when it ends; otherwise the caller must.
    """
    name = folder / "main-class.txt"
    if not name.exists():
        return "mistakes", None
    main_class = name.read_text("utf-8")
    if not main_class:
        return "no_main", None
    with _lock:
        while len(_runs) >= MAX_RUNS:  # Forget the oldest.
            _runs.pop(next(iter(_runs))).stop("stopped")
        run_id = uuid.uuid4().hex
        _runs[run_id] = Run(folder, main_class)
    return "running", run_id


def get(run_id):
    return _runs.get(run_id)


@atexit.register
def _stop_all():
    for run in list(_runs.values()):
        run.stop("stopped")
