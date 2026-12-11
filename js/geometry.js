// Outils géométriques et statistiques (sans dépendance au DOM)

export const RAD = 180 / Math.PI;

// Indices MediaPipe Pose (33 points) : [gauche, droite]
export const SIDE_IDX = {
  nose: [0, 0],
  mouth: [9, 10],
  ear: [7, 8],
  shoulder: [11, 12],
  elbow: [13, 14],
  wrist: [15, 16],
  hip: [23, 24],
  knee: [25, 26],
  ankle: [27, 28],
  heel: [29, 30],
  toe: [31, 32],
};

/** Angle (en degrés) au sommet b formé par les points a-b-c. */
export function angle3(a, b, c) {
  const v1x = a[0] - b[0], v1y = a[1] - b[1];
  const v2x = c[0] - b[0], v2y = c[1] - b[1];
  const d = Math.hypot(v1x, v1y) * Math.hypot(v2x, v2y);
  if (!d || !isFinite(d)) return NaN;
  const cos = Math.max(-1, Math.min(1, (v1x * v2x + v1y * v2y) / d));
  return Math.acos(cos) * RAD;
}

/** Inclinaison d'un segment par rapport à la verticale montante (0° = vertical vers le haut). */
export function inclUp(from, to) {
  const dx = to[0] - from[0], dy = from[1] - to[1];
  return Math.atan2(Math.abs(dx), dy) * RAD;
}

/** Inclinaison d'un segment par rapport à la verticale descendante (0° = vertical vers le bas). */
export function inclDown(from, to) {
  const dx = to[0] - from[0], dy = to[1] - from[1];
  return Math.atan2(Math.abs(dx), dy) * RAD;
}

/** Inclinaison signée : positive si le segment penche dans le sens où regarde l'athlète. */
export function signedIncl(from, to, facing) {
  const dx = (to[0] - from[0]) * facing, dy = from[1] - to[1];
  return Math.atan2(dx, dy) * RAD;
}

export function dist(a, b) {
  return Math.hypot(a[0] - b[0], a[1] - b[1]);
}

/** Remplit les trous (NaN) par interpolation linéaire. */
export function interpGaps(src) {
  const n = src.length;
  const a = Float64Array.from(src);
  let first = -1;
  for (let i = 0; i < n; i++) if (isFinite(a[i])) { first = i; break; }
  if (first < 0) return a;
  for (let i = 0; i < first; i++) a[i] = a[first];
  let last = first;
  for (let i = first + 1; i < n; i++) {
    if (isFinite(a[i])) {
      if (i - last > 1) {
        for (let k = last + 1; k < i; k++) a[k] = a[last] + (a[i] - a[last]) * (k - last) / (i - last);
      }
      last = i;
    }
  }
  for (let i = last + 1; i < n; i++) a[i] = a[last];
  return a;
}

/** Lissage par moyenne mobile triangulaire centrée (demi-fenêtre hw). */
export function smooth(src, hw) {
  const n = src.length;
  if (hw < 1) return Float64Array.from(src);
  const out = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    let s = 0, c = 0;
    const k0 = Math.max(0, i - hw), k1 = Math.min(n - 1, i + hw);
    for (let k = k0; k <= k1; k++) {
      const v = src[k];
      if (isFinite(v)) { const w = hw + 1 - Math.abs(k - i); s += v * w; c += w; }
    }
    out[i] = c ? s / c : NaN;
  }
  return out;
}

const finite = (arr) => Array.prototype.filter.call(arr, (v) => isFinite(v));

export function percentile(arr, p) {
  const a = finite(arr).sort((x, y) => x - y);
  if (!a.length) return NaN;
  const idx = (p / 100) * (a.length - 1);
  const lo = Math.floor(idx), hi = Math.ceil(idx);
  return a[lo] + (a[hi] - a[lo]) * (idx - lo);
}

export const median = (arr) => percentile(arr, 50);

export function mean(arr) {
  const a = finite(arr);
  return a.length ? a.reduce((s, v) => s + v, 0) / a.length : NaN;
}

export function std(arr) {
  const a = finite(arr);
  if (a.length < 2) return 0;
  const m = mean(a);
  return Math.sqrt(a.reduce((s, v) => s + (v - m) ** 2, 0) / (a.length - 1));
}

export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
