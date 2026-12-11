// Bibliothèque d'exercices : métriques, critères techniques et contenu de coaching
import { angle3, inclUp, inclDown, signedIncl, RAD } from './geometry.js?v=4';
import { fDeg, fSec, fCm } from './format.js?v=4';
import { EXTRA, ISO } from './exercises-extra.js?v=4';

// --- Évaluateurs de seuils -------------------------------------------------
const le = (v, ok, warn) => (!isFinite(v) ? 'na' : v <= ok ? 'ok' : v <= warn ? 'warn' : 'bad');
const ge = (v, ok, warn) => (!isFinite(v) ? 'na' : v >= ok ? 'ok' : v >= warn ? 'warn' : 'bad');
const between = (v, [ok0, ok1], [w0, w1]) =>
  !isFinite(v) ? 'na' : v >= ok0 && v <= ok1 ? 'ok' : v >= w0 && v <= w1 ? 'warn' : 'bad';

// --- Métriques réutilisables (f = accès aux points de l'image courante) ----
const M = {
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
  upperArm: { label: 'Bras / verticale', unit: '°', fn: (f) => inclDown(f.p('shoulder'), f.p('elbow')) },
  forearm: { label: 'Avant-bras / verticale', unit: '°', fn: (f) => inclUp(f.p('elbow'), f.p('wrist')) },
  bodyLine: { label: 'Alignement corps', unit: '°', fn: (f) => angle3(f.p('shoulder'), f.p('hip'), f.p('ankle')) },
  neck: { label: 'Tête / buste', unit: '°', fn: (f) => angle3(f.p('ear'), f.p('shoulder'), f.p('hip')) },
};

// Écart vertical de la hanche par rapport à la ligne épaule-cheville (cm, + = hanches basses)
const hipDev = {
  label: 'Hanches / ligne', unit: 'cm', hidden: true,
  fn: (f) => {
    const s = f.p('shoulder'), h = f.p('hip'), a = f.p('ankle');
    const dx = a[0] - s[0];
    if (Math.abs(dx) < 1) return NaN;
    const yLine = s[1] + ((h[0] - s[0]) / dx) * (a[1] - s[1]);
    return (h[1] - yLine) * f.scale;
  },
};

// --- Critère commun : contrôle excentrique ---------------------------------
const eccControl = (ok, warn, label = 'Contrôle de la phase excentrique') => ({
  id: 'ecc', label, weight: 2, fmt: fSec, target: `≥ ${String(ok).replace('.', ',')} s`,
  why: "Une phase excentrique freinée augmente le temps sous tension, améliore le contrôle moteur et protège les articulations et les tendons.",
  cue: 'Freinez la charge : comptez « un… deux » pendant la phase de retour au lieu de la laisser tomber.',
  drills: ['Tempo imposé 3-1-1-0 avec 70 % de la charge habituelle', 'Séries excentriques lentes (4 s) en fin de séance'],
  eval: (r) => ({ v: r.ecc, s: ge(r.ecc, ok, warn) }),
});

// =========================================================================
export const EXERCISES = {
  squat: {
    id: 'squat', name: 'Squat', view: 'side', viewLabel: 'De profil',
    tip: "Filmez de profil, caméra à hauteur de hanche à 3–4 m, corps entier visible des pieds à la tête.",
    primary: 'knee', primaryLabel: 'Angle du genou', restHigh: true, firstPhase: 'ecc', minRange: 35,
    velocityPoint: 'hip', velocityLabel: 'hanche', plumb: true,
    metrics: { knee: M.knee, hip: M.hip, trunk: M.trunk, shin: M.shin, thighH: M.thighH, heelY: M.heelY },
    live: ['knee', 'hip', 'trunk', 'thighH'],
    overlay: [{ metric: 'knee', joint: ['hip', 'knee', 'ankle'] }, { metric: 'hip', joint: ['shoulder', 'hip', 'knee'] }],
    checks: [
      {
        id: 'depth', label: 'Profondeur', weight: 3, fmt: fDeg, target: 'Cuisse ≤ 0° (parallèle ou plus bas)',
        why: "Atteindre au moins la parallèle sollicite pleinement fessiers et quadriceps et répartit les contraintes sur le genou de façon plus équilibrée qu'un demi-squat chargé.",
        cue: 'Descendez « entre les talons », hanches qui passent sous le niveau des genoux, poitrine fière.',
        drills: ['Goblet squat avec pause de 3 s en bas', 'Squat sur box à hauteur de parallèle', 'Mobilité de cheville (genou au mur, 2 × 10)'],
        eval: (r) => ({ v: r.min('thighH'), s: le(r.min('thighH'), 0, 15) }),
      },
      {
        id: 'trunk', label: 'Inclinaison du buste', weight: 2.5, fmt: fDeg, target: '≤ 45° par rapport à la verticale',
        why: "Un buste trop penché transfère la charge sur le bas du dos et transforme le squat en « good morning ».",
        cue: 'Gardez la poitrine face au mur devant vous, coudes sous la barre, gainage abdominal avant de descendre.',
        drills: ['Front squat léger', 'Pause squat à mi-hauteur', 'Gainage (planche) et respiration ventrale bloquée'],
        eval: (r) => ({ v: r.max('trunk'), s: le(r.max('trunk'), 45, 55) }),
      },
      {
        id: 'sync', label: 'Buste parallèle au tibia', weight: 2, fmt: fDeg, target: 'Écart ≤ 15° en position basse',
        why: "Quand l'angle du buste suit celui du tibia, le centre de masse reste au-dessus du milieu du pied et la charge est partagée entre hanches et genoux.",
        cue: 'Laissez les genoux avancer au-dessus des orteils en même temps que les hanches reculent.',
        drills: ['Squat talons surélevés', 'Tempo squat 3-0-1 face à un mur (sans le toucher)'],
        eval: (r) => { const v = Math.abs(r.at('trunk', r.ib) - r.at('shin', r.ib)); return { v, s: le(v, 15, 25) }; },
      },
      {
        id: 'heels', label: 'Talons au sol', weight: 2, fmt: fCm, target: 'Décollement ≤ 1,5 cm',
        why: "Les talons qui décollent déplacent l'appui vers l'avant du pied et augmentent les contraintes sur le genou.",
        cue: "Poussez le sol avec tout le pied, en gardant le poids sur le milieu du pied et les talons.",
        drills: ['Mobilité de cheville en fente (genou au mur)', 'Squat avec talons surélevés de 2 cm temporairement'],
        eval: (r) => { const v = Math.max(0, (r.median('heelY') - r.min('heelY')) * r.scale); return { v, s: le(v, 1.5, 3) }; },
      },
      {
        id: 'lockout', label: 'Extension complète en haut', weight: 1.5, fmt: fDeg, target: 'Genou ≥ 165°',
        why: 'Finir chaque répétition debout valide l’amplitude complète et permet de se replacer avant la suivante.',
        cue: 'Finissez en serrant les fessiers, genoux tendus, avant de redescendre.',
        drills: ['Hip thrust', 'Pause de 1 s debout entre les répétitions'],
        eval: (r) => ({ v: r.max('knee'), s: ge(r.max('knee'), 165, 155) }),
      },
      eccControl(1.2, 0.8, 'Contrôle de la descente'),
    ],
  },

  deadlift: {
    id: 'deadlift', name: 'Soulevé de terre', view: 'side', viewLabel: 'De profil',
    tip: 'Filmez de profil, caméra à hauteur de genou/hanche, barre et pieds bien visibles.',
    primary: 'hip', primaryLabel: 'Angle de hanche', restHigh: false, firstPhase: 'con', minRange: 40,
    velocityPoint: 'wrist', velocityLabel: 'barre (poignets)', plumb: true,
    metrics: {
      hip: M.hip, knee: M.knee, trunk: M.trunk,
      barDist: { label: 'Barre / milieu du pied', unit: 'cm', fn: (f) => { const w = f.p('wrist'), h = f.p('heel'), t = f.p('toe'); return Math.abs(w[0] - (h[0] + t[0]) / 2) * f.scale; } },
    },
    live: ['hip', 'knee', 'trunk', 'barDist'],
    overlay: [{ metric: 'hip', joint: ['shoulder', 'hip', 'knee'] }, { metric: 'knee', joint: ['hip', 'knee', 'ankle'] }],
    checks: [
      {
        id: 'bar', label: 'Barre proche du corps', weight: 3, fmt: fCm, target: '≤ 8 cm du milieu du pied',
        why: "Chaque centimètre d'éloignement augmente le bras de levier sur le bas du dos : une barre collée aux jambes est plus sûre et plus efficace.",
        cue: 'Raclez les tibias puis les cuisses avec la barre, dorsaux engagés (« cassez la barre »).',
        drills: ['Soulevé de terre avec pause sous les genoux', 'Tirage de rack (rack pull)', 'Rowing bras tendus à la poulie (lat pulldown bras tendus)'],
        eval: (r) => { const v = r.max('barDist', r.c0, r.c1); return { v, s: le(v, 8, 14) }; },
      },
      {
        id: 'hips', label: 'Hanches et épaules montent ensemble', weight: 2.5, fmt: fDeg, target: "Buste qui s'incline de ≤ 5° au décollage",
        why: "Si les hanches montent avant les épaules, le dos se retrouve à l'horizontale et encaisse seul la charge.",
        cue: 'Poussez le sol avec les jambes, poitrine et hanches se lèvent au même rythme.',
        drills: ['Soulevé de terre avec déficit léger', 'Tempo deadlift (décollage en 2 s)', 'Squat avant pour renforcer les quadriceps'],
        eval: (r) => {
          const span = Math.max(1, Math.round((r.c1 - r.c0) * 0.35));
          const v = Math.max(0, r.max('trunk', r.c0, r.c0 + span) - r.at('trunk', r.c0));
          return { v, s: le(v, 5, 10) };
        },
      },
      {
        id: 'lockout', label: 'Verrouillage des hanches', weight: 2, fmt: fDeg, target: 'Hanche ≥ 170°',
        why: 'Un verrouillage complet termine le mouvement par les fessiers et valide la répétition.',
        cue: 'Debout, serrez les fessiers et alignez épaules, hanches et genoux.',
        drills: ['Hip thrust', 'Pull-through à la poulie'],
        eval: (r) => ({ v: r.max('hip'), s: ge(r.max('hip'), 170, 160) }),
      },
      {
        id: 'hyper', label: "Pas d'hyperextension en haut", weight: 1.5, fmt: fDeg, target: 'Inclinaison arrière ≤ 8°',
        why: "Se pencher en arrière au verrouillage comprime les vertèbres lombaires sans bénéfice.",
        cue: 'Finissez droit comme un « I », pas en arc : côtes basses, fessiers serrés.',
        drills: ['Dead bug', 'Verrouillage avec pause devant un miroir'],
        eval: (r) => { const v = Math.max(0, -r.min('trunk')); return { v, s: le(v, 8, 15) }; },
      },
      {
        id: 'knees', label: 'Extension des genoux', weight: 1, fmt: fDeg, target: 'Genou ≥ 165° en haut',
        why: 'Des genoux tendus en haut assurent une position finale stable.',
        cue: 'Verrouillez les genoux en même temps que les hanches.',
        drills: ['Soulevé de terre avec pause en haut'],
        eval: (r) => ({ v: r.max('knee'), s: ge(r.max('knee'), 165, 155) }),
      },
      eccControl(1.0, 0.6, 'Descente contrôlée'),
    ],
  },

  bench: {
    id: 'bench', name: 'Développé couché', view: 'side', viewLabel: 'De profil',
    tip: 'Filmez de profil à hauteur du banc, bras et barre visibles sur toute la trajectoire.',
    primary: 'elbow', primaryLabel: 'Angle du coude', restHigh: true, firstPhase: 'ecc', minRange: 35,
    velocityPoint: 'wrist', velocityLabel: 'barre (poignets)', plumb: false,
    metrics: { elbow: M.elbow, forearm: M.forearm, hipY: M.hipY, wristX: M.wristX, upperArm: M.upperArm },
    live: ['elbow', 'forearm'],
    overlay: [{ metric: 'elbow', joint: ['shoulder', 'elbow', 'wrist'] }],
    checks: [
      {
        id: 'depth', label: 'Amplitude (barre à la poitrine)', weight: 3, fmt: fDeg, target: 'Coude ≤ 90°',
        why: "Une amplitude complète développe la force sur toute la course et évite les « demi-reps » qui surestiment le niveau.",
        cue: 'Descendez la barre jusqu’à effleurer le bas des pectoraux, omoplates serrées.',
        drills: ['Développé couché avec pause de 1 s sur la poitrine', 'Développé haltères amplitude complète'],
        eval: (r) => ({ v: r.min('elbow'), s: le(r.min('elbow'), 90, 105) }),
      },
      {
        id: 'forearm', label: 'Avant-bras verticaux en bas', weight: 2, fmt: fDeg, target: '≤ 15° de la verticale',
        why: "Des avant-bras verticaux transmettent la force en ligne droite, sans contrainte de cisaillement sur le coude et l'épaule.",
        cue: 'Poignets empilés au-dessus des coudes au moment du contact.',
        drills: ['Ajuster la largeur de prise', 'Floor press', 'Pompes lestées'],
        eval: (r) => { const v = r.at('forearm', r.ib); return { v, s: le(v, 15, 25) }; },
      },
      {
        id: 'lockout', label: 'Verrouillage en haut', weight: 1.5, fmt: fDeg, target: 'Coude ≥ 160°',
        why: 'Tendre les bras valide la répétition et sollicite pleinement les triceps.',
        cue: 'Poussez la barre « vers le plafond et légèrement vers l’arrière » jusqu’à bras tendus.',
        drills: ['Développé prise serrée', 'Board press'],
        eval: (r) => ({ v: r.max('elbow'), s: ge(r.max('elbow'), 160, 150) }),
      },
      {
        id: 'glutes', label: 'Fessiers en contact avec le banc', weight: 2, fmt: fCm, target: 'Mouvement des hanches ≤ 2 cm',
        why: "Décoller les fessiers raccourcit l'amplitude et n'est pas autorisé en compétition ; cela charge aussi le bas du dos.",
        cue: 'Poussez avec les jambes vers l’arrière, pas vers le haut ; fessiers vissés au banc.',
        drills: ['Développé pieds sur le banc (sans leg drive)', 'Répétitions avec charge réduite et pause'],
        eval: (r) => { const v = (r.max('hipY') - r.min('hipY')) * r.scale; return { v, s: le(v, 2, 4) }; },
      },
      {
        id: 'path', label: 'Trajectoire de barre maîtrisée', weight: 1, fmt: fCm, target: 'Dérive horizontale ≤ 15 cm',
        why: 'Une trajectoire régulière (légère courbe en J) signe un geste reproductible et une bonne stabilité des épaules.',
        cue: 'Même point de contact à chaque répétition, retour au-dessus des épaules.',
        drills: ['Développé avec pause et tempo 3-1-1', 'Travail de stabilité scapulaire (face pull)'],
        eval: (r) => { const v = (r.max('wristX') - r.min('wristX')) * r.scale; return { v, s: le(v, 15, 22) }; },
      },
      {
        id: 'bounce', label: 'Pas de rebond sur la poitrine', weight: 1, fmt: fSec, target: 'Temps d’arrêt ≥ 0,15 s',
        why: 'Rebondir sur la poitrine utilise le thorax comme ressort et masque un manque de force au point bas.',
        cue: 'Marquez un léger temps d’arrêt au contact, puis poussez.',
        drills: ['Développé avec pause de 2 s', 'Spoto press (arrêt à 2 cm de la poitrine)'],
        eval: (r) => ({ v: r.pauseBottom, s: ge(r.pauseBottom, 0.15, 0.05) }),
      },
      eccControl(1.0, 0.6),
    ],
  },

  ohp: {
    id: 'ohp', name: 'Développé militaire', view: 'side', viewLabel: 'De profil',
    tip: 'Filmez de profil, corps entier visible y compris les bras tendus au-dessus de la tête.',
    primary: 'elbow', primaryLabel: 'Angle du coude', restHigh: false, firstPhase: 'con', minRange: 35,
    velocityPoint: 'wrist', velocityLabel: 'barre (poignets)', plumb: true,
    metrics: {
      elbow: M.elbow, trunk: M.trunk, knee: M.knee,
      align: { label: 'Barre / épaule', unit: 'cm', fn: (f) => (f.p('wrist')[0] - f.p('shoulder')[0]) * f.facing * f.scale },
    },
    live: ['elbow', 'trunk', 'knee'],
    overlay: [{ metric: 'elbow', joint: ['shoulder', 'elbow', 'wrist'] }],
    checks: [
      {
        id: 'lockout', label: 'Verrouillage bras tendus', weight: 2.5, fmt: fDeg, target: 'Coude ≥ 165°',
        why: 'Finir bras tendus au-dessus de la tête renforce la stabilité de l’épaule en position haute.',
        cue: 'Poussez jusqu’à « passer la tête par la fenêtre » formée par les bras.',
        drills: ['Développé avec pause en haut (2 s)', 'Marche du fermier bras tendu au-dessus de la tête'],
        eval: (r) => ({ v: r.max('elbow'), s: ge(r.max('elbow'), 165, 155) }),
      },
      {
        id: 'depth', label: 'Amplitude complète (barre aux épaules)', weight: 2, fmt: fDeg, target: 'Coude ≤ 90° en bas',
        why: 'Redescendre jusqu’aux clavicules travaille la partie la plus difficile du mouvement.',
        cue: 'Barre qui touche le haut de la poitrine, coudes légèrement devant la barre.',
        drills: ['Développé assis amplitude complète', 'Développé haltères'],
        eval: (r) => ({ v: r.min('elbow'), s: le(r.min('elbow'), 90, 105) }),
      },
      {
        id: 'arch', label: 'Cambrure lombaire limitée', weight: 2.5, fmt: fDeg, target: 'Inclinaison arrière ≤ 10°',
        why: "Se cambrer pour pousser transforme le mouvement en développé incliné et charge fortement les lombaires.",
        cue: 'Côtes basses, fessiers serrés : le buste reste vertical, c’est la tête qui s’efface.',
        drills: ['Développé à genoux (half-kneeling)', 'Planche et hollow hold'],
        eval: (r) => { const v = Math.max(0, -r.min('trunk')); return { v, s: le(v, 10, 18) }; },
      },
      {
        id: 'legs', label: "Pas d'impulsion des jambes", weight: 1.5, fmt: fDeg, target: 'Genou ≥ 165° en permanence',
        why: 'Une flexion des genoux transforme le développé strict en push press et masque la force réelle des épaules.',
        cue: 'Jambes verrouillées, fessiers serrés, seuls les bras bougent.',
        drills: ['Développé assis dos calé', 'Développé strict avec charge réduite'],
        eval: (r) => ({ v: r.min('knee'), s: ge(r.min('knee'), 165, 155) }),
      },
      {
        id: 'align', label: 'Barre alignée au-dessus des épaules', weight: 1.5, fmt: fCm, target: 'Écart ≤ 6 cm en haut',
        why: 'Une barre empilée au-dessus de l’épaule et du milieu du pied est la position la plus économique.',
        cue: 'En haut, avancez légèrement la tête sous la barre.',
        drills: ['Développé Z (assis au sol)', 'Overhead hold'],
        eval: (r) => { const v = Math.abs(r.at('align', r.argmax('elbow'))); return { v, s: le(v, 6, 12) }; },
      },
      eccControl(0.8, 0.5, 'Descente contrôlée'),
    ],
  },

  pullup: {
    id: 'pullup', name: 'Traction', view: 'front', viewLabel: 'De face ou de dos',
    tip: 'Filmez de face ou de dos, barre et corps entier visibles, caméra un peu en retrait.',
    primary: 'elbow', primaryLabel: 'Angle moyen des coudes', restHigh: true, firstPhase: 'con', minRange: 40,
    velocityPoint: 'shoulder', velocityLabel: 'épaules', plumb: false,
    metrics: {
      elbow: { label: 'Coudes (moy.)', unit: '°', fn: (f) => (angle3(f.pl('shoulder'), f.pl('elbow'), f.pl('wrist')) + angle3(f.pr('shoulder'), f.pr('elbow'), f.pr('wrist'))) / 2 },
      elbowL: { label: 'Coude gauche', unit: '°', fn: (f) => angle3(f.pl('shoulder'), f.pl('elbow'), f.pl('wrist')) },
      elbowR: { label: 'Coude droit', unit: '°', fn: (f) => angle3(f.pr('shoulder'), f.pr('elbow'), f.pr('wrist')) },
      elbowDiff: { label: 'Écart G/D', unit: '°', fn: (f) => Math.abs(angle3(f.pl('shoulder'), f.pl('elbow'), f.pl('wrist')) - angle3(f.pr('shoulder'), f.pr('elbow'), f.pr('wrist'))) },
      chin: { label: 'Bouche / barre', unit: 'cm', fn: (f) => ((f.pl('wrist')[1] + f.pr('wrist')[1]) / 2 - f.mid('mouth')[1]) * f.scale },
      kneeAvg: { label: 'Genoux (moy.)', unit: '°', fn: (f) => (angle3(f.pl('hip'), f.pl('knee'), f.pl('ankle')) + angle3(f.pr('hip'), f.pr('knee'), f.pr('ankle'))) / 2 },
    },
    live: ['elbowL', 'elbowR', 'chin', 'kneeAvg'],
    overlay: [
      { metric: 'elbowL', joint: ['shoulder', 'elbow', 'wrist'], side: 'left' },
      { metric: 'elbowR', joint: ['shoulder', 'elbow', 'wrist'], side: 'right' },
    ],
    checks: [
      {
        id: 'chin', label: 'Menton au-dessus de la barre', weight: 3, fmt: fCm, target: 'Bouche au niveau de la barre ou plus haut',
        why: 'Monter le menton au-dessus de la barre valide l’amplitude complète et sollicite la partie haute des dorsaux.',
        cue: 'Tirez les coudes vers les poches arrière, poitrine vers la barre.',
        drills: ['Tractions excentriques (5 s) depuis la position haute', 'Maintien isométrique menton au-dessus de la barre', 'Tractions assistées à l’élastique'],
        eval: (r) => ({ v: r.max('chin'), s: ge(r.max('chin'), 0, -6) }),
      },
      {
        id: 'ext', label: 'Extension complète en bas', weight: 2, fmt: fDeg, target: 'Coudes ≥ 155°',
        why: "Repartir bras tendus travaille la force en position d'étirement et évite les demi-répétitions.",
        cue: 'Redescendez jusqu’à bras tendus en gardant les épaules actives (pas pendu passivement).',
        drills: ['Suspension active (scapular pull-ups)', 'Tractions avec pause en bas'],
        eval: (r) => ({ v: r.max('elbow'), s: ge(r.max('elbow'), 155, 140) }),
      },
      {
        id: 'kip', label: "Pas d'élan (kipping)", weight: 2, fmt: fDeg, target: 'Variation des genoux ≤ 20°',
        why: 'L’élan des jambes réduit le travail des dorsaux et augmente les contraintes sur l’épaule.',
        cue: 'Jambes serrées et gainées, légèrement devant vous (position « hollow »).',
        drills: ['Hollow hold 3 × 30 s', 'Tractions strictes avec pause'],
        eval: (r) => { const v = r.max('kneeAvg') - r.min('kneeAvg'); return { v, s: le(v, 20, 40) }; },
      },
      {
        id: 'sym', label: 'Symétrie gauche / droite', weight: 1.5, fmt: fDeg, target: 'Écart moyen ≤ 10°',
        why: 'Un déséquilibre entre les deux bras peut signaler une faiblesse ou une compensation unilatérale.',
        cue: 'Tirez de façon égale des deux bras, tête centrée entre les mains.',
        drills: ['Rowing unilatéral haltère', 'Tractions à l’élastique avec contrôle miroir'],
        eval: (r) => ({ v: r.mean('elbowDiff'), s: le(r.mean('elbowDiff'), 10, 18) }),
      },
      eccControl(1.0, 0.6, 'Descente contrôlée'),
    ],
  },

  pushup: {
    id: 'pushup', name: 'Pompe', view: 'side', viewLabel: 'De profil',
    tip: 'Filmez de profil, caméra au ras du sol à 2–3 m, du sommet de la tête aux pieds.',
    primary: 'elbow', primaryLabel: 'Angle du coude', restHigh: true, firstPhase: 'ecc', minRange: 35,
    velocityPoint: 'shoulder', velocityLabel: 'épaules', plumb: false,
    metrics: { elbow: M.elbow, bodyLine: M.bodyLine, neck: M.neck, hipDev },
    live: ['elbow', 'bodyLine', 'neck'],
    overlay: [{ metric: 'elbow', joint: ['shoulder', 'elbow', 'wrist'] }, { metric: 'bodyLine', joint: ['shoulder', 'hip', 'ankle'] }],
    checks: [
      {
        id: 'depth', label: 'Amplitude', weight: 3, fmt: fDeg, target: 'Coude ≤ 90°',
        why: 'Descendre la poitrine près du sol travaille pectoraux et triceps sur toute leur course.',
        cue: 'Poitrine à un poing du sol, coudes à 45° du corps.',
        drills: ['Pompes sur surélévation (mains sur banc)', 'Pompes excentriques lentes'],
        eval: (r) => ({ v: r.min('elbow'), s: le(r.min('elbow'), 90, 105) }),
      },
      {
        id: 'plank', label: 'Gainage : corps aligné', weight: 3, fmt: fDeg, target: 'Épaule-hanche-cheville ≥ 165°',
        why: 'Un corps gainé transmet la force et protège le bas du dos ; des hanches qui s’affaissent ou montent signalent un manque de gainage.',
        cue: 'Serrez fessiers et abdos, corps « planche » de la tête aux talons.',
        drills: ['Planche 3 × 30–45 s', 'Pompes sur genoux avec gainage strict', 'Dead bug'],
        eval: (r) => {
          const v = r.min('bodyLine'); const dev = r.mean('hipDev');
          const note = !isFinite(dev) || r.min('bodyLine') >= 165 ? '' : dev > 0 ? 'hanches basses' : 'hanches hautes';
          return { v, s: ge(v, 165, 155), note };
        },
      },
      {
        id: 'head', label: "Tête dans l'alignement", weight: 1.5, fmt: fDeg, target: 'Oreille-épaule-hanche ≥ 150°',
        why: 'Une tête qui tombe ou se relève crée une tension cervicale inutile.',
        cue: 'Regard au sol légèrement devant les mains, nuque longue.',
        drills: ['Pompes avec bâton le long du dos (tête, haut du dos, sacrum)'],
        eval: (r) => ({ v: r.min('neck'), s: ge(r.min('neck'), 150, 140) }),
      },
      {
        id: 'lockout', label: 'Verrouillage en haut', weight: 1.5, fmt: fDeg, target: 'Coude ≥ 160°',
        why: 'Tendre les bras valide l’amplitude et engage les dentelés (protraction des omoplates).',
        cue: 'Poussez le sol jusqu’à bras tendus, en écartant les omoplates.',
        drills: ['Pompes « plus » (push-up plus)'],
        eval: (r) => ({ v: r.max('elbow'), s: ge(r.max('elbow'), 160, 150) }),
      },
      eccControl(0.8, 0.5, 'Descente contrôlée'),
    ],
  },

  curl: {
    id: 'curl', name: 'Curl biceps', view: 'side', viewLabel: 'De profil',
    tip: 'Filmez de profil, bras le plus proche de la caméra entièrement visible, buste et hanches dans le cadre.',
    primary: 'elbow', primaryLabel: 'Angle du coude', restHigh: true, firstPhase: 'con', minRange: 40,
    velocityPoint: 'wrist', velocityLabel: 'poignet', plumb: false,
    metrics: { elbow: M.elbow, upperArm: M.upperArm, trunk: M.trunk },
    live: ['elbow', 'upperArm', 'trunk'],
    overlay: [{ metric: 'elbow', joint: ['shoulder', 'elbow', 'wrist'] }],
    checks: [
      {
        id: 'top', label: 'Contraction complète en haut', weight: 2, fmt: fDeg, target: 'Coude ≤ 55°',
        why: 'Monter jusqu’en haut sollicite le biceps en position raccourcie, là où il produit le pic de contraction.',
        cue: 'Montez jusqu’à ce que l’avant-bras touche presque le biceps, serrez 1 s.',
        drills: ['Curl avec pause en haut', 'Curl concentré'],
        eval: (r) => ({ v: r.min('elbow'), s: le(r.min('elbow'), 55, 70) }),
      },
      {
        id: 'bottom', label: 'Extension complète en bas', weight: 2, fmt: fDeg, target: 'Coude ≥ 150°',
        why: 'Redescendre bras quasi tendu travaille le biceps en étirement, zone clé pour l’hypertrophie.',
        cue: 'Dépliez complètement le bras sans relâcher la tension.',
        drills: ['Curl incliné (banc à 45°)', 'Curl excentrique lent'],
        eval: (r) => ({ v: r.max('elbow'), s: ge(r.max('elbow'), 150, 135) }),
      },
      {
        id: 'elbowFixed', label: 'Coude fixe le long du corps', weight: 2.5, fmt: fDeg, target: 'Bras ≤ 15° de la verticale',
        why: "Avancer le coude fait intervenir l'épaule (deltoïde antérieur) et réduit le travail du biceps.",
        cue: 'Coudes collés aux côtes, seuls les avant-bras bougent.',
        drills: ['Curl dos au mur', 'Curl pupitre (Larry Scott)'],
        eval: (r) => ({ v: r.max('upperArm'), s: le(r.max('upperArm'), 15, 25) }),
      },
      {
        id: 'swing', label: "Pas d'élan du buste", weight: 2.5, fmt: fDeg, target: 'Balancement ≤ 6°',
        why: "Balancer le buste utilise l'élan plutôt que le biceps et sollicite le bas du dos.",
        cue: 'Fessiers et abdos serrés, buste immobile ; baissez la charge si nécessaire.',
        drills: ['Curl assis dos calé', 'Curl dos au mur'],
        eval: (r) => { const v = r.max('trunk') - r.min('trunk'); return { v, s: le(v, 6, 12) }; },
      },
      eccControl(1.2, 0.7, 'Descente contrôlée'),
    ],
  },

  row: {
    id: 'row', name: 'Rowing buste penché', view: 'side', viewLabel: 'De profil',
    tip: 'Filmez de profil, caméra à hauteur de hanche, corps entier et charge visibles.',
    primary: 'elbow', primaryLabel: 'Angle du coude', restHigh: true, firstPhase: 'con', minRange: 35,
    velocityPoint: 'wrist', velocityLabel: 'poignets', plumb: false,
    metrics: { elbow: M.elbow, trunk: M.trunk, knee: M.knee },
    live: ['elbow', 'trunk', 'knee'],
    overlay: [{ metric: 'elbow', joint: ['shoulder', 'elbow', 'wrist'] }, { metric: 'knee', joint: ['hip', 'knee', 'ankle'] }],
    checks: [
      {
        id: 'pull', label: 'Tirage complet', weight: 2.5, fmt: fDeg, target: 'Coude ≤ 80° en fin de tirage',
        why: 'Amener la charge jusqu’au nombril permet une rétraction complète des omoplates.',
        cue: 'Tirez les coudes vers les hanches, serrez les omoplates 1 s.',
        drills: ['Rowing avec pause en contraction', 'Rowing poitrine appuyée (chest-supported)'],
        eval: (r) => ({ v: r.min('elbow'), s: le(r.min('elbow'), 80, 95) }),
      },
      {
        id: 'stable', label: "Buste stable (pas d'élan)", weight: 3, fmt: fDeg, target: 'Variation ≤ 8°',
        why: 'Redresser le buste à chaque répétition remplace le travail du dos par de l’élan et charge les lombaires.',
        cue: 'Buste figé comme sur un banc invisible, seuls les bras bougent.',
        drills: ['Rowing poitrine appuyée', 'Rowing Pendlay (départ du sol)'],
        eval: (r) => { const v = r.max('trunk') - r.min('trunk'); return { v, s: le(v, 8, 15) }; },
      },
      {
        id: 'angle', label: 'Buste penché vers l’avant', weight: 1.5, fmt: fDeg, target: '30° à 75° de la verticale',
        why: 'Un buste suffisamment penché aligne la traction avec les fibres des dorsaux.',
        cue: 'Hanches en arrière, dos plat, buste entre 45° et l’horizontale.',
        drills: ['Romanian deadlift pour apprendre la charnière de hanche'],
        eval: (r) => ({ v: r.mean('trunk'), s: between(r.mean('trunk'), [30, 75], [20, 85]) }),
      },
      {
        id: 'knees', label: 'Genoux légèrement fléchis', weight: 1, fmt: fDeg, target: 'Genou entre 130° et 172°',
        why: 'Une légère flexion des genoux soulage les ischio-jambiers et stabilise le bassin.',
        cue: 'Genoux souples, poids sur le milieu du pied.',
        drills: ['Charnière de hanche au bâton'],
        eval: (r) => ({ v: r.mean('knee'), s: between(r.mean('knee'), [130, 172], [115, 178]) }),
      },
      {
        id: 'ext', label: 'Extension des bras en bas', weight: 1.5, fmt: fDeg, target: 'Coude ≥ 150°',
        why: "Allonger les bras étire les dorsaux et donne une amplitude complète.",
        cue: 'Laissez les épaules descendre vers le sol en bas du mouvement.',
        drills: ['Rowing haltère unilatéral avec étirement'],
        eval: (r) => ({ v: r.max('elbow'), s: ge(r.max('elbow'), 150, 135) }),
      },
      eccControl(0.8, 0.5),
    ],
  },

  lunge: {
    id: 'lunge', name: 'Fente avant', view: 'side', viewLabel: 'De profil',
    tip: 'Filmez de profil, corps entier visible, en laissant de la place dans le sens de la fente.',
    primary: 'kneeFront', primaryLabel: 'Angle du genou avant', restHigh: true, firstPhase: 'ecc', minRange: 35,
    velocityPoint: 'hip', velocityLabel: 'hanche', plumb: false,
    metrics: {
      kneeFront: { label: 'Genou avant', unit: '°', fn: (f) => Math.min(angle3(f.pl('hip'), f.pl('knee'), f.pl('ankle')), angle3(f.pr('hip'), f.pr('knee'), f.pr('ankle'))) },
      trunkMid: { label: 'Buste / verticale', unit: '°', fn: (f) => inclUp(f.mid('hip'), f.mid('shoulder')) },
      frontShin: {
        label: 'Tibia avant', unit: '°',
        fn: (f) => {
          const kl = angle3(f.pl('hip'), f.pl('knee'), f.pl('ankle')), kr = angle3(f.pr('hip'), f.pr('knee'), f.pr('ankle'));
          return kl <= kr ? inclUp(f.pl('ankle'), f.pl('knee')) : inclUp(f.pr('ankle'), f.pr('knee'));
        },
      },
    },
    live: ['kneeFront', 'trunkMid', 'frontShin'],
    overlay: [
      { metric: 'kneeFront', joint: ['hip', 'knee', 'ankle'], side: 'auto' },
    ],
    checks: [
      {
        id: 'depth', label: 'Profondeur', weight: 3, fmt: fDeg, target: 'Genou avant ≤ 95°',
        why: 'Descendre jusqu’à un angle droit au genou avant sollicite pleinement fessiers et quadriceps.',
        cue: 'Le genou arrière vient frôler le sol, à la verticale de la hanche.',
        drills: ['Fente bulgare au poids du corps', 'Fente avec pause de 2 s en bas'],
        eval: (r) => ({ v: r.min('kneeFront'), s: le(r.min('kneeFront'), 95, 110) }),
      },
      {
        id: 'torso', label: 'Buste droit', weight: 2, fmt: fDeg, target: '≤ 15° de la verticale',
        why: 'Un buste vertical maintient la charge sur la jambe avant et protège le bas du dos.',
        cue: 'Poitrine haute, descendez « dans un ascenseur », pas vers l’avant.',
        drills: ['Fente avec bâton dans le dos', 'Fente goblet'],
        eval: (r) => ({ v: r.max('trunkMid'), s: le(r.max('trunkMid'), 15, 25) }),
      },
      {
        id: 'shin', label: 'Genou avant stable', weight: 2, fmt: fDeg, target: 'Tibia ≤ 35° de la verticale',
        why: 'Un pas trop court pousse le genou loin devant et surcharge le tendon rotulien.',
        cue: 'Allongez légèrement le pas, poids sur le talon avant.',
        drills: ['Fente arrière (plus facile à contrôler)', 'Step-up sur banc'],
        eval: (r) => { const v = r.at('frontShin', r.ib); return { v, s: le(v, 35, 45) }; },
      },
      {
        id: 'lockout', label: 'Remontée complète', weight: 1.5, fmt: fDeg, target: 'Genou ≥ 160°',
        why: 'Revenir debout entre chaque répétition garantit l’amplitude complète.',
        cue: 'Poussez dans le talon avant jusqu’à jambe tendue.',
        drills: ['Step-up', 'Fente avec retour en position debout marquée'],
        eval: (r) => ({ v: r.max('kneeFront'), s: ge(r.max('kneeFront'), 160, 150) }),
      },
      eccControl(1.0, 0.6, 'Descente contrôlée'),
    ],
  },
};

// Classement des exercices de base (muscles, équipement, niveau)
const META = {
  squat: [['Quadriceps', 'Fessiers'], 'Barre', 'Intermédiaire'],
  deadlift: [['Ischio-jambiers', 'Fessiers', 'Dos', 'Bas du dos'], 'Barre', 'Intermédiaire'],
  bench: [['Pectoraux', 'Triceps', 'Épaules'], 'Barre', 'Intermédiaire'],
  ohp: [['Épaules', 'Triceps'], 'Barre', 'Intermédiaire'],
  pullup: [['Dos', 'Biceps'], 'Poids du corps', 'Intermédiaire'],
  pushup: [['Pectoraux', 'Triceps'], 'Poids du corps', 'Débutant'],
  curl: [['Biceps'], 'Barre', 'Débutant'],
  row: [['Dos', 'Biceps'], 'Barre', 'Intermédiaire'],
  lunge: [['Quadriceps', 'Fessiers'], 'Poids du corps', 'Débutant'],
};
for (const [id, [muscles, equipment, level]] of Object.entries(META)) Object.assign(EXERCISES[id], { muscles, equipment, level });
EXERCISES.curl.name = 'Curl biceps à la barre';
EXERCISES.deadlift.pauseLabel = 'Pause en haut';
EXERCISES.ohp.pauseLabel = 'Pause en haut';

// Catalogue étendu
for (const ex of [...EXTRA, ...ISO]) {
  if (EXERCISES[ex.id]) throw new Error(`Identifiant d'exercice en double : ${ex.id}`);
  EXERCISES[ex.id] = ex;
}

// Libellé du temps d'arrêt au point de bascule du mouvement
for (const ex of Object.values(EXERCISES)) {
  ex.pauseLabel ??= ex.firstPhase === 'ecc' ? 'Pause basse' : 'Pause en contraction';
  ex.minRange ??= 30;
}

export const MUSCLE_GROUPS = ['Quadriceps', 'Fessiers', 'Ischio-jambiers', 'Adducteurs', 'Mollets', 'Pectoraux', 'Dos', 'Bas du dos', 'Trapèzes', 'Épaules', 'Biceps', 'Triceps', 'Avant-bras', 'Abdominaux', 'Obliques']
  .filter((m) => Object.values(EXERCISES).some((e) => e.muscles.includes(m)));
export const EQUIPMENTS = ['Poids du corps', 'Barre', 'Haltères', 'Kettlebell', 'Machine', 'Poulie', 'Smith machine', 'Élastique', 'Accessoire']
  .filter((q) => Object.values(EXERCISES).some((e) => e.equipment === q));
export const LEVELS = ['Débutant', 'Intermédiaire', 'Avancé'];

export const EXERCISE_LIST = Object.values(EXERCISES).sort((a, b) => a.name.localeCompare(b.name, 'fr'));
