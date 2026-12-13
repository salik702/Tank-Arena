from __future__ import annotations

import pytest

from app.workspace import Workspace


@pytest.fixture()
def workspace(settings) -> Workspace:
    return Workspace(settings)


def test_workspace_seeds_editable_copy(workspace: Workspace, settings) -> None:
    files = workspace.list_public()
    ids = {item["id"] for item in files}
    assert {
        "ascii_tank_game.asm",
        "ascii_tank_game_text_legacy.asm",
        "README.md",
        "PROJECT_AUDIT.md",
    } <= ids

    game = workspace.read_public("ascii_tank_game.asm")
    assert "#make_COM#" in game["content"]
    assert "ORG 100h" in game["content"]
    assert (settings.workspace_dir / "ascii_tank_game.asm").is_file()


def test_workspace_save_and_reset(workspace: Workspace, settings) -> None:
    data = workspace.save(
        "ascii_tank_game.asm", "; edited\nMOV AX, 4C00h\n", settings.max_source_bytes
    )
    assert data["content"].startswith("; edited")
    saved = (settings.workspace_dir / "ascii_tank_game.asm").read_bytes()
    assert b"; edited" in saved

    restored = workspace.reset("ascii_tank_game.asm")
    assert restored["content"] == workspace.read_public("ascii_tank_game.asm")["content"]
    assert "#make_COM#" in restored["content"]


def test_read_only_and_unknown_files(workspace: Workspace, settings) -> None:
    with pytest.raises(PermissionError):
        workspace.save("README.md", "no", settings.max_source_bytes)
    with pytest.raises(PermissionError):
        workspace.reset("README.md")

    with pytest.raises(KeyError):
        workspace.read_public("../README.md")
    with pytest.raises(KeyError):
        workspace.read_public("does-not-exist.asm")


def test_source_limits_and_encoding(workspace: Workspace, settings) -> None:
    with pytest.raises(ValueError, match="larger than"):
        workspace.save("ascii_tank_game.asm", ";" * (settings.max_source_bytes + 1), settings.max_source_bytes)
    with pytest.raises(ValueError, match="CP1252"):
        workspace.save("ascii_tank_game.asm", "MOV AX, 4C00h ; \u2192\n", settings.max_source_bytes)
    with pytest.raises(ValueError, match="NUL"):
        workspace.save("ascii_tank_game.asm", "MOV AX, 4C00h\x00\n", settings.max_source_bytes)


def test_saved_source_always_ends_with_newline(workspace: Workspace, settings) -> None:
    data = workspace.save("ascii_tank_game.asm", "MOV AX, 4C00h", settings.max_source_bytes)
    assert data["content"].endswith("\n")
