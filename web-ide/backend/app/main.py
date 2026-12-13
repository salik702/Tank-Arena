from __future__ import annotations

import asyncio
import logging
import os
import time
from collections import deque
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.trustedhost import TrustedHostMiddleware
from fastapi.responses import FileResponse, JSONResponse

from .assembler import (
    CompileManager,
    DosImageMissing,
    JobNotFound,
    JobNotRunnable,
)
from .config import (
    Settings,
    detect_assembler,
    dos_image_info,
    ensure_runtime_dirs,
    get_settings,
)
from .models import CompileRequest, SaveFileRequest
from .workspace import Workspace

VERSION = "1.0.0"
LOGGER = logging.getLogger("tankarena.api")


class RingBufferHandler(logging.Handler):
    def __init__(self, capacity: int = 600):
        super().__init__()
        self.buffer: deque[str] = deque(maxlen=capacity)

    def emit(self, record: logging.LogRecord) -> None:
        try:
            self.buffer.append(self.format(record))
        except Exception:  # pragma: no cover
            self.handleError(record)


def _configure_logging(settings: Settings) -> RingBufferHandler:
    ring = RingBufferHandler()
    ring.setFormatter(logging.Formatter("%(asctime)s %(levelname)-7s %(name)s · %(message)s"))
    root = logging.getLogger()
    for handler in list(root.handlers):
        root.removeHandler(handler)
    root.setLevel(logging.INFO)
    console = logging.StreamHandler()
    console.setFormatter(logging.Formatter("%(asctime)s %(levelname)-7s %(name)s · %(message)s"))
    root.addHandler(console)
    file_handler = logging.FileHandler(settings.log_file, encoding="utf-8")
    file_handler.setFormatter(logging.Formatter("%(asctime)s %(levelname)-7s %(name)s · %(message)s"))
    root.addHandler(file_handler)
    root.addHandler(ring)
    return ring


def _error(status: int, code: str, message: str, hint: str | None = None) -> JSONResponse:
    return JSONResponse(
        status_code=status,
        content={"detail": {"code": code, "message": message, "hint": hint}},
    )


def create_app(settings: Settings | None = None) -> FastAPI:
    settings = settings or get_settings()
    ensure_runtime_dirs(settings)
    ring = _configure_logging(settings)

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        app.state.settings = settings
        app.state.ring = ring
        app.state.workspace = Workspace(settings)
        app.state.compiler = CompileManager(settings)
        app.state.assembler = detect_assembler(settings)
        app.state.dos = dos_image_info(settings)
        LOGGER.info("Tank Arena web IDE backend %s starting", VERSION)
        LOGGER.info(
            "EMU8086: %s",
            "detected at " + str(app.state.assembler.executable)
            if app.state.assembler.detected
            else "not detected",
        )
        LOGGER.info("DOS base image: %s", app.state.dos.path)
        LOGGER.info("Workspace: %s", settings.workspace_dir)
        yield
        LOGGER.info("Tank Arena web IDE backend stopping")

    app = FastAPI(
        title="Tank Arena 8086 Web IDE API",
        version=VERSION,
        description=(
            "Local compiler bridge between the Tank Arena Monaco editor and the "
            "installed EMU8086 assembler. The browser executes verified COM "
            "images in v86; EMU8086 remains the assembler."
        ),
        lifespan=lifespan,
    )
    app.add_middleware(
        CORSMiddleware,
        allow_origins=list(settings.allowed_origins),
        allow_methods=["GET", "POST", "PUT", "OPTIONS"],
        allow_headers=["Content-Type", "Accept"],
        max_age=600,
    )
    allowed_hosts = [
        host.strip()
        for host in os.environ.get(
            "WEB_IDE_ALLOWED_HOSTS", "127.0.0.1,localhost,testserver"
        ).split(",")
        if host.strip()
    ]
    app.add_middleware(TrustedHostMiddleware, allowed_hosts=allowed_hosts)

    @app.middleware("http")
    async def guard_request(request: Request, call_next):
        started = time.perf_counter()
        content_length = request.headers.get("content-length")
        if request.method in {"POST", "PUT"} and content_length:
            try:
                if int(content_length) > 2_000_000:
                    return _error(
                        413,
                        "request_too_large",
                        "Request body is larger than the 2 MB API limit.",
                    )
            except ValueError:
                return _error(400, "bad_content_length", "Invalid Content-Length header.")
        response = await call_next(request)
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["Referrer-Policy"] = "no-referrer"
        response.headers["X-Frame-Options"] = "DENY"
        duration_ms = (time.perf_counter() - started) * 1000
        LOGGER.debug(
            "%s %s -> %s (%.1f ms)",
            request.method,
            request.url.path,
            response.status_code,
            duration_ms,
        )
        return response

    @app.exception_handler(JobNotFound)
    async def job_not_found(_: Request, exc: JobNotFound):
        return _error(
            404,
            "job_not_found",
            "That build job is not available in this backend session.",
            "Compile again; jobs are kept in memory for the current backend run.",
        )

    @app.exception_handler(JobNotRunnable)
    async def job_not_runnable(_: Request, exc: JobNotRunnable):
        return _error(
            409,
            "job_not_runnable",
            str(exc),
            "A failed or cancelled build cannot be executed. Compile successfully first.",
        )

    @app.exception_handler(DosImageMissing)
    async def dos_missing(_: Request, exc: DosImageMissing):
        return _error(
            503,
            "dos_image_missing",
            str(exc),
            "Run backend/scripts/build_dos_image.py --download. See EMULATOR_SETUP.md.",
        )

    @app.exception_handler(KeyError)
    async def key_error(_: Request, exc: KeyError):
        return _error(404, "not_found", str(exc).strip("'"))

    @app.exception_handler(PermissionError)
    async def permission_error(_: Request, exc: PermissionError):
        return _error(403, "read_only", str(exc))

    @app.exception_handler(ValueError)
    async def value_error(_: Request, exc: ValueError):
        return _error(400, "invalid_request", str(exc))

    @app.exception_handler(FileNotFoundError)
    async def file_missing(_: Request, exc: FileNotFoundError):
        return _error(
            503,
            "file_missing",
            "A required build artifact is missing on disk.",
            "Compile again. If this persists, re-run "
            "backend/scripts/build_dos_image.py --download.",
        )

    @app.get("/api", tags=["meta"])
    async def api_root():
        return {
            "name": "Tank Arena 8086 Web IDE API",
            "version": VERSION,
            "assembler": "EMU8086 (external, batch /A)",
            "emulator": "v86 (browser-side)",
            "docs": ["/docs", "/api/health"],
        }

    @app.get("/api/health", tags=["meta"])
    async def health():
        assembler = detect_assembler(settings)
        app.state.assembler = assembler
        dos = dos_image_info(settings)
        app.state.dos = dos
        jobs = app.state.compiler.jobs()
        running_jobs = [job for job in jobs if job.status in {"queued", "running"}]
        healthy = assembler.detected and assembler.output_dir_ready and dos.ready
        return {
            "status": "ok" if healthy else "degraded",
            "version": VERSION,
            "time": datetime.now(timezone.utc).isoformat(),
            "assembler": assembler.as_public_dict(),
            "dos": dos.as_public_dict(),
            "workspace": {
                "root": str(settings.workspace_dir),
                "files": app.state.workspace.list_public(),
            },
            "jobs": {
                "active": len(running_jobs),
                "recent": [
                    {
                        "id": job.id,
                        "status": job.status,
                        "source_name": job.source_name,
                        "queued_at": job.queued_at.isoformat(),
                        "com_size": job.com_size,
                        "runnable": job.runnable,
                    }
                    for job in jobs[:8]
                ],
            },
            "limits": {
                "max_source_bytes": settings.max_source_bytes,
                "compile_timeout_seconds": settings.compile_timeout_seconds,
            },
            "emulator": {
                "engine": "v86",
                "guest": "FreeDOS 7.22 (720K floppy)",
                "boot_order": "FLOPPY_HARD_DISK_CD",
                "display": "VGA Mode 13h (320x200x8) via BIOS",
                "assets": [
                    "/v86/libv86.js",
                    "/v86/v86.wasm",
                    "/v86/seabios.bin",
                    "/v86/vgabios.bin",
                ],
            },
            "security": {
                "bind_host": settings.host,
                "localhost_only": settings.host in {"127.0.0.1", "::1", "localhost"},
                "allowed_origins": list(settings.allowed_origins),
                "arbitrary_paths_accepted": False,
            },
        }

    @app.post("/api/assembler/redetect", tags=["meta"])
    async def redetect():
        assembler = detect_assembler(settings)
        app.state.assembler = assembler
        dos = dos_image_info(settings)
        app.state.dos = dos
        return {"assembler": assembler.as_public_dict(), "dos": dos.as_public_dict()}

    @app.get("/api/logs", tags=["meta"])
    async def recent_logs(lines: int = 160):
        lines = max(10, min(lines, 600))
        return {"lines": list(ring.buffer)[-lines:]}

    @app.post("/api/compile", tags=["compiler"])
    async def compile_source(payload: CompileRequest):
        job = await app.state.compiler.compile(payload.source, payload.source_name)
        return job.to_public()

    @app.get("/api/jobs/{job_id}", tags=["compiler"])
    async def job_status(job_id: str):
        return app.state.compiler.get(job_id).to_public()

    @app.get("/api/jobs", tags=["compiler"])
    async def job_list():
        return {
            "jobs": [job.to_public() for job in app.state.compiler.jobs()],
        }

    @app.post("/api/jobs/{job_id}/cancel", tags=["compiler"])
    async def cancel_job(job_id: str):
        accepted, message = await app.state.compiler.cancel(job_id)
        job = app.state.compiler.get(job_id)
        return {"id": job.id, "status": job.status, "message": message, "accepted": accepted}

    @app.get("/api/jobs/{job_id}/program.com", tags=["artifacts"])
    async def download_program(job_id: str):
        job = app.state.compiler.get(job_id)
        if not job.runnable:
            raise JobNotRunnable(
                f"job {job_id} has no verified COM program (status: {job.status})"
            )
        stem = Path(job.source_name).stem or "program"
        return FileResponse(
            job.program_path,
            media_type="application/octet-stream",
            filename=f"{stem}.com",
            headers={"Cache-Control": "no-store"},
        )

    @app.get("/api/jobs/{job_id}/dos-image", tags=["artifacts"])
    async def download_run_image(job_id: str):
        path = await app.state.compiler.build_run_image(job_id)
        return FileResponse(
            path,
            media_type="application/octet-stream",
            headers={
                "Cache-Control": "no-store",
                "X-Content-Type-Options": "nosniff",
            },
        )

    @app.get("/api/jobs/{job_id}/listing", tags=["artifacts"])
    async def download_listing(job_id: str):
        job = app.state.compiler.get(job_id)
        path = job.directory / "program.list"
        if not path.is_file():
            return _error(404, "listing_missing", "No assembler listing was saved for this job.")
        return FileResponse(
            path,
            media_type="text/plain; charset=utf-8",
            filename=f"{job.stem}.list",
            headers={"Cache-Control": "no-store"},
        )

    @app.get("/api/workspace", tags=["workspace"])
    async def list_workspace():
        return {"files": app.state.workspace.list_public()}

    @app.get("/api/workspace/files/{file_id}", tags=["workspace"])
    async def read_workspace_file(file_id: str):
        return app.state.workspace.read_public(file_id)

    @app.put("/api/workspace/files/{file_id}", tags=["workspace"])
    async def save_workspace_file(file_id: str, payload: SaveFileRequest):
        saved = await asyncio.to_thread(
            app.state.workspace.save,
            file_id,
            payload.content,
            settings.max_source_bytes,
        )
        LOGGER.info("saved workspace file %s (%d bytes)", file_id, saved["size"])
        return saved

    @app.post("/api/workspace/files/{file_id}/reset", tags=["workspace"])
    async def reset_workspace_file(file_id: str):
        restored = await asyncio.to_thread(app.state.workspace.reset, file_id)
        LOGGER.info("restored workspace file %s from the original", file_id)
        return restored

    return app


app = create_app()
