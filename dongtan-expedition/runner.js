"use strict";

const partyPanel = document.querySelector("#party");
const stageCount = document.querySelector("#stage-count");
const progressPanel = document.querySelector("#stage-progress");
const clock = document.querySelector("#clock");
const course = document.querySelector("#course");
const track = document.querySelector("#track");
const questionPanel = document.querySelector("#question-panel");
const question = document.querySelector("#question");
const gateOptions = document.querySelector("#gate-options");
const timeBar = document.querySelector("#time-remaining");
const verdict = document.querySelector("#verdict");
const verdictPop = document.querySelector("#verdict-pop");
const verdictDetail = document.querySelector("#verdict-detail");
const comboReadout = document.querySelector("#combo");
const laneButtons = [...document.querySelectorAll(".lane-button")];
const laneValues = [...document.querySelectorAll(".lane-value")];
const confirmButton = document.querySelector("#confirm");
const intro = document.querySelector("#intro");
const result = document.querySelector("#result");
const soundToggles = [document.querySelector("#sound-toggle"), document.querySelector("#intro-sound-toggle")];
const helpText = document.querySelector("#intro-help");
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
const SETTINGS_KEY = "dongtan-expedition-settings";
const RECORDS_KEY = "dongtan-expedition-records";
const LANE_COMMIT_MS = 1000;

const members = Object.entries(RunnerArt.actors).map(([id, actor]) => {
  const item = document.createElement("span");
  const portrait = document.createElement("img");
  portrait.src = "assets/portrait-" + actor.file + ".png";
  portrait.alt = "";
  item.dataset.hero = id;
  item.className = "member";
  item.setAttribute("role", "img");
  item.append(portrait);
  partyPanel.append(item);
  return item;
});
const stages = RunnerRules.LEVELS.map(() => {
  const item = document.createElement("span");
  progressPanel.append(item);
  return item;
});

let run = null;
let startedAt = 0;
let hiddenAt = null;
let pausedMs = 0;
let endedOnScreenAt = null;
let pointer = null;
let frameId = null;
let soundOn = true;
let audio = null;
let displayedTenths = -1;
let controlMode = "onetap";
let combo = 0;
const resultDelay = 900;

const effects = {
  select: [[540, 790, .085, 0, "triangle", .055]],
  j: [[445, 1240, .13, 0, "triangle", .08], [205, 48, .19, .19, "sawtooth", .13], [1460, 710, .20, .205, "sine", .08]],
  s: [[660, 880, .19, 0, "sine", .08], [880, 1320, .22, .08, "triangle", .075], [115, 48, .22, .18, "sawtooth", .11], [1320, 1760, .22, .21, "sine", .085]],
  y: [[275, 100, .12, 0, "sawtooth", .095], [1100, 210, .15, .07, "triangle", .095], [180, 49, .20, .11, "square", .075]],
  wrong: [[175, 54, .13, .11, "square", .09], [82, 42, .17, .11, "triangle", .15], [365, 97, .28, .25, "triangle", .09]],
  begin: [[430, 630, .13, 0, "triangle", .08], [620, 930, .18, .09, "triangle", .08]],
};

function readStore(key) {
  try {
    const data = JSON.parse(localStorage.getItem(key) || "{}");
    return data && typeof data === "object" ? data : {};
  } catch {
    return {};
  }
}

function writeStore(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

function currentDifficulty() {
  return document.querySelector('[name="difficulty"]:checked').value;
}

function persistSettings() {
  writeStore(SETTINGS_KEY, {
    difficulty: currentDifficulty(),
    control: controlMode,
    sound: soundOn,
  });
}

function applyControlMode() {
  document.body.dataset.control = controlMode;
  helpText.textContent = controlMode === "onetap"
    ? "숫자 버튼을 누르면 그 문으로 바로 판정해요. 화살표와 스와이프도 쓸 수 있어요."
    : "화살표나 스와이프로 차선을 고른 뒤 확인을 누르세요. 벽에 닿아도 자동으로 판정돼요.";
  if (!run) {
    laneButtons[0].setAttribute("aria-label", controlMode === "onetap" ? "왼쪽 문" : "왼쪽으로 이동");
    laneButtons[1].setAttribute("aria-label", controlMode === "onetap" ? "오른쪽 문" : "오른쪽으로 이동");
  }
}

function loadSettings() {
  const saved = readStore(SETTINGS_KEY);
  if (saved.difficulty && document.querySelector('[name="difficulty"][value="' + saved.difficulty + '"]')) {
    document.querySelector('[name="difficulty"][value="' + saved.difficulty + '"]').checked = true;
  }
  if (saved.control === "classic" || saved.control === "onetap") controlMode = saved.control;
  const selectedControl = document.querySelector('[name="control"][value="' + controlMode + '"]');
  if (selectedControl) selectedControl.checked = true;
  if (typeof saved.sound === "boolean") soundOn = saved.sound;
  applyControlMode();
  paintSound();
}

function unlockAudio() {
  if (!soundOn) return;
  const Audio = window.AudioContext || window.webkitAudioContext;
  if (!Audio) return;
  audio ??= new Audio();
  if (audio.state === "suspended") audio.resume().catch(() => {});
}

function playSound(effect) {
  if (!soundOn || !audio || audio.state === "closed") return;
  const origin = audio.currentTime + .015;
  for (const [start, end, length, offset, type, loudness] of effects[effect]) {
    const at = origin + offset;
    const oscillator = audio.createOscillator();
    const gain = audio.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(start, at);
    oscillator.frequency.exponentialRampToValueAtTime(end, at + length);
    gain.gain.setValueAtTime(.0001, at);
    gain.gain.exponentialRampToValueAtTime(loudness, at + .022);
    gain.gain.exponentialRampToValueAtTime(.0001, at + length);
    oscillator.connect(gain);
    gain.connect(audio.destination);
    oscillator.start(at);
    oscillator.stop(at + length + .012);
    oscillator.onended = () => {
      oscillator.disconnect();
      gain.disconnect();
    };
  }
}

function paintSound() {
  const label = soundOn ? "효과음 켜짐" : "효과음 꺼짐";
  soundToggles.forEach(button => {
    button.setAttribute("aria-pressed", String(soundOn));
    button.setAttribute("aria-label", label);
    const text = button.querySelector(".sound-label");
    if (text) text.textContent = label;
  });
}

function paintMembers() {
  const alive = run?.alive ?? Object.keys(RunnerArt.actors);
  for (const item of members) {
    const id = item.dataset.hero;
    const active = alive.includes(id);
    item.dataset.alive = String(active);
    item.setAttribute("aria-label", RunnerArt.actors[id].name + (active ? " 생존" : " 탈락"));
  }
}

function paintLanes(elapsed) {
  const activeLane = RunnerRules.laneAt(run, elapsed);
  const ready = RunnerRules.canConfirm(run, elapsed);
  confirmButton.disabled = !ready;
  laneButtons.forEach((button, lane) => {
    button.disabled = !!run.outcome || (controlMode === "onetap" && !ready);
    const pressed = String(activeLane === lane);
    if (button.getAttribute("aria-pressed") !== pressed) button.setAttribute("aria-pressed", pressed);
  });
}

function paintGate() {
  const gate = run.gate;
  const stage = gate.stageIndex;
  const totalStages = RunnerRules.MODES[run.difficulty].levels.length;
  stageCount.textContent = (stage + 1) + " / " + totalStages + " 단계";
  course.dataset.theme = stage < 3 ? "forest" : stage < 6 ? "river" : "shrine";
  stages.forEach((item, i) => {
    item.hidden = i >= totalStages;
    item.classList.toggle("is-past", i < stage || run.outcome === "clear");
    item.classList.toggle("is-current", i === stage && run.outcome !== "clear");
  });
  question.textContent = gate.a + " + " + gate.b + " = ?";
  gateOptions.textContent = "왼쪽 벽 " + gate.options[0] + ", 오른쪽 벽 " + gate.options[1];
  laneValues.forEach((item, lane) => { item.textContent = String(gate.options[lane]); });
  if (controlMode === "onetap") {
    laneButtons[0].setAttribute("aria-label", "왼쪽 문 " + gate.options[0]);
    laneButtons[1].setAttribute("aria-label", "오른쪽 문 " + gate.options[1]);
  } else {
    laneButtons[0].setAttribute("aria-label", "왼쪽으로 이동");
    laneButtons[1].setAttribute("aria-label", "오른쪽으로 이동");
  }
}

function formatTime(elapsed) {
  return (Math.floor(elapsed / 100) / 10).toFixed(1) + "초";
}

function paintTime(elapsed) {
  const tenths = Math.floor(elapsed / 100);
  if (displayedTenths !== tenths) {
    displayedTenths = tenths;
    clock.textContent = formatTime(elapsed);
  }
  const remaining = 1 - RunnerRules.progress(run.gate, elapsed);
  timeBar.style.transform = "scaleX(" + remaining + ")";
  timeBar.style.setProperty("--remain", String(remaining));
  const msLeft = run.gate.endsAt - elapsed;
  timeBar.parentElement.classList.toggle("is-critical", !run.outcome && msLeft <= 1000 && msLeft > 0);
}

function shakeScreen() {
  if (reduceMotion.matches) return;
  course.classList.remove("is-shaking");
  void course.offsetWidth;
  course.classList.add("is-shaking");
}

function buzzWrong() {
  if (typeof navigator.vibrate !== "function") return;
  try { navigator.vibrate([40, 30, 80]); } catch { /* unsupported */ }
}

function showEvent(event) {
  const correct = event.kind === "right";
  verdictPop.textContent = correct ? "정답!" : "앗!";
  if (correct) {
    const actor = RunnerArt.actors[event.caster];
    verdictDetail.textContent = actor.name + " · " + actor.skill + "로 마지막 타격!";
    comboReadout.hidden = combo < 2;
    comboReadout.textContent = "x" + combo + " 연속";
    playSound(event.caster);
  } else {
    const actor = RunnerArt.actors[event.fallen];
    verdictDetail.textContent = "오답 · " + actor.name + " 탈락 · 정답 " + event.total;
    comboReadout.hidden = true;
    playSound("wrong");
    shakeScreen();
    buzzWrong();
  }
  verdict.dataset.kind = event.kind;
  verdict.hidden = false;
  verdict.classList.remove("is-shown");
  void verdict.offsetWidth;
  verdict.classList.add("is-shown");
}

function elapsedAt(now) {
  return Math.max(0, (hiddenAt ?? now) - startedAt - pausedMs);
}

function noteEvents(events) {
  for (const event of events) combo = event.kind === "right" ? combo + 1 : 0;
}

function paintResolved(events, now) {
  if (!events.length) return;
  noteEvents(events);
  showEvent(events[events.length - 1]);
  paintMembers();
  paintGate();
  paintLanes(run.endedAt ?? elapsedAt(now));
  if (run.outcome) endedOnScreenAt = now;
}

function settle(now) {
  if (!run.outcome) paintResolved(RunnerRules.advance(run, elapsedAt(now)), now);
}

function confirmAnswer() {
  if (!run || hiddenAt !== null || result.open) return;
  const now = performance.now();
  paintResolved(RunnerRules.confirm(run, elapsedAt(now)), now);
}

function starsFor(runState) {
  const total = RunnerRules.MODES[runState.difficulty].levels.length;
  const stage = runState.last.stage + 1;
  if (runState.outcome === "clear") return 3;
  if (stage / total >= .6) return 2;
  return 1;
}

function recordBeats(stage, time, best) {
  if (!best || typeof best.stage !== "number" || typeof best.time !== "number") return true;
  if (stage !== best.stage) return stage > best.stage;
  return time > best.time;
}

function showResult() {
  const stage = run.last.stage + 1;
  const win = run.outcome === "clear";
  const time = run.endedAt;
  document.querySelector("#result-title").textContent = win ? "원정 완주!" : "원정 종료";
  document.querySelector("#result-mode").textContent = "난이도 " + RunnerRules.MODES[run.difficulty].label;
  document.querySelector("#stage-result").textContent = stage + "단계";
  document.querySelector("#time-result").textContent = formatTime(time);
  document.querySelector("#result-detail").textContent = "벽 " + run.right + "개 파괴 · " + run.alive.length + "명 생존";
  const starCount = starsFor(run);
  const stars = document.querySelector("#result-stars");
  stars.textContent = "★".repeat(starCount) + "☆".repeat(3 - starCount);
  stars.setAttribute("aria-label", "별 " + starCount + "개");
  const records = readStore(RECORDS_KEY);
  const previous = records[run.difficulty];
  const beaten = recordBeats(stage, time, previous);
  const best = beaten ? { stage, time } : previous;
  if (beaten) {
    records[run.difficulty] = best;
    writeStore(RECORDS_KEY, records);
  }
  const badge = document.querySelector("#record-badge");
  badge.hidden = !beaten;
  document.querySelector("#best-record").textContent = best
    ? "최고 기록 " + best.stage + "단계 · " + formatTime(best.time)
    : "";
  result.showModal();
  document.querySelector("#again").focus();
}

function requestFrame() {
  if (frameId === null) frameId = requestAnimationFrame(frame);
}

function frame(now) {
  frameId = null;
  if (!run || hiddenAt !== null || result.open) return;
  settle(now);
  const elapsed = run.endedAt ?? elapsedAt(now);
  const animationEnd = endedOnScreenAt === null ? 0 : now - endedOnScreenAt;
  paintTime(elapsed);
  paintLanes(elapsed);
  RunnerArt.paint(track, run, elapsed + animationEnd, course.dataset.theme);
  if (run.last && elapsed + animationEnd - run.last.at > resultDelay) verdict.hidden = true;
  if (endedOnScreenAt !== null && animationEnd >= resultDelay) showResult();
  else requestFrame();
}

function begin() {
  unlockAudio();
  playSound("begin");
  if (intro.open) intro.close();
  if (result.open) result.close();
  controlMode = document.querySelector('[name="control"]:checked').value;
  applyControlMode();
  persistSettings();
  const difficulty = currentDifficulty();
  run = RunnerRules.start(Math.random, difficulty);
  combo = 0;
  startedAt = performance.now();
  pausedMs = 0;
  hiddenAt = null;
  endedOnScreenAt = null;
  pointer = null;
  questionPanel.hidden = false;
  verdict.hidden = true;
  course.classList.remove("is-shaking");
  paintMembers();
  paintGate();
  paintTime(0);
  paintLanes(0);
  requestFrame();
}

function steer(lane) {
  if (!run || run.outcome || hiddenAt !== null) return;
  const now = performance.now();
  settle(now);
  if (!RunnerRules.move(run, lane, elapsedAt(now))) return;
  unlockAudio();
  playSound("select");
}

function chooseLane(lane) {
  if (controlMode !== "onetap") {
    steer(lane);
    return;
  }
  if (!run || run.outcome || hiddenAt !== null || result.open) return;
  const now = performance.now();
  settle(now);
  if (run.outcome) return;
  const elapsed = elapsedAt(now);
  if (!RunnerRules.canConfirm(run, elapsed)) return;
  if (run.destination !== lane) RunnerRules.move(run, lane, elapsed - LANE_COMMIT_MS);
  unlockAudio();
  paintResolved(RunnerRules.confirm(run, elapsed), now);
}

function measureTrack() {
  const { width, height } = course.getBoundingClientRect();
  const dpr = Math.min(window.devicePixelRatio || 1, 3);
  track.width = Math.max(1, Math.round(width * dpr));
  track.height = Math.max(1, Math.round(height * dpr));
  RunnerArt.paint(track, run, run?.endedAt ?? (run ? elapsedAt(performance.now()) : 0), course.dataset.theme);
}

function returnToIntro() {
  result.close();
  run = null;
  combo = 0;
  confirmButton.disabled = true;
  laneButtons.forEach(button => {
    button.disabled = true;
    button.removeAttribute("aria-pressed");
  });
  stages.forEach(item => item.classList.remove("is-past", "is-current"));
  const totalStages = RunnerRules.MODES[currentDifficulty()].levels.length;
  stageCount.textContent = "1 / " + totalStages + " 단계";
  clock.textContent = formatTime(0);
  displayedTenths = -1;
  course.dataset.theme = "forest";
  course.classList.remove("is-shaking");
  questionPanel.hidden = true;
  verdict.hidden = true;
  paintMembers();
  applyControlMode();
  measureTrack();
  intro.showModal();
  document.querySelector('[name="difficulty"]:checked').focus();
}

laneButtons.forEach((button, lane) => button.addEventListener("click", () => chooseLane(lane)));
confirmButton.addEventListener("click", confirmAnswer);
document.querySelector("#begin").addEventListener("click", begin);
document.querySelector("#again").addEventListener("click", begin);
document.querySelector("#change-mode").addEventListener("click", returnToIntro);
soundToggles.forEach(control => control.addEventListener("click", () => {
  soundOn = !soundOn;
  paintSound();
  persistSettings();
  if (soundOn) {
    unlockAudio();
    playSound("select");
  } else if (audio?.state === "running") audio.suspend().catch(() => {});
}));
document.querySelectorAll('[name="difficulty"]').forEach(input => {
  input.addEventListener("change", () => {
    persistSettings();
    if (!run) stageCount.textContent = "1 / " + RunnerRules.MODES[input.value].levels.length + " 단계";
  });
});
document.querySelectorAll('[name="control"]').forEach(input => {
  input.addEventListener("change", () => {
    controlMode = input.value;
    applyControlMode();
    persistSettings();
  });
});

[intro, result].forEach(dialog => dialog.addEventListener("cancel", event => event.preventDefault()));
document.addEventListener("keydown", event => {
  if (intro.open || result.open || event.repeat) return;
  if (event.key === "ArrowLeft" || event.key === "1") {
    event.preventDefault();
    steer(0);
  } else if (event.key === "ArrowRight" || event.key === "2") {
    event.preventDefault();
    steer(1);
  }
});

course.addEventListener("pointerdown", event => {
  if (!run || run.outcome || !event.isPrimary || event.button !== 0 || event.target.closest("button")) return;
  pointer = { id: event.pointerId, x: event.clientX, y: event.clientY };
  course.setPointerCapture(event.pointerId);
});
course.addEventListener("pointerup", event => {
  if (pointer?.id !== event.pointerId) return;
  const dx = event.clientX - pointer.x;
  const dy = event.clientY - pointer.y;
  pointer = null;
  if (Math.abs(dx) >= 22 && Math.abs(dx) > Math.abs(dy)) steer(dx < 0 ? 0 : 1);
  else if (Math.hypot(dx, dy) < 14) {
    const area = course.getBoundingClientRect();
    steer(event.clientX < area.left + area.width / 2 ? 0 : 1);
  }
});
course.addEventListener("pointercancel", () => { pointer = null; });
document.addEventListener("visibilitychange", () => {
  if (!run || result.open) return;
  const now = performance.now();
  if (document.hidden) {
    hiddenAt = now;
    pointer = null;
  } else if (hiddenAt !== null) {
    const hiddenFor = now - hiddenAt;
    pausedMs += hiddenFor;
    if (endedOnScreenAt !== null) endedOnScreenAt += hiddenFor;
    hiddenAt = null;
    requestFrame();
  }
});
course.addEventListener("animationend", event => {
  if (event.animationName === "screen-shake") course.classList.remove("is-shaking");
});

new ResizeObserver(measureTrack).observe(course);
loadSettings();
paintMembers();
RunnerArt.ready.then(() => {
  RunnerArt.intro(document.querySelector("#intro-party"));
  if (!run) measureTrack();
});
intro.showModal();
document.querySelector("#begin").focus();
