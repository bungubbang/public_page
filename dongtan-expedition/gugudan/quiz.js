"use strict";

const GugudanQuiz = (() => {
  function learnSteps(dan) {
    const steps = [];
    for (let factor = 1; factor <= 9; factor += 1) {
      steps.push({ a: dan, b: factor, total: dan * factor });
    }
    return steps;
  }

  function distractorFor(a, b, random) {
    const total = a * b;
    const raw = [a * (b - 1), a * (b + 1), (a - 1) * b, (a + 1) * b];
    const options = [];
    for (const value of raw) {
      if (value > 0 && value !== total && !options.includes(value)) options.push(value);
    }
    if (!options.length) return total + 1;
    return options[Math.floor(random() * options.length)];
  }

  const CLEAR_CORRECT = 30;
  const FAIL_WRONG = 3;

  function shufflePool(random) {
    const pool = [];
    for (let a = 2; a <= 9; a += 1) {
      for (let b = 1; b <= 9; b += 1) pool.push({ a, b, total: a * b });
    }
    for (let i = pool.length - 1; i > 0; i -= 1) {
      const j = Math.floor(random() * (i + 1));
      const swap = pool[i];
      pool[i] = pool[j];
      pool[j] = swap;
    }
    return pool;
  }

  function asQuestion(item, random) {
    const wrong = distractorFor(item.a, item.b, random);
    const answer = random() < .5 ? 0 : 1;
    return {
      a: item.a,
      b: item.b,
      total: item.total,
      options: answer === 0 ? [item.total, wrong] : [wrong, item.total],
      answer,
    };
  }

  function makeChallenge(random, count = 30) {
    return shufflePool(random).slice(0, count).map((item) => asQuestion(item, random));
  }

  function createRun(random) {
    const pool = shufflePool(random);
    let cursor = 0;
    let correct = 0;
    let wrong = 0;
    let finished = false;
    const questions = [];

    function snapshot() {
      return {
        correct,
        wrong,
        asked: questions.length,
        cleared: finished && correct >= CLEAR_CORRECT,
        failed: finished && wrong >= FAIL_WRONG,
        finished,
        questions: questions.slice(),
      };
    }

    function next() {
      if (finished || cursor >= pool.length) return null;
      const question = asQuestion(pool[cursor], random);
      cursor += 1;
      questions.push(question);
      return question;
    }

    function judge(isCorrect) {
      if (finished || questions.length === 0) return snapshot();
      if (isCorrect) correct += 1;
      else wrong += 1;
      finished = correct >= CLEAR_CORRECT || wrong >= FAIL_WRONG;
      return snapshot();
    }

    return { next, judge, snapshot };
  }

  function createLearn(dan) {
    const steps = learnSteps(dan);
    let round = 0;
    let index = 0;
    let missed = false;
    let finished = false;
    const trail = [];
    const order = [];

    function snapshot() {
      return {
        dan,
        index,
        phase: finished ? "done" : round === 0 ? "read" : "blank",
        hint: !finished && (round === 0 || missed),
        finished,
        eliminated: false,
        trail: trail.map((step) => step.a + "×" + step.b + "=" + step.total),
        order: order.slice(),
      };
    }

    function question(random) {
      if (finished) return null;
      const step = steps[index];
      const built = asQuestion(step, random);
      const state = snapshot();
      return { ...built, phase: state.phase, reveal: state.phase === "read", hint: state.hint, retry: missed };
    }

    function judge(correct) {
      if (finished) return snapshot();
      if (!correct) {
        missed = true;
        return snapshot();
      }
      const step = steps[index];
      order.push(step.a + "x" + step.b + ":" + (round === 0 ? "read" : "blank"));
      if (!trail.some((item) => item.a === step.a && item.b === step.b)) trail.push(step);
      missed = false;
      index += 1;
      if (index >= steps.length) {
        index = 0;
        round += 1;
        if (round >= 2) finished = true;
      }
      return snapshot();
    }

    return { question, judge, snapshot };
  }

  function secondsFor(index) {
    return Math.max(3.2, 6.2 - index * .09);
  }

  function compareRanks(a, b) {
    if (a.cleared !== b.cleared) return a.cleared ? -1 : 1;
    if (a.cleared) {
      if (a.time !== b.time) return a.time - b.time;
    } else {
      if (a.correct !== b.correct) return b.correct - a.correct;
      if (a.time !== b.time) return a.time - b.time;
    }
    return a.at - b.at;
  }

  return {
    learnSteps, distractorFor, makeChallenge, createRun, createLearn,
    secondsFor, compareRanks, CLEAR_CORRECT, FAIL_WRONG,
  };
})();

if (typeof module !== "undefined") module.exports = GugudanQuiz;
