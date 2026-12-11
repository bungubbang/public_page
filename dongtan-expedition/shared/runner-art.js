"use strict";

// 덧셈게임과 구구단이 함께 쓰는 달리기 그림.
// motion: progress(gate, elapsed), laneAt(run, elapsed), position(run, elapsed)를 가진 객체
// assetBase: 캐릭터 그림 폴더 경로 (예: "assets/", "../assets/")
function createRunnerArt({ motion, assetBase }) {
  const VIEW = { width: 420, height: 680 };
  const HERO_DEPTH = .825;
  const WALL_APPROACH = .78;
  const HEAD = 31;
  const INTRO_BODY_SCALE_X = .70;
  const DROP_MS = 360;
  const BREAK_MS = 510;
  const COLLISION_MS = 760;
  const SHOT_INTERVAL = 1140;
  const SHOT_OFFSETS = { j: 0, s: 380, y: 760 };
  const HIT_SPARK_MS = 85;
  const volleyStates = new WeakMap();
  const actors = {
    j: { name: "다민", file: "damin", crop: [43, 2, 152, 317], neck: 92, offset: 3, skill: "별빛 화살" },
    s: { name: "소민", file: "somin", crop: [35, 3, 172, 312], neck: 111, offset: 4, skill: "초록빛 마법탄" },
    y: { name: "윤재", file: "yunjae", crop: [31, 5, 143, 311], neck: 103, offset: -5.5, skill: "검파동" },
  };
  const lanes = [
    { rim: "#e9c18a", bright: "#af9a7c", dark: "#47392f", light: "#fff2cd", stones: ["#957f68", "#ad987d", "#836f5d", "#9e8a72"] },
    { rim: "#a6cbd7", bright: "#8da4ad", dark: "#354c52", light: "#effbff", stones: ["#758991", "#879da4", "#677b85", "#84959d"] },
  ];
  const impactColors = {
    j: { glow: "#ffb94e", light: "#fff1b3" },
    s: { glow: "#63efb0", light: "#dcffd5" },
    y: { glow: "#65c9ff", light: "#dcf9ff" },
  };
  const colors = {
    forest: { tiles: ["#677449", "#758356", "#69774b", "#7e8655"], stroke: "#3e5237", rim: "#4f5839", side: "#382f29", line: "#b2b986", post: "#8d6343", light: "#e0c279" },
    river: { tiles: ["#77614e", "#846c56", "#91765e", "#806754"], stroke: "#52463b", rim: "#604b3d", side: "#36333a", line: "#c7aa7d", post: "#9d7760", light: "#f6cf9f" },
    shrine: { tiles: ["#636277", "#777086", "#69657b", "#847a8a"], stroke: "#43425a", rim: "#5d5269", side: "#382e43", line: "#aba3bf", post: "#776079", light: "#ebc2a4" },
  };

  const ready = Promise.all(Object.values(actors).map(actor => new Promise(resolve => {
    const image = new Image();
    image.addEventListener("load", () => { actor.image = image; resolve(); });
    image.addEventListener("error", resolve);
    image.src = assetBase + "sprite-" + actor.file + ".png";
  })));

  // 다음 장면 배경을 미리 받아 두어, 장면이 바뀔 때 배경이 늦게 뜨지 않게 한다.
  ready.then(() => {
    for (const name of ["river", "shrine"]) {
      const image = new Image();
      image.src = assetBase + name + ".webp";
    }
  });

  function poly(ctx, points, fill, stroke, width = 1) {
    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y);
    for (const p of points.slice(1)) ctx.lineTo(p.x, p.y);
    ctx.closePath();
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = width; ctx.stroke(); }
  }

  function box(ctx, x, y, w, h, color) {
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(x), Math.round(y), Math.ceil(w), Math.ceil(h));
  }

  function line(ctx, from, to, color, width) {
    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    ctx.lineTo(to.x, to.y);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
  }

  function seed(i, salt) {
    return ((Math.imul(i ^ Math.imul(salt, 37571), 1597334677) >>> 8) % 1024) / 1024;
  }

  function point(depth, lane = 0) {
    const v = Math.max(0, depth);
    const curve = v ** 1.63;
    const scale = .14 + .86 * curve;
    return { x: VIEW.width / 2 + lane * 188 * scale, y: 79 + 550 * curve, scale };
  }

  function tile(ctx, back, front, left, right, fill, ink) {
    poly(ctx, [point(back, left), point(back, right), point(front, right), point(front, left)], fill, ink);
  }

  function roadDepthSide(ctx, side, palette) {
    const upper = point(.04, side);
    const lower = point(1.1, side);
    const outer = point(1.1, side * 1.10);
    const outside = point(.04, side * 1.10);
    poly(ctx, [upper, outside, outer, lower], palette.side, "#172420");
  }

  function post(ctx, depth, side, palette) {
    const p = point(depth, side);
    const w = Math.max(2, 7 * p.scale), h = 27 * p.scale;
    box(ctx, p.x - w / 2 + 1, p.y - 2, w + 6 * p.scale, 5 * p.scale, "#18282571");
    box(ctx, p.x - w / 2, p.y - h, w, h, palette.post);
    box(ctx, p.x - w / 2, p.y - h, w / 3, h, palette.light);
    box(ctx, p.x - w * .75, p.y - h - 1, w * 1.5, Math.max(1, 3 * p.scale), palette.light);
  }

  function road(ctx, travel, theme) {
    const palette = colors[theme];
    const far = .025, near = 1.12;
    roadDepthSide(ctx, -1, palette);
    roadDepthSide(ctx, 1, palette);
    tile(ctx, far, near, -1, 1, palette.rim, "#212d22");
    const shifted = travel * 6.5;
    const step = Math.floor(shifted);
    const remainder = shifted - step;
    for (let row = -1; row <= 13; row += 1) {
      const back = Math.max(far, (row + remainder) * .094);
      const front = Math.min(near, (row + remainder + 1) * .094);
      if (front <= back) continue;
      const index = row - step;
      for (let col = 0; col < 6; col += 1) {
        const left = -.95 + col * .3166;
        const right = left + .3166;
        const tone = palette.tiles[Math.floor(seed(index, 2 + col) * palette.tiles.length)];
        tile(ctx, back, front, left, right, tone, palette.stroke);
        if (front > .20) {
          for (let dot = 0; dot < 5; dot += 1) {
            const within = left + .038 + seed(index * 7 + col, 5 + dot) * .21;
            const depth = back + (front - back) * (.16 + seed(index, dot + col + 19) * .63);
            const p = point(depth, within);
            box(ctx, p.x, p.y, (dot % 3 + 1) * p.scale + .3, Math.max(1, p.scale), dot % 2 ? "#19241a33" : "#ffe9a646");
          }
        }
      }
      if (index % 2 === 0) {
        tile(ctx, back + .015, front - .015, -.011, .011, palette.line);
      }
      if (index % 3 === 0 && front > .15) {
        post(ctx, front, -1, palette);
        post(ctx, front, 1, palette);
      }
    }
    for (const side of [-1, 1]) {
      line(ctx, point(far, side), point(near, side), palette.line, 1.1);
    }
  }

  function star(ctx, x, y, size, fill) {
    poly(ctx, [
      { x, y: y - size }, { x: x + size / 3, y: y - size / 3 }, { x: x + size, y },
      { x: x + size / 3, y: y + size / 3 }, { x, y: y + size },
      { x: x - size / 3, y: y + size / 3 }, { x: x - size, y }, { x: x - size / 3, y: y - size / 3 },
    ], fill);
  }

  function masonry(ctx, left, top, width, height, side) {
    const skin = lanes[side];
    const rowHeight = height / 4;
    for (let row = 0; row < 4; row += 1) {
      const offset = row % 2 ? -.12 : 0;
      for (let col = 0; col < 5; col += 1) {
        const start = Math.max(0, col / 4 + offset);
        const end = Math.min(1, (col + 1) / 4 + offset);
        if (end <= start) continue;
        const x = left + start * width;
        const y = top + row * rowHeight;
        const w = (end - start) * width;
        const bevel = Math.max(1, rowHeight * .11);
        const tone = Math.floor(seed(row * 5 + col, 8 + side) * skin.stones.length);
        box(ctx, x + 1, y + 1, w - 2, rowHeight - 2, skin.stones[tone]);
        box(ctx, x + 2, y + 1, w - 4, bevel, "#fff2cc42");
        box(ctx, x + 1, y + rowHeight - bevel - 1, w - 2, bevel, "#29292255");
        box(ctx, x + w * .66, y + rowHeight * .49, Math.max(2, w * .17), bevel, "#242c3051");
      }
    }
  }

  function wall(ctx, depth, side, value, active, { lift = 0, fade = 1, crack = 0, jolt = 0 } = {}) {
    const edge = side === 0 ? [-.96, -.023] : [.023, .96];
    const p = point(depth, edge[0]);
    const q = point(depth, edge[1]);
    const skin = lanes[side];
    const w = q.x - p.x;
    const h = 73 * p.scale + 12;
    const x = (p.x + q.x) / 2;
    const bottom = p.y - 3;
    const top = bottom - h;
    const band = Math.max(2, 5 * p.scale);
    ctx.save();
    ctx.globalAlpha *= fade;
    tile(ctx, depth - .019, depth + .023, ...edge, "#222b26a6", active ? skin.rim : "#526055");
    ctx.translate(jolt, -lift);
    poly(ctx, [{ x: p.x, y: top }, { x: p.x + band, y: top - band }, { x: q.x + band, y: top - band },
      { x: q.x, y: top }], skin.bright, skin.dark);
    poly(ctx, [{ x: q.x, y: top }, { x: q.x + band, y: top - band }, { x: q.x + band, y: bottom - band },
      { x: q.x, y: bottom }], skin.dark);
    box(ctx, p.x, top, w, h, skin.dark);
    masonry(ctx, p.x + band, top + band, w - 2 * band, h - 2 * band, side);
    box(ctx, p.x, top, band, h, skin.bright);
    box(ctx, q.x - band, top, band, h, skin.bright);
    box(ctx, p.x, top, w, band, skin.rim);
    box(ctx, p.x, bottom - band, w, band, skin.bright);
    if (active) {
      ctx.strokeStyle = "#fff4ab";
      ctx.lineWidth = 2;
      ctx.strokeRect(p.x - 1, top - 1, w + 2, h + 1);
    }
    box(ctx, x - w * .30, top + h * .22, w * .60, h * .56, skin.dark);
    box(ctx, x - w * .30, top + h * .22, w * .60, 1, skin.rim);
    box(ctx, x - w * .30, top + h * .78, w * .60, 1, skin.rim);
    ctx.font = `700 ${Math.max(18, Math.min(w * .48, h * .65))}px Galmuri11, ui-monospace, monospace`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.lineWidth = Math.max(2, 4.5 * p.scale);
    ctx.strokeStyle = "#242b2e";
    ctx.fillStyle = skin.light;
    ctx.strokeText(String(value), x, top + h * .52);
    ctx.fillText(String(value), x, top + h * .52);
    if (crack > 0) {
      const split = [{ x: x - w * .40, y: top + h * .98 }, { x: x - w * .21, y: top + h * .74 },
        { x: x - w * .26, y: top + h * .55 }, { x: x + w * .05, y: top + h * .40 },
        { x: x + w * .03, y: top + h * .21 }, { x: x + w * .26, y: top }];
      ctx.globalAlpha *= crack;
      for (let i = 1; i < split.length; i += 1) {
        line(ctx, split[i - 1], split[i], "#302521", 5);
        line(ctx, split[i - 1], split[i], "#fff1c1", 1.6);
      }
      line(ctx, split[3], { x: x + w * .36, y: top + h * .72 }, "#fff1c1", 1.4);
    }
    ctx.restore();
  }

  function fallingWall(ctx, depth, side, value, active, age, hits) {
    const drop = Math.min(1, Math.max(0, age / DROP_MS));
    const landed = Math.min(1, Math.max(0, (age - DROP_MS) / 330));
    const p = point(depth, side === 0 ? -.49 : .49);
    const lift = 124 * (1 - drop * drop);
    const jolt = Math.sin(landed * 44) * 2.8 * (1 - landed) ** 3;
    wall(ctx, depth, side, value, active, { lift, jolt, crack: Math.min(.30, hits * .054) });
    if (landed <= 0 || landed >= 1) return;
    ctx.save();
    ctx.globalAlpha = (1 - landed) * .65;
    for (let i = 0; i < 13; i += 1) {
      const offset = i - 6;
      const x = p.x + offset * (4 + 4 * landed);
      const y = p.y - (4 + seed(i, 51) * 13) * Math.sin(landed * Math.PI);
      box(ctx, x, y, 3 + seed(i, 52) * 7, 2 + seed(i, 53) * 4, i % 2 ? "#ecdfb6" : "#bba790");
    }
    ctx.restore();
  }

  function shadow(ctx, p, alpha = 1) {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + 1, 12 * p.scale, 4 * p.scale, 0, 0, Math.PI * 2);
    ctx.fillStyle = "#19241eb5";
    ctx.fill();
    ctx.restore();
  }

  function sprite(ctx, id, x, y, scale, stride = 0, turn = 0, bodyScaleX = 1) {
    const art = actors[id];
    if (!art.image) return;
    const [left, top, w, h] = art.crop;
    const heightHead = art.neck - top;
    const wide = w * HEAD / heightHead;
    const anchor = -wide / 2 + art.offset;
    const bodyWidth = wide * bodyScaleX;
    const bodyAnchor = anchor + (wide - bodyWidth) / 2;
    ctx.save();
    ctx.translate(Math.round(x), Math.round(y));
    ctx.rotate(turn);
    ctx.scale(scale * (1 + .025 * stride), scale * (1 - .030 * stride));
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(art.image, left, top, w, heightHead, anchor, 1 - 2 * HEAD, wide, HEAD);
    ctx.drawImage(art.image, left, art.neck, w, h - heightHead, bodyAnchor, 1 - HEAD, bodyWidth, HEAD);
    ctx.restore();
  }

  function memberPoint(index, count, lane, stepForward = 0) {
    const centered = index - (count - 1) / 2;
    const depth = HERO_DEPTH + (Math.abs(centered) < .1 ? .042 : 0) - stepForward;
    const p = point(depth, lane);
    p.x += centered * 36 * p.scale;
    return p;
  }

  function party(ctx, ids, lane, elapsed, gate, pass) {
    for (const [i, id] of ids.entries()) {
      const step = elapsed / 76 + i * 1.7;
      const p = memberPoint(i, ids.length, lane, pass * .092);
      const phase = gate ? Math.sin(step) : 0;
      const bob = gate ? 1.7 * Math.abs(Math.cos(step)) : 0;
      const beat = gate ? elapsed - firstShot(gate, id) : -Infinity;
      const since = beat >= -105 ? (beat + 105) % SHOT_INTERVAL - 105 : -Infinity;
      const action = since >= -105 && since <= 150 && elapsed < gate.endsAt - 75;
      const pose = action ? Math.sin((since + 105) * Math.PI / 255) : 0;
      const recoil = pose * (id === "y" ? 5 : 2);
      shadow(ctx, p);
      if (gate) {
        for (let j = 0; j < 3; j += 1) {
          const trail = (elapsed / 280 + j * .28 + i * .17) % 1;
          box(ctx, p.x + (j - 1) * (7 + 5 * trail), p.y + 3 + trail * 13, 3 - trail, 2, trail > .6 ? "#b6b29355" : "#e0d6a47e");
        }
      }
      const acting = { x: p.x + phase * 1.3, y: p.y - bob - recoil };
      sprite(ctx, id, acting.x, acting.y, p.scale * 1.20, phase, phase * .085 + pose * (id === "y" ? .23 : .11));
      if (action) weapon(ctx, acting, id, (since + 105) / 255);
    }
  }

  function arc(ctx, x, y, scale, angle, color) {
    const outline = [[-61,25],[-43,1],[-27,-18],[-2,-36],[21,-44],[49,-42],[66,-31],[39,-32],[20,-23],[-1,-9],[-22,11],[-49,24]];
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.scale(scale, scale);
    poly(ctx, outline.map(([x,y]) => ({x,y})), color, "#edfdff", 2);
    line(ctx, { x: -35, y: 5 }, { x: 37, y: -35 }, "#fbfff7", 4);
    ctx.restore();
  }

  function shards(ctx, x, y, t, lane) {
    const skin = lanes[lane];
    const spread = 1 - (1 - t) ** 2;
    for (let i = 0; i < 11; i += 1) {
      const across = seed(i, 31) * 2 - 1;
      const px = x + across * (38 + spread * (20 + seed(i, 32) * 23));
      const py = y + (seed(i, 33) - .5) * 30 - (7 + seed(i, 34) * 25) * spread + t * t * 76;
      const size = (3 + seed(i, 35) * 7) * (1 - .30 * t);
      ctx.save();
      ctx.translate(Math.round(px), Math.round(py));
      ctx.rotate(across + t * (across < 0 ? -2 : 2));
      poly(ctx, [{ x: -size, y: 0 }, { x: size * .45, y: -size }, { x: size, y: size * .25 },
        { x: -size * .43, y: size * .82 }], skin.stones[i % skin.stones.length], skin.dark);
      line(ctx, { x: -size, y: 0 }, { x: size * .45, y: -size }, skin.rim, 1.3);
      ctx.restore();
    }
  }

  function weapon(ctx, from, caster, t) {
    const handle = { x: from.x + 12, y: from.y - 15 };
    if (caster === "j") {
      const tips = [{ x: handle.x - 5, y: handle.y - 17 }, { x: handle.x + 6, y: handle.y - 8 },
        { x: handle.x + 7, y: handle.y + 4 }, { x: handle.x + 1, y: handle.y + 11 }];
      for (let i = 1; i < tips.length; i += 1) line(ctx, tips[i - 1], tips[i], "#f5ba71", 3);
      const draw = { x: handle.x - Math.sin(t * Math.PI) * 6, y: handle.y - 4 };
      line(ctx, tips[0], draw, "#fff1d3", 1);
      line(ctx, draw, tips[tips.length - 1], "#fff1d3", 1);
      return;
    }
    const angle = caster === "y" ? -2.9 + t * 3.95 : -1.73 + t * .64;
    const length = caster === "y" ? 29 : 24;
    const tip = { x: handle.x + Math.cos(angle) * length, y: handle.y + Math.sin(angle) * length };
    if (caster === "y") {
      line(ctx, handle, tip, "#374f76", 7);
      line(ctx, handle, tip, "#bcf0ff", 4);
      line(ctx, { x: handle.x - 4, y: handle.y - 3 }, { x: handle.x + 4, y: handle.y + 3 }, "#f3ce89", 3);
    } else {
      line(ctx, handle, tip, "#e6b478", 4);
      star(ctx, tip.x, tip.y, 6 + Math.sin(t * Math.PI) * 5, "#caffd6");
    }
  }

  function firstShot(gate, id) {
    return gate.startsAt + 270 + SHOT_OFFSETS[id];
  }

  function wallDepth(gate, elapsed) {
    return approachDepth(motion.progress(gate, elapsed));
  }

  function approachDepth(progress) {
    return .36 + (WALL_APPROACH - .36) * progress ** 1.08;
  }

  function impactPoint(gate, elapsed, id, lane) {
    const p = point(wallDepth(gate, elapsed), lane === 0 ? -.49 : .49);
    const offset = { j: -27, s: 20, y: 31 }[id];
    return { x: p.x + offset * p.scale, y: p.y - (20 + p.scale * 20) };
  }

  function volleyFrame(canvas, run, elapsed) {
    let volley = volleyStates.get(canvas);
    const gate = run.gate;
    if (volley?.gate !== gate) {
      volley = { gate, next: new Map(), shots: [], hits: [0, 0] };
      run.alive.forEach(id => volley.next.set(id, firstShot(gate, id)));
      volleyStates.set(canvas, volley);
    }
    for (const [i, id] of run.alive.entries()) {
      let firedAt = volley.next.get(id);
      while (firedAt <= elapsed && firedAt < gate.endsAt) {
        const hitAt = firedAt + 130 + Math.round(175 * (1 - motion.progress(gate, firedAt)));
        if (hitAt <= gate.endsAt) {
          const lane = motion.laneAt(run, firedAt);
          const p = memberPoint(i, run.alive.length, motion.position(run, firedAt));
          const from = { x: p.x + 9, y: p.y - (id === "j" ? 26 : 34) };
          const target = impactPoint(gate, hitAt, id, lane);
          volley.shots.push({ id, lane, firedAt, hitAt, from, target, hit: false });
        }
        firedAt += SHOT_INTERVAL;
      }
      volley.next.set(id, firedAt);
    }
    for (const shot of volley.shots) {
      if (!shot.hit && elapsed >= shot.hitAt) {
        shot.hit = true;
        volley.hits[shot.lane] += 1;
      }
    }
    volley.shots = volley.shots.filter(shot => elapsed - shot.hitAt < HIT_SPARK_MS);
    return volley;
  }

  function projectile(ctx, shot, t) {
    const { from, target, id } = shot;
    const x = from.x + (target.x - from.x) * t;
    const y = from.y + (target.y - from.y) * t - 14 * Math.sin(t * Math.PI);
    const color = impactColors[id];
    const angle = Math.atan2(target.y - from.y, target.x - from.x);
    if (id === "y") {
      arc(ctx, x, y, .22, angle + Math.PI * .45, "#8cddffb0");
      return;
    }
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    if (id === "j") {
      line(ctx, { x: -18, y: 0 }, { x: 4, y: 0 }, color.light, 1.8);
      poly(ctx, [{ x: 6, y: 0 }, { x: 0, y: -3 }, { x: 0, y: 3 }], color.light);
      line(ctx, { x: -15, y: 0 }, { x: -19, y: -3 }, color.glow, 1.3);
      line(ctx, { x: -15, y: 0 }, { x: -19, y: 3 }, color.glow, 1.3);
    } else {
      star(ctx, 0, 0, 5, color.light);
      box(ctx, -8, 1, 3, 3, color.glow);
      box(ctx, -13, -2, 2, 2, "#9df6be9f");
    }
    ctx.restore();
  }

  function drawVolley(ctx, volley, elapsed) {
    for (const shot of volley.shots) {
      if (!shot.hit) {
        projectile(ctx, shot, (elapsed - shot.firedAt) / (shot.hitAt - shot.firedAt));
        continue;
      }
      const fade = (elapsed - shot.hitAt) / HIT_SPARK_MS;
      const p = impactPoint(volley.gate, elapsed, shot.id, shot.lane);
      const color = impactColors[shot.id];
      ctx.save();
      ctx.globalAlpha = .8 * (1 - fade);
      star(ctx, p.x, p.y, 4 + fade * 3, color.light);
      box(ctx, p.x + 4 + fade * 9, p.y + 3, 3, 2, lanes[shot.lane].bright);
      ctx.restore();
    }
  }

  function breakWall(ctx, event, t) {
    if (t >= 1) return;
    const p = point(approachDepth(event.approach), event.lane === 0 ? -.49 : .49);
    const y = p.y - 32;
    ctx.save();
    ctx.globalAlpha = Math.min(1, (1 - t) * 1.7);
    shards(ctx, p.x, y, t, event.lane);
    ctx.restore();
  }

  function collide(ctx, event, t) {
    if (t >= 1 || !event.fallen) return;
    const lane = event.lane === 0 ? -.49 : .49;
    const p = point(HERO_DEPTH, lane);
    const direction = lane > 0 ? 1 : -1;
    const contact = .17;
    const bounce = Math.max(0, (t - contact) / (1 - contact));
    const impact = Math.max(0, 1 - Math.abs(t - contact) * 8);
    const recoil = Math.sin(bounce * Math.PI) * 34;
    const x = p.x + direction * 183 * bounce;
    const y = p.y + 21 * (1 - Math.min(1, t / contact)) - recoil + 148 * bounce * bounce;
    const jolt = Math.sin(bounce * 47) * impact * direction * 4;
    const startDepth = approachDepth(event.approach);
    const contactDepth = startDepth + (HERO_DEPTH - startDepth) * Math.min(1, t / contact);
    wall(ctx, contactDepth, event.lane, event.value, true, { fade: Math.max(0, 1 - bounce * 1.65), crack: .34, jolt });
    ctx.save();
    if (impact > 0) {
      ctx.globalAlpha = impact;
      star(ctx, p.x, p.y - 22, 8 + bounce * 6, "#ffdfa2");
      for (let i = 0; i < 3; i += 1) {
        const a = .4 + i * .54;
        const pointX = p.x + Math.cos(a) * (20 + 88 * bounce);
        const pointY = p.y - 19 - Math.sin(a) * (16 + 63 * bounce);
        box(ctx, pointX, pointY, 5, 3, i % 2 ? "#ffd08a" : "#fff0c6");
      }
    }
    ctx.globalAlpha = Math.min(1, (1 - bounce) * 2.4);
    sprite(ctx, event.fallen, x, y, p.scale * 1.13, 0, direction * .94 * bounce);
    ctx.restore();
  }

  const FX_POOL = 64;
  const fx = Array.from({ length: FX_POOL }, () => ({
    on: 0, x: 0, y: 0, vx: 0, vy: 0, born: 0, life: 1, size: 2, kind: 0, color: "#fff", rot: 0,
  }));
  const fxReduce = window.matchMedia("(prefers-reduced-motion: reduce)");
  const fxPalette = {
    j: ["#ffb94e", "#fff1b3", "#ffe08a"],
    s: ["#63efb0", "#dcffd5", "#b8ffe0"],
    y: ["#65c9ff", "#dcf9ff", "#9ad8ff"],
    stone: ["#c4b39a", "#8d7760", "#efe2c4"],
    dust: ["#d9cbb4", "#8a7b68", "#f3ead8"],
    party: ["#ffe08a", "#ff8a4a", "#7ad7ff", "#b6ff8a", "#fff6d4"],
  };
  let fxCursor = 0;
  let fxSeen = -1;
  let fxClear = false;
  let fxCombo = 0;

  function setCombo(n) { fxCombo = n; }

  function fxSpawn(x, y, vx, vy, born, life, size, kind, color, rot) {
    const spec = fx[fxCursor];
    fxCursor = (fxCursor + 1) % FX_POOL;
    spec.on = 1;
    spec.x = x;
    spec.y = y;
    spec.vx = vx;
    spec.vy = vy;
    spec.born = born;
    spec.life = life;
    spec.size = size;
    spec.kind = kind;
    spec.color = color;
    spec.rot = rot;
  }

  function fxBurst(x, y, born, count, colors, kind, speed) {
    if (fxReduce.matches) return;
    const n = Math.min(18, count);
    for (let i = 0; i < n; i += 1) {
      const angle = seed(i + kind * 17, 41) * Math.PI * 2;
      const velocity = speed * (.4 + seed(i, 53 + kind));
      fxSpawn(
        x, y,
        Math.cos(angle) * velocity,
        Math.sin(angle) * velocity - speed * .25,
        born,
        380 + (i % 5) * 50,
        2 + (i % 4) + kind * .4,
        kind,
        colors[i % colors.length],
        angle,
      );
    }
  }

  function fxTierCount() {
    return Math.min(18, 8 + Math.min(5, fxCombo) * 2);
  }

  function fxWatch(run) {
    if (!run) return;
    if (!run.last) fxClear = false;
    const recent = run.last;
    if (recent && recent.at !== fxSeen) {
      fxSeen = recent.at;
      if (recent.kind === "right") {
        const origin = point(approachDepth(recent.approach), recent.lane === 0 ? -.49 : .49);
        const colors = fxPalette[recent.caster] || fxPalette.j;
        const count = fxTierCount();
        fxBurst(origin.x, origin.y - 18, recent.at, Math.ceil(count * .55), fxPalette.stone, 0, 64 + fxCombo * 3);
        fxBurst(origin.x, origin.y - 26, recent.at, Math.ceil(count * .45), colors, 1, 78 + fxCombo * 4);
      } else {
        const origin = point(HERO_DEPTH, recent.lane === 0 ? -.49 : .49);
        fxBurst(origin.x, origin.y - 8, recent.at, 10, fxPalette.dust, 3, 46);
      }
    }
    if (run.outcome === "clear" && !fxClear) {
      fxClear = true;
      for (let i = 0; i < 5; i += 1) fxBurst(70 + i * 70, 28, run.endedAt, 4, fxPalette.party, 2, 36);
    }
  }

  function fxShock(ctx, recent, timeSince) {
    if (!recent || recent.kind !== "right" || timeSince >= 220) return;
    const origin = point(approachDepth(recent.approach), recent.lane === 0 ? -.49 : .49);
    // 답한 시각이 그림 시각보다 조금 뒤에 기록될 수 있어 음수가 되지 않게 막는다.
    const t = Math.min(1, Math.max(0, timeSince / 220));
    ctx.save();
    ctx.globalAlpha = (1 - t) * .75;
    ctx.strokeStyle = "#fff6d0";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(origin.x, origin.y - 18, Math.max(0, 8 + t * (16 + Math.min(fxCombo, 10) * 2)), 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  function fxDraw(ctx, elapsed) {
    for (let i = 0; i < FX_POOL; i += 1) {
      const spec = fx[i];
      if (!spec.on) continue;
      const t = (elapsed - spec.born) / spec.life;
      if (t < 0) continue;
      if (t >= 1) {
        spec.on = 0;
        continue;
      }
      const x = spec.x + spec.vx * t;
      const y = spec.y + spec.vy * t + 46 * t * t;
      ctx.save();
      ctx.globalAlpha = 1 - t;
      ctx.translate(x, y);
      ctx.rotate(spec.rot + t * 2);
      ctx.fillStyle = spec.color;
      if (spec.kind === 1) star(ctx, 0, 0, spec.size * (1 - t * .35), spec.color);
      else {
        ctx.fillRect(-spec.size, -spec.size * .6, spec.size * 2, spec.size * 1.2);
      }
      ctx.restore();
    }
  }

  function paint(canvas, run, elapsed, theme) {
    const ctx = canvas.getContext("2d");
    ctx.setTransform(canvas.width / VIEW.width, 0, 0, canvas.height / VIEW.height, 0, 0);
    ctx.clearRect(0, 0, VIEW.width, VIEW.height);
    const progress = run && run.gate ? motion.progress(run.gate, elapsed) : 0;
    const travel = run && run.gate ? run.gate.number + progress : 0;
    const recent = run?.last;
    const timeSince = recent ? Math.max(0, elapsed - recent.at) : 0;
    const gate = run && !run.outcome ? run.gate : null;
    const jump = gate && recent ? (1 - recent.approach) * Math.max(0, 1 - timeSince / 300) : 0;
    road(ctx, travel - jump, theme);
    const volley = gate ? volleyFrame(canvas, run, elapsed) : null;
    if (gate) {
      const depth = wallDepth(gate, elapsed);
      const lane = motion.laneAt(run, elapsed);
      for (const side of [0, 1]) fallingWall(ctx, depth, side, gate.options[side], lane === side, elapsed - gate.startsAt, volley.hits[side]);
    }
    const strike = recent?.kind === "right" ? Math.min(1, timeSince / BREAK_MS) : 0;
    const pass = Math.sin(Math.PI * strike);
    const partyLane = run ? motion.position(run, run.endedAt ?? elapsed) : 0;
    party(ctx, run?.alive ?? Object.keys(actors), partyLane, elapsed, gate, pass);
    if (volley) drawVolley(ctx, volley, elapsed);
    if (recent?.kind === "right") breakWall(ctx, recent, strike);
    else if (recent?.fallen) collide(ctx, recent, timeSince / COLLISION_MS);
    fxWatch(run);
    if (!fxReduce.matches) {
      fxShock(ctx, recent, timeSince);
      fxDraw(ctx, elapsed);
    }
  }

  function intro(canvas) {
    const ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    Object.keys(actors).forEach((id, i) => sprite(ctx, id, 90 + i * 178, 292 + (i === 1 ? 10 : 0), 3.46, 0, 0, INTRO_BODY_SCALE_X));
  }

  return { VIEW, actors, ready, paint, intro, setCombo };
}
