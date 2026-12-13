# Ironfront — x86 Tank Arena

A tank combat game playable in three forms: a zero-build browser game (Canvas/JS), an 8086 assembly implementation for EMU8086/DOS, and a browser-based assembly IDE that compiles and runs the DOS game inside a FreeDOS floppy via v86 (WebAssembly).

---

## What's in this repo

| Path | Description |
|---|---|
| **Root** (`index.html`, `game.js`, `game-core.mjs`, `styles.css`) | Browser game — static, no build step, runs in any modern browser. |
| `tank-game/` | 8086 assembly source (`ascii_tank_game.asm`) + legacy text-mode prototype. Assembles with EMU8086 to a `.COM` program. |
| `8-bit-computer/` | Original Logisim circuit project (`.circ` + asset PNGs). |
| `web-ide/` | Local browser IDE: Monaco editor + FastAPI backend (EMU8086 batch) + v86 emulator booting a verified FreeDOS floppy image. |

---

## Quick starts

### 1. Browser game (static, port **8080**)

```powershell
python -m http.server 8080
```

Open <http://localhost:8080>. **Use 8080** — the Web IDE backend binds to `127.0.0.1:8000`.

> ⚠️ Serve via HTTP (not `file://`) so ES modules and `localStorage` work.

### 2. Web IDE (Windows + EMU8086 4.x + Python 3.11+ + Node 20+)

**Backend** (`:8000`):

```powershell
cd web-ide/backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env   # optional; defaults work on a standard install
python scripts/build_dos_image.py --download
python run.py
```

Check <http://127.0.0.1:8000/api/health> → `status: ok`, all three subsystems `true`.

**Frontend** (`:3000`):

```powershell
cd web-ide/frontend
npm install
npm run dev
```

Open <http://localhost:3000> (use `localhost`, not `127.0.0.1`; Next.js allows both but `localhost` is canonical).  
`npm run dev` auto-runs `setup-assets.mjs` (copies Monaco + v86 assets).

> Detailed docs: [`web-ide/WEB_IDE_SETUP.md`](web-ide/WEB_IDE_SETUP.md) · [`web-ide/BACKEND_SETUP.md`](web-ide/BACKEND_SETUP.md) · [`web-ide/EMULATOR_SETUP.md`](web-ide/EMULATOR_SETUP.md)

### 3. ASM game standalone

Open `tank-game/ascii_tank_game.asm` in EMU8086, or use the Web IDE compile flow (Save → Compile → Run).

---

## Controls

### Browser game

| Key | Action |
|---|---|
| `W A S D` / Arrow keys | Move and aim |
| `Space` | Fire (hold for continuous) |
| `C` | Cycle standard / spread / piercing weapons |
| `X` | Dash in current movement direction |
| `Esc` / `P` | Pause / resume |

### In-guest DOS game (Web IDE / EMU8086)

| Key | Action |
|---|---|
| `1` / `Enter` | Start game |
| Arrow keys | Move / aim |
| `Space` | Fire |
| `P` / `Esc` | Pause |
| `M` / `Q` | Menu / quit |
| `Esc` (host) | Release keyboard capture (IDE) |

---

## Game features

- **Campaign**: six sectors with rising enemy counts and pressure; command tanks in sectors 3 and 6.  
- **Survival**: endless waves with a boss every five sectors.  
- **Four enemy roles**: fast scouts, armored heavies, range-keeping snipers, flanking tactical tanks. Enemies aim at the player, telegraph shots, avoid cover, and spread out.  
- **Four rotating arenas**: destructible cover changes routes and sightlines.  
- **Combat options**: standard, spread, and piercing weapons; health, rapid-fire, shield, spread, piercing, and speed pickups; directional dash with cooldown.  
- **Feedback**: enemy/boss health bars, target warnings, hit flashes, particles, screen shake, synthesized SFX, mission/result screens.  
- **Persistent career record**: high score, kills, sectors, combat time, shots, accuracy — saved in browser `localStorage`.  
- **Responsive UI**: keyboard on desktop; on-screen movement/fire controls on touch screens.

---

## Repository structure

```
.
├── index.html                 # Browser game entry
├── game.js                    # Browser game main
├── game-core.mjs              # Shared game logic (tested)
├── styles.css                 # Browser game styles
├── tests/
│   └── game-core.test.mjs     # Node.js tests (no deps)
├── tank-game/
│   ├── ascii_tank_game.asm    # 8086 assembly (EMU8086)
│   └── ascii_tank_game_text_legacy.asm  # Text-mode prototype
├── 8-bit-computer/
│   ├── 8-bit-computer.circ    # Logisim circuit
│   └── assets/                # Circuit PNGs
├── web-ide/
│   ├── WEB_IDE_SETUP.md       # Full setup guide
│   ├── BACKEND_SETUP.md       # Backend details
│   ├── EMULATOR_SETUP.md      # v86 + FreeDOS details
│   ├── backend/
│   │   ├── app/               # FastAPI: assembler, FAT12, workspace
│   │   ├── dos/README.md      # FreeDOS image docs (image ignored)
│   │   ├── scripts/build_dos_image.py
│   │   ├── tests/             # pytest suite (no EMU8086)
│   │   ├── run.py
│   │   ├── requirements.txt
│   │   ├── requirements-dev.txt
│   │   └── .env.example
│   ├── frontend/
│   │   ├── app/               # Next.js App Router
│   │   ├── components/        # IDEShell, editor, emulator, panels
│   │   ├── e2e/               # Playwright E2E test + screenshot fixtures
│   │   ├── lib/               # API client, Monaco config, formatting
│   │   ├── scripts/setup-assets.mjs
│   │   ├── public/            # Generated assets (ignored)
│   │   ├── package.json
│   │   ├── package-lock.json
│   │   ├── tsconfig.json
│   │   ├── next.config.ts
│   │   ├── eslint.config.mjs
│   │   ├── playwright.config.ts
│   │   └── .env.example
│   └── workspace/             # Editable source copy (generated, ignored)
└── LICENSE                    # MIT
```

---

## Tests

| Target | Command | Notes |
|---|---|---|
| Browser game core | `node --test tests/game-core.test.mjs` | No dependencies; 8 tests. |
| Backend | `cd web-ide/backend && python -m pytest -q` | Fast, no EMU8086; 20 tests ≈ 2 s. |
| Frontend lint | `cd web-ide/frontend && npm run lint` | ESLint + Next.js config. |
| Frontend typecheck | `cd web-ide/frontend && npm run typecheck` | `tsc --noEmit`. |
| Frontend E2E | `cd web-ide/frontend && npm run test:e2e` | Playwright; compiles full game (minutes). Requires running backend + EMU8086. |

---

## Generated files **not in Git**

The following are created at setup/runtime and are ignored by `.gitignore`:

- `web-ide/frontend/node_modules/` + `.next/` (≈ 700 MB)
- `web-ide/frontend/test-results/` + `playwright-report/`
- `web-ide/frontend/public/v86/` + `public/monaco/` (fetched by `setup-assets.mjs`)
- `web-ide/backend/.venv/` + `.pytest_cache/` + `__pycache__/`
- `web-ide/backend/dos/freedos-base.img` (720 KB, downloaded GPL FreeDOS — not redistributed)
- `web-ide/.work/` (backend logs), `web-ide/workspace/` (editable source copy)
- `*.log`, `*.COM`, `*.com`, `BEST.DAT`, `*.tmp`, `*.tsbuildinfo`
- `.env`, `.env.*` (only `.env.example` templates are tracked)
- IDE folders: `.vscode/`, `.idea/`
- OS junk: `*.Zone.Identifier`, `Thumbs.db`, `Desktop.ini`, `.DS_Store`

See `.env.example` files in `web-ide/backend/` and `web-ide/frontend/` for configuration templates.

---

## GitHub Pages

The root browser game is static and can be published directly via **Settings → Pages → Deploy from branch → `main` / `/ (root)`**. No build step required.

---

## Screenshot

![Mode 13h running](web-ide/frontend/e2e/screenshots/mode13h-running.png)  
*The DOS game running in VGA Mode 13h (320×200) inside v86, booted from a FreeDOS floppy built by the Web IDE backend.*

---

## License

Released under the [MIT License](LICENSE).

**Third-party components not redistributed here:**

- FreeDOS 7.22 (GPL) — downloaded at setup by `scripts/build_dos_image.py --download`
- v86 (MIT) — `npm i v86` pulls the WASM/JS/ROM assets
- Monaco Editor (MIT) — `npm i monaco-editor` pulls the worker/bundle

These are fetched locally; the repository only contains the integration code.