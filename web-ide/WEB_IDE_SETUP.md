# Tank Arena Web IDE — Setup

A local, browser-based 8086 IDE built around the existing Battle Tank — Tank
Arena game. The browser holds the editor (Monaco) and the emulator (v86);
assembly happens on the host with the EMU8086 installation you already use.

```
┌─────────────────────────────┐         ┌──────────────────────────────┐
│ Browser (localhost:3000)    │  HTTP   │ FastAPI backend (:8000)      │
│  Monaco editor              │ ──────► │  workspace allow-list        │
│  Build/problems panel       │         │  EMU8086 batch /A subprocess │
│  v86 + FreeDOS floppy image │ ◄────── │  verified .COM + DOS image   │
└─────────────────────────────┘         └──────────────────────────────┘
```

The original game in `tank-game/` is never modified. The IDE edits a workspace
copy under `web-ide/workspace/`.

## Prerequisites

| Requirement | Notes |
|---|---|
| Windows | EMU8086 is a Windows program. |
| EMU8086 4.x | Install it normally. Detection also checks the registry. |
| Python 3.11+ | Backend and tests. Python 3.12 was used for the recorded runs. |
| Node.js 20+ and npm | Next.js 16 frontend. |
| FreeDOS boot floppy | Built once by `backend/scripts/build_dos_image.py`. |

Nothing is installed globally by this project. Backend dependencies go into a
virtual environment; frontend dependencies into `frontend/node_modules`.

## 1. Backend

```powershell
cd web-ide/backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env   # optional; defaults work on a standard install
python scripts/build_dos_image.py --download
python run.py
```

`build_dos_image.py --download` fetches the FreeDOS 7.22 720 KB floppy image,
validates its FAT12 boot sector, and writes `backend/dos/freedos-base.img`.
That file is not committed.

Check <http://127.0.0.1:8000/api/health>. `status` must be `ok`, with
`assembler.detected`, `assembler.output_dir_ready`, and `dos.ready` all true.
The interactive API reference is at <http://127.0.0.1:8000/docs>.

If EMU8086 lives somewhere unusual, set `EMU8086_DIR` or `EMU8086_EXE` in
`backend/.env`. The backend never guesses an executable per request and never
accepts a path or command from the browser. See [BACKEND_SETUP.md](BACKEND_SETUP.md).

## 2. Frontend

```powershell
cd web-ide/frontend
npm install
npm run setup     # copies Monaco + v86 assets, downloads SeaBIOS/VGA ROMs
npm run dev
```

Open <http://localhost:3000>. (Use `localhost`, not `127.0.0.1`, during
development: Next.js blocks its dev/HMR resources for unknown origins by
default. `allowedDevOrigins` already lists both hosts, but `localhost` is the
canonical URL.)

`npm run setup` is also run automatically by `npm run dev` and `npm run build`.
It writes:

- `public/monaco/vs/` — Monaco editor worker and bundle
- `public/v86/libv86.js`, `v86.wasm`, `seabios.bin`, `vgabios.bin`

These binary assets are git-ignored. Re-run the script after a fresh clone.

If the backend is not on `http://127.0.0.1:8000`, copy `frontend/.env.example`
to `frontend/.env.local` and set `NEXT_PUBLIC_API_BASE_URL`.

## 3. Everyday workflow

1. Edit `ascii_tank_game.asm` in the editor. Edits are a draft until saved.
2. **Save** (`Ctrl+S`) writes the workspace copy through the backend.
3. **Compile** (`F9`) assembles that source with EMU8086 in batch mode.
   Large sources take roughly 45–90 seconds on an idle machine, and several
   minutes under heavy load; the toolbar and status bar show live elapsed time.
4. The IDE verifies the reported size against the produced COM file and
   records its SHA-256. Only then is **Run** (`F5`) enabled.
5. **Run** fetches a FreeDOS floppy image containing `GAME.COM` and boots it
   in v86. Click the screen to capture the keyboard, `Esc` to release it.
6. **Stop** (`Shift+F5`) unloads the machine, `Reset` cold-boots the same
   image, and the download buttons export the COM, DOS floppy image, and
   assembler listing.

Starting a new compile always stops and unloads any running machine first. A
failed compile clears the previous runnable build, so the emulator can never
boot a stale COM file.

The IDE also marks the build stale if the editor source changes after a
successful compile; Run stays disabled until the next verified build.

### Controls inside the guest

| Key | Action |
|---|---|
| `1` / `Enter` | Start game |
| Arrow keys | Move / aim |
| `Space` | Fire |
| `P` / `Esc` | Pause |
| `M` / `Q` | Menu / quit |
| `Esc` (IDE) | Release keyboard capture |

## Layout

```
web-ide/
├── backend/
│   ├── app/            FastAPI app, assembler, FAT12 image writer, workspace
│   ├── dos/            FreeDOS base image (generated, ignored)
│   ├── scripts/        build_dos_image.py
│   ├── tests/          pytest suite
│   └── run.py
├── frontend/
│   ├── app/            Next.js App Router entry
│   ├── components/     IDEShell, editor, explorer, emulator, panels
│   ├── e2e/            Playwright end-to-end test
│   ├── lib/            API client, Monaco language/theme, formatting
│   ├── scripts/        setup-assets.mjs
│   └── public/         generated Monaco/v86 assets (ignored)
└── workspace/          editable game source (generated, ignored)
```

## Troubleshooting

**Compile fails immediately with "Source is not configured to produce a COM
program"** — keep `#make_COM#` above `ORG 100h`.

**Compile says EMU8086 is already running** — close every EMU8086 window,
including one left open from a manual session. Batch mode cannot share the
installation's log/output with an interactive instance.

**EMU8086 reports "Path not found"** — its legacy `/A` parser dislikes spaces
in folder names. Jobs default to `%TEMP%\tankarena-8086\jobs` for that reason;
keep `WEB_IDE_JOBS_DIR` space-free if you override it.

**Compile succeeds in EMU8086 but the IDE rejects it** — the backend checks
the per-job log entry, exact COM size, non-`MZ` header, and a fresh output
file. Read the Build Log tab; diagnostics include the assembler's line numbers.

**Emulator stays on "Booting FreeDOS"** — confirm the four files exist in
`frontend/public/v86/`, then hard-reload. v86 starts itself (`autostart`);
calling `run()` before WASM is ready is a known race in 0.5.494.

**Keyboard does nothing** — the guest only receives keys while the screen has
focus. Click the CRT panel; the badge changes to "Keyboard captured".
Text inputs and the editor are ignored deliberately.

**The HUD looks blurry** — the 320×200 canvas is scaled up by CSS. This is a
display artifact; the framebuffer itself is crisp 8×8 text (verified by pixel
inspection). Do not "fix" the game for this.

**Port already in use** — change `WEB_IDE_PORT` in `backend/.env` and
`NEXT_PUBLIC_API_BASE_URL` in `frontend/.env.local`; or start Next on another
port with `npm run dev -- --port 3001` and add that origin to
`WEB_IDE_ALLOWED_ORIGINS`.
