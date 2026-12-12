"use strict";

(() => {
  const byId = id => document.getElementById(id);
  const menu = byId("menu"), field = byId("field"), arena = byId("arena");
  const controls = byId("controls"), overlay = byId("overlay"), hint = byId("hint");
  const pauseButton = byId("pause-button"), abilityButton = byId("ability");
  const health = byId("health");
  const buttons = [...document.querySelectorAll(".mode")];
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const coarse = matchMedia("(pointer: coarse)");
  const modes = {
    crossfire: {
      game: Crossfire, ability: "Dash", movement: "Move", keys: "W A S D",
      tip: "Dash through enemies or bounce shots off cover.",
      touch: "Left drag moves  ·  Right drag aims and fires"
    },
    rooftop: {
      game: Rooftop, ability: "Jump", movement: "Run", keys: "A D",
      tip: "Double jump across gaps. Each new roof earns 50 points.",
      touch: "Left drag runs  ·  Right drag aims and fires"
    }
  };
  let mode, game, paused = false, frameHandle, lastFrame, accumulator, cooldownText;
  let touch = coarse.matches, pointer, lastAim, pendingAim, pendingFire = false, pendingAbility = false;
  let firing = false, previousScore = -1, previousLives = -1, previousWave = -1;
  const keys = new Set(), sticks = new Map();
  const fixedStep = 1 / 120;

  function paper() {
    const texture = document.createElement("canvas");
    texture.width = texture.height = 180;
    const c = texture.getContext("2d");
    const pixels = c.createImageData(180, 180);
    const rand = Ink.random(41);
    for (let i = 3; i < pixels.data.length; i += 4) pixels.data[i] = rand() * 125;
    c.putImageData(pixels, 0, 0);
    document.documentElement.style.setProperty("--grain", "url(" + texture.toDataURL() + ")");
  }

  function icon(button, id, label, key) {
    button.querySelector("use").setAttribute("href", "#" + id);
    button.setAttribute("aria-label", label);
    button.title = label + " (" + key + ")";
  }

  function soundIcon() {
    icon(byId("sound"), Sound.enabled ? "sound-on" : "sound-off", Sound.enabled ? "Mute sound" : "Enable sound", "M");
  }

  function toggleSound() {
    Sound.toggle();
    if (!canPlay()) Sound.stop(200);
    soundIcon();
  }

  function fullscreenIcon() {
    const expanded = Boolean(document.fullscreenElement);
    icon(byId("fullscreen"), expanded ? "collapse" : "expand", expanded ? "Exit fullscreen" : "Enter fullscreen", "F");
  }

  async function toggleFullscreen() {
    if (!document.fullscreenEnabled) return;
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {
      fullscreenIcon();
    }
  }

  function changeText(el, text) {
    if (el.textContent !== text) el.textContent = text;
  }

  function legend() {
    const data = modes[mode];
    document.body.classList.toggle("touch", touch);
    abilityButton.hidden = !touch || paused || game?.phase === "over";
    abilityButton.textContent = data.ability;
    abilityButton.disabled = false;
    controls.replaceChildren();
    cooldownText = null;
    if (touch) {
      controls.textContent = data.touch;
      return;
    }
    const shortcut = (keys, label) => {
      const wrapper = document.createElement("span");
      for (const key of keys.split(" ")) {
        const keycap = document.createElement("kbd");
        keycap.textContent = key;
        wrapper.append(keycap);
      }
      const text = document.createElement("span");
      text.textContent = label;
      wrapper.append(text);
      controls.append(wrapper);
      return text;
    };
    shortcut(data.keys, data.movement);
    shortcut("Mouse", "Aim & fire");
    cooldownText = shortcut("Space", data.ability);
    shortcut("← ↑ ↓ →", "Fire");
    shortcut("Esc", "Pause");
  }

  function hud() {
    if (previousScore !== game.score) {
      previousScore = game.score;
      byId("score").textContent = String(game.score).padStart(5, "0");
    }
    if (previousWave !== game.wave) {
      previousWave = game.wave;
      byId("wave").textContent = String(game.wave).padStart(2, "0");
    }
    if (previousLives !== game.lives) {
      previousLives = game.lives;
      health.setAttribute("aria-valuenow", game.lives);
      health.setAttribute("aria-valuetext", game.lives + " of 3 health");
    }
    const data = modes[mode];
    const cooling = game.cooldown > 0;
    if (cooldownText) {
      cooldownText.classList.toggle("charging", cooling);
      cooldownText.style.setProperty("--ready", cooling ? (1 - game.cooldown / game.abilityTime) * 100 + "%" : "100%");
    }
    if (touch) {
      abilityButton.disabled = cooling;
      changeText(abilityButton, cooling ? (Math.ceil(game.cooldown * 10) / 10).toFixed(1) : data.ability);
    }
    let text = "";
    if (game.phase === "ready") text = data.tip;
    else if (game.messageTime > 0 && game.phase === "live") text = game.message;
    changeText(hint, text);
  }

  function release() {
    keys.clear();
    sticks.clear();
    pendingAbility = pendingFire = firing = false;
    pointer = pendingAim = null;
  }

  function arrowAim() {
    const x = Number(keys.has("ArrowRight")) - Number(keys.has("ArrowLeft"));
    const y = Number(keys.has("ArrowDown")) - Number(keys.has("ArrowUp"));
    return x || y ? { x, y } : null;
  }

  function input() {
    const held = (...codes) => Number(codes.some(code => keys.has(code)));
    const aim = arrowAim() || pendingAim;
    const dx = held("KeyD") - held("KeyA");
    const dy = mode === "crossfire" ? held("KeyS") - held("KeyW") : 0;
    const length = Math.max(1, Math.hypot(dx, dy));
    const press = {
      dx: dx / length, dy: dy / length, point: pointer, ability: pendingAbility,
      stick: null, touches: [], touch, fire: firing || pendingFire || keys.has("KeyX")
    };
    if (aim) {
      press.stick = aim;
      press.fire = true;
      press.point = null;
    }
    for (const stick of sticks.values()) {
      press.touches.push(stick);
      if (stick.type === "move") {
        press.dx = stick.dx;
        press.dy = stick.dy;
      } else {
        press.fire = true;
        if (Math.hypot(stick.dx, stick.dy) >= .18) press.stick = { x: stick.dx, y: stick.dy };
      }
    }
    press.engage = Boolean(press.dx || press.dy || press.ability || press.fire);
    return press;
  }

  function frame(time) {
    if (!game || paused || game.phase === "over") return;
    accumulator += Math.min(.067, (time - lastFrame) / 1000);
    lastFrame = time;
    const state = input();
    if (game.phase === "ready" && !state.engage && pointer === lastAim) {
      accumulator = 0;
      frameHandle = requestAnimationFrame(frame);
      return;
    }
    while (accumulator >= fixedStep) {
      game.step(fixedStep, state);
      lastAim = pointer;
      pendingAim = null;
      state.ability = pendingAbility = pendingFire = false;
      accumulator -= fixedStep;
    }
    game.draw(state);
    hud();
    if (game.phase === "over") {
      Sound.play("over");
      summary();
      return;
    }
    frameHandle = requestAnimationFrame(frame);
  }

  function run() {
    cancelAnimationFrame(frameHandle);
    paused = false;
    accumulator = 0;
    lastFrame = performance.now();
    overlay.hidden = true;
    byId("home").disabled = pauseButton.disabled = false;
    abilityButton.hidden = !touch;
    field.focus({ preventScroll: true });
    game.draw(input());
    hud();
    frameHandle = requestAnimationFrame(frame);
  }

  function summary() {
    const over = game.phase === "over";
    Sound.stop(over ? 850 : 0);
    paused = !over;
    cancelAnimationFrame(frameHandle);
    release();
    overlay.hidden = false;
    byId("home").disabled = pauseButton.disabled = true;
    byId("resume").hidden = over;
    abilityButton.hidden = true;
    byId("summary-mode").textContent = mode;
    byId("result").textContent = over ? "Game over" : "Paused";
    let stats = "Wave " + game.wave + "   ·   Score " + game.score;
    if (over) {
      try {
        const key = "linefire-best-" + mode;
        const best = Math.max(Number(localStorage.getItem(key)) || 0, game.score);
        localStorage.setItem(key, String(best));
        stats += "   ·   Best " + best;
      } catch {}
    }
    byId("final-score").textContent = stats;
    byId(over ? "restart" : "resume").focus({ preventScroll: true });
  }

  function togglePause() {
    if (!game || game.phase === "over" || game.phase === "ending") return;
    if (paused) {
      Sound.unlock();
      run();
    } else summary();
  }

  function start(id) {
    if (!Object.hasOwn(modes, id)) id = "";
    cancelAnimationFrame(frameHandle);
    release();
    paused = false;
    overlay.hidden = true;
    document.body.classList.toggle("playing", !!id);
    arena.hidden = !id;
    menu.hidden = !!id;
    window.scrollTo(0, 0);
    const previous = mode;
    mode = id;
    game = null;
    if (!id) {
      Sound.stop(200);
      document.title = "Linefire";
      Posters.start();
      if (previous) buttons.find(btn => btn.dataset.mode === previous).focus({ preventScroll: true });
      return;
    }
    Posters.stop();
    const name = id.charAt(0).toUpperCase() + id.slice(1);
    document.title = name + " · Linefire";
    byId("mode-name").textContent = name;
    legend();
    previousScore = previousLives = previousWave = -1;
    game = new modes[id].game(field, Sound.play, reduced.matches);
    run();
  }

  function go(id) {
    Sound.unlock();
    Sound.play("select");
    const url = location.href.split("#")[0] + (id ? "#" + id : "");
    if (location.href !== url) {
      try { history.pushState(null, "", url); }
      catch { location.hash = id; }
    }
    start(id);
  }

  function setTouch(value) {
    if (touch === value) return;
    touch = value;
    if (game) {
      legend();
      game.resize();
    }
  }

  function canPlay() {
    return game && !paused && (game.phase === "live" || game.phase === "ready");
  }

  function point(e) {
    return { x: e.clientX, y: e.clientY };
  }

  field.addEventListener("pointerdown", e => {
    if (!canPlay() || e.button !== 0) return;
    e.preventDefault();
    field.focus({ preventScroll: true });
    field.setPointerCapture(e.pointerId);
    Sound.unlock();
    setTouch(e.pointerType === "touch");
    if (touch) {
      const type = e.clientX < innerWidth / 2 ? "move" : "aim";
      if ([...sticks.values()].some(stick => stick.type === type)) return;
      sticks.set(e.pointerId, { ...point(e), dx: 0, dy: 0, type });
      if (type !== "move") {
        pendingFire = true;
        pointer = point(e);
      }
    } else {
      firing = pendingFire = true;
      pointer = point(e);
    }
  });

  field.addEventListener("pointermove", e => {
    if (!canPlay()) return;
    const stick = sticks.get(e.pointerId);
    if (stick) {
      const dx = e.clientX - stick.x, dy = e.clientY - stick.y;
      const d = Math.max(34, Math.hypot(dx, dy));
      if (stick.type === "move" && mode === "rooftop" && stick.dy > -.65 && dy / d <= -.65) pendingAbility = true;
      stick.dx = dx / d;
      stick.dy = dy / d;
    } else if (e.pointerType !== "touch") {
      setTouch(false);
      pointer = point(e);
    }
  });

  function pointerUp(e) {
    if (e.pointerType === "touch") sticks.delete(e.pointerId);
    else firing = false;
  }

  for (const event of ["pointerup", "pointercancel", "lostpointercapture"]) field.addEventListener(event, pointerUp);
  // Touch input may only activate audio on release, especially on a direct mode link.
  arena.addEventListener("pointerup", e => {
    if (e.pointerType !== "mouse" && canPlay() && (e.target === field || e.target === abilityButton)) Sound.unlock();
  });
  field.addEventListener("pointerleave", e => {
    if (!firing && e.pointerType !== "touch") pointer = null;
  });
  field.addEventListener("contextmenu", e => e.preventDefault());
  abilityButton.addEventListener("pointerdown", e => {
    if (!canPlay()) return;
    e.preventDefault();
    Sound.unlock();
    pendingAbility = true;
  });
  abilityButton.addEventListener("click", e => { if (e.detail === 0 && canPlay()) pendingAbility = true; });

  document.addEventListener("keydown", e => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const code = e.code;
    if (e.repeat && !keys.has(code)) return;
    if (!e.repeat) {
      if (/^Digit[12]$/.test(code)) return go(buttons[Number(code.at(-1)) - 1].dataset.mode);
      if (code === "KeyM") return toggleSound();
      if (code === "KeyF") return toggleFullscreen();
      if (game && code === "KeyR") return go(mode);
      if (game && (code === "Escape" || code === "KeyP")) return togglePause();
    }
    if (!canPlay() || !["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "KeyA", "KeyD", "KeyS", "KeyW", "Space", "KeyX"].includes(code)) return;
    if (code === "Space" && e.target instanceof HTMLButtonElement && e.target.matches(":focus-visible")) return;
    e.preventDefault();
    if (e.repeat) return;
    Sound.unlock();
    setTouch(false);
    if (code === "Space" || (mode === "rooftop" && code === "KeyW")) pendingAbility = true;
    keys.add(code);
    // A complete tap can land between two animation frames.
    if (code.startsWith("Arrow")) pendingAim = arrowAim();
    if (code === "KeyX") pendingFire = true;
  });
  document.addEventListener("keyup", e => keys.delete(e.code));

  for (const button of buttons) button.addEventListener("click", () => go(button.dataset.mode));
  for (const id of ["modes", "home"]) byId(id).addEventListener("click", () => go(""));
  for (const id of ["resume", "pause-button"]) byId(id).addEventListener("click", togglePause);
  byId("restart").addEventListener("click", () => go(mode));
  for (const [id, action] of [["sound", toggleSound], ["fullscreen", toggleFullscreen]]) {
    byId(id).addEventListener("click", e => {
      action();
      if (canPlay() && e.detail > 0) field.focus({ preventScroll: true });
    });
  }
  document.addEventListener("fullscreenchange", fullscreenIcon);
  if (!document.fullscreenEnabled) {
    byId("fullscreen").hidden = true;
    document.body.classList.add("no-fullscreen");
  }
  window.addEventListener("hashchange", () => {
    const id = location.hash.slice(1);
    if (mode !== id) start(id);
  });
  window.addEventListener("resize", () => {
    if (!game) return Posters.layout();
    game.resize();
    game.draw(input());
  });
  function onBlur() {
    release();
    if (!paused && game?.phase === "live") summary();
    else Sound.stop();
  }
  window.addEventListener("blur", onBlur);
  window.addEventListener("pagehide", onBlur);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) onBlur();
  });

  paper();
  soundIcon();
  start(location.hash.slice(1));
})();
