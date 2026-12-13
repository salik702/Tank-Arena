"""EMU8086 batch compilation and build/job management."""
from __future__ import annotations

import asyncio
import hashlib
import logging
import os
import re
import shutil
import subprocess
import time
import uuid
from dataclasses import dataclass, field
from datetime import datetime, timezone
from pathlib import Path

from .config import AssemblerInfo, Settings, dos_image_info
from .dos_image import build_run_image
from .models import Diagnostic, JobResponse

LOGGER = logging.getLogger("tankarena.compile")

COM_DIRECTIVE = re.compile(r"(?im)^\s*#\s*make_com\s*#")
ERROR_LINE = re.compile(r"^\s*(ERROR|WARNING)\s*:\s*(?:\((\d+)\))?\s*(.*)$", re.I)
SUCCESS_LINE = re.compile(
    r'"([^"]+)"\s+is assembled successfully into\s+([\d,]+)\s+bytes',
    re.I,
)
SOURCE_LINE = re.compile(r"^SOURCE:\s*(.+)$", re.I)


class JobNotFound(Exception):
    pass


class JobNotRunnable(Exception):
    pass


class DosImageMissing(Exception):
    pass


@dataclass
class Job:
    id: str
    stem: str
    source_name: str
    source_sha256: str
    line_count: int
    directory: Path
    status: str = "queued"
    queued_at: datetime = field(default_factory=lambda: datetime.now(timezone.utc))
    started_at: datetime | None = None
    finished_at: datetime | None = None
    duration_ms: int | None = None
    exit_code: int | None = None
    assembler: str | None = None
    com_size: int | None = None
    com_sha256: str | None = None
    diagnostics: list[Diagnostic] = field(default_factory=list)
    output: str = ""
    error: str | None = None
    hint: str | None = None
    cancel_requested: bool = False
    process_pid: int | None = None
    run_image_path: Path | None = None
    run_image_sha: str | None = None

    @property
    def program_path(self) -> Path:
        return self.directory / "program.com"

    @property
    def runnable(self) -> bool:
        return (
            self.status == "success"
            and self.program_path.is_file()
            and self.program_path.stat().st_size > 0
        )

    def to_public(self) -> JobResponse:
        return JobResponse(
            id=self.id,
            status=self.status,  # type: ignore[arg-type]
            source_name=self.source_name,
            source_sha256=self.source_sha256,
            line_count=self.line_count,
            queued_at=self.queued_at,
            started_at=self.started_at,
            finished_at=self.finished_at,
            duration_ms=self.duration_ms,
            exit_code=self.exit_code,
            assembler=self.assembler,
            com_size=self.com_size,
            com_sha256=self.com_sha256,
            runnable=self.runnable,
            diagnostics=self.diagnostics,
            output=self.output,
            error=self.error,
            hint=self.hint,
        )


class CompileManager:
    def __init__(self, settings: Settings):
        self.settings = settings
        self._jobs: dict[str, Job] = {}
        self._lock = asyncio.Lock()
        self._image_locks: dict[str, asyncio.Lock] = {}
        self.settings.jobs_dir.mkdir(parents=True, exist_ok=True)
        self._prune_jobs()

    # --------------------------------------------------------------- jobs
    def get(self, job_id: str) -> Job:
        job = self._jobs.get(job_id)
        if job is None:
            raise JobNotFound(job_id)
        return job

    def jobs(self) -> list[Job]:
        return sorted(self._jobs.values(), key=lambda job: job.queued_at, reverse=True)

    def _prune_jobs(self) -> None:
        directories = sorted(
            (path for path in self.settings.jobs_dir.iterdir() if path.is_dir()),
            key=lambda path: path.stat().st_mtime,
            reverse=True,
        )
        for directory in directories[60:]:
            shutil.rmtree(directory, ignore_errors=True)

    def _new_job(self, source_name: str, source_bytes: bytes, line_count: int) -> Job:
        job_id = uuid.uuid4().hex
        stem = f"BT{job_id[:6].upper()}"
        directory = self.settings.jobs_dir / job_id
        directory.mkdir(parents=True, exist_ok=False)
        job = Job(
            id=job_id,
            stem=stem,
            source_name=source_name,
            source_sha256=hashlib.sha256(source_bytes).hexdigest(),
            line_count=line_count,
            directory=directory,
        )
        self._jobs[job_id] = job
        return job

    async def cancel(self, job_id: str) -> tuple[bool, str]:
        job = self.get(job_id)
        if job.status in {"success", "error", "timeout", "cancelled"}:
            return False, f"job is already {job.status}"
        job.cancel_requested = True
        killed = False
        if job.process_pid:
            killed = await asyncio.to_thread(_kill_process_tree, job.process_pid)
        if job.status == "queued":
            job.status = "cancelled"
            job.finished_at = datetime.now(timezone.utc)
            job.error = "Compilation cancelled before it started."
        return True, "cancellation requested" + (" and assembler stopped" if killed else "")

    # ------------------------------------------------------------ compile
    async def compile(self, source: str, source_name: str) -> Job:
        try:
            source_bytes = source.encode("cp1252")
        except UnicodeEncodeError as exc:
            raise ValueError(
                "EMU8086 reads ANSI/CP1252 source text. Remove unsupported "
                f"characters near: {source[max(0, exc.start - 20): exc.start + 20]!r}"
            ) from exc
        if len(source_bytes) > self.settings.max_source_bytes:
            raise ValueError(
                f"Source is {len(source_bytes)} bytes; the limit is "
                f"{self.settings.max_source_bytes} bytes."
            )
        if "\x00" in source:
            raise ValueError("Source contains a NUL byte.")
        line_count = source.count("\n") + 1
        job = self._new_job(source_name, source_bytes, line_count)
        LOGGER.info("compile job %s queued (%s, %d lines)", job.id, source_name, line_count)

        if not COM_DIRECTIVE.search(source):
            return self._finish_immediately(
                job,
                error="Source is not configured to produce a COM program.",
                hint=(
                    "The first lines must include #make_COM# (before ORG 100h). "
                    "EMU8086 needs this directive to emit a .COM file."
                ),
                output="[webide] Missing #make_COM# directive; batch assembly was not started.",
            )

        async with self._lock:
            if job.cancel_requested:
                job.status = "cancelled"
                job.finished_at = datetime.now(timezone.utc)
                return job
            job.status = "running"
            job.started_at = datetime.now(timezone.utc)
            started = time.perf_counter()
            try:
                await self._run_compile(job, source)
            except Exception as exc:  # defensive: always return a job
                LOGGER.exception("compile job %s crashed", job.id)
                job.status = "error"
                job.error = f"Compilation pipeline failed: {exc}"
                job.hint = "Check backend console output for the full traceback."
            finally:
                job.finished_at = datetime.now(timezone.utc)
                job.duration_ms = int((time.perf_counter() - started) * 1000)
                job.process_pid = None
                if job.cancel_requested and job.status == "running":
                    job.status = "cancelled"
                    job.error = "Compilation cancelled."
                if job.status != "success":
                    job.program_path.unlink(missing_ok=True)
                LOGGER.info(
                    "compile job %s finished: %s in %sms",
                    job.id,
                    job.status,
                    job.duration_ms,
                )
                self._prune_jobs()
        return job

    async def _run_compile(self, job: Job, source: str) -> None:
        from .config import detect_assembler  # local import keeps config cheap

        assembler = detect_assembler(self.settings)
        job.assembler = f"EMU8086 {assembler.display_version}"
        notes: list[str] = []
        notes.append(f"[webide] Job {job.id} · source {job.stem}.ASM · {job.line_count} lines")
        notes.append(
            f"[webide] Assembler: {assembler.executable} "
            f"(v{assembler.display_version})"
        )
        if not assembler.detected or not assembler.executable:
            self._fail(
                job,
                notes,
                "EMU8086 was not detected.",
                "Install EMU8086 or configure EMU8086_DIR / EMU8086_EXE in backend/.env.",
            )
            return
        if not assembler.output_dir_ready or not assembler.output_dir:
            self._fail(
                job,
                notes,
                "EMU8086's output directory is not usable.",
                "Set EMU8086_OUTPUT_DIR to EMU8086's writable build folder (normally MyBuild).",
            )
            return

        running = await asyncio.to_thread(_running_emulator_pids)
        if running:
            self._fail(
                job,
                notes,
                "EMU8086 is already running.",
                "Close the EMU8086 window (including a previously opened emulator) "
                "so batch assembly cannot collide with it, then compile again.",
            )
            return

        source_path = job.directory / f"{job.stem}.ASM"
        normalized = source.replace("\r\n", "\n").replace("\r", "\n")
        if not normalized.endswith("\n"):
            normalized += "\n"
        source_path.write_bytes(normalized.replace("\n", "\r\n").encode("cp1252"))

        output_dir = assembler.output_dir
        for old in output_dir.glob(f"{job.stem}.*"):
            if old.is_file():
                old.unlink(missing_ok=True)

        log_candidates: list[Path] = [output_dir / "_emu8086_log.txt"]
        if assembler.install_dir:
            install_log = assembler.install_dir / "MyBuild" / "_emu8086_log.txt"
            if install_log not in log_candidates:
                log_candidates.append(install_log)
        existing_logs = [path for path in log_candidates if path.is_file()]
        if existing_logs:
            log_path = max(existing_logs, key=lambda path: path.stat().st_mtime)
        else:
            log_path = log_candidates[0]

        notes.append(f"[webide] Output directory: {output_dir}")
        notes.append("[webide] Running EMU8086 integrated assembler (batch /A)…")

        env_names = (
            "SystemRoot",
            "SYSTEMDRIVE",
            "windir",
            "TEMP",
            "TMP",
            "PATH",
            "COMSPEC",
            "APPDATA",
            "LOCALAPPDATA",
            "USERPROFILE",
            "HOMEDRIVE",
            "HOMEPATH",
            "ProgramData",
            "ProgramFiles",
            "ProgramFiles(x86)",
            "PROCESSOR_ARCHITECTURE",
            "NUMBER_OF_PROCESSORS",
        )
        env = {name: os.environ[name] for name in env_names if name in os.environ}
        startupinfo = None
        creationflags = 0
        if os.name == "nt":
            startupinfo = subprocess.STARTUPINFO()
            startupinfo.dwFlags |= subprocess.STARTF_USESHOWWINDOW
            startupinfo.wShowWindow = subprocess.SW_HIDE
            creationflags = getattr(subprocess, "CREATE_NO_WINDOW", 0x08000000)

        started_at = time.time()
        process = await asyncio.create_subprocess_exec(
            str(assembler.executable),
            "/A",
            str(job.directory),
            cwd=str(job.directory),
            stdin=asyncio.subprocess.DEVNULL,
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.PIPE,
            env=env,
            startupinfo=startupinfo,
            creationflags=creationflags,
        )
        job.process_pid = process.pid
        stdout = b""
        stderr = b""
        timed_out = False
        try:
            stdout, stderr = await asyncio.wait_for(
                process.communicate(), timeout=self.settings.compile_timeout_seconds
            )
        except asyncio.TimeoutError:
            timed_out = True
            LOGGER.warning("compile job %s timed out; killing process tree", job.id)
            await asyncio.to_thread(_kill_process_tree, process.pid)
            try:
                stdout, stderr = await asyncio.wait_for(process.communicate(), timeout=10)
            except (asyncio.TimeoutError, Exception):
                pass

        job.exit_code = process.returncode
        # EMU8086 rewrites/truncates _emu8086_log.txt when a new batch starts,
        # so byte offsets captured before the run are not reliable (the new log
        # can be larger than the old one, and seeking into it lands mid-entry).
        # The job's unique source path is a stable selector instead.
        full_log = _read_log(log_path)
        section = _find_source_section(full_log, str(source_path))
        appended = section if section is not None else ""
        output = "\n".join(notes)
        if appended:
            output += "\n" + appended.rstrip()
        elif full_log.strip():
            output += "\n" + full_log.rstrip()
        if stdout.strip():
            output += "\n[stdout] " + stdout.decode("utf-8", errors="replace").strip()
        if stderr.strip():
            output += "\n[stderr] " + stderr.decode("utf-8", errors="replace").strip()

        diagnostics, _ = _parse_log(
            appended if section is not None else "", str(source_path), fallback=False
        )
        job.diagnostics = diagnostics

        if timed_out:
            self._fail(
                job,
                None,
                f"Compilation timed out after {self.settings.compile_timeout_seconds:g} seconds.",
                "EMU8086 can be slow on large sources. Close other EMU8086 windows and "
                "retry, or raise EMU8086_TIMEOUT_SECONDS.",
                output=output,
            )
            return
        if job.cancel_requested:
            job.status = "cancelled"
            job.error = "Compilation cancelled."
            job.output = output + "\n[webide] Cancelled."
            return

        errors = [item for item in diagnostics if item.severity == "error"]
        if section is None:
            self._fail(
                job,
                None,
                "EMU8086 produced no log entry for this build.",
                "Make sure no EMU8086 window is open, then compile again. If the "
                "assembler wrote its log elsewhere, check EMU8086_OUTPUT_DIR.",
                output=output,
                diagnostics=diagnostics,
            )
            return
        success_match = SUCCESS_LINE.search(section)
        if errors or not success_match:
            message = errors[0].message if errors else "EMU8086 did not report a successful COM build."
            hint = (
                "Fix the first error and compile again. Line numbers refer to the "
                "source sent from the editor."
            )
            self._fail(
                job,
                None,
                message,
                hint,
                output=output,
                diagnostics=diagnostics,
            )
            return

        reported_name, reported_size_text = success_match.groups()
        reported_size = int(reported_size_text.replace(",", ""))
        if not reported_name.lower().endswith((".com", ".com_")):
            self._fail(
                job,
                None,
                "EMU8086 produced a non-COM target.",
                "Keep #make_COM# in the source so the output is a DOS .COM program.",
                output=output,
                diagnostics=diagnostics,
            )
            return

        candidate: Path | None = None
        for name in (f"{job.stem}.COM_", f"{job.stem}.COM"):
            path = output_dir / name
            if path.is_file() and path.stat().st_mtime >= started_at - 5:
                candidate = path
                break
        if candidate is None:
            self._fail(
                job,
                None,
                f"EMU8086 reported success but no COM file appeared in {output_dir}.",
                "Verify EMU8086's output directory. Set EMU8086_OUTPUT_DIR in "
                "backend/.env if the assembler writes elsewhere.",
                output=output,
                diagnostics=diagnostics,
            )
            return

        com_bytes = candidate.read_bytes()
        if not com_bytes:
            self._fail(
                job,
                None,
                "The generated COM file is empty.",
                "Compile again and inspect the assembler listing.",
                output=output,
                diagnostics=diagnostics,
            )
            return
        if len(com_bytes) != reported_size:
            self._fail(
                job,
                None,
                f"Generated COM size ({len(com_bytes)} bytes) does not match the "
                f"assembler report ({reported_size} bytes).",
                "A partial or stale output file was rejected. Compile again.",
                output=output,
                diagnostics=diagnostics,
            )
            return
        if len(com_bytes) > 65535:
            self._fail(
                job,
                None,
                f"COM file is {len(com_bytes)} bytes and exceeds the 64 KiB limit.",
                "Reduce code or data; a DOS COM program must fit in one segment.",
                output=output,
                diagnostics=diagnostics,
            )
            return
        if com_bytes[:2] == b"MZ":
            self._fail(
                job,
                None,
                "The assembler emitted an MZ/EXE image, not a COM image.",
                "Keep #make_COM# in the source.",
                output=output,
                diagnostics=diagnostics,
            )
            return
        if not any(com_bytes):
            self._fail(
                job,
                None,
                "The generated COM image is all zero bytes.",
                "The source or assembler output directory is wrong.",
                output=output,
                diagnostics=diagnostics,
            )
            return

        job.program_path.write_bytes(com_bytes)
        job.com_size = len(com_bytes)
        job.com_sha256 = hashlib.sha256(com_bytes).hexdigest()
        job.status = "success"
        job.error = None
        job.hint = None

        listing = output_dir / f"{job.stem}.COM_.list"
        if listing.is_file():
            shutil.copyfile(listing, job.directory / "program.list")
        symbol = output_dir / f"{job.stem}.COM_.symbol"
        if symbol.is_file():
            shutil.copyfile(symbol, job.directory / "program.symbol")

        output += (
            f"\n[webide] Verified {candidate.name}: {len(com_bytes):,} bytes, "
            f"sha256 {job.com_sha256[:16]}…"
        )
        output += "\n[webide] Build ready. Press Run to boot it under FreeDOS in v86."
        job.output = output

        for artifact in output_dir.glob(f"{job.stem}.*"):
            if artifact.is_file() and artifact != candidate:
                artifact.unlink(missing_ok=True)
        candidate.unlink(missing_ok=True)

    def _fail(
        self,
        job: Job,
        notes: list[str] | None,
        error: str,
        hint: str,
        *,
        output: str | None = None,
        diagnostics: list[Diagnostic] | None = None,
    ) -> None:
        job.status = "error"
        job.error = error
        job.hint = hint
        if diagnostics is not None:
            job.diagnostics = diagnostics
        if output is None:
            output = "\n".join(notes or [])
            output += f"\n[webide] Error: {error}"
        else:
            output += f"\n[webide] Error: {error}"
        job.output = output
        job.program_path.unlink(missing_ok=True)

    def _finish_immediately(
        self, job: Job, *, error: str, hint: str, output: str
    ) -> Job:
        job.status = "error"
        job.started_at = datetime.now(timezone.utc)
        job.finished_at = job.started_at
        job.duration_ms = 0
        job.error = error
        job.hint = hint
        job.output = output + f"\n[webide] Error: {error}"
        return job

    # --------------------------------------------------------------- run
    async def build_run_image(self, job_id: str) -> Path:
        # The frontend can issue overlapping dos-image requests (React strict
        # mode, a retry, or two tabs). Serialize per job so only one build runs
        # and both callers receive the finished image.
        lock = self._image_locks.setdefault(job_id, asyncio.Lock())
        async with lock:
            return await self._build_run_image_locked(job_id)

    async def _build_run_image_locked(self, job_id: str) -> Path:
        job = self.get(job_id)
        if not job.runnable or not job.com_sha256:
            raise JobNotRunnable(
                f"job {job_id} has no verified COM program (status: {job.status})"
            )
        dos = dos_image_info(self.settings)
        if not dos.ready:
            raise DosImageMissing(dos.error or "FreeDOS base image is not ready.")
        if job.run_image_path and job.run_image_path.is_file() and job.run_image_sha == job.com_sha256:
            return job.run_image_path
        com_bytes = job.program_path.read_bytes()
        if hashlib.sha256(com_bytes).hexdigest() != job.com_sha256:
            job.status = "error"
            job.error = "The compiled COM file changed on disk; rebuild before running."
            job.hint = "Compile again."
            raise JobNotRunnable(job.error)
        target = job.directory / "run" / "GAME.img"
        await asyncio.to_thread(build_run_image, dos.path, com_bytes, target)
        job.run_image_path = target
        job.run_image_sha = job.com_sha256
        LOGGER.info("built DOS run image for job %s (%d bytes)", job.id, target.stat().st_size)
        return target


def _running_emulator_pids() -> list[int]:
    try:
        import psutil
    except ImportError:  # pragma: no cover
        return []
    pids: list[int] = []
    for process in psutil.process_iter(["pid", "name"]):
        try:
            if (process.info.get("name") or "").lower() == "emu8086.exe":
                pids.append(int(process.info["pid"]))
        except (psutil.NoSuchProcess, psutil.AccessDenied):
            continue
    return pids


def _kill_process_tree(pid: int) -> bool:
    try:
        import psutil
    except ImportError:  # pragma: no cover
        return False
    try:
        process = psutil.Process(pid)
        children = process.children(recursive=True)
        for child in children:
            try:
                child.kill()
            except psutil.NoSuchProcess:
                pass
        process.kill()
        return True
    except (psutil.NoSuchProcess, psutil.AccessDenied):
        return False


def _read_log(path: Path | None, limit: int = 400_000) -> str:
    if path is None or not path.is_file():
        return ""
    try:
        with path.open("rb") as handle:
            data = handle.read(limit)
    except OSError:
        return ""
    return data.decode("cp1252", errors="replace")


def _normalize_path(value: str) -> str:
    return value.replace("/", "\\").strip().strip('"').lower()


def _find_source_section(log_text: str, source_path: str) -> str | None:
    """Return the log block whose SOURCE header matches this job's .asm file."""
    target = _normalize_path(source_path)
    for section in re.split(r"(?m)^SOURCE:\s*", log_text):
        lines = section.splitlines()
        first_line = lines[0] if lines else ""
        if _normalize_path(first_line) == target:
            return section
    return None


def _parse_log(
    log_text: str, source_path: str, *, fallback: bool = True
) -> tuple[list[Diagnostic], str]:
    diagnostics: list[Diagnostic] = []
    section = _find_source_section(log_text, source_path)
    if section is not None:
        chosen = section
    elif fallback:
        chosen = log_text
    else:
        return diagnostics, ""

    for line in chosen.splitlines():
        match = ERROR_LINE.match(line)
        if not match:
            continue
        severity = "error" if match.group(1).upper() == "ERROR" else "warning"
        line_number = int(match.group(2)) if match.group(2) else None
        message = match.group(3).strip()
        if message:
            diagnostics.append(
                Diagnostic(
                    severity=severity,  # type: ignore[arg-type]
                    line=line_number,
                    message=message,
                )
            )
    return diagnostics, chosen
