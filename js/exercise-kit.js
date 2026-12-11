// Boîte à outils pour décrire les exercices : métriques image par image et critères réutilisables
import { angle3, inclUp, inclDown, signedIncl, RAD } from './geometry.js?v=4';
import { fDeg, fSec, fCm, num } from './format.js?v=4';

// --- Évaluateurs de seuils -------------------------------------------------
export const le = (v, ok, warn) => (!isFinite(v) ? 'na' : v <= ok ? 'ok' : v <= warn ? 'warn' : 'bad');
export const ge = (v, ok, warn) => (!isFinite(v) ? 'na' : v >= ok ? 'ok' : v >= warn ? 'warn' : 'bad');
export const between = (v, [ok0, ok1], [w0, w1]) =>
  !isFinite(v) ? 'na' : v >= ok0 && v <= ok1 ? 'ok' : v >= w0 && v <= w1 ? 'warn' : 'bad';
const fRatio = (v) => (isFinite(v) ? num(v, 2) : '—');
const sNum = (v) => String(v).replace('.', ',');

// --- Métriques ------------------------------------------------------------
const both = (f, fn) => (fn(f.pl) + fn(f.pr)) / 2;
const kneeL = (f) => angle3(f.pl('hip'), f.pl('knee'), f.pl('ankle'));
const kneeR = (f) => angle3(f.pr('hip'), f.pr('knee'), f.pr('ankle'));
const elbowL = (f) => angle3(f.pl('shoulder'), f.pl('elbow'), f.pl('wrist'));
const elbowR = (f) => angle3(f.pr('shoulder'), f.pr('elbow'), f.pr('wrist'));
const abdL = (f) => angle3(f.pl('hip'), f.pl('shoulder'), f.pl('elbow'));
const abdR = (f) => angle3(f.pr('hip'), f.pr('shoulder'), f.pr('elbow'));

export const M = {
  knee: { label: 'Genou', unit: '°', fn: (f) => angle3(f.p('hip'), f.p('knee'), f.p('ankle')) },
  hip: { label: 'Hanche', unit: '°', fn: (f) => angle3(f.p('shoulder'), f.p('hip'), f.p('knee')) },
  elbow: { label: 'Coude', unit: '°', fn: (f) => angle3(f.p('shoulder'), f.p('elbow'), f.p('wrist')) },
  trunk: { label: 'Buste / verticale', unit: '°', fn: (f) => signedIncl(f.p('hip'), f.p('shoulder'), f.facing) },
  shin: { label: 'Tibia / verticale', unit: '°', fn: (f) => signedIncl(f.p('ankle'), f.p('knee'), f.facing) },
  thighH: {
    label: 'Cuisse / horizontale', unit: '°',
    fn: (f) => { const h = f.p('hip'), k = f.p('knee'); return Math.atan2(k[1] - h[1], Math.abs(k[0] - h[0])) * RAD; },
  },
  heelY: { label: 'Talon (y)', unit: 'px', hidden: true, fn: (f) => f.p('heel')[1] },
  hipY: { label: 'Hanche (y)', unit: 'px', hidden: true, fn: (f) => f.p('hip')[1] },
  wristX: { label: 'Poignet (x)', unit: 'px', hidden: true, fn: (f) => f.p('wrist')[0] },
  hipX: { label: 'Hanche (x)', unit: 'cm', hidden: true, fn: (f) => f.p('hip')[0] * f.scale },
  upperArm: { label: 'Bras / verticale', unit: '°', fn: (f) => inclDown(f.p('shoulder'), f.p('elbow')) },
  upperArmUp: { label: 'Bras / verticale haute', unit: '°', fn: (f) => inclUp(f.p('shoulder'), f.p('elbow')) },
  forearm: { label: 'Avant-bras / verticale', unit: '°', fn: (f) => inclUp(f.p('elbow'), f.p('wrist')) },
  bodyLine: { label: 'Alignement corps', unit: '°', fn: (f) => angle3(f.p('shoulder'), f.p('hip'), f.p('ankle')) },
  bodyLineKnee: { label: 'Alignement épaule-hanche-genou', unit: '°', fn: (f) => angle3(f.p('shoulder'), f.p('hip'), f.p('knee')) },
  bodyLineMid: { label: 'Alignement corps', unit: '°', fn: (f) => angle3(f.mid('shoulder'), f.mid('hip'), f.mid('ankle')) },
  bodyIncl: { label: 'Corps / verticale', unit: '°', fn: (f) => inclUp(f.p('ankle'), f.p('shoulder')) },
  bodyInclMid: { label: 'Corps / verticale', unit: '°', fn: (f) => inclUp(f.mid('ankle'), f.mid('shoulder')) },
  neck: { label: 'Tête / buste', unit: '°', fn: (f) => angle3(f.p('ear'), f.p('shoulder'), f.p('hip')) },
  ankle: { label: 'Cheville', unit: '°', fn: (f) => angle3(f.p('knee'), f.p('ankle'), f.p('toe')) },
  shoulderFlex: { label: 'Épaule (bras / buste)', unit: '°', fn: (f) => angle3(f.p('hip'), f.p('shoulder'), f.p('elbow')) },
  trunkRaise: {
    label: 'Buste / sol', unit: '°',
    fn: (f) => { const h = f.p('hip'), s = f.p('shoulder'); return Math.atan2(h[1] - s[1], Math.abs(s[0] - h[0])) * RAD; },
  },
  wristUp: { label: 'Poignet / épaule', unit: 'cm', fn: (f) => (f.p('shoulder')[1] - f.p('wrist')[1]) * f.scale },
  barDist: { label: 'Barre / milieu du pied', unit: 'cm', fn: (f) => { const w = f.p('wrist'), h = f.p('heel'), t = f.p('toe'); return Math.abs(w[0] - (h[0] + t[0]) / 2) * f.scale; } },
  align: { label: 'Barre / épaule', unit: 'cm', fn: (f) => (f.p('wrist')[0] - f.p('shoulder')[0]) * f.facing * f.scale },
  hipDev: {
    label: 'Hanches / ligne', unit: 'cm', hidden: true,
    fn: (f) => {
      const s = f.p('shoulder'), h = f.p('hip'), a = f.p('ankle');
      const dx = a[0] - s[0];
      if (Math.abs(dx) < 1) return NaN;
      return (h[1] - (s[1] + ((h[0] - s[0]) / dx) * (a[1] - s[1]))) * f.scale;
    },
  },
  // Deux jambes (fentes, pistol, step-up)
  kneeFront: { label: 'Genou avant', unit: '°', fn: (f) => Math.min(kneeL(f), kneeR(f)) },
  kneeBack: { label: 'Genou opposé', unit: '°', fn: (f) => Math.max(kneeL(f), kneeR(f)) },
  kneeAvg: { label: 'Genoux (moy.)', unit: '°', fn: (f) => (kneeL(f) + kneeR(f)) / 2 },
  kneeL: { label: 'Genou gauche', unit: '°', fn: kneeL },
  kneeR: { label: 'Genou droit', unit: '°', fn: kneeR },
  trunkMid: { label: 'Buste / verticale', unit: '°', fn: (f) => inclUp(f.mid('hip'), f.mid('shoulder')) },
  frontShin: {
    label: 'Tibia avant', unit: '°',
    fn: (f) => (kneeL(f) <= kneeR(f) ? inclUp(f.pl('ankle'), f.pl('knee')) : inclUp(f.pr('ankle'), f.pr('knee'))),
  },
  // Vue de face : comparaisons gauche / droite
  elbowAvg: { label: 'Coudes (moy.)', unit: '°', fn: (f) => (elbowL(f) + elbowR(f)) / 2 },
  elbowL: { label: 'Coude gauche', unit: '°', fn: elbowL },
  elbowR: { label: 'Coude droit', unit: '°', fn: elbowR },
  elbowDiff: { label: 'Écart coudes G/D', unit: '°', fn: (f) => Math.abs(elbowL(f) - elbowR(f)) },
  abdAvg: { label: 'Élévation des bras', unit: '°', fn: (f) => (abdL(f) + abdR(f)) / 2 },
  abdL: { label: 'Bras gauche', unit: '°', fn: abdL },
  abdR: { label: 'Bras droit', unit: '°', fn: abdR },
  abdDiff: { label: 'Écart bras G/D', unit: '°', fn: (f) => Math.abs(abdL(f) - abdR(f)) },
  chin: { label: 'Bouche / barre', unit: 'cm', fn: (f) => (both(f, (p) => p('wrist')[1]) - f.mid('mouth')[1]) * f.scale },
  elbowUpMid: { label: 'Coudes / épaules', unit: 'cm', fn: (f) => (both(f, (p) => p('shoulder')[1]) - both(f, (p) => p('elbow')[1])) * f.scale },
  neckDist: { label: 'Épaules / oreilles', unit: 'cm', fn: (f) => (both(f, (p) => p('shoulder')[1]) - both(f, (p) => p('ear')[1])) * f.scale },
  valgus: {
    label: 'Écart genoux / chevilles', unit: '', fmt: fRatio,
    fn: (f) => { const k = Math.abs(f.pl('knee')[0] - f.pr('knee')[0]), a = Math.abs(f.pl('ankle')[0] - f.pr('ankle')[0]); return a > 1 ? k / a : NaN; },
  },
  hipShift: { label: 'Décalage du bassin', unit: 'cm', fn: (f) => (f.mid('hip')[0] - f.mid('ankle')[0]) * f.scale },
  kneeDiff: { label: 'Écart genoux G/D', unit: '°', fn: (f) => Math.abs(kneeL(f) - kneeR(f)) },
};

/** Sélectionne des métriques par nom : pick('knee', 'hip') → { knee: M.knee, hip: M.hip } */
export const pick = (...keys) => Object.fromEntries(keys.map((k) => [k, M[k]]));

// --- Critères réutilisables ---------------------------------------------------
// Chaque fabrique accepte des seuils et des textes personnalisés (o = surcharges).
const mk = (base, o = {}) => ({
  weight: 2,
  why: 'Critère technique de référence pour cet exercice.',
  cue: 'Concentrez-vous sur ce point à chaque répétition, avec une charge maîtrisée.',
  drills: ['Répétitions lentes avec charge réduite en se filmant', 'Retour vidéo immédiat entre les séries'],
  ...base, ...o,
});

export const C = {
  ecc: (ok = 1.0, warn = 0.6, o) => mk({
    id: 'ecc', label: 'Contrôle de la phase excentrique', fmt: fSec, target: `≥ ${sNum(ok)} s`,
    why: 'Une phase excentrique freinée augmente le temps sous tension, améliore le contrôle moteur et protège les articulations et les tendons.',
    cue: 'Freinez la charge : comptez « un… deux » pendant la phase de retour au lieu de la laisser tomber.',
    drills: ['Tempo imposé 3-1-1-0 avec 70 % de la charge habituelle', 'Séries excentriques lentes (4 s) en fin de séance'],
    eval: (r) => ({ v: r.ecc, s: ge(r.ecc, ok, warn) }),
  }, o),

  pause: (ok = 0.4, warn = 0.15, o) => mk({
    id: 'pause', label: 'Temps d’arrêt en contraction', weight: 1.5, fmt: fSec, target: `≥ ${sNum(ok)} s`,
    why: 'Marquer un arrêt en position de contraction supprime l’élan et renforce la connexion avec le muscle ciblé.',
    cue: 'Bloquez une seconde en fin de mouvement en serrant le muscle travaillé.',
    drills: ['Répétitions avec pause de 2 s en contraction', 'Isométrie en position de contraction (3 × 15 s)'],
    eval: (r) => ({ v: r.pauseBottom, s: ge(r.pauseBottom, ok, warn) }),
  }, o),

  // ---- Membres inférieurs ----
  depthThigh: (ok = 0, warn = 15, o) => mk({
    id: 'depth', label: 'Profondeur', weight: 3, fmt: fDeg, target: `Cuisse ≤ ${ok}° de l’horizontale`,
    why: 'Atteindre au moins la parallèle sollicite pleinement fessiers et quadriceps et répartit les contraintes sur le genou.',
    cue: 'Descendez les hanches sous le niveau des genoux en gardant la poitrine fière.',
    drills: ['Goblet squat avec pause de 3 s en bas', 'Squat sur box à hauteur de parallèle', 'Mobilité de cheville (genou au mur, 2 × 10)'],
    eval: (r) => ({ v: r.min('thighH'), s: le(r.min('thighH'), ok, warn) }),
  }, o),

  depthKnee: (ok = 95, warn = 110, metric = 'knee', o) => mk({
    id: 'depth', label: 'Profondeur', weight: 3, fmt: fDeg, target: `Genou ≤ ${ok}°`,
    why: 'Une amplitude complète sollicite le muscle sur toute sa course et développe la mobilité.',
    cue: 'Descendez jusqu’à l’angle cible en gardant le contrôle, sans rebond.',
    drills: ['Répétitions avec pause de 2 s en bas', 'Travail de mobilité de hanche et de cheville'],
    eval: (r) => ({ v: r.min(metric), s: le(r.min(metric), ok, warn) }),
  }, o),

  trunkMax: (ok = 45, warn = 55, metric = 'trunk', o) => mk({
    id: 'trunk', label: 'Inclinaison du buste', weight: 2.5, fmt: fDeg, target: `≤ ${ok}° par rapport à la verticale`,
    why: 'Un buste trop penché transfère la charge sur le bas du dos.',
    cue: 'Gardez la poitrine haute et le gainage abdominal serré pendant tout le mouvement.',
    drills: ['Front squat ou goblet squat léger', 'Gainage (planche) et respiration bloquée'],
    eval: (r) => ({ v: r.max(metric), s: le(r.max(metric), ok, warn) }),
  }, o),

  heels: (ok = 1.5, warn = 3, o) => mk({
    id: 'heels', label: 'Talons au sol', fmt: fCm, target: `Décollement ≤ ${sNum(ok)} cm`,
    why: "Des talons qui décollent déplacent l'appui vers l'avant du pied et surchargent le genou.",
    cue: 'Poussez le sol avec tout le pied, poids sur le milieu du pied et les talons.',
    drills: ['Mobilité de cheville en fente (genou au mur)', 'Talons temporairement surélevés de 2 cm'],
    eval: (r) => { const v = Math.max(0, (r.median('heelY') - r.min('heelY')) * r.scale); return { v, s: le(v, ok, warn) }; },
  }, o),

  kneeLockout: (ok = 165, warn = 155, metric = 'knee', o) => mk({
    id: 'lockout', label: 'Extension complète', weight: 1.5, fmt: fDeg, target: `Genou ≥ ${ok}°`,
    why: 'Finir chaque répétition jambe tendue valide l’amplitude complète.',
    cue: 'Terminez en poussant le sol jusqu’à jambe tendue, fessiers serrés.',
    drills: ['Pause de 1 s en position haute', 'Hip thrust'],
    eval: (r) => ({ v: r.max(metric), s: ge(r.max(metric), ok, warn) }),
  }, o),

  hipLockout: (ok = 170, warn = 160, o) => mk({
    id: 'hipLock', label: 'Verrouillage des hanches', fmt: fDeg, target: `Hanche ≥ ${ok}°`,
    why: 'Un verrouillage complet termine le mouvement par les fessiers.',
    cue: 'Serrez les fessiers en fin de mouvement : épaules, hanches et genoux alignés.',
    drills: ['Hip thrust avec pause', 'Pull-through à la poulie'],
    eval: (r) => ({ v: r.max('hip'), s: ge(r.max('hip'), ok, warn) }),
  }, o),

  hingeDepth: (ok = 100, warn = 115, o) => mk({
    id: 'hinge', label: 'Amplitude de la charnière de hanche', weight: 2.5, fmt: fDeg, target: `Hanche ≤ ${ok}° en bas`,
    why: 'Une charnière ample étire les ischio-jambiers et les fessiers, là où ils travaillent le plus.',
    cue: 'Poussez les hanches vers le mur derrière vous, dos plat, jusqu’à sentir l’étirement des ischios.',
    drills: ['Charnière de hanche avec bâton le long du dos', 'Soulevé de terre roumain léger avec tempo 3 s'],
    eval: (r) => ({ v: r.min('hip'), s: le(r.min('hip'), ok, warn) }),
  }, o),

  softKnees: (okR = [135, 175], warnR = [120, 179], o) => mk({
    id: 'knees', label: 'Genoux légèrement fléchis et stables', weight: 1.5, fmt: fDeg, target: `Genou entre ${okR[0]}° et ${okR[1]}°`,
    why: 'Des genoux souples mais fixes gardent la tension sur la chaîne postérieure sans transformer le mouvement en squat.',
    cue: 'Fléchissez légèrement les genoux au départ puis ne bougez plus que les hanches.',
    drills: ['Charnière de hanche au bâton', 'Good morning à vide'],
    eval: (r) => ({ v: r.min('knee'), s: between(r.min('knee'), okR, warnR) }),
  }, o),

  barClose: (ok = 8, warn = 14, o) => mk({
    id: 'bar', label: 'Charge proche du corps', weight: 2.5, fmt: fCm, target: `≤ ${ok} cm du milieu du pied`,
    why: "Chaque centimètre d'éloignement augmente le bras de levier sur le bas du dos.",
    cue: 'Faites glisser la charge le long des cuisses et des tibias, dorsaux engagés.',
    drills: ['Rowing bras tendus à la poulie', 'Soulevé de terre avec pause sous les genoux'],
    eval: (r) => ({ v: r.max('barDist'), s: le(r.max('barDist'), ok, warn) }),
  }, o),

  hyper: (ok = 8, warn = 15, o) => mk({
    id: 'hyper', label: "Pas d'hyperextension du dos", weight: 1.5, fmt: fDeg, target: `Inclinaison arrière ≤ ${ok}°`,
    why: 'Se pencher en arrière comprime les vertèbres lombaires sans bénéfice musculaire.',
    cue: 'Finissez droit : côtes basses, fessiers serrés.',
    drills: ['Dead bug', 'Planche hollow'],
    eval: (r) => { const v = Math.max(0, -r.min('trunk')); return { v, s: le(v, ok, warn) }; },
  }, o),

  hipStill: (ok = 2, warn = 4, o) => mk({
    id: 'hipStill', label: 'Bassin immobile', fmt: fCm, target: `Mouvement vertical ≤ ${sNum(ok)} cm`,
    why: 'Un bassin qui bouge signale une compensation (élan, décollement du banc ou de l’assise).',
    cue: 'Gardez le bassin plaqué sur le support pendant toute la série.',
    drills: ['Réduire la charge de 10 %', 'Tempo lent 3-1-2'],
    eval: (r) => { const v = (r.max('hipY') - r.min('hipY')) * r.scale; return { v, s: le(v, ok, warn) }; },
  }, o),

  shinVertical: (ok = 15, warn = 25, at = 'bottom', o) => mk({
    id: 'shinV', label: 'Tibias verticaux', weight: 1.5, fmt: fDeg, target: `≤ ${ok}° de la verticale`,
    why: 'Des tibias verticaux placent la charge sur les fessiers plutôt que sur les quadriceps.',
    cue: 'Placez les pieds pour que les genoux soient au-dessus des chevilles.',
    drills: ['Ajuster la distance pieds-banc', 'Pont fessier avec pause'],
    eval: (r) => { const i = at === 'bottom' ? r.ib : r.i0; const v = Math.abs(r.at('shin', i)); return { v, s: le(v, ok, warn) }; },
  }, o),

  lungeTorso: (ok = 15, warn = 25, o) => mk({
    id: 'torso', label: 'Buste droit', fmt: fDeg, target: `≤ ${ok}° de la verticale`,
    why: 'Un buste vertical maintient la charge sur la jambe travaillée et protège le bas du dos.',
    cue: 'Poitrine haute, descendez « dans un ascenseur », pas vers l’avant.',
    drills: ['Fente avec bâton dans le dos', 'Fente goblet'],
    eval: (r) => ({ v: r.max('trunkMid'), s: le(r.max('trunkMid'), ok, warn) }),
  }, o),

  frontShin: (ok = 35, warn = 45, o) => mk({
    id: 'shin', label: 'Genou avant stable', fmt: fDeg, target: `Tibia ≤ ${ok}° de la verticale`,
    why: 'Un pas trop court pousse le genou loin devant et surcharge le tendon rotulien.',
    cue: 'Allongez légèrement le pas, poids sur le talon avant.',
    drills: ['Fente arrière', 'Step-up sur banc'],
    eval: (r) => { const v = r.at('frontShin', r.ib); return { v, s: le(v, ok, warn) }; },
  }, o),

  valgus: (ok = 0.9, warn = 0.75, o) => mk({
    id: 'valgus', label: 'Genoux dans l’axe (pas de valgus)', weight: 3, fmt: fRatio, target: `Écart genoux / chevilles ≥ ${sNum(ok)}`,
    why: 'Des genoux qui rentrent vers l’intérieur (valgus) augmentent fortement les contraintes sur les ligaments du genou.',
    cue: 'Poussez les genoux vers l’extérieur, dans l’axe des 2e et 3e orteils.',
    drills: ['Squat avec mini-bande élastique au-dessus des genoux', 'Abductions de hanche (clam shell, marche latérale)'],
    eval: (r) => { const v = r.at('valgus', r.ib); return { v, s: ge(v, ok, warn) }; },
  }, o),

  hipShift: (ok = 3, warn = 6, o) => mk({
    id: 'shift', label: 'Bassin centré', weight: 2, fmt: fCm, target: `Décalage latéral ≤ ${ok} cm`,
    why: 'Un bassin qui se décale d’un côté traduit une asymétrie de force ou de mobilité.',
    cue: 'Répartissez le poids à 50/50 sur les deux pieds.',
    drills: ['Travail unilatéral (fente bulgare)', 'Squat face à un miroir avec repère central'],
    eval: (r) => { const v = Math.abs(r.at('hipShift', r.ib) - r.at('hipShift', r.i0)); return { v, s: le(v, ok, warn) }; },
  }, o),

  // ---- Membres supérieurs ----
  elbowDepth: (ok = 90, warn = 105, o) => mk({
    id: 'depth', label: 'Amplitude', weight: 3, fmt: fDeg, target: `Coude ≤ ${ok}°`,
    why: 'Une amplitude complète développe la force sur toute la course et évite les demi-répétitions.',
    cue: 'Descendez jusqu’à l’angle cible, sans rebond, puis repoussez.',
    drills: ['Répétitions avec pause de 1 s en bas', 'Charge réduite de 10 % avec amplitude complète'],
    eval: (r) => ({ v: r.min('elbow'), s: le(r.min('elbow'), ok, warn) }),
  }, o),

  elbowLockout: (ok = 160, warn = 150, o) => mk({
    id: 'lockout', label: 'Extension complète des bras', weight: 1.5, fmt: fDeg, target: `Coude ≥ ${ok}°`,
    why: 'Tendre les bras valide la répétition et sollicite pleinement les triceps.',
    cue: 'Allez au bout du mouvement, bras tendus sans claquer les coudes.',
    drills: ['Pause d’une seconde bras tendus', 'Travail des triceps (prise serrée, extensions)'],
    eval: (r) => ({ v: r.max('elbow'), s: ge(r.max('elbow'), ok, warn) }),
  }, o),

  forearm: (ok = 15, warn = 25, o) => mk({
    id: 'forearm', label: 'Avant-bras verticaux en bas', weight: 2, fmt: fDeg, target: `≤ ${ok}° de la verticale`,
    why: "Des avant-bras verticaux transmettent la force en ligne droite, sans cisaillement sur le coude et l'épaule.",
    cue: 'Poignets empilés au-dessus des coudes au point bas.',
    drills: ['Ajuster la largeur de prise', 'Floor press'],
    eval: (r) => { const v = r.at('forearm', r.ib); return { v, s: le(v, ok, warn) }; },
  }, o),

  arch: (ok = 10, warn = 18, o) => mk({
    id: 'arch', label: 'Cambrure lombaire limitée', weight: 2.5, fmt: fDeg, target: `Inclinaison arrière ≤ ${ok}°`,
    why: 'Se cambrer pour pousser charge fortement les lombaires.',
    cue: 'Côtes basses, fessiers serrés : le buste reste vertical.',
    drills: ['Développé à genoux (half-kneeling)', 'Planche hollow'],
    eval: (r) => { const v = Math.max(0, -r.min('trunk')); return { v, s: le(v, ok, warn) }; },
  }, o),

  overheadAlign: (ok = 6, warn = 12, o) => mk({
    id: 'align', label: 'Charge alignée au-dessus des épaules', weight: 1.5, fmt: fCm, target: `Écart ≤ ${ok} cm en haut`,
    why: 'Une charge empilée au-dessus de l’épaule est la position la plus stable et la plus économique.',
    cue: 'En haut, avancez légèrement la tête sous la charge.',
    drills: ['Overhead hold (maintien bras tendus)', 'Développé Z assis au sol'],
    eval: (r) => { const v = Math.abs(r.at('align', r.argmax('elbow'))); return { v, s: le(v, ok, warn) }; },
  }, o),

  torsoStable: (ok = 8, warn = 15, metric = 'trunk', o) => mk({
    id: 'stable', label: "Buste stable (pas d'élan)", weight: 2.5, fmt: fDeg, target: `Variation ≤ ${ok}°`,
    why: 'Bouger le buste remplace le travail du muscle ciblé par de l’élan et charge le bas du dos.',
    cue: 'Buste figé, gainage serré : seuls les bras (ou les jambes) bougent.',
    drills: ['Version appuyée (poitrine ou dos calé)', 'Réduire la charge de 10 à 20 %'],
    eval: (r) => { const v = r.max(metric) - r.min(metric); return { v, s: le(v, ok, warn) }; },
  }, o),

  torsoAngle: (okR = [30, 75], warnR = [20, 85], o) => mk({
    id: 'angle', label: 'Inclinaison du buste', weight: 1.5, fmt: fDeg, target: `${okR[0]}° à ${okR[1]}° de la verticale`,
    why: 'L’inclinaison du buste aligne la direction de la charge avec les fibres du muscle ciblé.',
    cue: 'Prenez la position de départ et gardez cet angle de buste jusqu’à la fin de la série.',
    drills: ['Charnière de hanche au bâton'],
    eval: (r) => ({ v: r.mean('trunk'), s: between(r.mean('trunk'), okR, warnR) }),
  }, o),

  rowPull: (ok = 80, warn = 95, o) => mk({
    id: 'pull', label: 'Tirage complet', weight: 2.5, fmt: fDeg, target: `Coude ≤ ${ok}° en fin de tirage`,
    why: 'Tirer jusqu’au bout permet une rétraction complète des omoplates.',
    cue: 'Tirez les coudes vers les hanches et serrez les omoplates une seconde.',
    drills: ['Tirage avec pause en contraction', 'Rowing poitrine appuyée'],
    eval: (r) => ({ v: r.min('elbow'), s: le(r.min('elbow'), ok, warn) }),
  }, o),

  armExt: (ok = 150, warn = 135, metric = 'elbow', o) => mk({
    id: 'ext', label: 'Extension des bras', weight: 1.5, fmt: fDeg, target: `Coude ≥ ${ok}°`,
    why: 'Allonger complètement les bras étire le muscle et donne une amplitude complète.',
    cue: 'Laissez les bras s’allonger complètement en gardant les épaules actives.',
    drills: ['Pause d’une seconde bras tendus'],
    eval: (r) => ({ v: r.max(metric), s: ge(r.max(metric), ok, warn) }),
  }, o),

  curlTop: (ok = 55, warn = 70, o) => mk({
    id: 'top', label: 'Contraction complète', fmt: fDeg, target: `Coude ≤ ${ok}°`,
    why: 'Monter jusqu’en haut sollicite le biceps en position raccourcie, là où il produit le pic de contraction.',
    cue: 'Montez jusqu’à ce que l’avant-bras touche presque le biceps, serrez une seconde.',
    drills: ['Curl avec pause en haut', 'Curl concentré'],
    eval: (r) => ({ v: r.min('elbow'), s: le(r.min('elbow'), ok, warn) }),
  }, o),

  elbowFixed: (ok = 15, warn = 25, o) => mk({
    id: 'elbowFixed', label: 'Coude fixe', weight: 2.5, fmt: fDeg, target: `Déplacement du bras ≤ ${ok}°`,
    why: "Un coude qui bouge fait intervenir l'épaule et réduit le travail du muscle ciblé.",
    cue: 'Coudes immobiles, seuls les avant-bras bougent.',
    drills: ['Version dos au mur', 'Version sur pupitre'],
    eval: (r) => { const v = r.max('upperArm') - r.min('upperArm'); return { v, s: le(v, ok, warn) }; },
  }, o),

  elbowsDown: (ok = 15, warn = 25, o) => mk({
    id: 'elbowsDown', label: 'Bras le long du corps', weight: 2, fmt: fDeg, target: `Bras ≤ ${ok}° de la verticale`,
    why: 'Garder le bras vertical isole le muscle visé et protège l’épaule.',
    cue: 'Coudes collés aux côtes pendant tout le mouvement.',
    drills: ['Version dos au mur'],
    eval: (r) => ({ v: r.max('upperArm'), s: le(r.max('upperArm'), ok, warn) }),
  }, o),

  swing: (ok = 6, warn = 12, o) => mk({
    id: 'swing', label: "Pas d'élan du buste", weight: 2.5, fmt: fDeg, target: `Balancement ≤ ${ok}°`,
    why: "Balancer le buste utilise l'élan plutôt que le muscle et sollicite le bas du dos.",
    cue: 'Fessiers et abdos serrés, buste immobile ; baissez la charge si nécessaire.',
    drills: ['Version assise dos calé', 'Version dos au mur'],
    eval: (r) => { const v = r.max('trunk') - r.min('trunk'); return { v, s: le(v, ok, warn) }; },
  }, o),

  swingFront: (ok = 6, warn = 12, o) => mk({
    id: 'swing', label: "Pas d'élan du buste", weight: 2, fmt: fDeg, target: `Inclinaison latérale ≤ ${ok}°`,
    why: "Pencher le buste pour lever la charge remplace le travail musculaire par de l'élan.",
    cue: 'Restez grand et immobile, la charge monte grâce aux épaules seulement.',
    drills: ['Version assise', 'Réduire la charge'],
    eval: (r) => ({ v: r.max('trunkMid'), s: le(r.max('trunkMid'), ok, warn) }),
  }, o),

  symmetry: (metric = 'elbowDiff', ok = 10, warn = 18, o) => mk({
    id: 'sym', label: 'Symétrie gauche / droite', weight: 1.5, fmt: fDeg, target: `Écart moyen ≤ ${ok}°`,
    why: 'Un déséquilibre entre les deux côtés peut signaler une faiblesse ou une compensation unilatérale.',
    cue: 'Bougez les deux côtés au même rythme et à la même hauteur.',
    drills: ['Travail unilatéral en commençant par le côté faible', 'Contrôle face à un miroir'],
    eval: (r) => ({ v: r.mean(metric), s: le(r.mean(metric), ok, warn) }),
  }, o),

  chin: (ok = 0, warn = -6, o) => mk({
    id: 'chin', label: 'Menton au-dessus de la barre', weight: 3, fmt: fCm, target: 'Bouche au niveau de la barre ou plus haut',
    why: 'Monter le menton au-dessus de la barre valide l’amplitude complète.',
    cue: 'Tirez les coudes vers les poches arrière, poitrine vers la barre.',
    drills: ['Excentriques lentes (5 s) depuis la position haute', 'Tractions assistées à l’élastique'],
    eval: (r) => ({ v: r.max('chin'), s: ge(r.max('chin'), ok, warn) }),
  }, o),

  kip: (ok = 20, warn = 40, o) => mk({
    id: 'kip', label: "Pas d'élan des jambes", weight: 2, fmt: fDeg, target: `Variation des genoux ≤ ${ok}°`,
    why: 'L’élan des jambes réduit le travail musculaire et augmente les contraintes sur l’épaule.',
    cue: 'Jambes serrées et gainées, légèrement devant vous.',
    drills: ['Hollow hold 3 × 30 s', 'Version stricte avec pause'],
    eval: (r) => { const v = r.max('kneeAvg') - r.min('kneeAvg'); return { v, s: le(v, ok, warn) }; },
  }, o),

  plank: (ok = 165, warn = 155, metric = 'bodyLine', o) => mk({
    id: 'plank', label: 'Gainage : corps aligné', weight: 3, fmt: fDeg, target: `Alignement ≥ ${ok}°`,
    why: 'Un corps gainé transmet la force et protège le bas du dos.',
    cue: 'Serrez fessiers et abdos, corps « planche » de la tête aux pieds.',
    drills: ['Planche 3 × 30–45 s', 'Dead bug'],
    eval: (r) => {
      const v = r.min(metric);
      let dev = NaN; try { dev = r.mean('hipDev'); } catch (e) { /* métrique absente */ }
      const note = !isFinite(dev) || v >= ok ? '' : dev > 0 ? 'hanches basses' : 'hanches hautes';
      return { v, s: ge(v, ok, warn), note };
    },
  }, o),

  head: (ok = 150, warn = 140, o) => mk({
    id: 'head', label: "Tête dans l'alignement", weight: 1.5, fmt: fDeg, target: `Oreille-épaule-hanche ≥ ${ok}°`,
    why: 'Une tête qui tombe ou se relève crée une tension cervicale inutile.',
    cue: 'Regard au sol légèrement devant les mains, nuque longue.',
    drills: ['Exercice avec bâton le long du dos (tête, haut du dos, sacrum)'],
    eval: (r) => ({ v: r.min('neck'), s: ge(r.min('neck'), ok, warn) }),
  }, o),

  // ---- Génériques ----
  rangeMin: ({ id, label, metric, ok, warn, fmt = fDeg, target, ...o }) => mk({
    id, label, fmt, target, eval: (r) => ({ v: r.min(metric), s: le(r.min(metric), ok, warn) }),
  }, o),
  rangeMax: ({ id, label, metric, ok, warn, fmt = fDeg, target, ...o }) => mk({
    id, label, fmt, target, eval: (r) => ({ v: r.max(metric), s: ge(r.max(metric), ok, warn) }),
  }, o),
  amplitude: ({ id = 'rom', label = 'Amplitude du mouvement', metric, ok, warn, fmt = fDeg, ...o }) => mk({
    id, label, fmt, weight: 3, target: `≥ ${fmt(ok)}`,
    eval: (r) => { const v = r.max(metric) - r.min(metric); return { v, s: ge(v, ok, warn) }; },
  }, o),
  steady: ({ id = 'steady', label = 'Stabilité de la position', metric, ok = 3, warn = 6, fmt = fDeg, ...o }) => mk({
    id, label, fmt, weight: 2, target: `Écart-type ≤ ${fmt(ok)}`,
    why: 'Une position stable traduit un bon contrôle neuromusculaire du gainage.',
    cue: 'Respirez calmement sans relâcher la position ; arrêtez avant de vous affaisser.',
    drills: ['Séries plus courtes mais parfaitement tenues', 'Variante plus facile (sur les genoux, mur plus haut…)'],
    eval: (r) => { const v = r.std(metric); return { v, s: le(v, ok, warn) }; },
  }, o),
  holdTime: (ok = 30, warn = 15, o) => mk({
    id: 'hold', label: 'Durée de maintien', weight: 2, fmt: fSec, target: `≥ ${ok} s`,
    why: 'La durée de maintien en bonne position mesure l’endurance du gainage.',
    cue: 'Tenez la position parfaite le plus longtemps possible ; arrêtez dès qu’elle se dégrade.',
    drills: ['Séries fractionnées (4 × 20 s, récupération 20 s)', 'Augmenter de 5 s par séance'],
    eval: (r) => ({ v: r.pauseBottom, s: ge(r.pauseBottom, ok, warn) }),
  }, o),
};
