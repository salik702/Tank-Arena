from __future__ import annotations

from pathlib import Path

from app.dos_image import (
    Fat12Image,
    build_run_image,
    parse_83_name,
)


def test_parse_83_name() -> None:
    assert parse_83_name("game.com") == ("GAME    ", "COM")
    assert parse_83_name("AUTOEXEC.BAT") == ("AUTOEXEC", "BAT")
    assert parse_83_name("README") == ("README  ", "   ")


def test_fat12_write_read_delete_roundtrip(dos_image_path: Path, tmp_path: Path) -> None:
    image_path = tmp_path / "floppy.img"
    image_path.write_bytes(dos_image_path.read_bytes())
    image = Fat12Image(image_path)

    payload = bytes(range(256)) * 40  # 10 KiB, multiple clusters
    before = image.free_clusters()
    image.write_file("GAME.COM", payload)
    image.save()
    image = Fat12Image(image_path)

    assert image.read_file("GAME.COM") == payload
    assert image.free_clusters() < before

    # Replacing a file releases the old chain before allocating a new one.
    replacement = b"x" * 700
    image.write_file("GAME.COM", replacement)
    image.save()
    image = Fat12Image(image_path)
    assert image.read_file("GAME.COM") == replacement
    assert image.free_clusters() >= before - 2

    assert image.delete("GAME.COM") is True
    assert image.delete("GAME.COM") is False
    image.save()
    assert Fat12Image(image_path).free_clusters() == before


def test_run_image_contains_verified_program(dos_image_path: Path, tmp_path: Path) -> None:
    com = b"\xB8\x00\x4C\xCD\x21"  # mov ax, 4c00h; int 21h
    output = tmp_path / "run" / "GAME.img"
    build_run_image(dos_image_path, com, output)

    assert output.is_file()
    assert output.stat().st_size == dos_image_path.stat().st_size

    image = Fat12Image(output)
    assert image.read_file("GAME.COM") == com
    autoexec = image.read_file("AUTOEXEC.BAT").decode("cp437")
    assert "GAME.COM" in autoexec

    names = {name for name, _, _, _ in image.list_files()}
    assert "KERNEL.SYS" in names
    assert "COMMAND.COM" in names
    assert "AUTOEXEC.BAT" in names


def test_run_image_concurrent_builds_do_not_collide(
    dos_image_path: Path, tmp_path: Path
) -> None:
    """Regression: two overlapping dos-image requests used to share one .tmp
    file, and the loser crashed with FileNotFoundError after the winner's
    atomic replace."""
    from concurrent.futures import ThreadPoolExecutor

    com = b"\xB8\x00\x4C\xCD\x21"
    output = tmp_path / "run" / "GAME.img"

    with ThreadPoolExecutor(max_workers=4) as pool:
        futures = [
            pool.submit(build_run_image, dos_image_path, com, output) for _ in range(4)
        ]
        results = [future.result() for future in futures]

    assert all(result == output for result in results)
    assert Fat12Image(output).read_file("GAME.COM") == com
    leftovers = [path.name for path in output.parent.iterdir() if path.suffix == ".tmp"]
    assert leftovers == []


def test_run_image_rejects_empty_and_exe(dos_image_path: Path, tmp_path: Path) -> None:
    output = tmp_path / "out.img"
    try:
        build_run_image(dos_image_path, b"", output)
    except ValueError as exc:
        assert "empty" in str(exc)
    else:  # pragma: no cover
        raise AssertionError("empty COM should be rejected")

    try:
        build_run_image(dos_image_path, b"MZ" + b"\x00" * 100, output)
    except ValueError as exc:
        assert "MZ" in str(exc)
    else:  # pragma: no cover
        raise AssertionError("MZ image should be rejected")


def test_missing_base_image_is_reported(tmp_path: Path) -> None:
    try:
        build_run_image(tmp_path / "absent.img", b"\xC3", tmp_path / "out.img")
    except FileNotFoundError as exc:
        assert "build_dos_image.py" in str(exc)
    else:  # pragma: no cover
        raise AssertionError("missing base image should raise")
