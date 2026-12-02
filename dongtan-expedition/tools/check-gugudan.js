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

function checkQuestion(item, key) {
  if (item.a < 2 || item.a > 9 || item.b < 1 || item.b > 9) fail("range " + key);
  if (item.total !== item.a * item.b) fail("product " + key);
  if (!item.options || item.options.length !== 2 || item.options[0] === item.options[1]) fail("options " + key);
  if (!item.options.includes(item.total)) fail("missing answer " + key);
  const wrong = item.options[0] === item.total ? item.options[1] : item.options[0];
  if (!Number.isFinite(wrong) || wrong === item.total) fail("bad distractor " + key + " " + wrong);
  if (item.options[item.answer] !== item.total) fail("answer index " + key);
}

function play(seed, decide) {
  const run = quiz.createRun(randomFrom(seed));
  const keys = [];
  const missed = [];
  let steps = 0;
  while (!run.snapshot().finished) {
    const question = run.next();
    if (!question) {
      fail("deck empty seed " + seed);
      break;
    }
    const key = question.a + "x" + question.b;
    if (keys.includes(key)) fail("repeat " + key + " seed " + seed);
    keys.push(key);
    checkQuestion(question, key);
    const correct = decide(steps);
    if (!correct) missed.push(key);
    run.judge(correct);
    steps += 1;
    if (steps > 40) {
      fail("loop seed " + seed);
      break;
    }
  }
  return { state: run.snapshot(), keys, missed };
}

for (let seed = 1; seed <= 24; seed += 1) {
  for (const mistakes of [0, 1, 2]) {
    const played = play(seed * 10 + mistakes, (step) => step >= mistakes);
    const state = played.state;
    if (!state.cleared || state.failed || state.correct !== quiz.CLEAR_CORRECT) fail("clear " + mistakes + " " + JSON.stringify(state));
    if (state.wrong !== mistakes) fail("wrong count " + state.wrong + " expected " + mistakes);
    if (state.asked !== quiz.CLEAR_CORRECT + mistakes) fail("asked " + state.asked + " for " + mistakes);
    if (played.keys.length !== state.asked) fail("key length " + played.keys.length);
    for (const key of played.missed) {
      if (played.keys.filter((item) => item === key).length !== 1) fail("reasked " + key);
    }
  }
  const wiped = play(seed * 10 + 3, (step) => step % 4 !== 3);
  if (wiped.state.cleared || !wiped.state.failed || wiped.state.wrong !== quiz.FAIL_WRONG) {
    fail("wipe " + JSON.stringify(wiped.state));
  }
  if (wiped.state.asked !== wiped.state.correct + quiz.FAIL_WRONG) fail("wipe asked " + wiped.state.asked);
  if (wiped.state.correct >= quiz.CLEAR_CORRECT) fail("wipe cleared by count");
  const early = play(seed * 10 + 7, () => false);
  if (early.state.asked !== quiz.FAIL_WRONG || early.state.correct !== 0 || early.state.wrong !== quiz.FAIL_WRONG || early.state.cleared) {
    fail("early wipe " + JSON.stringify(early.state));
  }
}

function checkBuilt(item, key) {
  checkQuestion(item, key);
  if (item.options[item.answer] !== item.total) fail("built answer " + key);
}

for (let dan = 2; dan <= 9; dan += 1) {
  const learn = quiz.createLearn(dan);
  const seen = [];
  let guard = 0;
  while (!learn.snapshot().finished) {
    const question = learn.question(randomFrom(dan * 20 + guard + 1));
    if (!question) {
      fail("learn ended early " + dan);
      break;
    }
    const phase = seen.filter((item) => item.endsWith(":read")).length < 9 ? "read" : "blank";
    const factor = (seen.filter((item) => item.endsWith(":" + phase)).length % 9) + 1;
    if (question.a !== dan || question.b !== factor || question.total !== dan * factor) {
      fail("learn runner " + dan + " expected " + factor + " got " + question.b);
    }
    if (question.phase !== phase || question.reveal !== (phase === "read")) fail("learn phase " + dan + " " + question.phase);
    if (phase === "read" && !question.hint) fail("read hint " + dan);
    checkBuilt(question, dan + "x" + factor);
    learn.judge(true);
    seen.push(dan + "x" + factor + ":" + phase);
    guard += 1;
    if (guard > 20) {
      fail("learn loop " + dan);
      break;
    }
  }
  const state = learn.snapshot();
  if (!state.finished || state.eliminated || state.trail.length !== 9) fail("learn done " + dan + " " + JSON.stringify(state));
  state.trail.forEach((line, index) => {
    if (line !== dan + "×" + (index + 1) + "=" + (dan * (index + 1))) fail("trail " + line);
  });
  if (seen.join() !== state.order.join()) fail("learn order log " + dan);

  const retry = quiz.createLearn(dan);
  const first = retry.question(randomFrom(dan + 99));
  const missed = retry.judge(false);
  if (missed.finished || missed.eliminated || missed.order.length !== 0) fail("learn miss advanced " + dan);
  const again = retry.question(randomFrom(dan + 199));
  if (again.a !== first.a || again.b !== first.b || again.phase !== "read" || !again.hint) fail("learn retry " + dan);
  checkBuilt(again, "retry " + dan);
  retry.judge(true);
  if (retry.snapshot().order[0] !== dan + "x1:read") fail("learn resume " + retry.snapshot().order[0]);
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
