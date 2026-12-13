# FreeDOS boot image

The browser emulator boots a real FreeDOS 7.22 720 KiB floppy. The image is
**not committed** to this repository because FreeDOS is distributed under the
GNU GPL and should be fetched from its public mirror at setup time.

Build it once:

```powershell
cd web-ide\backend
python scripts\build_dos_image.py --download
```

This writes `dos/freedos-base.img` (about 720 KiB). The backend copies that
image for each successful build and injects:

- `GAME.COM` — the verified COM produced by EMU8086
- `AUTOEXEC.BAT` — `GAME.COM` launcher

## Using your own DOS image

Any bootable 720 KiB or 1.44 MiB FreeDOS FAT12 floppy with `KERNEL.SYS` and
`COMMAND.COM` in the root directory works. Point the backend at it:

```powershell
$env:DOS_BASE_IMAGE = "D:\images\my-freedos-boot.img"
```

or set `DOS_BASE_IMAGE` in `backend/.env`. The image must boot on v86 and must
have at least ~128 KiB of free space. The setup script validates the boot
sector, OEM field, FAT type, and required system files.

## Source / licence

The default URL is <https://i.copy.sh/freedos722.img>, the FreeDOS image
published for v86. FreeDOS is free software under the GNU GPL; see
<https://www.freedos.org/> for source and licence details.
