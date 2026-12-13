"""Download and prepare the FreeDOS 7.22 boot floppy used by v86.

The web IDE does not redistribute FreeDOS.  This setup step downloads the
public 720 KiB FreeDOS 7.22 boot image from copy.sh (the v86 image archive),
validates it, frees space for programs, and writes a local base image.  Every
successful compile is then injected as GAME.COM by the backend.

Usage:
    python scripts/build_dos_image.py --download
    python scripts/build_dos_image.py --source C:\\images\\freedos722.img
    python scripts/build_dos_image.py --download --force
"""
from __future__ import annotations

import argparse
import hashlib
import shutil
import sys
import tempfile
import urllib.request
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BACKEND_DIR))

from app.dos_image import Fat12Image  # noqa: E402

DEFAULT_URL = "https://i.copy.sh/freedos722.img"
DEFAULT_OUTPUT = BACKEND_DIR / "dos" / "freedos-base.img"
UNUSED_FILES = ("VIM.EXE", "NASM.EXE", "DEBUG.COM", "GAME.COM")
BASE_AUTOEXEC = (
    "@echo off\r\n"
    "set PATH=A:\\FDOS;A:\\\r\n"
    "echo Tank Arena 8086 web IDE - FreeDOS base image.\r\n"
    "echo The backend injects GAME.COM and AUTOEXEC.BAT for each build.\r\n"
)


def download(url: str, destination: Path) -> None:
    destination.parent.mkdir(parents=True, exist_ok=True)
    print(f"Downloading {url}")
    request = urllib.request.Request(
        url,
        headers={"User-Agent": "TankArena-WebIDE/1.0 (+local setup)"},
    )
    with urllib.request.urlopen(request, timeout=120) as response:
        total = int(response.headers.get("Content-Length") or 0)
        downloaded = 0
        with destination.open("wb") as handle:
            while True:
                chunk = response.read(1024 * 128)
                if not chunk:
                    break
                handle.write(chunk)
                downloaded += len(chunk)
                if total:
                    percent = downloaded * 100 / total
                    print(f"\r  {percent:5.1f}%  {downloaded:,}/{total:,} bytes", end="")
        print()
    print(f"Downloaded {downloaded:,} bytes")


def validate_source(path: Path) -> Fat12Image:
    if not path.is_file():
        raise SystemExit(f"Source image not found: {path}")
    image = Fat12Image(path)
    names = {name for name, _, _, _ in image.list_files()}
    missing = {"KERNEL.SYS", "COMMAND.COM"} - names
    if missing:
        raise SystemExit(
            f"{path} is not a bootable FreeDOS floppy (missing {', '.join(sorted(missing))})."
        )
    if image.data[3:11].strip(b"\x00 ") != b"FreeDOS":
        raise SystemExit("The image does not identify itself as FreeDOS (OEM field).")
    return image


def build(source: Path, output: Path) -> None:
    with tempfile.TemporaryDirectory(prefix="tankarena-dos-") as temp:
        working = Path(temp) / "base.img"
        shutil.copyfile(source, working)
        image = Fat12Image(working)
        before = image.free_clusters()
        for name in UNUSED_FILES:
            image.delete(name)
        image.write_file("AUTOEXEC.BAT", BASE_AUTOEXEC.encode("cp437"))
        free = image.free_clusters()
        if free < 96:
            raise SystemExit(
                f"Only {free} clusters remain after preparing the image; need at least 96."
            )
        image.save()
        output.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(working, output)

    digest = hashlib.sha256(output.read_bytes()).hexdigest()
    print()
    print("FreeDOS base image ready")
    print(f"  path:          {output}")
    print(f"  size:          {output.stat().st_size:,} bytes")
    print(f"  free clusters: {free} ({free * image.bpb.cluster_bytes:,} bytes)")
    print(f"  sha256:        {digest}")
    print("  guest:         FreeDOS 7.22, floppy boot, KERNEL.SYS + COMMAND.COM")
    print()
    print("Note: FreeDOS is distributed under the GNU GPL. This script downloads")
    print("the public image at setup time; the repository does not redistribute it.")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--download", action="store_true", help="download the FreeDOS image")
    parser.add_argument("--url", default=DEFAULT_URL, help="download URL")
    parser.add_argument("--source", type=Path, help="existing freedos722.img to use")
    parser.add_argument("--output", type=Path, default=DEFAULT_OUTPUT, help="base image output")
    parser.add_argument("--force", action="store_true", help="overwrite an existing base image")
    args = parser.parse_args()

    if args.output.is_file() and not args.force:
        print(f"Base image already exists: {args.output}")
        print("Use --force to rebuild it.")
        return

    if args.source:
        source = args.source
        temporary = None
    elif args.download:
        temporary = tempfile.TemporaryDirectory(prefix="tankarena-freedos-")
        source = Path(temporary.name) / "freedos722.img"
        download(args.url, source)
    else:
        parser.error("provide --source <freedos722.img> or --download")

    try:
        validate_source(source)
        build(source, args.output)
    finally:
        if temporary is not None:
            temporary.cleanup()


if __name__ == "__main__":
    main()
