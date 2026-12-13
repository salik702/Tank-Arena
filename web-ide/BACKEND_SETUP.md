# Backend Setup and Design

The backend is a FastAPI service that owns the workspace, invokes the installed
EMU8086 assembler, verifies the generated COM file, and injects it into a
FreeDOS floppy image for the browser. It binds to localhost only by default.

## Install and run

```powershell
cd web-ide/backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
python scripts/build_dos_image.py --download
python run.py
```

`run.py` reads the same settings as the app and starts Uvicorn on
`127.0.0.1:8000`. For development reload:

```powershell
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

## Configuration

Settings come from environment variables, with an optional `.env` next to
`run.py`. Environment variables win.

| Variable | Default | Purpose |
|---|---|---|
| `EMU8086_DIR` | auto-detect | Install directory containing `emu8086.exe`. |
| `EMU8086_EXE` | auto-detect | Exact `emu8086.exe` path; overrides `EMU8086_DIR`. |
| `EMU8086_OUTPUT_DIR` | `<EMU8086_DIR>\MyBuild` | Where batch mode writes `<STEM>.COM_` and the log. Must be writable. |
| `EMU8086_TIMEOUT_SECONDS` | `600` | Hard subprocess timeout; the process tree is killed on expiry. |
| `DOS_BASE_IMAGE` | `backend/dos/freedos-base.img` | Bootable FAT12 FreeDOS floppy. |
| `WEB_IDE_WORKSPACE` | `web-ide/workspace` | Editable source copy. |
| `WEB_IDE_WORK_DIR` | `web-ide/.work` | Logs. |
| `WEB_IDE_JOBS_DIR` | `%TEMP%\tankarena-8086\jobs` | Per-compile isolated folders. Keep it space-free. |
| `WEB_IDE_MAX_SOURCE_BYTES` | `524288` | Source size limit. |
| `WEB_IDE_HOST` | `127.0.0.1` | Bind address. |
| `WEB_IDE_PORT` | `8000` | Bind port. |
| `WEB_IDE_ALLOWED_ORIGINS` | `http://localhost:3000,http://127.0.0.1:3000` | CORS allow-list. |
| `WEB_IDE_ALLOWED_HOSTS` | `127.0.0.1,localhost,testserver` | Trusted Host header allow-list. |

Detection order: `EMU8086_EXE`, then `EMU8086_DIR`, then the registry's
`InstallLocation`, then `C:\emu8086`, `C:\EMU8086`, `D:\emu8086`. The version is
read from `version.txt`. The output directory is write-tested at startup, and
`/api/health` reports any problem instead of failing later during a compile.

## Security model

- The browser sends source text and a fixed source name only. It cannot send a
  filesystem path, an executable, or a command line.
- Four workspace ids are allow-listed. Only `ascii_tank_game.asm` is editable;
  the legacy source, `README.md`, and `PROJECT_AUDIT.md` are read-only views.
- Every workspace operation resolves through the allow-list; `..`, slashes, and
  unknown ids are rejected with 404/403.
- Compile requests are serialized by a process-wide `asyncio.Lock`, and a
  second compile waits instead of racing EMU8086.
- Each job gets a fresh UUID-named folder and a unique 8.3 stem (`BT` + six hex
  characters), so two jobs can never share EMU8086 output.
- Only the configured `emu8086.exe` is executed, with a reduced environment, no
  stdin, a hidden window, and a timeout. Timeouts and cancellations kill the
  full process tree (via `psutil`).
- The service is intended for a local machine. If you bind to `0.0.0.0`, you are
  exposing an assembler and file-writing service; put it behind authentication
  and an isolated machine.

## Compile pipeline

1. Reject sources above the size limit, with NUL bytes, or not encodable as
   CP1252 (EMU8086 reads ANSI text).
2. Reject sources without `#make_COM#` before invoking anything.
3. Normalize line endings to CRLF and write `<STEM>.ASM` into the job folder.
4. Remove any stale `<STEM>.*` from `MyBuild`, then run
   `emu8086.exe /A <job-folder>`.
5. Wait (default up to 300 s), capture stdout/stderr, and parse the assembler
   log for the block whose `SOURCE:` line matches this job's unique `.ASM`
   path. Diagnostics come only from that block.
6. Require the success line
   `"<STEM>.com_" is assembled successfully into N bytes`, the matching
   `<STEM>.COM_` file, a byte-exact size match, a non-empty body, no `MZ`
   header, and ≤ 65,535 bytes.
7. Copy the verified bytes to `program.com`, record SHA-256, keep the listing
   and symbol table, then delete the `MyBuild` artifacts.
8. Another job's artifacts in `MyBuild` are never read, even if a log entry is
   stale or truncated.

### EMU8086 batch-mode quirks (verified)

- `emu8086.exe /A <folder>` compiles **every** `.asm` in the folder and exits
  with code `0` whether or not assembly succeeded. Exit codes are recorded but
  never used as the success signal.
- The log is `MyBuild\_emu8086_log.txt`. It is appended per run but may also be
  truncated/rewritten; a pre-run byte offset is therefore unreliable. This was
  observed in practice and caused a valid build to be rejected once. The
  backend now scans the whole (bounded) log for the job's unique `SOURCE:`
  block instead.
- Concurrent batch runs share the installation's output folder and log, so the
  backend serializes compiles and refuses to run while an interactive
  `emu8086.exe` process is alive.
- The `/A` parser is unreliable when the folder path contains spaces. Jobs
  therefore live under `%TEMP%\tankarena-8086\jobs`, not under the repository
  (whose recorded path contains `Coal Project`).
- A full build of the 1,807-line game took 46.8–64.5 s on an idle machine and
  was observed at 275.9 s under heavy load (a browser test plus other work).
  Timeouts must leave generous headroom; the default is 600 s.

## HTTP API

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/api/health` | Assembler/DOS/workspace status and limits. |
| `POST` | `/api/assembler/redetect` | Re-run detection without restarting. |
| `GET` | `/api/workspace` | List allow-listed files. |
| `GET` | `/api/workspace/files/{id}` | Read a file plus revision hash. |
| `PUT` | `/api/workspace/files/{id}` | Save the editable game source. |
| `POST` | `/api/workspace/files/{id}/reset` | Restore from `tank-game/`. |
| `POST` | `/api/compile` | Run a compile; returns the finished job. |
| `GET` | `/api/jobs` | Recent jobs, newest first. |
| `GET` | `/api/jobs/{id}` | One job. |
| `POST` | `/api/jobs/{id}/cancel` | Cancel a queued/running compile. |
| `GET` | `/api/jobs/{id}/program.com` | Verified COM (409 if not runnable). |
| `GET` | `/api/jobs/{id}/dos-image` | FreeDOS floppy containing `GAME.COM`. |
| `GET` | `/api/jobs/{id}/listing` | EMU8086 listing, when produced. |
| `GET` | `/api/logs?lines=160` | In-memory backend log tail. |

`POST /api/compile` returns only when assembly has finished (roughly a minute
for the full game). The frontend polls `/api/jobs` during that time for
progress and to discover the job id for cancellation.

Job directories are pruned to the newest 60. Everything else lives in memory,
so restarting the backend clears job history; workspace edits persist on disk.

## DOS image builder

`scripts/build_dos_image.py`:

- downloads the FreeDOS 7.22 720 KB floppy if `--download` is given and no
  local copy exists;
- checks the `0x55AA` boot signature, the `FreeDOS` OEM name, and FAT12;
- writes `backend/dos/freedos-base.img` (737,280 bytes).

Per compile, `app/dos_image.py` reads that base with a FAT12 implementation,
writes `GAME.COM` and `AUTOEXEC.BAT` (`@ECHO OFF` + `GAME.COM`), and saves the
modified image in the job folder. The original base image is never mutated.

## Tests

```powershell
cd web-ide/backend
python -m pytest -q
```

The suite covers FAT12 write/read/delete and run-image injection, missing or
invalid base images, log parsing and the truncated-log regression, workspace
allow-listing/traversal/read-only/reset, health, missing-`#make_COM#` (no
assembler invocation), job-not-runnable 409s, and log endpoints. The recorded
run is 19 passing tests in about 2 seconds.

The suite intentionally does **not** invoke EMU8086, so it stays fast and
portable. Real assembly is covered by the frontend E2E test and by manual
compile checks.
