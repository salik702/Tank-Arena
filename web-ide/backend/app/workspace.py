"""Allow-listed project workspace.

The browser never supplies filesystem paths.  It selects one of four fixed
file ids.  Only ``ascii_tank_game.asm`` is editable, and edits are written to
``web-ide/workspace`` so the original game in ``tank-game/`` stays untouched.
"""
from __future__ import annotations

import hashlib
import os
import tempfile
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path

from .config import Settings


@dataclass(frozen=True)
class FileSpec:
    id: str
    name: str
    group: str
    language: str
    editable: bool
    source: Path


class Workspace:
    def __init__(self, settings: Settings):
        self.settings = settings
        self.root = settings.workspace_dir
        self.root.mkdir(parents=True, exist_ok=True)
        self._specs = self._build_specs()
        self._seed()

    def _build_specs(self) -> dict[str, FileSpec]:
        repo = self.settings.repo_root
        game_source = repo / "tank-game" / "ascii_tank_game.asm"
        legacy = repo / "tank-game" / "ascii_tank_game_text_legacy.asm"
        specs = [
            FileSpec(
                id="ascii_tank_game.asm",
                name="ascii_tank_game.asm",
                group="game",
                language="asm8086",
                editable=True,
                source=game_source,
            ),
            FileSpec(
                id="ascii_tank_game_text_legacy.asm",
                name="ascii_tank_game_text_legacy.asm",
                group="reference",
                language="asm8086",
                editable=False,
                source=legacy,
            ),
            FileSpec(
                id="README.md",
                name="README.md",
                group="docs",
                language="markdown",
                editable=False,
                source=repo / "README.md",
            ),
            FileSpec(
                id="PROJECT_AUDIT.md",
                name="PROJECT_AUDIT.md",
                group="docs",
                language="markdown",
                editable=False,
                source=repo / "PROJECT_AUDIT.md",
            ),
        ]
        return {spec.id: spec for spec in specs}

    def _seed(self) -> None:
        spec = self._specs["ascii_tank_game.asm"]
        target = self.root / spec.id
        if not target.exists() and spec.source.is_file():
            target.write_bytes(spec.source.read_bytes())

    def specs(self) -> list[FileSpec]:
        return list(self._specs.values())

    def spec(self, file_id: str) -> FileSpec:
        try:
            return self._specs[file_id]
        except KeyError as exc:
            raise KeyError(f"unknown workspace file: {file_id}") from exc

    def path_for(self, file_id: str) -> Path:
        spec = self.spec(file_id)
        if spec.id != Path(spec.id).name or "/" in spec.id or "\\" in spec.id:
            raise KeyError("invalid workspace file id")
        return self.root / spec.id

    def _bytes(self, file_id: str) -> bytes:
        spec = self.spec(file_id)
        if spec.editable:
            path = self.path_for(file_id)
        else:
            path = spec.source
        if not path.is_file():
            raise FileNotFoundError(f"workspace file is missing: {spec.id}")
        return path.read_bytes()

    @staticmethod
    def _decode(data: bytes) -> str:
        try:
            return data.decode("utf-8-sig")
        except UnicodeDecodeError:
            return data.decode("cp1252", errors="replace")

    def list_public(self) -> list[dict]:
        result = []
        for spec in self.specs():
            try:
                data = self._bytes(spec.id)
                size = len(data)
                modified = datetime.fromtimestamp(
                    (self.path_for(spec.id) if spec.editable else spec.source).stat().st_mtime,
                    tz=timezone.utc,
                ).isoformat()
            except OSError:
                size = 0
                modified = None
            result.append(
                {
                    "id": spec.id,
                    "name": spec.name,
                    "group": spec.group,
                    "language": spec.language,
                    "editable": spec.editable,
                    "size": size,
                    "modified_at": modified,
                }
            )
        return result

    def read_public(self, file_id: str) -> dict:
        spec = self.spec(file_id)
        data = self._bytes(file_id)
        path = self.path_for(file_id) if spec.editable else spec.source
        modified = datetime.fromtimestamp(
            path.stat().st_mtime, tz=timezone.utc
        ).isoformat()
        return {
            "id": spec.id,
            "name": spec.name,
            "group": spec.group,
            "language": spec.language,
            "editable": spec.editable,
            "content": self._decode(data),
            "size": len(data),
            "revision": hashlib.sha256(data).hexdigest(),
            "modified_at": modified,
        }

    def save(self, file_id: str, content: str, max_bytes: int) -> dict:
        spec = self.spec(file_id)
        if not spec.editable:
            raise PermissionError(f"{spec.name} is read-only in the web IDE")
        if "\x00" in content:
            raise ValueError("source contains a NUL byte")
        encoded = content.encode("utf-8")
        if len(encoded) > max_bytes:
            raise ValueError(f"file is larger than the {max_bytes} byte limit")
        try:
            content.encode("cp1252")
        except UnicodeEncodeError as exc:
            raise ValueError(
                "EMU8086 reads ANSI/CP1252 source text; remove unsupported characters "
                f"near {content[max(0, exc.start - 20): exc.start + 20]!r}"
            ) from exc
        if not content.endswith("\n"):
            content += "\n"
            encoded = content.encode("utf-8")
        target = self.path_for(file_id)
        fd, temporary_name = tempfile.mkstemp(
            prefix=f".{spec.id}.", dir=self.root, suffix=".tmp"
        )
        try:
            with os.fdopen(fd, "wb") as handle:
                handle.write(encoded)
                handle.flush()
                os.fsync(handle.fileno())
            os.replace(temporary_name, target)
        finally:
            Path(temporary_name).unlink(missing_ok=True)
        return self.read_public(file_id)

    def reset(self, file_id: str) -> dict:
        spec = self.spec(file_id)
        if not spec.editable:
            raise PermissionError(f"{spec.name} is read-only in the web IDE")
        if not spec.source.is_file():
            raise FileNotFoundError(f"original source is missing: {spec.source}")
        target = self.path_for(file_id)
        target.write_bytes(spec.source.read_bytes())
        return self.read_public(file_id)
