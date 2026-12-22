// Hand, face and person tracking. Lives on the extension's own origin, where the bundled
// MediaPipe runtime is allowed to run. The page's security policy pins every request to
// the extension itself, so frames cannot leave the browser.
import { HandLandmarker, FaceLandmarker, ImageSegmenter } from '../vendor/vision_bundle.mjs';
const url = (f) => new URL('../vendor/' + f, import.meta.url).href;
const fileset = { wasmLoaderPath: url('vision_wasm_internal.js'), wasmBinaryPath: url('vision_wasm_internal.wasm') };
const ports = new Set();
let models = null, failed = null, lastTs = 0;

const ticker = new Worker('ticker.js');
// Each tick waits for the page's answer to the last one, so a slow computer gets fewer frames, not a backlog.
ticker.onmessage = () => { const t = performance.now(); for (const p of ports) if (p.on && (!p.owed || t - p.owed > 1000)) { p.owed = t; p.postMessage({ t: 'tick' }); } };
const clock = () => ticker.postMessage([...ports].some((p) => p.on));

const segmenter = (delegate) => ImageSegmenter.createFromOptions(fileset, { baseOptions: { modelAssetPath: url('selfie_segmentation_landscape.tflite'), delegate }, runningMode: 'VIDEO', outputConfidenceMasks: true, outputCategoryMask: false });
const make = async (delegate) => {
  const base = (f) => ({ modelAssetPath: url(f), delegate });
  const hands = await HandLandmarker.createFromOptions(fileset, { baseOptions: base('hand_landmarker.task'), runningMode: 'VIDEO', numHands: 2, minHandDetectionConfidence: 0.5, minTrackingConfidence: 0.5 });
  const face = await FaceLandmarker.createFromOptions(fileset, { baseOptions: base('face_landmarker.task'), runningMode: 'VIDEO', numFaces: 1 });
  const seg = await segmenter(delegate);
  return { hands, face, seg, delegate };
};
const boot = (async () => {
  try { models = await make('GPU'); warm(); }
  catch (e) { console.warn('GPU tracking unavailable, using CPU', e); models = await make('CPU'); warm(); }
  for (const p of ports) p.postMessage({ t: 'ready', delegate: models.delegate });
})().catch((e) => { failed = String(e && e.message || e); console.error(e); for (const p of ports) p.postMessage({ t: 'error', msg: 'Hand tracking could not start on this computer. Shortcuts and buttons still work.' }); });

// First run compiles everything; do it before the user's first gesture, not during it.
function warm() { const c = new OffscreenCanvas(640, 360); c.getContext('2d').fillRect(0, 0, 640, 360); run(c, { hands: true, face: true, seg: true }); }

// Some graphics drivers return an empty person mask. If a face is plainly there but the mask says
// nobody is, move that one model to the processor.
let odd = 0, swapping = false;
async function check(out) {
  if (models.segCPU || swapping || !out.face || !out.mask) return;
  const { data, w, h } = out.mask, f = out.face; let n = 0, on = 0;
  for (const i of [1, 4, 6, 50, 280, 9, 152, 10]) { const x = Math.floor(f[i * 3] * w), y = Math.floor(f[i * 3 + 1] * h); if (x < 0 || y < 0 || x >= w || y >= h) continue; n++; if (data[y * w + x] > 90) on++; }
  odd = n > 4 && on < n * 0.35 ? odd + 1 : 0;
  if (odd < 3) return;
  swapping = true;
  try { const seg = await segmenter('CPU'); models.seg.close(); models.seg = seg; models.segCPU = true; console.warn('Person mask moved to the processor'); } catch (e) { console.error(e); models.segCPU = true; }
  swapping = false;
}
const flat = (lm) => { const a = new Float32Array(lm.length * 3); lm.forEach((q, i) => { a[i * 3] = q.x; a[i * 3 + 1] = q.y; a[i * 3 + 2] = q.z; }); return a; };
function run(img, need) {
  const ts = (lastTs = Math.max(lastTs + 1, performance.now()));
  const out = { t: 'res', hands: [], face: null, mask: null };
  if (need.hands) out.hands = models.hands.detectForVideo(img, ts).landmarks.map(flat);
  if (need.face) { const f = models.face.detectForVideo(img, ts).faceLandmarks[0]; if (f) out.face = flat(f); }
  if (need.seg) models.seg.segmentForVideo(img, ts, (r) => {
    const m = r.confidenceMasks[r.confidenceMasks.length - 1], f = m.getAsFloat32Array(), w = m.width, h = m.height, k = w > 400 ? 2 : 1;
    const W = Math.floor(w / k), H = Math.floor(h / k), d = new Uint8Array(W * H);
    for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i++) d[i] = f[y * k * w + x * k] * 255;
    out.mask = { data: d, w: W, h: H };
  });
  return out;
}

const serve = (port) => {
  ports.add(port); port.on = false;
  port.onmessage = ({ data: d }) => {
    if (d.t === 'run') { port.on = d.on; clock(); }
    else if (d.t === 'tock') port.owed = 0;
    else if (d.t === 'frame') {
      let r = { t: 'res', hands: [], face: null, mask: null };
      try { if (models) { r = run(d.bmp, d.need); check(r); } } catch (e) { console.error(e); }
      d.bmp.close(); r.id = d.id;
      const move = [...r.hands.map((h) => h.buffer)]; if (r.face) move.push(r.face.buffer); if (r.mask) move.push(r.mask.data.buffer);
      port.postMessage(r, move);
    }
  };
  if (models) port.postMessage({ t: 'ready', delegate: models.delegate });
  if (failed) port.postMessage({ t: 'error', msg: 'Hand tracking could not start on this computer. Shortcuts and buttons still work.' });
};
const own = location.origin;
window.addEventListener('message', (e) => {
  if (e.source === window.parent && (e.origin === 'https://meet.google.com' || e.origin === own) && e.data === 'mcm-port' && e.ports[0]) serve(e.ports[0]);
});
window.parent.postMessage('mcm-engine-up', '*');
