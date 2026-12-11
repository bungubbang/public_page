"use strict";

// 정답 직후 화면이 멈추던 버그(음수 반지름으로 그림이 실패) 회귀 확인.
// 진짜 캔버스처럼 반지름이 음수면 오류를 내는 가짜 캔버스로 그림을 그려 본다.
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const root = path.join(__dirname, "..");
function negative(name, values) {
  if (values.some(value => !Number.isFinite(value))) throw new Error(name + " got a non-finite value");
  if (values.some(value => value < 0)) throw new Error("IndexSizeError: " + name + " radius is negative");
}
const ctx = new Proxy({}, {
  get(target, key) {
    if (key in target) return target[key];
    if (key === "arc") return (x, y, r) => negative("arc", [r]);
    if (key === "ellipse") return (x, y, rx, ry) => negative("ellipse", [rx, ry]);
    if (key === "createLinearGradient" || key === "createRadialGradient") return () => ({ addColorStop() {} });
    if (key === "measureText") return () => ({ width: 10 });
    return () => {};
  },
  set(target, key, value) { target[key] = value; return true; },
});
const canvas = { width: 500, height: 700, getContext: () => ctx };
class FakeImage { addEventListener() {} set src(value) { this._src = value; } get src() { return this._src; } }
const context = { Image: FakeImage, window: { matchMedia: () => ({ matches: false, addEventListener() {} }) }, setTimeout, Promise, Math, console };
context.matchMedia = context.window.matchMedia;
vm.createContext(context);
vm.runInContext(fs.readFileSync(path.join(root, "runner-rules.js"), "utf8") + "\nthis.RunnerRules = RunnerRules;", context);
vm.runInContext(fs.readFileSync(path.join(root, "shared", "runner-art.js"), "utf8") + "\nthis.createRunnerArt = createRunnerArt;", context);

const { RunnerRules, createRunnerArt } = context;
const art = createRunnerArt({ motion: RunnerRules, assetBase: "assets/" });
let failures = 0;
let checked = 0;
for (const combo of [0, 3, 5, 10, 20]) {
  for (const delay of [1, 16, 50, 80, 120, 250, 400]) {
    for (const right of [true, false]) {
      art.setCombo(combo);
      const run = RunnerRules.start(Math.random, "low");
      const answeredAt = run.gate.startsAt + 1500;
      const lane = right ? run.gate.answer : 1 - run.gate.answer;
      RunnerRules.move(run, lane, answeredAt - 1000);
      RunnerRules.confirm(run, answeredAt);
      // 답을 기록한 시각보다 앞선 시각으로 그리는 상황(프레임 시각이 더 이를 때)
      for (const offset of [-delay, 0, delay]) {
        checked += 1;
        try {
          art.paint(canvas, run, answeredAt + offset, "forest");
        } catch (error) {
          failures += 1;
          if (failures <= 8) console.error("combo " + combo + " offset " + offset + " right " + right + ": " + error.message);
        }
      }
    }
  }
}
console.log("runner art checks " + checked + ", failures " + failures);
process.exitCode = failures ? 1 : 0;
