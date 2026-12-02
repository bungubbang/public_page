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

  return { learnSteps, distractorFor, makeChallenge, createRun, secondsFor, compareRanks, CLEAR_CORRECT, FAIL_WRONG };
})();

if (typeof module !== "undefined") module.exports = GugudanQuiz;
