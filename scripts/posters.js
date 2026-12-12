"use strict";

const Posters = (() => {
  const { black, paper, grey, canvasSize, move, shape, poly, line, dot, plus,
    wall, hatch, splatter, shards, flash, dart, runner, city } = Ink;
  const { sin, cos, min, max } = Math;
  const w = 430, h = 302;

  function fade(c, x1, y1, x2, y2, a, b, width, height) {
    const gradient = c.createLinearGradient(x1, y1, x2, y2);
    gradient.addColorStop(0, "rgba(249,248,244,0)");
    gradient.addColorStop(1, paper);
    c.fillStyle = gradient;
    c.fillRect(a, b, width, height);
  }

  function edges(c) {
    fade(c, 58, 0, 8, 0, 0, 0, 59, h);
    fade(c, w - 58, 0, w - 8, 0, w - 59, 0, 59, h);
    fade(c, 0, 43, 0, 2, 0, 0, w, 44);
    fade(c, 0, h - 43, 0, h - 2, 0, h - 44, w, 44);
  }

  function tracer(c, x, y, angle, length, t, width = 2.8) {
    move(c, x, y, angle);
    line(c, 0, 0, length, 0, black, .85);
    const start = (t * 34) % 42;
    for (let i = start - 42; i < length; i += 42) {
      if (i + 19 > 0) line(c, max(0, i), 0, min(length, i + 19), 0, black, width);
    }
    c.restore();
  }

  function crossfire(c, t, hover) {
    for (let x = 18; x < w; x += 22) {
      for (let y = 12; y < h; y += 22) dot(c, x, y, .92, "#d4d4cd");
    }
    for (const x of [62, 370]) for (const y of [56, 254]) plus(c, x, y, 4, "#a9a9a3");
    wall(c, 39, 111, 63, 15);
    wall(c, 214, 18, 15, 47);
    wall(c, 225, 218, 70, 17);
    wall(c, 365, 155, 15, 56);
    const drift = 4 * sin(t * 1.45);
    for (const [x, y, a, k] of [[135, 57, 1.33, .95], [329, 177, 3.04, 1.17], [183, 264, -1.94, .83]]) {
      move(c, x + drift * cos(a), y + drift * sin(a), a, k);
      line(c, -41, -4, -19, -4, "#8c8c85", 1.25);
      line(c, -22, 4, -14, 4, black, 1.25);
      dart(c, 0, 0, 0, 1, true);
      c.restore();
    }
    const a = -.535, x = 156, y = 181;
    const impactX = x + cos(a) * 166, impactY = y + sin(a) * 166;
    splatter(c, impactX, impactY, a, 1.13 + hover * .15, 93);
    shards(c, impactX, impactY, a, 1 + hover * .07 + .022 * sin(2 * t), 15, 17);
    move(c, x, y, a);
    const recoil = 1.8 * sin(t * 2);
    shape(c, "M-149 -1L-30 -2L-48 0L-111 0Z");
    shape(c, "M-133 15L-39 11L-47 15Z");
    shape(c, "M-110 -14L-43 -14L-55 -11Z");
    line(c, -73, -22, -35, -22);
    line(c, -114, 24, -59, 24, "#aaa9a3");
    line(c, -123, 6, -82, 6, "#858580");
    dart(c, recoil - 3, 0, 0, 2.05);
    flash(c, 52 + recoil, 0, 0, .68 + recoil * .045);
    tracer(c, 68, 0, 0, 92, t);
    line(c, 107, -4, 151, -4, black, 1.2);
    line(c, 75, 5, 105, 5);
    c.restore();
    edges(c);
  }

  function rooftop(c, t, hover) {
    city(c, 0, 278, w, .87, 0, 43 + 4 * hover);
    city(c, 0, 277, w, .8, 1, 100 + 6 * hover);
    city(c, 0, 273, w, .46, 2, 111 + 12 * hover);
    shape(c, "M6 113Q76 192 116 158M0 104Q65 183 116 158M0 134Q54 195 94 173", null, "#999994", 1.4);
    line(c, 95, 130, 95, 243, "#92928e", 3);
    line(c, 82, 146, 108, 146, "#92928e", 2.4);
    line(c, 79, 157, 113, 157, "#92928e", 2.4);
    for (const [x, y, width] of [[-4, 221, 140], [263, 204, 174]]) {
      const start = x + (x < 0 ? 0 : 61);
      line(c, start, y - 25, start + 100, y - 25, black, 2);
      line(c, start, y - 15, start + 100, y - 15, black, 1);
      for (let i = 0; i <= 4; i++) line(c, start + i * 23, y - 25, start + i * 23, y, black, 1.8);
      c.fillStyle = paper;
      c.fillRect(x, y, width, h - y);
      hatch(c, x, y + 7, width, 17, "#9e9e99", 4.4);
      line(c, x, y, x + width, y, black, 4);
      line(c, x + 1, y + 7, x + width - 1, y + 7, black, 1.4);
      const edge = x < 0 ? x + width - 4 : x + 4;
      line(c, edge, y + 1, edge, h, black, 2);
      line(c, x + 20, y + 46, x + width - 20, y + 46, grey, 1.2);
      for (let i = 28; i < width - 28; i += 19) {
        line(c, x + i, y + 35, x + i + 6, y + 35, black, 1.6);
      }
    }
    const dy = sin(t * 1.45) * 2;
    const a = -.111 - dy / 154;
    splatter(c, 313, 100, -.32, 1.03 + hover * .16, 286);
    shards(c, 313, 100, -.3, .81 + hover * .14, 94, 12);
    runner(c, 283, 150 - hover * 3, 1.35, -1, 3, "hit", t, true);
    line(c, 55, 149 + dy, 115, 140 + dy, "#777772", 1.1);
    line(c, 73, 153 + dy, 122, 146 + dy, black, 1.2);
    line(c, 99, 206, 149, 194, black, 1.2);
    runner(c, 145, 156 + dy, 1.63, 1, a, "air", t * 1.7, false, 1.5 + sin(t * 2.7));
    const muzzle = 242 - 1.6 * sin(t * 2.7);
    const my = 105 + dy * .5;
    flash(c, muzzle, my, a, .94 + .09 * sin(t * 4.7));
    tracer(c, muzzle + 14, my, a, 54, t, 2.5);
    line(c, 260, my - 5, 282, my - 7);
    line(c, 251, my + 7, 270, my + 5, "#595955", .8);
    fade(c, 0, 231, 0, 284, 0, 231, w, 72);
    edges(c);
  }

  const render = { crossfire, rooftop };
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");
  const buttons = [...document.querySelectorAll(".mode")].map(button => {
    const canvas = button.querySelector("canvas");
    const state = { button, canvas, draw: render[button.dataset.mode], t: 0, active: false, hover: 0 };
    button.addEventListener("pointerenter", e => { state.active = e.pointerType === "mouse"; });
    button.addEventListener("pointerleave", () => { state.active = false; });
    return state;
  });

  function draw(state, dt) {
    const { c, button, active } = state;
    const over = !reduce.matches && (active || button.matches(":focus-visible"));
    state.hover += (Number(over) - state.hover) * min(1, dt * 12);
    state.t += dt * (.66 + state.hover * 2.55);
    c.clearRect(0, 0, w, h);
    move(c, w / 2, h / 2, 0, 1 + .05 * state.hover);
    c.translate(-w / 2, -h / 2);
    state.draw(c, state.t, state.hover);
    c.restore();
  }

  function layout() {
    for (const state of buttons) {
      const box = state.canvas.getBoundingClientRect();
      if (!box.width) continue;
      const c = canvasSize(state.canvas, box.width, box.height, 3);
      c.scale(box.width / w, box.height / h);
      state.c = c;
      draw(state, 0);
    }
  }

  let last = 0, handle = 0;
  function tick(now) {
    if (now - last > 1000 / 30 - 1) {
      const dt = min(.06, (now - last) / 1000);
      for (const state of buttons) draw(state, dt);
      last = now;
    }
    handle = requestAnimationFrame(tick);
  }

  function stop() {
    cancelAnimationFrame(handle);
    for (const state of buttons) {
      state.hover = 0;
      state.active = false;
    }
  }

  function start() {
    stop();
    layout();
    if (!reduce.matches) handle = requestAnimationFrame(tick);
  }

  reduce.addEventListener("change", () => {
    if (!document.getElementById("menu").hidden) start();
  });
  return { start, stop, layout };
})();
