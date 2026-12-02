"use strict";

const LEARN_KEY = "dongtan-gugudan-learn";
const BOARD_KEY = "dongtan-gugudan-board";
const names = ["다민", "소민", "윤재"];
const files = ["damin", "somin", "yunjae"];
const screens = [...document.querySelectorAll(".screen")];
const soundButton = document.querySelector("#sound-toggle");
let soundOn = true;
let audio = null;
let learnDan = 2;
let learnIndex = 0;
let learnPhase = "read";
let challenge = null;
let current = null;
let questionIndex = 0;
let correctCount = 0;
let wrongCount = 0;
let alive = [0, 1, 2];
let startedAt = 0;
let pausedAt = null;
let pausedMs = 0;
let frame = 0;
let finished = false;
let resolving = false;
let pending = null;
let saved = false;

function readStore(key, fallback) {
  try {
    const data = JSON.parse(localStorage.getItem(key) || "");
    return data && typeof data === "object" ? data : fallback;
  } catch {
    return fallback;
  }
}

function writeStore(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch { /* private mode */ }
}

function cleanName(value) {
  const text = String(value ?? "").replace(/[\s\u0000-\u001f]+/g, " ").trim().slice(0, 8);
  return text || "원정대";
}

function show(id) {
  screens.forEach((screen) => { screen.hidden = screen.id !== id; });
}

function beep(kind) {
  if (!soundOn) return;
  const AudioContext = window.AudioContext || window.webkitAudioContext;
  if (!AudioContext) return;
  audio ??= new AudioContext();
  if (audio.state === "suspended") audio.resume().catch(() => {});
  const now = audio.currentTime + .02;
  const notes = kind === "bad" ? [[220, 140, .18]] : [[520, 780, .1], [780, 1040, .12]];
  for (const [start, end, length] of notes) {
    const oscillator = audio.createOscillator();
    const gain = audio.createGain();
    oscillator.type = kind === "bad" ? "sawtooth" : "triangle";
    oscillator.frequency.setValueAtTime(start, now);
    oscillator.frequency.exponentialRampToValueAtTime(end, now + length);
    gain.gain.setValueAtTime(.0001, now);
    gain.gain.exponentialRampToValueAtTime(.06, now + .02);
    gain.gain.exponentialRampToValueAtTime(.0001, now + length);
    oscillator.connect(gain);
    gain.connect(audio.destination);
    oscillator.start(now);
    oscillator.stop(now + length + .02);
  }
}

function paintSound() {
  soundButton.setAttribute("aria-pressed", String(soundOn));
  soundButton.setAttribute("aria-label", soundOn ? "효과음 켜짐" : "효과음 꺼짐");
}

function learned() {
  const data = readStore(LEARN_KEY, {});
  const done = {};
  for (let dan = 2; dan <= 9; dan += 1) done[dan] = data[dan] === true;
  return done;
}

function paintDans() {
  const grid = document.querySelector("#dan-grid");
  const done = learned();
  grid.replaceChildren();
  for (let dan = 2; dan <= 9; dan += 1) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "dan" + (done[dan] ? " is-done" : "");
    button.dataset.dan = String(dan);
    const title = document.createElement("strong");
    title.textContent = dan + "단";
    const note = document.createElement("small");
    note.textContent = done[dan] ? "완료" : "시작";
    button.append(title, note);
    button.addEventListener("click", () => startLearn(dan));
    grid.append(button);
  }
}

function formatLine(step) {
  return step.a + " × " + step.b + " = " + step.total;
}

function startLearn(dan) {
  learnDan = dan;
  learnIndex = 0;
  learnPhase = "read";
  document.querySelector("#read-title").textContent = dan + "단 따라 읽기";
  document.querySelector("#read-sheet").replaceChildren();
  document.querySelector("#read-next").textContent = "첫 식 보기";
  show("screen-read");
}

function revealRead() {
  const steps = GugudanQuiz.learnSteps(learnDan);
  if (learnIndex >= steps.length) {
    startBlank();
    return;
  }
  const item = document.createElement("li");
  item.textContent = formatLine(steps[learnIndex]);
  document.querySelector("#read-sheet").append(item);
  learnIndex += 1;
  document.querySelector("#read-next").textContent = learnIndex >= steps.length ? "빈칸 맞추기" : "다음 식";
  beep("ok");
}

function startBlank() {
  learnIndex = 0;
  learnPhase = "blank";
  document.querySelector("#blank-title").textContent = learnDan + "단 빈칸";
  document.querySelector("#blank-sheet").replaceChildren();
  document.querySelector("#blank-hint").hidden = true;
  show("screen-blank");
  paintBlank();
}

function paintBlank() {
  const step = GugudanQuiz.learnSteps(learnDan)[learnIndex];
  const wrong = GugudanQuiz.distractorFor(step.a, step.b, Math.random);
  const answer = Math.random() < .5 ? 0 : 1;
  const options = answer === 0 ? [step.total, wrong] : [wrong, step.total];
  document.querySelector("#blank-equation").textContent = step.a + " × " + step.b + " = ?";
  document.querySelector("#blank-equation").dataset.answer = String(answer);
  document.querySelectorAll("#screen-blank .answer").forEach((button, index) => {
    button.textContent = String(options[index]);
  });
}

function chooseBlank(index) {
  const expected = Number(document.querySelector("#blank-equation").dataset.answer);
  const step = GugudanQuiz.learnSteps(learnDan)[learnIndex];
  const hint = document.querySelector("#blank-hint");
  if (index !== expected) {
    hint.hidden = false;
    hint.textContent = formatLine(step) + " 를 다시 골라요.";
    beep("bad");
    return;
  }
  hint.hidden = true;
  const item = document.createElement("li");
  item.textContent = formatLine(step);
  document.querySelector("#blank-sheet").append(item);
  beep("ok");
  learnIndex += 1;
  if (learnIndex >= 9) {
    const done = learned();
    done[learnDan] = true;
    writeStore(LEARN_KEY, done);
    document.querySelector("#done-title").textContent = learnDan + "단 완료";
    show("screen-done");
    return;
  }
  paintBlank();
}

function paintParty() {
  const party = document.querySelector("#party");
  party.replaceChildren();
  files.forEach((file, index) => {
    const image = document.createElement("img");
    image.src = "../assets/portrait-" + file + ".png";
    image.alt = names[index];
    if (!alive.includes(index)) image.className = "is-out";
    party.append(image);
  });
}

function startChallenge() {
  challenge = GugudanQuiz.createRun(Math.random);
  current = challenge.next();
  resolving = false;
  questionIndex = 0;
  correctCount = 0;
  wrongCount = 0;
  alive = [0, 1, 2];
  finished = false;
  saved = false;
  pending = null;
  pausedMs = 0;
  pausedAt = null;
  startedAt = performance.now();
  document.querySelector("#pause-layer").hidden = true;
  paintParty();
  show("screen-play");
  paintChallenge();
  questionStart = elapsedNow();
  frame = requestAnimationFrame(tick);
}

function paintChallenge() {
  document.querySelector("#progress").textContent = correctCount + " / 30";
  document.querySelector("#play-equation").textContent = current.a + " × " + current.b + " = ?";
  document.querySelector("#play-left").textContent = String(current.options[0]);
  document.querySelector("#play-right").textContent = String(current.options[1]);
  document.querySelector("#pop").hidden = true;
}

function elapsedNow() {
  const end = pausedAt ?? performance.now();
  return Math.max(0, end - startedAt - pausedMs);
}

function tick(now) {
  frame = 0;
  if (finished || pausedAt !== null || document.querySelector("#screen-play").hidden) return;
  const limit = GugudanQuiz.secondsFor(questionIndex) * 1000;
  const spent = elapsedNow() - questionStart;
  const remain = Math.max(0, 1 - spent / limit);
  document.querySelector("#time-bar").style.transform = "scaleX(" + remain + ")";
  document.querySelector("#clock").textContent = (Math.floor(elapsedNow() / 100) / 10).toFixed(1) + "초";
  if (spent >= limit) resolveChallenge(false);
  else frame = requestAnimationFrame(tick);
}

let questionStart = 0;

function armQuestion() {
  questionStart = elapsedNow();
  paintChallenge();
  frame = requestAnimationFrame(tick);
}

function resolveChallenge(correct) {
  if (finished || pausedAt !== null || resolving) return;
  resolving = true;
  if (frame) cancelAnimationFrame(frame);
  const pop = document.querySelector("#pop");
  pop.hidden = false;
  pop.textContent = correct ? "정답!" : "앗!";
  beep(correct ? "ok" : "bad");
  const state = challenge.judge(correct);
  correctCount = state.correct;
  wrongCount = state.wrong;
  document.querySelector("#progress").textContent = correctCount + " / 30";
  if (correct) pop.textContent = "정답!";
  else {
    alive.pop();
    paintParty();
    pop.textContent = state.finished ? "앗!" : "앗! +1 문제";
  }
  if (!state.finished) {
    questionIndex += 1;
    current = challenge.next();
    setTimeout(() => {
      resolving = false;
      if (!finished) armQuestion();
    }, 450);
    return;
  }
  finishChallenge(state.cleared);
}

function finishChallenge(cleared) {
  finished = true;
  const time = elapsedNow();
  const entry = { cleared, time, correct: correctCount, at: Date.now(), name: "원정대" };
  const board = loadBoard();
  const qualifies = board.length < 10 || GugudanQuiz.compareRanks(entry, board[Math.min(9, board.length - 1)]) < 0;
  pending = qualifies ? entry : null;
  saved = !qualifies;
  document.querySelector("#result-label").textContent = "도전모드";
  document.querySelector("#result-title").textContent = cleared ? "30문제 클리어!" : "도전 종료";
  document.querySelector("#result-correct").textContent = correctCount + " / 30";
  document.querySelector("#result-time").textContent = (Math.floor(time / 100) / 10).toFixed(1) + "초";
  const extra = document.querySelector("#result-extra");
  if (wrongCount > 0) {
    extra.hidden = false;
    extra.textContent = "오답 " + wrongCount + " · 총 " + (correctCount + wrongCount) + "문제";
  } else extra.hidden = true;
  const badge = document.querySelector("#rank-badge");
  if (qualifies) {
    const rank = board.concat(entry).sort(GugudanQuiz.compareRanks).indexOf(entry) + 1;
    badge.hidden = false;
    badge.textContent = rank === 1 ? "신기록 · 1위" : rank + "위";
    document.querySelector("#name-form").hidden = false;
    document.querySelector("#runner-name").value = "원정대";
  } else {
    badge.hidden = true;
    document.querySelector("#name-form").hidden = true;
  }
  paintBoard(board);
  show("screen-result");
}

function loadBoard() {
  const data = readStore(BOARD_KEY, []);
  if (!Array.isArray(data)) return [];
  return data.filter((item) => item && Number.isFinite(item.time) && Number.isFinite(item.correct) && typeof item.cleared === "boolean")
    .sort(GugudanQuiz.compareRanks)
    .slice(0, 10);
}

function paintBoard(board) {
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
    detail.textContent = (entry.cleared ? "클리어" : entry.correct + "문제") + " · " + (Math.floor(entry.time / 100) / 10).toFixed(1) + "초";
    item.append(number, name, detail);
    list.append(item);
  });
}

function commitScore() {
  if (!pending || saved) return;
  pending.name = cleanName(document.querySelector("#runner-name").value);
  const board = loadBoard().concat(pending).sort(GugudanQuiz.compareRanks).slice(0, 10);
  writeStore(BOARD_KEY, board);
  saved = true;
  document.querySelector("#name-form").hidden = true;
  paintBoard(board);
}

document.querySelectorAll("[data-mode]").forEach((button) => {
  button.addEventListener("click", () => {
    if (button.dataset.mode === "learn") {
      paintDans();
      show("screen-dan");
    } else startChallenge();
  });
});
document.querySelectorAll("[data-back]").forEach((button) => {
  button.addEventListener("click", () => {
    const target = button.dataset.back;
    if (target === "mode") show("screen-mode");
    if (target === "dan") {
      paintDans();
      show("screen-dan");
    }
  });
});
document.querySelector("#read-next").addEventListener("click", revealRead);
document.querySelectorAll("#screen-blank .answer").forEach((button) => {
  button.addEventListener("click", () => chooseBlank(Number(button.dataset.choice)));
});
document.querySelector("#play-left").addEventListener("click", () => {
  if (!finished && pausedAt === null && current) resolveChallenge(current.answer === 0);
});
document.querySelector("#play-right").addEventListener("click", () => {
  if (!finished && pausedAt === null && current) resolveChallenge(current.answer === 1);
});
document.querySelector("#pause").addEventListener("click", () => {
  if (finished || pausedAt !== null) return;
  pausedAt = performance.now();
  if (frame) cancelAnimationFrame(frame);
  document.querySelector("#pause-layer").hidden = false;
});
document.querySelector("#resume").addEventListener("click", () => {
  if (pausedAt === null) return;
  pausedMs += performance.now() - pausedAt;
  pausedAt = null;
  document.querySelector("#pause-layer").hidden = true;
  frame = requestAnimationFrame(tick);
});
document.querySelector("#name-form").addEventListener("submit", (event) => {
  event.preventDefault();
  commitScore();
});
document.querySelector("#retry").addEventListener("click", () => {
  commitScore();
  startChallenge();
});
document.querySelector(".home").addEventListener("click", (event) => {
  if (!document.querySelector("#screen-play").hidden && !finished) {
    if (!confirm("홈으로 가면 지금 기록은 사라져요.")) event.preventDefault();
  }
});
soundButton.addEventListener("click", () => {
  soundOn = !soundOn;
  paintSound();
  if (soundOn) beep("ok");
});

paintSound();
show("screen-mode");
