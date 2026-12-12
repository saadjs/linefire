"use strict";

class Rooftop extends Game {
  get minWidth() { return 640; }

  constructor(...args) {
    super(...args);
    this.gravity = 1500;
    this.roofs = [];
    this.fallen = [];
    this.x = this.w * .24;
    this.vx = this.vy = this.stride = this.jumps = this.coyote = 0;
    this.facing = 1;
    this.abilityTime = 0;
    this.measure();
    this.furthest = this.x;
    this.roofs = [{ x: this.x - this.w, end: this.x + this.w * .17, y: this.ground }];
    this.extend();
    this.platform = this.roofs[0];
    this.y = this.ground - this.foot;
    this.safe = { x: this.x, y: this.y };
    this.setupWave();
    this.spawn(this.w * .628);
    if (this.w > 780) this.spawn(this.w * .89);
    this.aim = Math.atan2(this.enemies[0].y - this.y + 13, this.enemies[0].x - this.x);
  }

  measure() {
    this.ground = Math.min(this.h * .725, this.h * .5 + 176);
    this.scale = clamp(this.h / 640, .93, 1.18);
    this.foot = 34 * this.scale;
  }

  extend() {
    let previous = this.roofs.at(-1);
    while (previous.end < this.scroll + this.w + 500) {
      const x = previous.end + randomBetween(82, 132);
      const y = this.ground + clamp(previous.y - this.ground + randomBetween(-39, 39), -48, 48);
      previous = { x, end: x + randomBetween(300, 495), y };
      this.roofs.push(previous);
    }
    this.roofs = this.roofs.filter(r => r.end >= this.scroll - 300);
  }

  reflow(oldW) {
    this.clearEffects();
    this.fallen.length = 0;
    const oldGround = this.ground, oldFoot = this.foot;
    this.measure();
    // Keep the same gaps and jump trajectory through a change of orientation.
    this.scroll = Math.max(0, this.x - this.w * (this.x - this.scroll) / oldW);
    for (const roof of this.roofs) roof.y += this.ground - oldGround;
    const dy = this.ground - oldGround + oldFoot - this.foot;
    this.y += dy;
    this.safe.y += dy;
    this.extend();
    // Requeue enemies that no longer fit instead of stacking them on one roof.
    this.enemies = this.enemies.filter(e => {
      if (e.x < this.scroll || e.x > this.scroll + this.w) {
        this.remaining++;
        return false;
      }
      e.s = this.scale * .925;
      e.centerY = -12 * e.s;
      e.y = e.platform.y - 34 * e.s;
      return true;
    });
    if (!this.enemies.length && this.remaining > 0) this.spawn();
  }

  setupWave() {
    this.remaining = this.wave * 2 + 4;
    this.spawnTime = .45;
  }

  station(enemy, x) {
    let dist = Infinity;
    for (const roof of this.roofs) {
      const pos = clamp(x, roof.x + 38, roof.end - 38);
      if (Math.abs(x - pos) < dist) {
        enemy.x = pos;
        enemy.y = roof.y - 34 * enemy.s;
        enemy.platform = roof;
        dist = Math.abs(x - pos);
      }
    }
  }

  spawn(startX) {
    const enemy = {
      s: this.scale * .925, stride: 0, aim: Math.PI, facing: -1, kick: 0,
      timer: randomBetween(1.4, 2.2), age: this.phase === "ready" ? 1 : 0
    };
    if (startX !== undefined) this.station(enemy, startX);
    else {
      const ahead = this.scroll + this.w;
      const positions = [], fallback = [];
      for (const roof of this.roofs) {
        for (let pos = Math.max(this.scroll + 45, roof.x + 44); pos < Math.min(ahead - 25, roof.end - 44); pos += 56) {
          if (Math.abs(this.x - pos) > 124) fallback.push(pos);
          if (Math.abs(this.x - pos) < Math.min(234, this.w * .31)) continue;
          if (this.enemies.some(e => Math.abs(e.x - pos) < 118)) continue;
          if (pos < this.x && this.scroll === 0 && this.wave === 1) continue;
          positions.push(pos);
        }
      }
      if (!positions.length && !this.enemies.length) positions.push(...fallback);
      if (!positions.length || this.enemies.length > 4) {
        this.spawnTime = .28;
        return;
      }
      this.station(enemy, positions[Math.floor(Math.random() * positions.length)]);
    }
    enemy.centerY = -12 * enemy.s;
    enemy.facing = enemy.x > this.x ? -1 : 1;
    enemy.aim = Math.atan2(this.y - enemy.y, this.x - enemy.x);
    this.enemies.push(enemy);
    this.remaining--;
    this.spawnTime = Math.max(.85, 1.93 - .135 * this.wave);
  }

  get pose() {
    return !this.platform ? "air" : Math.abs(this.vx) > 26 ? "run" : "stand";
  }

  shoulder() {
    const lean = this.pose === "air" ? 12 : this.pose === "run" ? 10 : 5;
    const lift = this.pose === "run" ? 3 * Math.abs(Math.cos(this.stride)) : 0;
    return { x: this.x + this.facing * lean * this.scale, y: this.y - (24 + lift) * this.scale };
  }

  muzzle(arm, a, facing, s, kick) {
    return {
      x: arm.x + s * ((47 - kick) * Math.cos(a) + 3 * facing * Math.sin(a)),
      y: arm.y + s * ((47 - kick) * Math.sin(a) - 3 * facing * Math.cos(a))
    };
  }

  point(input) {
    const a = this.bearing(input, this.x, this.y - 21 * this.scale);
    this.facing = Math.cos(a) >= 0 ? 1 : -1;
    const arm = this.shoulder();
    this.aim = this.bearing(input, arm.x, arm.y);
    if (input.stick) {
      let snap = .18;
      for (const e of this.enemies) {
        const target = Math.atan2(e.y + e.centerY - arm.y, e.x - arm.x);
        const separation = Math.abs(angleDelta(target, a));
        if (separation < snap) {
          this.aim = target;
          snap = separation;
        }
      }
    }
  }

  movePlayer(dt, input) {
    this.vx += (input.dx * 298 - this.vx) * dt * (this.platform ? 20 : 12);
    this.stride += dt * (this.pose === "run" ? this.vx * this.facing * Math.PI / (46 * this.scale) : 1.4);
    if (this.platform) {
      this.coyote = .1;
      this.jumps = 0;
    } else {
      this.coyote -= dt;
      if (this.coyote <= 0 && !this.jumps) this.jumps = 1;
    }
    if (input.ability && this.jumps < 2) {
      this.vy = this.jumps === 0 ? -569 : -506;
      this.platform = null;
      this.jumps++;
      this.audio("jump");
      this.burst(this.x, this.y + this.foot, -Math.PI / 2, .4, false);
    }
    this.x = Math.max(this.scroll + 26, this.x + dt * this.vx);
    const footY = this.y + this.foot;
    this.vy += dt * this.gravity;
    this.y += dt * this.vy;
    this.platform = null;
    for (const roof of this.roofs) {
      if (this.x < roof.x - 5 || this.x > roof.end + 5) continue;
      if (this.vy < 0 || footY > roof.y + .1 || this.y + this.foot < roof.y) continue;
      if (this.vy > 370) this.burst(this.x, roof.y, -Math.PI / 2, .35, false);
      this.platform = roof;
      this.y = roof.y - this.foot;
      this.vy = this.jumps = 0;
      this.safe = { x: clamp(this.x, roof.x + 82, roof.end - 82), y: this.y };
      if (roof.x > this.furthest) {
        this.furthest = roof.x;
        this.score += 50;
        this.popups.push({ x: this.x, y: this.y - 60, text: "+50", life: .7 });
      }
      break;
    }
    if (this.y > this.h + 42) {
      // A new fall always costs a life, even within the previous hit's grace period.
      this.damageTime = 0;
      this.damage(this.x, this.h - 12, -Math.PI / 2);
      this.x = this.safe.x;
      this.y = this.safe.y;
      this.vx = this.vy = 0;
      this.scroll = Math.min(this.scroll, this.x - 52);
    }
    const target = this.x - this.w * .355;
    this.scroll += Math.max(0, target - this.scroll) * dt * 6.5;
    this.extend();
  }

  update(dt, input) {
    this.movePlayer(dt, input);
    this.point(input);
    if (input.fire && this.delay <= 0) {
      const arm = this.shoulder(), a = this.aim;
      this.fire(arm.x + Math.cos(a) * 16, arm.y + Math.sin(a) * 16, a, 1520);
      this.delay = .148;
    }
    for (const e of this.enemies) {
      e.age += dt;
      e.kick = Math.max(0, e.kick - dt);
      // Hold the warning until the enemy is visible. Its radius depends on the timer.
      const visible = e.x >= this.scroll && e.x <= this.scroll + this.w;
      e.timer = visible ? e.timer - dt : Math.max(e.timer, .61);
      e.facing = e.x > this.x ? -1 : 1;
      const d = Math.abs(this.x - e.x);
      const shift = clamp(e.x + e.facing * 72 * dt, e.platform.x + 30, e.platform.end - 30);
      e.moving = d > 315 && shift !== e.x && e.timer > .6;
      if (e.moving) e.x = shift;
      e.stride += dt * (e.moving ? 72 * Math.PI / (46 * e.s) : 1.3);
      const arm = { x: e.x + (e.moving ? 10 : 5) * e.facing * e.s, y: e.y - 24 * e.s };
      if (e.timer > .36 || e.age <= dt) {
        e.aim = Math.atan2(this.y - 13 - arm.y, this.x - arm.x);
      }
      if (e.timer <= 0) {
        const muzzle = this.muzzle(arm, e.aim, e.facing, e.s, 0);
        this.fire(muzzle.x, muzzle.y, e.aim, Math.min(448, 265 + this.wave * 17), true, 5);
        e.timer = randomBetween(2.05, 3.15) - Math.min(.97, this.wave * .09);
        e.kick = .11;
      }
      if (d < 25 && Math.abs(this.y - e.y) < 48 && this.damageTime <= 0) {
        this.damage(this.x, this.y, e.aim);
        this.vx = e.facing * 520;
        this.vy = -326;
      }
    }
    this.enemies = this.enemies.filter(e => e.x >= this.scroll);
    for (const e of this.fallen) {
      e.age += dt;
      e.x -= e.facing * dt * 117;
      e.vy += dt * 705;
      e.y += e.vy * dt;
    }
    this.fallen = this.fallen.filter(e => e.age < .66);
  }

  collide(s) {
    if (this.roofs.some(r => s.x > r.x && s.x < r.end && s.y > r.y)) {
      this.burst(s.x, s.y, -Math.PI / 2, .45, false);
      return true;
    }
    if (s.enemy) {
      if (touches(s, this.x, this.y - 9 * this.scale, 20 * this.scale) ||
          touches(s, this.x + this.facing * 7, this.y - 35 * this.scale, 13 * this.scale) ||
          touches(s, this.x, this.y + 14 * this.scale, 12 * this.scale)) {
        this.damage(this.x, s.y, s.a);
        return true;
      }
    } else {
      for (const e of this.enemies) {
        const head = touches(s, e.x + e.facing * 8, e.y - 36 * e.s, 14 * e.s);
        if (!head && !touches(s, e.x, e.y - 12 * e.s, 20 * e.s) && !touches(s, e.x, e.y + 16 * e.s, 18 * e.s)) continue;
        this.fallen.push({ x: e.x, y: e.y, s: e.s, facing: e.facing, age: 0, vy: -155 });
        e.centerY = head ? -36 * e.s : -10 * e.s;
        this.eliminate(e, s.a, head ? 150 : 100, 1);
        return true;
      }
    }
    return false;
  }

  rooftop(c, roof) {
    const { black, grey, paper, line } = Ink;
    const { x, y, end } = roof;
    const left = Math.max(this.scroll - 20, x);
    const right = Math.min(this.scroll + this.w + 20, end);
    if (right <= left) return;
    c.fillStyle = paper;
    c.fillRect(left, y, right - left, this.h - y + 8);
    Ink.hatch(c, left, y + 7, right - left, 18, "#aaa9a3", 5);
    line(c, left - 3, y, right + 3, y, black, 4);
    line(c, left, y + 7, right, y + 7, black, 1.4);
    line(c, x + 4, y, x + 4, this.h, black, 2);
    line(c, end - 4, y, end - 4, this.h, black, 2);
    line(c, left + 15, y + 52, right - 15, y + 52, grey, 1.2);
    for (let pos = end - 26; pos > left + 12; pos -= 24) {
      line(c, pos - 6, y + 36, pos, y + 36, "#70706a", 1.4);
    }
    for (const origin of [x + 22, end - 100]) {
      line(c, origin - 5, y - 28, origin + 77, y - 28, "#84837e", 2.4);
      line(c, origin - 5, y - 17, origin + 77, y - 17, "#9d9c97", 1.5);
      for (let n = 0; n < 4; n++) line(c, origin + n * 24, y - 28, origin + n * 24, y - 3, "#777772", 2.2);
    }
    for (let pos = end - 75; pos > left + 12; pos -= 85) {
      c.fillStyle = "#eeede9";
      c.fillRect(pos, y + 76, 44, this.h - y);
      c.fillStyle = "#e0dfda";
      c.fillRect(pos, y + 76, 44, 4);
    }
  }

  scene(c) {
    const { city, line, black, grey, runner } = Ink;
    const { scroll, w, h, ground, scale, stride, aim } = this;
    city(c, scroll - 5, h + 6, w + 10, (h - ground + 132) / 124, 0, scroll * .1 + 122);
    city(c, scroll - 5, h + 6, w + 10, (h - ground + 94) / 125, 1, scroll * .25 + 280);
    city(c, scroll - 5, h + 6, w + 10, (h - ground + 30) / 119, 2, scroll * .42 + 40);
    for (let i = Math.floor(scroll * .69 / 460) - 1; i < scroll * .69 / 460 + w / 460 + 1; i++) {
      const x = i * 460 + 95 + scroll * .31;
      line(c, x, ground - 168, x, h, "#aeada7", 4.5);
      for (let j = 0; j < 2; j++) {
        const y = ground - 148 + j * 16;
        line(c, x - 19, y, x + 19, y, "#aeada7", 3.5);
        c.beginPath();
        c.moveTo(x, y);
        c.quadraticCurveTo(x + 243, y + 112 - j * 8, x + 460, y);
        c.strokeStyle = "#b9b8b3";
        c.lineWidth = 1.7;
        c.stroke();
      }
    }
    for (const roof of this.roofs) this.rooftop(c, roof);
    this.drawDecals(c);
    for (const e of this.fallen) {
      Ink.move(c, e.x, e.y, -e.facing * e.age * 3.4);
      c.globalAlpha = Math.min(1, (.66 - e.age) * 3);
      runner(c, 0, 0, e.s, e.facing, 0, "hit", e.age, true);
      c.restore();
    }
    for (const e of this.enemies) {
      c.save();
      c.globalAlpha = Math.min(1, e.age * 3.6);
      const arm = { x: e.x + (e.moving ? 10 : 5) * e.facing * e.s, y: e.y - 24 * e.s };
      const muzzle = this.muzzle(arm, e.aim, e.facing, e.s, e.kick * 36);
      if (e.timer < .54) {
        c.setLineDash([6, 7]);
        line(c, muzzle.x, muzzle.y, muzzle.x + Math.cos(e.aim) * w, muzzle.y + Math.sin(e.aim) * w, "#777772", 1);
        c.setLineDash([]);
        Ink.dot(c, muzzle.x, muzzle.y, 4 + e.timer * 10, null, black, 1);
      }
      runner(c, e.x, e.y, e.s, e.facing, e.aim, e.moving ? "run" : "stand", e.stride, true, e.kick * 36);
      if (e.kick) Ink.flash(c, muzzle.x, muzzle.y, e.aim, .5);
      c.restore();
    }
    if (!this.lives) return;
    if (this.damageTime) Ink.dot(c, this.x, this.y - 7, 50 * scale, null, grey, 2.5);
    runner(c, this.x, this.y, scale, this.facing, aim, this.pose, stride, false, this.flash * 58, this.healthInk());
    if (this.flash) {
      const muzzle = this.muzzle(this.shoulder(), aim, this.facing, scale, this.flash * 58);
      Ink.flash(c, muzzle.x, muzzle.y, aim, .53 + this.flash * 7);
    }
  }
}
