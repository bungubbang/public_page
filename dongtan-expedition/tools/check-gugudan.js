"use strict";

const quiz = require("../gugudan/quiz.js");
let failures = 0;

function fail(message) {
  failures += 1;
  if (failures <= 12) console.error(message);
}

for (let dan = 2; dan <= 9; dan += 1) {
  const steps = quiz.learnSteps(dan);
  if (steps.length !== 9) fail("learn length " + dan);
  steps.forEach((step, index) => {
    if (step.a !== dan || step.b !== index + 1 || step.total !== dan * (index + 1)) {
      fail("learn order " + JSON.stringify(step));
    }
  });
}

function randomFrom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

for (let run = 0; run < 400; run += 1) {
  const paper = quiz.makeChallenge(randomFrom(run + 1), 30);
  if (paper.length !== 30) fail("count " + paper.length);
  const seen = new Set();
  paper.forEach((item, index) => {
    const key = item.a + "x" + item.b;
    if (seen.has(key)) fail("duplicate " + key);
    seen.add(key);
    if (item.a < 2 || item.a > 9 || item.b < 1 || item.b > 9) fail("range " + key);
    if (item.total !== item.a * item.b) fail("product " + key);
    if (!item.options || item.options.length !== 2 || item.options[0] === item.options[1]) fail("options " + key);
    if (!item.options.includes(item.total)) fail("missing answer " + key);
    const wrong = item.options[0] === item.total ? item.options[1] : item.options[0];
    if (!Number.isFinite(wrong) || wrong === item.total) fail("bad distractor " + key + " " + wrong);
    if (item.options[item.answer] !== item.total) fail("answer index " + key);
    const seconds = quiz.secondsFor(index);
    if (!(seconds <= 6.2 && seconds >= 3.2)) fail("time " + seconds);
  });
}

const clearFast = { cleared: true, time: 40, correct: 30, at: 2 };
const clearSlow = { cleared: true, time: 50, correct: 30, at: 1 };
const missMany = { cleared: false, time: 20, correct: 20, at: 3 };
const missFew = { cleared: false, time: 10, correct: 10, at: 4 };
const missSameFast = { cleared: false, time: 15, correct: 20, at: 5 };
const order = [missFew, clearSlow, missMany, clearFast, missSameFast].sort(quiz.compareRanks);
const labels = order.map((item) => (item.cleared ? "clear" + item.time : "miss" + item.correct + "t" + item.time));
const expected = ["clear40", "clear50", "miss20t15", "miss20t20", "miss10t10"];
if (labels.join() !== expected.join()) fail("rank " + labels.join(" > "));

console.log("gugudan checks failures " + failures);
process.exit(failures === 0 ? 0 : 1);
