"use strict";

const HEROES = [
  {
    id: "j", name: "다민", role: "궁수", hp: 28, attack: 6, defense: 2, move: 3, range: 3, basic: "활 쏘기", effect: "arrow",
    trait: "3칸 거리에서 다가오는 적을 견제해요.",
    skill: { id: "powershot", name: "별빛 화살", uses: 3, text: "3칸 안의 적 한 명에게 공격력 +4" },
  },
  {
    id: "s", name: "소민", role: "힐러", hp: 26, attack: 4, defense: 1, move: 4, range: 2, basic: "씨앗탄", effect: "seed",
    trait: "기동력이 높고 다친 아군을 살려요.",
    skill: { id: "heal", name: "이슬 치유", uses: Infinity, text: "3칸 안의 아군 한 명을 최대 10 회복" },
  },
  {
    id: "y", name: "윤재", role: "검사", hp: 34, attack: 7, defense: 3, move: 3, range: 1, basic: "검 휘두르기", effect: "sword",
    trait: "방어력이 높고 적의 옆으로 뛰어들어요.",
    skill: { id: "leap", name: "도약 베기", uses: 3, range: 1, damageMultiplier: 4, text: "상하좌우 1칸의 적에게 도약 · 일반 정령에게 피해 24" },
  },
];

const ENEMIES = {
  moss: { name: "이끼 정령", hp: 13, attack: 5, defense: 1, move: 2, range: 1 },
  pine: { name: "솔방울 정령", hp: 14, attack: 6, defense: 1, move: 2, range: 2 },
  reed: { name: "갈대 정령", hp: 15, attack: 6, defense: 1, move: 3, range: 1 },
  drop: { name: "물방울 정령", hp: 13, attack: 5, defense: 1, move: 2, range: 3 },
  shade: { name: "그늘 정령", hp: 15, attack: 6, defense: 1, move: 3, range: 1 },
  sentinel: { name: "등불 도깨비", hp: 18, attack: 7, defense: 2, move: 2, range: 1 },
  boss: { name: "그림자 수문장", hp: 72, attack: 10, defense: 2, move: 0, range: 0 },
};

const STAGES = [
  {
    name: "솔바람 숲", theme: "forest", detail: "숲 정령을 모두 물리치세요.",
    advice: "윤재가 길을 열면 다민이 뒤에서 활로 지원해요.",
    objective: "enemies", victory: "숲의 정령들이 길을 열어 주었어요. 다음 등불은 달빛 여울에 있어요.",
    map: [
      ".11t..11.t..",
      ".1........1.",
      ".....r.11...",
      "t..r........",
      ".r....t..1..",
      ".....1......",
      "t..11...r.t.",
      "......1.....",
      "..t.....t...",
      "....r..1....",
      "......t..1..",
      "........1...",
    ],
    allies: [[2, 5], [1, 6], [4, 6]],
    enemies: [["moss", 4, 4], ["pine", 7, 3], ["moss", 7, 6], ["pine", 6, 1], ["sentinel", 9, 8]],
  },
  {
    name: "달빛 여울", theme: "river", detail: "등불 두 개를 밝히거나 정령을 모두 물리치세요.",
    advice: "물에는 들어갈 수 없어요. 두 나무다리 중 하나를 골라 건너세요.",
    objective: "lanterns", victory: "여울의 등불 두 개가 밝혀졌어요. 마지막 등불이 있는 사당으로 갈 수 있어요.",
    victoryByDefeat: "여울의 정령을 모두 물리쳐 사당으로 가는 길이 열렸어요.",
    map: [
      "..1~~~~.....",
      "...~~~~.1...",
      "..ss~~~...r.",
      "....===.b...",
      ".r..~~~.....",
      "b...~ss..1..",
      "....===.....",
      "..1.~~~.1...",
      "....~~~.....",
      "....~~~.....",
      "....~~~.....",
      "....~~~.....",
    ],
    allies: [[1, 6], [3, 7], [2, 5]],
    enemies: [["reed", 4, 3], ["drop", 7, 2], ["reed", 8, 6], ["drop", 8, 4], ["sentinel", 7, 5], ["reed", 9, 7]],
  },
  {
    name: "별등 사당", theme: "shrine", detail: "그림자 수문장을 물리치세요.",
    advice: "수문장은 HP가 가장 낮은 아군 주변을 노려요. 다른 아군을 떨어뜨리세요.",
    objective: "boss", victory: "세 친구가 마지막 별등불을 밝혔어요. 산 아래 마을에도 다시 별빛이 닿았어요.",
    map: [
      "1.p111p...1.",
      ".11111111...",
      "..11..11....",
      "............",
      ".p..r....p..",
      "............",
      "1..11..11.1.",
      "...11.......",
      "..p.....p...",
      "......1.1...",
      ".......p....",
      "........1...",
    ],
    allies: [[2, 6], [1, 6], [3, 6]],
    enemies: [["shade", 6, 3], ["shade", 4, 3], ["shade", 7, 6], ["sentinel", 8, 4], ["shade", 9, 5], ["sentinel", 6, 1], ["boss", 7, 3]],
  },
];

const TERRAIN = {
  ".": { name: "평지", height: 0, cost: 1 },
  "1": { name: "높은 땅", height: 1, cost: 1 },
  t: { name: "소나무", height: 0, cost: Infinity },
  r: { name: "바위", height: 0, cost: Infinity },
  "~": { name: "깊은 물 · 이동 불가", height: -1, cost: Infinity },
  s: { name: "여울 물 · 이동 불가", height: -1, cost: Infinity },
  "=": { name: "나무다리", height: 0, cost: 1 },
  b: { name: "등불", height: 0, cost: 1 },
  p: { name: "석등", height: 0, cost: Infinity },
};
