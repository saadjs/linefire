"use strict";

const clamp = (v, low, high) => Math.min(high, Math.max(low, v));
const randomBetween = (a, b) => a + Math.random() * (b - a);
const angleDelta = (to, from) => Math.atan2(Math.sin(to - from), Math.cos(to - from));

// Project onto the whole step so even a very fast tracer can hit a small target.
function touches(shot, x, y, r) {
  const dx = shot.x - shot.px, dy = shot.y - shot.py;
  const t = clamp(((x - shot.px) * dx + (y - shot.py) * dy) / (dx * dx + dy * dy || 1), 0, 1);
  return (shot.px + dx * t - x) ** 2 + (shot.py + dy * t - y) ** 2 <= r * r;
}

const stains = [];
function inkStamp(seed) {
  if (stains[seed]) return stains[seed];
  const image = document.createElement("canvas");
  const c = Ink.canvasSize(image, 176, 176);
  Ink.splatter(c, 88, 88, 0, 1, 319 * seed + 53);
  stains[seed] = image;
  return image;
}

class Game {
  constructor(canvas, audio, reduced) {
    this.canvas = canvas;
    this.audio = audio;
    this.reduced = reduced;
    this.phase = "ready";
    this.score = 0;
    this.lives = 3;
    this.displayHealth = 1;
    this.wave = 1;
    this.clock = 0;
    this.flash = 0;
    this.damageTime = 0;
    this.shake = 0;
    this.delay = 0;
    this.cooldown = 0;
    this.betweenWaves = 0;
    this.spawnTime = 0;
    this.message = "";
    this.messageTime = 0;
    this.scroll = 0;
    this.enemies = [];
    this.shots = [];
    this.decals = [];
    this.fragments = [];
    this.popups = [];
    this.rings = [];
    this.aim = 0;
    this.resize();
  }

  resize() {
    const box = this.canvas.getBoundingClientRect();
    const top = document.querySelector(".hud").getBoundingClientRect().bottom;
    const bottom = document.getElementById("controls").getBoundingClientRect().top;
    const gap = box.height < 540 ? 6 : 16;
    const oldW = this.w, oldH = this.h;
    this.viewWidth = box.width;
    this.viewHeight = box.height;
    this.top = Math.round(top + gap);
    const height = Math.max(100, bottom - this.top - gap);
    this.unit = Math.min(box.width / this.minWidth, height / 570);
    this.w = box.width / this.unit;
    this.h = height / this.unit;
    this.c = Ink.canvasSize(this.canvas, box.width, box.height);
    if (oldW && (this.w !== oldW || this.h !== oldH)) this.reflow(oldW, oldH);
  }

  world(point) {
    return { x: point.x / this.unit + this.scroll, y: (point.y - this.top) / this.unit };
  }

  bearing(input, x, y) {
    if (input.stick) return Math.atan2(input.stick.y, input.stick.x);
    if (!input.point) return this.aim;
    const p = this.world(input.point);
    return Math.atan2(p.y - y, p.x - x);
  }

  fire(x, y, a, speed, enemy = false, life = 1.2) {
    const shot = {
      x, y, px: x, py: y, a, speed, enemy, life, distance: 0,
      vx: Math.cos(a) * speed, vy: Math.sin(a) * speed
    };
    this.shots.push(shot);
    if (!enemy) {
      this.flash = .06;
      this.audio("fire");
      if (!this.reduced) this.shake = Math.max(this.shake, .65);
    } else this.audio("incoming");
    return shot;
  }

  moveShots(dt) {
    for (const shot of this.shots) {
      shot.px = shot.x;
      shot.py = shot.y;
      shot.x += shot.vx * dt;
      shot.y += shot.vy * dt;
      shot.distance += shot.speed * dt;
      shot.life -= dt;
      if (shot.life > 0 && this.collide(shot)) shot.life = 0;
    }
    this.shots = this.shots.filter(s => s.life > 0 && s.x > this.scroll - 80 &&
      s.x < this.scroll + this.w + 80 && s.y > -80 && s.y < this.h + 80);
  }

  burst(x, y, a, scale = 1, blood = true) {
    if (blood) {
      this.decals.push({ x, y, a, scale, seed: Math.floor(Math.random() * 10), age: 0 });
      if (this.decals.length > 28) this.decals.shift();
    }
    const count = this.reduced ? 5 : blood ? 21 : 7;
    for (let i = 0; i < count; i++) {
      const angle = a + randomBetween(-1, 1) * (i < count * .6 ? .85 : 3.14);
      const v = randomBetween(55, 440) * scale;
      const isRed = blood && i % 3 !== 0;
      this.fragments.push({
        x, y, vx: v * Math.cos(angle), vy: v * Math.sin(angle),
        width: randomBetween(.75, 3.5) * scale, life: randomBetween(.16, .44),
        color: isRed ? Ink.red : Ink.black, a: angle
      });
    }
  }

  eliminate(target, angle, points = 100, scale = .78) {
    this.enemies.splice(this.enemies.indexOf(target), 1);
    const { x, y, centerY = 0 } = target;
    this.score += points;
    this.burst(x, y + centerY, angle, scale);
    this.popups.push({ x, y: y + centerY - 23, text: "+" + points, life: .59 });
    if (!this.reduced) this.shake = Math.max(this.shake, 2.9 * scale);
    this.audio("hit");
  }

  damage(x, y, a) {
    if (this.damageTime > 0 || this.phase !== "live") return false;
    this.lives--;
    this.damageTime = 1.35;
    this.burst(x, y, a, 1.15);
    this.rings.push({ x, y, radius: 15, velocity: 340, life: .35, color: Ink.red });
    if (!this.reduced) this.shake = 7;
    this.audio("hurt");
    if (!this.lives) {
      this.phase = "ending";
      this.endTime = .48;
    }
    return true;
  }

  healthInk(angle = 0) {
    const pulse = this.reduced ? .55 : .5 - .5 * Math.cos(this.clock * Ink.tau / 1.65);
    return { level: this.displayHealth, critical: this.lives === 1, pulse, angle };
  }

  updateEffects(dt) {
    const target = this.lives / 3;
    this.displayHealth = this.reduced ? target : clamp(target, this.displayHealth - dt * 1.3, this.displayHealth + dt * 1.3);
    this.shake *= Math.exp(-17 * dt);
    this.damageTime = Math.max(0, this.damageTime - dt);
    this.flash = Math.max(0, this.flash - dt);
    this.messageTime -= dt;
    for (const d of this.decals) d.age += dt;
    this.decals = this.decals.filter(d => d.age < 7);
    for (const p of this.fragments) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 1 - dt * 4;
      p.vy = p.vy * (1 - dt * 4) + (this.gravity || 0) * dt * .32;
      p.life -= dt;
    }
    this.fragments = this.fragments.filter(p => p.life > 0);
    for (const p of this.popups) {
      p.y -= dt * 41;
      p.life -= dt;
    }
    this.popups = this.popups.filter(p => p.life > 0);
    for (const ring of this.rings) {
      ring.radius += ring.velocity * dt;
      ring.life -= dt;
    }
    this.rings = this.rings.filter(r => r.life > 0);
  }

  clearEffects() {
    this.shots.length = this.fragments.length = this.popups.length = this.rings.length = this.decals.length = 0;
  }

  nextWave(dt) {
    if (this.remaining > 0) {
      this.spawnTime -= dt;
      if (this.spawnTime <= 0) this.spawn();
    } else if (!this.enemies.length) {
      if (this.betweenWaves === 0) this.betweenWaves = 1.1;
      this.betweenWaves -= dt;
      if (this.betweenWaves <= 0) {
        this.betweenWaves = 0;
        this.wave++;
        this.setupWave();
        this.cooldown = 0;
        const restore = this.wave % 3 === 0 && this.lives < 3;
        if (restore) this.lives++;
        this.message = "Wave " + this.wave + (restore ? "   +1 life" : "");
        this.messageTime = 1.3;
        this.audio("wave");
      }
    }
  }

  step(dt, input) {
    if (this.phase === "ready") {
      if (!input.engage) {
        this.point(input);
        return;
      }
      this.phase = "live";
    }
    this.clock += dt;
    this.updateEffects(dt);
    if (this.phase === "ending") {
      this.endTime -= dt;
      if (this.endTime <= 0) this.phase = "over";
      return;
    }
    if (this.phase !== "live") return;
    this.cooldown = Math.max(0, this.cooldown - dt);
    this.delay = Math.max(0, this.delay - dt);
    this.update(dt, input);
    this.moveShots(dt);
    if (this.phase === "live") this.nextWave(dt);
  }

  drawDecals(c) {
    for (const d of this.decals) {
      const s = d.scale * (this.reduced ? 1 : .6 + Math.min(1, d.age * 14) * .4);
      Ink.move(c, d.x, d.y, d.a, s);
      c.globalAlpha = d.age <= .75 ? Math.min(1, 1.25 - d.age * 1.1) : (7 - d.age) * .068;
      c.drawImage(inkStamp(d.seed), -88, -88, 176, 176);
      c.restore();
    }
  }

  drawShots(c) {
    for (const s of this.shots) {
      const length = Math.min(s.distance, s.enemy ? 42 : 136);
      Ink.move(c, s.x, s.y, s.a);
      if (!s.enemy) {
        Ink.poly(c, [-length, 0, -3, -1.6, 0, 0, -3, 1.6]);
        Ink.line(c, -Math.min(15, length), 0, 1, 0, Ink.black, 3.3);
        if (length > 70) Ink.line(c, -length * .6, 3, -length * .22, 3, "#777772", .65);
      } else {
        Ink.poly(c, [-length, 0, 0, -2, 0, 2]);
        Ink.dot(c, 0, 0, 5.2, Ink.paper, Ink.black, 2.7);
      }
      c.restore();
    }
  }

  drawEffects(c) {
    for (const p of this.fragments) {
      c.globalAlpha = Math.min(1, p.life * 6);
      const len = p.color === Ink.black ? .03 : .014;
      Ink.line(c, p.x, p.y, p.x - p.vx * len, p.y - p.vy * len, p.color, p.width);
    }
    for (const r of this.rings) {
      c.globalAlpha = Math.min(1, r.life * 3.6);
      Ink.dot(c, r.x, r.y, r.radius, null, r.color, 2.1);
    }
    c.font = "500 14px Plex, monospace";
    c.textAlign = "center";
    c.lineWidth = 3;
    for (const p of this.popups) {
      c.globalAlpha = Math.min(1, p.life * 4);
      c.strokeStyle = Ink.paper;
      c.strokeText(p.text, p.x, p.y);
      c.fillStyle = Ink.black;
      c.fillText(p.text, p.x, p.y);
    }
    c.globalAlpha = 1;
  }

  draw(input) {
    const c = this.c;
    c.clearRect(0, 0, this.viewWidth, this.viewHeight);
    Ink.move(c, 0, this.top, 0, this.unit);
    c.beginPath();
    c.rect(0, 0, this.w, this.h);
    c.clip();
    const shake = this.shake;
    c.translate(-this.scroll + randomBetween(-shake, shake), randomBetween(-shake, shake));
    this.scene(c);
    this.drawShots(c);
    this.drawEffects(c);
    c.restore();
    if (this.phase === "ending" || this.phase === "over") return;
    if (input.point && !input.touch) {
      const { x, y } = input.point;
      Ink.move(c, x, y);
      const r = this.flash > 0 ? 8 : 6;
      for (let i = 0; i < 4; i++) {
        c.rotate(Math.PI / 2);
        Ink.line(c, r - 2, 0, r + 4, 0, Ink.paper, 3.8);
        Ink.line(c, r - 2, 0, r + 4, 0, Ink.black, 1.8);
      }
      Ink.dot(c, 0, 0, 1.4, Ink.black, Ink.paper, .5);
      c.restore();
    }
    for (const stick of input.touches) {
      c.globalAlpha = .45;
      Ink.dot(c, stick.x, stick.y, 38, "#f9f8f480", Ink.black, 1.3);
      Ink.dot(c, stick.x + stick.dx * 32, stick.y + stick.dy * 32, 13, Ink.black);
      c.globalAlpha = 1;
    }
  }
}
