import {
  WORLD,
  advanceGame,
  createGame,
  cycleWeapon,
  deploy,
  finishRun,
  loadCareer,
  loadSettings,
  nextLevel,
  saveCareer,
  saveSettings,
  setGamePhase,
  activateDash,
} from "./game-core.mjs";

const canvas = document.querySelector("#arena");
const ctx = canvas.getContext("2d");
const overlay = document.querySelector("#overlay");
const hud = document.querySelector("#hud");
const pauseButton = document.querySelector("#pause-button");
const soundButton = document.querySelector("#sound-toggle");
const touchControls = document.querySelector("#touch-controls");
const missionLabel = document.querySelector("#mission-label");
const clockLabel = document.querySelector("#clock-label");
const healthBar = document.querySelector("#health-bar");
const healthValue = document.querySelector("#health-value");
const scoreValue = document.querySelector("#score-value");
const levelValue = document.querySelector("#level-value");
const weaponValue = document.querySelector("#weapon-value");
const powerValue = document.querySelector("#power-value");
const dashValue = document.querySelector("#dash-value");
const bossHud = document.querySelector("#boss-hud");
const bossHealthBar = document.querySelector("#boss-health-bar");
const bossHealthValue = document.querySelector("#boss-health-value");

const state = {
  career: loadCareer(),
  settings: loadSettings(),
  game: null,
  screen: "home",
  keys: new Set(),
  lastFrame: 0,
  hudTimer: 0,
  lastPhase: null,
  runSaved: false,
  audio: null,
};

const COLORS = {
  scout: "#b1d469",
  heavy: "#d18b53",
  sniper: "#75bdc5",
  tactical: "#bd8fc7",
  boss: "#d56c4e",
  player: "#9fc862",
};

function accuracy(career) {
  return career.shotsFired
    ? Math.min(100, Math.round((career.shotsHit / career.shotsFired) * 100))
    : 0;
}

function formatTime(seconds) {
  const whole = Math.floor(seconds);
  return `${String(Math.floor(whole / 60)).padStart(2, "0")}:${String(whole % 60).padStart(2, "0")}`;
}

function screenMarkup(screen) {
  if (screen === "home") {
    return `
      <article class="menu-card">
        <p class="eyebrow">TACTICAL ARMORED COMBAT · FIELD 01</p>
        <h1>IRONFRONT</h1>
        <p class="lead">Break the opposing line. Read the battlefield, manage your systems, and hold the arena through escalating waves of armor.</p>
        <div class="briefing-grid">
          <div><span>CAMPAIGN</span><b>6 sectors</b></div>
          <div><span>SURVIVAL</span><b>Endless waves</b></div>
          <div><span>COMMAND</span><b>One tank. No backup.</b></div>
        </div>
        <div class="menu-actions">
          <button class="action primary" data-action="start" data-mode="campaign">Deploy campaign</button>
          <button class="action" data-action="start" data-mode="survival">Survival run</button>
          <button class="action ghost" data-action="stats">Pilot record</button>
          <button class="action ghost" data-action="instructions">Field manual</button>
          <button class="action ghost" data-action="settings">Settings</button>
        </div>
      </article>`;
  }
  if (screen === "intro") {
    const boss = state.game?.enemies.some((enemy) => enemy.boss);
    return `
      <article class="menu-card">
        <p class="eyebrow">${state.game?.mode === "survival" ? "SURVIVAL OPERATIONS" : "CAMPAIGN BRIEFING"}</p>
        <h2>SECTOR ${String(state.game?.level ?? 1).padStart(2, "0")}</h2>
        <p class="lead">${boss ? "Hostile command armor confirmed. Expect a rotating barrage—watch for the targeting flare and keep moving." : "Enemy armor is moving into the sector. Use cover, break destructible barriers, and keep your escape lane open."}</p>
        <div class="briefing-grid">
          <div><span>THREAT LEVEL</span><b>${["LOW", "GUARDED", "ELEVATED", "SEVERE"][Math.min(3, Math.floor(((state.game?.level ?? 1) - 1) / 2))]}</b></div>
          <div><span>ARENA LAYOUT</span><b>${["RAVINE", "CHECKPOINT", "RUINS", "CROSSING"][(Math.max(1, state.game?.level ?? 1) - 1) % 4]}</b></div>
          <div><span>HOSTILE UNITS</span><b>${state.game?.enemies.length ?? 0}${boss ? " + BOSS" : ""}</b></div>
        </div>
        <div class="menu-actions"><button class="action primary" data-action="deploy">Enter sector</button></div>
      </article>`;
  }
  if (screen === "clear") {
    return `
      <article class="menu-card">
        <p class="eyebrow">SECTOR SECURED</p>
        <h2>LINE BROKEN</h2>
        <p class="lead">Hostile armor neutralized. Take a moment to regroup; your hull is partially repaired before the next deployment.</p>
        <div class="briefing-grid">
          <div><span>SECTOR SCORE</span><b>${state.game.score.toLocaleString()}</b></div>
          <div><span>TOTAL KILLS</span><b>${state.game.kills}</b></div>
          <div><span>NEXT SECTOR</span><b>${String(state.game.level + 1).padStart(2, "0")}</b></div>
        </div>
        <div class="menu-actions"><button class="action primary" data-action="next">Deploy next sector</button><button class="action ghost" data-action="home">Return to base</button></div>
      </article>`;
  }
  if (screen === "pause") {
    return `
      <article class="menu-card compact">
        <p class="eyebrow">COMBAT SUSPENDED</p>
        <h2>PAUSED</h2>
        <p class="lead">The field is frozen. Reposition your plan before returning to combat.</p>
        <div class="menu-actions"><button class="action primary" data-action="resume">Resume combat</button><button class="action" data-action="settings">Settings</button><button class="action ghost" data-action="home">Return to base</button></div>
      </article>`;
  }
  if (screen === "gameover") {
    return `
      <article class="menu-card compact">
        <p class="eyebrow">UNIT LOST · AFTER ACTION REPORT</p>
        <h2>MISSION ENDED</h2>
        <div class="stats-grid">
          <div><span>MISSION SCORE</span><b>${state.game.score.toLocaleString()}</b></div>
          <div><span>HOSTILES DEFEATED</span><b>${state.game.kills}</b></div>
          <div><span>SECTORS CLEARED</span><b>${state.game.runLevels}</b></div>
        </div>
        <div class="menu-actions"><button class="action primary" data-action="restart">Run it back</button><button class="action ghost" data-action="stats">Pilot record</button><button class="action ghost" data-action="home">Return to base</button></div>
      </article>`;
  }
  if (screen === "victory") {
    return `
      <article class="menu-card compact">
        <p class="eyebrow">CAMPAIGN COMPLETE · COMMAND RECOGNITION</p>
        <h2>ARENA LIBERATED</h2>
        <p class="lead">The final command tank is down. Your sector record has been secured.</p>
        <div class="stats-grid">
          <div><span>FINAL SCORE</span><b>${state.game.score.toLocaleString()}</b></div>
          <div><span>HOSTILES DEFEATED</span><b>${state.game.kills}</b></div>
          <div><span>ACCURACY</span><b>${accuracy(state.game.career)}%</b></div>
        </div>
        <div class="menu-actions"><button class="action primary" data-action="restart">New campaign</button><button class="action ghost" data-action="stats">Pilot record</button><button class="action ghost" data-action="home">Return to base</button></div>
      </article>`;
  }
  if (screen === "stats") {
    const c = state.career;
    return `
      <article class="menu-card compact">
        <p class="eyebrow">PERSISTENT CAREER RECORD</p>
        <h2>PILOT STATISTICS</h2>
        <div class="stats-grid">
          <div><span>PERSONAL BEST</span><b>${c.highScore.toLocaleString()}</b></div>
          <div><span>HOSTILES DEFEATED</span><b>${c.enemiesDefeated.toLocaleString()}</b></div>
          <div><span>SECTORS CLEARED</span><b>${c.levelsCompleted.toLocaleString()}</b></div>
          <div><span>TIME IN COMBAT</span><b>${formatTime(c.survivalSeconds)}</b></div>
          <div><span>SHOTS FIRED</span><b>${c.shotsFired.toLocaleString()}</b></div>
          <div><span>SHOOTING ACCURACY</span><b>${accuracy(c)}%</b><div class="progress-track"><i style="width:${accuracy(c)}%"></i></div></div>
        </div>
        <div class="menu-actions"><button class="action primary" data-action="home">Return to base</button></div>
      </article>`;
  }
  if (screen === "instructions") {
    return `
      <article class="menu-card compact">
        <p class="eyebrow">FIELD MANUAL · CONTROLS & THREATS</p>
        <h2>READ THE FIELD</h2>
        <ul class="text-list">
          <li><strong>WASD / ARROWS</strong> move and aim. <strong>SPACE</strong> fires while held.</li>
          <li><strong>C</strong> cycles standard, spread, and piercing weapons. Pickups grant health, rapid fire, shield, spread, piercing, or speed.</li>
          <li><strong>X</strong> dashes through danger on a cooldown. Destructible cover absorbs shots and can be cleared.</li>
          <li>Scouts rush, heavies absorb damage, snipers hold range, and tactical units flank. A bright target line means a shot is imminent.</li>
          <li>Boss tanks sweep a fan of rounds. Keep moving when the warning flare appears.</li>
        </ul>
        <div class="menu-actions"><button class="action primary" data-action="home">Understood</button></div>
      </article>`;
  }
  if (screen === "settings") {
    return `
      <article class="menu-card compact">
        <p class="eyebrow">SYSTEM CONFIGURATION</p>
        <h2>SETTINGS</h2>
        <p class="lead">Sound effects use the browser's built-in audio engine. Your setting stays on this device.</p>
        <div class="menu-actions">
          <button class="action primary" data-action="toggle-sound">Sound: ${state.settings.sound ? "On" : "Off"}</button>
          <button class="action ghost" data-action="settings-back">${state.game ? "Back to pause" : "Return to base"}</button>
        </div>
      </article>`;
  }
  return "";
}

function showScreen(screen) {
  state.screen = screen;
  const visible = screen !== "game";
  overlay.hidden = !visible;
  overlay.innerHTML = visible ? screenMarkup(screen) : "";
  const hasGame = Boolean(state.game);
  hud.hidden = !hasGame || !["game", "pause", "clear"].includes(screen);
  touchControls.hidden = screen !== "game";
  pauseButton.hidden = !hasGame || !["game", "pause"].includes(screen);
  pauseButton.textContent = screen === "pause" ? "RESUME" : "PAUSE";
  missionLabel.textContent = hasGame
    ? `${state.game.mode.toUpperCase()} OPERATIONS // SECTOR ${String(state.game.level).padStart(2, "0")}`
    : "FIELD COMMAND // STANDBY";
}

function startGame(mode) {
  state.game = createGame(mode, state.career);
  state.runSaved = false;
  state.lastPhase = "intro";
  showScreen("intro");
  updateHud();
}

function saveRun() {
  if (!state.game || state.runSaved) return;
  state.career = finishRun(state.game, state.career);
  state.game.career = { ...state.career };
  state.runSaved = true;
  saveCareer(state.career);
}

function openHome() {
  if (state.game && !state.runSaved) saveRun();
  state.game = null;
  state.keys.clear();
  state.lastPhase = null;
  showScreen("home");
}

function pauseGame() {
  if (!state.game || state.screen !== "game") return;
  setGamePhase(state.game, "paused");
  state.keys.clear();
  showScreen("pause");
}

function resumeGame() {
  if (!state.game) return;
  setGamePhase(state.game, "playing");
  state.lastPhase = "playing";
  showScreen("game");
}

function activateSound() {
  if (!state.settings.sound) return;
  try {
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) return;
    state.audio ??= new Audio();
    if (state.audio.state === "suspended") state.audio.resume();
    const oscillator = state.audio.createOscillator();
    const gain = state.audio.createGain();
    oscillator.type = "square";
    oscillator.frequency.value = 620;
    gain.gain.setValueAtTime(0.035, state.audio.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, state.audio.currentTime + 0.075);
    oscillator.connect(gain);
    gain.connect(state.audio.destination);
    oscillator.start();
    oscillator.stop(state.audio.currentTime + 0.08);
  } catch {
    // Audio is optional; the game remains playable when browser audio is unavailable.
  }
}

function playEvents(events) {
  if (events.some((event) => ["shoot", "hit", "pickup", "bossDown"].includes(event.type))) {
    activateSound();
  }
}

overlay.addEventListener("click", (event) => {
  const button = event.target.closest("[data-action]");
  if (!button) return;
  const action = button.dataset.action;
  if (action === "start") startGame(button.dataset.mode);
  else if (action === "deploy") {
    deploy(state.game);
    state.lastPhase = "playing";
    showScreen("game");
  } else if (action === "next") {
    nextLevel(state.game);
    state.lastPhase = state.game.phase;
    if (state.game.phase === "victory") {
      saveRun();
      showScreen("victory");
    } else {
      showScreen("intro");
    }
  } else if (action === "pause") pauseGame();
  else if (action === "resume") resumeGame();
  else if (action === "restart") startGame(state.game?.mode ?? "campaign");
  else if (action === "home") openHome();
  else if (action === "stats") showScreen("stats");
  else if (action === "instructions") showScreen("instructions");
  else if (action === "settings") showScreen("settings");
  else if (action === "settings-back") showScreen(state.game ? "pause" : "home");
  else if (action === "toggle-sound") {
    state.settings.sound = !state.settings.sound;
    saveSettings(state.settings);
    soundButton.textContent = state.settings.sound ? "SOUND ON" : "SOUND OFF";
    showScreen("settings");
  }
});

pauseButton.addEventListener("click", () => {
  if (state.screen === "pause") resumeGame();
  else pauseGame();
});

soundButton.addEventListener("click", () => {
  state.settings.sound = !state.settings.sound;
  saveSettings(state.settings);
  soundButton.textContent = state.settings.sound ? "SOUND ON" : "SOUND OFF";
  if (state.settings.sound) activateSound();
});

touchControls.addEventListener("pointerdown", (event) => {
  const button = event.target.closest("[data-touch-key], [data-touch-action]");
  if (!button || state.screen !== "game") return;
  event.preventDefault();
  button.setPointerCapture(event.pointerId);
  if (button.dataset.touchAction === "weapon") {
    cycleWeapon(state.game);
    updateHud();
  } else if (button.dataset.touchAction === "dash") {
    const { dx, dy } = directionInput();
    if (activateDash(state.game, dx, dy)) activateSound();
  } else {
    state.keys.add(button.dataset.touchKey);
  }
});

for (const eventName of ["pointerup", "pointercancel", "lostpointercapture"]) {
  touchControls.addEventListener(eventName, (event) => {
    const button = event.target.closest("[data-touch-key]");
    if (button) state.keys.delete(button.dataset.touchKey);
  });
}
soundButton.textContent = state.settings.sound ? "SOUND ON" : "SOUND OFF";

function directionInput() {
  const keys = state.keys;
  return {
    dx: Number(keys.has("d") || keys.has("arrowright")) - Number(keys.has("a") || keys.has("arrowleft")),
    dy: Number(keys.has("s") || keys.has("arrowdown")) - Number(keys.has("w") || keys.has("arrowup")),
  };
}

window.addEventListener("keydown", (event) => {
  const key = event.key.toLowerCase();
  if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(key)) {
    event.preventDefault();
  }
  if (state.screen === "intro" && (key === "enter" || key === " ")) {
    deploy(state.game);
    state.lastPhase = "playing";
    showScreen("game");
    return;
  }
  if (state.screen === "game" && key === "escape") {
    pauseGame();
    return;
  }
  if (state.screen === "pause" && (key === "escape" || key === "enter")) {
    resumeGame();
    return;
  }
  if (state.screen !== "game" || !state.game) return;
  state.keys.add(key);
  if (!event.repeat && key === "c") {
    cycleWeapon(state.game);
    activateSound();
    updateHud();
  }
  if (!event.repeat && key === "x") {
    const { dx, dy } = directionInput();
    if (activateDash(state.game, dx, dy)) activateSound();
  }
});

window.addEventListener("keyup", (event) => {
  state.keys.delete(event.key.toLowerCase());
});
window.addEventListener("blur", () => state.keys.clear());

function updateHud() {
  const game = state.game;
  if (!game) return;
  const p = game.player;
  healthBar.style.width = `${(p.hp / p.maxHp) * 100}%`;
  healthValue.textContent = String(Math.ceil(p.hp));
  scoreValue.textContent = String(game.score).padStart(6, "0");
  levelValue.textContent = String(game.level).padStart(2, "0");
  weaponValue.textContent = `WEAPON / ${p.weapon.toUpperCase()}`;
  powerValue.textContent = p.power
    ? `${p.power.toUpperCase()} / ${Math.ceil(p.powerTime)}S`
    : "NO ACTIVE SYSTEM";
  dashValue.textContent = p.dashCooldown > 0
    ? `DASH / ${p.dashCooldown.toFixed(1)}S`
    : "DASH / READY";
  const boss = game.enemies.find((enemy) => enemy.boss);
  bossHud.hidden = !boss;
  if (boss) {
    const percent = Math.max(0, (boss.hp / boss.maxHp) * 100);
    bossHealthBar.style.width = `${percent}%`;
    bossHealthValue.textContent = `${Math.ceil(percent)}%`;
  }
  clockLabel.textContent = formatTime(game.elapsed);
}

function drawBackground() {
  const gradient = ctx.createLinearGradient(0, 0, WORLD.width, WORLD.height);
  gradient.addColorStop(0, "#25332b");
  gradient.addColorStop(0.55, "#1c2a25");
  gradient.addColorStop(1, "#24312a");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, WORLD.width, WORLD.height);
  ctx.strokeStyle = "#b8cf9b0a";
  ctx.lineWidth = 1;
  for (let x = 20; x < WORLD.width; x += 48) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, WORLD.height);
    ctx.stroke();
  }
  for (let y = 44; y < WORLD.height; y += 48) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(WORLD.width, y);
    ctx.stroke();
  }
  ctx.strokeStyle = "#c5d5a022";
  ctx.strokeRect(10, 42, WORLD.width - 20, WORLD.height - 54);
  ctx.fillStyle = "#d4dfcb";
  ctx.globalAlpha = 0.08;
  for (let i = 0; i < 54; i += 1) {
    const x = (i * 197 + 31) % WORLD.width;
    const y = (i * 83 + 17) % WORLD.height;
    ctx.fillRect(x, y, i % 4 === 0 ? 2 : 1, 1);
  }
  ctx.globalAlpha = 1;
}

function drawWall(wall) {
  if (wall.hp <= 0) return;
  const ratio = wall.hp / wall.maxHp;
  const g = ctx.createLinearGradient(wall.x, wall.y, wall.x, wall.y + wall.h);
  g.addColorStop(0, "#9a7952");
  g.addColorStop(0.16, "#645541");
  g.addColorStop(1, "#3b4336");
  ctx.fillStyle = g;
  ctx.fillRect(wall.x, wall.y, wall.w, wall.h);
  ctx.strokeStyle = "#cfad70";
  ctx.globalAlpha = 0.35;
  ctx.strokeRect(wall.x + 0.5, wall.y + 0.5, wall.w - 1, wall.h - 1);
  ctx.globalAlpha = 1;
  ctx.fillStyle = "#171e1b";
  for (let x = wall.x + 8; x < wall.x + wall.w - 4; x += 17) {
    ctx.fillRect(x, wall.y + 4, 2, Math.max(3, wall.h - 8));
  }
  if (ratio < 0.7) {
    ctx.strokeStyle = "#171917";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(wall.x + wall.w * 0.35, wall.y + wall.h * 0.18);
    ctx.lineTo(wall.x + wall.w * 0.53, wall.y + wall.h * 0.54);
    ctx.lineTo(wall.x + wall.w * 0.42, wall.y + wall.h * 0.81);
    ctx.stroke();
  }
  ctx.fillStyle = "#d1b27b";
  ctx.globalAlpha = 0.7;
  ctx.fillRect(wall.x + 5, wall.y + 4, wall.w * ratio * 0.28, 2);
  ctx.globalAlpha = 1;
}

function drawTank(tank, color, player = false) {
  const cx = tank.x + tank.w / 2;
  const cy = tank.y + tank.h / 2;
  const size = Math.min(tank.w, tank.h);
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(tank.angle ?? tank.dir);
  ctx.shadowColor = "#0008";
  ctx.shadowBlur = player ? 12 : 8;
  ctx.shadowOffsetY = 4;
  ctx.fillStyle = "#17201c";
  ctx.fillRect(-size * 0.49, -size * 0.46, size * 0.98, size * 0.2);
  ctx.fillRect(-size * 0.49, size * 0.26, size * 0.98, size * 0.2);
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;
  ctx.fillStyle = color;
  ctx.fillRect(-size * 0.39, -size * 0.36, size * 0.76, size * 0.72);
  ctx.fillStyle = player ? "#c4de83" : "#dfc080";
  ctx.fillRect(-size * 0.18, -size * 0.21, size * 0.38, size * 0.42);
  ctx.fillStyle = "#d6dfc7";
  ctx.fillRect(size * 0.04, -size * 0.075, size * 0.51, size * 0.15);
  ctx.fillStyle = "#101817";
  ctx.fillRect(size * 0.46, -size * 0.12, size * 0.12, size * 0.24);
  ctx.strokeStyle = "#e3e5cd77";
  ctx.lineWidth = 1.5;
  ctx.strokeRect(-size * 0.39, -size * 0.36, size * 0.76, size * 0.72);
  ctx.restore();
  if (player && tank.invulnerable > 0 && Math.floor(tank.invulnerable * 18) % 2 === 0) {
    ctx.strokeStyle = "#e6f4a9";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, size * 0.68, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function drawEnemyWarning(enemy, player) {
  if (!enemy.warning) return;
  const e = { x: enemy.x + enemy.w / 2, y: enemy.y + enemy.h / 2 };
  const p = { x: player.x + player.w / 2, y: player.y + player.h / 2 };
  ctx.save();
  ctx.setLineDash([8, 8]);
  ctx.strokeStyle = enemy.boss ? "#ffb65caa" : "#f36a58a0";
  ctx.lineWidth = enemy.boss ? 3 : 2;
  ctx.beginPath();
  ctx.moveTo(e.x, e.y);
  ctx.lineTo(p.x, p.y);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.strokeStyle = enemy.boss ? "#ffc069" : "#f17c67";
  ctx.beginPath();
  ctx.arc(p.x, p.y, enemy.boss ? 15 : 10, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

function drawEnemy(enemy) {
  const color = enemy.boss ? COLORS.boss : COLORS[enemy.type];
  if (enemy.hitFlash > 0) {
    drawTank(enemy, "#fff3d4");
  } else {
    drawTank(enemy, color);
  }
  if (!enemy.boss) {
    const width = 34;
    const x = enemy.x + enemy.w / 2 - width / 2;
    const y = enemy.y - 9;
    ctx.fillStyle = "#121818";
    ctx.fillRect(x, y, width, 4);
    ctx.fillStyle = enemy.type === "heavy" ? "#d28c55" : "#b4d676";
    ctx.fillRect(x, y, width * Math.max(0, enemy.hp / enemy.maxHp), 4);
  }
  if (enemy.warning) {
    ctx.fillStyle = "#ffe38a";
    ctx.beginPath();
    ctx.arc(enemy.x + enemy.w / 2, enemy.y - 10, 3.5, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawPickup(pickup, time) {
  const colors = {
    health: "#9dd77c",
    rapid: "#f0bf62",
    shield: "#7cbde0",
    spread: "#d19ce0",
    pierce: "#f18c68",
    speed: "#c5e174",
    weapon: "#ffffff",
  };
  const icons = { health: "+", rapid: "R", shield: "S", spread: "3", pierce: "P", speed: "»", weapon: "W" };
  const pulse = 1 + Math.sin(time * 5 + pickup.x) * 0.08;
  const size = pickup.w * pulse;
  ctx.save();
  ctx.translate(pickup.x + pickup.w / 2, pickup.y + pickup.h / 2);
  ctx.rotate(Math.PI / 4);
  ctx.shadowColor = colors[pickup.type];
  ctx.shadowBlur = 18;
  ctx.fillStyle = "#1a2522";
  ctx.fillRect(-size / 2, -size / 2, size, size);
  ctx.strokeStyle = colors[pickup.type];
  ctx.lineWidth = 2;
  ctx.strokeRect(-size / 2, -size / 2, size, size);
  ctx.restore();
  ctx.fillStyle = colors[pickup.type];
  ctx.font = "800 14px Segoe UI, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(icons[pickup.type] ?? "?", pickup.x + pickup.w / 2, pickup.y + pickup.h / 2);
}

function drawGame(game) {
  drawBackground();
  const offset = game.shake > 0 ? (Math.random() - 0.5) * game.shake * 28 : 0;
  ctx.save();
  ctx.translate(offset, -offset * 0.6);
  for (const wall of game.walls) drawWall(wall);
  for (const pickup of game.pickups) drawPickup(pickup, game.elapsed);
  for (const enemy of game.enemies) drawEnemyWarning(enemy, game.player);
  for (const bullet of game.bullets) {
    ctx.fillStyle = bullet.owner === "player" ? "#ffe28a" : "#ff765f";
    ctx.shadowColor = ctx.fillStyle;
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.arc(bullet.x, bullet.y, bullet.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
  }
  for (const particle of game.particles) {
    ctx.globalAlpha = Math.min(1, particle.life / 0.18);
    ctx.fillStyle = particle.color;
    ctx.fillRect(particle.x, particle.y, particle.size, particle.size);
  }
  ctx.globalAlpha = 1;
  for (const enemy of game.enemies) drawEnemy(enemy);
  drawTank(game.player, COLORS.player, true);
  ctx.restore();
}

function updateScreenFromPhase() {
  if (!state.game || state.game.phase === state.lastPhase) return;
  state.lastPhase = state.game.phase;
  if (state.game.phase === "clear") {
    state.career = { ...state.game.career };
    saveCareer(state.career);
    showScreen("clear");
  } else if (state.game.phase === "gameover") {
    saveRun();
    showScreen("gameover");
  } else if (state.game.phase === "victory") {
    saveRun();
    showScreen("victory");
  }
}

function frame(timestamp) {
  const dt = state.lastFrame ? Math.min(0.05, (timestamp - state.lastFrame) / 1000) : 0;
  state.lastFrame = timestamp;
  if (state.game && state.screen === "game") {
    const { dx, dy } = directionInput();
    advanceGame(state.game, dt, {
      dx,
      dy,
      fire: state.keys.has(" ") || state.keys.has("fire"),
    });
    playEvents(state.game.events);
    updateScreenFromPhase();
    state.hudTimer += dt;
    if (state.hudTimer > 0.1) {
      updateHud();
      state.hudTimer = 0;
    }
  }
  if (state.game) drawGame(state.game);
  else drawBackground();
  requestAnimationFrame(frame);
}

showScreen("home");
requestAnimationFrame(frame);
