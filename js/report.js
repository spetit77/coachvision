// Rapport d'analyse détaillé (HTML imprimable / PDF)
import { EXERCISES } from './exercises.js?v=4';
import { lineChart, barChart, progressChart, gauge } from './charts.js?v=4';
import { loadRecommendation, verdict } from './analysis.js?v=4';
import { esc, num, fDeg, fSec, fVel, fPct, fCm, fDate, fShortDate, levelOf, STATUS, scoreColor } from './format.js?v=4';

const dot = (s, title = '') => `<span class="dot" style="background:${STATUS[s]?.color || '#94a3b8'}" title="${esc(title || STATUS[s]?.label || '')}"></span>`;
const badge = (s) => `<span class="badge" style="--c:${STATUS[s].color}">${STATUS[s].label}</span>`;

export function renderReport(session, history = []) {
  const r = session.result;
  const ex = EXERCISES[r.exerciseId];
  const s = r.summary;
  const level = levelOf(s.score);
  const hasReps = s.repCount > 0;
  const iso = !!s.isometric;
  const byId = Object.fromEntries(r.checks.map((c) => [c.id, c]));
  const reco = loadRecommendation(s);

  // ---- En-tête -------------------------------------------------------------
  let html = `
  <article class="report">
    <header class="rp-head">
      <div class="rp-brand"><svg class="logo" aria-hidden="true"><use href="#i-logo"/></svg><div>CoachVision<span>Steven Coaching · Rapport d'analyse du mouvement</span></div></div>
      <div class="rp-meta">
        <div><small>Client</small><b>${esc(session.clientName || 'Sans client')}</b></div>
        <div><small>Date</small><b>${fDate(session.date)}</b></div>
        <div><small>Exercice</small><b>${esc(r.exerciseName)}</b></div>
        <div><small>Vue analysée</small><b>${esc(r.viewLabel)} · ${esc(r.sideLabel)}</b></div>
      </div>
    </header>

    <section class="rp-hero">
      <div class="rp-gauge" style="color:#0A0F1A">${gauge(s.score, level.color)}</div>
      <div class="rp-verdict">
        <span class="level" style="--c:${level.color}">${level.label}</span>
        <h1>Score technique ${isFinite(s.score) ? `${s.score}/100` : '—'}</h1>
        <p>${esc(verdict(r))}</p>
        ${r.warnings.map((w) => `<p class="rp-warning">⚠ ${esc(w)}</p>`).join('')}
      </div>
    </section>`;

  // ---- Indicateurs clés ----------------------------------------------------
  const t = s.tempo;
  const h = r.reps[0];
  if (iso) html += `
    <section class="rp-kpis">
      ${kpi('Durée de maintien', fSec(s.holdTime), 'plus long maintien de la position')}
      ${kpi(ex.primaryLabel, h ? fDeg((h.minPrimary + h.maxPrimary) / 2) : '—', 'valeur moyenne pendant le maintien')}
      ${kpi('Plage observée', h ? `${fDeg(h.minPrimary)} – ${fDeg(h.maxPrimary)}` : '—', 'minimum – maximum')}
      ${kpi('Stabilité', isFinite(s.stability) ? `± ${num(s.stability, 1)}°` : '—', 'écart-type de l’alignement')}
    </section>`;
  else html += `
    <section class="rp-kpis">
      ${kpi('Répétitions', s.repCount, 'détectées automatiquement')}
      ${kpi('Amplitude moyenne', fDeg(s.romMean), ex.primaryLabel.toLowerCase())}
      ${kpi('Tempo moyen', hasReps ? `${num(t.ecc, 1)}-${num(t.pauseBottom, 1)}-${num(t.con, 1)}` : '—', 'excentrique · pause · concentrique (s)')}
      ${kpi('Vitesse concentrique', fVel(s.velMean), `moyenne · ${ex.velocityLabel}`)}
      ${kpi('Perte de vitesse', fPct(s.velLoss), 'entre début et fin de série')}
      ${kpi('Répétitions en réserve', s.rir ? s.rir.label : '—', 'estimation par la vitesse')}
      ${kpi('Régularité', isFinite(s.consistency) ? `${s.consistency}/100` : '—', 'amplitude et rythme')}
      ${kpi('Temps sous tension', fSec(s.tut), 'cumulé sur la série')}
    </section>`;

  if (!hasReps) {
    html += `
    <section class="rp-section">
      <h2>${iso ? 'Aucun maintien détecté' : 'Aucune répétition détectée'}</h2>
      <p>${iso ? 'La position cible n’a pas été tenue au moins 2 secondes de façon reconnaissable.' : 'Le mouvement n\'a pas pu être découpé en répétitions complètes.'} Points à vérifier :</p>
      <ul class="rp-list">
        <li>L'exercice sélectionné correspond bien à la vidéo (${esc(r.exerciseName)}).</li>
        <li>${esc(ex.tip)}</li>
        <li>Le mouvement complet (position de départ, point bas, retour) est visible au moins une fois.</li>
        <li>Une seule personne est dans le champ, avec un éclairage suffisant.</li>
      </ul>
    </section>`;
    return html + footer(session) + '</article>';
  }

  // ---- Priorité ------------------------------------------------------------
  const pr = byId[r.priority];
  if (pr) {
    html += `
    <section class="rp-priority">
      <div class="tag">Priorité n°1</div>
      <h2>${esc(pr.label)}</h2>
      <p><b>Constat :</b> ${iso ? '' : `conforme sur ${pr.counts.ok}/${pr.measured} répétitions — `}mesure${iso ? '' : ' moyenne'} ${esc(pr.meanDisplay)} (cible : ${esc(pr.target)}).</p>
      <p><b>Consigne à donner :</b> « ${esc(pr.cue)} »</p>
    </section>`;
  }

  // ---- Critères ------------------------------------------------------------
  html += `
    <section class="rp-section">
      <h2>Analyse critère par critère</h2>
      <table class="rp-table">
        <thead><tr><th>Critère</th><th>Cible</th><th>Mesure moyenne</th><th>Conformité</th><th>Statut</th></tr></thead>
        <tbody>
        ${r.checks.map((c) => `
          <tr>
            <td><b>${esc(c.label)}</b><div class="why">${esc(c.why)}</div></td>
            <td>${esc(c.target)}</td>
            <td class="num">${esc(c.meanDisplay)}</td>
            <td>${c.measured ? conformity(c) : '—'}</td>
            <td>${badge(c.status)}</td>
          </tr>`).join('')}
        </tbody>
      </table>
    </section>`;

  // ---- Graphiques -----------------------------------------------------------
  const bands = r.reps.map((rp) => ({ t0: rp.tStart, t1: rp.tEnd, fill: hexA(scoreColor(rp.score), 0.12), label: `R${rp.n}` }));
  const series = [{ values: r.series.primary, color: '#E5A300', label: r.series.primaryLabel, width: 2.4 }];
  const extraColors = ['#0A0F1A', '#5C6675'];
  r.series.extra.forEach((e, i) => series.push({ values: e.values, color: extraColors[i], label: e.label, width: 1.6, dash: '5 3' }));
  html += `
    <section class="rp-section">
      <h2>Courbe du mouvement</h2>
      <p class="muted">Évolution des angles articulaires sur toute la vidéo. Les zones colorées correspondent aux répétitions détectées (couleur selon le score).</p>
      ${lineChart({ t: r.series.t, series, bands })}
    </section>${iso ? '' : `
    <section class="rp-grid2">
      <div class="rp-section">
        <h2>Score par répétition</h2>
        ${barChart({ labels: r.reps.map((x) => `R${x.n}`), values: r.reps.map((x) => x.score), colors: (v) => scoreColor(v), yMax: 110, width: 380, height: 200, ref: { value: s.score, label: `moy. ${s.score}` } })}
      </div>
      <div class="rp-section">
        <h2>Vitesse concentrique (m/s)</h2>
        ${barChart({ labels: r.reps.map((x) => `R${x.n}`), values: r.reps.map((x) => x.velMean), colors: '#182031', width: 380, height: 200, decimals: 2 })}
      </div>
    </section>`}`;

  // ---- Détail par répétition ------------------------------------------------
  if (!iso) html += `
    <section class="rp-section">
      <h2>Détail par répétition</h2>
      <div class="table-scroll">
      <table class="rp-table compact">
        <thead><tr>
          <th>Rép.</th><th>Score</th><th>Amplitude</th><th>Excentrique</th><th>${esc(ex.pauseLabel)}</th><th>Concentrique</th><th>Vitesse moy.</th><th>Vitesse pic</th>
          ${r.checks.map((c, i) => `<th class="ck" title="${esc(c.label)}">C${i + 1}</th>`).join('')}
        </tr></thead>
        <tbody>
        ${r.reps.map((rp) => `
          <tr>
            <td><b>${rp.n}</b>${rp.n === s.bestRep ? ' <span class="mini ok">meilleure</span>' : rp.n === s.worstRep ? ' <span class="mini bad">moins bonne</span>' : ''}</td>
            <td><b style="color:${scoreColor(rp.score)}">${rp.score}</b></td>
            <td class="num">${fDeg(rp.rom)}</td>
            <td class="num">${fSec(rp.ecc)}</td>
            <td class="num">${fSec(rp.pauseBottom)}</td>
            <td class="num">${fSec(rp.con)}</td>
            <td class="num">${fVel(rp.velMean)}</td>
            <td class="num">${fVel(rp.velPeak)}</td>
            ${rp.checks.map((c) => `<td class="ck">${dot(c.status, `${byId[c.id].label} : ${valueFmt(ex, c)}`)}</td>`).join('')}
          </tr>`).join('')}
        </tbody>
      </table>
      </div>
      <p class="legend">${r.checks.map((c, i) => `<span><b>C${i + 1}</b> ${esc(c.label)}</span>`).join('')}</p>
    </section>`;

  // ---- Galerie ---------------------------------------------------------------
  if (session.thumbs?.length) {
    html += `
    <section class="rp-section">
      <h2>${iso ? 'Position pendant le maintien' : ex.firstPhase === 'ecc' ? 'Position basse de chaque répétition' : 'Position au point de bascule de chaque répétition'}</h2>
      <div class="rp-gallery">
        ${session.thumbs.map((th) => {
          const rp = r.reps.find((x) => x.n === th.rep);
          return `<figure><img src="${th.src}" alt="Répétition ${th.rep}"><figcaption><b>R${th.rep}</b><span style="color:${scoreColor(rp?.score)}">${rp?.score ?? ''}</span></figcaption></figure>`;
        }).join('')}
      </div>
    </section>`;
  }

  // ---- Points forts / axes -------------------------------------------------
  const strengths = r.strengths.map((id) => byId[id]);
  const improvements = r.improvements.map((id) => byId[id]);
  html += `
    <section class="rp-grid2">
      <div class="rp-section rp-good">
        <h2>Points forts</h2>
        ${strengths.length ? `<ul class="rp-list">${strengths.map((c) => `<li><b>${esc(c.label)}</b> — ${c.counts.ok}/${c.measured} répétitions conformes (${esc(c.meanDisplay)}).</li>`).join('')}</ul>` : '<p class="muted">Aucun critère pleinement maîtrisé sur cette série.</p>'}
      </div>
      <div class="rp-section rp-bad">
        <h2>Axes d'amélioration</h2>
        ${improvements.length ? `<ul class="rp-list">${improvements.map((c) => `<li><b>${esc(c.label)}</b> — ${c.counts.ok}/${c.measured} conformes, moyenne ${esc(c.meanDisplay)} (cible ${esc(c.target)}).</li>`).join('')}</ul>` : '<p class="muted">Aucun axe majeur : tous les critères sont conformes.</p>'}
      </div>
    </section>`;

  // ---- Analyse de la série ---------------------------------------------------
  if (r.insights.length || reco) {
    html += `
    <section class="rp-section">
      <h2>${iso ? "Maintien, stabilité et progression" : "Fatigue, régularité et charge"}</h2>
      <div class="rp-insights">
        ${r.insights.map((i) => insight(i)).join('')}
        ${reco ? insight({ ...reco, title: `Recommandation de charge : ${reco.title}` }) : ''}
      </div>
    </section>`;
  }

  // ---- Plan d'action ---------------------------------------------------------
  const plan = improvements.slice(0, 3);
  if (plan.length) {
    html += `
    <section class="rp-section">
      <h2>Plan d'action</h2>
      <div class="rp-plan">
        ${plan.map((c, i) => `
        <div class="plan-item">
          <div class="plan-n">${i + 1}</div>
          <div>
            <h3>${esc(c.label)}</h3>
            <p><b>Pourquoi :</b> ${esc(c.why)}</p>
            <p><b>Consigne :</b> « ${esc(c.cue)} »</p>
            <p><b>Exercices correctifs :</b></p>
            <ul>${c.drills.map((d) => `<li>${esc(d)}</li>`).join('')}</ul>
          </div>
        </div>`).join('')}
      </div>
    </section>`;
  }

  // ---- Historique ------------------------------------------------------------
  const hist = history.filter((h) => h.exerciseId === r.exerciseId && isFinite(h.result?.summary?.score))
    .sort((a, b) => a.date.localeCompare(b.date));
  if (hist.length >= 2) {
    const first = hist[0].result.summary.score;
    const delta = s.score - first;
    html += `
    <section class="rp-section">
      <h2>Évolution sur ${hist.length} séances</h2>
      <p class="muted">Score technique au ${esc(r.exerciseName.toLowerCase())} depuis le ${fDate(hist[0].date)} : ${delta >= 0 ? '+' : ''}${delta} points.</p>
      ${progressChart({ points: hist.slice(-12).map((h) => ({ value: h.result.summary.score, label: fShortDate(h.date), current: h.id === session.id })) })}
    </section>`;
  }

  // ---- Notes du coach --------------------------------------------------------
  html += `
    <section class="rp-section">
      <h2>Notes du coach</h2>
      <textarea id="coachNotes" class="rp-notes" placeholder="Ajoutez vos observations, la charge utilisée, le ressenti du client…">${esc(session.notes || '')}</textarea>
      <div class="rp-notes-print">${esc(session.notes || '') || '<span class="muted">—</span>'}</div>
    </section>`;

  return html + footer(session) + '</article>';
}

function footer(session) {
  const r = session.result;
  return `
    <footer class="rp-foot">
      <h3>Méthodologie et limites</h3>
      <p>Analyse réalisée localement avec MediaPipe Pose Landmarker (Google), qui estime 33 points du corps sur chaque image (${num(r.fps, 0)} images/s analysées, détection sur ${Math.round(r.validRatio * 100)} % des images). Les angles sont mesurés en 2D dans le plan de la caméra ; les distances et vitesses sont estimées à partir de la taille déclarée (${r.heightCm} cm). Les répétitions en réserve sont estimées à partir de la perte de vitesse et restent indicatives. Ce rapport est un outil d'aide à la décision et ne remplace pas l'œil du coach ni un avis médical.</p>
      <p class="muted">Vidéo : ${esc(session.fileName || '—')} · durée analysée ${fSec(r.duration)} · généré le ${new Date(session.date).toLocaleString('fr-FR')}</p>
    </footer>`;
}

function kpi(label, value, sub) {
  return `<div class="kpi"><small>${esc(label)}</small><b>${esc(String(value ?? '—'))}</b><span>${esc(sub)}</span></div>`;
}

function conformity(c) {
  const n = c.measured;
  const w = (k) => ((c.counts[k] / n) * 100).toFixed(1);
  return `<div class="conf"><div class="conf-bar"><i style="width:${w('ok')}%;background:${STATUS.ok.color}"></i><i style="width:${w('warn')}%;background:${STATUS.warn.color}"></i><i style="width:${w('bad')}%;background:${STATUS.bad.color}"></i></div><span>${c.counts.ok}/${n}</span></div>`;
}

function insight(i) {
  return `<div class="insight ${i.type}"><b>${esc(i.title)}</b><p>${esc(i.text)}</p></div>`;
}

function valueFmt(ex, c) {
  const def = ex.checks.find((x) => x.id === c.id);
  return def ? def.fmt(c.value) + (c.note ? ` (${c.note})` : '') : '';
}

function hexA(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}
