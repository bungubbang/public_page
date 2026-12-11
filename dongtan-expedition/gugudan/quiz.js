"use strict";

const GugudanQuiz = (() => {
  function learnSteps(dan) {
    const steps = [];
    for (let factor = 1; factor <= 9; factor += 1) {
      steps.push({ a: dan, b: factor, total: dan * factor });
    }
    return steps;
  }

  // 오답은 정답과 짝수/홀수가 같은 경우가 더 많게 만든다.
  // ±1 오답은 짝수인지 홀수인지만 보고 고를 수 있어서 쓰지 않고,
  // 같은 단의 옆 칸(±a), 옆 단(±b), 십의 자리 실수(±10)처럼 헷갈리기 쉬운 수를 쓴다.
  function distractorCandidates(a, b) {
    const total = a * b;
    const seen = new Set();
    const list = [];
    for (const value of [total - a, total + a, total - b, total + b, total - 10, total + 10]) {
      if (value >= 1 && Math.abs(value - total) > 1 && !seen.has(value)) {
        seen.add(value);
        list.push(value);
      }
    }
    return list;
  }

  function distractorFor(a, b, random) {
    const total = a * b;
    const all = distractorCandidates(a, b);
    const same = all.filter((value) => value % 2 === total % 2);
    const other = all.filter((value) => value % 2 !== total % 2);
    const pool = same.length && (!other.length || random() < .7) ? same : other;
    return pool[Math.floor(random() * pool.length)];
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
    let index = 0;
    let missed = false;
    let finished = false;
    const trail = [];
    const order = [];

    function snapshot() {
      return {
        dan,
        index,
        finished,
        eliminated: false,
        trail: trail.map((step) => step.a + "×" + step.b + "=" + step.total),
        order: order.slice(),
      };
    }

    function question(random) {
      if (finished) return null;
      const step = steps[index];
      return { ...asQuestion(step, random), reveal: false, hint: false, retry: missed };
    }

    function judge(correct) {
      if (finished) return snapshot();
      if (!correct) {
        missed = true;
        return snapshot();
      }
      const step = steps[index];
      order.push(step.a + "x" + step.b);
      if (!trail.some((item) => item.a === step.a && item.b === step.b)) trail.push(step);
      missed = false;
      index += 1;
      if (index >= steps.length) finished = true;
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
    learnSteps, distractorFor, distractorCandidates, makeChallenge, createRun, createLearn,
    secondsFor, compareRanks, CLEAR_CORRECT, FAIL_WRONG,
  };
})();

if (typeof module !== "undefined") module.exports = GugudanQuiz;
