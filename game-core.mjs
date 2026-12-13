export const WORLD = Object.freeze({ width: 960, height: 600 });
export const TANK_SIZE = 28;
export const CAREER_KEY = "ironfront.career.v1";

const TYPES = Object.freeze({
  scout: { hp: 34, speed: 154, fireRate: 1.45, damage: 10, radius: 11 },
  heavy: { hp: 112, speed: 75, fireRate: 2.25, damage: 20, radius: 16 },
  sniper: { hp: 48, speed: 88, fireRate: 2.05, damage: 16, radius: 12 },
  tactical: { hp: 61, speed: 112, fireRate: 1.72, damage: 13, radius: 13 },
});

const PICKUPS = ["health", "rapid", "shield", "spread", "pierce", "speed"];

export function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

export function overlaps(a, b) {
  return (
    a.x < b.x + b.w &&
    a.x + a.w > b.x &&
    a.y < b.y + b.h &&
    a.y + a.h > b.y
  );
}

export function createCareer() {
  return {
    highScore: 0,
    enemiesDefeated: 0,
    levelsCompleted: 0,
    survivalSeconds: 0,
    shotsFired: 0,
    shotsHit: 0,
    runs: 0,
  };
}

export function loadCareer(storage = globalThis.localStorage) {
  const empty = createCareer();
  try {
    const saved = JSON.parse(storage?.getItem(CAREER_KEY) ?? "null");
    if (!saved || typeof saved !== "object") return empty;
    for (const key of Object.keys(empty)) {
      if (Number.isFinite(saved[key]) && saved[key] >= 0) {
        empty[key] = Math.floor(saved[key]);
      }
    }
    return empty;
  } catch {
    return empty;
  }
}

export function saveCareer(career, storage = globalThis.localStorage) {
  try {
    storage?.setItem(CAREER_KEY, JSON.stringify(career));
    return Boolean(storage);
  } catch {
    return false;
  }
}

export function loadSettings(storage = globalThis.localStorage) {
  try {
    const saved = JSON.parse(storage?.getItem(`${CAREER_KEY}.settings`) ?? "null");
    return { sound: saved?.sound !== false };
  } catch {
    return { sound: true };
  }
}

export function saveSettings(settings, storage = globalThis.localStorage) {
  try {
    storage?.setItem(`${CAREER_KEY}.settings`, JSON.stringify(settings));
    return Boolean(storage);
  } catch {
    return false;
  }
}

const LAYOUTS = [
  [
    [300, 112, 30, 150],
    [500, 300, 180, 28],
    [250, 390, 118, 26],
    [704, 118, 28, 122],
  ],
  [
    [214, 196, 128, 28],
    [618, 196, 128, 28],
    [214, 380, 128, 28],
    [618, 380, 128, 28],
    [458, 90, 28, 102],
    [458, 408, 28, 102],
  ],
  [
    [176, 128, 28, 142],
    [756, 128, 28, 142],
    [176, 350, 28, 142],
    [756, 350, 28, 142],
    [418, 256, 124, 28],
  ],
  [
    [286, 128, 28, 104],
    [646, 368, 28, 104],
    [400, 180, 140, 26],
    [400, 394, 140, 26],
    [244, 320, 94, 24],
    [622, 254, 94, 24],
  ],
];

export function createArena(level) {
  return LAYOUTS[(Math.max(1, level) - 1) % LAYOUTS.length].map(
    ([x, y, w, h], index) => ({
      id: `${level}-${index}`,
      x,
      y,
      w,
      h,
      hp: 3,
      maxHp: 3,
      destructible: true,
    }),
  );
}

function createPlayer() {
  return {
    x: 68,
    y: WORLD.height / 2 - TANK_SIZE / 2,
    w: TANK_SIZE,
    h: TANK_SIZE,
    dir: 0,
    hp: 100,
    maxHp: 100,
    speed: 194,
    invulnerable: 0,
    fireCooldown: 0,
    weapon: "standard",
    power: null,
    powerTime: 0,
    dashCooldown: 0,
    dashTime: 0,
  };
}

export function createGame(mode = "campaign", career = createCareer()) {
  const game = {
    mode,
    phase: "intro",
    level: 1,
    score: 0,
    elapsed: 0,
    levelElapsed: 0,
    kills: 0,
    runLevels: 0,
    player: createPlayer(),
    enemies: [],
    bullets: [],
    walls: [],
    pickups: [],
    particles: [],
    career: { ...career },
    events: [],
    rngSeed: 0x7f4a7c15,
    shake: 0,
  };
  spawnWave(game);
  return game;
}

export function spawnWave(game) {
  game.walls = createArena(game.level);
  game.bullets = [];
  game.pickups = [];
  game.particles = [];
  game.levelElapsed = 0;
  game.player.x = 68;
  game.player.y = WORLD.height / 2 - TANK_SIZE / 2;
  game.player.invulnerable = 1.2;
  const finalBoss = game.mode === "campaign" && game.level === 6;
  const bossWave =
    finalBoss ||
    (game.mode === "survival" && game.level % 5 === 0) ||
    (game.mode === "campaign" && game.level === 3);
  const count = Math.min(3 + game.level, game.mode === "campaign" ? 9 : 12);
  const ordinaryCount = bossWave ? Math.max(1, Math.floor(count / 2)) : count;
  game.enemies = [];
  for (let i = 0; i < ordinaryCount; i += 1) {
    const type = ["scout", "heavy", "sniper", "tactical"][
      (i + game.level - 1) % 4
    ];
    const side = i % 2;
    const row = Math.floor(i / 2);
    game.enemies.push(createEnemy(type, i, {
      x: WORLD.width - 92 - side * 115,
      y: 82 + row * 116,
    }, game.level));
  }
  if (bossWave) {
    game.enemies.push(createEnemy("heavy", 99, {
      x: WORLD.width - 130,
      y: WORLD.height / 2 - 30,
    }, game.level, true));
  }
  game.phase = "intro";
}

function createEnemy(type, index, position, level, boss = false) {
  const spec = TYPES[type];
  const scale = 1 + Math.max(0, level - 1) * 0.085;
  return {
    id: `${level}-${index}`,
    type,
    x: position.x,
    y: position.y,
    w: boss ? 58 : TANK_SIZE,
    h: boss ? 58 : TANK_SIZE,
    hp: boss ? 300 + level * 22 : Math.round(spec.hp * scale),
    maxHp: boss ? 300 + level * 22 : Math.round(spec.hp * scale),
    speed: spec.speed * (1 + Math.min(level - 1, 10) * 0.025),
    fireRate: Math.max(0.82, spec.fireRate - Math.min(level - 1, 12) * 0.045),
    damage: spec.damage + Math.floor((level - 1) / 3) * 2,
    radius: spec.radius,
    boss,
    fireTimer: 0.65 + ((index * 17 + level * 11) % 70) / 100,
    warning: false,
    angle: Math.PI,
    stuckTime: 0,
    strafe: index % 2 === 0 ? 1 : -1,
    pattern: 0,
    hitFlash: 0,
  };
}

function random(game) {
  let x = game.rngSeed >>> 0;
  x ^= x << 13;
  x ^= x >>> 17;
  x ^= x << 5;
  game.rngSeed = x >>> 0;
  return game.rngSeed / 0x100000000;
}

function emit(game, type, data = {}) {
  game.events.push({ type, ...data });
}

function moveWithWalls(entity, dx, dy, walls, others = [], speedScale = 1) {
  if (Math.abs(dx) + Math.abs(dy) < 0.0001) return false;
  const oldX = entity.x;
  const oldY = entity.y;
  const tryMove = (x, y) => {
    if (Math.abs(x - oldX) + Math.abs(y - oldY) < 0.0001) return false;
    entity.x = clamp(x, 12, WORLD.width - entity.w - 12);
    entity.y = clamp(y, 48, WORLD.height - entity.h - 12);
    return (
      !walls.some((wall) => wall.hp > 0 && overlaps(entity, wall)) &&
      !others.some((other) => other !== entity && overlaps(entity, other))
    );
  };
  if (tryMove(oldX + dx * speedScale, oldY + dy * speedScale)) return true;
  entity.x = oldX;
  entity.y = oldY;
  if (tryMove(oldX + dx * speedScale, oldY)) return true;
  entity.x = oldX;
  entity.y = oldY;
  if (tryMove(oldX, oldY + dy * speedScale)) return true;
  entity.x = oldX;
  entity.y = oldY;
  return false;
}

function center(entity) {
  return { x: entity.x + entity.w / 2, y: entity.y + entity.h / 2 };
}

function fireBullet(game, owner, angle, damage, options = {}) {
  const origin = center(owner);
  const speed = options.speed ?? (owner === game.player ? 530 : 270);
  game.bullets.push({
    x: origin.x,
    y: origin.y,
    vx: Math.cos(angle) * speed,
    vy: Math.sin(angle) * speed,
    damage,
    owner: owner === game.player ? "player" : "enemy",
    radius: options.radius ?? 4,
    pierce: options.pierce ?? 0,
    ttl: 3.2,
    hitIds: new Set(),
  });
  if (owner === game.player) {
    game.career.shotsFired += 1;
    emit(game, "shoot");
  }
}

export function firePlayerWeapon(game) {
  const p = game.player;
  if (p.fireCooldown > 0 || game.phase !== "playing") return false;
  const angle = p.dir;
  const rapid = p.power === "rapid";
  const piercing = p.weapon === "pierce" || p.power === "pierce";
  const spread = p.weapon === "spread" || p.power === "spread";
  p.fireCooldown = rapid ? 0.085 : 0.24;
  if (spread) {
    for (const offset of [-0.24, 0, 0.24]) {
      fireBullet(game, p, angle + offset, 21, {
        speed: 520,
        pierce: piercing ? 2 : 0,
        radius: 3.5,
      });
    }
  } else {
    fireBullet(game, p, angle, piercing ? 42 : 30, {
      speed: rapid ? 640 : 530,
      pierce: piercing ? 2 : 0,
      radius: 4,
    });
  }
  return true;
}

export function cycleWeapon(game) {
  const weapons = ["standard", "spread", "pierce"];
  game.player.weapon =
    weapons[(weapons.indexOf(game.player.weapon) + 1) % weapons.length];
  emit(game, "switch");
  return game.player.weapon;
}

export function collectPickup(game, pickup) {
  const p = game.player;
  if (pickup.type === "health") {
    p.hp = Math.min(p.maxHp, p.hp + 35);
  } else if (pickup.type === "weapon") {
    cycleWeapon(game);
  } else {
    p.power = pickup.type;
    p.powerTime = pickup.type === "shield" ? 9 : 12;
  }
  emit(game, "pickup", { pickup: pickup.type });
}

export function activateDash(game, dx = Math.cos(game.player.dir), dy = Math.sin(game.player.dir)) {
  const p = game.player;
  if (p.dashCooldown > 0 || game.phase !== "playing") return false;
  let length = Math.hypot(dx, dy);
  if (length === 0) {
    dx = Math.cos(p.dir);
    dy = Math.sin(p.dir);
    length = 1;
  }
  const moved = moveWithWalls(
    p,
    (dx / length) * 138,
    (dy / length) * 138,
    game.walls,
    game.enemies,
  );
  if (!moved) return false;
  p.dashCooldown = 3.5;
  p.dashTime = 0.22;
  p.invulnerable = Math.max(p.invulnerable, 0.26);
  emit(game, "dash");
  return true;
}

function damagePlayer(game, amount) {
  const p = game.player;
  if (p.invulnerable > 0 || game.phase !== "playing") return;
  if (p.power === "shield" && p.powerTime > 0) {
    p.powerTime = 0;
    p.power = null;
  } else {
    p.hp = Math.max(0, p.hp - amount);
  }
  p.invulnerable = 0.72;
  game.shake = 0.18;
  emit(game, "hit");
  if (p.hp <= 0) {
    game.phase = "gameover";
    emit(game, "end");
  }
}

function spawnParticles(game, x, y, color, count = 10, scale = 1) {
  for (let i = 0; i < count; i += 1) {
    const angle = random(game) * Math.PI * 2;
    const speed = (35 + random(game) * 180) * scale;
    game.particles.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      life: 0.25 + random(game) * 0.55,
      maxLife: 0.8,
      size: (2 + random(game) * 4) * scale,
      color,
    });
  }
}

function dropPickup(game, x, y) {
  if (game.kills % 2 !== 0) return;
  const type = PICKUPS[(game.kills / 2 - 1) % PICKUPS.length];
  game.pickups.push({ x: x - 11, y: y - 11, w: 22, h: 22, type, life: 12 });
}

function destroyEnemy(game, enemy) {
  game.score += enemy.boss ? 2500 : enemy.type === "heavy" ? 260 : 150;
  game.kills += 1;
  game.career.enemiesDefeated += 1;
  const at = center(enemy);
  spawnParticles(game, at.x, at.y, enemy.boss ? "#ffb54b" : "#ff755e",
    enemy.boss ? 48 : 18, enemy.boss ? 1.8 : 1);
  dropPickup(game, at.x, at.y);
  emit(game, enemy.boss ? "bossDown" : "explode");
}

function aimAt(from, to) {
  const a = center(from);
  const b = center(to);
  return Math.atan2(b.y - a.y, b.x - a.x);
}

function updateEnemies(game, dt) {
  const player = game.player;
  const pc = center(player);
  for (const enemy of game.enemies) {
    const ec = center(enemy);
    let dx = pc.x - ec.x;
    let dy = pc.y - ec.y;
    const distance = Math.hypot(dx, dy) || 1;
    dx /= distance;
    dy /= distance;
    let moveX = dx;
    let moveY = dy;
    if (enemy.type === "sniper") {
      const desired = 330;
      const approach = distance > desired + 35 ? 1 : distance < desired - 35 ? -1 : 0;
      moveX = dx * approach - dy * enemy.strafe * 0.45;
      moveY = dy * approach + dx * enemy.strafe * 0.45;
    } else if (enemy.type === "tactical") {
      const orbit = distance > 250 ? 0.65 : -0.18;
      moveX = dx * orbit - dy * enemy.strafe * 0.9;
      moveY = dy * orbit + dx * enemy.strafe * 0.9;
    }
    for (const other of game.enemies) {
      if (other === enemy) continue;
      const oc = center(other);
      const sx = ec.x - oc.x;
      const sy = ec.y - oc.y;
      const separation = Math.hypot(sx, sy);
      if (separation > 0 && separation < 76) {
        moveX += (sx / separation) * (76 - separation) / 76;
        moveY += (sy / separation) * (76 - separation) / 76;
      }
    }
    const length = Math.hypot(moveX, moveY);
    if (length > 0.05) {
      moveX /= length;
      moveY /= length;
      enemy.angle = Math.atan2(moveY, moveX);
      const stepX = moveX * enemy.speed * dt;
      const stepY = moveY * enemy.speed * dt;
      let moved = moveWithWalls(enemy, stepX, stepY, game.walls, game.enemies);
      if (!moved) {
        const side = enemy.strafe;
        moved =
          moveWithWalls(enemy, -moveY * enemy.speed * dt * side, moveX * enemy.speed * dt * side, game.walls, game.enemies) ||
          moveWithWalls(enemy, moveY * enemy.speed * dt * side, -moveX * enemy.speed * dt * side, game.walls, game.enemies);
      }
      enemy.stuckTime = moved ? 0 : enemy.stuckTime + dt;
      if (enemy.stuckTime > 0.8) {
        enemy.strafe *= -1;
        enemy.angle += Math.PI / 2;
        enemy.stuckTime = 0;
      }
    }
    enemy.fireTimer -= dt;
    enemy.warning = enemy.fireTimer < (enemy.boss ? 0.48 : 0.34);
    enemy.hitFlash = Math.max(0, enemy.hitFlash - dt);
    if (enemy.fireTimer <= 0) {
      const angle = aimAt(enemy, player);
      if (enemy.boss) {
        const sweep = enemy.pattern % 2 === 0 ? -1 : 1;
        for (let i = -2; i <= 2; i += 1) {
          fireBullet(game, enemy, angle + i * 0.2 * sweep, enemy.damage, {
            speed: 305,
            radius: 6,
          });
        }
        enemy.pattern += 1;
        enemy.fireTimer = enemy.fireRate * 1.05;
      } else {
        fireBullet(game, enemy, angle, enemy.damage, {
          speed: enemy.type === "sniper" ? 410 : 270,
          radius: enemy.type === "heavy" ? 6 : 4,
        });
        enemy.fireTimer = enemy.fireRate;
      }
      enemy.warning = false;
    }
    if (overlaps(enemy, player)) damagePlayer(game, enemy.damage);
  }
}

function updateBullets(game, dt) {
  const survivors = [];
  for (const bullet of game.bullets) {
    bullet.x += bullet.vx * dt;
    bullet.y += bullet.vy * dt;
    bullet.ttl -= dt;
    if (
      bullet.ttl <= 0 ||
      bullet.x < 0 ||
      bullet.x > WORLD.width ||
      bullet.y < 0 ||
      bullet.y > WORLD.height
    ) {
      continue;
    }
    const point = { x: bullet.x - bullet.radius, y: bullet.y - bullet.radius, w: bullet.radius * 2, h: bullet.radius * 2 };
    const wall = game.walls.find((item) => item.hp > 0 && overlaps(point, item));
    if (wall) {
      wall.hp -= 1;
      spawnParticles(game, bullet.x, bullet.y, "#e5aa5c", 5, 0.5);
      if (wall.hp <= 0) spawnParticles(game, bullet.x, bullet.y, "#b6854a", 16);
      continue;
    }
    if (bullet.owner === "player") {
      const target = game.enemies.find(
        (enemy) => enemy.hp > 0 && !bullet.hitIds.has(enemy.id) && overlaps(point, enemy),
      );
      if (target) {
        bullet.hitIds.add(target.id);
        target.hp -= bullet.damage;
        target.hitFlash = 0.12;
        game.career.shotsHit += 1;
        spawnParticles(game, bullet.x, bullet.y, "#ffd071", 5, 0.5);
        if (target.hp <= 0) {
          destroyEnemy(game, target);
          game.enemies = game.enemies.filter((enemy) => enemy.hp > 0);
        }
        if (bullet.pierce > 0) {
          bullet.pierce -= 1;
          survivors.push(bullet);
        }
      } else {
        survivors.push(bullet);
      }
    } else if (overlaps(point, game.player)) {
      damagePlayer(game, bullet.damage);
    } else {
      survivors.push(bullet);
    }
  }
  game.bullets = survivors;
}

function updatePickups(game, dt) {
  for (const pickup of game.pickups) pickup.life -= dt;
  game.pickups = game.pickups.filter((pickup) => pickup.life > 0);
  for (const pickup of [...game.pickups]) {
    if (!overlaps(pickup, game.player)) continue;
    collectPickup(game, pickup);
    game.pickups = game.pickups.filter((item) => item !== pickup);
  }
}

function updateParticles(game, dt) {
  for (const particle of game.particles) {
    particle.x += particle.vx * dt;
    particle.y += particle.vy * dt;
    particle.vx *= 0.97;
    particle.vy *= 0.97;
    particle.life -= dt;
  }
  game.particles = game.particles.filter((particle) => particle.life > 0);
}

export function advanceGame(game, dt, input = {}) {
  if (game.phase !== "playing") return game;
  dt = clamp(dt, 0, 0.05);
  game.elapsed += dt;
  game.levelElapsed += dt;
  game.career.survivalSeconds += dt;
  game.events = [];
  const p = game.player;
  p.invulnerable = Math.max(0, p.invulnerable - dt);
  p.fireCooldown = Math.max(0, p.fireCooldown - dt);
  p.dashCooldown = Math.max(0, p.dashCooldown - dt);
  p.dashTime = Math.max(0, p.dashTime - dt);
  if (p.powerTime > 0) {
    p.powerTime -= dt;
    if (p.powerTime <= 0) p.power = null;
  }
  if (input.dx || input.dy) {
    const length = Math.hypot(input.dx, input.dy) || 1;
    const dx = input.dx / length;
    const dy = input.dy / length;
    p.dir = Math.atan2(dy, dx);
    const speed = p.speed * (p.power === "speed" ? 1.48 : 1);
    moveWithWalls(p, dx * speed * dt, dy * speed * dt, game.walls);
  }
  if (input.dash) activateDash(game, input.dx || Math.cos(p.dir), input.dy || Math.sin(p.dir));
  if (input.fire) firePlayerWeapon(game);
  updateEnemies(game, dt);
  updateBullets(game, dt);
  updatePickups(game, dt);
  updateParticles(game, dt);
  game.shake = Math.max(0, game.shake - dt);
  if (game.enemies.length === 0 && game.phase === "playing") {
    game.runLevels += 1;
    game.career.levelsCompleted += 1;
    game.phase = "clear";
    emit(game, "levelClear");
  }
  if (game.phase !== "playing") {
    game.career.highScore = Math.max(game.career.highScore, game.score);
  }
  return game;
}

export function deploy(game) {
  if (game.phase === "intro") game.phase = "playing";
}

export function nextLevel(game) {
  if (game.phase !== "clear") return game;
  if (game.mode === "campaign" && game.level >= 6) {
    game.phase = "victory";
    return game;
  }
  game.level += 1;
  game.player.hp = Math.min(game.player.maxHp, game.player.hp + 15);
  spawnWave(game);
  return game;
}

export function finishRun(game, career = game.career) {
  const updated = {
    ...career,
    highScore: Math.max(career.highScore, game.score),
    enemiesDefeated: Math.max(career.enemiesDefeated, game.career.enemiesDefeated),
    levelsCompleted: Math.max(career.levelsCompleted, game.career.levelsCompleted),
    survivalSeconds: Math.floor(
      Math.max(career.survivalSeconds, game.career.survivalSeconds),
    ),
    shotsFired: Math.max(career.shotsFired, game.career.shotsFired),
    shotsHit: Math.max(career.shotsHit, game.career.shotsHit),
    runs: career.runs + 1,
  };
  return updated;
}

export function setGamePhase(game, phase) {
  game.phase = phase;
}
