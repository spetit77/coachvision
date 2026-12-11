// Mise en forme française des nombres, dates et niveaux

const nfCache = {};
const nf = (d) => (nfCache[d] ??= new Intl.NumberFormat('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d }));

export const num = (v, d = 1) => (isFinite(v) ? nf(d).format(v) : '—');
export const fDeg = (v) => (isFinite(v) ? `${Math.round(v)}°` : '—');
export const fSec = (v) => (isFinite(v) ? `${num(v, 1)} s` : '—');
export const fCm = (v) => (isFinite(v) ? `${num(v, 1)} cm` : '—');
export const fPct = (v) => (isFinite(v) ? `${Math.round(v)} %` : '—');
export const fVel = (v) => (isFinite(v) ? `${num(v, 2)} m/s` : '—');

export const fDate = (iso) =>
  new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
export const fDateTime = (iso) =>
  new Date(iso).toLocaleString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
export const fShortDate = (iso) => new Date(iso).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' });

export const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function levelOf(score) {
  if (!isFinite(score)) return { key: 'na', label: 'Non évalué', color: '#9AA6B8' };
  if (score >= 90) return { key: 'excellent', label: 'Excellent', color: '#27C26E' };
  if (score >= 75) return { key: 'bon', label: 'Bon', color: '#8FC93A' };
  if (score >= 60) return { key: 'moyen', label: 'À consolider', color: '#FF9F1C' };
  return { key: 'faible', label: 'À retravailler', color: '#FF4D4D' };
}

export const STATUS = {
  ok: { label: 'Conforme', color: '#27C26E', short: 'OK' },
  warn: { label: 'À surveiller', color: '#FF9F1C', short: '≈' },
  bad: { label: 'À corriger', color: '#FF4D4D', short: '✕' },
  na: { label: 'Non mesurable', color: '#9AA6B8', short: '–' },
};

export const scoreColor = (s) => levelOf(s).color;
