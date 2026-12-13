const { test } = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const { runInNewContext } = require("node:vm");

const script = readFileSync(join(__dirname, "..", "scripts", "navigation.js"), "utf8");

function setup({ embedded = false, hash = "" } = {}) {
  const location = new URL("https://example.org/play?theme=ink" + hash);
  const window = {};
  window.top = embedded ? {} : window;
  const calls = [];
  const history = {
    state: null,
    pushState(state, _, url) { calls.push("push"); this.state = state; location.href = url; },
    replaceState(state, _, url) { calls.push("replace"); this.state = state; location.href = url; },
    back() { calls.push("back"); }
  };
  const navigate = runInNewContext(script + "\nnavigateMode", { window, history, location });
  return { location, calls, go: id => navigate(id, mode => calls.push("start " + mode)) };
}

test("embedded mode changes never grow the host history", () => {
  const { go, calls, location } = setup({ embedded: true });
  go("crossfire");
  go("");
  go("rooftop");
  assert.equal(location.search + location.hash, "?theme=ink#rooftop");
  assert.deepEqual(calls, ["replace", "start crossfire", "replace", "start ", "replace", "start rooftop"]);
});

test("standalone restart and mode switching keep one entry above the menu", () => {
  const { go, calls } = setup();
  go("crossfire");
  go("crossfire");
  go("rooftop");
  go("");
  assert.deepEqual(calls, ["push", "start crossfire", "start crossfire", "replace", "start rooftop", "back"]);
});

test("All modes on a direct link stays in the game", () => {
  const { go, calls, location } = setup({ hash: "#rooftop" });
  go("");
  assert.equal(location.hash, "");
  assert.deepEqual(calls, ["replace", "start "]);
});
