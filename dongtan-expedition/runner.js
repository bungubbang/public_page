"use strict";

const RunnerArt = createRunnerArt({ motion: RunnerRules, assetBase: "assets/" });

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
const tierFlash = document.querySelector("#tier-flash");
const comboMeter = document.querySelector("#combo-meter");
const comboMeterLabel = document.querySelector("#combo-meter-label");
const laneButtons = [...document.querySelectorAll(".lane-touch")];
const intro = document.querySelector("#intro");
const picker = document.querySelector("#picker");
const result = document.querySelector("#result");
const ranking = document.querySelector("#ranking");
const pauseLayer = document.querySelector("#pause-layer");
const pauseButton = document.querySelector("#pause-toggle");
const homeButton = document.querySelector("#home-toggle");
const soundToggles = [document.querySelector("#sound-toggle"), document.querySelector("#intro-sound-toggle")];
const nameForm = document.querySelector("#name-form");
const nameInput = document.querySelector("#runner-name");
const nameOpen = document.querySelector("#name-open");
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
const SETTINGS_KEY = "dongtan-expedition-settings";
const RECORDS_KEY = "dongtan-expedition-records";
const BOARD_KEY = "dongtan-expedition-board";
const LANE_COMMIT_MS = 1000;
const COMBO_MARKS = [2, 3, 5, 7, 10];
const DIFFICULTIES = ["low", "middle", "high"];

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
let combo = 0;
let brokeCombo = false;
let pauseState = null;
let countdownTimer = null;
let pendingEntry = null;
let savedThisRun = false;
let board = { low: [], middle: [], high: [] };
let rankTab = "high";
const resultDelay = 900;
const verdictLife = 400;

const effects = {
  select: [[540, 790, .085, 0, "triangle", .055]],
  j: [[445, 1240, .13, 0, "triangle", .08], [205, 48, .19, .19, "sawtooth", .13], [1460, 710, .20, .205, "sine", .08]],
  s: [[660, 880, .19, 0, "sine", .08], [880, 1320, .22, .08, "triangle", .075], [115, 48, .22, .18, "sawtooth", .11], [1320, 1760, .22, .21, "sine", .085]],
  y: [[275, 100, .12, 0, "sawtooth", .095], [1100, 210, .15, .07, "triangle", .095], [180, 49, .20, .11, "square", .075]],
  wrong: [[175, 54, .13, .11, "square", .09], [82, 42, .17, .11, "triangle", .15], [365, 97, .28, .25, "triangle", .09]],
  begin: [[430, 630, .13, 0, "triangle", .08], [620, 930, .18, .09, "triangle", .08]],
  combo1: [[880, 1320, .07, 0, "sine", .045]],
  combo2: [[660, 990, .06, 0, "triangle", .045], [990, 1320, .08, .05, "sine", .04]],
  combo3: [[740, 1180, .07, 0, "square", .035], [1180, 1560, .08, .06, "triangle", .045]],
  combo4: [[520, 880, .06, 0, "sawtooth", .03], [1040, 1560, .09, .05, "triangle", .045]],
  combo5: [[880, 1320, .06, 0, "sine", .045], [1320, 1760, .07, .05, "triangle", .04], [1760, 2200, .08, .1, "sine", .035]],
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

function cleanName(value) {
  const text = String(value ?? "").replace(/[\s\u0000-\u001f]+/g, " ").trim().slice(0, 8);
  return text || "원정대";
}

function normalizeEntry(entry) {
  if (!entry || typeof entry !== "object") return null;
  const stage = Number(entry.stage);
  const time = Number(entry.time);
  const survivors = Number(entry.survivors);
  if (!Number.isFinite(stage) || !Number.isFinite(time) || !Number.isFinite(survivors)) return null;
  return {
    name: cleanName(entry.name),
    stage: Math.max(1, Math.round(stage)),
    time: Math.max(0, time),
    survivors: Math.max(0, Math.min(3, Math.round(survivors))),
    cleared: entry.cleared === true,
    at: Number.isFinite(Number(entry.at)) ? Number(entry.at) : 0,
  };
}

function compareEntries(a, b) {
  if (a.stage !== b.stage) return b.stage - a.stage;
  if (a.cleared !== b.cleared) return a.cleared ? -1 : 1;
  if (a.cleared) {
    if (a.time !== b.time) return a.time - b.time;
  } else {
    if (a.survivors !== b.survivors) return b.survivors - a.survivors;
    if (a.time !== b.time) return b.time - a.time;
  }
  return a.at - b.at;
}

function loadBoard() {
  const stored = readStore(BOARD_KEY);
  const legacy = readStore(RECORDS_KEY);
  const next = { low: [], middle: [], high: [] };
  for (const diff of DIFFICULTIES) {
    const list = Array.isArray(stored[diff]) ? stored[diff] : [];
    next[diff] = list.map(normalizeEntry).filter(Boolean).sort(compareEntries).slice(0, 10);
    const old = legacy[diff];
    if (!next[diff].length && old && Number.isFinite(Number(old.stage)) && Number.isFinite(Number(old.time))) {
      const migrated = normalizeEntry({ name: "원정대", stage: old.stage, time: old.time, survivors: 1, cleared: false, at: 0 });
      if (migrated) next[diff] = [migrated];
    }
  }
  board = next;
  writeStore(BOARD_KEY, board);
}

function qualifies(diff, entry) {
  const list = board[diff];
  if (list.length < 10) return true;
  return compareEntries(entry, list[list.length - 1]) < 0;
}

function prospectiveRank(diff, entry) {
  return board[diff].concat(entry).sort(compareEntries).indexOf(entry) + 1;
}

function insertEntry(diff, entry) {
  board[diff] = board[diff].concat(entry).sort(compareEntries).slice(0, 10);
  writeStore(BOARD_KEY, board);
  return board[diff].indexOf(entry) + 1;
}

function bestText(diff) {
  const top = board[diff][0];
  if (!top) return "최고 기록 없음";
  return "최고 기록 " + (top.cleared ? "완주" : top.stage + "단계") + " · " + formatTime(top.time);
}

function badgeText(rank) {
  return rank === 1 ? "신기록 · 1위" : rank + "위";
}

function fillRankList(list, entries, mine = null) {
  list.replaceChildren();
  if (!entries.length) {
    const empty = document.createElement("li");
    empty.className = "is-empty";
    empty.textContent = "아직 기록이 없어요";
    list.append(empty);
    return;
  }
  entries.forEach((entry, index) => {
    const item = document.createElement("li");
    const number = document.createElement("span");
    number.className = "rank-no";
    number.textContent = String(index + 1);
    const name = document.createElement("span");
    name.textContent = entry.name;
    const detail = document.createElement("span");
    detail.className = "rank-detail";
    detail.textContent = (entry.cleared ? "완주" : entry.stage + "단계")
      + " · " + formatTime(entry.time) + " · 생존 " + entry.survivors;
    if (entry === mine) item.classList.add("is-mine");
    item.append(number, name, detail);
    list.append(item);
  });
}

function paintRankTabs() {
  document.querySelectorAll(".rank-tabs button").forEach(button => {
    const selected = button.dataset.board === rankTab;
    button.setAttribute("aria-selected", String(selected));
  });
  fillRankList(document.querySelector("#rank-list"), board[rankTab] || []);
}

function currentDifficulty() {
  return document.querySelector('[name="difficulty"]:checked').value;
}

function persistSettings() {
  writeStore(SETTINGS_KEY, { difficulty: currentDifficulty(), sound: soundOn });
}

function loadSettings() {
  const saved = readStore(SETTINGS_KEY);
  if (saved.difficulty && document.querySelector('[name="difficulty"][value="' + saved.difficulty + '"]')) {
    document.querySelector('[name="difficulty"][value="' + saved.difficulty + '"]').checked = true;
  }
  if (typeof saved.sound === "boolean") soundOn = saved.sound;
  paintSound();
  if (document.querySelector("#difficulty-note")) paintDifficultyNote();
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

function setRunControls(active) {
  pauseButton.disabled = !active;
  homeButton.disabled = false;
  if (!active) pauseButton.setAttribute("aria-pressed", "false");
}

function showPicker() {
  if (intro.open) intro.close();
  if (result.open) result.close();
  if (ranking.open) ranking.close();
  clearCountdown();
  pauseState = null;
  hidePause();
  picker.showModal();
  document.querySelector("#pick-runner").focus();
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
  const ready = RunnerRules.canConfirm(run, elapsed) && pauseState === null;
  laneButtons.forEach((button, lane) => {
    button.disabled = !!run.outcome || !ready;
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
  laneButtons[0].setAttribute("aria-label", "왼쪽 문 " + gate.options[0]);
  laneButtons[1].setAttribute("aria-label", "오른쪽 문 " + gate.options[1]);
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

function comboTier(n) {
  let tier = 0;
  for (const mark of COMBO_MARKS) if (n >= mark) tier += 1;
  return tier;
}

function paintComboMeter() {
  const tier = comboTier(combo);
  // 숨길 때도 자리는 남겨 두어 위쪽 표시가 밀리지 않게 한다.
  if (combo < 2) {
    comboMeter.dataset.on = "false";
    placeQuestion();
    return;
  }
  comboMeter.dataset.on = "true";
  comboMeter.dataset.tier = String(tier);
  comboMeterLabel.textContent = "x" + combo;
  placeQuestion();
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
  const tier = comboTier(combo);
  verdictPop.textContent = correct ? "정답!" : "앗!";
  verdict.dataset.kind = event.kind;
  verdict.dataset.tier = String(correct ? tier : 0);
  verdict.dataset.break = String(!correct && brokeCombo);
  tierFlash.hidden = !(correct && COMBO_MARKS.includes(combo));
  if (correct) {
    const actor = RunnerArt.actors[event.caster];
    verdictDetail.textContent = actor.name + " · " + withRo(actor.skill) + " 마지막 타격!";
    comboReadout.hidden = combo < 2;
    comboReadout.textContent = "x" + combo + " 연속";
    playSound(event.caster);
    if (tier > 0) playSound("combo" + tier);
  } else {
    const actor = RunnerArt.actors[event.fallen];
    verdictDetail.textContent = (event.timedOut ? "시간 초과" : "오답") + " · " + actor.name + " 탈락 · 정답 " + event.total;
    comboReadout.hidden = !brokeCombo;
    comboReadout.textContent = "콤보 끊김";
    playSound("wrong");
    shakeScreen();
    buzzWrong();
  }
  paintComboMeter();
  verdict.hidden = false;
  verdict.classList.remove("is-shown");
  void verdict.offsetWidth;
  verdict.classList.add("is-shown");
}

function elapsedAt(now) {
  return Math.max(0, (hiddenAt ?? now) - startedAt - pausedMs);
}

function noteEvents(events) {
  brokeCombo = false;
  for (const event of events) {
    if (event.kind === "right") combo += 1;
    else {
      brokeCombo = combo >= 2;
      combo = 0;
    }
  }
  RunnerArt.setCombo(combo);
}

function paintResolved(events, now) {
  if (!events.length) return;
  noteEvents(events);
  showEvent(events[events.length - 1]);
  paintMembers();
  paintGate();
  paintLanes(run.endedAt ?? elapsedAt(now));
  if (run.outcome) {
    endedOnScreenAt = now;
    pauseButton.disabled = true;
  }
}

function settle(now) {
  if (!run.outcome) paintResolved(RunnerRules.advance(run, elapsedAt(now)), now);
}

function starsFor(runState) {
  const total = RunnerRules.MODES[runState.difficulty].levels.length;
  const stage = runState.last.stage + 1;
  if (runState.outcome === "clear") return 3;
  if (runState.right === 0) return 0;
  if (stage / total >= .6) return 2;
  return 1;
}

// 기록은 결과가 나오는 순간 "원정대" 이름으로 바로 순위표에 넣고,
// "이름 남기기"를 누르면 그 기록의 이름만 바꾼다.
function commitScore() {
  if (!pendingEntry || !run) return;
  if (!nameForm.hidden) pendingEntry.name = cleanName(nameInput.value);
  if (!savedThisRun) {
    insertEntry(run.difficulty, pendingEntry);
    savedThisRun = true;
  } else {
    writeStore(BOARD_KEY, board);
  }
  const rank = board[run.difficulty].indexOf(pendingEntry) + 1;
  nameForm.hidden = true;
  const badge = document.querySelector("#rank-badge");
  badge.hidden = rank < 1;
  if (rank >= 1) badge.textContent = badgeText(rank);
  fillRankList(document.querySelector("#result-rank"), board[run.difficulty], pendingEntry);
  document.querySelector("#best-record").textContent = bestText(run.difficulty);
}

function showResult() {
  const stage = run.last.stage + 1;
  const win = run.outcome === "clear";
  const time = run.endedAt;
  document.querySelector("#result-title").textContent = win ? "원정 완주!" : run.right === 0 ? "다시 도전해 봐요" : "원정 종료";
  document.querySelector("#result-mode").textContent = "난이도 " + RunnerRules.MODES[run.difficulty].label;
  document.querySelector("#stage-result").textContent = stage + "단계";
  document.querySelector("#time-result").textContent = formatTime(time);
  document.querySelector("#result-detail").textContent = "벽 " + run.right + "개 파괴 · " + run.alive.length + "명 생존";
  const starCount = starsFor(run);
  const stars = document.querySelector("#result-stars");
  stars.textContent = "★".repeat(starCount) + "☆".repeat(3 - starCount);
  stars.setAttribute("aria-label", "별 " + starCount + "개");
  pendingEntry = normalizeEntry({
    name: "원정대",
    stage,
    time,
    survivors: run.alive.length,
    cleared: win,
    at: Date.now(),
  });
  savedThisRun = false;
  // 벽을 하나도 못 부순 판은 순위표에 올리지 않는다.
  const onBoard = pendingEntry && run.right > 0 && qualifies(run.difficulty, pendingEntry);
  nameForm.hidden = true;
  nameOpen.hidden = !onBoard;
  if (onBoard) {
    nameInput.value = "원정대";
    commitScore();
  } else {
    pendingEntry = null;
    document.querySelector("#rank-badge").hidden = true;
    fillRankList(document.querySelector("#result-rank"), board[run.difficulty]);
    document.querySelector("#best-record").textContent = bestText(run.difficulty);
  }
  setRunControls(false);
  result.showModal();
  // 이름 입력칸에 바로 포커스를 주면 휴대폰 키보드가 튀어나와 결과를 가린다.
  document.querySelector("#again").focus();
}

function requestFrame() {
  if (frameId === null && pauseState === null) frameId = requestAnimationFrame(frame);
}

function frame(now) {
  frameId = null;
  if (!run || hiddenAt !== null || pauseState !== null || result.open) return;
  let finished = false;
  try {
    settle(now);
    // 답을 누른 시각(performance.now)이 이 프레임 시각보다 늦게 기록될 수 있으니
    // 그림 시각이 마지막 답보다 앞서지 않게 맞춘다.
    const live = elapsedAt(now);
    const elapsed = run.endedAt ?? (run.last ? Math.max(live, run.last.at) : live);
    const animationEnd = endedOnScreenAt === null ? 0 : Math.max(0, now - endedOnScreenAt);
    paintTime(elapsed);
    paintLanes(elapsed);
    RunnerArt.paint(track, run, elapsed + animationEnd, course.dataset.theme);
    if (run.last && elapsed + animationEnd - run.last.at > verdictLife) verdict.hidden = true;
    if (endedOnScreenAt !== null && animationEnd >= resultDelay) {
      finished = true;
      showResult();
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

function showPause(mode, count) {
  pauseLayer.hidden = false;
  pauseLayer.dataset.mode = mode;
  const counting = mode === "count";
  document.querySelector("#pause-heading").hidden = counting;
  document.querySelector("#pause-note").hidden = mode !== "confirm";
  const countEl = document.querySelector("#pause-count");
  countEl.hidden = !counting;
  if (counting) countEl.textContent = String(count);
  document.querySelector("#pause-actions").hidden = mode !== "menu";
  document.querySelector("#home-actions").hidden = mode !== "confirm";
  pauseButton.setAttribute("aria-pressed", "true");
  laneButtons.forEach(button => { button.disabled = true; });
}

function hidePause() {
  pauseLayer.hidden = true;
  pauseButton.setAttribute("aria-pressed", "false");
}

function pauseRun() {
  if (!run || run.outcome || result.open || intro.open) return;
  clearCountdown();
  if (hiddenAt === null) {
    hiddenAt = performance.now();
    pointer = null;
    if (frameId !== null) {
      cancelAnimationFrame(frameId);
      frameId = null;
    }
  }
  pauseState = "menu";
  showPause("menu");
}

function askHome() {
  // 원정이 막 끝나 결과 화면을 기다리는 중이면 일시정지 메뉴를 띄우지 않는다.
  if (run && run.outcome && !result.open && !intro.open) return;
  if (run && !intro.open && !result.open) {
    pauseRun();
    pauseState = "confirm";
    showPause("confirm");
    return;
  }
  if (result.open) commitScore();
  showPicker();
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

function begin() {
  commitScore();
  unlockAudio();
  playSound("begin");
  if (intro.open) intro.close();
  if (result.open) result.close();
  if (ranking.open) ranking.close();
  clearCountdown();
  pauseState = null;
  hidePause();
  persistSettings();
  run = RunnerRules.start(Math.random, currentDifficulty());
  combo = 0;
  brokeCombo = false;
  pendingEntry = null;
  savedThisRun = false;
  RunnerArt.setCombo(0);
  paintComboMeter();
  startedAt = performance.now();
  pausedMs = 0;
  hiddenAt = null;
  endedOnScreenAt = null;
  pointer = null;
  questionPanel.hidden = true;
  verdict.hidden = true;
  course.classList.remove("is-shaking");
  setRunControls(true);
  paintMembers();
  const stamp = run;
  galmuriBold.then(() => {
    if (run !== stamp) return;
    startedAt = performance.now();
    pausedMs = 0;
    hiddenAt = null;
    questionPanel.hidden = false;
    paintGate();
    paintTime(0);
    paintLanes(0);
    measureTrack();
    // 3, 2, 1을 센 뒤 달린다. 세는 동안에도 배경과 원정대가 보이게 한 장 그려 둔다.
    RunnerArt.paint(track, run, 0, course.dataset.theme);
    RunnerArt.ready.then(() => {
      if (run === stamp && pauseState === "count") RunnerArt.paint(track, run, 0, course.dataset.theme);
    });
    hiddenAt = performance.now();
    pauseState = "menu";
    startCountdown();
  });
}

function chooseLane(lane) {
  if (!run || run.outcome || hiddenAt !== null || pauseState !== null || result.open) return;
  const now = performance.now();
  settle(now);
  if (run.outcome) return;
  const elapsed = elapsedAt(now);
  if (!RunnerRules.canConfirm(run, elapsed)) return;
  if (run.destination !== lane) RunnerRules.move(run, lane, elapsed - LANE_COMMIT_MS);
  unlockAudio();
  paintResolved(RunnerRules.confirm(run, elapsed), now);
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
  RunnerArt.paint(track, run, run?.endedAt ?? (run ? elapsedAt(performance.now()) : 0), course.dataset.theme);
}

function returnToIntro() {
  commitScore();
  clearCountdown();
  pauseState = null;
  hidePause();
  result.close();
  run = null;
  combo = 0;
  brokeCombo = false;
  RunnerArt.setCombo(0);
  paintComboMeter();
  laneButtons.forEach(button => {
    button.disabled = true;
    button.removeAttribute("aria-pressed");
  });
  stages.forEach(item => item.classList.remove("is-past", "is-current"));
  stageCount.textContent = "1 / " + RunnerRules.MODES[currentDifficulty()].levels.length + " 단계";
  clock.textContent = formatTime(0);
  displayedTenths = -1;
  course.dataset.theme = "forest";
  course.classList.remove("is-shaking");
  questionPanel.hidden = true;
  verdict.hidden = true;
  setRunControls(false);
  paintMembers();
  measureTrack();
  intro.showModal();
  document.querySelector('[name="difficulty"]:checked').focus();
}

function abandonRun() {
  pendingEntry = null;
  savedThisRun = true;
  clearCountdown();
  pauseState = null;
  hidePause();
  run = null;
  combo = 0;
  RunnerArt.setCombo(0);
  paintComboMeter();
  laneButtons.forEach(button => {
    button.disabled = true;
    button.removeAttribute("aria-pressed");
  });
  stages.forEach(item => item.classList.remove("is-past", "is-current"));
  stageCount.textContent = "1 / " + RunnerRules.MODES[currentDifficulty()].levels.length + " 단계";
  clock.textContent = formatTime(0);
  displayedTenths = -1;
  course.dataset.theme = "forest";
  questionPanel.hidden = true;
  verdict.hidden = true;
  setRunControls(false);
  paintMembers();
  measureTrack();
  showPicker();
}

laneButtons.forEach((button, lane) => button.addEventListener("click", () => chooseLane(lane)));
document.querySelector("#begin").addEventListener("click", begin);
document.querySelector("#again").addEventListener("click", begin);
document.querySelector("#change-mode").addEventListener("click", returnToIntro);
pauseButton.addEventListener("click", pauseRun);
homeButton.addEventListener("click", askHome);
document.querySelector("#resume-run").addEventListener("click", startCountdown);
document.querySelector("#pause-home").addEventListener("click", askHome);
document.querySelector("#home-yes").addEventListener("click", abandonRun);
document.querySelector("#home-no").addEventListener("click", () => {
  pauseState = "menu";
  showPause("menu");
});
nameForm.addEventListener("submit", event => {
  event.preventDefault();
  commitScore();
});
nameOpen.addEventListener("click", () => {
  nameOpen.hidden = true;
  nameForm.hidden = false;
  nameInput.focus();
  nameInput.select();
});
document.querySelector("#open-ranking").addEventListener("click", () => {
  rankTab = currentDifficulty();
  paintRankTabs();
  ranking.showModal();
});
document.querySelector("#close-ranking").addEventListener("click", () => ranking.close());
document.querySelectorAll(".rank-tabs button").forEach(button => {
  button.addEventListener("click", () => {
    rankTab = button.dataset.board;
    paintRankTabs();
  });
});
soundToggles.forEach(control => control.addEventListener("click", () => {
  soundOn = !soundOn;
  paintSound();
  persistSettings();
  if (soundOn) {
    unlockAudio();
    playSound("select");
  } else if (audio?.state === "running") audio.suspend().catch(() => {});
}));
const DIFFICULTY_NOTES = {
  low: "작은 수 덧셈부터 천천히, 두 자리 + 한 자리까지 가요.",
  middle: "한 자리 수에서 두 자리 + 두 자리까지, 조금 빠르게 가요.",
  high: "합이 198까지 커지고, 가장 빠르게 달려요.",
};
function paintDifficultyNote() {
  document.querySelector("#difficulty-note").textContent = DIFFICULTY_NOTES[currentDifficulty()];
}
document.querySelectorAll('[name="difficulty"]').forEach(input => {
  input.addEventListener("change", () => {
    paintDifficultyNote();
    persistSettings();
    if (!run) stageCount.textContent = "1 / " + RunnerRules.MODES[input.value].levels.length + " 단계";
  });
});

[picker, intro, result, ranking].forEach(dialog => dialog.addEventListener("cancel", event => event.preventDefault()));
document.querySelector("#pick-runner").addEventListener("click", () => {
  picker.close();
  intro.showModal();
  document.querySelector("#begin").focus();
});
document.querySelector("#intro-home").addEventListener("click", showPicker);
document.addEventListener("keydown", event => {
  if (intro.open || result.open || ranking.open || pauseState !== null || event.repeat) return;
  if (event.key === "ArrowLeft" || event.key === "1") {
    event.preventDefault();
    chooseLane(0);
  } else if (event.key === "ArrowRight" || event.key === "2") {
    event.preventDefault();
    chooseLane(1);
  }
});

course.addEventListener("pointerdown", event => {
  const control = event.target.closest("button");
  if (!run || run.outcome || pauseState !== null || !event.isPrimary || event.button !== 0 || (control && !control.classList.contains("lane-touch"))) return;
  pointer = { id: event.pointerId, x: event.clientX, y: event.clientY };
  course.setPointerCapture(event.pointerId);
});
course.addEventListener("pointerup", event => {
  if (pointer?.id !== event.pointerId) return;
  const dx = event.clientX - pointer.x;
  const dy = event.clientY - pointer.y;
  pointer = null;
  if (pauseState !== null) return;
  if (Math.abs(dx) >= 22 && Math.abs(dx) > Math.abs(dy)) chooseLane(dx < 0 ? 0 : 1);
  else if (Math.hypot(dx, dy) < 14) {
    const area = course.getBoundingClientRect();
    chooseLane(event.clientX < area.left + area.width / 2 ? 0 : 1);
  }
});
course.addEventListener("pointercancel", () => { pointer = null; });
document.addEventListener("visibilitychange", () => {
  if (!run || result.open || intro.open) return;
  if (document.hidden) pauseRun();
});
course.addEventListener("animationend", event => {
  if (event.animationName === "screen-shake") course.classList.remove("is-shaking");
});

new ResizeObserver(measureTrack).observe(course);
loadBoard();
loadSettings();
paintMembers();
setRunControls(false);
const galmuriBold = document.fonts?.load
  ? document.fonts.load("700 48px Galmuri11").catch(() => {})
  : Promise.resolve();
RunnerArt.ready.then(() => {
  RunnerArt.intro(document.querySelector("#intro-party"));
  if (!run) measureTrack();
});
picker.showModal();
document.querySelector("#pick-runner").focus();
