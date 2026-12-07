// Dongtan expedition departure, composed with pixelcore (MIT, assets/engine/LICENSE).
// Internal frame is 180×320 so a phone shows it at a whole-number scale.
import {
  createApp, setFrame, withUrlEnv, mergeEnv,
  bakeScene, layerStack, Z,
  rampFrom, buildPalette, registerPalette, hexToLinear, mixRamps,
  shapeRect, shapePoly, shapeEllipse, shapeFn, shapeEdge, formFlat, formRound, formRelief, formPlane,
  patternOf, paintSurface, bakeOcclusion, keyLight,
  createWind, createLife, createLamp, createBlades, createCloudDrift, createParticles,
} from './assets/engine/pixelcore.js';

const W = 180, H = 320;
setFrame(W, H);

const PINE = rampFrom([0x101814, 0x24382c, 0x3d5a40, 0x6d8a58, 0xa8c48a, 0xe4f0cc], 8);
const EARTH = rampFrom([0x1c140e, 0x4a3422, 0x7a5636, 0xb08858, 0xe4c898], 6);
const WARM = rampFrom([0x6a3014, 0xc45a22, 0xf09a40, 0xffd898, 0xfff4dc], 5);
const DUSK = rampFrom([0x1c1628, 0x5a3848, 0xa06058, 0xe09878, 0xf8d8b4], 5);
const CLOTH = {
  damin: rampFrom([0x4a1814, 0x9a3028, 0xe07048, 0xf8c878], 4),
  somin: rampFrom([0x143028, 0x2e6a48, 0x68a868, 0xd8ecc0], 4),
  yunjae: rampFrom([0x14243a, 0x2a527c, 0x68a0c8, 0xe0eef8], 4),
};
const LAMP = hexToLinear(0xffb060);
const LIT = mixRamps(
  [EARTH.slice(1, 5), PINE.slice(2, 6)],
  [0.35, 0.7, 1.1].map((u) => LAMP.map((c) => c * u * 1.4)),
  { fill: [0.16, 0.12, 0.08], steps: 6 },
);
registerPalette('dongtan', buildPalette({ ramps: [PINE, EARTH, WARM, DUSK, CLOTH.damin, CLOTH.somin, CLOTH.yunjae, ...LIT] }));

const STACK = layerStack({
  planes: [{ name: 'mid', z: 0.76 }, { name: 'far', z: 0.9 }],
  near: [{ name: 'fore', z: 0.2, parallax: 1.04 }],
  haze: { color: [0.28, 0.18, 0.16], near: [0.03, 0.04, 0.03], to: 0.22, daylight: false },
});

const mat = (ramp, body, kind, cell, seed, more) => ({
  ramp, body, pattern: patternOf(kind, { cell, seed }), wear: 0.25, seed, occ: 0, ...more,
});

function pineTree(layer, x, foot, h, seed) {
  const trunkW = Math.max(2, Math.round(h * 0.08));
  const trunkH = Math.round(h * 0.28);
  paintSurface(layer, shapeRect(x - (trunkW >> 1), foot - trunkH, trunkW, trunkH), formFlat(), mat(EARTH, 2, 'grain', [3, 8], seed, { occ: 0 }), { z: Z.PROP });
  for (let i = 0; i < 3; i += 1) {
    const tw = Math.round(h * (0.62 - i * 0.14));
    const th = Math.round(h * 0.42);
    const top = foot - trunkH - Math.round(i * h * 0.22);
    const crown = shapePoly([x, top - th, x - (tw >> 1), top, x + (tw >> 1), top]);
    paintSurface(layer, crown, formRelief({ shape: crown, round: 5, bumps: [[0.16, 3]], seed: seed + i }), mat(PINE, 3 + i, 'grain', [4, 6], seed + i), { z: Z.PROP });
  }
}

function figure(layer, x, foot, h, cloth, hair) {
  const ink = { occ: 0, light: { unlit: true } };
  const hw = Math.round(h * 0.36);
  const bw = Math.round(h * 0.46);
  const leg = Math.round(h * 0.22);
  paintSurface(layer, shapeRect(x - 3, foot - leg, 2, leg), formFlat(), { ramp: PINE, body: 1, ...ink }, { z: Z.ACTOR });
  paintSurface(layer, shapeRect(x + 1, foot - leg, 2, leg), formFlat(), { ramp: PINE, body: 1, ...ink }, { z: Z.ACTOR });
  paintSurface(layer, shapeRect(x - (bw >> 1), foot - h + hw, bw, h - hw - leg + 2), formFlat(), { ramp: cloth, body: 2, ...ink }, { z: Z.ACTOR });
  paintSurface(layer, shapeEllipse(x, foot - h + hw * 0.72, hw * 0.42, hw * 0.4), formFlat(), { ramp: DUSK, body: 4, ...ink }, { z: Z.HERO });
  paintSurface(layer, shapeRect(x - (hw >> 1), foot - h, hw, Math.round(hw * 0.5)), formFlat(), { ramp: hair, body: 0, ...ink }, { z: Z.HERO });
}

function bake() {
  return bakeScene({
    seed: 7, view: [W, H],
    layers: STACK.layers,
    stages: [
      {
        name: 'far', paint(ctx) {
          const F = ctx.layers.far;
          const ridge = shapeFn(0, 0, F.w, F.h, (x, y) => {
            const crest = 0.22 + 0.07 * Math.sin(x * 0.05) + 0.04 * Math.sin(x * 0.13 + 0.6);
            return y >= F.h * crest ? 1 : 0;
          });
          paintSurface(F, ridge, formRelief({ shape: ridge, round: 10, bumps: [[0.12, 4], [0.28, 1.6]], seed: 3 }), mat(PINE, 2, 'grain', [18, 4], 11, { detail: 0.4 }));
        },
      },
      {
        name: 'mid', paint(ctx) {
          const M = ctx.layers.mid;
          const homes = [[18, 118, 36, 28], [62, 124, 28, 22], [108, 116, 40, 30], [150, 126, 22, 18]];
          for (const [x, y, w, h] of homes) {
            const wall = shapeRect(x, y, w, h);
            paintSurface(M, wall, formFlat({ origin: [x, y] }), mat(EARTH, 2, 'courses', [8, 4], x, { occ: 0 }), { z: Z.WALL });
            paintSurface(M, shapePoly([x - 2, y, x + w / 2, y - 12, x + w + 2, y]), formPlane({ origin: [x, y], axes: [1, 0, 0, -0.35], normal: [0, -0.75] }), mat(PINE, 1, 'boards', [10, 3], x + 1), { z: Z.WALL });
            M.brush({ z: Z.WALL + 0.02, occ: 0, emis: 108 });
            M.rect(x + 6, y + 8, 5, 6, WARM[3]);
            if (w > 30) M.rect(x + w - 12, y + 8, 5, 6, WARM[4]);
            M.brush({ emis: 0 });
          }
        },
      },
      {
        name: 'ground', paint(ctx) {
          const P = ctx.layers.surface;
          const ground = shapeFn(0, 0, P.w, P.h, (x, y) => (y >= 150 + Math.sin(x * 0.08) * 2 ? 1 : 0));
          paintSurface(P, ground, formRelief({ shape: ground, round: 8, bumps: [[0.1, 3], [0.24, 1.4]], seed: 5 }), mat(EARTH, 3, 'grain', [14, 5], 4, { occ: 255 }), { z: Z.SURFACE });
          const path = shapeFn(0, 0, P.w, P.h, (x, y) => {
            const half = 10 + (y - 150) * 0.22;
            return y >= 148 && Math.abs(x - 90) < half ? 1 : 0;
          });
          paintSurface(P, path, formFlat(), mat(EARTH, 4, 'grain', [6, 8], 9, { occ: 255 }), { z: Z.SURFACE, ztest: false });
          pineTree(P, 26, 148, 48, 21);
          pineTree(P, 156, 150, 42, 34);
          figure(P, 64, 150, 32, CLOTH.damin, PINE);
          figure(P, 92, 152, 28, CLOTH.somin, EARTH);
          figure(P, 120, 150, 32, CLOTH.yunjae, CLOTH.yunjae);
          P.brush({ z: Z.PROP, occ: 0 });
          P.rect(24, 128, 2, 36, EARTH[2]);
          P.brush({ z: Z.PROP, occ: 0, emis: 114 });
          P.rect(21, 122, 8, 8, WARM[3]);
          P.brush({ emis: 0, occ: 255, z: Z.SURFACE });
          bakeOcclusion(P);
          bakeOcclusion(Mref(ctx));
        },
      },
      {
        name: 'fore', paint(ctx) {
          const N = ctx.layers.fore;
          const bank = shapeEdge(shapeFn(0, 0, N.w, N.h, (x, y) => (y >= N.h - 18 - (x < 24 || x > N.w - 24 ? 10 : 0) ? 1 : 0)), { kind: 'step', sides: 'top', amp: 3, cell: 7, seed: 2 });
          N.brush({ mat: { unlit: true } });
          shapeFill(N, bank, PINE[1]);
        },
      },
    ],
  });
}

function Mref(ctx) {
  return ctx.layers.mid;
}

function shapeFill(layer, shape, color) {
  paintSurface(layer, shape, formFlat(), { ramp: [color], body: 0, occ: 0 }, { z: 0.2 });
}

const KEY = keyLight({ azimuth: 78, elevation: 26 });
const ENV = withUrlEnv(STACK.apply(mergeEnv({
  palette: 'dongtan',
  sky: { top: hexToLinear(0x2a2038), bottom: hexToLinear(0xf0b48a) },
  ambient: { near: [0.18, 0.14, 0.1], far: [0.42, 0.28, 0.22] },
  sun: { color: [1, 0.72, 0.48], intensity: 0.85, cookie: { kind: 'cloud', contrast: 0.22, scale: 90, speed: 4 } },
  gi: { sky: [0.28, 0.16, 0.12], skyBelow: 0.2, emissiveGain: 1.6 },
  bloom: { threshold: 0.85, intensity: 0.9, radius: 4, halo: 0 },
  lights: { dither: 0.02, wobble: 0.15 },
  grade: { dither: 0.035 },
  fog: { hue: 0.35, form: 0.4 },
}, KEY)));

function createWorld(baked) {
  const wind = createWind({ x: 6, gust: 10, seed: 4 });
  const ps = createParticles({ capacity: 96, seed: 4 });
  const life = createLife({ wind, particles: ps, view: [W, H], seed: 4 });
  life.add(createCloudDrift({
    x: 0, y: 8, w: W * 2, h: 36, count: 7, speed: 4, kind: 'mix', size: [16, 34],
    colors: [DUSK[3], DUSK[4], WARM[3]], plane: STACK.planes[1], seed: 8,
  }));
  life.add(createBlades({ x: 8, y: 176, w: 48, colors: PINE.slice(2, 6), preset: 'grass', seed: 2, count: 10 }));
  life.add(createBlades({ x: 124, y: 178, w: 48, colors: PINE.slice(2, 6), preset: 'grass', seed: 6, count: 10 }));
  const lamp = life.add(createLamp({
    x: 25, y: 126, color: LAMP, intensity: 1.35, radius: 54, model: 'flame', important: true, name: 'lantern',
  }));
  return { life, ps, lamp };
}

const canvas = document.getElementById('view');
const baked = bake();
const world = createWorld(baked);

const scene = () => ({
  camera: { x: 0, y: 0 },
  enter(app) {
    app.renderer.setEnvironment(ENV);
    app.renderer.preloadPalette('dongtan');
    app.setLayers(baked);
  },
  update(dt) {
    world.life.update(dt, { x: 0, y: 0 });
    world.ps.update(dt);
  },
  render(r) {
    world.life.draw(r.batch, 0, r.camera);
    world.life.draw(r.batch, 1);
    world.ps.drawInto(r.batch);
    world.life.lights(r);
    r.addLight({ name: 'window-l', x: 36, y: 132, color: LAMP, intensity: 0.38, radius: 28, kind: 'point', soft: true });
    r.addLight({ name: 'window-r', x: 132, y: 130, color: hexToLinear(0xffc888), intensity: 0.32, radius: 26, kind: 'point', soft: true });
  },
});

const app = await createApp({
  canvas, width: W, height: H, seed: 7,
  scenes: { main: scene }, initial: 'main',
  rendererOptions: { depth: STACK.depth },
  input: { preset: 'menu' },
});
app.start();
