"""Minimal, dependency-free FAT12 floppy image support.

The web IDE ships a bootable FreeDOS 7.22 720 KiB floppy image.  For every
successful build the backend copies that base image and injects ``GAME.COM``
plus an ``AUTOEXEC.BAT`` that launches it.  v86 boots the resulting image as a
real floppy, so the COM program runs under DOS with BIOS and DOS interrupts.

Only the subset of FAT12 needed for that workflow is implemented:
read/list/delete/add/replace 8.3 files and manage 12-bit FAT entries.
"""
from __future__ import annotations

import os
import shutil
import struct
import tempfile
import time
from dataclasses import dataclass
from pathlib import Path

ATTR_VOLUME = 0x08
ATTR_DIRECTORY = 0x10
ATTR_ARCHIVE = 0x20
FREE = 0x000
END_OF_CHAIN = 0xFFF

AUTOEXEC = (
    "@echo off\r\n"
    "set PATH=A:\\FDOS;A:\\\r\n"
    "GAME.COM\r\n"
)


@dataclass(frozen=True)
class Bpb:
    bytes_per_sector: int
    sectors_per_cluster: int
    reserved_sectors: int
    fats: int
    root_entries: int
    total_sectors: int
    fat_sectors: int
    media: int

    @property
    def root_dir_sectors(self) -> int:
        return (self.root_entries * 32 + self.bytes_per_sector - 1) // self.bytes_per_sector

    @property
    def first_data_sector(self) -> int:
        return self.reserved_sectors + self.fats * self.fat_sectors + self.root_dir_sectors

    @property
    def cluster_count(self) -> int:
        return (self.total_sectors - self.first_data_sector) // self.sectors_per_cluster

    @property
    def cluster_bytes(self) -> int:
        return self.bytes_per_sector * self.sectors_per_cluster

    @property
    def root_dir_offset(self) -> int:
        return (self.reserved_sectors + self.fats * self.fat_sectors) * self.bytes_per_sector

    @property
    def data_offset(self) -> int:
        return self.first_data_sector * self.bytes_per_sector


def parse_83_name(name: str) -> tuple[str, str]:
    name = name.upper()
    if "." in name:
        base, ext = name.rsplit(".", 1)
    else:
        base, ext = name, ""
    if not base or len(base) > 8 or len(ext) > 3:
        raise ValueError(f"not an 8.3 file name: {name!r}")
    return base.ljust(8), ext.ljust(3)


class Fat12Image:
    def __init__(self, path: str | Path):
        self.path = Path(path)
        self.data = bytearray(self.path.read_bytes())
        if len(self.data) < 512:
            raise ValueError("floppy image is too small")
        bps, spc, rsvd, nfats, root_entries, total16, media, fat16 = struct.unpack_from(
            "<HBHBHHBH", self.data, 11
        )
        total32 = struct.unpack_from("<I", self.data, 32)[0]
        fat32 = struct.unpack_from("<H", self.data, 22)[0]
        self.bpb = Bpb(
            bytes_per_sector=bps,
            sectors_per_cluster=spc,
            reserved_sectors=rsvd,
            fats=nfats,
            root_entries=root_entries,
            total_sectors=total16 or total32,
            fat_sectors=fat16 or fat32,
            media=media,
        )
        if self.data[510:512] != b"\x55\xaa":
            raise ValueError("not a DOS boot image (missing 0x55AA signature)")
        if self.bpb.cluster_count >= 4085:
            raise ValueError("image is not FAT12")
        if self.bpb.bytes_per_sector != 512:
            raise ValueError("only 512-byte sectors are supported")

    # ------------------------------------------------------------------ FAT
    def _fat_offset(self, cluster: int) -> int:
        return self.bpb.reserved_sectors * self.bpb.bytes_per_sector + cluster * 3 // 2

    def get_fat(self, cluster: int) -> int:
        offset = self._fat_offset(cluster)
        low, high = self.data[offset], self.data[offset + 1]
        if cluster & 1:
            return ((low >> 4) | (high << 4)) & 0xFFF
        return (low | ((high & 0x0F) << 8)) & 0xFFF

    def set_fat(self, cluster: int, value: int) -> None:
        base = self.bpb.reserved_sectors * self.bpb.bytes_per_sector
        fat_size = self.bpb.fat_sectors * self.bpb.bytes_per_sector
        for copy in range(self.bpb.fats):
            offset = base + copy * fat_size + cluster * 3 // 2
            low, high = self.data[offset], self.data[offset + 1]
            if cluster & 1:
                self.data[offset] = (low & 0x0F) | ((value << 4) & 0xF0)
                self.data[offset + 1] = (value >> 4) & 0xFF
            else:
                self.data[offset] = value & 0xFF
                self.data[offset + 1] = (high & 0xF0) | ((value >> 8) & 0x0F)

    def chain(self, start: int) -> list[int]:
        clusters: list[int] = []
        cluster = start
        seen: set[int] = set()
        while 2 <= cluster < 0xFF8:
            if cluster in seen:
                raise ValueError("FAT chain contains a loop")
            seen.add(cluster)
            clusters.append(cluster)
            if len(clusters) > self.bpb.cluster_count:
                raise ValueError("FAT chain is too long")
            cluster = self.get_fat(cluster)
        return clusters

    def free_chain(self, start: int) -> None:
        for cluster in self.chain(start):
            self.set_fat(cluster, FREE)

    def allocate(self, count: int) -> list[int]:
        free = [
            cluster
            for cluster in range(2, self.bpb.cluster_count + 2)
            if self.get_fat(cluster) == FREE
        ]
        if len(free) < count:
            raise ValueError(
                f"not enough free space in floppy image: need {count} clusters, "
                f"have {len(free)}"
            )
        for index in range(len(free) - count + 1):
            run = free[index : index + count]
            if run[-1] - run[0] == count - 1:
                chosen = run
                break
        else:
            chosen = free[:count]
        for cluster in chosen:
            self.set_fat(cluster, END_OF_CHAIN)
        for first, second in zip(chosen, chosen[1:]):
            self.set_fat(first, second)
        return chosen

    def cluster_offset(self, cluster: int) -> int:
        return self.bpb.data_offset + (cluster - 2) * self.bpb.cluster_bytes

    # ---------------------------------------------------------- root folder
    def entries(self):
        for index in range(self.bpb.root_entries):
            offset = self.bpb.root_dir_offset + index * 32
            yield index, offset, self.data[offset : offset + 32]

    @staticmethod
    def entry_name(entry: bytes) -> str:
        base = entry[0:8].decode("cp437").rstrip()
        ext = entry[8:11].decode("cp437").rstrip()
        return base + ("." + ext if ext else "")

    def find(self, name: str) -> tuple[int, int] | None:
        base, ext = parse_83_name(name)
        target_base = base.encode("cp437")
        target_ext = ext.encode("cp437")
        for index, offset, entry in self.entries():
            if entry[0] in (0x00, 0xE5) or entry[11] & ATTR_VOLUME:
                continue
            if entry[0:8] == target_base and entry[8:11] == target_ext:
                return index, offset
        return None

    def list_files(self) -> list[tuple[str, int, int, int]]:
        result: list[tuple[str, int, int, int]] = []
        for _, _, entry in self.entries():
            if entry[0] in (0x00, 0xE5) or entry[11] & ATTR_VOLUME:
                continue
            cluster = struct.unpack_from("<H", entry, 26)[0]
            size = struct.unpack_from("<I", entry, 28)[0]
            result.append((self.entry_name(entry), entry[11], cluster, size))
        return result

    def read_file(self, name: str) -> bytes:
        found = self.find(name)
        if not found:
            raise FileNotFoundError(name)
        _, offset = found
        entry = self.data[offset : offset + 32]
        cluster = struct.unpack_from("<H", entry, 26)[0]
        size = struct.unpack_from("<I", entry, 28)[0]
        if size == 0:
            return b""
        output = bytearray()
        for item in self.chain(cluster):
            start = self.cluster_offset(item)
            output += self.data[start : start + self.bpb.cluster_bytes]
        return bytes(output[:size])

    def delete(self, name: str) -> bool:
        found = self.find(name)
        if not found:
            return False
        _, offset = found
        entry = self.data[offset : offset + 32]
        cluster = struct.unpack_from("<H", entry, 26)[0]
        if cluster >= 2:
            self.free_chain(cluster)
        self.data[offset] = 0xE5
        return True

    def free_clusters(self) -> int:
        return sum(
            1
            for cluster in range(2, self.bpb.cluster_count + 2)
            if self.get_fat(cluster) == FREE
        )

    def write_file(self, name: str, content: bytes) -> None:
        base, ext = parse_83_name(name)
        existing = self.find(name)
        if existing:
            _, entry_offset = existing
            cluster = struct.unpack_from("<H", self.data, entry_offset + 26)[0]
            if cluster >= 2:
                self.free_chain(cluster)
        else:
            entry_offset = -1
            for _, offset, entry in self.entries():
                if entry[0] in (0x00, 0xE5):
                    entry_offset = offset
                    break
            if entry_offset < 0:
                raise ValueError("root directory of the floppy image is full")

        clusters: list[int] = []
        if content:
            needed = (len(content) + self.bpb.cluster_bytes - 1) // self.bpb.cluster_bytes
            clusters = self.allocate(needed)
            padded = content + b"\x00" * (needed * self.bpb.cluster_bytes - len(content))
            for index, cluster in enumerate(clusters):
                start = self.cluster_offset(cluster)
                self.data[start : start + self.bpb.cluster_bytes] = padded[
                    index * self.bpb.cluster_bytes : (index + 1) * self.bpb.cluster_bytes
                ]

        now = time.localtime()
        dos_time = (now.tm_hour << 11) | (now.tm_min << 5) | (now.tm_sec // 2)
        dos_date = ((now.tm_year - 1980) << 9) | (now.tm_mon << 5) | now.tm_mday
        entry = bytearray(32)
        entry[0:8] = base.encode("cp437")
        entry[8:11] = ext.encode("cp437")
        entry[11] = ATTR_ARCHIVE
        struct.pack_into("<H", entry, 22, dos_time)
        struct.pack_into("<H", entry, 24, dos_date)
        struct.pack_into("<H", entry, 26, clusters[0] if clusters else 0)
        struct.pack_into("<I", entry, 28, len(content))
        self.data[entry_offset : entry_offset + 32] = entry

    def save(self, path: str | Path | None = None) -> Path:
        target = Path(path) if path else self.path
        target.write_bytes(self.data)
        return target


def build_run_image(base_image: Path, com_bytes: bytes, output: Path) -> Path:
    """Copy the FreeDOS base image and inject GAME.COM + AUTOEXEC.BAT."""
    if not base_image.is_file():
        raise FileNotFoundError(
            f"FreeDOS base image not found: {base_image}. "
            "Run backend/scripts/build_dos_image.py --download."
        )
    if not com_bytes:
        raise ValueError("compiled COM image is empty")
    if len(com_bytes) > 65535:
        raise ValueError("COM image exceeds the 64 KiB real-mode segment limit")
    if com_bytes[:2] == b"MZ":
        raise ValueError("file is an MZ/EXE image, not a COM image")

    output.parent.mkdir(parents=True, exist_ok=True)
    # Build into a private temp file so concurrent requests for the same job
    # cannot delete or half-read each other's image. ``os.replace`` is atomic
    # on the same volume, so readers only ever see a complete image.
    handle, temp_name = tempfile.mkstemp(
        dir=output.parent, prefix=".game-", suffix=".img.tmp"
    )
    os.close(handle)
    temporary = Path(temp_name)
    try:
        shutil.copyfile(base_image, temporary)
        image = Fat12Image(temporary)
        image.write_file("GAME.COM", com_bytes)
        image.write_file("AUTOEXEC.BAT", AUTOEXEC.encode("cp437"))
        image.save()
        os.replace(temporary, output)
    finally:
        temporary.unlink(missing_ok=True)
    return output
