"use strict";

const Pixel = (() => {
  const VIEW = Object.freeze({ width: 500, height: 530 });
  const W = 32;
  const H = 18;
  const HEIGHT = 15;
  const ORIGIN = { x: 250, y: 67 };
  const HERO_HEIGHT = 62;
  const JUMP_HEIGHT = 54;
  const floors = new WeakMap();
  const palettes = {
    forest: { tops: ["#768f48", "#81934d", "#74884b", "#8a9a51"], light: "#a8b77a", dark: "#4c633b", left: "#5a4732", right: "#3b332d", shade: "#233d2b" },
    river: { tops: ["#728476", "#788d7b", "#809184", "#6c837b"], light: "#a8b6a3", dark: "#526a65", left: "#575b53", right: "#3d4b4b", shade: "#324852" },
    shrine: { tops: ["#8b808c", "#968994", "#9e8f98", "#8c8290"], light: "#c4afb1", dark: "#655c71", left: "#655460", right: "#453c51", shade: "#3e304b" },
  };

  const heroArt = {
    j: { file: "damin", crop: [43, 2, 152, 317], neck: 92, footOffset: 3 },
    s: { file: "somin", crop: [35, 3, 172, 312], neck: 111, footOffset: 4 },
    y: { file: "yunjae", crop: [31, 5, 143, 311], neck: 103, footOffset: -5.5 },
  };

  function poly(ctx, points, fill, border, thickness = 1) {
    ctx.beginPath();
    ctx.moveTo(...points[0]);
    for (const point of points.slice(1)) ctx.lineTo(...point);
    ctx.closePath();
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (border) { ctx.strokeStyle = border; ctx.lineWidth = thickness; ctx.stroke(); }
  }

  function rect(ctx, x, y, w, h, fill) {
    ctx.fillStyle = fill;
    ctx.fillRect(Math.round(x), Math.round(y), w, h);
  }

  function noise(x, y, n) {
    const bits = Math.imul(x + 11, 374761393) ^ Math.imul(y + 29, 668265263) ^ Math.imul(n + 101, 1274126177);
    return ((Math.imul(bits ^ (bits >>> 13), 1274126177) ^ bits) >>> 0) / 4294967296;
  }

  function point(cell) {
    return { x: ORIGIN.x + (cell.x - cell.y) * W, y: ORIGIN.y + (cell.x + cell.y) * H - cell.height * HEIGHT };
  }

  function diamond(x, y, w = W, h = H) {
    return [[x, y - h], [x + w, y], [x, y + h], [x - w, y]];
  }

  function project(cells, x, y) {
    const sorted = [...cells].sort((a, b) => b.x + b.y - a.x - a.y || b.y - a.y);
    return sorted.find(cell => {
      const p = point(cell);
      return Math.abs(x - p.x) / W + Math.abs(y - p.y) / H <= 1;
    });
  }

  function surface(ctx, cell, theme, time, lookup) {
    const p = point(cell);
    const { x, y } = p;
    const shade = palettes[theme];
    const land = cell.kind !== "~" && cell.kind !== "s";
    function edge(dx, dy, right) {
      const next = lookup(cell.x + dx, cell.y + dy);
      const drop = next ? Math.max(0, (cell.height - next.height) * HEIGHT) : cell.height * HEIGHT + 22;
      if (!drop) return;
      const side = right ? W : -W;
      const face = [[x, y + H], [x + side, y], [x + side, y + drop], [x, y + H + drop]];
      poly(ctx, face, right ? shade.right : shade.left, "#2d292b");
      ctx.save();
      poly(ctx, face); ctx.clip();
      for (let n = 0; n < 48; n += 1) {
        const px = x + side * noise(cell.x, cell.y, n);
        const py = y + (drop + H) * noise(cell.y, n, cell.x);
        rect(ctx, px, py, n % 4 + 1, n % 2 + 1, n % 3 ? "#171d2c34" : "#dec0a436");
      }
      for (let row = 6; row < drop; row += 6) {
        poly(ctx, [[x, y + H + row], [x + side, y + row], [x + side, y + row + 1], [x, y + H + row + 1]], "#201b2944");
      }
      ctx.restore();
    }
    edge(0, 1, false);
    edge(1, 0, true);
    const dirt = theme === "forest" && (cell.x === 3 || (cell.y === 3 && cell.x < 4) || (cell.y === 5 && cell.x > 3 && cell.x < 7));
    const ground = land ? (cell.kind === "=" ? "#9c7653" : dirt ? "#b09055" : shade.tops[Math.floor(noise(cell.x, cell.y, 0) * 4)]) : cell.kind === "s" ? "#457f91" : "#23556d";
    poly(ctx, diamond(x, y), ground, land ? "#333d3249" : "#5387966b", 0.8);
    ctx.save();
    poly(ctx, diamond(x, y, W - 0.5, H - 0.5)); ctx.clip();
    for (let n = 0; n < (land ? 105 : 16); n += 1) {
      const px = x - W + noise(cell.x, cell.y, n + 49) * 2 * W;
      const py = y - H + noise(cell.y, cell.x, n + 113) * 2 * H;
      ctx.globalAlpha = n % 3 === 0 ? .32 : .54;
      const drift = land ? 0 : (Math.floor(time / 360 + n) % 4);
      rect(ctx, px + drift, py, land ? n % 3 + 1 : n % 7 + 3, 1, n % 2 ? shade.light : land ? shade.dark : "#9cd9d7");
    }
    ctx.globalAlpha = 1;
    if (cell.kind === "=" || theme === "shrine" && land) {
      const count = cell.kind === "=" ? 7 : 3;
      for (let i = 1; i < count; i += 1) {
        const py = y - H + 2 * H * i / count;
        poly(ctx, [[x, py], [x + W, py + H], [x + W, py + H + 1], [x, py + 1]], "#332d3a54");
        if (theme === "shrine") {
          poly(ctx, [[x - W, py - H], [x, py], [x, py + 1], [x - W, py - H + 1]], "#332d3a47");
        }
      }
    }
    if (theme === "forest" && land && !dirt && noise(cell.x, cell.y, 4) > .24) {
      for (let n = 0; n < 7; n += 1) {
        const px = x + noise(cell.x, cell.y, n + 20) * 38 - 19;
        const py = y + noise(cell.y, cell.x, n + 32) * 17 - 5;
        rect(ctx, px, py - 3, 1, 4, "#4c7041");
        rect(ctx, px + 2, py - 1, 1, 2, "#aeb879");
      }
    }
    ctx.restore();
  }

  function star(ctx, x, y, r, color, white = false) {
    poly(ctx, [[x, y - r], [x + r / 3, y - r / 3], [x + r, y], [x + r / 3, y + r / 3], [x, y + r], [x - r / 3, y + r / 3], [x - r, y], [x - r / 3, y - r / 3]], color);
    if (white) rect(ctx, x - 1, y - 1, 2, 2, "#fff9d4");
  }

  function lantern(ctx, x, y, lit, time, stone = false) {
    poly(ctx, diamond(x, y + 1, stone ? 12 : 10, 4), "#111f2866");
    const frame = stone ? "#594959" : "#754b39";
    const light = lit ? "#ffc76d" : "#a17a57";
    if (lit) {
      ctx.save();
      const glow = ctx.createRadialGradient(x, y - 17, 2, x, y - 17, 25);
      glow.addColorStop(0, "#ffce737a"); glow.addColorStop(1, "#ffce7300");
      ctx.fillStyle = glow; ctx.fillRect(x - 25, y - 42, 50, 50); ctx.restore();
    }
    rect(ctx, x - 5, y - 3, 10, 4, frame);
    rect(ctx, x - 2, y - 14, 4, 11, frame);
    rect(ctx, x - 7, y - 25, 14, 13, frame);
    rect(ctx, x - 5, y - 23, 10, 9, light);
    rect(ctx, x - 1, y - 24, 2, 11, frame);
    poly(ctx, [[x - 11, y - 24], [x - 7, y - 28], [x - 3, y - 28], [x - 2, y - 31], [x + 2, y - 31], [x + 3, y - 28], [x + 7, y - 28], [x + 11, y - 24]], stone ? "#998096" : "#a26e4f", frame);
    if (lit) {
      star(ctx, x + 8, y - 29 - (Math.floor(time / 130) % 5), 3, "#ffd478", true);
    }
  }

  function prop(ctx, cell, time, lit) {
    const { x, y } = point(cell);
    if (cell.kind === "t") {
      poly(ctx, diamond(x + 3, y, 19, 6), "#2a382b78");
      poly(ctx, [[x - 7, y], [x - 4, y - 23], [x + 5, y - 24], [x + 5, y - 3], [x + 10, y], [x + 2, y + 1], [x, y - 2]], "#765236", "#442f2b");
      rect(ctx, x - 3, y - 16, 2, 13, "#b2864e");
      const branches = [[-3, 21, 22, 9], [5, 29, 18, 8], [-5, 35, 16, 8], [1, 43, 12, 7], [-3, 49, 7, 5]];
      for (const [dx, dy, w, h] of branches) {
        const tx = x + dx, ty = y - dy;
        poly(ctx, [[tx - w, ty + 2], [tx - w + 3, ty - 2], [tx - w / 2, ty - 3], [tx - 4, ty - h], [tx + 6, ty - h], [tx + w / 2, ty - 3], [tx + w - 3, ty - 2], [tx + w, ty + 2], [tx + w - 6, ty + 4], [tx - w + 4, ty + 5]], "#35553e", "#263d36");
        for (let i = 0; i < w; i += 1) {
          const px = tx + (noise(cell.x, dy, i) - .5) * w * 1.7;
          const py = ty + (noise(cell.y, dy, i) - .5) * h;
          rect(ctx, px, py, 2 + i % 4, 1, ["#617745", "#819451", "#365f44"][i % 3]);
        }
      }
    } else if (cell.kind === "r") {
      poly(ctx, diamond(x + 2, y + 1, 15, 6), "#273b3666");
      poly(ctx, [[x - 13, y - 2], [x - 10, y - 9], [x - 4, y - 14], [x + 6, y - 13], [x + 11, y - 8], [x + 13, y - 2], [x + 5, y + 2], [x - 6, y + 2]], "#65726b", "#3f4d45");
      poly(ctx, [[x - 12, y - 4], [x - 4, y - 14], [x + 6, y - 13], [x + 4, y - 7], [x - 7, y - 5]], "#9aa393");
      poly(ctx, [[x + 6, y - 12], [x + 13, y - 2], [x + 5, y + 2], [x + 4, y - 7]], "#535c5c");
    } else if (cell.kind === "b" || cell.kind === "p") {
      lantern(ctx, x, y, cell.kind === "b" ? lit : true, time, cell.kind === "p");
    }
  }

  const portraitCanvases = new Map();

  function loadHeroArt() {
    // 다음 스테이지 배경을 미리 받아 둔다.
    for (const name of ["river", "shrine"]) {
      const image = new Image();
      image.src = "../assets/" + name + ".webp";
    }
    for (const [id, art] of Object.entries(heroArt)) {
      const face = new Image();
      face.addEventListener("load", () => {
        art.face = face;
        const canvas = portraitCanvases.get(id);
        if (canvas) portrait(canvas, id);
      });
      face.src = "../assets/portrait-" + art.file + ".png";

      const body = new Image();
      body.addEventListener("load", () => {
        art.body = body;
        const poster = document.querySelector(`[data-intro-hero="${id}"]`);
        if (!poster) return;
        const ctx = poster.getContext("2d");
        const scale = (poster.height - 12) / HERO_HEIGHT;
        ctx.setTransform(scale, 0, 0, scale, poster.width / 2, poster.height - 5);
        ctx.imageSmoothingEnabled = false;
        drawHeroSprite(ctx, art);
        poster.dataset.loaded = "true";
      });
      body.src = "../assets/sprite-" + art.file + ".png";
    }
  }

  function portrait(canvas, id) {
    portraitCanvases.set(id, canvas);
    const face = heroArt[id].face;
    if (!face) return;
    const ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(face, 0, 0, canvas.width, canvas.height);
  }

  function drawHeroSprite(ctx, art) {
    const [left, top, width, height] = art.crop;
    const headHeight = art.neck - top;
    const half = HERO_HEIGHT / 2;
    const wide = width * half / headHeight;
    const x = -wide / 2 + art.footOffset;
    ctx.drawImage(art.body, left, top, width, headHeight, x, 1 - HERO_HEIGHT, wide, half);
    ctx.drawImage(art.body, left, art.neck, width, height - headHeight, x, 1 - half, wide, half);
  }

  function paintHero(ctx, unit, step) {
    const art = heroArt[unit.id];
    if (!art.body) {
      if (art.face) ctx.drawImage(art.face, -18, -37, 36, 38);
      return;
    }
    const sway = step && step < 4 ? [-.02, .045, -.025][step - 1] : step === 4 ? .16 : 0;
    ctx.rotate(sway);
    if (step === 2) ctx.scale(.97, 1.04);
    drawHeroSprite(ctx, art);
  }

  loadHeroArt();

  function bulky(kind) {
    return kind === "boss" || kind === "bronze";
  }

  function drawNovel(ctx, unit, time) {
    const kind = unit.kind;
    if (kind === "spine") {
      poly(ctx, [[0, -8], [7, -12], [5, -6], [12, -4], [5, -1], [8, 2], [0, 1], [-8, 2], [-5, -1], [-12, -4], [-5, -6], [-7, -12]], "#c45a3a", "#5c241c", 1.6);
      poly(ctx, [[0, -7], [4, -5], [3, -1], [0, 0], [-3, -1], [-4, -5]], "#e7a15a", "#6a2e2a");
      rect(ctx, -2, -6, 2, 2, "#fff0c8"); rect(ctx, 1, -6, 2, 2, "#fff0c8");
      return;
    }
    if (kind === "charger") {
      poly(ctx, [[-16, -2], [-14, -8], [-4, -10], [6, -9], [14, -6], [16, -1], [8, 2], [-10, 2]], "#a86840", "#4a2c1c", 1.6);
      poly(ctx, [[8, -8], [16, -12], [18, -7], [12, -5]], "#f0d7a4", "#6a3a22");
      rect(ctx, 8, -7, 2, 2, "#2a1a14");
      rect(ctx, -8, 0, 3, 3, "#4a2c1c"); rect(ctx, -2, 0, 3, 3, "#4a2c1c"); rect(ctx, 6, 0, 3, 3, "#4a2c1c");
      return;
    }
    if (kind === "kite") {
      poly(ctx, [[-2, 1], [-3, -22], [0, -28], [3, -22], [2, 1]], "#3d7d8a", "#1c3344", 1.4);
      poly(ctx, [[-8, -16], [-2, -20], [-1, -8], [-7, -6]], "#8fd0c8", "#245868");
      rect(ctx, -1, -24, 2, 2, "#f3ffe8");
      return;
    }
    if (kind === "binder") {
      poly(ctx, [[-8, -2], [-10, -10], [-4, -16], [2, -14], [6, -8], [2, -4], [-2, -8], [-4, -6], [0, -12], [4, -10], [2, 1], [-6, 1]], "#5d8a48", "#243828", 1.5);
      poly(ctx, [[-2, -18], [0, -22], [4, -18], [1, -14]], "#d6e38a", "#3e5c30");
      return;
    }
    if (kind === "ember") {
      const flick = Math.floor(time / 140) % 2;
      poly(ctx, [[0, -16 - flick], [5, -8], [3, -2], [0, 1], [-3, -2], [-5, -8]], "#e25a28", "#6a2418", 1.4);
      poly(ctx, [[0, -12], [2, -7], [0, -3], [-2, -7]], "#fff1c4");
      return;
    }
    if (kind === "lamp") {
      rect(ctx, -5, -22, 10, 22, "#7d8794");
      rect(ctx, -7, -26, 14, 6, "#d7c7a2");
      rect(ctx, -6, -4, 12, 4, "#3e4658");
      rect(ctx, -2, -16, 4, 6, unit.hp < unit.maxHp ? "#ffb15a" : "#ffe9a8");
      return;
    }
    if (kind === "bronze") {
      rect(ctx, -16, -28, 32, 28, "#8d6234");
      rect(ctx, -18, -32, 8, 8, "#4a3424");
      rect(ctx, 10, -32, 8, 8, "#4a3424");
      rect(ctx, -16, -16, 4, 4, "#ffb15a");
      rect(ctx, 12, -16, 4, 4, "#7fd0c8");
      rect(ctx, -8, -24, 16, 14, "#e0a15a");
      rect(ctx, -5, -20, 4, 3, "#2a2118");
      rect(ctx, 1, -20, 4, 3, "#2a2118");
      rect(ctx, -3, -12, 6, 2, "#4a3424");
      rect(ctx, -20, -8, 40, 8, "#6a4a2c");
    }
  }

  function foe(ctx, unit, x, y, time, step, pose) {
    const breathe = step ? (step === 2 ? .055 : -.035) : Math.sin(time / 545 + unit.x) * .018;
    const paint = {
      moss: ["#3b6151", "#719e66", "#abc684", "#edda8d"],
      pine: ["#624439", "#a87451", "#d2995e", "#f7e59d"],
      reed: ["#40595a", "#769086", "#abc2a1", "#f7e3a6"],
      drop: ["#31506a", "#527c9d", "#79c2d0", "#d2f6db"],
      shade: ["#473a59", "#795d8a", "#a27bad", "#fbd5ac"],
      sentinel: ["#4b3c2e", "#b1774e", "#edab60", "#fff4bd"],
      boss: ["#3c374d", "#5d506f", "#b192a9", "#ffe2ad"],
    }[unit.kind] || ["#000", "#888", "#ccc", "#fff"];
    const [dark, mid, bright, glow] = paint;
    const boss = unit.kind === "boss";
    const scale = boss ? 1.65 : unit.kind === "bronze" ? 1.45 : unit.kind === "ember" ? 0.9 : 1;
    ctx.save();
    ctx.translate(Math.round(x), Math.round(y));
    ctx.scale(scale * ((pose.sx ?? 1) - breathe), scale * ((pose.sy ?? 1) + breathe));
    if (pose.lean) ctx.rotate(pose.lean);
    if (boss) {
      poly(ctx, [[-22, -2], [-20, -12], [-11, -20], [-10, -30], [-16, -34], [-18, -42], [-9, -35], [0, -38], [9, -35], [18, -42], [16, -34], [10, -30], [11, -20], [20, -12], [22, -2], [13, 1], [-13, 1]], dark, "#241f32", 1.5);
      poly(ctx, [[-19, -3], [-17, -12], [-10, -17], [-4, -15], [0, -9], [4, -15], [10, -17], [17, -12], [19, -3], [8, -1], [-8, -1]], mid, "#332739");
      poly(ctx, [[-12, -26], [-10, -32], [-6, -35], [6, -35], [10, -32], [12, -26], [7, -21], [6, -17], [0, -15], [-6, -17], [-7, -21]], bright, "#32283a");
      poly(ctx, [[-16, -27], [-20, -30], [-23, -34], [-18, -35], [-12, -32], [-10, -28]], bright, dark);
      poly(ctx, [[16, -27], [20, -30], [23, -34], [18, -35], [12, -32], [10, -28]], bright, dark);
      rect(ctx, -8, -27, 6, 3, "#50324a"); rect(ctx, 2, -27, 6, 3, "#50324a");
      rect(ctx, -7, -26, 4, 1, glow); rect(ctx, 3, -26, 4, 1, glow);
      star(ctx, 0, -9, 5, "#e4b979", true);
    } else if (["spine", "charger", "kite", "binder", "ember", "lamp", "bronze"].includes(unit.kind)) {
      drawNovel(ctx, unit, time);
    } else {
      poly(ctx, [[-13, -3], [-12, -11], [-8, -14], [-7, -20], [-2, -20], [1, -17], [5, -21], [10, -19], [10, -14], [14, -8], [13, -3], [8, 1], [-8, 1]], mid, dark, 2);
      poly(ctx, [[-10, -10], [-7, -16], [4, -16], [9, -13], [10, -9], [6, -5], [-6, -5]], bright);
      if (["pine", "moss", "reed", "sentinel"].includes(unit.kind)) {
        poly(ctx, [[-6, -16], [-9, -22], [-5, -25], [-1, -22], [0, -17], [4, -23], [10, -23], [8, -18], [4, -15]], bright, dark);
      }
      rect(ctx, -6, -11, 3, 3, dark); rect(ctx, 4, -11, 3, 3, dark);
      rect(ctx, -5, -11, 1, 1, glow); rect(ctx, 5, -11, 1, 1, glow);
      rect(ctx, -1, -6, 4, 1, dark);
      rect(ctx, -9, -1, 4, 2, dark); rect(ctx, 6, -1, 4, 2, dark);
      if (unit.kind === "sentinel") star(ctx, 0, -2, 4, glow, true);
    }
    ctx.restore();
  }

  function animatedStrike(unit, state, time) {
    const strike = state.enemyStrike;
    if (strike?.unit !== unit) return null;
    const from = point(strike.from);
    const t = Math.max(0, Math.min(1, (time - strike.start) / strike.duration));
    const target = strike.target ? point(strike.target) : from;
    const dx = target.x - from.x;
    const dy = target.y - from.y;
    const direction = Math.sign(dx) || 1;
    const charge = Math.sin(t * Math.PI);
    if (strike.kind === "boss") return { ...from, sx: 1 + charge * .09, sy: 1 + charge * .08 };
    if (strike.kind === "bronze") return { ...from, sx: 1 + charge * .05, sy: 1 + charge * .14 };
    if (strike.kind === "ranged") {
      const recoil = t > .32 ? Math.max(0, 1 - (t - .32) / .42) : 0;
      return { ...from, x: from.x - direction * 10 * recoil,
        sx: 1 + .13 * charge, sy: 1 - .14 * charge + .28 * recoil, lean: direction * -.18 * recoil };
    }
    const advance = t < .23 ? 0 : t < .55 ? (t - .23) / .32 : (1 - t) / .45;
    const pull = t < .23 ? Math.sin(t * Math.PI / .23) * 6 : 0;
    return { x: from.x + dx * advance * .72 - direction * pull,
      y: from.y + dy * advance * .72,
      sx: 1 + .20 * advance, sy: 1 - pull / 27 + .16 * advance, lean: direction * .18 * advance };
  }

  function unitPoint(unit, state, time) {
    const m = state.motion?.unit === unit ? state.motion : null;
    if (!m) {
      const position = animatedStrike(unit, state, time) ?? point(state.cell(unit.x, unit.y));
      return { ...position, step: 0, flip: unit.flip };
    }
    const progress = Math.max(0, Math.min(.9999, (time - m.start) / m.duration));
    const position = progress * (m.path.length - 1);
    const index = Math.floor(position);
    const t = position - index;
    const from = point(m.path[index]), to = point(m.path[index + 1]);
    const fromCell = m.path[index], toCell = m.path[index + 1];
    const hop = m.jump ? Math.sin(t * Math.PI) * JUMP_HEIGHT : 0;
    const aim = m.aim ? point(m.aim) : from;
    const reach = m.aim ? Math.sin(t * Math.PI) * .82 : 0;
    const x = from.x + (to.x - from.x) * t + (aim.x - from.x) * reach;
    const shadowY = from.y + (to.y - from.y) * t + (aim.y - from.y) * reach;
    return {
      x,
      y: shadowY - hop,
      shadowY,
      depth: (fromCell.x + fromCell.y) * (1 - t) + (toCell.x + toCell.y) * t,
      step: m.jump ? 4 : (Math.floor((time - m.start) / 74) % 3) + 1,
      flip: from.x === to.x ? unit.flip : to.x < from.x,
    };
  }

  function groundShadow(ctx, unit, position) {
    const y = position.shadowY ?? position.y;
    const width = bulky(unit.kind) ? 24 : unit.side === "ally" ? 12 : 13;
    const airborne = Math.max(0, y - position.y);
    ctx.save();
    ctx.globalAlpha = .62 - Math.min(.37, airborne / 115);
    ctx.beginPath();
    ctx.ellipse(position.x, y + 1, width, bulky(unit.kind) ? 5 : 3.5, 0, 0, 2 * Math.PI);
    ctx.fillStyle = "#13191b";
    ctx.fill();
    ctx.restore();
  }

  function paintUnit(ctx, unit, p, state, time) {
    const { x, y, step, flip } = p;
    if (state.selected === unit && state.phase === "ally") {
      poly(ctx, diamond(x, (p.shadowY ?? y) + 2, 21, 8), "#c3ef962d", "#d9eea4", 1.3);
    }
    groundShadow(ctx, unit, p);
    if (unit.side === "ally") {
      ctx.save();
      ctx.translate(Math.round(x), Math.round(y));
      if (flip) ctx.scale(-1, 1);
      ctx.imageSmoothingEnabled = false;
      paintHero(ctx, unit, step);
      if (unit.snared) ring(ctx, 0, 2, 9, "#e0b15a", 1.6);
      ctx.restore();
    } else {
      foe(ctx, unit, x, y, time, step, p);
      return;
    }
    // 체력 막대는 머리 위에 고정하고, 전장 가장자리에서는 안쪽으로 들인다.
    const bar = 24;
    const left = edgeSafe(x, bar) - bar / 2;
    const dotY = Math.max(4, y - HERO_HEIGHT - 5);
    rect(ctx, left - 1, dotY - 1, bar + 2, 5, "#203134");
    rect(ctx, left, dotY, bar, 3, "#4e6653");
    rect(ctx, left, dotY, Math.max(1, Math.round(bar * unit.hp / unit.maxHp)), 3, "#a4dbac");
  }

  function edgeSafe(x, width) {
    return Math.max(width / 2 + 3, Math.min(VIEW.width - width / 2 - 3, x));
  }

  function foeScale(unit) {
    return unit.kind === "boss" ? 1.65 : unit.kind === "bronze" ? 1.45 : unit.kind === "ember" ? 0.9 : 1;
  }

  function enemyHp(ctx, actor, actors) {
    const { unit, position } = actor;
    // 적 체력도 머리 위에 고정한다. 가장자리에서는 숫자가 잘리지 않게 안쪽으로 들인다.
    const hull = bulky(unit.kind) ? 36 : 30;
    const y = Math.max(3, position.y - 26 * foeScale(unit) - 14);
    const x = edgeSafe(position.x, hull);
    const left = x - hull / 2;
    rect(ctx, left - .5, y - .5, hull + 1, 9.5, "#241e23");
    rect(ctx, left, y, hull, 7.5, "#32282e");
    rect(ctx, left, y + 7.5, hull, 1, "#7f4b4d");
    rect(ctx, left, y + 7.5, Math.round(hull * unit.hp / unit.maxHp), 1, "#ff9d88");
    ctx.save();
    ctx.fillStyle = "#fff2d7";
    ctx.font = "bold 8px Galmuri11, ui-monospace, monospace";
    ctx.textAlign = "center";
    ctx.fillText(`${unit.hp}/${unit.maxHp}`, x, y + 6.5);
    ctx.restore();
  }

  function overlay(ctx, cell, color, edge) {
    const p = point(cell);
    poly(ctx, diamond(p.x, p.y, W - 1.4, H - 1), color, edge);
  }

  const skillRange = {
    powershot: { area: "#f4ac4157", marked: "#ffc3579d", edge: "#ffdc83", ink: "#291f1d" },
    heal: { area: "#5ae78758", marked: "#8cf4889a", edge: "#bdffb4", ink: "#173229" },
    leap: { area: "#a489ff58", marked: "#be9affac", edge: "#e1ccff", ink: "#252442" },
  };

  function skillTile(ctx, cell, cast, marked) {
    const { x, y } = point(cell);
    poly(ctx, diamond(x, y, W - 1.8, H - 1), marked ? cast.marked : cast.area,
      marked ? "#fff8e4" : cast.edge, marked ? 2.6 : 1.4);
    if (marked) poly(ctx, diamond(x, y, W - 10, H - 4), null, cast.edge, 1.5);
  }

  function targetMarker(ctx, actor, cast, mode) {
    const { unit, position: { x, y } } = actor;
    const markerY = y - (bulky(unit.kind) ? 74 : unit.side === "ally" ? 70 : unit.kind === "kite" ? 46 : 35);
    if (mode === "heal") {
      poly(ctx, diamond(x, markerY, 12, 10), cast.ink, cast.edge, 1.5);
      plus(ctx, x, markerY, 5, cast.edge);
    } else {
      poly(ctx, [[x - 9, markerY - 7], [x + 9, markerY - 7], [x, markerY + 6]], cast.edge, cast.ink, 2);
    }
  }

  function hazard(ctx, cell, time) {
    const p = point(cell);
    const pulse = Math.floor(time / 210) % 2;
    overlay(ctx, cell, pulse ? "#ed6c6c51" : "#cd515a51", "#f6a094b0");
    ctx.save();
    poly(ctx, diamond(p.x, p.y, W - 2, H - 1)); ctx.clip();
    for (let i = -5; i < 6; i += 1) {
      poly(ctx, [[p.x + i * 9, p.y - H], [p.x + i * 9 + 3, p.y - H],
        [p.x + i * 9 - 18, p.y + H], [p.x + i * 9 - 21, p.y + H]], "#f9a69155");
    }
    ctx.restore();
  }

  const fxColors = {
    move: "#d9efd0", arrow: "#ffdf91", powershot: "#ffb858", seed: "#d8ef9b",
    sword: "#edecff", leap: "#9aeaff", enemyBolt: "#ffa875", enemyHit: "#ff9a8a",
    heal: "#8effc4", boss: "#ff959c", cleave: "#f0a35a", bind: "#d6e38a", light: "#ffdb8a",
  };

  function beam(ctx, x, y, radius, color, opacity) {
    ctx.save();
    ctx.globalAlpha = opacity;
    const glow = ctx.createRadialGradient(x, y, 2, x, y, radius);
    glow.addColorStop(0, color);
    glow.addColorStop(.38, color + "58");
    glow.addColorStop(1, color + "00");
    ctx.fillStyle = glow;
    ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
    ctx.restore();
  }

  function ring(ctx, x, y, radius, color, thickness) {
    const r = Math.max(2, radius);
    poly(ctx, diamond(x, y, r, r * .40), color + "15", color, thickness);
    poly(ctx, diamond(x, y, r * .80, r * .32), null, color + "8c");
    for (const [dx, dy] of [[r,0], [-r,0], [0,r*.40], [0,-r*.40]]) {
      star(ctx, x + dx, y + dy, thickness + 2, color, true);
    }
  }

  function slash(ctx, x, y, scale, angle, color) {
    const curve = [[-58, 20], [-45, 10], [-31, -12], [-9, -34], [19, -46], [46, -46], [61, -40],
      [38, -36], [16, -26], [-4, -10], [-17, 6], [-38, 18]];
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.scale(scale, scale);
    poly(ctx, curve, color + "a0", color, 2);
    poly(ctx, [[-49, 16], [-33, 3], [-16, -22], [7, -36], [34, -42], [50, -41], [25, -35], [3, -22], [-17, 0], [-36, 14]], "#fffceb", null);
    poly(ctx, [[-52, 26], [-25, 15], [-5, -8], [16, -21], [35, -25], [14, -15], [-1, -2], [-17, 15]], color + "75");
    ctx.restore();
  }

  function projectile(ctx, fx, t) {
    const from = point(fx.from), to = point(fx.cell);
    const color = fxColors[fx.effect];
    const power = fx.effect === "powershot";
    const heal = fx.effect === "heal";
    const enemy = fx.effect === "enemyBolt";
    const at = v => ({
      x: from.x + (to.x - from.x) * v,
      y: from.y - 27 + (to.y - from.y + 10) * v - Math.sin(v * Math.PI) * 22,
    });
    const p = at(t);
    const near = at(Math.max(0, t - .04));
    const angle = Math.atan2(p.y - near.y, p.x - near.x);
    if (power) {
      ring(ctx, from.x, from.y - 3, 18 + 28 * t, "#ffd583", 2.2);
      ring(ctx, to.x, to.y + 1, 15 + 11 * t, "#ffdb96", 1.7);
    }
    for (let i = 17; i > 0; i -= 1) {
      const pos = at(t - .025 * i);
      if (t - .025 * i < 0) continue;
      ctx.globalAlpha = (1 - i / 18) * .82;
      star(ctx, pos.x, pos.y, power ? 14 - i * .47 : 6 - i * .17, color, i % 4 === 0);
    }
    ctx.globalAlpha = 1;
    beam(ctx, p.x, p.y, power ? 65 : 30, color, .75);
    if (heal) {
      plus(ctx, p.x, p.y, 8, "#ebfff3");
      return;
    }
    if (enemy) {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(angle);
      poly(ctx, [[-26,-3], [-13,-3], [-6,-10], [4,-10], [15,0], [3,10], [-6,9], [-13,4], [-25,4]], color, "#ffcfab", 1.7);
      star(ctx, 3, 0, 7, "#fff4bf", true);
      ctx.restore();
      return;
    }
    if (fx.effect === "seed") {
      star(ctx, p.x, p.y, 9, color, true);
      return;
    }
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(angle);
    if (power) ctx.scale(1.65, 1.46);
    poly(ctx, [[-31,-2], [3,-3], [3,-9], [20,0], [3,9], [3,3], [-31,2]], color, "#fff9d7", 1.5);
    rect(ctx, -22, -1, 32, 2, "#fffaf0");
    ctx.restore();
  }

  function plus(ctx, x, y, size, color) {
    const half = Math.max(2, size / 3);
    rect(ctx, x - half, y - size, half * 2, size * 2, color);
    rect(ctx, x - size, y - half, size * 2, half * 2, color);
  }

  function healingEffect(ctx, p, color, t) {
    const radius = 29 + 68 * t;
    ring(ctx, p.x, p.y + 3, radius, color, 2.8);
    ring(ctx, p.x, p.y - 7, radius * .71, "#f3ffba", 1.4);
    const height = 107 * (.35 + .65 * Math.sin(t * Math.PI));
    for (let i = -2; i <= 2; i += 1) {
      const x = p.x + i * 13;
      const h = height - Math.abs(i) * 11;
      poly(ctx, [[x - 9, p.y + 2], [x - 6, p.y - h * .63], [x - 4, p.y - h], [x + 5, p.y - h * .86], [x + 7, p.y - h * .42], [x + 8, p.y + 2]], color + "31", color + "79");
    }
    for (let i = 0; i < 28; i += 1) {
      const a = i * 2.39996 + t * 1.35;
      const r = (i % 3 * .2 + .48) * (radius + 18);
      const x = p.x + Math.cos(a) * r;
      const y = p.y + Math.sin(a) * r * .37 - (i % 6) * 10 - t * 22;
      star(ctx, x, y, i % 5 ? 4 : 9, i % 2 ? "#f6ffc7" : "#ebffd6", i % 5 === 0);
      if (i % 5 === 0) plus(ctx, x, y, 5, "#beffd9");
    }
    plus(ctx, p.x + 23, p.y - height + 4, 11, "#f9ffd8");
  }

  function effect(ctx, fx, time) {
    const t = (time - fx.start) / fx.duration;
    if (t < 0 || t > 1) return;
    const p = point(fx.cell);
    const color = fxColors[fx.kind] ?? "#ffffff";
    const life = Math.min(1, (1 - t) * 2.5);
    ctx.save();
    if (fx.kind === "projectile") {
      projectile(ctx, fx, t);
      ctx.restore();
      return;
    }
    ctx.globalAlpha = life;
    if (fx.kind === "move") {
      ctx.globalAlpha *= .6;
      for (let i = 0; i < 7; i += 1) {
        rect(ctx, p.x + (i - 3) * (4 + 6 * t), p.y - 3 - t * (i + 3), i % 2 + 2, 2, color);
      }
      ctx.restore();
      return;
    }

    const heal = fx.kind === "heal";
    const big = ["powershot", "leap", "heal", "boss"].includes(fx.kind);
    beam(ctx, p.x, p.y - 20, big ? 118 : 59, color, life * (heal ? .49 : .57));
    if (heal) {
      healingEffect(ctx, p, color, t);
      ctx.restore();
      return;
    }

    const r = (big ? 25 : 14) + (big ? 62 : 34) * t;
    ring(ctx, p.x, p.y + 3, r, color, big ? 3 : 1.5);
    if (fx.kind === "leap" || fx.kind === "sword") {
      const large = fx.kind === "leap";
      slash(ctx, p.x - 6 + t * 12, p.y - 20, large ? 1.52 : .59, -.32 + t * .42, color);
      if (large) {
        slash(ctx, p.x + 12, p.y - 5, 1.11, .39 + t * .32, "#d4deff");
        ring(ctx, p.x, p.y + 5, r * 1.22, "#d0f9ff", 2);
      }
    }
    if (fx.kind === "enemyHit") slash(ctx, p.x, p.y - 20, .49, .42, color);
    if (fx.kind === "powershot" || fx.kind === "arrow") {
      star(ctx, p.x, p.y - 19, big ? 35 + 15 * t : 15, color, true);
      if (big) {
        ring(ctx, p.x, p.y, r * 1.30, "#ffe2a4", 2.1);
        for (let i = 0; i < 8; i += 1) {
          const angle = i * Math.PI / 4 + .2;
          const dx = Math.cos(angle), dy = Math.sin(angle);
          const width = 25 + (36 + i * 3) * t;
          poly(ctx, [[p.x + dx * 12 - dy * 4, p.y - 19 + dy * 12 + dx * 4],
            [p.x + dx * width, p.y - 19 + dy * width],
            [p.x + dx * 16 + dy * 4, p.y - 19 + dy * 16 - dx * 4]], "#fff1baab");
        }
      }
    }
    if (fx.kind === "boss") {
      for (let i = -2; i <= 2; i += 1) {
        const x = p.x + i * 15;
        const peak = 25 + Math.sin(t * Math.PI) * (82 - 15 * Math.abs(i));
        poly(ctx, [[x - 13, p.y], [x - 6, p.y - peak * .47], [x, p.y - peak], [x + 9, p.y - peak * .43], [x + 12, p.y + 2]], color + "54", color, 1);
      }
    }
    for (let i = 0; i < (big ? 27 : 13); i += 1) {
      const angle = 2.39996 * i;
      const radius = (11 + t * (r + (i % 3) * 12)) * (1 + i % 2 / 2);
      const x = p.x + Math.cos(angle) * radius;
      const y = p.y - 16 - t * 29 + Math.sin(angle) * radius / 1.42;
      star(ctx, x, y, (i % 4 === 0 ? (big ? 8 : 5) : 3) * (1 - t * .45), color, i % 4 === 0);
    }
    ctx.restore();
  }

  function effectLabels(ctx, effects, time) {
    const occupied = [];
    ctx.save();
    ctx.textAlign = "center";
    ctx.font = "bold 25px Galmuri11, system-ui";
    ctx.lineWidth = 5;
    ctx.strokeStyle = "#22303a";
    for (const fx of effects) {
      if (!fx.label) continue;
      const t = (time - fx.start) / fx.duration;
      if (t < 0 || t > 1) continue;
      const p = point(fx.cell);
      // 피해 숫자는 머리 위 체력 막대보다 위에, 전장 가장자리 안쪽에 띄운다.
      const position = { x: edgeSafe(p.x + 3, 70), y: Math.max(24, p.y - 82 - t * 18) };
      while (occupied.some(other => Math.abs(other.x - position.x) < 30 && Math.abs(other.y - position.y) < 20)) position.y -= 20;
      occupied.push(position);
      ctx.globalAlpha = Math.min(1, (1 - t) * 2.7);
      const healed = fx.label.startsWith("+");
      const label = healed ? `회복 ${fx.label}` : fx.label;
      const leap = fx.kind === "leap";
      ctx.font = `bold ${healed || leap ? 29 : 24}px Galmuri11, system-ui`;
      ctx.strokeText(label, position.x, position.y);
      ctx.fillStyle = healed ? "#c1ffd1" : leap ? "#dcf5ff" : fx.kind === "enemyHit" ? "#ffd7cb" : "#ffe6af";
      ctx.fillText(label, position.x, position.y);
    }
    ctx.restore();
  }

  function jumpTrail(ctx, motion, time) {
    const from = point(motion.path[0]);
    const to = point(motion.path.at(-1));
    const aim = motion.aim ? point(motion.aim) : from;
    const progress = Math.max(0, Math.min(1, (time - motion.start) / motion.duration));
    for (let i = 0; i <= 16; i += 1) {
      const t = i / 16;
      const reach = motion.aim ? Math.sin(t * Math.PI) * .82 : 0;
      const x = from.x + (to.x - from.x) * t + (aim.x - from.x) * reach;
      const y = from.y + (to.y - from.y) * t + (aim.y - from.y) * reach - Math.sin(t * Math.PI) * JUMP_HEIGHT;
      if (t < progress) star(ctx, x, y, i % 3 ? 3 : 6, "#a6f3ff", i % 3 === 0);
      else rect(ctx, x - 1, y - 1, 2, 2, "#b7f1ff9a");
    }
  }

  function floorFor(canvas, state) {
    const cached = floors.get(state.cells);
    if (!cached || cached.layer.width !== canvas.width || cached.layer.height !== canvas.height) {
      const order = [...state.cells].sort((a, b) => a.x + a.y - b.x - b.y || a.y - b.y);
      const layer = document.createElement("canvas");
      layer.width = canvas.width;
      layer.height = canvas.height;
      const context = layer.getContext("2d");
      context.scale(layer.width / VIEW.width, layer.height / VIEW.height);
      for (const cell of order) surface(context, cell, state.theme, 0, state.cell);
      floors.set(state.cells, { layer, order });
    }
    return floors.get(state.cells);
  }

  function treeCovers(cell, actors) {
    const tree = point(cell);
    return actors.some(({ unit, position, depth }) => {
      if (cell.x + cell.y < depth) return false;
      const halfWidth = bulky(unit.kind) ? 32 : unit.side === "ally" ? 22 : 15;
      const height = bulky(unit.kind) ? 66 : unit.side === "ally" ? 60 : 25;
      return Math.abs(tree.x - position.x) < 22 + halfWidth
        && position.y + 5 > tree.y - 52 && position.y - height < tree.y;
    });
  }

  function strikeCue(ctx, strike, time) {
    if (!strike) return;
    const from = point(strike.from);
    const t = Math.max(0, Math.min(1, (time - strike.start) / strike.duration));
    const boss = strike.kind === "boss";
    const bronze = strike.kind === "bronze";
    const color = boss ? "#d0a4ff" : bronze ? "#f0b46a" : "#ffc19a";
    if (t > (boss || bronze ? 1 : .57)) return;
    if (boss) {
      beam(ctx, from.x, from.y - 34, 42 + 53 * t, color, .53);
      ring(ctx, from.x, from.y + 2, 27 + t * 49, color, 2.5);
      for (let i = 0; i < 9; i += 1) {
        const phase = i * 2.3999 + t * 2.4;
        star(ctx, from.x + Math.cos(phase) * (39 + t * 24),
          from.y - 17 - i * 6 + Math.sin(phase) * 18, 4 + t * 2, color, true);
      }
    } else if (bronze) {
      ring(ctx, from.x, from.y - 8, 18 + t * 28, color, 2.4);
      rect(ctx, from.x - 26 - t * 10, from.y - 18, 18, 3, color);
      rect(ctx, from.x + 8 + t * 10, from.y - 18, 18, 3, color);
    } else {
      const x = from.x;
      const y = from.y - 35 - t * 8;
      poly(ctx, diamond(x, y, 10, 12), "#3a2631", color, 1.6);
      rect(ctx, x - 1, y - 6, 3, 8, "#ffe1ba");
      rect(ctx, x - 1, y + 4, 3, 2, "#ffe1ba");
    }
  }

  function paint(canvas, state, time) {
    const ctx = canvas.getContext("2d");
    ctx.setTransform(canvas.width / VIEW.width, 0, 0, canvas.height / VIEW.height, 0, 0);
    ctx.clearRect(0, 0, VIEW.width, VIEW.height);
    const actors = state.units.filter(unit => unit.hp > 0).map(unit => {
      const position = unitPoint(unit, state, time);
      return { unit, position, depth: position.depth ?? unit.x + unit.y };
    }).sort((a, b) => a.depth - b.depth || a.unit.y - b.unit.y);
    const { order, layer } = floorFor(canvas, state);
    ctx.drawImage(layer, 0, 0, VIEW.width, VIEW.height);
    const cast = skillRange[state.mode];
    const reachable = new Set(state.reach);
    const highlight = state.mode === "move" ? ["#4bbfed8e", "#bfedff"] : ["#ffac6f76", "#ffe0aa"];
    const path = state.motion?.range ? state.motion.path.slice(1) : state.path;
    const pathKeys = new Set(path);
    const activeTargets = state.motion?.range ?? state.targets;
    const bossFocus = state.bossFocus ? state.cell(state.bossFocus.x, state.bossFocus.y) : null;
    if (!cast) for (const cell of state.reach) overlay(ctx, cell, highlight[1] + "22");
    for (const cell of order) {
      if (state.danger.has(cell)) hazard(ctx, cell, time);
      if (state.omen?.has(cell)) {
        const p = point(cell);
        poly(ctx, diamond(p.x, p.y, 18, 9), "#ffd56aaa", "#fff3c4", 2);
        star(ctx, p.x, p.y - 1, 5, "#fff3c4", true);
      }
      if (cast && reachable.has(cell)) skillTile(ctx, cell, cast, activeTargets.has(cell));
      else if (activeTargets.has(cell)) overlay(ctx, cell, ...highlight);
      if (state.enemyStrike?.target === cell || bossFocus === cell) {
        const p = point(cell);
        overlay(ctx, cell, "#f96f5376", "#ffdbb4");
        poly(ctx, diamond(p.x, p.y, W - 9, H - 4), null, "#ffac94", 2);
      }
      if (pathKeys.has(cell)) {
        const p = point(cell);
        poly(ctx, diamond(p.x, p.y, 11, 5), "#e3f9ce83", "#eeffe1");
      }
      if (state.cursor === cell || path.at(-1) === cell) overlay(ctx, cell, "#fff2da25", "#fff2d7");
      if (cell.kind === "b" && !state.lit.has(cell)) {
        const p = point(cell);
        poly(ctx, diamond(p.x, p.y, 21, 10), "#f6d4814a", "#efd08a");
      }
    }
    for (const cell of order) {
      if (cell.kind === "t" && treeCovers(cell, actors)) {
        ctx.save();
        ctx.globalAlpha = .28;
        prop(ctx, cell, time, false);
        ctx.restore();
        continue;
      }
      prop(ctx, cell, time, state.lit.has(cell));
    }
    if (state.motion?.jump) jumpTrail(ctx, state.motion, time);
    for (const { unit, position } of actors) paintUnit(ctx, unit, position, state, time);
    for (const actor of actors) {
      if (actor.unit.side === "enemy") enemyHp(ctx, actor, actors);
      if (cast && activeTargets.has(state.cell(actor.unit.x, actor.unit.y))) targetMarker(ctx, actor, cast, state.mode);
    }
    strikeCue(ctx, state.enemyStrike, time);
    const movingPoint = actors.find(({ unit }) => unit === state.motion?.unit)?.position;
    if (state.motion?.jump && movingPoint) {
      const progress = (time - state.motion.start) / state.motion.duration;
      if (progress > .29 && progress < .80) {
        ctx.save();
        ctx.globalAlpha = Math.sin((progress - .29) / .51 * Math.PI) * .82;
        slash(ctx, movingPoint.x + (movingPoint.flip ? -15 : 15), movingPoint.y - 29, .82, movingPoint.flip ? -.65 : .22, "#b8f1ff");
        ctx.restore();
      }
    }
    for (const fx of state.fx) effect(ctx, fx, time);
    effectLabels(ctx, state.fx, time);
  }

  return { paint, point, portrait, project, view: VIEW };
})();
