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
    let timer = 0;
    const done = () => { clearTimeout(timer); video.removeEventListener('seeked', done); resolve(); };
    video.addEventListener('seeked', done);
    timer = setTimeout(done, 4000); // garde-fou : certains navigateurs mobiles n'émettent pas toujours « seeked »
    video.currentTime = t;
  });
}

export const VIDEO_ERROR = 'Impossible de lire cette vidéo dans ce navigateur. Sur iPhone, essayez Safari ; ailleurs, réglez l’iPhone sur Réglages › Appareil photo › Formats › « Le plus compatible » (H.264) puis refilmez, ou exportez la vidéo en MP4.';

/**
 * Prépare un élément <video> jusqu'à l'état voulu (1 = métadonnées, 2 = image affichable).
 * Safari iOS ne charge rien tant qu'on ne le demande pas explicitement : on appelle load(),
 * puis, si besoin, une lecture muette immédiatement mise en pause pour forcer le décodage.
 */
export function readyVideo(video, minState = 1, timeoutMs = 30000) {
  video.muted = true; video.defaultMuted = true; video.playsInline = true;
  video.setAttribute('muted', ''); video.setAttribute('playsinline', ''); video.setAttribute('webkit-playsinline', '');
  video.preload = 'auto';
  return new Promise((resolve, reject) => {
    if (video.readyState >= minState) return resolve(video);
    const evs = ['loadedmetadata', 'loadeddata', 'canplay', 'durationchange'];
    let kick = 0, limit = 0;
    const cleanup = () => { evs.forEach((e) => video.removeEventListener(e, check)); video.removeEventListener('error', fail); clearTimeout(kick); clearTimeout(limit); };
    const check = () => {
      if (video.readyState < minState) return;
      cleanup();
      if (!video.paused) video.pause();
      resolve(video);
    };
    const fail = () => { cleanup(); reject(new Error(VIDEO_ERROR)); };
    evs.forEach((e) => video.addEventListener(e, check));
    video.addEventListener('error', fail);
    kick = setTimeout(() => { // iOS : lecture muette pour débloquer le chargement
      const p = video.play();
      if (p?.then) p.then(() => { video.pause(); check(); }).catch(() => {});
    }, 1200);
    limit = setTimeout(() => { cleanup(); reject(new Error('La vidéo met trop de temps à se charger. Réessayez avec une vidéo plus courte ou en qualité HD (1080p) plutôt que 4K.')); }, timeoutMs);
    try { video.load(); } catch (e) { /* ignore */ }
  });
}

/** Charge une vidéo pour l'analyse et garantit une durée exploitable.
 *  L'élément est rattaché (invisible) à la page : Safari iOS ne décode pas les images d'une vidéo détachée. */
export async function loadVideoElement(url) {
  let holder = document.getElementById('cv-video-holder');
  if (!holder) {
    holder = document.createElement('div');
    holder.id = 'cv-video-holder';
    holder.setAttribute('aria-hidden', 'true');
    holder.style.cssText = 'position:fixed;left:0;top:0;width:2px;height:2px;overflow:hidden;opacity:0.01;pointer-events:none;z-index:-1';
    document.body.appendChild(holder);
  }
  while (holder.children.length >= 2) holder.firstElementChild.remove();
  const video = document.createElement('video');
  video.style.cssText = 'width:2px;height:2px';
  holder.appendChild(video);
  video.src = url;
  await readyVideo(video, 2);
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
