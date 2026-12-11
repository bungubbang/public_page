"use strict";

const fs = require("fs");
const path = require("path");
const vm = require("vm");

const rulesPath = path.join(__dirname, "..", "runner-rules.js");
const context = {};
vm.createContext(context);
vm.runInContext(fs.readFileSync(rulesPath, "utf8") + "\nthis.RunnerRules = RunnerRules;", context);

const { question, MODES } = context.RunnerRules;
const limits = { low: 100, middle: 100, high: 198 };
const perDifficulty = 120000;
let failures = 0;
let checked = 0;

function fail(message) {
  failures += 1;
  if (failures <= 12) console.error(message);
}

for (const difficulty of ["low", "middle", "high"]) {
  const schedule = MODES[difficulty].schedule;
  const limit = limits[difficulty];
  for (let i = 0; i < perDifficulty; i += 1) {
    const slot = schedule[i % schedule.length];
    const number = slot.stage === 0 && slot.step === 0 && i === 0 ? 0 : i + 1;
    {
      const stage = slot.stage;
      const item = question(stage, number, Math.random, undefined, difficulty, slot.step);
      checked += 1;
      const bigger = Math.max(item.a, item.b);
      const options = item.options;
      if (!Number.isFinite(item.a) || !Number.isFinite(item.b) || !Number.isFinite(item.total)) {
        fail(difficulty + " stage " + (stage + 1) + " non-finite operands " + JSON.stringify(item));
        continue;
      }
      if (!(item.total > bigger)) {
        fail(difficulty + " stage " + (stage + 1) + " total " + item.total + " <= " + bigger);
      }
      if (!Array.isArray(options) || options.length !== 2) {
        fail(difficulty + " bad options " + JSON.stringify(item));
        continue;
      }
      for (const option of options) {
        if (!Number.isFinite(option)) fail(difficulty + " non-finite option " + JSON.stringify(item));
        else if (!(option > bigger)) fail(difficulty + " stage " + (stage + 1) + " option " + option + " <= " + bigger + " for " + item.a + "+" + item.b);
        else if (option > limit) fail(difficulty + " option " + option + " over " + limit);
      }
      if (options[0] === options[1] || !options.includes(item.total)) {
        fail(difficulty + " distractor invalid " + JSON.stringify(item));
      }
    }
  }
}

// 첫 문제는 매번 같지 않고, 정답 칸도 왼쪽/오른쪽이 섞여야 한다.
const { start, advance, move, confirm } = context.RunnerRules;
for (const difficulty of ["low", "middle", "high"]) {
  const firsts = new Set();
  const answers = new Set();
  for (let i = 0; i < 200; i += 1) {
    const run = start(Math.random, difficulty);
    firsts.add(run.gate.a + "+" + run.gate.b);
    answers.add(run.gate.answer);
  }
  if (firsts.size < 3) fail(difficulty + " first question barely changes: " + [...firsts].join(" "));
  if (answers.size !== 2) fail(difficulty + " first answer always on one side");

  // 아무것도 고르지 않고 시간이 다 되면, 서 있던 칸이 정답이어도 오답이다.
  for (let i = 0; i < 200; i += 1) {
    const run = start(Math.random, difficulty);
    const gate = run.gate;
    if (run.destination !== gate.answer) move(run, gate.answer, gate.startsAt - 1000);
    const events = advance(run, gate.endsAt);
    if (events.length !== 1 || events[0].kind !== "wrong" || !events[0].timedOut) {
      fail(difficulty + " timeout should be a miss " + JSON.stringify(events[0]));
      break;
    }
  }
  // 직접 고른 정답은 정답이다.
  for (let i = 0; i < 200; i += 1) {
    const run = start(Math.random, difficulty);
    const gate = run.gate;
    const at = gate.startsAt + 800;
    if (run.destination !== gate.answer) move(run, gate.answer, at - 1000);
    const events = confirm(run, at);
    if (events.length !== 1 || events[0].kind !== "right") {
      fail(difficulty + " chosen answer not right " + JSON.stringify(events[0]));
      break;
    }
  }
}

console.log("checked " + checked + " questions, failures " + failures);
process.exit(failures === 0 ? 0 : 1);
