import test from "node:test";
import assert from "node:assert/strict";

import {
  advanceGame,
  createArena,
  createCareer,
  createGame,
  cycleWeapon,
  deploy,
  firePlayerWeapon,
  finishRun,
  loadCareer,
  nextLevel,
  spawnWave,
  saveCareer,
  activateDash,
  collectPickup,
} from "../game-core.mjs";

test("campaign waves introduce all enemy roles and rotate destructible arenas", () => {
  const game = createGame("campaign");
  assert.deepEqual(new Set(game.enemies.map((enemy) => enemy.type)), new Set([
    "scout", "heavy", "sniper", "tactical",
  ]));
  assert.ok(game.walls.every((wall) => wall.destructible && wall.hp > 0));
  const layouts = [1, 2, 3, 4].map((level) =>
    createArena(level).map(({ x, y, w, h }) => [x, y, w, h]),
  );
  assert.equal(new Set(layouts.map((layout) => JSON.stringify(layout))).size, 4);
});

test("snipers hold range, enemies route around cover, and units do not overlap", () => {
  const game = createGame("campaign");
  deploy(game);
  game.enemies = [game.enemies[0]];
  const enemy = game.enemies[0];
  enemy.type = "scout";
  enemy.x = 176;
  enemy.y = 230;
  enemy.fireTimer = 10;
  game.player.x = 400;
  game.player.y = 230;
  game.walls = [{ x: 204, y: 200, w: 100, h: 110, hp: 3 }];
  const startY = enemy.y;
  advanceGame(game, 0.05);
  assert.equal(enemy.x, 176);
  assert.notEqual(enemy.y, startY);
  assert.ok(enemy.x + enemy.w <= 204 || enemy.x >= 304 || enemy.y + enemy.h <= 200 || enemy.y >= 310);

  game.walls = [];
  game.enemies = [enemy];
  enemy.type = "sniper";
  enemy.x = 280;
  enemy.y = 230;
  game.player.x = 340;
  game.player.y = 230;
  const sniperStartX = enemy.x;
  advanceGame(game, 0.05);
  assert.ok(enemy.x < sniperStartX);

  const second = { ...enemy, id: "separation-test", x: enemy.x + enemy.w, y: enemy.y };
  enemy.type = "scout";
  enemy.fireTimer = 10;
  second.type = "scout";
  second.fireTimer = 10;
  game.walls = [];
  game.player.x = 700;
  game.enemies = [enemy, second];
  for (let i = 0; i < 15; i += 1) advanceGame(game, 0.04);
  const overlap = enemy.x < second.x + second.w &&
    enemy.x + enemy.w > second.x &&
    enemy.y < second.y + second.h &&
    enemy.y + enemy.h > second.y;
  assert.equal(overlap, false);
});

test("player rounds collide with armored units and register hits", () => {
  const game = createGame("campaign");
  deploy(game);
  const target = game.enemies[0];
  game.enemies = [target];
  target.x = 420;
  target.y = 260;
  target.speed = 0;
  target.fireTimer = 10;
  game.player.x = 120;
  game.walls = [];
  const hp = target.hp;
  game.bullets.push({
    x: target.x + target.w / 2,
    y: target.y + target.h / 2,
    vx: 0,
    vy: 0,
    damage: 10,
    owner: "player",
    radius: 4,
    pierce: 0,
    ttl: 1,
    hitIds: new Set(),
  });
  advanceGame(game, 0.01);
  assert.equal(target.hp, hp - 10);
  assert.equal(game.career.shotsHit, 1);
});

test("enemy aim warning precedes a shot directed toward the player", () => {
  const game = createGame("campaign");
  deploy(game);
  game.walls = [];
  const enemy = game.enemies[0];
  enemy.x = 700;
  enemy.y = 110;
  enemy.fireTimer = 0.08;
  advanceGame(game, 0.05);
  assert.equal(enemy.warning, true);
  advanceGame(game, 0.05);
  const shot = game.bullets.find((bullet) => bullet.owner === "enemy");
  assert.ok(shot);
  const targetX = game.player.x + game.player.w / 2 - shot.x;
  const targetY = game.player.y + game.player.h / 2 - shot.y;
  assert.ok(shot.vx * targetX + shot.vy * targetY > 0);
});

test("weapon switching, spread projectiles, piercing, and cooldowns work", () => {
  const game = createGame("campaign");
  deploy(game);
  assert.equal(cycleWeapon(game), "spread");
  assert.equal(firePlayerWeapon(game), true);
  assert.equal(game.bullets.length, 3);
  assert.equal(new Set(game.bullets.map((bullet) => Math.round(bullet.vy))).size, 3);
  assert.equal(game.career.shotsFired, 3);
  assert.equal(firePlayerWeapon(game), false);

  cycleWeapon(game);
  assert.equal(game.player.weapon, "pierce");
  game.player.fireCooldown = 0;
  firePlayerWeapon(game);
  assert.equal(game.bullets.at(-1).pierce, 2);
  game.player.fireCooldown = 0;
  collectPickup(game, { type: "rapid" });
  firePlayerWeapon(game);
  assert.ok(game.player.fireCooldown < 0.1);
});

test("health, temporary power-ups, dash distance, and dash cooldown work", () => {
  const game = createGame("campaign");
  deploy(game);
  game.player.hp = 50;
  collectPickup(game, { type: "health" });
  assert.equal(game.player.hp, 85);
  collectPickup(game, { type: "shield" });
  assert.equal(game.player.power, "shield");
  assert.ok(game.player.powerTime > 0);
  for (const type of ["spread", "pierce", "speed"]) {
    collectPickup(game, { type });
    assert.equal(game.player.power, type);
    assert.ok(game.player.powerTime > 0);
  }
  game.walls = [];
  const before = game.player.x;
  assert.equal(activateDash(game, 1, 0), true);
  assert.ok(game.player.x > before + 100);
  assert.equal(activateDash(game, 1, 0), false);
  assert.ok(game.player.dashCooldown > 0);
  game.player.dashCooldown = 0;
  const facingDashStart = game.player.x;
  assert.equal(activateDash(game, 0, 0), true);
  assert.ok(game.player.x > facingDashStart);
});

test("boss waves have a high-health command tank with a five-round fan attack", () => {
  const game = createGame("survival");
  game.level = 5;
  game.rngSeed = 1234;
  spawnWave(game);
  const boss = game.enemies.find((enemy) => enemy.boss);
  assert.ok(boss);
  assert.ok(boss.hp > 300);
  deploy(game);
  game.walls = [];
  game.enemies = [boss];
  boss.fireTimer = 0;
  advanceGame(game, 0.05);
  assert.equal(game.bullets.filter((bullet) => bullet.owner === "enemy").length, 5);

  const campaign = createGame("campaign");
  campaign.level = 6;
  spawnWave(campaign);
  assert.ok(campaign.enemies.some((enemy) => enemy.boss));
  campaign.phase = "clear";
  nextLevel(campaign);
  assert.equal(campaign.phase, "victory");
});

test("career progress survives save/load and accuracy uses cumulative totals", () => {
  const values = new Map();
  const storage = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
  };
  const career = {
    ...createCareer(),
    highScore: 840,
    enemiesDefeated: 14,
    levelsCompleted: 3,
    shotsFired: 20,
    shotsHit: 15,
  };
  assert.equal(saveCareer(career, storage), true);
  assert.deepEqual(loadCareer(storage), career);
  const game = createGame("campaign", career);
  game.score = 950;
  const updated = finishRun(game, career);
  assert.equal(updated.highScore, 950);
  assert.equal(updated.runs, 1);
});
