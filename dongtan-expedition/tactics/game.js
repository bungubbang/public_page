"use strict";

(() => {
  const $ = selector => document.querySelector(selector);
  const canvas = $("#board");
  const scene = $("#scene");
  const stageHud = $("#stage-hud");
  const intro = $("#intro-dialog");
  const camera = { x: Pixel.view.width / 2, y: Pixel.view.height / 2, scale: 1, overview: false };
  let cameraDrag = null;
  let cameraAnim = 0;
  let armedCell = null;
  const pointers = new Map();
  let pinch = null;
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const directions = [[1, 0], [0, 1], [-1, 0], [0, -1]];
  const names = { move: "이동", attack: "공격", wait: "대기", ...Object.fromEntries(HEROES.map(({ skill }) => [skill.id, skill.name])) };
  const demoScenes = [
    { actor: "j", move: [4, 5], target: [4, 4] },
    { actor: "s", move: [3, 5], target: [2, 5], wounds: { y: 12 } },
    { actor: "y", move: [5, 6], target: [6, 6], bossPosition: [6, 6] },
    { actor: "j", move: [7, 9], target: [6, 8] },
    { actor: "s", move: [6, 9], target: [5, 9], wounds: { y: 12 } },
    { actor: "y", move: [8, 8], target: [7, 8] },
  ];
  const stageTabs = [...document.querySelectorAll("[data-stage]")];
  // 클리어한 스테이지는 이 기기에 저장해 두어, 다시 들어와도 이어서 할 수 있게 한다.
  const CLEARED_KEY = "dongtan-tactics-cleared";
  const cleared = new Set(loadCleared());
  const heroCards = new Map();
  let state;
  let selectedForButtons = null;
  let journeyStarted = false;

  function loadCleared() {
    try {
      const saved = JSON.parse(localStorage.getItem(CLEARED_KEY) || "[]");
      return Array.isArray(saved) ? saved.filter(index => Number.isInteger(index) && index >= 0 && index < STAGES.length) : [];
    } catch {
      return [];
    }
  }

  function saveCleared() {
    try {
      localStorage.setItem(CLEARED_KEY, JSON.stringify([...cleared].sort((a, b) => a - b)));
    } catch {
      // 저장이 막힌 브라우저에서는 이번 방문 동안만 기억한다.
    }
  }

  function nextStageIndex() {
    for (let index = 0; index < STAGES.length; index += 1) if (!cleared.has(index)) return index;
    return 0;
  }

  function distance(a, b) {
    return Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
  }

  function live(side) {
    return state.units.filter(unit => unit.hp > 0 && (!side || unit.side === side));
  }

  function occupant(cell) {
    return cell ? live().find(unit => unit.x === cell.x && unit.y === cell.y) : undefined;
  }

  function heroNeedsAction(unit) {
    return unit.hp > 0 && !unit.acted;
  }

  function initializeCards() {
    for (const profile of HEROES) {
      const button = document.createElement("button");
      button.className = "hero-card";
      button.type = "button";
      button.dataset.hero = profile.id;
      button.title = `공격 ${profile.attack} · 방어 ${profile.defense} · 이동 ${profile.move}칸 · 사거리 ${profile.range}칸`;
      button.innerHTML = `<span class="hero-status" aria-hidden="true"></span>
        <canvas class="portrait" width="96" height="96" aria-hidden="true"></canvas>
        <span class="hero-hp" aria-hidden="true"><span></span><span class="hp"></span></span>`;
      Pixel.portrait(button.querySelector("canvas"), profile.id);
      button.addEventListener("click", () => {
        if (!canPlay()) return;
        const unit = state.units.find(member => member.id === profile.id);
        select(unit);
      });
      $("#party").append(button);
      heroCards.set(profile.id, button);
    }
  }

  function startStage(index, demo = false) {
    if (!stageUnlocked(index)) return;
    if ($("#result-dialog").open) $("#result-dialog").close();
    const stage = STAGES[index];
    const rows = stage.map.map((row, y) => Array.from(row, (kind, x) =>
      Math.abs(x - y) <= 5 ? { x, y, kind, ...TERRAIN[kind] } : undefined));
    const cell = (x, y) => rows[y]?.[x];
    const units = HEROES.map((profile, i) => ({
      ...profile, x: stage.allies[i][0], y: stage.allies[i][1], maxHp: profile.hp,
      skillUses: profile.skill.uses, side: "ally", moved: false, attacked: false, skillUsed: false, acted: false,
    }));
    units.push(...stage.enemies.map(([kind, x, y, extra], i) => ({
      ...ENEMIES[kind], ...(extra || {}), id: `enemy-${i}`, side: "enemy", kind, x, y, maxHp: ENEMIES[kind].hp, flip: false,
    })));
    state = {
      index, stage, demo, cells: rows.flat().filter(Boolean), cell, units, round: 1, phase: "ally", theme: stage.theme,
      selected: units[0], mode: "move", cursor: null, fx: [], lit: new Set(),
      targets: new Set(), reach: [], path: [], danger: new Set(), omen: new Set(), bossFocus: null, event: stage.advice,
      motion: null, enemyStrike: null, busy: false, scripted: false, autoEnding: false, result: null, hintOverride: "",
    };
    selectedForButtons = null;
    scene.dataset.theme = stage.theme;
    if (!demo) GameAudio.setChapter(index);
    $("#stage-name").textContent = stageTitle(index);
    centerCamera(state.selected, false);
    update();
    return state;
  }

  function stageUnlocked(index) {
    return index === 0 || cleared.has(index - 1);
  }

  function stageTitle(index) {
    return STAGES[index]?.name || "스테이지" + (index + 1);
  }

  function openIntro(index = nextStageIndex()) {
    journeyStarted = false;
    startStage(index);
    const progress = $("#intro-progress");
    progress.hidden = cleared.size === 0;
    progress.textContent = cleared.size === STAGES.length
      ? "모든 스테이지를 클리어했어요. 메뉴에서 원하는 스테이지를 골라 다시 할 수 있어요."
      : `지난번에 이어서 ${stageTitle(index)}부터 시작해요.`;
    if (!intro.open) intro.showModal();
  }

  function canPlay() {
    return acceptsAction() && !state.scripted;
  }

  function acceptsAction() {
    return journeyStarted && state.phase === "ally" && !state.busy && !state.autoEnding && !state.result;
  }

  function neighbors(cell) {
    return directions.map(([x, y]) => state.cell(cell.x + x, cell.y + y)).filter(Boolean);
  }

  function walk(unit, budget = unit.move) {
    const start = state.cell(unit.x, unit.y);
    const routes = new Map([[start, { cost: 0, path: [start] }]]);
    const queue = [start];
    while (queue.length > 0) {
      const from = queue.shift();
      const route = routes.get(from);
      for (const to of neighbors(from)) {
        const total = route.cost + to.cost;
        if (total > budget || Math.abs(from.height - to.height) > 1 || occupant(to)) continue;
        if (routes.has(to) && routes.get(to).cost <= total) continue;
        routes.set(to, { cost: total, path: [...route.path, to] });
        queue.push(to);
      }
    }
    return routes;
  }

  function skillFor(unit, id) {
    return unit?.skill?.id === id ? unit.skill : undefined;
  }

  function canUse(unit, mode) {
    if (!unit || !heroNeedsAction(unit)) return false;
    if (mode === "move") return !unit.moved;
    if (mode === "attack") return !unit.attacked;
    if (mode === "wait") return true;
    const skill = skillFor(unit, mode);
    return Boolean(skill && !unit.skillUsed && unit.skillUses > 0);
  }

  function areaAround(cell) {
    return cell ? [cell, ...neighbors(cell)].filter(tile => Number.isFinite(tile.cost)) : [];
  }

  function needsHealing(cell) {
    const unit = occupant(cell);
    return unit?.side === "ally" && unit.hp < unit.maxHp;
  }

  function targetCells(unit, mode) {
    if (!canUse(unit, mode)) return new Set();
    const inRange = (side, range) => live(side).filter(target => distance(unit, target) <= range).map(target => state.cell(target.x, target.y));
    switch (mode) {
      case "move": return new Set([...walk(unit).keys()].filter(cell => distance(unit, cell) > 0));
      case "attack": return new Set(inRange("enemy", unit.range));
      case "powershot": return new Set(inRange("enemy", 3));
      case "heal": return new Set(inRange("ally", 3).filter(needsHealing));
      case "leap": return new Set(inRange("enemy", unit.skill.range));
      default: return new Set();
    }
  }

  function select(unit) {
    if (!unit || !heroNeedsAction(unit)) return;
    state.selected = unit;
    state.mode = canUse(unit, "move") ? "move" : null;
    state.cursor = null;
    armedCell = null;
    update();
    if (!state.demo) focusUnit(unit);
  }

  function setMode(mode) {
    if (!canPlay() || !canUse(state.selected, mode)) return;
    const unit = state.selected;
    armedCell = null;
    if (mode === "wait") {
      unit.acted = true;
      state.mode = null;
      state.cursor = null;
      state.event = `${unit.name} 대기.`;
      completeAllyAction();
      return;
    }
    state.mode = mode;
    state.cursor = null;
    update();
  }

  function updateCursor(cell, redrawTarget = true) {
    state.cursor = cell;
    state.path = state.mode === "move" && state.targets.has(cell)
      ? walk(state.selected).get(cell)?.path.slice(1) ?? []
      : [];
    if (!redrawTarget) return;
    const info = $("#target-info");
    if (!cell) { info.hidden = true; return; }
    const u = occupant(cell);
    info.hidden = false;
    info.textContent = !u ? cell.name : u.text ? `${u.hp}/${u.maxHp}` : `${u.name} · 체력 ${u.hp}/${u.maxHp}`;
  }

  function getHint() {
    if (state.hintOverride) return state.hintOverride;
    if (state.result) return state.result === "win" ? "스테이지를 클리어했습니다." : "원정대가 잠시 쉬어 갑니다.";
    if (state.phase === "enemy") return "적이 움직이고 있습니다.";
    if (state.autoEnding) return "아군 행동 완료 · 곧 적 턴이 시작됩니다.";
    // 아래 줄(전투 소식)에 같은 "이름 · 행동"이 나오므로 위 줄은 겹치지 않게 짧게 쓴다.
    if (state.busy) return state.mode === "move" ? "이동하는 중이에요." : "행동하는 중이에요.";
    const u = state.selected;
    if (!state.mode) {
      if (u.attacked) return `${u.name} · 스킬을 쓰거나 대기하세요.`;
      if (u.skillUsed) return `${u.name} · 기본 공격을 하거나 대기하세요.`;
      return `${u.name} · 기본 공격이나 스킬을 고르세요.`;
    }
    if (state.targets.size === 0) return state.mode === "heal" ? "범위 안에 다친 아군이 없어요." : "범위 안에 대상이 없어요.";
    const hint = {
      move: "파란 칸으로 이동 · 가까운 적 자동 공격",
      attack: `${u.basic} · ${u.range}칸 안의 적을 선택하세요.`,
      powershot: "별빛 화살 3칸 · 금빛 표식이 뜬 적을 고르세요.",
      heal: "이슬 치유 3칸 · 초록 십자가 뜬 아군을 고르세요.",
      leap: "도약 베기 1칸 · 보라색 표식이 뜬 적을 고르세요.",
    }[state.mode];
    return `${u.name} · ${hint}`;
  }

  function update() {
    if (state.phase === "ally") predictDanger();
    state.targets = acceptsAction() ? targetCells(state.selected, state.mode) : new Set();
    const castRange = { attack: state.selected.range, powershot: 3, heal: 3, leap: state.selected.skill.range }[state.mode];
    state.reach = castRange && acceptsAction()
      ? state.cells.filter(cell => Number.isFinite(cell.cost) && distance(state.selected, cell) <= castRange)
      : [];
    updateCursor(state.cursor);
    stageHud.dataset.phase = state.phase;
    $("#round-number").textContent = `턴 ${String(state.round).padStart(2, "0")}`;
    $("#phase").textContent = state.result ? (state.result === "win" ? "클리어" : "재도전") : state.phase === "ally" ? "아군 턴" : "적 턴";
    const objectiveCount = state.stage.objective === "lanterns" ? ` 등불 ${state.lit.size}/2 · 정령 ${live("enemy").length}마리`
      : state.stage.objective === "enemies" ? ` ${live("enemy").length}마리 남음` : "";
    $("#objective").textContent = state.stage.detail + objectiveCount;
    $("#hint").textContent = getHint();
    $("#event").textContent = state.event;
    for (const tab of stageTabs) {
      const index = Number(tab.dataset.stage);
      if (state.index === index) tab.setAttribute("aria-current", "step");
      else tab.removeAttribute("aria-current");
      const locked = !stageUnlocked(index);
      tab.disabled = locked;
      tab.title = locked ? "이전 스테이지를 클리어하면 열립니다." : stageTitle(index);
      tab.setAttribute("aria-label", stageTitle(index) + (locked ? " 잠김" : ""));
      tab.querySelector(".stage-state").textContent = locked ? "잠김" : cleared.has(index) ? "클리어" : state.index === index ? "진행" : "열림";
      tab.querySelector(".stage-label").textContent = stageTitle(index);
    }
    for (const unit of state.units.filter(u => u.side === "ally")) {
      const card = heroCards.get(unit.id);
      card.setAttribute("aria-pressed", String(unit === state.selected));
      card.disabled = !heroNeedsAction(unit) || !canPlay();
      const status = unit.hp <= 0 ? "down" : unit.acted ? "done" : "ready";
      const statusText = { down: "전투 불능", done: "턴 완료", ready: "행동 가능" }[status];
      card.dataset.status = status;
      card.querySelector(".hero-status").textContent = statusText;
      card.querySelector(".hero-hp span").style.width = `${unit.hp / unit.maxHp * 100}%`;
      card.querySelector(".hp").textContent = `${unit.hp}/${unit.maxHp}`;
      card.setAttribute("aria-label", `${unit.name} · HP ${unit.hp}/${unit.maxHp} · ${statusText}`);
    }
    const selected = state.selected;
    $("#unit-name").textContent = selected.name;
    $("#unit-role").textContent = selected.role;
    $("#unit-trait").textContent = selected.trait;
    $("#unit-reach").textContent = `이동 ${selected.move} · 사거리 ${selected.range} · 방어 ${selected.defense}`;
    $("#attack-range").textContent = `${selected.range}칸`;
    $("#attack-symbol").textContent = { j: "➶", s: "❧", y: "⚔" }[selected.id];
    $('[data-action="attack"]').title = `${selected.basic} · 사거리 ${selected.range}칸`;
    if (selected.id !== selectedForButtons) {
      selectedForButtons = selected.id;
      const icons = { powershot: "➶", heal: "✚", leap: "⚔" };
      const skill = selected.skill;
      $("#special-actions").innerHTML = `<button class="action special" type="button" data-action="${skill.id}">
          <span class="action-icon" aria-hidden="true">${icons[skill.id]}</span>
          <span>${skill.name}<small class="skill-count"></small></span></button>`;
    }
    for (const button of document.querySelectorAll("[data-action]")) {
      const mode = button.dataset.action;
      button.disabled = !canPlay() || !canUse(selected, mode);
      button.setAttribute("aria-pressed", String(mode === state.mode));
      const skill = skillFor(selected, mode);
      if (skill) {
        const unlimited = !Number.isFinite(skill.uses);
        const availability = unlimited ? "스테이지 사용 횟수 제한 없음" : `이번 스테이지에서 ${selected.skillUses}회 남음`;
        button.title = `${skill.text} · ${availability}`;
        button.dataset.empty = String(selected.skillUses === 0);
        button.querySelector(".skill-count").textContent = unlimited ? "∞" : `${selected.skillUses}/${skill.uses}`;
      }
    }
    $("#end-turn").disabled = !canPlay();
    $("#demo-move").disabled = state.busy || state.scripted || state.autoEnding;
    $("#demo-skill").disabled = state.busy || state.scripted || state.autoEnding;
  }

  function wait(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  function animTime(ms) {
    return reducedMotion.matches && !state.demo ? Math.min(120, ms) : ms;
  }

  function addFx(kind, cell, label = "", duration = 980, extra = {}) {
    if (!cell) return;
    state.fx.push({ kind, cell, label, start: performance.now(), duration: animTime(duration), ...extra });
  }

  async function moveUnit(unit, path, options = {}) {
    if (path.length < 2) return true;
    const current = state;
    const speed = options.jump ? 735 : options.demo ? 460 : 165;
    const duration = animTime(speed * (path.length - 1));
    const motion = { unit, path, range: options.range, jump: options.jump, aim: options.aim, start: performance.now(), duration };
    current.motion = motion;
    // 카메라가 먼저 도착하지 않고 캐릭터와 같은 속도로 따라가게 한다.
    if (!options.demo) focusCell(path[path.length - 1], options.jump ? 320 : duration);
    if (!options.jump) addFx("move", path[0], "", 510);
    GameAudio.play(options.jump ? "jump" : "step");
    if (!options.jump) {
      for (let i = 1; i < path.length - 1; i += 1) {
        setTimeout(() => {
          if (state === current && state.motion === motion) GameAudio.play("step");
        }, duration * i / (path.length - 1));
      }
    }
    if (options.strike) {
      const strikeTime = Math.round(duration * .64);
      await wait(strikeTime);
      if (state !== current) return false;
      options.strike();
      await wait(duration - strikeTime);
    } else {
      await wait(duration);
    }
    if (state !== current) return false;
    const last = path[path.length - 1];
    const dx = Pixel.point(last).x - Pixel.point(path[path.length - 2]).x;
    if (dx) unit.flip = dx < 0;
    unit.x = last.x;
    unit.y = last.y;
    current.motion = null;
    if (!options.jump) addFx("move", last, "", 520);
    return true;
  }

  function predictDanger() {
    const legacyBoss = state.stage.objective === "boss" && live("enemy").some(unit => unit.kind === "boss");
    if (legacyBoss) {
      const focused = live("ally").reduce((lowest, unit) => !lowest || unit.hp < lowest.hp ? unit : lowest, null);
      state.bossFocus = focused;
      state.danger = new Set(focused ? areaAround(state.cell(focused.x, focused.y)) : []);
      return;
    }
    state.bossFocus = null;
    const marks = specialMarks();
    state.danger = marks.harm;
    state.omen = marks.omen;
  }

  function aimDir(unit) {
    const ally = live("ally").reduce((best, other) => !best || distance(unit, other) < distance(unit, best) ? other : best, null);
    if (!ally) return [0, 1];
    const dx = ally.x - unit.x;
    const dy = ally.y - unit.y;
    if (Math.abs(dx) >= Math.abs(dy) && dx) return [Math.sign(dx), 0];
    if (dy) return [0, Math.sign(dy)];
    return [Math.sign(dx) || 0, 1];
  }

  function ray(origin, dx, dy, length) {
    const cells = [];
    for (let step = 1; step <= length; step += 1) {
      const tile = state.cell(origin.x + dx * step, origin.y + dy * step);
      if (!tile) break;
      cells.push(tile);
    }
    return cells;
  }

  function ringCells(unit, radius) {
    const cells = [];
    for (let dx = -radius; dx <= radius; dx += 1) {
      for (let dy = -radius; dy <= radius; dy += 1) {
        if (Math.abs(dx) + Math.abs(dy) !== radius) continue;
        const tile = state.cell(unit.x + dx, unit.y + dy);
        if (tile) cells.push(tile);
      }
    }
    return cells;
  }

  function chargePlan(unit) {
    const [dx, dy] = aimDir(unit);
    const start = state.cell(unit.x, unit.y);
    const path = [start];
    let hit = null;
    for (let step = 1; step <= unit.move; step += 1) {
      const next = state.cell(unit.x + dx * step, unit.y + dy * step);
      if (!next || !Number.isFinite(next.cost)) break;
      const prev = path[path.length - 1];
      if (Math.abs(prev.height - next.height) > 1) break;
      const blocking = occupant(next);
      if (blocking) {
        if (blocking.side === "ally") hit = blocking;
        break;
      }
      path.push(next);
    }
    return { path, hit };
  }

  function bestStep(unit, scoreFor) {
    if (!live("ally").length) return null;
    let best = null;
    for (const [dest, route] of walk(unit)) {
      const score = scoreFor(dest, route);
      if (!best || score > best.score) best = { dest, route, score };
    }
    return best;
  }

  function bronzePlan(unit) {
    const odd = state.round % 2 === 1;
    if (!odd) return { harm: ringCells(unit, 2), summon: null, name: "충격고리" };
    const [dx, dy] = aimDir(unit);
    const harm = ray(unit, dx, dy, unit.line || 3);
    const blocked = new Set(harm);
    const options = directions.map(([x, y]) => state.cell(unit.x + x, unit.y + y))
      .filter(tile => tile && Number.isFinite(tile.cost) && !occupant(tile));
    const summon = unit.summons < 2 ? options.find(tile => !blocked.has(tile)) || options[0] || null : null;
    return { harm, summon, name: "파열" };
  }

  function specialMarks() {
    const harm = [];
    const omen = [];
    for (const unit of live("enemy")) {
      if (unit.kind === "spine") {
        const [dx, dy] = aimDir(unit);
        harm.push(...ray(unit, dx, dy, unit.line || 4));
      } else if (unit.kind === "charger") {
        const plan = chargePlan(unit);
        harm.push(...plan.path.slice(1));
        if (plan.hit) harm.push(state.cell(plan.hit.x, plan.hit.y));
      } else if (unit.kind === "kite") {
        const step = bestStep(unit, dest => {
          const dists = live("ally").map(ally => distance(dest, ally));
          const minD = Math.min(...dists);
          const canShoot = live("ally").some(ally => {
            const gap = distance(dest, ally);
            return gap >= 3 && gap <= unit.range;
          });
          return (minD <= 2 ? -400 : 220) + (canShoot ? 90 : 0) + Math.min(minD, 7) * 8;
        });
        const pos = step?.dest || unit;
        const target = live("ally").filter(ally => distance(pos, ally) <= unit.range)
          .sort((a, b) => distance(pos, a) - distance(pos, b) || a.hp - b.hp)[0];
        if (target) harm.push(state.cell(target.x, target.y));
      } else if (unit.kind === "binder") {
        const step = bestStep(unit, dest => -Math.min(...live("ally").map(ally => distance(dest, ally))) * 10);
        const pos = step?.dest || unit;
        const target = live("ally").filter(ally => distance(pos, ally) <= unit.range)
          .sort((a, b) => distance(pos, a) - distance(pos, b) || a.hp - b.hp)[0];
        if (target) harm.push(state.cell(target.x, target.y));
      } else if (unit.kind === "ember" && unit.fuse) {
        harm.push(...areaAround(state.cell(unit.x, unit.y)));
      } else if (unit.kind === "lamp") {
        const step = bestStep(unit, dest => -Math.min(...live("ally").map(ally => distance(dest, ally))) * 10);
        const pos = step?.dest || unit;
        const target = live("ally").filter(ally => distance(pos, ally) <= 1)
          .sort((a, b) => a.hp - b.hp)[0];
        if (target) harm.push(state.cell(target.x, target.y));
      } else if (unit.kind === "bronze") {
        const plan = bronzePlan(unit);
        harm.push(...plan.harm);
        if (plan.summon) omen.push(plan.summon);
      }
    }
    return { harm: new Set(harm.filter(Boolean)), omen: new Set(omen.filter(Boolean)) };
  }

  function spawnEmber(cell) {
    const profile = ENEMIES.ember;
    state.units.push({
      ...profile, id: `ember-${state.units.length}`, side: "enemy", kind: "ember",
      x: cell.x, y: cell.y, hp: profile.hp, maxHp: profile.hp, fuse: false, flip: false,
    });
  }

  function riposte(attacker, target) {
    if (target.kind !== "lamp" || target.hp <= 0 || distance(attacker, target) > 1) return "";
    return ` · 되치기 ${damage(attacker, target.attack, "enemyHit")}`;
  }

  function activateLantern(unit) {
    const cell = state.cell(unit.x, unit.y);
    if (state.stage.objective !== "lanterns" || cell.kind !== "b" || state.lit.has(cell)) return false;
    state.lit.add(cell);
    addFx("light", cell, "", 980);
    state.event = `${unit.name}이(가) 등불을 밝혔어요. ${state.lit.size}/2`;
    GameAudio.play("lantern");
    return true;
  }

  function damage(target, power, type, multiplier = 1) {
    const amount = Math.max(1, power - target.defense) * multiplier;
    target.hp = Math.max(0, target.hp - amount);
    addFx(type, state.cell(target.x, target.y), String(amount), type === "leap" ? 1270 : 1000);
    return `${target.name} 피해 ${amount}`;
  }

  function restoreHealth(cell, limit, kind) {
    const unit = occupant(cell);
    const amount = Math.min(limit, unit.maxHp - unit.hp);
    unit.hp += amount;
    addFx(kind, cell, `+${amount}`, 1200);
    return `${unit.name} +${amount}`;
  }

  async function performAttack(unit, mode, from, cell, options) {
    const current = state;
    const target = occupant(cell);
    const power = unit.attack;
    const dx = Pixel.point(cell).x - Pixel.point(from).x;
    if (dx) unit.flip = dx < 0;
    if (mode === "leap") {
      let outcome;
      const strike = () => {
        outcome = damage(target, power, "leap", unit.skill.damageMultiplier) + riposte(unit, target);
        current.event = `${unit.name} · ${names.leap} · ${outcome}`;
        GameAudio.play("leap");
        update();
      };
      return await moveUnit(unit, [from, from], { ...options, jump: true, aim: cell, strike }) ? outcome : null;
    }
    const effect = mode === "attack" ? unit.effect : mode;
    if (["arrow", "powershot", "seed"].includes(effect)) {
      const duration = mode === "powershot" ? 525 : options.demo ? 385 : 245;
      addFx("projectile", cell, "", duration, { from, effect });
      GameAudio.play(effect);
      await wait(animTime(duration));
      if (state !== current) return null;
    }
    GameAudio.play(effect === "sword" ? "sword" : "impact");
    return damage(target, power + (mode === "powershot" ? 4 : 0), effect) + riposte(unit, target);
  }

  function nearestAttackTarget(unit) {
    return [...targetCells(unit, "attack")].sort((a, b) =>
      distance(unit, a) - distance(unit, b) || occupant(a).hp - occupant(b).hp)[0];
  }

  async function execute(mode, cell, options = {}) {
    const unit = state.selected;
    const current = state;
    if (!canUse(unit, mode) || !targetCells(unit, mode).has(cell)) return false;
    const range = current.targets;
    current.busy = true;
    current.cursor = null;
    const name = mode === "attack" ? unit.basic : names[mode];
    current.event = `${unit.name} · ${name}`;
    current.mode = mode;
    update();
    let pauseForEffect = mode !== "move";
    if (mode === "move") {
      const route = walk(unit).get(cell);
      if (!await moveUnit(unit, route.path, { ...options, range })) return false;
      unit.moved = true;
      current.event = `${unit.name} 이동 완료 · 이동력 ${route.cost} 사용`;
      const litLantern = activateLantern(unit);
      if (litLantern && finishIfNeeded()) return true;
      const target = nearestAttackTarget(unit);
      if (target) {
        // 이동과 카메라가 멈춘 뒤 잠깐 쉬었다가 자동 공격해서, 피해 숫자가 화면이 멈춘 다음에 보이게 한다.
        await wait(animTime(180));
        if (state !== current) return false;
        const lanternMessage = litLantern ? current.event + " · " : "";
        current.mode = "attack";
        current.event = `${unit.name} · 자동 ${unit.basic}`;
        update();
        const outcome = await performAttack(unit, "attack", cell, target, options);
        if (state !== current) return false;
        pauseForEffect = true;
        unit.attacked = true;
        current.event = `${lanternMessage}${unit.name} 자동 ${unit.basic} · ${outcome}`;
      }
    } else {
      const skill = skillFor(unit, mode);
      if (skill && Number.isFinite(unit.skillUses)) {
        unit.skillUses -= 1;
        update();
      }
      const from = state.cell(unit.x, unit.y);
      let outcome;
      if (mode === "heal") {
        GameAudio.play("heal");
        if (from !== cell) {
          const duration = 280;
          addFx("projectile", cell, "", duration, { from, effect: "heal" });
          await wait(animTime(duration));
          if (state !== current) return false;
        }
        outcome = restoreHealth(cell, 10, mode);
      } else {
        outcome = await performAttack(unit, mode, from, cell, options);
      }
      if (state !== current) return false;
      if (mode === "attack") unit.attacked = true;
      else unit.skillUsed = true;
      current.event = `${unit.name} · ${name} · ${outcome}`;
      activateLantern(unit);
    }
    unit.acted = unit.attacked && (unit.skillUsed || unit.skillUses === 0);
    current.mode = null;
    current.busy = pauseForEffect;
    update();
    if (pauseForEffect) {
      await wait(animTime(300));
      if (state !== current) return false;
    }
    if (!finishIfNeeded()) {
      current.busy = false;
      if (unit.acted) completeAllyAction();
      else update();
    }
    return true;
  }

  function completeAllyAction() {
    if (!state.scripted) {
      const next = live("ally").find(heroNeedsAction);
      if (next) {
        state.selected = next;
        state.mode = canUse(next, "move") ? "move" : null;
      } else {
        queueEnemyTurn(animTime(420));
      }
    }
    update();
  }

  function queueEnemyTurn(delay) {
    const current = state;
    current.autoEnding = true;
    void wait(delay).then(() => {
      if (state === current) void endTurn();
    });
  }

  function skipRemainingActions() {
    if (!canPlay()) return;
    for (const unit of live("ally")) unit.acted = true;
    state.mode = null;
    state.cursor = null;
    queueEnemyTurn(0);
    update();
  }

  function chooseCell(cell) {
    if (!canPlay() || !cell) return;
    if (state.mode && state.targets.has(cell)) {
      if (armedCell && armedCell.x === cell.x && armedCell.y === cell.y) {
        armedCell = null;
        void execute(state.mode, cell);
      } else {
        armedCell = cell;
        updateCursor(cell);
        state.event = `${names[state.mode] ?? "행동"} · 한 번 더 누르면 확정`;
        $("#event").textContent = state.event;
      }
      return;
    }
    armedCell = null;
    const member = occupant(cell);
    if (member?.side === "ally") select(member);
    else {
      updateCursor(cell);
      if (member) {
        state.event = member.text ? `${member.name} · ${member.text}` : `${member.name} · 체력 ${member.hp}/${member.maxHp} · 방어 ${member.defense}`;
        $("#event").textContent = state.event;
      }
    }
  }

  function finishIfNeeded() {
    if (state.result) return true;
    const enemies = live("enemy");
    const litBoth = state.stage.objective === "lanterns" && state.lit.size === 2;
    const bossKind = state.stage.bossKind || "boss";
    const bossDefeated = state.stage.objective === "boss" && !enemies.some(unit => unit.kind === bossKind);
    const won = enemies.length === 0 || litBoth || bossDefeated;
    if (!won && live("ally").length) return false;
    state.result = won ? "win" : "loss";
    state.busy = false;
    state.autoEnding = false;
    state.mode = null;
    state.cursor = null;
    state.hintOverride = "";
    if (won && !state.demo) {
      cleared.add(state.index);
      saveCleared();
    }
    $("#result-label").textContent = won ? `${state.index + 1}번째 스테이지 클리어` : "다시 도전";
    $("#result-title").textContent = won ? stageTitle(state.index) + " 클리어" : "용기를 모을 시간";
    $("#result-description").textContent = won
      ? (!litBoth && state.stage.victoryByDefeat) || state.stage.victory
      : "세 친구가 전장에서 물러났어요. 이 스테이지를 다시 시작할 수 있어요.";
    $("#result-action").textContent = won && state.index < STAGES.length - 1 ? `${stageTitle(state.index + 1)}로 →` : won ? "원정 다시 시작" : "스테이지 다시 시작";
    $("#result-dialog").showModal();
    GameAudio.play(won ? "clear" : "loss");
    update();
    return true;
  }

  async function strikeAlly(unit, ally) {
    const current = state;
    const from = state.cell(unit.x, unit.y);
    const target = state.cell(ally.x, ally.y);
    const ranged = unit.range > 1;
    const duration = animTime(ranged ? 755 : 620);
    const windup = Math.round(duration * (ranged ? .33 : .55));
    const flight = ranged ? Math.round(duration * .36) : 0;
    unit.flip = Pixel.point(target).x < Pixel.point(from).x;
    current.enemyStrike = { unit, from, target, kind: ranged ? "ranged" : "melee", start: performance.now(), duration };
    current.event = `${unit.name} 공격 준비 · ${ally.name}`;
    if (!ranged) GameAudio.play("enemyWindup");
    update();
    await wait(windup);
    if (state !== current) return;
    if (ranged) {
      addFx("projectile", target, "", flight, { from, effect: "enemyBolt" });
      GameAudio.play(unit.kind === "drop" ? "seed" : "arrow");
      await wait(flight);
      if (state !== current) return;
    }
    current.event = `${unit.name} 공격 · ${damage(ally, unit.attack, "enemyHit")}`;
    GameAudio.play("enemy");
    update();
    await wait(duration - windup - flight);
    if (state === current) current.enemyStrike = null;
  }

  async function moveAlong(unit, route) {
    if (!route || route.path.length < 2) return true;
    return moveUnit(unit, route.path);
  }

  async function spineTurn(unit) {
    const current = state;
    const [dx, dy] = aimDir(unit);
    const line = ray(unit, dx, dy, unit.line || 4);
    state.danger = new Set(line);
    state.event = `${unit.name} · 관통 준비`;
    update();
    await wait(animTime(280));
    if (state !== current) return;
    const hits = [];
    for (const tile of line) {
      const ally = occupant(tile);
      if (ally?.side === "ally") hits.push(damage(ally, unit.attack, "cleave"));
      else addFx("cleave", tile);
    }
    state.danger.clear();
    state.event = `${unit.name} · 관통${hits.length ? " · " + hits.join(" · ") : ""}`;
    GameAudio.play("arrow");
    update();
    await wait(animTime(320));
  }

  async function chargerTurn(unit) {
    const current = state;
    const plan = chargePlan(unit);
    state.event = `${unit.name} 돌진`;
    update();
    if (!await moveAlong(unit, plan)) return;
    if (state !== current) return;
    if (plan.hit?.hp > 0) await strikeAlly(unit, plan.hit);
  }

  async function kiteTurn(unit) {
    const current = state;
    const step = bestStep(unit, dest => {
      const dists = live("ally").map(ally => distance(dest, ally));
      const minD = Math.min(...dists);
      const canShoot = live("ally").some(ally => {
        const gap = distance(dest, ally);
        return gap >= 3 && gap <= unit.range;
      });
      return (minD <= 2 ? -400 : 220) + (canShoot ? 90 : 0) + Math.min(minD, 7) * 8 - 0;
    });
    if (step && !await moveAlong(unit, step.route)) return;
    if (state !== current) return;
    const target = live("ally").filter(ally => distance(unit, ally) <= unit.range)
      .sort((a, b) => distance(unit, a) - distance(unit, b) || a.hp - b.hp)[0];
    if (target) await strikeAlly(unit, target);
  }

  async function binderTurn(unit) {
    const current = state;
    const step = bestStep(unit, dest => -Math.min(...live("ally").map(ally => distance(dest, ally))) * 10);
    if (step && !await moveAlong(unit, step.route)) return;
    if (state !== current) return;
    const target = live("ally").filter(ally => distance(unit, ally) <= unit.range)
      .sort((a, b) => distance(unit, a) - distance(unit, b) || a.hp - b.hp)[0];
    if (!target) return;
    target.bound = true;
    const hit = damage(target, unit.attack, "bind");
    state.event = `${unit.name} · 올가미 · ${hit}`;
    GameAudio.play("enemy");
    update();
    await wait(animTime(280));
  }

  async function emberTurn(unit) {
    const current = state;
    if (unit.fuse) {
      const tiles = areaAround(state.cell(unit.x, unit.y));
      state.event = `${unit.name} 폭발`;
      GameAudio.play("boss");
      const hits = [];
      for (const tile of tiles) {
        const ally = occupant(tile);
        if (ally?.side === "ally") hits.push(damage(ally, unit.attack, "cleave"));
        else addFx("cleave", tile);
      }
      unit.hp = 0;
      state.danger.clear();
      state.event = `${unit.name} 폭발${hits.length ? " · " + hits.join(" · ") : ""}`;
      update();
      await wait(animTime(360));
      return;
    }
    if (live("ally").some(ally => distance(unit, ally) <= 2)) {
      unit.fuse = true;
      state.event = `${unit.name}이 달아올라요. 다음 턴에 터져요.`;
      update();
      await wait(animTime(220));
      return;
    }
    const step = bestStep(unit, dest => -Math.min(...live("ally").map(ally => distance(dest, ally))) * 10);
    if (step) await moveAlong(unit, step.route);
    if (state === current) update();
  }

  async function lampTurn(unit) {
    const current = state;
    const step = bestStep(unit, dest => -Math.min(...live("ally").map(ally => distance(dest, ally))) * 10);
    if (step && !await moveAlong(unit, step.route)) return;
    if (state !== current) return;
    const target = live("ally").filter(ally => distance(unit, ally) <= 1)
      .sort((a, b) => a.hp - b.hp)[0];
    if (target) await strikeAlly(unit, target);
  }

  async function bronzeTurn(unit) {
    const current = state;
    const plan = bronzePlan(unit);
    state.danger = new Set(plan.harm);
    state.omen = new Set(plan.summon ? [plan.summon] : []);
    state.enemyStrike = {
      unit, from: state.cell(unit.x, unit.y), target: plan.harm[0] || state.cell(unit.x, unit.y),
      kind: "bronze", start: performance.now(), duration: animTime(520),
    };
    state.event = `${unit.name} · ${plan.name} 준비`;
    GameAudio.play("enemyWindup");
    update();
    await wait(animTime(520));
    if (state !== current) return;
    state.enemyStrike = null;
    if (plan.summon && !occupant(plan.summon) && unit.summons < 2) {
      spawnEmber(plan.summon);
      unit.summons += 1;
      addFx("light", plan.summon, "", 700);
      GameAudio.play("lantern");
    }
    GameAudio.play("boss");
    const hits = [];
    for (const tile of plan.harm) {
      const ally = occupant(tile);
      if (ally?.side === "ally") hits.push(damage(ally, unit.attack, "cleave"));
      else addFx("cleave", tile);
    }
    state.danger.clear();
    state.omen.clear();
    state.event = `${unit.name} · ${plan.name}${hits.length ? " · " + hits.join(" · ") : ""}`;
    update();
    await wait(animTime(420));
  }

  async function enemyAction(unit) {
    focusUnit(unit);
    const current = state;
    if (unit.hp <= 0) return;
    if (unit.kind === "spine") return spineTurn(unit);
    if (unit.kind === "charger") return chargerTurn(unit);
    if (unit.kind === "kite") return kiteTurn(unit);
    if (unit.kind === "binder") return binderTurn(unit);
    if (unit.kind === "ember") return emberTurn(unit);
    if (unit.kind === "lamp") return lampTurn(unit);
    if (unit.kind === "bronze") return bronzeTurn(unit);
    if (unit.kind === "boss") {
      predictDanger();
      const focused = current.bossFocus;
      if (!focused) return;
      const duration = animTime(520);
      current.enemyStrike = {
        unit, from: state.cell(unit.x, unit.y), target: state.cell(focused.x, focused.y), kind: "boss",
        start: performance.now(), duration,
      };
      current.event = `${unit.name} · ${focused.name} 주변에 그림자 파동 준비`;
      GameAudio.play("enemyWindup");
      update();
      await wait(duration);
      if (state !== current) return;
      current.enemyStrike = null;
      GameAudio.play("boss");
      const hits = [];
      for (const tile of state.danger) {
        const target = occupant(tile);
        if (target?.side === "ally") hits.push(damage(target, unit.attack, "boss"));
        else addFx("boss", tile);
      }
      state.event = `${unit.name} · 그림자 파동 · ${hits.join(" · ")}`;
      state.danger.clear();
      state.bossFocus = null;
      update();
      await wait(animTime(520));
      return;
    }
    const allies = live("ally");
    const detection = unit.range > 1 ? 6 : 5;
    if (!unit.engaged && allies.every(ally => distance(unit, ally) > detection)) return;
    unit.engaged = true;
    const range = unit.range;
    const routes = walk(unit);
    let best = null;
    for (const [destination, route] of routes) {
      for (const ally of allies) {
        const d = distance(destination, ally);
        const score = d <= range ? ally.hp / 7 + route.cost * .8
          : 100 + d * 8 + route.cost;
        if (!best || score < best.score) best = { score, route, ally, canHit: d <= range };
      }
    }
    if (!best) return;
    state.event = `${unit.name} 행동 중`;
    update();
    if (!await moveUnit(unit, best.route.path)) return;
    if (state !== current) return;
    if (best.canHit) await strikeAlly(unit, best.ally);
  }

  async function endTurn() {
    if (!state.autoEnding || state.phase !== "ally" || state.result) return;
    const current = state;
    current.autoEnding = false;
    current.phase = "enemy";
    current.cursor = null;
    current.mode = null;
    current.hintOverride = "";
    current.busy = true;
    current.event = "정령들의 움직임을 살펴보세요.";
    update();
    await wait(animTime(280));
    if (state !== current) return;
    for (const unit of live("enemy")) {
      await enemyAction(unit);
      if (state !== current || finishIfNeeded()) return;
    }
    current.round += 1;
    current.phase = "ally";
    current.busy = false;
    for (const unit of live("ally")) {
      unit.acted = false;
      unit.moved = false;
      unit.attacked = false;
      unit.skillUsed = false;
      unit.snared = false;
      if (unit.bound) {
        unit.moved = true;
        unit.bound = false;
        unit.snared = true;
      }
    }
    current.selected = live("ally")[0];
    current.mode = current.selected.moved ? null : "move";
    const tied = live("ally").filter(unit => unit.snared).map(unit => unit.name);
    current.event = tied.length ? `${tied.join("·")}은 묶여 이동할 수 없어요.` : "새 라운드 · 아군이 다시 움직일 수 있어요.";
    update();
  }

  async function demo(kind) {
    const config = demoScenes[state.index];
    if (!config) return;
    const previous = state;
    const previousCamera = { ...camera };
    const current = startStage(state.index, true);
    select(current.units.find(unit => unit.id === config.actor));
    if (kind === "skill") {
      for (const [id, amount] of Object.entries(config.wounds ?? {})) {
        current.units.find(unit => unit.id === id).hp -= amount;
      }
      if (config.bossPosition) {
        const [x, y] = config.bossPosition;
        const boss = live("enemy").find(unit => unit.kind === (current.stage.bossKind || "boss"));
        if (boss) Object.assign(boss, { x, y });
      }
    }
    const unit = current.selected;
    const skill = unit.skill.id;
    const moveTarget = current.cell(...config.move);
    const skillTarget = current.cell(...config.target);
    const label = kind === "move" ? "이동 시연" : "스킬 시연";
    current.scripted = true;
    current.hintOverride = `${label} · ${unit.name}${kind === "skill" ? " · " + names[skill] : ""}`;
    current.mode = "move";
    current.cursor = moveTarget;
    current.event = "이동 가능한 칸과 이동 경로";
    update();
    await wait(740);
    if (state !== current || !await execute("move", moveTarget, { demo: true })) return;
    if (kind === "skill") {
      if (state !== current) return;
      current.mode = skill;
      current.cursor = skillTarget;
      current.event = `${names[skill]} · 시전 위치 확인`;
      update();
      await wait(530);
      if (state !== current || !await execute(skill, skillTarget, { demo: true })) return;
    }
    if (state !== current) return;
    await wait(1100);
    if (state !== current) return;
    state = previous;
    Object.assign(camera, previousCamera);
    fitBoard();
    state.event = "시연 완료 · 원래 전장으로 돌아왔어요.";
    update();
  }

  function fromEvent(event) {
    const rect = canvas.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width * Pixel.view.width;
    const y = (event.clientY - rect.top) / rect.height * Pixel.view.height;
    const characters = live().filter(unit => {
      const p = Pixel.point(state.cell(unit.x, unit.y));
      const giant = unit.kind === "boss" || unit.kind === "bronze";
      const size = giant ? 34 : 20;
      const height = giant ? 69 : unit.side === "ally" ? 60 : 24;
      return Math.abs(p.x - x) < size && y < p.y - 7 && y > p.y - height;
    }).sort((a, b) => b.x + b.y - a.x - a.y);
    const cell = Pixel.project(state.cells, x, y);
    if (cell && state.targets.has(cell)) return cell;
    const unit = characters.find(actor => state.targets.has(state.cell(actor.x, actor.y))) ?? characters[0];
    return unit ? state.cell(unit.x, unit.y) : cell;
  }

  scene.addEventListener("pointerdown", event => {
    if (event.button !== 0) return;
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointers.size === 2) {
      const pts = [...pointers.values()];
      pinch = { dist: Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) || 1, scale: camera.scale };
      cameraDrag = null;
      stopGlide();
      scene.setPointerCapture(event.pointerId);
      return;
    }
    if (!event.isPrimary) return;
    if (event.target === canvas && event.pointerType === "mouse") canvas.focus({ preventScroll: true });
    cameraDrag = { id: event.pointerId, x: event.clientX, y: event.clientY, originX: camera.x, originY: camera.y, moved: false, stage: state };
    scene.setPointerCapture(event.pointerId);
  });
  scene.addEventListener("pointermove", event => {
    if (pointers.has(event.pointerId)) {
      const point = pointers.get(event.pointerId);
      point.x = event.clientX;
      point.y = event.clientY;
    }
    if (pinch && pointers.size >= 2) {
      const pts = [...pointers.values()];
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) || 1;
      const fit = boardFit();
      const max = boardZoom() * 1.35;
      camera.scale = Math.max(fit, Math.min(max, pinch.scale * dist / pinch.dist));
      camera.overview = camera.scale <= fit * 1.04;
      paintCameraScale();
      return;
    }
    if (cameraDrag?.id === event.pointerId) {
      const dx = event.clientX - cameraDrag.x;
      const dy = event.clientY - cameraDrag.y;
      if (!cameraDrag.moved && Math.hypot(dx, dy) < 6) return;
      if (!cameraDrag.moved) stopGlide();
      if (!cameraDrag.moved && !state.busy) updateCursor(null);
      cameraDrag.moved = true;
      scene.dataset.panning = "true";
      camera.x = cameraDrag.originX - dx / camera.scale;
      camera.y = cameraDrag.originY - dy / camera.scale;
      placeCamera();
    } else if (!cameraDrag && event.pointerType === "mouse" && event.target === canvas && canPlay()) {
      const cell = fromEvent(event);
      updateCursor(cell);
      canvas.style.cursor = cell && (state.targets.has(cell) || occupant(cell)) ? "pointer" : "grab";
    }
  });
  function endCameraDrag(event) {
    const pinching = pinch && pointers.size >= 2;
    pointers.delete(event.pointerId);
    if (pointers.size < 2) pinch = null;
    if (pinching) {
      cameraDrag = null;
      return;
    }
    if (cameraDrag?.id !== event.pointerId) return;
    const drag = cameraDrag;
    cameraDrag = null;
    scene.dataset.panning = "false";
    if (event.type === "pointerup" && !drag.moved && drag.stage === state) chooseCell(fromEvent(event));
  }
  for (const event of ["pointerup", "pointercancel", "lostpointercapture"]) scene.addEventListener(event, endCameraDrag);
  scene.addEventListener("pointerleave", () => { if (!cameraDrag && canPlay()) updateCursor(null); });
  canvas.addEventListener("keydown", event => {
    const offsets = { ArrowRight: [1, 0], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowUp: [0, -1] };
    if (offsets[event.key]) {
      event.preventDefault();
      if (!canPlay()) return;
      const [x, y] = offsets[event.key];
      const cell = state.cursor ?? state.cell(state.selected.x, state.selected.y);
      const next = state.cell(cell.x + x, cell.y + y) ?? cell;
      keepCellInView(next);
      updateCursor(next);
    } else if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      chooseCell(state.cursor ?? state.cell(state.selected.x, state.selected.y));
    }
  });
  document.addEventListener("keydown", event => {
    if (event.ctrlKey || event.metaKey || event.altKey || event.repeat || document.querySelector("dialog[open]") || !canPlay()) return;
    const key = event.key.toLowerCase();
    const actions = { m: "move", a: "attack", q: state.selected.skill.id, w: "wait" };
    if (key === "escape") {
      state.mode = null;
      state.cursor = null;
      update();
    } else if (key === "t") {
      event.preventDefault();
      skipRemainingActions();
    } else if (actions[key]) {
      event.preventDefault();
      setMode(actions[key]);
    }
  });
  $(".skills").addEventListener("click", event => {
    const button = event.target.closest("[data-action]");
    if (button) setMode(button.dataset.action);
  });
  for (const tab of stageTabs) tab.addEventListener("click", () => {
    const i = Number(tab.dataset.stage);
    if (journeyStarted && stageUnlocked(i) && state.index !== i) startStage(i);
  });
  intro.addEventListener("cancel", event => event.preventDefault());
  $("#start-journey").addEventListener("click", () => {
    journeyStarted = true;
    intro.close();
    update();
    GameAudio.begin()?.then(() => GameAudio.play("start"));
  });
  $("#restart").addEventListener("click", () => startStage(state.index));
  $("#camera-focus").addEventListener("click", () => centerCamera(state.selected, false));
  $("#camera-fit").addEventListener("click", () => centerCamera(state.selected, !camera.overview));
  $("#end-turn").addEventListener("click", skipRemainingActions);
  $("#demo-move").addEventListener("click", () => void demo("move"));
  $("#demo-skill").addEventListener("click", () => void demo("skill"));
  $("#help").addEventListener("click", () => $("#help-dialog").showModal());
  $("#close-help").addEventListener("click", () => $("#help-dialog").close());
  $("#result-close").addEventListener("click", () => $("#result-dialog").close());
  $("#result-action").addEventListener("click", () => {
    if (state.result !== "win") startStage(state.index);
    else if (state.index + 1 < STAGES.length) startStage(state.index + 1);
    else openIntro(0);
  });
  // 전투 중에 게임 선택으로 나가면 지금 전투가 사라진다는 것을 먼저 묻는다.
  // 브라우저 확인 창은 앱 안 브라우저에서 막히기도 해서 화면 안 대화상자로 묻는다.
  const leaveDialog = $("#leave-dialog");
  let leaveTo = null;
  for (const link of document.querySelectorAll(".menu-panel a[href='../index.html']")) {
    link.addEventListener("click", event => {
      const inBattle = journeyStarted && state && !state.result && !state.demo
        && (state.round > 1 || state.units.some(unit => unit.side === "ally" && (unit.moved || unit.acted || unit.attacked || unit.skillUsed)));
      if (!inBattle) return;
      event.preventDefault();
      leaveTo = link.href;
      gameMenu.open = false;
      leaveDialog.showModal();
    });
  }
  $("#leave-yes").addEventListener("click", () => { if (leaveTo) window.location.href = leaveTo; });
  $("#leave-no").addEventListener("click", () => leaveDialog.close());
  const gameMenu = $("#game-menu");
  gameMenu.addEventListener("click", event => {
    if (event.target.closest("button")) gameMenu.open = false;
  });
  document.addEventListener("pointerdown", event => {
    if (gameMenu.open && !gameMenu.contains(event.target)) gameMenu.open = false;
  });
  for (const [id, key, label] of [["sound", "effects", "효과음"], ["music", "music", "배경음악"]]) {
    $("#" + id).addEventListener("click", event => {
      const on = GameAudio.toggle(key);
      event.currentTarget.setAttribute("aria-pressed", String(on));
      event.currentTarget.textContent = `${label} ${on ? "끄기" : "켜기"}`;
      if (on) void GameAudio.begin();
    });
  }

  initializeCards();
  openIntro();
  function stopGlide() {
    if (cameraAnim) cancelAnimationFrame(cameraAnim);
    cameraAnim = 0;
  }

  function glideTo(point, length = 320) {
    stopGlide();
    const fromX = camera.x;
    const fromY = camera.y;
    const start = performance.now();
    const duration = reducedMotion.matches ? 0 : Math.max(240, length);
    const step = (now) => {
      const t = duration === 0 ? 1 : Math.min(1, (now - start) / duration);
      const ease = t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
      camera.x = fromX + (point.x - fromX) * ease;
      camera.y = fromY + (point.y - fromY) * ease;
      placeCamera();
      if (t < 1) cameraAnim = requestAnimationFrame(step);
    };
    cameraAnim = requestAnimationFrame(step);
  }

  function focusUnit(unit) {
    if (!unit || state?.demo) return;
    const cell = state.cell(unit.x, unit.y);
    if (cell) focusCell(cell);
  }

  function focusCell(cell, duration) {
    if (!cell || state?.demo) return;
    const zoomIn = camera.overview;
    camera.overview = false;
    if (zoomIn) fitBoard();
    glideTo(Pixel.point(cell), duration);
  }

  function boardFit() {
    return Math.min(scene.clientWidth / Pixel.view.width, scene.clientHeight / Pixel.view.height);
  }

  function boardZoom() {
    const width = scene.clientWidth;
    const height = scene.clientHeight;
    const fit = boardFit();
    return Math.max(fit * 1.30, Math.min(width / Pixel.view.width * 1.75, height / Pixel.view.height * 1.07));
  }

  function paintCameraScale() {
    const scale = camera.scale;
    canvas.style.width = `${Pixel.view.width * scale}px`;
    canvas.style.height = `${Pixel.view.height * scale}px`;
    const control = $("#camera-fit");
    control.setAttribute("aria-pressed", String(camera.overview));
    const label = camera.overview ? "확대" : "전체";
    control.setAttribute("aria-label", `전장 ${label} 보기`);
    $("#camera-fit-label").textContent = label;
    placeCamera();
  }

  function placeCamera() {
    const w = scene.clientWidth;
    const h = scene.clientHeight;
    const halfX = Math.min(Pixel.view.width / 2, w / (2 * camera.scale));
    const halfY = Math.min(Pixel.view.height / 2, h / (2 * camera.scale));
    camera.x = Math.max(halfX, Math.min(Pixel.view.width - halfX, camera.x));
    camera.y = Math.max(halfY, Math.min(Pixel.view.height - halfY, camera.y));
    canvas.style.transform = `translate3d(${w / 2 - camera.x * camera.scale}px, ${h / 2 - camera.y * camera.scale}px, 0)`;
  }

  function centerCamera(unit, overview) {
    camera.overview = overview;
    const subject = overview ? { x: Pixel.view.width / 2, y: Pixel.view.height / 2 } : Pixel.point(state.cell(unit.x, unit.y));
    camera.x = subject.x;
    camera.y = subject.y;
    fitBoard();
  }

  function keepCellInView(cell) {
    const target = Pixel.point(cell);
    const dx = Math.abs(target.x - camera.x) * camera.scale;
    const dy = Math.abs(target.y - camera.y) * camera.scale;
    if (dx > scene.clientWidth / 2 - 32) camera.x = target.x;
    if (dy > scene.clientHeight / 2 - 44) camera.y = target.y;
    placeCamera();
  }

  function fitBoard() {
    const width = scene.clientWidth;
    const height = scene.clientHeight;
    const fit = boardFit();
    if (fit <= 0) return;
    const scale = camera.overview ? fit : boardZoom();
    camera.scale = scale;
    canvas.style.width = `${Pixel.view.width * scale}px`;
    canvas.style.height = `${Pixel.view.height * scale}px`;
    const control = $("#camera-fit");
    control.setAttribute("aria-pressed", String(camera.overview));
    const label = camera.overview ? "확대" : "전체";
    control.setAttribute("aria-label", `전장 ${label} 보기`);
    $("#camera-fit-label").textContent = label;
    const density = Math.max(2, Math.min(4, Math.ceil(scale * devicePixelRatio)));
    if (canvas.width !== Pixel.view.width * density || canvas.height !== Pixel.view.height * density) {
      canvas.width = Pixel.view.width * density;
      canvas.height = Pixel.view.height * density;
    }
    placeCamera();
  }
  fitBoard();
  new ResizeObserver(fitBoard).observe(scene);
  function draw(now) {
    state.fx = state.fx.filter(fx => now - fx.start <= fx.duration);
    Pixel.paint(canvas, state, now);
    requestAnimationFrame(draw);
  }
  requestAnimationFrame(draw);
})();
