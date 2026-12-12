"use strict";

const Sound = (() => {
  let audio, master, noise, pending, stopTimer;
  let session, previousType;
  let enabled = true;
  try { enabled = localStorage.getItem("linefire-muted") !== "yes"; } catch {}

  function stop(delay = 0) {
    clearTimeout(stopTimer);
    if (delay && audio) {
      stopTimer = setTimeout(stop, delay);
      return;
    }
    if (audio && audio.state !== "closed") audio.close().catch(() => {});
    audio = master = noise = pending = null;
    if (session) {
      try { session.type = previousType; } catch {}
      session = null;
    }
  }

  function unlock() {
    const Context = window.AudioContext || window.webkitAudioContext;
    if (!enabled || !Context) return;
    clearTimeout(stopTimer);
    // Ask Safari for media playback before opening the context so the iPhone
    // Ring/Silent switch doesn't silence the effects. Media volume still applies.
    if (!session) {
      try {
        const current = navigator.audioSession;
        if (current) {
          previousType = current.type;
          current.type = "playback";
          session = current;
        }
      } catch {}
    }
    try {
      if (!audio || audio.state === "closed") {
        audio = new Context();
        master = audio.createGain();
        master.gain.value = .35;
        master.connect(audio.destination);
        noise = audio.createBuffer(1, Math.floor(.35 * audio.sampleRate), audio.sampleRate);
        const data = noise.getChannelData(0);
        for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
        audio.onstatechange = () => {
          if (audio?.state === "running" && pending) play(pending);
        };
      }
      if (audio.state !== "running") audio.resume().catch(() => {});
    } catch {
      // Audio may be unavailable even when the browser exposes AudioContext.
      stop();
    }
  }

  function note(from, to, seconds, gain, type = "sine", after = 0) {
    const t = audio.currentTime + after;
    const envelope = audio.createGain();
    envelope.connect(master);
    envelope.gain.setValueAtTime(.0001, t);
    envelope.gain.exponentialRampToValueAtTime(gain, t + .003);
    envelope.gain.exponentialRampToValueAtTime(.0001, t + seconds);
    let source, frequency;
    if (type === "noise") {
      source = audio.createBufferSource();
      source.buffer = noise;
      const filter = audio.createBiquadFilter();
      filter.type = "lowpass";
      filter.Q.value = .55;
      frequency = filter.frequency;
      source.connect(filter).connect(envelope);
    } else {
      source = audio.createOscillator();
      source.type = type;
      frequency = source.frequency;
      source.connect(envelope);
    }
    frequency.setValueAtTime(from, t);
    frequency.exponentialRampToValueAtTime(to, t + seconds);
    source.start(t);
    source.stop(t + seconds + .01);
  }

  function play(name) {
    if (!enabled || !audio) return;
    if (audio.state !== "running") {
      // Keep just the latest cue while Safari finishes the user gesture.
      pending = name;
      return;
    }
    pending = null;
    switch (name) {
      case "fire":
        note(380 + 70 * Math.random(), 85, .082, .27, "triangle");
        note(6800, 420, .087, .29, "noise");
        break;
      case "incoming": note(695, 256, .18, .18, "triangle"); break;
      case "bank": note(1570, 770, .084, .105); break;
      case "hit":
        note(185, 49, .12, .58);
        note(2600, 400, .145, .42, "noise");
        break;
      case "hurt":
        note(168, 32, .31, .64, "triangle");
        note(3200, 200, .26, .64, "noise");
        break;
      case "dash": note(790, 4300, .2, .35, "noise"); break;
      case "jump": note(168, 432, .16, .19, "triangle"); break;
      case "wave":
        note(440, 440, .17, .16);
        note(660, 660, .26, .19, "sine", .09);
        break;
      case "over":
        note(285, 260, .26, .3, "triangle");
        note(179, 130, .65, .3, "triangle", .15);
        break;
      case "select": note(716, 550, .094, .19, "triangle"); break;
    }
  }

  function toggle() {
    enabled = !enabled;
    if (enabled) {
      unlock();
      play("select");
    } else stop();
    try { localStorage.setItem("linefire-muted", enabled ? "no" : "yes"); } catch {}
  }

  return { unlock, play, stop, toggle, get enabled() { return enabled; } };
})();
