"use strict";

const Ink = (() => {
  const black = "#161615", red = "#ec3024", paper = "#f9f8f4", grey = "#cfcec9";
  const tau = 2 * Math.PI;
  const { cos, sin, min, max, abs } = Math;
  const shapes = new Map();

  // A local seed keeps every speck of ink in place while a drawing moves.
  function random(seed) {
    let n = seed | 0;
    return () => {
      n = Math.imul(1664525, n) + 1013904223 | 0;
      return (n >>> 0) / 4294967296;
    };
  }

  function canvasSize(canvas, w, h, ratio = 2) {
    const pixelRatio = min(ratio, window.devicePixelRatio || 1);
    canvas.width = Math.round(w * pixelRatio);
    canvas.height = Math.round(h * pixelRatio);
    const c = canvas.getContext("2d");
    c.setTransform(canvas.width / w, 0, 0, canvas.height / h, 0, 0);
    c.lineCap = "round";
    c.lineJoin = "round";
    return c;
  }

  function move(c, x, y, a = 0, s = 1) {
    c.save();
    c.translate(x, y);
    if (a) c.rotate(a);
    if (s !== 1) c.scale(s, s);
  }

  function paint(c, fill, edge, weight, path) {
    if (fill) {
      c.fillStyle = fill;
      path ? c.fill(path) : c.fill();
    }
    if (edge) {
      c.strokeStyle = edge;
      c.lineWidth = weight;
      path ? c.stroke(path) : c.stroke();
    }
  }

  function shape(c, data, fill = black, edge, weight = 1) {
    if (!shapes.has(data)) shapes.set(data, new Path2D(data));
    paint(c, fill, edge, weight, shapes.get(data));
  }

  function poly(c, points, fill = black, edge, weight = 1) {
    c.beginPath();
    c.moveTo(points[0], points[1]);
    for (let i = 2; i < points.length; i += 2) c.lineTo(points[i], points[i + 1]);
    if (fill) c.closePath();
    paint(c, fill, edge, weight);
  }

  function line(c, x, y, x2, y2, color = black, width = 1) {
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x2, y2);
    c.strokeStyle = color;
    c.lineWidth = width;
    c.stroke();
  }

  function dot(c, x, y, r, fill = black, edge, weight = 1) {
    c.beginPath();
    c.arc(x, y, r, 0, tau);
    paint(c, fill, edge, weight);
  }

  function oval(c, x, y, rx, ry, a = 0, fill = black) {
    c.beginPath();
    c.ellipse(x, y, rx, ry, a, 0, tau);
    paint(c, fill);
  }

  function plus(c, x, y, r = 3.5, color = grey, width = 1) {
    line(c, x - r, y, x + r, y, color, width);
    line(c, x, y - r, x, y + r, color, width);
  }

  function hatch(c, x, y, w, h, color = grey, pitch = 5, width = 1) {
    c.save();
    c.beginPath();
    c.rect(x, y, w, h);
    c.clip();
    c.beginPath();
    for (let i = 0; i < w + h; i += pitch) {
      c.moveTo(x + i, y);
      c.lineTo(x + i - h, y + h);
    }
    paint(c, null, color, width);
    c.restore();
  }

  function wall(c, x, y, w, h, unit = 1) {
    const depth = 5 * unit;
    c.fillStyle = "#e5e4df";
    c.fillRect(x + depth, y + depth, w, h);
    c.fillStyle = paper;
    c.fillRect(x, y, w, h);
    hatch(c, x, y, w, h, "#c9c9c4", 5 * unit, .9 * unit);
    c.strokeStyle = "#494945";
    c.lineWidth = 1.3 * unit;
    c.strokeRect(x, y, w, h);
    line(c, x, y + h, x + w, y + h, black, 2.3 * unit);
  }

  function splatter(c, x, y, angle, scale, seed, color = red, density = 1) {
    const rand = random(seed);
    move(c, x, y, angle, scale);
    // Dense pool, tapered streaks and isolated drops form a directional splash.
    const points = [];
    for (let i = 0; i < 45; i++) {
      const a = i * tau / 45;
      const r = (6 + rand() ** 2 * 11) * (1 + .42 * cos(a));
      points.push(r * cos(a), r * sin(a));
    }
    poly(c, points, color);
    for (let i = 0; i < 23 * density; i++) {
      const a = (rand() - .5) * (i < 15 * density ? 2.1 : 6.2);
      const d = 10 + rand() ** 2 * (cos(a) > 0 ? 52 : 20);
      const w = rand() ** 2 * 3 + .5;
      const dx = cos(a) * d, dy = sin(a) * d;
      poly(c, [sin(a) * w, -cos(a) * w, dx, dy, -sin(a) * w, cos(a) * w], color);
      oval(c, dx, dy, w * (1 + rand()), .7 * w, a, color);
    }
    for (let i = 0; i < 108 * density; i++) {
      const a = (rand() - .5) * (i < 66 * density ? 2.15 : tau);
      const d = 5 + rand() ** 1.6 * (47 + cos(a) * 33);
      const r = (.35 + rand() ** 3.7 * 3.1) * (1.2 - d / 107);
      oval(c, cos(a) * d, sin(a) * d, r * (1 + rand() * 1.9), r, a, color);
    }
    c.restore();
  }

  function shards(c, x, y, angle, size, seed, count = 16) {
    const rand = random(seed);
    move(c, x, y, angle, size);
    for (let i = 0; i < count; i++) {
      const a = rand() * tau;
      const r = 14 + rand() * 48;
      const n = i % 4 === 0 ? 2.5 : 1;
      move(c, cos(a) * r, sin(a) * r, a + rand() - .5, (.45 + rand()) * n);
      poly(c, [-3, 1, 0, -1, 3 + rand() * 5, 0]);
      c.restore();
    }
    c.restore();
  }

  function flash(c, x, y, angle, scale = 1, color = black) {
    move(c, x, y, angle, scale);
    shape(c, "M-5 0L5 -2L1 -14L10 -5L25 -10L16 -3L44 0L15 3L23 9L9 5L2 13L5 2Z", color);
    shape(c, "M0 0L9 -1.4L29 0L9 1.5Z", paper);
    c.restore();
  }

  const fullHealth = { level: 1, critical: false, pulse: 0, angle: 0 };
  const green = "#2bd67b";

  function healthPaint(c, health, level) {
    if (health.level >= 1) return green;
    const { critical, pulse, angle } = health;
    const dx = sin(angle), dy = cos(angle);
    const paint = c.createLinearGradient(dx * (level - .45), dy * (level - .45),
      dx * (level + .45), dy * (level + .45));
    const empty = critical ? `rgb(249, ${241 - pulse * 29}, ${237 - pulse * 28})` : paper;
    const color = critical ? `rgb(${205 + pulse * 50}, ${26 + pulse * 29}, ${22 + pulse * 20})` : green;
    paint.addColorStop(0, empty);
    paint.addColorStop(1, color);
    return paint;
  }

  function healthGlow(c, health) {
    if (!health.critical) return;
    c.shadowColor = `rgba(236,48,36,${.09 + health.pulse * .52})`;
    c.shadowBlur = (3 + health.pulse * 8) * min(window.devicePixelRatio || 1, 2);
  }

  // Area above a horizontal cut through a triangle, given its three sorted heights.
  function areaAbove([top, middle, bottom], cut) {
    if (cut <= top) return 0;
    if (cut >= bottom) return 1;
    if (cut < middle) return (cut - top) ** 2 / ((middle - top) * (bottom - top));
    return 1 - (bottom - cut) ** 2 / ((bottom - middle) * (bottom - top));
  }

  // Each half of the arrow has equal area. Solve for a level that preserves the
  // same amount of color even when the narrow point turns toward the ground.
  function arrowLevel(health) {
    if (health.level >= 1) return 0;
    const dx = sin(health.angle), dy = cos(health.angle);
    const heights = sign => [24 * dx, -9 * dx, -16 * dx + sign * 14 * dy].sort((a, b) => a - b);
    const left = heights(-1), right = heights(1);
    let low = min(left[0], right[0]), high = max(left[2], right[2]);
    for (let i = 0; i < 10; i++) {
      const cut = (low + high) / 2;
      const empty = (areaAbove(left, cut) + areaAbove(right, cut)) / 2;
      if (empty < 1 - health.level) low = cut;
      else high = cut;
    }
    return (low + high) / 2;
  }

  function dart(c, x, y, angle, size, hollow = false, health = fullHealth) {
    move(c, x, y, angle, size);
    c.lineJoin = "miter";
    c.miterLimit = 6;
    if (hollow) {
      shape(c, "M18 0L-12 -10L-7 0L-12 10Z", paper, black, 2.35);
      shape(c, "M6 0L-6 -2L-4 0L-6 2Z");
    } else {
      healthGlow(c, health);
      shape(c, "M24 0L-16 -14L-9 0L-16 14Z", healthPaint(c, health, arrowLevel(health)), black, 2.3);
      c.shadowBlur = 0;
      shape(c, "M-12 -1.6L6 0L-12 1.6L-18 0Z");
    }
    c.restore();
  }

  // Poses are measured from the hips, with a planted foot at y = 34.
  function runner(c, x, y, scale, facing, aim, pose, phase, npc = false, recoil = 0, health = fullHealth) {
    move(c, x, y, 0, scale);
    c.scale(facing, 1);
    const air = pose === "air", hit = pose === "hit", run = pose === "run";
    // Linear travel on the planted half of each step keeps the foot on the roof.
    const stride = run ? Math.asin(sin(phase)) * 2 / Math.PI : .53;
    const bob = run ? -3 * abs(cos(phase)) : sin(phase * 2) * .7;
    const lean = hit ? -16 : air ? 12 : run ? 10 : 5;
    const sy = -24 + bob;
    const weight = npc ? 4 : 5.6;
    const parts = [];
    const limb = (points, width = weight) => parts.push({ points, width });
    const foot = (a, b, q, r, tx, ty) => {
      limb([0, 0, a, b, q, r]);
      limb([q, r, q + tx, r + ty], weight + .85);
    };
    if (air) {
      foot(-12, 13, -33, 7, -1, 6);
      foot(20, -2, 11, 19, 6, 2);
    } else if (hit) {
      foot(17, 12, 14, 33, 6, -3);
      foot(5, 18, -8, 33, 5, 0);
    } else {
      for (let i = -1; i <= 1; i += 2) {
        const lift = run ? max(0, i * cos(phase)) : 0;
        foot(i * stride * 14 + 5 + lift * 9, 16 - lift * 6,
          i * stride * 23 - lift * 9, 31 - lift * 14, 6, lift * 3);
      }
    }
    if (!npc) {
      const sway = sin(phase * 1.3) * 3;
      poly(c, [lean, sy - 2, lean - 18, sy - 4, -26, sy + 1 + sway,
        -52, sy - 1 + sway, -28, sy + 6 + sway, -8, sy + 2, lean, sy + 5]);
      poly(c, [lean, sy + 2, -10, sy + 4, -21, sy + 10, -39, sy + 12, -19, sy + 13, -6, sy + 8]);
    }
    limb([0, 0, lean, sy], npc ? 6 : 8.3);
    const a = Math.atan2(sin(aim), cos(aim) * facing);
    const wrist = 20 - recoil;
    if (hit) {
      limb([lean, sy, -29, sy + 9, -42, sy + 4]);
      limb([lean, sy, 1, sy - 6, 9, sy - 22]);
    } else {
      const arm = (x, y) => [lean + x * cos(a) - y * sin(a), sy + x * sin(a) + y * cos(a)];
      limb([lean, sy, ...arm(6, 10), ...arm(wrist, 0)], weight - .8);
      limb([lean, sy, ...arm(15, 5), ...arm(wrist + 7, -2)], weight - .6);
    }

    // Ink the whole silhouette before filling it, so joints meet without seams.
    const bottom = air ? 24 : 34;
    const level = bottom - (bottom - (sy - 23)) * health.level;
    const fill = npc ? paper : healthPaint(c, health, level);
    if (!npc) healthGlow(c, health);
    for (const part of parts) poly(c, part.points, null, black, part.width + (npc ? 0 : 4.3));
    c.shadowBlur = 0;
    if (!npc) for (const part of parts) poly(c, part.points, null, fill, part.width);
    if (!hit) {
      move(c, lean, sy, a);
      c.translate(wrist, 0);
      shape(c, "M-3 -5H19V0H4L3 5H-2L0 0H-3Z");
      line(c, 18, -3, 27, -3, black, 2.4);
      line(c, 8, -1.3, 14, -1.3, paper, .9);
      c.restore();
    }
    const headX = lean + (hit ? -6 : 2);
    if (!npc) healthGlow(c, health);
    dot(c, headX, sy - 12, npc ? 9.5 : 11, fill, black, npc ? 3.5 : 2.5);
    if (!npc) {
      move(c, headX, sy - 12, air ? -.11 : .06);
      c.shadowBlur = 0;
      shape(c, "M-2 -1L11 -4L11 0L1 1.5Z");
      c.restore();
    }
    c.restore();
  }

  function city(c, x, ground, width, zoom, layer, offset = 0) {
    const unit = 73 * zoom;
    const shade = ["#e9e8e3", "#deded9", "#c9c9c5"][layer];
    const outline = ["#deded9", "#d3d3ce", "#b5b5b0"][layer];
    const first = Math.floor(offset / unit) - 1;
    for (let i = first; i < (width + offset) / unit + 1; i++) {
      const rand = random(Math.imul(i + 102, 4563) + layer * 77);
      const h = zoom * (22 + 95 * rand() ** 2 + (2 - layer) * 19);
      const roof = ground - h;
      const left = x + i * unit - offset;
      const w = (42 + rand() * 36) * zoom;
      c.fillStyle = shade;
      c.fillRect(left, roof, w, h);
      c.fillRect(left + w * .22, roof - zoom * 7, w * .3, zoom * 8);
      if (rand() < .54) {
        const pole = left + w * .34;
        const end = roof - (20 + rand() * 28) * zoom;
        line(c, pole, roof, pole, end, outline, zoom * 1.5);
        line(c, pole - 8 * zoom, end + 7 * zoom, pole + 10 * zoom, end + 7 * zoom, outline, zoom);
      }
      c.fillStyle = outline;
      c.fillRect(left + w * .8, roof, w * .2, h);
      if (layer === 0) continue;
      c.fillStyle = paper;
      for (let j = 5; j < w / zoom - 6; j += 9) {
        if (rand() < .28) continue;
        for (let k = 7; k < h / zoom; k += 11) {
          if (rand() > .2) c.fillRect(left + j * zoom, roof + k * zoom, 3.5 * zoom, 5 * zoom);
        }
      }
    }
  }

  return { black, red, paper, grey, tau, random, canvasSize, move, shape, poly, line, dot,
    oval, plus, hatch, wall, splatter, shards, flash, dart, runner, city };
})();
