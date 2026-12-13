# Emulator Setup (v86 + FreeDOS)

The browser runs the compiled `.COM` inside [v86](https://github.com/copy/v86),
an x86 PC emulator written in WebAssembly. EMU8086 is never asked to run the
game in the browser path; it only assembles the COM file. v86 boots a real
FreeDOS floppy that auto-executes the verified program.

## Version and assets

- v86 `0.5.494+g3d290f2` (npm `v86@0.5.494`)
- Global API: `public/v86/libv86.js` exposes `window.V86`
- `v86.wasm`, `seabios.bin`, `vgabios.bin`

`frontend/scripts/setup-assets.mjs` copies `libv86.js` and `v86.wasm` from
`node_modules/v86/build/`, then downloads SeaBIOS and the VGA BIOS if they are
missing. The files are git-ignored; re-run `npm run setup` after a fresh clone
or dependency change.

Expected files:

| File | Approx. size |
|---|---|
| `libv86.js` | 360,207 bytes |
| `v86.wasm` | 1,994,187 bytes |
| `seabios.bin` | 131,072 bytes |
| `vgabios.bin` | 36,352 bytes |

## DOS boot image

`backend/scripts/build_dos_image.py --download` fetches the FreeDOS 7.22 720 KB
floppy and validates:

- 512-byte boot sector with `0x55AA` at bytes 510–511
- OEM name `FreeDOS`
- FAT12 filesystem

Result: `backend/dos/freedos-base.img`, 737,280 bytes, SHA-256
`a2decfcbb2a47330963ae7116a9cd098278582637133f6d4f5cce716047e9e82` on the
reference download.

For each successful compile, the backend reads that base image with its own
FAT12 implementation and writes:

- `GAME.COM` — the verified program bytes
- `AUTOEXEC.BAT` — `@ECHO OFF` / `GAME.COM`

The modified image (also 737,280 bytes) is cached per job and served at
`/api/jobs/{id}/dos-image`. The base image is never mutated. FreeDOS runs
`AUTOEXEC.BAT` automatically, so the game menu appears without typing anything.

Why a floppy image instead of a raw `.COM`? v86 emulates a PC; it boots disks,
not DOS programs. The floppy supplies the kernel, command interpreter, and the
program in one reproducible medium.

## v86 configuration used by the IDE

```ts
new V86({
  wasm_path: "/v86/v86.wasm",
  bios: { url: "/v86/seabios.bin" },
  vga_bios: { url: "/v86/vgabios.bin" },
  fda: { buffer: image },              // in-memory run image
  memory_size: 32 * 1024 * 1024,
  vga_memory_size: 2 * 1024 * 1024,
  screen_container: container,         // a div rendered by React
  screen: { scaling: 1, use_graphical_text: true },
  boot_order: 0x321,                   // floppy → hard disk → CD
  autostart: true,
  disable_speaker: true,
  disable_mouse: true,
});
```

Verified API notes:

- `autostart: true` is required in 0.5.494. Calling `run()` immediately after
  construction races WASM initialisation and throws internally
  (`Cannot read properties of undefined (reading 'run')`). The IDE therefore
  does not call `run()`; v86 starts itself and emits `emulator-ready`.
- `screen.use_graphical_text: true` renders BIOS/DOS text into the canvas.
  Without it, text mode uses DOM nodes instead of the canvas, which is harder
  to style and screenshot and leaves the canvas at its default 300×150.
- `fda.buffer` accepts an `ArrayBuffer`; no temporary file is served.
- `destroy()` unloads the engine and its DOM. The IDE always destroys before a
  restart so nothing leaks between runs.
- `screen-set-size` reports `[width, height, bpp]`. Text modes report
  `[80, 25, 0]`; the game reports `[320, 200, 8]`.

## Lifecycle in the UI

1. **Run** fetches the DOS image and calls `start(buffer)`.
2. Previous engine (if any) is destroyed; status `Starting` → `Booting`.
3. When the guest programs a video mode, the overlay clears and status becomes
   `Running`. SeaBIOS reaches its text mode first; FreeDOS then runs
   `AUTOEXEC.BAT` and the game menu appears in the same 80×25 text mode
   (canvas 720×400).
4. Selecting Start in the menu switches the guest to VGA Mode 13h; the canvas
   becomes 320×200 and the status detail reads `VGA Mode 13h`.
5. **Reset** destroys and recreates the machine from the same image, returning
   to the menu.
6. **Stop** destroys the machine, clears the canvas, and shows `Machine
   stopped`.
7. Compile start or a failed compile also stops the machine, so an older build
   can never keep running after the source changes.

Every engine carries a generation counter; listeners from a discarded engine
are ignored. This prevents a slow boot from overwriting the state of a newer
run.

## Keyboard

The built-in v86 adapter is used, gated by `keyboard_set_enabled()`:

- The adapter is enabled only while the CRT panel has focus.
- Clicking the panel focuses it (`tabIndex=0`) and captures keys.
- `Esc` releases focus; clicking elsewhere (editor, buttons) releases it too.
- Text inputs and textareas are ignored by the adapter, so typing in the
  editor is safe.
- Keys are forwarded as PC scan codes, which is what the game's `INT 16h`
  polling expects. The adapter calls `preventDefault()` for captured keys so
  arrow keys do not scroll the page.

Menu and gameplay keys are listed in [WEB_IDE_SETUP.md](WEB_IDE_SETUP.md).

## Rendering and the HUD

The game writes 320×200×8bpp pixels directly to `A000:0000`. v86 renders that
framebuffer into the canvas. The canvas is then scaled up by CSS inside a 4:3
panel, so the browser applies smoothing at non-integer scales. Pixel inspection
of the raw canvas shows clean 8×8 text cells in the HUD rows at y = 0, 8, and
16; apparent softness is a display-scaling artifact, not a game or emulator
bug. The game source is unchanged for this reason.

## Failure handling

| Situation | Behaviour |
|---|---|
| v86 assets missing | `loadV86` rejects; the panel shows an error with the setup command. |
| BIOS/ROM download fails | `download-error` listener shows the failing asset. |
| No verified build | Run is disabled; the panel explains that only a verified build can boot. |
| Compile failed | The emulator is stopped and the canvas unloaded; no stale COM is kept. |
| Source edited after build | Run is disabled until recompilation. |
| Machine stopped/reset | Old engine destroyed; a new generation owns the DOM. |

## What was verified, and what was not

Verified on the reference Windows machine with Chromium:

- The backend-built floppy boots in v86 to the FreeDOS environment and the game
  menu.
- The menu is interactive; selecting Start switches the guest to 320×200
  Mode 13h and the canvas reports 320×200.
- The raw canvas contains the game's HUD glyphs; keyboard focus gating and
  Escape release work.
- Reset returns to the menu and Stop unloads the canvas.
- A failed compile leaves no runnable image and disables Run.

Not verified / out of scope:

- Browsers other than Chromium (Firefox/Safari) and mobile touch input.
- Real DOS hardware, real VGA monitors, or EMU8086's own GUI emulator for
  gameplay.
- The damage tone and long survival runs have not been verified.
- `BEST.DAT` stores the record on the guest floppy while the current emulator
  image is running. A reset or newly compiled image starts from a fresh floppy,
  so the record does not carry across those rebuilds.
- Every arena and boss path has not been manually played through.
- Non-Windows hosts: EMU8086 is required for the compile step.
