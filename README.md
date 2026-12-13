<div align="center">

<img src="https://capsule-render.vercel.app/api?type=waving&color=0:0f0c29,50:302b63,100:24243e&height=220&section=header&text=TANK%20ARENA&fontSize=60&fontColor=ffffff&animation=fadeIn&fontAlignY=35&desc=x86%20Tank%20Combat%20%E2%80%A2%20Browser%20Game%20%2B%208086%20Assembly%20%2B%20Web%20Assembly%20IDE&descAlignY=55&descSize=18&descColor=93c5fd" width="100%"/>

<a href="https://git.io/typing-svg">
  <img src="https://readme-typing-svg.demolab.com?font=JetBrains+Mono&weight=700&size=24&duration=2600&pause=700&color=818CF8&center=true&vCenter=true&repeat=true&width=800&height=60&lines=Tank+Combat+in+Three+Forms;Zero-Build+Browser+Game;8086+Assembly+for+EMU8086+%2F+DOS;Compile+and+Run+DOS+Inside+the+Browser" alt="Typing SVG" />
</a>

<br/>

[![JavaScript](https://img.shields.io/badge/JavaScript-Canvas-F7DF1E?style=for-the-badge&logo=javascript&logoColor=black)](https://developer.mozilla.org/en-US/docs/Web/JavaScript)
[![Assembly](https://img.shields.io/badge/Assembly-8086-6E4C13?style=for-the-badge&logo=assemblyscript&logoColor=white)](https://en.wikipedia.org/wiki/Intel_8086)
[![Python](https://img.shields.io/badge/Python-3.11+-3776AB?style=for-the-badge&logo=python&logoColor=white)](https://www.python.org/)
[![FastAPI](https://img.shields.io/badge/FastAPI-Backend-009688?style=for-the-badge&logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com/)
[![Next.js](https://img.shields.io/badge/Next.js-Frontend-000000?style=for-the-badge&logo=next.js&logoColor=white)](https://nextjs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.0+-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![WebAssembly](https://img.shields.io/badge/WebAssembly-v86-654FF0?style=for-the-badge&logo=webassembly&logoColor=white)](https://github.com/copy/v86)

<br/>

**A tank combat game playable in three forms: a zero-build browser game, an 8086 assembly implementation for EMU8086/DOS, and a browser-based assembly IDE that compiles and runs the DOS game inside a FreeDOS floppy via WebAssembly.**

<br/>

<a href="#-system-architecture">
  <img src="https://img.shields.io/badge/🏗️-Explore%20Architecture-818CF8?style=for-the-badge&logo=mermaid&logoColor=white" />
</a>
<a href="#-quick-starts">
  <img src="https://img.shields.io/badge/⚙️-Quick%20Starts-009688?style=for-the-badge&logo=ubuntu&logoColor=white" />
</a>
<a href="#-game-features">
  <img src="https://img.shields.io/badge/🚀-Game%20Features-F55036?style=for-the-badge&logo=rocket&logoColor=white" />
</a>

</div>

---

## 📌 Overview

**Tank Arena** is an x86 tank combat game that runs in three different environments from one project. You can play it instantly in any modern browser, study and assemble the 8086 version in EMU8086, or use the bundled **Web IDE** to edit, compile and run the DOS build entirely inside the browser, powered by the **v86** WebAssembly emulator booting a FreeDOS floppy image.

### 📂 What's in This Repo

| Path | Description |
| :--- | :--- |
| **Root** (`index.html`, `game.js`, `game-core.mjs`, `styles.css`) | Browser game: static, no build step, runs in any modern browser. |
| `tank-game/` | 8086 assembly source (`ascii_tank_game.asm`) + legacy text-mode prototype. Assembles with EMU8086 to a `.COM` program. |
| `8-bit-computer/` | Original Logisim circuit project (`.circ` + asset PNGs). |
| `web-ide/` | Local browser IDE: Monaco editor + FastAPI backend (EMU8086 batch) + v86 emulator booting a verified FreeDOS floppy image. |

---

## 🎮 Game Features

### 🎯 Game Modes
- **Campaign**: Six sectors with rising enemy counts and pressure; command tanks in sectors 3 and 6.
- **Survival**: Endless waves with a boss every five sectors.

### 🤖 Enemies & Arenas
- **Four Enemy Roles**: Fast scouts, armored heavies, range-keeping snipers, and flanking tactical tanks. Enemies aim at the player, telegraph shots, avoid cover, and spread out.
- **Four Rotating Arenas**: Destructible cover changes routes and sightlines.

### 💥 Combat
- **Weapons**: Standard, spread, and piercing.
- **Pickups**: Health, rapid-fire, shield, spread, piercing, and speed.
- **Mobility**: Directional dash with cooldown.

### ✨ Feedback & Progression
- **Game Feel**: Enemy/boss health bars, target warnings, hit flashes, particles, screen shake, synthesized SFX, and mission/result screens.
- **Persistent Career Record**: High score, kills, sectors, combat time, shots, and accuracy, saved in browser `localStorage`.
- **Responsive UI**: Keyboard on desktop; on-screen movement/fire controls on touch screens.

---

## 🧱 System Architecture

```mermaid
flowchart TD
    subgraph Game_Forms [Three Ways to Play]
        A1[Browser Game<br/>Canvas + JS]
        A2[8086 Assembly Game<br/>EMU8086 / DOS]
        A3[Web IDE<br/>Compile and Run in Browser]
    end

    subgraph Browser_Game [Browser Game]
        B1[index.html + game.js] --> B2[game-core.mjs<br/>Shared Logic - Tested]
        B2 --> B3[(localStorage<br/>Career Record)]
    end

    subgraph Web_IDE [Web IDE Pipeline]
        C1[Monaco Editor<br/>Next.js Frontend] -->|Save and Compile| C2[FastAPI Backend<br/>Port 8000]
        C2 --> C3[EMU8086 Batch<br/>Assembler]
        C3 --> C4[GAME.COM]
        C4 --> C5[FAT12 Writer]
        C5 --> C6[FreeDOS Floppy Image]
        C6 --> C7[v86 Emulator<br/>WebAssembly]
        C7 --> C8[DOS Game in VGA Mode 13h]
    end

    A1 --> B1
    A3 --> C1
    A2 -.->|tank-game/ascii_tank_game.asm| C3

    style Game_Forms fill:#f9f9f9,stroke:#333,stroke-width:2px
    style Browser_Game fill:#e8f5e9,stroke:#2e7d32,stroke-width:2px
    style Web_IDE fill:#e1f5fe,stroke:#01579b,stroke-width:2px
```

---

## 🚀 Technology Stack

| Layer | Technology | Purpose |
| :--- | :--- | :--- |
| **Browser Game** | `HTML5 Canvas`, `JavaScript (ES Modules)` | Zero-build static game |
| **DOS Game** | `8086 Assembly`, `EMU8086` | Native DOS `.COM` implementation |
| **Frontend** | `Next.js`, `TypeScript` | Web IDE shell, editor, emulator and panels |
| **Editor** | `Monaco Editor` | Assembly editing experience |
| **Backend** | `FastAPI`, `Python 3.11+` | Assembler orchestration, FAT12 image writing, workspace management |
| **Emulation** | `v86` (WebAssembly), `FreeDOS 7.22` | Boots a DOS floppy and runs the compiled game in-browser |
| **Hardware Project** | `Logisim` | Original 8-bit computer circuit |
| **Testing** | `node:test`, `pytest`, `Playwright`, `ESLint` | Game core, backend, lint, typecheck and E2E |

---

## 🔧 Quick Starts

### 1. 🌐 Browser Game (Static, Port **8080**)

```powershell
python -m http.server 8080
```

Open <http://localhost:8080>. **Use 8080**, because the Web IDE backend binds to `127.0.0.1:8000`.

> ⚠️ Serve via HTTP (not `file://`) so ES modules and `localStorage` work.

### 2. 🖥️ Web IDE

**📋 Prerequisites:** Windows, EMU8086 4.x, Python 3.11+, Node 20+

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

> 📚 Detailed docs: [`web-ide/WEB_IDE_SETUP.md`](web-ide/WEB_IDE_SETUP.md) · [`web-ide/BACKEND_SETUP.md`](web-ide/BACKEND_SETUP.md) · [`web-ide/EMULATOR_SETUP.md`](web-ide/EMULATOR_SETUP.md)

### 3. 🕹️ ASM Game Standalone

Open `tank-game/ascii_tank_game.asm` in EMU8086, or use the Web IDE compile flow (Save → Compile → Run).

---

## 📖 Controls

### 🌐 Browser Game

| Key | Action |
| :--- | :--- |
| `W A S D` / Arrow keys | Move and aim |
| `Space` | Fire (hold for continuous) |
| `C` | Cycle standard / spread / piercing weapons |
| `X` | Dash in current movement direction |
| `Esc` / `P` | Pause / resume |

### 🕹️ In-Guest DOS Game (Web IDE / EMU8086)

| Key | Action |
| :--- | :--- |
| `1` / `Enter` | Start game |
| Arrow keys | Move / aim |
| `Space` | Fire |
| `P` / `Esc` | Pause |
| `M` / `Q` | Menu / quit |
| `Esc` (host) | Release keyboard capture (IDE) |

---

## 🧪 Tests

| Target | Command | Notes |
| :--- | :--- | :--- |
| **Browser game core** | `node --test tests/game-core.test.mjs` | No dependencies; 8 tests. |
| **Backend** | `cd web-ide/backend && python -m pytest -q` | Fast, no EMU8086; 20 tests ≈ 2 s. |
| **Frontend lint** | `cd web-ide/frontend && npm run lint` | ESLint + Next.js config. |
| **Frontend typecheck** | `cd web-ide/frontend && npm run typecheck` | `tsc --noEmit`. |
| **Frontend E2E** | `cd web-ide/frontend && npm run test:e2e` | Playwright; compiles full game (minutes). Requires running backend + EMU8086. |

---

## 📁 Project Directory Structure

```text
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
└── web-ide/
    ├── WEB_IDE_SETUP.md       # Full setup guide
    ├── BACKEND_SETUP.md       # Backend details
    ├── EMULATOR_SETUP.md      # v86 + FreeDOS details
    ├── backend/
    │   ├── app/               # FastAPI: assembler, FAT12, workspace
    │   ├── dos/README.md      # FreeDOS image docs (image ignored)
    │   ├── scripts/build_dos_image.py
    │   ├── tests/             # pytest suite (no EMU8086)
    │   ├── run.py
    │   ├── requirements.txt
    │   ├── requirements-dev.txt
    │   └── .env.example
    ├── frontend/
    │   ├── app/               # Next.js App Router
    │   ├── components/        # IDEShell, editor, emulator, panels
    │   ├── e2e/               # Playwright E2E test + screenshot fixtures
    │   ├── lib/               # API client, Monaco config, formatting
    │   ├── scripts/setup-assets.mjs
    │   ├── public/            # Generated assets (ignored)
    │   ├── package.json
    │   ├── package-lock.json
    │   ├── tsconfig.json
    │   ├── next.config.ts
    │   ├── eslint.config.mjs
    │   ├── playwright.config.ts
    │   └── .env.example
    └── workspace/             # Editable source copy (generated, ignored)
```

---

## 🗂️ Generated Files Not in Git

<details>
<summary><b>Click to view files created at setup/runtime and ignored by <code>.gitignore</code></b></summary>

- `web-ide/frontend/node_modules/` + `.next/` (≈ 700 MB)
- `web-ide/frontend/test-results/` + `playwright-report/`
- `web-ide/frontend/public/v86/` + `public/monaco/` (fetched by `setup-assets.mjs`)
- `web-ide/backend/.venv/` + `.pytest_cache/` + `__pycache__/`
- `web-ide/backend/dos/freedos-base.img` (720 KB, downloaded GPL FreeDOS, not redistributed)
- `web-ide/.work/` (backend logs), `web-ide/workspace/` (editable source copy)
- `*.log`, `*.COM`, `*.com`, `BEST.DAT`, `*.tmp`, `*.tsbuildinfo`
- `.env`, `.env.*` (only `.env.example` templates are tracked)
- IDE folders: `.vscode/`, `.idea/`
- OS junk: `*.Zone.Identifier`, `Thumbs.db`, `Desktop.ini`, `.DS_Store`

See `.env.example` files in `web-ide/backend/` and `web-ide/frontend/` for configuration templates.
</details>

---

## 🌍 GitHub Pages

The root browser game is static and can be published directly via **Settings → Pages → Deploy from branch → `main` / `/ (root)`**. No build step required.

---

## 🖼️ Screenshot

<div align="center">

![Mode 13h running](web-ide/frontend/e2e/screenshots/mode13h-running.png)

*The DOS game running in VGA Mode 13h (320×200) inside v86, booted from a FreeDOS floppy built by the Web IDE backend.*

</div>

---

## 🧩 Third-Party Components

Not redistributed here:

- **FreeDOS 7.22** (GPL): downloaded at setup by `scripts/build_dos_image.py --download`
- **v86** (MIT): `npm i v86` pulls the WASM/JS/ROM assets
- **Monaco Editor** (MIT): `npm i monaco-editor` pulls the worker/bundle

These are fetched locally; the repository only contains the integration code.

<div align="center">

### Built with obsession by **Salik Ahmad** 🤖

<p>
  <a href="https://salikahmad.vercel.app/" target="_blank">
    <img src="https://img.shields.io/badge/Website-salikahmad.vercel.app-818CF8?style=for-the-badge&logo=vercel&logoColor=white&labelColor=0d0d0d" alt="Website" />
  </a>
  <a href="https://www.linkedin.com/in/salik-ahmad-programmer/" target="_blank">
    <img src="https://img.shields.io/badge/LinkedIn-Salik%20Ahmad-0A66C2?style=for-the-badge&logo=linkedin&logoColor=white&labelColor=0d0d0d" alt="LinkedIn" />
  </a>
  <a href="https://github.com/SalikAhmad702" target="_blank">
    <img src="https://img.shields.io/badge/GitHub-SalikAhmad702-181717?style=for-the-badge&logo=github&logoColor=white&labelColor=0d0d0d" alt="GitHub" />
  </a>
</p>

<br/>

<a href="https://salikahmad.vercel.app/">
  <img src="https://readme-typing-svg.herokuapp.com?font=JetBrains+Mono&size=16&duration=4000&pause=1000&color=818CF8&center=true&vCenter=true&width=700&lines=AI%2FML+Engineer;Game+%26+Systems+Programming+Enthusiast;Multimodal+RAG+Architect;Copyright+©+2026+Salik+Ahmad." alt="Footer Typing" />
</a>

<br/>

<img src="https://capsule-render.vercel.app/api?type=shark&color=0:0f0c29,50:302b63,100:24243e&height=140&section=footer" width="100%"/>

</div>
