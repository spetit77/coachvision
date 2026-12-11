// Graphiques SVG légers (imprimables, sans dépendance)
import { num, esc } from './format.js';

const AXIS = '#94a3b8', GRID = '#e2e8f0', TEXT = '#475569';

function niceTicks(min, max, count = 5) {
  const span = max - min || 1;
  const step0 = span / count;
  const mag = 10 ** Math.floor(Math.log10(step0));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= step0) || mag * 10;
  const ticks = [];
  for (let v = Math.ceil(min / step) * step; v <= max + 1e-9; v += step) ticks.push(+v.toFixed(6));
  return ticks;
}

/**
 * Courbe(s) temporelle(s).
 * opts: { t, series:[{values, color, label, width}], bands:[{t0,t1,fill,label}], unit, height }
 */
export function lineChart({ t, series, bands = [], unit = '°', width = 760, height = 240, yMin, yMax }) {
  const m = { l: 44, r: 14, t: 14, b: 30 };
  const iw = width - m.l - m.r, ih = height - m.t - m.b;
  const all = series.flatMap((s) => s.values.filter((v) => v != null && isFinite(v)));
  if (!all.length || t.length < 2) return '<p class="muted">Données insuffisantes pour le graphique.</p>';
  let lo = yMin ?? Math.min(...all), hi = yMax ?? Math.max(...all);
  const pad = (hi - lo) * 0.08 || 5; lo -= pad; hi += pad;
  const t0 = t[0], t1 = t[t.length - 1];
  const X = (v) => m.l + ((v - t0) / (t1 - t0 || 1)) * iw;
  const Y = (v) => m.t + (1 - (v - lo) / (hi - lo)) * ih;
  let svg = `<svg class="chart" viewBox="0 0 ${width} ${height}" role="img" xmlns="http://www.w3.org/2000/svg">`;
  for (const b of bands) {
    svg += `<rect x="${X(b.t0).toFixed(1)}" y="${m.t}" width="${Math.max(1, X(b.t1) - X(b.t0)).toFixed(1)}" height="${ih}" fill="${b.fill}" />`;
    if (b.label) svg += `<text x="${((X(b.t0) + X(b.t1)) / 2).toFixed(1)}" y="${m.t + 12}" text-anchor="middle" font-size="10" font-weight="700" fill="${TEXT}">${esc(b.label)}</text>`;
  }
  for (const v of niceTicks(lo, hi, 5)) {
    svg += `<line x1="${m.l}" x2="${width - m.r}" y1="${Y(v).toFixed(1)}" y2="${Y(v).toFixed(1)}" stroke="${GRID}" />`;
    svg += `<text x="${m.l - 6}" y="${(Y(v) + 3).toFixed(1)}" text-anchor="end" font-size="10" fill="${TEXT}">${num(v, 0)}${unit}</text>`;
  }
  for (const v of niceTicks(t0, t1, 8)) {
    svg += `<text x="${X(v).toFixed(1)}" y="${height - 10}" text-anchor="middle" font-size="10" fill="${TEXT}">${num(v - t0, 0)} s</text>`;
  }
  svg += `<line x1="${m.l}" x2="${width - m.r}" y1="${m.t + ih}" y2="${m.t + ih}" stroke="${AXIS}" />`;
  for (const s of series) {
    let d = '', pen = false;
    s.values.forEach((v, i) => {
      if (v == null || !isFinite(v)) { pen = false; return; }
      d += `${pen ? 'L' : 'M'}${X(t[i]).toFixed(1)},${Y(v).toFixed(1)}`; pen = true;
    });
    svg += `<path d="${d}" fill="none" stroke="${s.color}" stroke-width="${s.width || 2}" stroke-linejoin="round" ${s.dash ? `stroke-dasharray="${s.dash}"` : ''}/>`;
  }
  svg += '</svg>';
  const legend = series.length > 1
    ? `<div class="chart-legend">${series.map((s) => `<span><i style="background:${s.color}"></i>${esc(s.label)}</span>`).join('')}</div>` : '';
  return svg + legend;
}

/** Histogramme par répétition. */
export function barChart({ labels, values, colors, unit = '', width = 760, height = 200, yMax, decimals = 0, ref }) {
  const m = { l: 44, r: 14, t: 18, b: 28 };
  const iw = width - m.l - m.r, ih = height - m.t - m.b;
  const fin = values.filter((v) => isFinite(v));
  if (!fin.length) return '<p class="muted">Données insuffisantes.</p>';
  const hi = yMax ?? Math.max(...fin) * 1.15;
  const Y = (v) => m.t + (1 - v / hi) * ih;
  const bw = Math.min(46, (iw / labels.length) * 0.62);
  let svg = `<svg class="chart" viewBox="0 0 ${width} ${height}" role="img" xmlns="http://www.w3.org/2000/svg">`;
  for (const v of niceTicks(0, hi, 4)) {
    svg += `<line x1="${m.l}" x2="${width - m.r}" y1="${Y(v).toFixed(1)}" y2="${Y(v).toFixed(1)}" stroke="${GRID}" />`;
    svg += `<text x="${m.l - 6}" y="${(Y(v) + 3).toFixed(1)}" text-anchor="end" font-size="10" fill="${TEXT}">${num(v, decimals)}</text>`;
  }
  if (ref && isFinite(ref.value)) {
    svg += `<line x1="${m.l}" x2="${width - m.r}" y1="${Y(ref.value).toFixed(1)}" y2="${Y(ref.value).toFixed(1)}" stroke="${ref.color || '#0f172a'}" stroke-dasharray="4 4" />`;
    svg += `<text x="${width - m.r}" y="${(Y(ref.value) - 4).toFixed(1)}" text-anchor="end" font-size="10" fill="${ref.color || '#0f172a'}">${esc(ref.label)}</text>`;
  }
  labels.forEach((lab, i) => {
    const cx = m.l + (iw / labels.length) * (i + 0.5);
    const v = values[i];
    if (isFinite(v)) {
      const c = Array.isArray(colors) ? colors[i] : typeof colors === 'function' ? colors(v, i) : colors;
      svg += `<rect x="${(cx - bw / 2).toFixed(1)}" y="${Y(v).toFixed(1)}" width="${bw.toFixed(1)}" height="${(m.t + ih - Y(v)).toFixed(1)}" rx="3" fill="${c}" />`;
      svg += `<text x="${cx.toFixed(1)}" y="${(Y(v) - 4).toFixed(1)}" text-anchor="middle" font-size="10" font-weight="700" fill="#0f172a">${num(v, decimals)}${unit}</text>`;
    }
    svg += `<text x="${cx.toFixed(1)}" y="${height - 9}" text-anchor="middle" font-size="10" fill="${TEXT}">${esc(lab)}</text>`;
  });
  svg += `<line x1="${m.l}" x2="${width - m.r}" y1="${m.t + ih}" y2="${m.t + ih}" stroke="${AXIS}" /></svg>`;
  return svg;
}

/** Évolution d'un score dans le temps (historique client). */
export function progressChart({ points, width = 760, height = 200, color = '#ff5a36' }) {
  if (points.length < 2) return '';
  const m = { l: 40, r: 16, t: 16, b: 30 };
  const iw = width - m.l - m.r, ih = height - m.t - m.b;
  const X = (i) => m.l + (i / (points.length - 1)) * iw;
  const Y = (v) => m.t + (1 - v / 100) * ih;
  let svg = `<svg class="chart" viewBox="0 0 ${width} ${height}" role="img" xmlns="http://www.w3.org/2000/svg">`;
  for (const v of [0, 25, 50, 75, 100]) {
    svg += `<line x1="${m.l}" x2="${width - m.r}" y1="${Y(v)}" y2="${Y(v)}" stroke="${GRID}" /><text x="${m.l - 6}" y="${Y(v) + 3}" text-anchor="end" font-size="10" fill="${TEXT}">${v}</text>`;
  }
  const d = points.map((p, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)},${Y(p.value).toFixed(1)}`).join('');
  svg += `<path d="${d}" fill="none" stroke="${color}" stroke-width="2.5" />`;
  points.forEach((p, i) => {
    svg += `<circle cx="${X(i).toFixed(1)}" cy="${Y(p.value).toFixed(1)}" r="${p.current ? 6 : 4}" fill="${p.current ? color : '#fff'}" stroke="${color}" stroke-width="2" />`;
    svg += `<text x="${X(i).toFixed(1)}" y="${(Y(p.value) - 10).toFixed(1)}" text-anchor="middle" font-size="10" font-weight="700" fill="#0f172a">${Math.round(p.value)}</text>`;
    svg += `<text x="${X(i).toFixed(1)}" y="${height - 10}" text-anchor="middle" font-size="10" fill="${TEXT}">${esc(p.label)}</text>`;
  });
  return svg + '</svg>';
}

/** Jauge circulaire de score. */
export function gauge(score, color, size = 132) {
  const r = 52, c = 2 * Math.PI * r;
  const v = isFinite(score) ? Math.max(0, Math.min(100, score)) : 0;
  return `<svg class="gauge" viewBox="0 0 132 132" width="${size}" height="${size}" xmlns="http://www.w3.org/2000/svg">
    <circle cx="66" cy="66" r="${r}" fill="none" stroke="currentColor" stroke-opacity="0.12" stroke-width="12"/>
    <circle cx="66" cy="66" r="${r}" fill="none" stroke="${color}" stroke-width="12" stroke-linecap="round"
      stroke-dasharray="${((v / 100) * c).toFixed(1)} ${c.toFixed(1)}" transform="rotate(-90 66 66)"/>
    <text x="66" y="72" text-anchor="middle" font-size="36" font-weight="800" fill="currentColor" font-family="Barlow Condensed, Inter, sans-serif">${isFinite(score) ? Math.round(score) : '—'}</text>
    <text x="66" y="92" text-anchor="middle" font-size="11" fill="currentColor" fill-opacity="0.6">/ 100</text>
  </svg>`;
}
