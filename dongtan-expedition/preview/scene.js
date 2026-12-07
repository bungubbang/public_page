// The existing forest painting is the picture. pixelcore only lays light and
// motion on it: warm shafts, fireflies, drifting leaves. No palette snap.
import {
  createApp, setFrame, withUrlEnv, mergeEnv, hexToLinear,
  bakeScene, layerStack,
  createParticles,
} from './assets/engine/pixelcore.js';

const canvas = document.getElementById('view');
await new Promise((resolve) => {
  const ready = () => {
    const box = canvas.getBoundingClientRect();
    if (box.width > 2 && box.height > 2) resolve();
    else requestAnimationFrame(ready);
  };
  requestAnimationFrame(ready);
});
const box = canvas.getBoundingClientRect();
const W = Math.max(1, Math.round(box.width));
const H = Math.max(1, Math.round(box.height));
globalThis.__previewSize = { W, H, inner: [window.innerWidth, window.innerHeight] };
setFrame(W, H);

const photo = await loadCover('../assets/forest.png', W, H);

const STACK = layerStack({
  planes: [{ name: 'far', z: 0.8 }],
  near: [],
  haze: { color: [0.16, 0.14, 0.1], from: 0, to: 0, daylight: false },
});

function bake() {
  return bakeScene({
    seed: 11,
    view: [W, H],
    layers: STACK.layers,
    stages: [{
      name: 'forest',
      paint(ctx) {
        const layer = ctx.layers.far;
        layer.brush({ z: 0.8, occ: 0, emis: 0, mat: { unlit: true } });
        const px = photo.data;
        for (let y = 0; y < H; y += 1) {
          for (let x = 0; x < W; x += 1) {
            const i = (y * W + x) * 4;
            layer.put(x, y, (px[i] << 16) | (px[i + 1] << 8) | px[i + 2]);
          }
        }
      },
    }],
  });
}

const ENV = withUrlEnv(mergeEnv({
  palette: null,
  sky: { top: [0.05, 0.07, 0.06], bottom: [0.08, 0.1, 0.08], gain: 1 },
  fog: { density: 0 },
  grade: { exposure: 1, contrast: 1, saturation: 1, dither: 0 },
  sun: { intensity: 0.15, color: [1, 0.9, 0.75], cookie: { contrast: 0 } },
  bloom: { threshold: 0.82, intensity: 0.7, radius: 5, halo: 0 },
  lights: { dither: 0, wobble: 0 },
  shafts: {
    mode: 'parallel',
    dir: [0.22, 1],
    color: hexToLinear(0xffe0b0),
    intensity: 0.28,
    sky: 0,
    levels: 3,
    gain: 1,
    source: { x: 0.72, y: 0.02, radius: 0.18, radiusY: 0.55, power: 1.4 },
  },
}));

const ps = createParticles({ capacity: 180, seed: 11 });
const firefly = ps.define({
  rate: 14,
  spread: 360,
  speed: [3, 10],
  life: [4, 8],
  wander: 16,
  wind: 0.3,
  size: [2, 2],
  colors: [0xfff1c4, 0xffc56a],
  alpha: [0, 0.95, 0.85, 0],
  emissive: [1, 0.65],
  blend: 'add',
  area: [W, Math.round(H * 0.72)],
});
const leaf = ps.define({
  rate: 5,
  angle: 100,
  spread: 28,
  speed: [10, 22],
  life: [6, 10],
  gravity: 8,
  wind: 1.1,
  size: [2, 2],
  colors: [0x6e8f45, 0xc6a15a, 0x3f5c34],
  alpha: [0, 0.9, 0.75, 0],
  blend: 'solid',
  area: [W, 24],
});
ps.emitter(firefly, W * 0.5, H * 0.34);
ps.emitter(leaf, W * 0.5, 8);

const baked = bake();
let clock = 0;

const scene = () => ({
  camera: { x: 0, y: 0 },
  enter(app) {
    app.renderer.setEnvironment(ENV);
    app.setLayers(baked);
  },
  update(dt) {
    clock += dt;
    globalThis.__clock = clock;
    ps.update(dt);
  },
  render(r) {
    ps.drawInto(r.batch, r.fx);
    const t = clock;
    for (let i = 0; i < 14; i += 1) {
      const x = Math.round((W * ((i * 37) % 100) / 100 + t * (12 + i * 0.6)) % (W - 4));
      const y = Math.round(18 + ((i * 47 + Math.sin(t * 0.8 + i) * 22 + t * 8) % (H * 0.46)));
      r.ui.rect(x, y, 3, 3, i % 2 ? 0xfff0c0 : 0xffc56a, 0.95);
    }
    for (let i = 0; i < 8; i += 1) {
      const x = Math.round((i * 70 + t * 16) % (W - 3));
      const y = Math.round((t * (10 + i) + i * 36) % (H * 0.62));
      r.ui.rect(x, y, 2, 3, 0x7ea04a, 0.9);
    }
  },
});

const app = await createApp({
  canvas,
  width: W,
  height: H,
  seed: 11,
  scenes: { main: scene },
  initial: 'main',
  rendererOptions: { depth: STACK.depth },
  input: { preset: 'menu' },
});
app.start();

async function loadCover(src, w, h) {
  const img = new Image();
  img.src = src;
  await img.decode();
  const scratch = document.createElement('canvas');
  scratch.width = w;
  scratch.height = h;
  const g = scratch.getContext('2d', { willReadFrequently: true });
  const ir = img.width / img.height;
  const vr = w / h;
  let sx = 0, sy = 0, sw = img.width, sh = img.height;
  if (ir > vr) {
    sw = img.height * vr;
    sx = (img.width - sw) * 0.5;
  } else {
    sh = img.width / vr;
    sy = (img.height - sh) * 0.28;
  }
  g.drawImage(img, sx, sy, sw, sh, 0, 0, w, h);
  return g.getImageData(0, 0, w, h);
}
