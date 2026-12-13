from __future__ import annotations

import sys
from dataclasses import replace
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

BACKEND_DIR = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BACKEND_DIR))

from app.config import get_settings  # noqa: E402
from app.main import create_app  # noqa: E402

REAL_DOS_IMAGE = BACKEND_DIR / "dos" / "freedos-base.img"


@pytest.fixture()
def settings(tmp_path: Path):
    base = get_settings()
    dos = REAL_DOS_IMAGE if REAL_DOS_IMAGE.is_file() else tmp_path / "missing.img"
    return replace(
        base,
        workspace_dir=tmp_path / "workspace",
        work_dir=tmp_path / "work",
        jobs_dir=tmp_path / "jobs",
        log_file=tmp_path / "backend.log",
        dos_base_image=dos,
        compile_timeout_seconds=180.0,
    )


@pytest.fixture()
def client(settings):
    with TestClient(create_app(settings)) as test_client:
        yield test_client


@pytest.fixture()
def dos_image_path() -> Path:
    if not REAL_DOS_IMAGE.is_file():
        pytest.skip("FreeDOS base image not prepared")
    return REAL_DOS_IMAGE
