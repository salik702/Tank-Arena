"""Configuration and EMU8086 detection for the Tank Arena web IDE.

All external paths are configurable through environment variables or a local
``.env`` file.  Nothing in this module accepts paths from HTTP requests.
"""
from __future__ import annotations

import os
import re
import sys
import tempfile
from dataclasses import dataclass, field
from functools import lru_cache
from pathlib import Path

try:  # Optional convenience; environment variables always win.
    from dotenv import load_dotenv

    load_dotenv(Path(__file__).resolve().parents[1] / ".env")
except ImportError:  # pragma: no cover - dotenv is a declared dependency
    pass

BACKEND_DIR = Path(__file__).resolve().parents[1]
WEB_IDE_DIR = BACKEND_DIR.parent
REPO_ROOT = WEB_IDE_DIR.parent


def _env_path(name: str) -> Path | None:
    value = os.environ.get(name, "").strip().strip('"')
    return Path(value).expanduser() if value else None


def _env_int(name: str, default: int) -> int:
    raw = os.environ.get(name, "").strip()
    if not raw:
        return default
    try:
        return int(raw)
    except ValueError as exc:
        raise RuntimeError(f"{name} must be an integer, got {raw!r}") from exc


def _env_float(name: str, default: float) -> float:
    raw = os.environ.get(name, "").strip()
    if not raw:
        return default
    try:
        return float(raw)
    except ValueError as exc:
        raise RuntimeError(f"{name} must be a number, got {raw!r}") from exc


def _env_origins() -> tuple[str, ...]:
    raw = os.environ.get(
        "WEB_IDE_ALLOWED_ORIGINS",
        "http://localhost:3000,http://127.0.0.1:3000",
    )
    return tuple(origin.strip() for origin in raw.split(",") if origin.strip())


@dataclass(frozen=True)
class Settings:
    repo_root: Path
    web_ide_dir: Path
    backend_dir: Path
    workspace_dir: Path
    work_dir: Path
    jobs_dir: Path
    log_file: Path
    dos_base_image: Path
    compile_timeout_seconds: float
    max_source_bytes: int
    allowed_origins: tuple[str, ...]
    host: str
    port: int
    requested_emu8086_exe: Path | None
    requested_emu8086_dir: Path | None
    requested_emu8086_output_dir: Path | None


@dataclass
class AssemblerInfo:
    detected: bool = False
    executable: Path | None = None
    install_dir: Path | None = None
    output_dir: Path | None = None
    version: str | None = None
    detected_by: str | None = None
    output_dir_ready: bool = False
    errors: list[str] = field(default_factory=list)

    @property
    def display_version(self) -> str:
        return self.version or "unknown"

    def as_public_dict(self) -> dict:
        return {
            "detected": self.detected,
            "executable": str(self.executable) if self.executable else None,
            "install_dir": str(self.install_dir) if self.install_dir else None,
            "output_dir": str(self.output_dir) if self.output_dir else None,
            "output_dir_ready": self.output_dir_ready,
            "version": self.display_version,
            "detected_by": self.detected_by,
            "errors": list(self.errors),
        }


@dataclass(frozen=True)
class DosImageInfo:
    path: Path
    ready: bool
    size: int | None = None
    error: str | None = None

    def as_public_dict(self) -> dict:
        return {
            "ready": self.ready,
            "path": str(self.path),
            "size": self.size,
            "error": self.error,
            "setup_hint": (
                "Run: python backend/scripts/build_dos_image.py --download"
            ),
        }


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    workspace_dir = _env_path("WEB_IDE_WORKSPACE") or (WEB_IDE_DIR / "workspace")
    work_dir = _env_path("WEB_IDE_WORK_DIR") or (WEB_IDE_DIR / ".work")
    # EMU8086's legacy command-line parser does not reliably accept a batch
    # folder containing spaces (for example "Coal Project"). Keep job folders
    # in the system temp directory, which is also a cleaner isolation boundary.
    default_jobs = Path(tempfile.gettempdir()) / "tankarena-8086" / "jobs"
    jobs_dir = _env_path("WEB_IDE_JOBS_DIR") or default_jobs
    dos_base_image = _env_path("DOS_BASE_IMAGE") or (
        BACKEND_DIR / "dos" / "freedos-base.img"
    )
    return Settings(
        repo_root=REPO_ROOT,
        web_ide_dir=WEB_IDE_DIR,
        backend_dir=BACKEND_DIR,
        workspace_dir=workspace_dir,
        work_dir=work_dir,
        jobs_dir=jobs_dir,
        log_file=work_dir / "backend.log",
        dos_base_image=dos_base_image,
        compile_timeout_seconds=_env_float("EMU8086_TIMEOUT_SECONDS", 600.0),
        max_source_bytes=_env_int("WEB_IDE_MAX_SOURCE_BYTES", 512 * 1024),
        allowed_origins=_env_origins(),
        host=os.environ.get("WEB_IDE_HOST", "127.0.0.1"),
        port=_env_int("WEB_IDE_PORT", 8000),
        requested_emu8086_exe=_env_path("EMU8086_EXE"),
        requested_emu8086_dir=_env_path("EMU8086_DIR"),
        requested_emu8086_output_dir=_env_path("EMU8086_OUTPUT_DIR"),
    )


def _read_version(install_dir: Path) -> str | None:
    version_file = install_dir / "version.txt"
    try:
        text = version_file.read_text(encoding="latin-1", errors="replace")
    except OSError:
        return None
    match = re.search(r"(?im)^\s*Version\s+([0-9][0-9.]*)\s*$", text)
    return match.group(1) if match else None


def _test_directory_writable(directory: Path) -> tuple[bool, str | None]:
    try:
        directory.mkdir(parents=True, exist_ok=True)
        with tempfile.NamedTemporaryFile(
            prefix=".webide-write-", dir=directory, delete=True
        ):
            pass
        return True, None
    except OSError as exc:
        return False, f"{directory} is not writable: {exc}"


def _registry_install_dirs() -> list[Path]:
    if sys.platform != "win32":
        return []
    paths: list[Path] = []
    try:
        import winreg
    except ImportError:  # pragma: no cover - Windows only
        return paths
    keys = [
        (winreg.HKEY_LOCAL_MACHINE, r"SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall"),
        (
            winreg.HKEY_LOCAL_MACHINE,
            r"SOFTWARE\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall",
        ),
        (winreg.HKEY_CURRENT_USER, r"SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall"),
    ]
    for hive, subkey in keys:
        try:
            root = winreg.OpenKey(hive, subkey)
        except OSError:
            continue
        with root:
            index = 0
            while True:
                try:
                    name = winreg.EnumKey(root, index)
                except OSError:
                    break
                index += 1
                try:
                    with winreg.OpenKey(root, name) as entry:
                        display = str(
                            winreg.QueryValueEx(entry, "DisplayName")[0]
                        )
                        if "emu8086" not in display.lower():
                            continue
                        location = str(
                            winreg.QueryValueEx(entry, "InstallLocation")[0]
                        ).strip()
                        if location:
                            paths.append(Path(location))
                except OSError:
                    continue
    return paths


def _candidate_install_dirs(settings: Settings) -> list[tuple[Path, str]]:
    if settings.requested_emu8086_exe:
        return [(settings.requested_emu8086_exe.parent, "EMU8086_EXE")]
    if settings.requested_emu8086_dir:
        return [(settings.requested_emu8086_dir, "EMU8086_DIR")]

    candidates: list[tuple[Path, str]] = []
    for directory in _registry_install_dirs():
        candidates.append((directory, "registry"))
    for directory in (
        Path("C:/emu8086"),
        Path("C:/EMU8086"),
        Path("D:/emu8086"),
    ):
        candidates.append((directory, "common path"))

    seen: set[str] = set()
    unique: list[tuple[Path, str]] = []
    for directory, source in candidates:
        key = str(directory.resolve() if directory.exists() else directory).lower()
        if key in seen:
            continue
        seen.add(key)
        unique.append((directory, source))
    return unique


def detect_assembler(settings: Settings | None = None) -> AssemblerInfo:
    """Locate EMU8086 and verify its batch output directory."""
    settings = settings or get_settings()
    info = AssemblerInfo()

    if settings.requested_emu8086_exe:
        exe = settings.requested_emu8086_exe
        if exe.name.lower() != "emu8086.exe":
            info.errors.append(
                "EMU8086_EXE must point to emu8086.exe (the configured assembler)."
            )
            return info
        if not exe.is_file():
            info.errors.append(f"EMU8086_EXE does not exist: {exe}")
            return info
        info.executable = exe
        info.install_dir = exe.parent
        info.detected = True
        info.detected_by = "EMU8086_EXE"
    else:
        for directory, source in _candidate_install_dirs(settings):
            exe = directory / "emu8086.exe"
            if exe.is_file():
                info.executable = exe
                info.install_dir = directory
                info.detected = True
                info.detected_by = source
                break
        if not info.detected:
            info.errors.append(
                "EMU8086 was not found. Install it, or set EMU8086_DIR/EMU8086_EXE "
                "in backend/.env."
            )
            return info

    assert info.install_dir is not None
    info.version = _read_version(info.install_dir)

    output_dir = settings.requested_emu8086_output_dir or (
        info.install_dir / "MyBuild"
    )
    info.output_dir = output_dir
    ready, error = _test_directory_writable(output_dir)
    info.output_dir_ready = ready
    if error:
        info.errors.append(
            f"EMU8086 output directory is not usable: {error}. "
            "Set EMU8086_OUTPUT_DIR to a writable folder (EMU8086's build folder)."
        )
    return info


def dos_image_info(settings: Settings | None = None) -> DosImageInfo:
    settings = settings or get_settings()
    path = settings.dos_base_image
    if not path.is_file():
        return DosImageInfo(
            path=path,
            ready=False,
            error="FreeDOS base floppy image not found.",
        )
    size = path.stat().st_size
    try:
        with path.open("rb") as handle:
            header = handle.read(512)
    except OSError as exc:
        return DosImageInfo(path=path, ready=False, error=str(exc))
    if len(header) < 512 or header[510:512] != b"\x55\xaa":
        return DosImageInfo(
            path=path,
            ready=False,
            size=size,
            error="File is not a bootable DOS floppy image (missing 0x55AA signature).",
        )
    if header[3:11].strip(b"\x00 ") != b"FreeDOS":
        return DosImageInfo(
            path=path,
            ready=False,
            size=size,
            error=(
                "Image does not look like a FreeDOS boot floppy. "
                "Set DOS_BASE_IMAGE to a bootable FAT12 FreeDOS image."
            ),
        )
    if payload := header[54:62]:
        if b"FAT12" not in payload:
            return DosImageInfo(
                path=path,
                ready=False,
                size=size,
                error="DOS image must use FAT12.",
            )
    return DosImageInfo(path=path, ready=True, size=size)


def ensure_runtime_dirs(settings: Settings | None = None) -> None:
    settings = settings or get_settings()
    for directory in (
        settings.workspace_dir,
        settings.work_dir,
        settings.jobs_dir,
        settings.log_file.parent,
    ):
        directory.mkdir(parents=True, exist_ok=True)
