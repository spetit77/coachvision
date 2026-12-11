// Dessin de la surcouche de coaching : squelette, angles, ligne d'aplomb, trajectoire, HUD
import { SIDE_IDX } from './geometry.js?v=4';

export const ACCENT = '#FFC107'; // jaune Steven Coaching
const CONNECTIONS = [
  [11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24],
  [23, 25], [25, 27], [27, 29], [29, 31], [27, 31], [24, 26], [26, 28], [28, 30], [30, 32], [28, 32],
];
const JOINTS = [0, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32];
const LEFT = new Set([7, 9, 11, 13, 15, 17, 19, 21, 23, 25, 27, 29, 31]);
const RIGHT = new Set([8, 10, 12, 14, 16, 18, 20, 22, 24, 26, 28, 30, 32]);

/** pt(j) → [x, y] déjà mis à l'échelle, ou null. */
export function drawSkeleton(ctx, pt, { lw = 4, side = 'both', color = ACCENT, dim = 'rgba(255,255,255,0.4)' } = {}) {
  const isMain = (j) => side === 'both' || (side === 'left' ? !RIGHT.has(j) : !LEFT.has(j));
  ctx.save();
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (const pass of [false, true]) {
    for (const [a, b] of CONNECTIONS) {
      const main = isMain(a) && isMain(b);
      if (main !== pass) continue;
      const A = pt(a), B = pt(b);
      if (!A || !B) continue;
      ctx.strokeStyle = main ? color : dim;
      ctx.lineWidth = main ? lw : lw * 0.65;
      ctx.beginPath(); ctx.moveTo(A[0], A[1]); ctx.lineTo(B[0], B[1]); ctx.stroke();
    }
  }
  for (const j of JOINTS) {
    const P = pt(j);
    if (!P) continue;
    const main = isMain(j);
    ctx.beginPath();
    ctx.arc(P[0], P[1], main ? lw * 0.95 : lw * 0.6, 0, Math.PI * 2);
    ctx.fillStyle = main ? '#fff' : 'rgba(255,255,255,0.55)';
    ctx.fill();
    if (main) { ctx.lineWidth = lw * 0.45; ctx.strokeStyle = color; ctx.stroke(); }
  }
  ctx.restore();
}

export function pill(ctx, x, y, text, { size = 16, bg = 'rgba(10,15,26,0.85)', fg = '#fff', align = 'center' } = {}) {
  ctx.save();
  ctx.font = `700 ${size}px Manrope, system-ui, sans-serif`;
  const w = ctx.measureText(text).width + size * 0.9, h = size * 1.55;
  const x0 = align === 'center' ? x - w / 2 : align === 'right' ? x - w : x;
  ctx.fillStyle = bg;
  roundRect(ctx, x0, y - h / 2, w, h, h / 2); ctx.fill();
  ctx.fillStyle = fg; ctx.textBaseline = 'middle'; ctx.textAlign = 'center';
  ctx.fillText(text, x0 + w / 2, y + 1);
  ctx.restore();
}

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}

function drawAngle(ctx, A, B, C, value, { r = 30, size = 16, color = ACCENT }) {
  if (!A || !B || !C || !isFinite(value)) return;
  const a1 = Math.atan2(A[1] - B[1], A[0] - B[0]);
  const a2 = Math.atan2(C[1] - B[1], C[0] - B[0]);
  let d = a2 - a1;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  ctx.save();
  ctx.beginPath(); ctx.moveTo(B[0], B[1]);
  ctx.arc(B[0], B[1], r, a1, a1 + d, d < 0); ctx.closePath();
  ctx.fillStyle = 'rgba(255,193,7,0.26)'; ctx.fill();
  ctx.lineWidth = Math.max(1.5, r / 14); ctx.strokeStyle = color;
  ctx.beginPath(); ctx.arc(B[0], B[1], r, a1, a1 + d, d < 0); ctx.stroke();
  const bis = a1 + d / 2 + Math.PI;
  pill(ctx, B[0] + Math.cos(bis) * r * 1.9, B[1] + Math.sin(bis) * r * 1.9, `${Math.round(value)}°`, { size, bg: color });
  ctx.restore();
}

function nearValid(track, i, w = 4) {
  for (let k = Math.max(0, i - w); k <= Math.min(track.N - 1, i + w); k++) if (track.valid[k]) return true;
  return false;
}

/**
 * Surcouche complète pour l'image i.
 * cur = { track, metrics, side, ex } ; k = facteur d'échelle (pixels vidéo → pixels canvas).
 */
export function drawOverlay(ctx, cur, i, { k = 1, angles = true, trail = true, plumb = true, baseSize } = {}) {
  const { track, metrics, side, ex } = cur;
  if (i < 0 || i >= track.N || !nearValid(track, i)) return;
  const W = track.width * k, H = track.height * k;
  const base = baseSize || Math.max(W, H);
  const lw = Math.max(2, base / 260);
  const font = Math.max(11, Math.round(base / 62));
  const pt = (j) => { const x = track.X[j][i], y = track.Y[j][i]; return isFinite(x) ? [x * k, y * k] : null; };
  const named = (n, s = side, idx = i) => {
    const pair = SIDE_IDX[n];
    const get = (j) => [track.X[j][idx] * k, track.Y[j][idx] * k];
    if (s === 'left') return get(pair[0]);
    if (s === 'right') return get(pair[1]);
    const a = get(pair[0]), b = get(pair[1]);
    return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  };

  // Ligne d'aplomb au milieu du pied
  if (plumb && ex.plumb) {
    const heel = named('heel'), toe = named('toe');
    const x = (heel[0] + toe[0]) / 2;
    if (isFinite(x)) {
      ctx.save();
      ctx.setLineDash([lw * 2.5, lw * 2.5]); ctx.lineWidth = Math.max(1, lw * 0.45);
      ctx.strokeStyle = 'rgba(255,255,255,0.55)';
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke();
      ctx.restore();
      pill(ctx, x, H - font * 1.6, "ligne d'aplomb", { size: font * 0.75, bg: 'rgba(10,15,26,0.72)' });
    }
  }

  // Trajectoire du point suivi (1,5 s)
  if (trail) {
    const n = Math.round(1.5 * track.fps);
    ctx.save(); ctx.lineCap = 'round';
    let prev = null;
    for (let q = Math.max(0, i - n); q <= i; q++) {
      const P = named(ex.velocityPoint, side, q);
      if (prev && isFinite(P[0])) {
        const a = 1 - (i - q) / n;
        ctx.strokeStyle = `rgba(230,236,245,${(0.15 + 0.85 * a).toFixed(3)})`;
        ctx.lineWidth = lw * (0.4 + 0.8 * a);
        ctx.beginPath(); ctx.moveTo(prev[0], prev[1]); ctx.lineTo(P[0], P[1]); ctx.stroke();
      }
      prev = P;
    }
    ctx.restore();
  }

  drawSkeleton(ctx, pt, { lw, side });

  if (angles) {
    for (const o of ex.overlay || []) {
      let s = o.side || side;
      if (s === 'auto') {
        const kl = metricAt(track, i, 'left'), kr = metricAt(track, i, 'right');
        s = kl <= kr ? 'left' : 'right';
      }
      const [a, b, c] = o.joint;
      drawAngle(ctx, named(a, s), named(b, s), named(c, s), metrics[o.metric]?.[i], { r: base / 26, size: font, color: ACCENT });
    }
  }
}

// Angle du genou d'un côté (pour l'affichage automatique de la jambe avant en fente)
function metricAt(track, i, s) {
  const j = s === 'left' ? 0 : 1;
  const P = (n) => [track.X[SIDE_IDX[n][j]][i], track.Y[SIDE_IDX[n][j]][i]];
  const a = P('hip'), b = P('knee'), c = P('ankle');
  const v1 = [a[0] - b[0], a[1] - b[1]], v2 = [c[0] - b[0], c[1] - b[1]];
  return Math.acos((v1[0] * v2[0] + v1[1] * v2[1]) / (Math.hypot(...v1) * Math.hypot(...v2)));
}

/** Panneau d'information incrusté (export vidéo). */
export function drawHud(ctx, W, H, info) {
  const s = Math.max(W, H) / 1280;
  const pad = 18 * s, w = 300 * s;
  const lines = info.metrics || [];
  const h = (128 + lines.length * 30 + (info.checks?.length ? 16 + info.checks.length * 26 : 0)) * s;
  ctx.save();
  ctx.fillStyle = 'rgba(10,15,26,0.86)';
  roundRect(ctx, pad, pad, w, h, 14 * s); ctx.fill();
  ctx.fillStyle = ACCENT; ctx.fillRect(pad, pad + 14 * s, 4 * s, 26 * s);
  ctx.fillStyle = '#fff'; ctx.textBaseline = 'alphabetic';
  ctx.font = `800 ${24 * s}px Saira, Manrope, sans-serif`;
  ctx.fillText(info.title.toUpperCase(), pad + 16 * s, pad + 36 * s);
  ctx.font = `600 ${13 * s}px Manrope, sans-serif`; ctx.fillStyle = '#9AA6B8';
  ctx.fillText(info.subtitle || '', pad + 16 * s, pad + 56 * s);
  ctx.font = `800 ${40 * s}px Saira, Manrope, sans-serif`; ctx.fillStyle = '#fff';
  ctx.fillText(`${info.rep}/${info.total}`, pad + 16 * s, pad + 102 * s);
  ctx.font = `600 ${13 * s}px Manrope, sans-serif`; ctx.fillStyle = '#9AA6B8';
  ctx.fillText('RÉPÉTITION', pad + 16 * s, pad + 118 * s);
  if (isFinite(info.score)) {
    ctx.textAlign = 'right';
    ctx.font = `800 ${40 * s}px Saira, Manrope, sans-serif`; ctx.fillStyle = info.scoreColor || '#fff';
    ctx.fillText(String(info.score), pad + w - 16 * s, pad + 102 * s);
    ctx.font = `600 ${13 * s}px Manrope, sans-serif`; ctx.fillStyle = '#9AA6B8';
    ctx.fillText('SCORE RÉP.', pad + w - 16 * s, pad + 118 * s);
    ctx.textAlign = 'left';
  }
  let y = pad + 150 * s;
  ctx.font = `500 ${15 * s}px Manrope, sans-serif`;
  for (const m of lines) {
    ctx.fillStyle = '#E6ECF5'; ctx.textAlign = 'left'; ctx.fillText(m.label, pad + 16 * s, y);
    ctx.fillStyle = '#fff'; ctx.textAlign = 'right'; ctx.font = `700 ${15 * s}px Manrope, sans-serif`;
    ctx.fillText(m.value, pad + w - 16 * s, y);
    ctx.font = `500 ${15 * s}px Manrope, sans-serif`;
    y += 30 * s;
  }
  if (info.checks?.length) {
    y += 8 * s;
    ctx.font = `500 ${13 * s}px Manrope, sans-serif`;
    for (const c of info.checks) {
      ctx.fillStyle = c.color; ctx.beginPath(); ctx.arc(pad + 22 * s, y - 5 * s, 5 * s, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.textAlign = 'left'; ctx.fillText(c.label, pad + 36 * s, y);
      y += 26 * s;
    }
  }
  if (info.phase) {
    ctx.textAlign = 'left';
    pill(ctx, pad, pad + h + 24 * s, info.phase, { size: 15 * s, bg: ACCENT, align: 'left' });
  }
  ctx.restore();
}
