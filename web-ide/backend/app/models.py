from __future__ import annotations

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field


class Diagnostic(BaseModel):
    severity: Literal["error", "warning"]
    line: int | None = None
    message: str
    source: str = "emu8086"


class JobResponse(BaseModel):
    id: str
    status: Literal["queued", "running", "success", "error", "timeout", "cancelled"]
    source_name: str
    source_sha256: str
    line_count: int
    queued_at: datetime
    started_at: datetime | None = None
    finished_at: datetime | None = None
    duration_ms: int | None = None
    exit_code: int | None = None
    assembler: str | None = None
    com_size: int | None = None
    com_sha256: str | None = None
    runnable: bool = False
    diagnostics: list[Diagnostic] = Field(default_factory=list)
    output: str = ""
    error: str | None = None
    hint: str | None = None


class CompileRequest(BaseModel):
    source: str = Field(min_length=1, max_length=1_000_000)
    source_name: str = Field(
        default="ascii_tank_game.asm",
        min_length=1,
        max_length=64,
        pattern=r"^[A-Za-z0-9_.-]+$",
    )


class SaveFileRequest(BaseModel):
    content: str = Field(max_length=1_000_000)


class CancelResponse(BaseModel):
    id: str
    status: str
    message: str


class ApiErrorBody(BaseModel):
    code: str
    message: str
    hint: str | None = None
