// Moteur d'analyse : nettoyage des points, détection des répétitions, métriques et scores
import { EXERCISES } from './exercises.js?v=4';
import { SIDE_IDX, interpGaps, smooth, median, percentile, mean, std, dist, clamp } from './geometry.js?v=4';
import { num, levelOf, fSec } from './format.js?v=4';

const STATUS_POINTS = { ok: 1, warn: 0.55, bad: 0.1 };

/** Nettoie les points bruts : interpolation des images sans détection puis lissage. */
export function prepareTrack(raw) {
  const N = raw.frames.length;
  const mk = () => Array.from({ length: 33 }, () => new Float64Array(N).fill(NaN));
  let X = mk(), Y = mk(), V = mk();
  const valid = new Uint8Array(N);
  let nValid = 0;
  raw.frames.forEach((fr, i) => {
    if (!fr.lm) return;
    valid[i] = 1; nValid++;
    for (let j = 0; j < 33; j++) { const p = fr.lm[j]; X[j][i] = p[0]; Y[j][i] = p[1]; V[j][i] = p[3]; }
  });
  if (nValid) {
    const hw = Math.max(1, Math.round(raw.fps / 15));
    X = X.map((a) => smooth(interpGaps(a), hw));
    Y = Y.map((a) => smooth(interpGaps(a), hw));
    V = V.map((a) => interpGaps(a));
  }
  return {
    X, Y, V, valid, N,
    t: raw.frames.map((f) => f.t),
    fps: raw.fps, width: raw.width, height: raw.height,
    validRatio: N ? nValid / N : 0,
  };
}

/** Accès aux points d'une image (côté analysé, gauche, droite ou milieu). */
export function makeAccessor(track, side) {
  const f = {
    i: 0, facing: 1, scale: 1, side,
    pl: (n) => { const j = SIDE_IDX[n][0]; return [track.X[j][f.i], track.Y[j][f.i]]; },
    pr: (n) => { const j = SIDE_IDX[n][1]; return [track.X[j][f.i], track.Y[j][f.i]]; },
    mid: (n) => { const a = f.pl(n), b = f.pr(n); return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; },
    p: (n) => (side === 'left' ? f.pl(n) : side === 'right' ? f.pr(n) : f.mid(n)),
  };
  return f;
}

function sideVisibility(track, ids) {
  let s = 0;
  for (const j of ids) for (let i = 0; i < track.N; i++) { const v = track.V[j][i]; if (isFinite(v)) s += v; }
  return s / (ids.length * Math.max(1, track.N));
}

/** Détection des répétitions par machine à états avec hystérésis sur le signal principal. */
export function detectReps(s, restHigh, minRange) {
  const N = s.length;
  const sig = Array.from(s, (v) => (restHigh ? v : -v));
  const lo = percentile(sig, 5), hi = percentile(sig, 95), R = hi - lo;
  if (!(R >= minRange)) return { reps: [], R: isFinite(R) ? R : 0 };
  const hiT = hi - 0.3 * R, loT = lo + 0.35 * R;
  const raw = [];
  let state = 'init', start = -1;
  for (let i = 0; i < N; i++) {
    const v = sig[i];
    if (!isFinite(v)) continue;
    if (state === 'init') { if (v > hiT) state = 'top'; }
    else if (state === 'top') { if (v < hiT) { start = i; state = 'down'; } }
    else if (state === 'down') { if (v > hiT) state = 'top'; else if (v < loT) state = 'bottom'; }
    else if (state === 'bottom') { if (v > hiT) { raw.push([start, i]); state = 'top'; } }
  }
  const reps = [];
  let lastEnd = 0;
  raw.forEach(([a, b], k) => {
    const nextStart = k < raw.length - 1 ? raw[k + 1][0] : N - 1;
    let topA = -Infinity; for (let i = lastEnd; i <= a; i++) topA = Math.max(topA, sig[i]);
    let i0 = a; while (i0 > lastEnd && sig[i0] < topA - 0.03 * R) i0--;
    let topB = -Infinity; for (let i = b; i <= nextStart; i++) topB = Math.max(topB, sig[i]);
    let i1 = b; while (i1 < nextStart && sig[i1] < topB - 0.03 * R) i1++;
    let ib = i0; for (let i = i0; i <= i1; i++) if (sig[i] < sig[ib]) ib = i;
    const thr = sig[ib] + 0.04 * R;
    let b1 = ib; while (b1 > i0 && sig[b1 - 1] <= thr) b1--;
    let b2 = ib; while (b2 < i1 && sig[b2 + 1] <= thr) b2++;
    reps.push({ i0, i1, ib, b1, b2 });
    lastEnd = i1;
  });
  return { reps, R };
}

function repContext(rep, metrics, extra) {
  const get = (k) => { const a = metrics[k]; if (!a) throw new Error(`Métrique inconnue : ${k}`); return a; };
  const lim = (a, b) => [Math.max(0, a ?? rep.i0), Math.min(extra.N - 1, b ?? rep.i1)];
  const r = {
    ...rep,
    scale: extra.scale,
    at: (k, i) => get(k)[i],
    min: (k, a, b) => { const s = get(k); [a, b] = lim(a, b); let m = Infinity; for (let i = a; i <= b; i++) if (s[i] < m) m = s[i]; return m === Infinity ? NaN : m; },
    max: (k, a, b) => { const s = get(k); [a, b] = lim(a, b); let m = -Infinity; for (let i = a; i <= b; i++) if (s[i] > m) m = s[i]; return m === -Infinity ? NaN : m; },
    mean: (k, a, b) => { const s = get(k); [a, b] = lim(a, b); return mean(s.slice(a, b + 1)); },
    std: (k, a, b) => { const s = get(k); [a, b] = lim(a, b); return std(s.slice(a, b + 1)); },
    argmax: (k, a, b) => { const s = get(k); [a, b] = lim(a, b); let bi = a; for (let i = a; i <= b; i++) if (s[i] > s[bi]) bi = i; return bi; },
    argmin: (k, a, b) => { const s = get(k); [a, b] = lim(a, b); let bi = a; for (let i = a; i <= b; i++) if (s[i] < s[bi]) bi = i; return bi; },
    median: (k) => (extra.medians[k] ??= median(get(k))),
  };
  return r;
}

/** Exercice isométrique : plus longue période où la position cible est tenue (trous ≤ 0,4 s tolérés). */
export function detectHold(metrics, t, hold, minSeconds = 2) {
  const N = t.length;
  const m = (i) => (k) => metrics[k][i];
  let best = null, start = -1, lastOk = -1;
  const close = () => {
    if (start >= 0 && lastOk > start && (!best || t[lastOk] - t[start] > t[best[1]] - t[best[0]])) best = [start, lastOk];
  };
  for (let i = 0; i < N; i++) {
    let ok = false;
    try { ok = !!hold(m(i)); } catch (e) { ok = false; }
    if (ok) { if (start < 0) start = i; lastOk = i; }
    else if (start >= 0 && t[i] - t[lastOk] > 0.4) { close(); start = -1; }
  }
  close();
  if (!best || t[best[1]] - t[best[0]] < minSeconds) return { reps: [], R: 0 };
  const [i0, i1] = best;
  return { reps: [{ i0, i1, ib: Math.round((i0 + i1) / 2), b1: i0, b2: i1 }], R: 0 };
}

function rirFromLoss(loss) {
  if (!isFinite(loss)) return null;
  if (loss < 10) return { label: '4 et plus', text: 'Série loin de l’échec : marge importante.' };
  if (loss < 20) return { label: '3 à 4', text: 'Effort modéré : bonne zone pour la technique et la puissance.' };
  if (loss < 30) return { label: '2 à 3', text: 'Effort soutenu : zone efficace pour la force et l’hypertrophie.' };
  if (loss < 40) return { label: '1 à 2', text: 'Série difficile, proche de l’échec.' };
  return { label: '0 à 1', text: 'Série à l’échec ou presque : fatigue élevée.' };
}

/**
 * Analyse complète.
 * @returns {{result: object, internal: object}} result = données sérialisables (rapport), internal = données image par image (lecteur).
 */
export function analyze(track, { exerciseId, heightCm }) {
  const ex = EXERCISES[exerciseId];
  if (!ex) throw new Error('Exercice inconnu');
  if (track.validRatio < 0.3) {
    throw new Error(`La personne n'a été détectée que sur ${Math.round(track.validRatio * 100)} % des images. Vérifiez le cadrage : corps entier visible, bon éclairage, une seule personne dans le champ.`);
  }
  const { N, t, V } = track;

  // 1. Côté analysé
  let side = 'both';
  const visL = sideVisibility(track, [11, 13, 15, 23, 25, 27]);
  const visR = sideVisibility(track, [12, 14, 16, 24, 26, 28]);
  if (ex.view === 'side') side = visL >= visR ? 'left' : 'right';
  const f = makeAccessor(track, side);
  const sj = (n) => (side === 'right' ? SIDE_IDX[n][1] : SIDE_IDX[n][0]);

  // 2. Sens du regard (pour les angles signés)
  const dxFoot = [], dxHead = [];
  for (let i = 0; i < N; i++) {
    f.i = i;
    dxFoot.push(f.p('toe')[0] - f.p('heel')[0]);
    dxHead.push(f.pl('nose')[0] - f.p('ear')[0]);
  }
  const footVis = (sideVisibility(track, [sj('toe')]) + sideVisibility(track, [sj('heel')])) / 2;
  const facing = Math.sign(median(footVis > 0.5 ? dxFoot : dxHead)) || 1;

  // 3. Échelle pixels → cm à partir de la taille du client
  const legs = [], arms = [];
  for (let i = 0; i < N; i++) {
    f.i = i;
    legs.push(dist(f.p('ankle'), f.p('knee')) + dist(f.p('knee'), f.p('hip')) + dist(f.p('hip'), f.p('shoulder')));
    arms.push(dist(f.p('shoulder'), f.p('elbow')) + dist(f.p('elbow'), f.p('wrist')));
  }
  const legVis = (sideVisibility(track, [sj('knee')]) + sideVisibility(track, [sj('ankle')])) / 2;
  const hPx = legVis > 0.5 ? percentile(legs, 75) / 0.78 : percentile(arms, 75) / 0.33;
  const scale = heightCm / hPx; // cm par pixel
  f.facing = facing; f.scale = scale;

  // 4. Séries de métriques image par image
  const metrics = {};
  for (const [key, m] of Object.entries(ex.metrics)) {
    const arr = new Float64Array(N);
    for (let i = 0; i < N; i++) { f.i = i; arr[i] = m.fn(f); }
    metrics[key] = arr;
  }
  const vy = new Float64Array(N);
  for (let i = 0; i < N; i++) { f.i = i; vy[i] = f.p(ex.velocityPoint)[1]; }

  // 5. Répétitions
  const primary = metrics[ex.primary];
  const iso = !!ex.isometric;
  const { reps: rawReps, R } = iso ? detectHold(metrics, t, ex.isometric.hold) : detectReps(primary, ex.restHigh, ex.minRange);
  const extra = { N, scale, medians: {} };

  const reps = rawReps.map((rp, idx) => {
    const p1 = t[rp.b1] - t[rp.i0];
    const pb = t[rp.b2] - t[rp.b1];
    const p2 = t[rp.i1] - t[rp.b2];
    const eccFirst = ex.firstPhase === 'ecc';
    const [c0, c1] = eccFirst ? [rp.b2, rp.i1] : [rp.i0, rp.b1];
    const [e0, e1] = eccFirst ? [rp.i0, rp.b1] : [rp.b2, rp.i1];
    const rep = { ...rp, c0, c1, e0, e1, ecc: eccFirst ? p1 : p2, con: eccFirst ? p2 : p1, pauseBottom: pb };
    const r = repContext(rep, metrics, extra);

    // Vitesse et déplacement du point suivi pendant la phase concentrique
    const dur = t[c1] - t[c0];
    const disp = Math.abs(vy[c1] - vy[c0]) * scale / 100;
    const velMean = dur > 0.05 ? disp / dur : NaN;
    let velPeak = 0;
    for (let i = Math.max(1, c0); i < Math.min(N - 1, c1); i++) {
      const v = Math.abs(vy[i + 1] - vy[i - 1]) * scale / 100 / (t[i + 1] - t[i - 1]);
      if (isFinite(v) && v > velPeak) velPeak = v;
    }
    let yMin = Infinity, yMax = -Infinity;
    for (let i = rp.i0; i <= rp.i1; i++) { yMin = Math.min(yMin, vy[i]); yMax = Math.max(yMax, vy[i]); }

    // Critères techniques
    let wSum = 0, pSum = 0;
    const checks = ex.checks.map((c) => {
      let out;
      try { out = c.eval(r); } catch (e) { out = { v: NaN, s: 'na' }; }
      const s = out.s || 'na';
      if (s !== 'na') { wSum += c.weight; pSum += c.weight * STATUS_POINTS[s]; }
      return { id: c.id, value: out.v, status: s, note: out.note || '' };
    });
    const score = wSum ? Math.round((100 * pSum) / wSum) : NaN;

    return {
      n: idx + 1,
      i0: rp.i0, i1: rp.i1, ib: rp.ib, b1: rp.b1, b2: rp.b2, c0, c1,
      tStart: t[rp.i0], tEnd: t[rp.i1], tBottom: t[rp.ib],
      ecc: rep.ecc, con: rep.con, pauseBottom: pb, pauseTop: NaN,
      duration: t[rp.i1] - t[rp.i0],
      minPrimary: r.min(ex.primary), maxPrimary: r.max(ex.primary),
      rom: r.max(ex.primary) - r.min(ex.primary),
      velMean, velPeak: velPeak || NaN, dispCm: (yMax - yMin) * scale,
      score, checks,
    };
  });
  for (let k = 0; k < reps.length - 1; k++) reps[k].pauseTop = reps[k + 1].tStart - reps[k].tEnd;

  // 6. Synthèse par critère
  const checks = ex.checks.map((c) => {
    const vals = reps.map((rp) => rp.checks.find((x) => x.id === c.id)).filter(Boolean);
    const counts = { ok: 0, warn: 0, bad: 0, na: 0 };
    vals.forEach((v) => counts[v.status]++);
    const n = counts.ok + counts.warn + counts.bad;
    let status = 'na';
    if (n) status = counts.bad / n >= 0.4 ? 'bad' : (counts.warn + counts.bad) / n >= 0.4 ? 'warn' : 'ok';
    const meanV = mean(vals.map((v) => v.value));
    const notes = vals.map((v) => v.note).filter(Boolean);
    return {
      id: c.id, label: c.label, weight: c.weight, target: c.target, why: c.why, cue: c.cue, drills: c.drills,
      status, counts, measured: n, okRate: n ? counts.ok / n : NaN,
      mean: meanV, meanDisplay: c.fmt(meanV) + (notes.length ? ` (${mostFrequent(notes)})` : ''),
      severity: n ? ((2 * counts.bad + counts.warn) / n) * c.weight : 0,
    };
  });

  const strengths = checks.filter((c) => c.status === 'ok').sort((a, b) => b.weight - a.weight).map((c) => c.id);
  const improvements = checks.filter((c) => c.status === 'warn' || c.status === 'bad').sort((a, b) => b.severity - a.severity).map((c) => c.id);

  // 7. Synthèse globale
  const scores = reps.map((r) => r.score).filter(isFinite);
  const score = scores.length ? Math.round(mean(scores)) : NaN;
  const vels = reps.map((r) => r.velMean);
  let velLoss = NaN;
  if (reps.length >= 3) {
    const best = Math.max(...vels.slice(0, 2).filter(isFinite));
    const last = vels[vels.length - 1];
    if (isFinite(best) && isFinite(last) && best > 0) velLoss = clamp(((best - last) / best) * 100, 0, 100);
  }
  const roms = reps.map((r) => r.rom), durs = reps.map((r) => r.duration);
  const cvRom = reps.length > 1 ? std(roms) / mean(roms) : 0;
  const cvDur = reps.length > 1 ? std(durs) / mean(durs) : 0;
  const consistency = reps.length > 1 ? Math.round(100 * (1 - clamp((cvRom + cvDur) / 2 / 0.25, 0, 1))) : NaN;
  let scoreTrend = NaN;
  if (scores.length >= 4) {
    const third = Math.max(1, Math.floor(scores.length / 3));
    scoreTrend = mean(scores.slice(-third)) - mean(scores.slice(0, third));
  }
  const tempo = {
    ecc: mean(reps.map((r) => r.ecc)),
    pauseBottom: mean(reps.map((r) => r.pauseBottom)),
    con: mean(reps.map((r) => r.con)),
    pauseTop: mean(reps.map((r) => r.pauseTop)),
  };
  const level = levelOf(score);
  const rir = rirFromLoss(velLoss);

  const holdTime = iso && reps.length ? reps[0].duration : NaN;
  const stability = iso && reps.length ? std(Array.from(primary.slice(reps[0].i0, reps[0].i1 + 1))) : NaN;
  const insights = iso ? buildIsoInsights({ reps, checks, holdTime, stability, ex }) : buildInsights({ reps, checks, velLoss, consistency, scoreTrend, tempo, ex, rir });
  const warnings = [];
  if (track.validRatio < 0.85) warnings.push(`La personne n'a été détectée que sur ${Math.round(track.validRatio * 100)} % des images : certaines mesures peuvent être moins fiables.`);
  if (ex.view === 'side' && Math.abs(visL - visR) < 0.08) warnings.push("L'angle de vue ne semble pas parfaitement de profil : les angles articulaires peuvent être sous-estimés.");
  if (!reps.length && iso) warnings.push('Aucun maintien de la position d’au moins 2 secondes n’a été détecté. Vérifiez l’exercice choisi, l’angle de caméra et que le corps entier est visible.');
  else if (!reps.length) warnings.push(`Aucune répétition complète détectée (amplitude du signal : ${Math.round(R)}°). Vérifiez l'exercice choisi, l'angle de caméra et que le mouvement est entièrement filmé.`);

  // 8. Séries réduites pour les graphiques du rapport
  const stepDs = Math.max(1, Math.ceil(N / 600));
  const ds = (arr) => { const out = []; for (let i = 0; i < N; i += stepDs) out.push(isFinite(arr[i]) ? Math.round(arr[i] * 10) / 10 : null); return out; };
  const tDs = []; for (let i = 0; i < N; i += stepDs) tDs.push(Math.round(t[i] * 1000) / 1000);
  const extraKeys = (ex.live || []).filter((k) => k !== ex.primary && ex.metrics[k] && ex.metrics[k].unit === '°').slice(0, 2);

  const result = {
    version: 1,
    exerciseId: ex.id, exerciseName: ex.name, view: ex.view, viewLabel: ex.viewLabel,
    side, sideLabel: side === 'left' ? 'côté gauche' : side === 'right' ? 'côté droit' : 'deux côtés',
    facing, heightCm, scale, fps: track.fps,
    tStart: t[0], tEnd: t[N - 1], duration: t[N - 1] - t[0],
    validRatio: track.validRatio,
    reps, checks, strengths, improvements, priority: improvements[0] || null,
    summary: {
      repCount: reps.length, score, level,
      isometric: iso, holdTime, stability,
      romMean: mean(roms), tempo,
      velMean: mean(vels), velLoss, rir, consistency, scoreTrend,
      tut: reps.reduce((s, r) => s + r.duration, 0),
      bestRep: reps.length ? reps.reduce((a, b) => (b.score > a.score ? b : a)).n : null,
      worstRep: reps.length ? reps.reduce((a, b) => (b.score < a.score ? b : a)).n : null,
    },
    insights, warnings,
    series: {
      t: tDs,
      primary: ds(primary), primaryLabel: ex.primaryLabel,
      extra: extraKeys.map((k) => ({ key: k, label: ex.metrics[k].label, values: ds(metrics[k]) })),
      velocity: reps.map((r) => r.velMean),
    },
  };
  return { result, internal: { track, metrics, side, facing, scale, ex, reps } };
}

function mostFrequent(arr) {
  const c = {}; arr.forEach((x) => (c[x] = (c[x] || 0) + 1));
  return Object.entries(c).sort((a, b) => b[1] - a[1])[0][0];
}

function buildIsoInsights({ reps, checks, holdTime, stability, ex }) {
  const out = [];
  if (!reps.length) return out;
  out.push({ type: holdTime >= 30 ? 'ok' : holdTime >= 15 ? 'warn' : 'bad', title: `Maintien de ${fSec(holdTime)}`,
    text: holdTime >= 30 ? 'Durée de maintien solide : vous pouvez allonger progressivement ou passer à une variante plus difficile.' : 'Visez des séries plus courtes mais parfaitement alignées, puis allongez de 5 secondes par séance.' });
  if (isFinite(stability)) out.push(stability <= 3
    ? { type: 'ok', title: 'Position très stable', text: `L’alignement varie de seulement ${num(stability, 1)}° (écart-type) pendant le maintien.` }
    : { type: stability <= 6 ? 'warn' : 'bad', title: 'Position qui oscille', text: `L’alignement varie de ${num(stability, 1)}° (écart-type) : réduisez la durée et cherchez l’immobilité totale.` });
  return out;
}

function buildInsights({ reps, checks, velLoss, consistency, scoreTrend, tempo, ex, rir }) {
  const out = [];
  if (!reps.length) return out;
  if (isFinite(scoreTrend)) {
    if (scoreTrend <= -8) out.push({ type: 'bad', title: 'La technique se dégrade avec la fatigue', text: `Le score des dernières répétitions est inférieur de ${Math.round(-scoreTrend)} points à celui des premières. Réduisez la charge ou le nombre de répétitions pour rester dans une zone de qualité.` });
    else if (scoreTrend >= 6) out.push({ type: 'ok', title: 'Technique qui s’améliore au fil de la série', text: `Les dernières répétitions sont meilleures de ${Math.round(scoreTrend)} points : un échauffement spécifique plus long pourrait aider dès la première répétition.` });
    else out.push({ type: 'ok', title: 'Technique stable sur toute la série', text: 'La qualité d’exécution reste constante du début à la fin de la série.' });
  }
  if (isFinite(velLoss)) {
    const type = velLoss >= 35 ? 'bad' : velLoss >= 20 ? 'warn' : 'ok';
    out.push({ type, title: `Perte de vitesse : ${Math.round(velLoss)} %`, text: `${rir ? `Répétitions en réserve estimées : ${rir.label}. ${rir.text}` : ''} ${velLoss >= 35 ? 'Une perte supérieure à 30–35 % augmente nettement la fatigue et le temps de récupération.' : ''}`.trim() });
  }
  if (isFinite(consistency)) {
    out.push(consistency >= 80
      ? { type: 'ok', title: `Régularité élevée (${consistency}/100)`, text: 'Amplitude et durée des répétitions très homogènes : le geste est automatisé.' }
      : consistency >= 60
        ? { type: 'warn', title: `Régularité moyenne (${consistency}/100)`, text: 'Amplitude ou rythme varient d’une répétition à l’autre. Un tempo imposé (métronome) aide à stabiliser le geste.' }
        : { type: 'bad', title: `Régularité faible (${consistency}/100)`, text: 'Les répétitions sont très hétérogènes : travaillez avec une charge plus légère et un tempo fixe.' });
  }
  if (isFinite(tempo.con) && isFinite(tempo.ecc) && tempo.ecc < tempo.con * 0.8) {
    out.push({ type: 'warn', title: 'Phase excentrique plus rapide que la concentrique', text: `Retour en ${fSec(tempo.ecc)} contre ${fSec(tempo.con)} pour l’effort. Ralentir la phase de retour améliore le contrôle et la stimulation musculaire.` });
  }
  return out;
}

export function loadRecommendation(summary) {
  const { score, velLoss } = summary;
  if (!isFinite(score)) return null;
  if (summary.isometric) {
    if (score < 65) return { type: 'bad', title: 'Raccourcir le maintien, priorité à l’alignement', text: 'Fractionnez en séries de 10 à 20 s parfaitement alignées, ou passez à une variante plus facile.' };
    if (score >= 85 && summary.holdTime >= 30) return { type: 'ok', title: 'Progresser : +10 s ou variante plus difficile', text: 'Position solide et durée suffisante : allongez le maintien ou ajoutez une contrainte (lest, appui instable, levée d’un membre).' };
    return { type: 'warn', title: 'Conserver la durée actuelle', text: 'Consolidez l’alignement avant d’allonger le maintien.' };
  }
  if (score < 65) return { type: 'bad', title: 'Réduire la charge de 10 à 15 %', text: 'La priorité est de stabiliser la technique. Travaillez 2 à 3 séances avec une charge plus légère et un tempo contrôlé avant de remonter.' };
  if (isFinite(velLoss) && velLoss >= 35) return { type: 'warn', title: 'Maintenir la charge, réduire le volume', text: 'La série est allée très près de l’échec. Gardez la charge mais arrêtez la série 2 répétitions plus tôt ou allongez la récupération (2 à 3 min).' };
  if (score >= 85 && (!isFinite(velLoss) || velLoss < 25)) return { type: 'ok', title: 'Augmenter la charge de 2,5 à 5 %', text: 'Technique solide et marge de vitesse confortable : vous pouvez progresser en charge dès la prochaine séance.' };
  return { type: 'warn', title: 'Maintenir la charge actuelle', text: 'Consolidez les points à surveiller sur 1 à 2 séances avant d’augmenter la charge.' };
}

export function verdict(result) {
  const s = result.summary;
  if (!s.repCount) return s.isometric ? "Aucun maintien de la position n'a pu être identifié sur cette vidéo." : "Aucune répétition complète n'a pu être identifiée sur cette vidéo.";
  const pr = result.checks.find((c) => c.id === result.priority);
  const base = {
    excellent: 'Exécution de très haut niveau, propre et reproductible.',
    bon: 'Bonne exécution d’ensemble, avec quelques détails à affiner.',
    moyen: 'Base correcte, mais plusieurs points techniques limitent l’efficacité et la sécurité du mouvement.',
    faible: 'La technique doit être retravaillée en priorité avant d’augmenter la charge.',
  }[s.level.key] || '';
  return pr ? `${base} Priorité : ${pr.label.toLowerCase()}.` : base;
}

export { num };
