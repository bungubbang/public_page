"use strict";

const RunnerRules = (() => {
  const PARTY = ["j", "s", "y"];
  const LANE_POSITIONS = [-.49, .49];
  const LANE_MOVE_MS = 150;
  const CONFIRM_DELAY_MS = 360;
  const MIXED_ADDENDS = [3, 4, 5, 6, 7, 8, 9];
  const MAX_ANSWER = 198;
  const LEVELS = [
    { seconds: 5.2, gates: 2, rule: "small", label: "1~5끼리 더하기" },
    { seconds: 4.8, gates: 2, rule: "single", label: "1~9끼리 더하기" },
    { seconds: 4.4, rule: "mixed", label: "두 자리 + 한 자리 · 받아올림 없음" },
    { seconds: 4.1, rule: "mixedEither", label: "두 자리 + 한 자리 · 받아올림 섞기" },
    { seconds: 3.8, rule: "mixedCarry", label: "두 자리 + 한 자리 · 받아올림" },
    { seconds: 3.5, rule: "pair", label: "두 자리 + 두 자리 · 받아올림 없음" },
    { seconds: 3.2, rule: "below100", label: "두 자리 + 두 자리 · 합 99 이하" },
    { seconds: 2.9, rule: "anyPair", label: "두 자리 + 두 자리 · 합 198 이하" },
    { seconds: 2.6, rule: "anyPair", label: "두 자리 + 두 자리 · 합 198 이하" },
    { seconds: 2.4, rule: "anyPair", label: "두 자리 + 두 자리 · 합 198 이하" },
  ];
  const MODES = {
    low: { label: "하", limit: 100, levels: [
      { gates: 5, seconds: 7.5, rule: "smallSums" },
      { gates: 5, seconds: 7.2, rule: "singleToTen" },
      { gates: 4, seconds: 6.8, rule: "singleCarryFirst" },
      { gates: 4, seconds: 6.6, rule: "singleCarryMore" },
      { gates: 4, seconds: 6.4, rule: "decades" },
      { gates: 4, seconds: 6.2, rule: "smallMixed" },
      { gates: 4, seconds: 6.0, rule: "largeMixed" },
      { gates: 4, seconds: 5.8, rule: "nextTenLow" },
      { gates: 4, seconds: 5.6, rule: "lowCarry" },
      { gates: 4, seconds: 5.4, rule: "mixedEither" },
    ] },
    middle: { label: "중", limit: 100, levels: [
      { gates: 3, seconds: 6.0, rule: "small" },
      { gates: 3, seconds: 5.7, rule: "singleSequence" },
      { gates: 4, seconds: 5.4, rule: "mixed" },
      { gates: 4, seconds: 5.1, rule: "nextTen" },
      { gates: 4, seconds: 4.8, rule: "mixedCarry" },
      { gates: 4, seconds: 4.6, rule: "wideMixed" },
      { gates: 4, seconds: 4.4, rule: "pair" },
      { gates: 4, seconds: 4.2, rule: "pairCarry" },
      { gates: 5, seconds: 4.0, rule: "pairNearLimit" },
      { gates: 5, seconds: 3.8, rule: "pairToLimit" },
    ] },
    high: { label: "상", limit: MAX_ANSWER, levels: LEVELS },
  };
  for (const mode of Object.values(MODES)) {
    mode.schedule = mode.levels.flatMap((level, stage) =>
      Array.from({ length: level.gates ?? 5 }, (_, step) => ({ level, stage, step })));
  }

  function integer(random, low, high) {
    return low + Math.floor(random() * (high - low + 1));
  }

  function operands(rule, random, mixedAddend, step) {
    const n = (low, high) => integer(random, low, high);
    const totals = (min, max, low, high) => {
      const total = n(min, max);
      const a = n(Math.max(low, total - high), Math.min(high, total - low));
      return [a, total - a];
    };
    switch (rule) {
      case "smallSums": return totals(2, 8, 1, 5);
      case "singleToTen": return totals(6, 10, 1, 9);
      case "singleCarryFirst": return totals(11, 13, 1, 9);
      case "singleCarryMore": return totals(14, 18, 1, 9);
      case "singleSequence": {
        const [min, max] = [[7, 9], [10, 14], [15, 18]][step];
        const total = n(min, max);
        const a = n(Math.max(5, total - 9), Math.min(9, total - 1));
        return [a, total - a];
      }
      case "decades": return [n(1, 3) * 10, n(3, 9)];
      case "smallMixed":
      case "largeMixed": {
        const b = n(3, 8);
        const tens = rule === "smallMixed" ? n(1, 2) : n(3, 6);
        return [tens * 10 + n(1, 9 - b), b];
      }
      case "nextTenLow":
      case "nextTen": {
        const b = n(3, 9);
        return [n(2, rule === "nextTenLow" ? 4 : 6) * 10 + 10 - b, b];
      }
      case "lowCarry": {
        const b = n(3, 9);
        return [n(3, 4) * 10 + n(11 - b, 9), b];
      }
      case "wideMixed": {
        const b = n(3, 9);
        return [n(50, 100 - b), b];
      }
      case "pairCarry": {
        const tens = n(1, 7);
        const units = n(1, 9);
        return [tens * 10 + units, n(1, 8 - tens) * 10 + n(10 - units, 9)];
      }
      case "pairNearLimit": return totals(70, 99, 10, 89);
      case "pairToLimit": return totals(step === 4 ? 100 : 80, 100, 10, 90);
      case "small": return [n(1, 5), n(1, 5)];
      case "single": return [n(1, 9), n(1, 9)];
      case "mixed": {
        const b = mixedAddend ?? n(3, 9);
        return [n(1, 4) * 10 + n(0, 9 - b), b];
      }
      case "mixedEither": return [n(20, 69), n(1, 9)];
      case "mixedCarry": {
        const b = mixedAddend ?? n(3, 9);
        return [n(1, 8) * 10 + n(10 - b, 9), b];
      }
      case "pair": {
        const tens = n(1, 5);
        const units = n(0, 9);
        return [tens * 10 + units, n(1, 9 - tens) * 10 + n(0, 9 - units)];
      }
      case "below100": {
        const a = n(10, 89);
        return [a, n(10, 99 - a)];
      }
      default: return [n(10, 99), n(10, 99)];
    }
  }

  function offsetAnswer(total, gap, min, max, random) {
    const lower = total - gap;
    const upper = total + gap;
    if (lower < min) return upper <= max ? upper : null;
    if (upper > max) return lower;
    return random() < .5 ? lower : upper;
  }

  function otherAnswer(a, b, total, stageIndex, random, mode) {
    if (mode.limit === MAX_ANSWER) {
      const floor = Math.max(a, b) + 1;
      const sameUnits = stageIndex >= 2 && random() < 1 / 3;
      const gap = sameUnits ? 10 : stageIndex < 2 ? 1 : integer(random, 1, stageIndex < 5 ? 4 : 9);
      const preferred = offsetAnswer(total, gap, floor, MAX_ANSWER, random);
      if (preferred !== null) return preferred;
      for (let smaller = gap - 1; smaller >= 1; smaller -= 1) {
        const fallback = offsetAnswer(total, smaller, floor, MAX_ANSWER, random);
        if (fallback !== null) return fallback;
      }
      return offsetAnswer(total, 1, floor, MAX_ANSWER, random);
    }
    const min = Math.max(a, b) + 1;
    if (stageIndex >= 2 && (total % 10 === 0 || random() < 1 / 3)) {
      const sharedUnits = offsetAnswer(total, 10, min, mode.limit, random);
      if (sharedUnits !== null) return sharedUnits;
    }
    const gap = stageIndex < 2 ? 1 : integer(random, 1, stageIndex < 5 ? 4 : 9);
    return offsetAnswer(total, gap, min, mode.limit, random) ?? offsetAnswer(total, 1, min, mode.limit, random);
  }

  function question(stageIndex, number, random = Math.random, mixedAddend, difficulty = "high", step = 0) {
    if (number === 0 && difficulty === "low") return { a: 1, b: 2, total: 3, options: [4, 3], answer: 1 };
    if (number === 0) return { a: 3, b: 4, total: 7, options: [6, 7], answer: 1 };
    const mode = MODES[difficulty];
    const [a, b] = operands(mode.levels[stageIndex].rule, random, mixedAddend, step);
    const total = a + b;
    const distractor = otherAnswer(a, b, total, stageIndex, random, mode);
    const answer = random() < .5 ? 0 : 1;
    return { a, b, total, options: answer === 0 ? [total, distractor] : [distractor, total], answer };
  }

  function nextGate(number, at, random, addends, difficulty) {
    const { stage: stageIndex, level, step } = MODES[difficulty].schedule[number];
    const duration = Math.round(level.seconds * 1000);
    const mixed = level.rule === "mixed" || level.rule === "mixedCarry";
    const b = mixed ? addends.splice(integer(random, 0, addends.length - 1), 1)[0] : undefined;
    return { ...question(stageIndex, number, random, b, difficulty, step), stageIndex, number, startsAt: at, endsAt: at + duration };
  }

  function start(random = Math.random, difficulty = "high") {
    const eliminationOrder = [...PARTY];
    for (let i = eliminationOrder.length - 1; i > 0; i -= 1) {
      const pick = integer(random, 0, i);
      [eliminationOrder[i], eliminationOrder[pick]] = [eliminationOrder[pick], eliminationOrder[i]];
    }
    const remainingAddends = [...MIXED_ADDENDS];
    return {
      alive: [...PARTY], eliminationOrder, gate: nextGate(0, 0, random, remainingAddends, difficulty), difficulty,
      destination: 0, movement: null, remainingAddends, right: 0, outcome: null, endedAt: null, last: null,
    };
  }

  function position(run, elapsed) {
    const destination = LANE_POSITIONS[run.destination];
    if (!run.movement) return destination;
    const { from, at } = run.movement;
    const progress = Math.max(0, Math.min(1, (elapsed - at) / LANE_MOVE_MS));
    const ease = progress * progress * (3 - 2 * progress);
    return from + (destination - from) * ease;
  }

  function laneAt(run, elapsed) {
    return position(run, elapsed) < 0 ? 0 : 1;
  }

  function move(run, lane, elapsed) {
    if (run.outcome || lane === run.destination || (lane !== 0 && lane !== 1)) return false;
    run.movement = { from: position(run, elapsed), at: elapsed };
    run.destination = lane;
    return true;
  }

  function resolveGate(run, at, random) {
    const { number, answer, total, options, stageIndex } = run.gate;
    const lane = laneAt(run, at);
    const correct = lane === answer;
    const caster = correct ? run.alive[integer(random, 0, run.alive.length - 1)] : null;
    const fallen = correct ? null : run.eliminationOrder.pop();
    if (fallen) run.alive.splice(run.alive.indexOf(fallen), 1);
    if (correct) run.right += 1;
    run.last = { kind: correct ? "right" : "wrong", at, stage: stageIndex, lane,
      value: options[lane], caster, fallen, total, approach: progress(run.gate, at) };
    const next = MODES[run.difficulty].schedule[number + 1];
    if (!run.alive.length) run.outcome = "out";
    else if (!next) run.outcome = "clear";
    if (run.outcome) run.endedAt = at;
    else {
      if (next.stage !== stageIndex) run.remainingAddends = [...MIXED_ADDENDS];
      run.gate = nextGate(number + 1, at, random, run.remainingAddends, run.difficulty);
    }
    return run.last;
  }

  function advance(run, elapsed, random = Math.random) {
    const events = [];
    while (!run.outcome && elapsed >= run.gate.endsAt) events.push(resolveGate(run, run.gate.endsAt, random));
    return events;
  }

  function canConfirm(run, elapsed) {
    return !run.outcome && elapsed >= run.gate.startsAt + CONFIRM_DELAY_MS;
  }

  function confirm(run, elapsed, random = Math.random) {
    if (!canConfirm(run, elapsed)) return [];
    if (elapsed >= run.gate.endsAt) return advance(run, elapsed, random);
    return [resolveGate(run, elapsed, random)];
  }

  function progress(gate, elapsed) {
    return Math.max(0, Math.min(1, (elapsed - gate.startsAt) / (gate.endsAt - gate.startsAt)));
  }

  return { LEVELS, MODES, question, start, move, position, laneAt, advance, confirm, canConfirm, progress };
})();
