const { test } = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const { runInNewContext } = require("node:vm");

const script = readFileSync(join(__dirname, "..", "scripts", "sound.js"), "utf8");

function setup({ session = { type: "auto" }, muted = false, unavailable = false } = {}) {
  const contexts = [];
  const param = { setValueAtTime() {}, exponentialRampToValueAtTime() {} };
  class AudioContext {
    constructor() {
      if (unavailable) throw new Error("Audio disabled");
      this.typeAtOpen = session?.type;
      this.state = "suspended";
      this.sampleRate = 8000;
      this.currentTime = this.starts = this.resumes = 0;
      contexts.push(this);
    }
    createGain() { return { gain: param, connect() {} }; }
    createBuffer() { return { getChannelData: () => new Float32Array(10) }; }
    createOscillator() {
      return { frequency: param, connect() {}, start: () => this.starts++, stop() {} };
    }
    async resume() { this.resumes++; }
    async close() { this.state = "closed"; }
    activate() {
      this.state = "running";
      this.onstatechange();
    }
  }
  const sound = runInNewContext(script + "\nSound", {
    window: { AudioContext }, navigator: { audioSession: session },
    localStorage: {
      getItem: () => muted ? "yes" : "no",
      setItem: (_, value) => { muted = value === "yes"; }
    },
    setTimeout, clearTimeout
  });
  return { sound, contexts, session };
}

test("requests playback before starting audio and restores the prior session on mute", () => {
  const { sound, contexts, session } = setup({ session: { type: "ambient" } });
  assert.equal(contexts.length, 0);
  sound.unlock();
  assert.equal(contexts[0].typeAtOpen, "playback");
  sound.toggle();
  assert.equal(contexts[0].state, "closed");
  assert.equal(session.type, "ambient");
  sound.unlock();
  assert.equal(contexts.length, 1);
  sound.toggle();
  assert.equal(contexts[1].typeAtOpen, "playback");
});

test("recovers interrupted audio and plays only the latest pending effect", () => {
  const { sound, contexts } = setup();
  sound.unlock();
  const context = contexts[0];
  sound.play("select");
  assert.equal(context.starts, 0);
  context.activate();
  assert.equal(context.starts, 1);
  context.state = "interrupted";
  sound.unlock();
  assert.equal(context.resumes, 2);
  sound.play("wave");
  sound.play("jump");
  context.activate();
  assert.equal(context.starts, 2);
  assert.equal(contexts.length, 1);
});

test("saved mute and unavailable audio leave the audio session alone", () => {
  for (const options of [{ muted: true }, { unavailable: true }]) {
    const { sound, contexts, session } = setup(options);
    sound.unlock();
    sound.play("select");
    assert.equal(contexts.length, 0);
    assert.equal(session.type, "auto");
  }
});

test("normal Web Audio still works with a missing or read-only session API", async () => {
  for (const session of [null, Object.freeze({ type: "auto" })]) {
    const { sound, contexts } = setup({ session });
    sound.unlock();
    const context = contexts[0];
    context.activate();
    sound.stop(1);
    sound.unlock();
    await new Promise(resolve => setTimeout(resolve, 10));
    sound.play("select");
    assert.equal(context.starts, 1);
    sound.stop();
    assert.equal(context.state, "closed");
  }
});
