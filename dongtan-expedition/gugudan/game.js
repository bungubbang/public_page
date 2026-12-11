"use strict";

const GugudanArt = createRunnerArt({ motion: GugudanMotion, assetBase: "../assets/" });

const LEARN_KEY = "dongtan-gugudan-learn";
const BOARD_KEY = "dongtan-gugudan-board";
const SOUND_KEY = "dongtan-gugudan-sound";
const LEARN_SECONDS = 7.5;
const LANE_COMMIT_MS = 1000;
const COMBO_MARKS = [2, 3, 5, 7, 10];
const RESULT_DELAY = 900;
const VERDICT_LIFE = 400;
const names = { j: "다민", s: "소민", y: "윤재" };
const skills = { j: "별빛 화살", s: "초록빛 마법탄", y: "검파동" };
const files = { j: "damin", s: "somin", y: "yunjae" };

const course = document.querySelector("#course");
const track = document.querySelector("#track");
const questionPanel = document.querySelector("#question-panel");
const question = document.querySelector("#question");
const timeBar = document.querySelector("#time-remaining");
const verdict = document.querySelector("#verdict");
const verdictPop = document.querySelector("#verdict-pop");
const verdictDetail = document.querySelector("#verdict-detail");
const comboReadout = document.querySelector("#combo");
const tierFlash = document.querySelector("#tier-flash");
const comboMeter = document.querySelector("#combo-meter");
const comboMeterLabel = document.querySelector("#combo-meter-label");
const laneButtons = [...document.querySelectorAll(".lane-touch")];
const pauseLayer = document.querySelector("#pause-layer");
const pauseButton = document.querySelector("#pause-toggle");
const modeDialog = document.querySelector("#mode");
const danDialog = document.querySelector("#dan");
const doneDialog = document.querySelector("#done");
const resultDialog = document.querySelector("#result");
const nameForm = document.querySelector("#name-form");
const nameInput = document.querySelector("#runner-name");
const nameOpen = document.querySelector("#name-open");
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

const effects = {
  begin: [[520, 780, .12, 0, "triangle", .05]],
  right: [[620, 980, .08, 0, "triangle", .05], [980, 1320, .1, .05, "sine", .04]],
  wrong: [[240, 150, .16, 0, "sawtooth", .04]],
  combo: [[880, 1320, .07, 0, "sine", .045]],
};

let soundOn = true;
let audio = null;
let run = null;
let deck = null;
let mode = null;
let learnDan = 2;
let attempt = 0;
let correctCount = 0;
let wrongCount = 0;
let combo = 0;
let brokeCombo = false;
let elimination = ["j", "s", "y"];
let startedAt = 0;
let pausedMs = 0;
let hiddenAt = null;
let pauseState = null;
let countdownTimer = null;
let frameId = null;
let endedOnScreenAt = null;
let displayedTenths = -1;
let gateToken = 0;
let pending = null;
let saved = false;
let pointer = null;

function readStore(key, fallback) {
  try {
    const data = JSON.parse(localStorage.getItem(key) || "");
    return data ?? fallback;
  } catch {
    return fallback;
  }
}

function writeStore(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* private mode */ }
}

function cleanName(value) {
  const text = String(value ?? "").replace(/[\s\u0000-\u001f]+/g, " ").trim().slice(0, 8);
  return text || "원정대";
}

function formatTime(elapsed) {
  return (Math.floor(elapsed / 100) / 10).toFixed(1) + "초";
}

function shuffle(list, random) {
  const next = list.slice();
  for (let i = next.length - 1; i > 0; i -= 1) {
    const pick = Math.floor(random() * (i + 1));
    [next[i], next[pick]] = [next[pick], next[i]];
  }
  return next;
}

function learned() {
  const data = readStore(LEARN_KEY, {});
  const done = {};
  for (let dan = 2; dan <= 9; dan += 1) done[dan] = !!(data && data[dan] === true);
  return done;
}

function paintDans() {
  const grid = document.querySelector("#dan-grid");
  const done = learned();
  grid.replaceChildren();
  for (let dan = 2; dan <= 9; dan += 1) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "dan-button" + (done[dan] ? " is-done" : "");
    button.dataset.dan = String(dan);
    const title = document.createElement("strong");
    title.textContent = dan + "단";
    button.append(title);
    if (done[dan]) {
      const note = document.createElement("small");
      note.textContent = "✓ 완료";
      button.append(note);
      button.setAttribute("aria-label", dan + "단, 완료");
    }
    button.addEventListener("click", () => startLearn(dan));
    grid.append(button);
  }
}

function paintMembers() {
  const party = document.querySelector("#party");
  const alive = run?.alive ?? ["j", "s", "y"];
  if (!party.childElementCount) {
    ["j", "s", "y"].forEach((id) => {
      const item = document.createElement("span");
      item.className = "member";
      item.dataset.hero = id;
      const image = document.createElement("img");
      image.src = "../assets/portrait-" + files[id] + ".png";
      image.alt = "";
      item.append(image);
      party.append(item);
    });
  }
  [...party.children].forEach((item) => {
    const id = item.dataset.hero;
    const active = alive.includes(id);
    item.dataset.alive = String(active);
    item.setAttribute("aria-label", names[id] + (active ? " 생존" : " 탈락"));
  });
}

function paintTrail() {
  const trail = document.querySelector("#trail");
  const lines = mode === "learn" && deck ? deck.snapshot().trail : [];
  // 학습모드에서는 처음부터 한 줄 자리를 잡아 두어 식이 쌓일 때 화면이 밀리지 않게 한다.
  trail.hidden = mode !== "learn";
  trail.classList.toggle("is-empty", lines.length === 0);
  trail.textContent = lines.length ? lines.join("  ") : "맞힌 식이 여기에 쌓여요";
}

function comboTier(n) {
  let tier = 0;
  for (const mark of COMBO_MARKS) if (n >= mark) tier += 1;
  return tier;
}

function paintCombo() {
  const tier = comboTier(combo);
  // 숨길 때도 자리는 남겨 두어 위쪽 표시가 밀리지 않게 한다.
  comboMeter.dataset.on = String(combo >= 2);
  if (combo >= 2) {
    comboMeter.dataset.tier = String(tier);
    comboMeterLabel.textContent = "x" + combo;
  }
  GugudanArt.setCombo(combo);
  placeQuestion();
}

function placeQuestion() {
  const hud = document.querySelector(".hud");
  const top = Math.max(8, Math.round(window.innerHeight * 0.27 - hud.offsetHeight));
  course.style.setProperty("--question-top", top + "px");
}

function measureTrack() {
  placeQuestion();
  const { width, height } = course.getBoundingClientRect();
  const dpr = Math.min(window.devicePixelRatio || 1, 3);
  track.width = Math.max(1, Math.round(width * dpr));
  track.height = Math.max(1, Math.round(height * dpr));
  GugudanArt.paint(track, run, run?.endedAt ?? (run ? elapsedAt(performance.now()) : 0), course.dataset.theme);
}

function elapsedAt(now) {
  return Math.max(0, (hiddenAt ?? now) - startedAt - pausedMs);
}

function unlockAudio() {
  if (!soundOn) return;
  const AudioContext = window.AudioContext || window.webkitAudioContext;
  if (!AudioContext) return;
  audio ??= new AudioContext();
  if (audio.state === "suspended") audio.resume().catch(() => {});
}

function playSound(effect) {
  if (!soundOn || !audio) return;
  const notes = effects[effect];
  if (!notes) return;
  const origin = audio.currentTime + .015;
  for (const [start, end, length, offset, type, loudness] of notes) {
    const at = origin + offset;
    const oscillator = audio.createOscillator();
    const gain = audio.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(start, at);
    oscillator.frequency.exponentialRampToValueAtTime(Math.max(1, end), at + length);
    gain.gain.setValueAtTime(.0001, at);
    gain.gain.exponentialRampToValueAtTime(loudness, at + .02);
    gain.gain.exponentialRampToValueAtTime(.0001, at + length);
    oscillator.connect(gain);
    gain.connect(audio.destination);
    oscillator.start(at);
    oscillator.stop(at + length + .02);
  }
}

function paintSound() {
  const button = document.querySelector("#sound-toggle");
  button.setAttribute("aria-pressed", String(soundOn));
  button.setAttribute("aria-label", soundOn ? "효과음 켜짐" : "효과음 꺼짐");
}

function show(dialog) {
  [modeDialog, danDialog, doneDialog, resultDialog].forEach((item) => {
    if (item !== dialog && item.open) item.close();
  });
  if (dialog && !dialog.open) dialog.showModal();
}

function setRunControls(active) {
  pauseButton.disabled = !active;
  if (!active) pauseButton.setAttribute("aria-pressed", "false");
}

function paintGate() {
  const gate = run.gate;
  if (!gate) return;
  const count = document.querySelector("#stage-count");
  if (mode === "learn") {
    const state = deck.snapshot();
    count.textContent = (state.index + 1) + " / 9";
    question.textContent = gate.a + " × " + gate.b + " = ?";
    course.dataset.theme = "forest";
  } else {
    count.textContent = correctCount + " / 30";
    question.textContent = gate.a + " × " + gate.b + " = ?";
    course.dataset.theme = "shrine";
  }
  document.querySelector("#gate-options").textContent = "왼쪽 문 " + gate.options[0] + ", 오른쪽 문 " + gate.options[1];
  laneButtons[0].setAttribute("aria-label", "왼쪽 문 " + gate.options[0]);
  laneButtons[1].setAttribute("aria-label", "오른쪽 문 " + gate.options[1]);
  paintTrail();
}

function paintLanes(elapsed) {
  const ready = GugudanMotion.canConfirm(run, elapsed) && pauseState === null;
  const active = run?.gate ? GugudanMotion.laneAt(run, elapsed) : -1;
  laneButtons.forEach((button, lane) => {
    button.disabled = !run || !!run.outcome || !ready;
    const pressed = String(active === lane);
    if (button.getAttribute("aria-pressed") !== pressed) button.setAttribute("aria-pressed", pressed);
  });
}

function paintTime(elapsed) {
  const tenths = Math.floor(elapsed / 100);
  if (displayedTenths !== tenths) {
    displayedTenths = tenths;
    document.querySelector("#clock").textContent = formatTime(elapsed);
  }
  if (!run?.gate || run.outcome) return;
  const remaining = 1 - GugudanMotion.progress(run.gate, elapsed);
  timeBar.style.transform = "scaleX(" + remaining + ")";
  timeBar.style.setProperty("--remain", String(remaining));
  const msLeft = run.gate.endsAt - elapsed;
  timeBar.parentElement.classList.toggle("is-critical", msLeft <= 1000 && msLeft > 0);
}

function showEvent(correct, detail) {
  const tier = comboTier(combo);
  verdictPop.textContent = correct ? "정답!" : "앗!";
  verdict.dataset.kind = correct ? "right" : "wrong";
  verdict.dataset.tier = String(correct ? tier : 0);
  verdict.dataset.break = String(!correct && brokeCombo);
  tierFlash.hidden = !(correct && COMBO_MARKS.includes(combo));
  comboReadout.hidden = correct ? combo < 2 : !brokeCombo;
  comboReadout.textContent = correct ? "x" + combo + " 연속" : "콤보 끊김";
  verdictDetail.textContent = detail;
  verdict.hidden = false;
  verdict.classList.remove("is-shown");
  void verdict.offsetWidth;
  verdict.classList.add("is-shown");
  paintCombo();
  playSound(correct ? "right" : "wrong");
  if (correct && tier > 0) playSound("combo");
  if (!correct && !reduceMotion.matches) {
    course.classList.remove("is-shaking");
    void course.offsetWidth;
    course.classList.add("is-shaking");
  }
}

function armGate(at) {
  const source = mode === "learn" ? deck.question(Math.random) : deck.next();
  if (!source) return false;
  attempt += 1;
  gateToken += 1;
  const seconds = mode === "learn" ? LEARN_SECONDS : GugudanQuiz.secondsFor(deck.snapshot().asked - 1);
  run.gate = {
    ...source,
    number: attempt,
    startsAt: at,
    endsAt: at + Math.round(seconds * 1000),
    token: gateToken,
  };
  paintGate();
  return true;
}

function finish(outcome, at, now) {
  run.outcome = outcome;
  run.endedAt = at;
  endedOnScreenAt = now;
  laneButtons.forEach((button) => { button.disabled = true; });
  pauseButton.disabled = true;
}

function resolve(correct, at, now) {
  if (!run || run.outcome || !run.gate || run.gate.token !== gateToken) return;
  const gate = run.gate;
  const lane = GugudanMotion.laneAt(run, at);
  gateToken += 1;
  const state = deck.judge(correct);
  if (correct) {
    correctCount = mode === "learn" ? deck.snapshot().order.length : state.correct;
    combo += 1;
    brokeCombo = false;
  } else {
    brokeCombo = combo >= 2;
    combo = 0;
    if (mode === "challenge") {
      wrongCount = state.wrong;
      const fallen = elimination.pop();
      if (fallen) run.alive = run.alive.filter((id) => id !== fallen);
      run.last = { kind: "wrong", at, lane, value: gate.options[lane], caster: null, fallen, total: gate.total, approach: GugudanMotion.progress(gate, at) };
    } else {
      run.last = { kind: "wrong", at, lane, value: gate.options[lane], caster: null, fallen: null, total: gate.total, approach: GugudanMotion.progress(gate, at) };
    }
  }
  if (correct) {
    const caster = run.alive[Math.floor(Math.random() * run.alive.length)] || "j";
    run.last = { kind: "right", at, lane, value: gate.total, caster, fallen: null, total: gate.total, approach: GugudanMotion.progress(gate, at) };
    if (mode === "challenge") correctCount = state.correct;
  }
  GugudanArt.setCombo(combo);
  paintMembers();
  const detail = eventDetail(correct, state);
  showEvent(correct, detail);
  if (mode === "learn" && state.finished) {
    const done = learned();
    done[learnDan] = true;
    writeStore(LEARN_KEY, done);
    document.querySelector("#stage-count").textContent = "9 / 9";
    finish("clear", at, now);
    return;
  }
  if (mode === "challenge" && state.finished) {
    document.querySelector("#stage-count").textContent = correctCount + " / 30";
    finish(state.cleared ? "clear" : "out", at, now);
    return;
  }
  armGate(at);
  paintLanes(at);
}

function eventDetail(correct, state) {
  if (correct && mode === "learn") return "통과!";
  if (correct) return names[run.last.caster] + " · " + withRo(skills[run.last.caster]) + " 마지막 타격!";
  if (mode === "learn") return "다시 골라요";
  const who = run.last.fallen ? names[run.last.fallen] + " 탈락" : "탈락";
  return state.finished ? "오답 · " + who : "오답 · " + who + " · +1 문제";
}

function loadBoard() {
  const data = readStore(BOARD_KEY, []);
  if (!Array.isArray(data)) return [];
  return data.filter((item) => item && Number.isFinite(item.time) && Number.isFinite(item.correct) && typeof item.cleared === "boolean")
    .sort(GugudanQuiz.compareRanks)
    .slice(0, 10);
}

function paintBoard(board, mine = null) {
  const list = document.querySelector("#board");
  list.replaceChildren();
  if (!board.length) {
    const empty = document.createElement("li");
    empty.className = "is-empty";
    empty.textContent = "아직 기록이 없어요";
    list.append(empty);
    return;
  }
  board.forEach((entry, index) => {
    const item = document.createElement("li");
    const number = document.createElement("span");
    number.className = "rank-no";
    number.textContent = String(index + 1);
    const name = document.createElement("span");
    name.textContent = entry.name || "원정대";
    const detail = document.createElement("span");
    detail.className = "rank-detail";
    detail.textContent = (entry.cleared ? "클리어" : entry.correct + "문제") + " · " + formatTime(entry.time);
    if (mine && sameEntry(entry, mine)) item.classList.add("is-mine");
    item.append(number, name, detail);
    list.append(item);
  });
}

function showDone() {
  document.querySelector("#done-title").textContent = learnDan + "단 완료";
  setRunControls(false);
  show(doneDialog);
}

function showResult() {
  const cleared = run.outcome === "clear";
  const time = run.endedAt;
  document.querySelector("#result-title").textContent = cleared ? "30문제 클리어!" : "도전 종료";
  document.querySelector("#result-correct").textContent = correctCount + " / 30";
  document.querySelector("#result-time").textContent = formatTime(time);
  const extra = document.querySelector("#result-extra");
  if (wrongCount > 0) {
    extra.hidden = false;
    extra.textContent = "오답 " + wrongCount + " · 총 " + (correctCount + wrongCount) + "문제";
  } else extra.hidden = true;
  const entry = { cleared, time, correct: correctCount, at: Date.now(), name: "원정대" };
  const board = loadBoard();
  const worst = board[Math.min(9, board.length - 1)];
  // 한 문제도 못 맞힌 판은 순위표에 올리지 않는다.
  const qualifies = correctCount > 0 && (board.length < 10 || GugudanQuiz.compareRanks(entry, worst) < 0);
  if (correctCount === 0) document.querySelector("#result-title").textContent = "다시 도전해 봐요";
  pending = qualifies ? entry : null;
  saved = false;
  nameForm.hidden = true;
  nameOpen.hidden = !qualifies;
  document.querySelector("#rank-badge").hidden = true;
  if (qualifies) {
    nameInput.value = "원정대";
    // 결과가 나오는 순간 "원정대" 이름으로 바로 순위표에 넣는다. 이름은 나중에 바꿀 수 있다.
    commitScore();
  } else paintBoard(board);
  setRunControls(false);
  show(resultDialog);
  // 이름 입력칸에 바로 포커스를 주면 휴대폰 키보드가 튀어나와 결과를 가린다.
  document.querySelector("#retry").focus();
}

function sameEntry(a, b) {
  return a.at === b.at && a.time === b.time && a.correct === b.correct;
}

function commitScore() {
  if (!pending) return;
  if (!nameForm.hidden) pending.name = cleanName(nameInput.value);
  let board = loadBoard();
  const stored = board.find((item) => sameEntry(item, pending));
  if (stored) stored.name = pending.name;
  else if (!saved) board = board.concat(pending).sort(GugudanQuiz.compareRanks).slice(0, 10);
  writeStore(BOARD_KEY, board);
  saved = true;
  nameForm.hidden = true;
  const rank = board.findIndex((item) => sameEntry(item, pending)) + 1;
  const badge = document.querySelector("#rank-badge");
  badge.hidden = rank < 1;
  if (rank >= 1) badge.textContent = rank === 1 ? "신기록 · 1위" : rank + "위";
  paintBoard(board, pending);
}

function requestFrame() {
  if (frameId === null && pauseState === null && hiddenAt === null) frameId = requestAnimationFrame(frame);
}

function frame(now) {
  frameId = null;
  if (!run || hiddenAt !== null || pauseState !== null) return;
  let finished = false;
  try {
    const live = elapsedAt(now);
    if (!run.outcome && run.gate && live >= run.gate.endsAt) resolve(false, run.gate.endsAt, now);
    // 답을 누른 시각이 이 프레임 시각보다 늦게 기록될 수 있으니 그림 시각을 맞춘다.
    const elapsed = run.endedAt ?? (run.last ? Math.max(live, run.last.at) : live);
    const animationEnd = endedOnScreenAt === null ? 0 : Math.max(0, now - endedOnScreenAt);
    paintTime(elapsed);
    paintLanes(elapsed);
    GugudanArt.paint(track, run, elapsed + animationEnd, course.dataset.theme);
    if (run.last && elapsed + animationEnd - run.last.at > VERDICT_LIFE) verdict.hidden = true;
    if (endedOnScreenAt !== null && animationEnd >= RESULT_DELAY) {
      finished = true;
      if (mode === "learn") showDone();
      else showResult();
    }
  } catch (error) {
    // 그림 한 장이 실패해도 게임이 멈추지 않게 다음 프레임을 계속 예약한다.
    console.error(error);
  } finally {
    if (!finished) requestFrame();
  }
}

function clearCountdown() {
  if (countdownTimer !== null) clearTimeout(countdownTimer);
  countdownTimer = null;
}

function showPause(kind, count) {
  pauseLayer.hidden = false;
  pauseLayer.dataset.mode = kind;
  document.querySelector("#pause-heading").hidden = kind === "count";
  document.querySelector("#pause-note").hidden = kind !== "confirm";
  const countEl = document.querySelector("#pause-count");
  countEl.hidden = kind !== "count";
  if (kind === "count") countEl.textContent = String(count);
  document.querySelector("#pause-actions").hidden = kind !== "menu";
  document.querySelector("#home-actions").hidden = kind !== "confirm";
  pauseButton.setAttribute("aria-pressed", "true");
  laneButtons.forEach((button) => { button.disabled = true; });
}

function hidePause() {
  pauseLayer.hidden = true;
  pauseButton.setAttribute("aria-pressed", "false");
}

function pauseRun() {
  if (!run || run.outcome || resultDialog.open || doneDialog.open) return;
  clearCountdown();
  if (hiddenAt === null) {
    hiddenAt = performance.now();
    if (frameId !== null) cancelAnimationFrame(frameId);
    frameId = null;
  }
  pauseState = "menu";
  showPause("menu");
}

function finishResume() {
  clearCountdown();
  const now = performance.now();
  const hiddenFor = hiddenAt === null ? 0 : now - hiddenAt;
  pausedMs += hiddenFor;
  if (endedOnScreenAt !== null) endedOnScreenAt += hiddenFor;
  hiddenAt = null;
  pauseState = null;
  hidePause();
  if (run && !run.gate) {
    startedAt = now;
    pausedMs = 0;
    armGate(0);
    questionPanel.hidden = false;
    paintTime(0);
  }
  if (run && !run.outcome) paintLanes(elapsedAt(now));
  requestFrame();
}

function startCountdown() {
  if (!run || pauseState === null) return;
  clearCountdown();
  pauseState = "count";
  let step = 3;
  const tick = () => {
    countdownTimer = null;
    if (document.hidden) {
      pauseState = "menu";
      showPause("menu");
      return;
    }
    if (step <= 0) {
      finishResume();
      return;
    }
    showPause("count", step);
    step -= 1;
    countdownTimer = setTimeout(tick, 1000);
  };
  tick();
}

function prepare(nextMode) {
  commitScore();
  unlockAudio();
  playSound("begin");
  mode = nextMode;
  attempt = 0;
  correctCount = 0;
  wrongCount = 0;
  combo = 0;
  brokeCombo = false;
  elimination = shuffle(["j", "s", "y"], Math.random);
  pending = null;
  saved = false;
  endedOnScreenAt = null;
  displayedTenths = -1;
  startedAt = performance.now();
  pausedMs = 0;
  hiddenAt = null;
  run = {
    alive: ["j", "s", "y"],
    destination: 0,
    movement: null,
    gate: null,
    last: null,
    outcome: null,
    endedAt: null,
    right: 0,
  };
  GugudanArt.setCombo(0);
  paintCombo();
  paintMembers();
  paintTrail();
  questionPanel.hidden = true;
  verdict.hidden = true;
  course.classList.remove("is-shaking");
  document.querySelector("#clock").textContent = formatTime(0);
  document.querySelector("#stage-count").textContent = nextMode === "learn" ? "1 / 9" : "0 / 30";
  setRunControls(true);
  show(null);
  clearCountdown();
  pauseState = "count";
  hiddenAt = performance.now();
  showPause("count", 3);
  measureTrack();
  // 3, 2, 1을 세는 동안에도 배경과 원정대가 보이게 한 장 그려 둔다.
  const stamp = run;
  const paintStill = () => { if (run === stamp && !run.gate) GugudanArt.paint(track, run, 0, course.dataset.theme); };
  paintStill();
  GugudanArt.ready.then(paintStill);
  startCountdown();
}

function startLearn(dan) {
  learnDan = dan;
  deck = GugudanQuiz.createLearn(dan);
  prepare("learn");
}

function startChallenge() {
  deck = GugudanQuiz.createRun(Math.random);
  prepare("challenge");
}

function chooseLane(lane) {
  if (!run || run.outcome || hiddenAt !== null || pauseState !== null) return;
  const now = performance.now();
  const elapsed = elapsedAt(now);
  if (run.gate && elapsed >= run.gate.endsAt) {
    resolve(false, run.gate.endsAt, now);
    return;
  }
  if (!GugudanMotion.canConfirm(run, elapsed)) return;
  if (run.destination !== lane) GugudanMotion.move(run, lane, elapsed - LANE_COMMIT_MS);
  unlockAudio();
  resolve(lane === run.gate.answer, elapsed, now);
}

function leaveHome() {
  pending = null;
  saved = true;
  clearCountdown();
  if (frameId !== null) cancelAnimationFrame(frameId);
  location.href = "../index.html";
}

document.querySelector("#pick-learn").addEventListener("click", () => {
  paintDans();
  show(danDialog);
});
document.querySelector("#pick-challenge").addEventListener("click", startChallenge);
document.querySelector("#dan-back").addEventListener("click", () => show(modeDialog));
document.querySelector("#done-dan").addEventListener("click", () => {
  paintDans();
  show(danDialog);
});
document.querySelector("#done-mode").addEventListener("click", () => show(modeDialog));
document.querySelector("#retry").addEventListener("click", () => {
  commitScore();
  startChallenge();
});
document.querySelector("#result-mode-back").addEventListener("click", () => {
  commitScore();
  show(modeDialog);
});
nameForm.addEventListener("submit", (event) => {
  event.preventDefault();
  commitScore();
});
nameOpen.addEventListener("click", () => {
  nameOpen.hidden = true;
  nameForm.hidden = false;
  nameInput.focus();
  nameInput.select();
});
pauseButton.addEventListener("click", pauseRun);
document.querySelector("#resume-run").addEventListener("click", startCountdown);
document.querySelector("#pause-home").addEventListener("click", () => {
  pauseState = "confirm";
  showPause("confirm");
});
document.querySelector("#home-yes").addEventListener("click", leaveHome);
document.querySelector("#home-no").addEventListener("click", () => {
  pauseState = "menu";
  showPause("menu");
});
document.querySelector("#home-toggle").addEventListener("click", () => {
  // 판이 막 끝나 결과 화면을 기다리는 중이면 무시한다.
  if (run && run.outcome && endedOnScreenAt !== null && !doneDialog.open && !resultDialog.open) return;
  if (run && !run.outcome && !modeDialog.open && !danDialog.open && !doneDialog.open && !resultDialog.open) {
    if (hiddenAt === null) pauseRun();
    pauseState = "confirm";
    showPause("confirm");
    return;
  }
  if (resultDialog.open) commitScore();
  leaveHome();
});
document.querySelector("#sound-toggle").addEventListener("click", () => {
  soundOn = !soundOn;
  writeStore(SOUND_KEY, soundOn);
  paintSound();
  if (soundOn) {
    unlockAudio();
    playSound("begin");
  }
});
laneButtons.forEach((button, lane) => button.addEventListener("click", () => chooseLane(lane)));
document.addEventListener("keydown", (event) => {
  if (modeDialog.open || danDialog.open || doneDialog.open || resultDialog.open || pauseState !== null || event.repeat) return;
  if (event.key === "ArrowLeft" || event.key === "1") chooseLane(0);
  if (event.key === "ArrowRight" || event.key === "2") chooseLane(1);
});
course.addEventListener("pointerdown", (event) => {
  const control = event.target.closest("button");
  if (!run || run.outcome || pauseState !== null || !event.isPrimary || event.button !== 0 || (control && !control.classList.contains("lane-touch"))) return;
  pointer = { id: event.pointerId, x: event.clientX };
  course.setPointerCapture(event.pointerId);
});
course.addEventListener("pointerup", (event) => {
  if (pointer?.id !== event.pointerId) return;
  const dx = event.clientX - pointer.x;
  pointer = null;
  if (Math.abs(dx) >= 22) chooseLane(dx < 0 ? 0 : 1);
  else {
    const area = course.getBoundingClientRect();
    chooseLane(event.clientX < area.left + area.width / 2 ? 0 : 1);
  }
});
document.addEventListener("visibilitychange", () => {
  if (document.hidden && run && !run.outcome && !resultDialog.open && !doneDialog.open && pauseState === null) pauseRun();
});
[modeDialog, danDialog, doneDialog, resultDialog].forEach((dialog) => {
  dialog.addEventListener("cancel", (event) => event.preventDefault());
});
new ResizeObserver(measureTrack).observe(course);

const storedSound = readStore(SOUND_KEY, true);
soundOn = storedSound !== false;
paintSound();
paintMembers();
setRunControls(false);
const galmuriBold = document.fonts?.load ? document.fonts.load("700 48px Galmuri11").catch(() => {}) : Promise.resolve();
GugudanArt.ready.then(() => galmuriBold).then(() => { if (!run) measureTrack(); });
show(modeDialog);
