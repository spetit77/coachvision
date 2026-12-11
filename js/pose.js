// Intégration MediaPipe Pose Landmarker (Google) — chargé depuis le CDN, exécuté localement (WebAssembly / GPU)

const VER = '0.10.14';
const BASE = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${VER}`;
const MODELS = {
  lite: 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task',
  full: 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/1/pose_landmarker_full.task',
  heavy: 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_heavy/float16/1/pose_landmarker_heavy.task',
};

export const QUALITY = {
  precise: { label: 'Précision maximale', detail: 'Modèle Heavy · 30 images/s · plus lent', model: 'heavy', fps: 30 },
  standard: { label: 'Standard', detail: 'Modèle Full · 30 images/s · recommandé', model: 'full', fps: 30 },
  fast: { label: 'Rapide', detail: 'Modèle Lite · 15 images/s', model: 'lite', fps: 15 },
};

let visionMod = null, fileset = null, lastTs = 0;
const cache = {};

async function lib() {
  if (!visionMod) visionMod = await import(`${BASE}/vision_bundle.mjs`);
  if (!fileset) fileset = await visionMod.FilesetResolver.forVisionTasks(`${BASE}/wasm`);
  return visionMod;
}

export async function loadLandmarker(model = 'full') {
  if (cache[model]) return cache[model];
  const v = await lib();
  const make = (delegate) => v.PoseLandmarker.createFromOptions(fileset, {
    baseOptions: { modelAssetPath: MODELS[model], delegate },
    runningMode: 'VIDEO',
    numPoses: 1,
    minPoseDetectionConfidence: 0.5,
    minPosePresenceConfidence: 0.5,
    minTrackingConfidence: 0.5,
  });
  try { cache[model] = await make('GPU'); }
  catch (e) { console.warn('GPU indisponible, bascule sur le CPU', e); cache[model] = await make('CPU'); }
  return cache[model];
}

/** Horodatage strictement croissant exigé par MediaPipe en mode VIDEO. */
export function nextTs() {
  lastTs = Math.max(performance.now(), lastTs + 1);
  return lastTs;
}

export function seek(video, t) {
  return new Promise((resolve) => {
    if (Math.abs(video.currentTime - t) < 1e-4 && video.readyState >= 2) return resolve();
    const done = () => { video.removeEventListener('seeked', done); resolve(); };
    video.addEventListener('seeked', done);
    video.currentTime = t;
  });
}

/** Charge une vidéo dans un élément <video> hors écran et garantit une durée exploitable. */
export async function loadVideoElement(url) {
  const video = document.createElement('video');
  video.muted = true; video.playsInline = true; video.preload = 'auto'; video.crossOrigin = 'anonymous';
  video.src = url;
  await new Promise((res, rej) => {
    video.addEventListener('loadeddata', res, { once: true });
    video.addEventListener('error', () => rej(new Error('Impossible de lire cette vidéo (format non pris en charge par le navigateur).')), { once: true });
  });
  await ensureDuration(video);
  return video;
}

/** Les vidéos enregistrées par MediaRecorder ont parfois une durée « Infinity » : on force son calcul. */
export async function ensureDuration(video) {
  if (isFinite(video.duration) && video.duration > 0) return video.duration;
  await new Promise((res) => {
    const h = () => { if (isFinite(video.duration)) { video.removeEventListener('durationchange', h); res(); } };
    video.addEventListener('durationchange', h);
    video.currentTime = 1e101;
    setTimeout(res, 4000);
  });
  await seek(video, 0);
  return video.duration;
}

/**
 * Analyse image par image : positionne la vidéo à chaque pas de temps et détecte la pose.
 * Les coordonnées sont stockées en pixels de la vidéo.
 */
export async function processVideo(video, { model = 'full', fps = 30, start = 0, end, onProgress, onFrame, isCancelled } = {}) {
  const lm = await loadLandmarker(model);
  const W = video.videoWidth, H = video.videoHeight;
  end = Math.min(end ?? video.duration, video.duration);
  const step = 1 / fps;
  const total = Math.max(1, Math.floor((end - start) / step) + 1);
  const frames = [];
  for (let k = 0; k < total; k++) {
    if (isCancelled?.()) throw new Error('Analyse annulée.');
    const t = Math.min(end - 0.001, start + k * step);
    await seek(video, t);
    const res = lm.detectForVideo(video, nextTs());
    const p = res.landmarks?.[0];
    frames.push({ t, lm: p ? p.map((q) => [q.x * W, q.y * H, q.z * W, q.visibility ?? 1]) : null });
    if (k % 3 === 0) onProgress?.(k / total, k, total);
    onFrame?.(frames[frames.length - 1], k);
  }
  onProgress?.(1, total, total);
  return { frames, width: W, height: H, fps, duration: end - start, start };
}

/** Détection en direct (aperçu webcam). */
export async function detectLive(video, model = 'lite') {
  const lm = await loadLandmarker(model);
  const res = lm.detectForVideo(video, nextTs());
  return res.landmarks?.[0] || null;
}
