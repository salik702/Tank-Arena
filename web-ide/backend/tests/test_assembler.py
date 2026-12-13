from __future__ import annotations

from app.assembler import SUCCESS_LINE, _find_source_section, _parse_log


def test_parse_log_filters_to_source_and_extracts_diagnostics() -> None:
    log = (
        "===============\n"
        "SOURCE: C:\\Temp\\first\\BT000001.ASM\n"
        "ERROR: (1) unrelated\n"
        "===============\n"
        "SOURCE: C:\\Temp\\job\\BTABCDEF.ASM\n"
        "STATUS: Assembled in 4 passes.\n"
        "ERROR: (3) wrong parameters: MOV  AX, BADREG\n"
        "WARNING: (4) maybe\n"
        "STATUS: \"BTABCDEF.com_\" is assembled successfully into 4,356 bytes.\n"
        "===============\n"
    )
    diagnostics, section = _parse_log(log, r"C:\Temp\job\BTABCDEF.ASM")
    assert [item.line for item in diagnostics] == [3, 4]
    assert [item.severity for item in diagnostics] == ["error", "warning"]
    assert "wrong parameters" in diagnostics[0].message
    assert "BTABCDEF.com_" in section
    assert "BT000001" not in section


def test_parse_log_matches_forward_slash_paths() -> None:
    log = (
        "SOURCE: C:/Temp/job/BTABCDEF.ASM\n"
        "ERROR: (9) something failed\n"
    )
    diagnostics, _ = _parse_log(log, r"c:\temp\job\btabcdef.asm")
    assert len(diagnostics) == 1
    assert diagnostics[0].line == 9


def test_parse_log_without_source_header() -> None:
    diagnostics, section = _parse_log("ERROR: (2) bad\n", r"C:\x.asm")
    assert len(diagnostics) == 1
    assert section == "ERROR: (2) bad\n"


def test_truncated_log_tail_is_never_mistaken_for_success() -> None:
    """EMU8086 rewrites its log; a stale byte offset could land in a new entry.

    The tail below contains the "PROCESSED" trailer of an earlier job but no
    SOURCE header, so strict mode must not match it or report success.
    """
    tail = (
        "=============================================================================\n"
        "EMU8086 INTEGRATED ASSEMBLER PROCESSED 1 FILES.\n"
        "<END>\n"
    )
    assert _find_source_section(tail, r"C:\job\BTAAAAAA.ASM") is None
    diagnostics, section = _parse_log(tail, r"C:\job\BTAAAAAA.ASM", fallback=False)
    assert diagnostics == []
    assert section == ""
    assert SUCCESS_LINE.search(section) is None


def test_section_selection_prefers_exact_source_path() -> None:
    log = (
        "SOURCE: C:\\job\\BTAAAAAA.ASM\n"
        'STATUS: "BTAAAAAA.com_" is assembled successfully into 10 bytes.\n'
        "SOURCE: C:\\job\\BTBBBBBB.ASM\n"
        'STATUS: "BTBBBBBB.com_" is assembled successfully into 20 bytes.\n'
    )
    section = _find_source_section(log, r"c:/job/btbbbbbb.asm")
    assert section is not None
    match = SUCCESS_LINE.search(section)
    assert match is not None
    assert match.group(2) == "20"
