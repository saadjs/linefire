const { test } = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const vm = require("node:vm");

// Load the browser scripts without a renderer to exercise the fixed-step simulation.
function createGame(name, reduced = false) {
  const size = { width: 1280, height: 720 };
  const canvas = {
    getBoundingClientRect: () => size,
    getContext: () => ({ setTransform() {} })
  };
  const context = vm.createContext({
    window: { devicePixelRatio: 1 },
    document: {
      querySelector: () => ({ getBoundingClientRect: () => ({ bottom: 60 }) }),
      getElementById: () => ({ getBoundingClientRect: () => ({ top: size.height - 45 }) })
    }
  });
  for (const script of ["ink", "game", name.toLowerCase()]) {
    const file = join(__dirname, "..", "scripts", script + ".js");
    vm.runInContext(readFileSync(file, "utf8"), context, { filename: file });
  }
  vm.runInContext("Math.random = Ink.random(42)", context);
  const Mode = vm.runInContext(name, context);
  return { game: new Mode(canvas, () => {}, reduced), size };
}

function play(game, frames, input = {}) {
  for (let i = 0; i < frames; i++) {
    game.step(1 / 120, { dx: 0, dy: 0, engage: true, ...input });
  }
}

for (const mode of ["Crossfire", "Rooftop"]) {
  test(mode + " waits for input and fires toward the pointer", () => {
    const { game } = createGame(mode);
    const target = game.enemies[0];
    const point = {
      x: target.x * game.unit,
      y: game.top + (target.y + (target.centerY || 0)) * game.unit
    };
    play(game, 180, { point, engage: false });
    assert.equal(game.clock, 0);
    assert.equal(game.displayHealth, 1);
    play(game, 60, { point, fire: true });
    assert.ok(game.score >= 100);
    assert.equal(game.lives, 3);
  });

  test(mode + " drains the player fill, protects briefly after damage, and pulses at one health", () => {
    const { game } = createGame(mode);
    game.phase = "live";
    const hit = () => game.damage(game.x, game.y, 0);
    assert.equal(hit(), true);
    assert.equal(hit(), false);
    game.updateEffects(.1);
    assert.ok(game.displayHealth > 2 / 3 && game.displayHealth < 1);
    game.updateEffects(1.3);
    assert.equal(game.displayHealth, 2 / 3);
    assert.equal(game.healthInk().critical, false);
    assert.equal(hit(), true);
    game.updateEffects(1.4);
    assert.equal(game.displayHealth, 1 / 3);
    const low = game.healthInk();
    assert.equal(low.critical, true);
    game.clock += .5;
    assert.notEqual(low.pulse, game.healthInk().pulse);
    assert.equal(hit(), true);
    play(game, 62);
    assert.equal(game.lives, 0);
    assert.equal(game.phase, "over");
  });

  test(mode + " keeps reduced-motion health steady and refills on wave three", () => {
    const { game } = createGame(mode, true);
    game.phase = "live";
    game.lives = 1;
    game.updateEffects(1 / 120);
    const low = game.healthInk();
    assert.equal(low.level, 1 / 3);
    game.clock += .5;
    assert.equal(low.pulse, game.healthInk().pulse);
    game.wave = 2;
    game.enemies.length = game.remaining = 0;
    play(game, 138);
    assert.equal(game.wave, 3);
    assert.equal(game.healthInk().level, 2 / 3);
    assert.equal(game.healthInk().critical, false);
  });
}

test("Crossfire ricochets once and stops the shot on its next impact", () => {
  const { game } = createGame("Crossfire");
  const wall = game.walls[0];
  const shot = game.fire(wall.x - 10, wall.y + 10, 0, 1560);
  game.moveShots(1 / 120);
  assert.ok(shot.vx < 0 && shot.bank);
  assert.equal(shot.distance, 0);
  shot.x = wall.x + wall.w + 10;
  game.moveShots(1 / 120);
  assert.equal(game.shots.length, 0);
});

test("Rooftop preserves a double jump and roof gaps across orientation changes", () => {
  const { game, size } = createGame("Rooftop");
  play(game, 1, { ability: true });
  play(game, 20);
  play(game, 1, { ability: true });
  const height = game.ground - game.y - game.foot;
  const previousVelocity = game.vy;
  const gap = game.roofs[1].x - game.roofs[0].end;
  Object.assign(size, { width: 390, height: 844 });
  game.resize();
  assert.equal(game.jumps, 2);
  assert.equal(game.vy, previousVelocity);
  assert.ok(Math.abs(height - (game.ground - game.y - game.foot)) < .001);
  assert.equal(game.roofs[1].x - game.roofs[0].end, gap);
  play(game, 1, { ability: true });
  assert.ok(game.vy > previousVelocity);
});

test("Rooftop charges a life for each fall even if the last one was recent", () => {
  const { game } = createGame("Rooftop");
  play(game, 720, { dx: 1 });
  assert.equal(game.phase, "over");
  assert.equal(game.lives, 0);
});

test("Rooftop retires enemies behind the camera without firing or drawing a negative warning radius", () => {
  const { game } = createGame("Rooftop");
  const enemy = game.enemies[0];
  game.enemies = [enemy];
  game.remaining = 0;
  game.scroll = game.x - 26;
  enemy.x = game.scroll - 24;
  enemy.platform = game.platform;
  enemy.timer = .01;
  play(game, 100);
  assert.ok(enemy.timer >= 0);
  assert.equal(game.shots.length, 0);
  assert.equal(game.enemies.length, 0);
  play(game, 40);
  assert.equal(game.wave, 2);
});

test("Rooftop requeues enemies outside a narrower view without losing or stacking them", () => {
  const { game, size } = createGame("Rooftop");
  const count = game.remaining + game.enemies.length;
  Object.assign(size, { width: 390, height: 844 });
  game.resize();
  assert.equal(game.enemies.length + game.remaining, count);
  assert.ok(game.enemies.length > 0);
  assert.equal(new Set(game.enemies.map(e => e.x)).size, game.enemies.length);
  assert.ok(game.enemies.every(e => e.x >= game.scroll && e.x <= game.scroll + game.w));
});
