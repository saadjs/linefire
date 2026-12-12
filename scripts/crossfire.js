"use strict";

class Crossfire extends Game {
  get minWidth() { return 600; }

  constructor(...args) {
    super(...args);
    this.x = this.w * .485;
    this.y = this.h * .515;
    this.vx = this.vy = this.dash = this.navTime = 0;
    this.abilityTime = 1.35;
    this.trail = [];
    this.layout();
    this.setupWave();
    for (const [x, y] of [[.69, .407], [.37, .13], [.91, .65], [.16, .59], [.60, .84]]) {
      this.spawn(x * this.w, y * this.h);
    }
    this.aim = Math.atan2(this.enemies[0].y - this.y, this.enemies[0].x - this.x);
  }

  layout() {
    const w = this.w, h = this.h;
    const length = Math.min(153, w * .16, h * .22);
    this.walls = [];
    for (const sign of [-1, 1]) {
      this.walls.push(
        { x: w * (.5 - sign * .21) - length / 2, y: h * (.5 - sign * .239) - 12, w: length, h: 24 },
        { x: w * (.5 + sign * .243) - 12, y: h * (.5 - sign * .23) - length / 2, w: 24, h: length }
      );
    }
    // A visibility graph around the corners keeps pursuing darts from sticking to cover.
    this.nodes = [];
    for (const b of this.walls) {
      for (const x of [b.x - 18, b.x + b.w + 18]) {
        for (const y of [b.y - 18, b.y + b.h + 18]) this.nodes.push({ x, y, cost: Infinity });
      }
    }
    for (const n of this.nodes) {
      n.paths = this.nodes.filter(m => n !== m && this.clear(n.x, n.y, m.x, m.y))
        .map(m => ({ node: m, len: Math.hypot(n.x - m.x, n.y - m.y) }));
    }
  }

  reflow(oldW, oldH) {
    this.clearEffects();
    this.layout();
    this.trail.length = 0;
    for (const body of [this, ...this.enemies]) {
      body.x *= this.w / oldW;
      body.y *= this.h / oldH;
      this.slide(body, 0, 0, body === this ? 16 : 12);
      body.target = null;
    }
    this.navTime = 0;
  }

  clear(x, y, toX, toY, margin = 12) {
    const dx = toX - x || .00001, dy = toY - y || .00001;
    for (const b of this.walls) {
      const a = (b.x - margin - x) / dx, d = (b.x + b.w + margin - x) / dx;
      const e = (b.y - margin - y) / dy, f = (b.y + b.h + margin - y) / dy;
      if (Math.max(0, Math.min(a, d), Math.min(e, f)) < Math.min(1, Math.max(a, d), Math.max(e, f))) return false;
    }
    return true;
  }

  routes() {
    for (const n of this.nodes) {
      n.cost = this.clear(n.x, n.y, this.x, this.y) ? Math.hypot(n.x - this.x, n.y - this.y) : Infinity;
    }
    const todo = this.nodes.slice();
    while (todo.length) {
      let best = 0;
      for (let i = 1; i < todo.length; i++) if (todo[i].cost < todo[best].cost) best = i;
      const n = todo.splice(best, 1)[0];
      for (const p of n.paths) p.node.cost = Math.min(p.node.cost, n.cost + p.len);
    }
    for (const e of this.enemies) {
      e.target = null;
      if (this.clear(e.x, e.y, this.x, this.y)) continue;
      let best = Infinity;
      for (const n of this.nodes) {
        const d = Math.hypot(e.x - n.x, e.y - n.y);
        if (d > 3 && d + n.cost < best && this.clear(e.x, e.y, n.x, n.y)) {
          e.target = n;
          best = d + n.cost;
        }
      }
    }
  }

  slide(body, dx, dy, r) {
    const x = body.x, y = body.y;
    body.x = clamp(x + dx, r + 4, this.w - r - 4);
    body.y = clamp(y + dy, r + 4, this.h - r - 4);
    for (const b of this.walls) {
      const left = b.x - r, right = b.x + b.w + r, top = b.y - r, bottom = b.y + b.h + r;
      if (body.x <= left || body.x >= right || body.y <= top || body.y >= bottom) continue;
      if (x <= left) body.x = left;
      else if (x >= right) body.x = right;
      else if (y <= top) body.y = top;
      else if (y >= bottom) body.y = bottom;
      else if (Math.min(x - left, right - x) < Math.min(y - top, bottom - y)) body.x = x - left < right - x ? left : right;
      else body.y = y - top < bottom - y ? top : bottom;
    }
  }

  setupWave() {
    this.remaining = 7 + this.wave * 2;
    this.spawnTime = .12;
  }

  spawn(x, y) {
    if (x === undefined) {
      do {
        if (Math.random() < .5) {
          x = randomBetween(25, this.w - 25);
          y = Math.random() < .5 ? 20 : this.h - 20;
        } else {
          x = Math.random() < .5 ? 20 : this.w - 20;
          y = randomBetween(25, this.h - 25);
        }
      } while (Math.hypot(this.x - x, this.y - y) < 230);
    }
    const shooter = this.wave >= 2 && this.remaining % 4 === 0;
    this.enemies.push({
      x, y, a: Math.atan2(this.y - y, this.x - x), shooter,
      speed: randomBetween(55, 78) + Math.min(90, this.wave * 7),
      timer: randomBetween(1, 1.8), age: this.phase === "ready" ? 1 : 0
    });
    this.remaining--;
    this.spawnTime = Math.max(.34, 1.02 - this.wave * .075);
    this.navTime = 0;
  }

  point(input) {
    this.aim = this.bearing(input, this.x, this.y);
  }

  update(dt, input) {
    this.point(input);
    if (input.ability && this.cooldown <= 0) {
      this.dashAngle = input.dx || input.dy ? Math.atan2(input.dy, input.dx) : this.aim;
      this.dash = .145;
      this.cooldown = this.abilityTime;
      this.audio("dash");
    }
    const running = this.dash > 0;
    if (running) {
      this.vx = Math.cos(this.dashAngle) * 1130;
      this.vy = Math.sin(this.dashAngle) * 1130;
      this.dash -= dt;
    } else {
      this.vx += (input.dx * 267 - this.vx) * dt * 20;
      this.vy += (input.dy * 267 - this.vy) * dt * 20;
    }
    this.slide(this, this.vx * dt, this.vy * dt, 15);
    if (running && this.dash <= 0) {
      this.vx *= .25;
      this.vy *= .25;
    }
    if (!this.reduced && Math.hypot(this.vx, this.vy) > 30) {
      this.trail.push({ x: this.x, y: this.y, life: running ? .21 : .117, running });
    }
    for (const p of this.trail) p.life -= dt;
    this.trail = this.trail.filter(p => p.life > 0);
    if (input.fire && this.delay <= 0) {
      const { x, y, aim } = this;
      this.fire(x + Math.cos(aim) * 13, y + Math.sin(aim) * 13, aim, 1560);
      this.delay = .109;
    }
    this.navTime -= dt;
    if (this.navTime <= 0) {
      this.routes();
      this.navTime = .115;
    }
    for (const e of this.enemies.slice()) {
      e.age += dt;
      const p = e.target || this;
      const dx = p.x - e.x, dy = p.y - e.y, d = Math.hypot(dx, dy);
      e.a = Math.atan2(dy, dx);
      let vx = Math.cos(e.a) * e.speed, vy = Math.sin(e.a) * e.speed;
      if (e.shooter && !e.target && d < 410) {
        const sign = d < 165 ? -.57 : d < 320 ? 0 : .5;
        vx *= sign;
        vy *= sign;
        e.timer -= dt;
        if (e.timer <= 0) {
          this.fire(e.x, e.y, e.a, 248, true, 3.2);
          e.timer = randomBetween(1.5, 2.25);
        }
      }
      for (const other of this.enemies) {
        if (e === other) continue;
        const mx = e.x - other.x, my = e.y - other.y;
        const dist = Math.hypot(mx, my);
        if (dist < 36 && dist > 0) {
          vx += mx / dist * (36 - dist) * 5;
          vy += my / dist * (36 - dist) * 5;
        }
      }
      this.slide(e, vx * dt, vy * dt, 12);
      if ((this.x - e.x) ** 2 + (this.y - e.y) ** 2 < (running ? 34 : 24) ** 2) {
        if (running) this.eliminate(e, this.dashAngle, 150);
        else if (this.damageTime <= 0) {
          this.damage(this.x, this.y, e.a);
          this.enemies.splice(this.enemies.indexOf(e), 1);
        }
      }
    }
  }

  collide(s) {
    for (const b of this.walls) {
      if (s.x < b.x || s.x > b.x + b.w || s.y < b.y || s.y > b.y + b.h) continue;
      this.burst(s.x, s.y, s.a + Math.PI, .51, false);
      if (s.enemy || s.bank) return true;
      if (s.px <= b.x || s.px >= b.x + b.w) s.vx *= -1;
      else s.vy *= -1;
      s.a = Math.atan2(s.vy, s.vx);
      s.x = s.px;
      s.y = s.py;
      s.distance = 0;
      s.bank = true;
      this.audio("bank");
      return false;
    }
    if (s.enemy) {
      if (touches(s, this.x, this.y, 17)) {
        if (this.dash <= 0) this.damage(this.x, this.y, s.a);
        return true;
      }
    } else {
      for (const e of this.enemies) {
        if (touches(s, e.x, e.y, e.shooter ? 19 : 15)) {
          this.eliminate(e, s.a, s.bank ? 200 : e.shooter ? 150 : 100);
          return true;
        }
      }
    }
    return false;
  }

  scene(c) {
    const { w, h, x, y, aim } = this;
    const { line, dot, black, grey, dart } = Ink;
    const pitch = 32, ox = w / 2 % pitch, oy = h / 2 % pitch;
    c.fillStyle = "#deded9";
    for (let i = ox; i < w; i += pitch) {
      for (let j = oy; j < h; j += pitch) c.fillRect(i, j, 1.6, 1.6);
    }
    for (const sx of [-1, 1]) {
      for (const sy of [-1, 1]) {
        const a = sx > 0 ? 14 : w - 14, b = sy > 0 ? 14 : h - 14;
        Ink.poly(c, [a, b + sy * 22, a, b, a + sx * 22, b], null, "#93938c", 1.4);
        Ink.plus(c, w / 2 + sx * 3 * pitch, h / 2 + sy * 3 * pitch, 4, "#b1b1ab");
      }
    }
    this.drawDecals(c);
    for (const b of this.walls) Ink.wall(c, b.x, b.y, b.w, b.h, 1.2);
    for (const e of this.enemies) {
      const k = Math.min(1, e.age * 5);
      Ink.move(c, e.x, e.y, e.a, k || .001);
      if (e.shooter) {
        Ink.poly(c, [-12, -14, -19, 0, -12, 14], null, black, 3);
        if (!e.target && e.timer < .4) {
          c.setLineDash([6, 6]);
          line(c, 20, 0, Math.hypot(e.x - x, e.y - y), 0, "#777770", 1);
          c.setLineDash([]);
        }
      } else {
        line(c, -25, -4, -14, -4, "#a4a49e", 1.5);
        line(c, -20, 4, -13, 4, "#a4a49e", 1.5);
      }
      dart(c, 0, 0, 0, e.shooter ? 1.12 : 1, true);
      c.restore();
    }
    for (let i = 1; i < this.trail.length; i++) {
      const a = this.trail[i - 1], b = this.trail[i];
      c.globalAlpha = Math.min(.7, a.life * 3);
      line(c, a.x, a.y, b.x, b.y, black, a.running ? 11 : 4);
    }
    c.globalAlpha = 1;
    if (!this.lives) return;
    if (this.damageTime) dot(c, x, y, 32, null, grey, 2.5);
    Ink.move(c, x, y, aim);
    if (this.phase === "ready") {
      line(c, -69, 0, -21, 0, black, 1.4);
      line(c, -44, -10, -22, -10, black, 1.3);
      line(c, -53, 10, -27, 10, black);
    }
    dart(c, -this.flash * 44, 0, 0, 1.24, false, this.healthInk(aim));
    if (this.flash) Ink.flash(c, 30, 0, 0, .5 + this.flash * 3);
    c.restore();
  }
}
