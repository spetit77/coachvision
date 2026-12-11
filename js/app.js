// CoachVision — application d'analyse du mouvement pour coachs sportifs
import { Clients, Sessions, uid } from './storage.js?v=4';
import { EXERCISES, EXERCISE_LIST, MUSCLE_GROUPS, EQUIPMENTS, LEVELS } from './exercises.js?v=4';
import { QUALITY, loadLandmarker, loadVideoElement, ensureDuration, readyVideo, processVideo, detectLive, seek } from './pose.js?v=4';
import { prepareTrack, analyze } from './analysis.js?v=4';
import { drawOverlay, drawSkeleton, drawHud } from './overlay.js?v=4';
import { renderReport } from './report.js?v=4';
import { gauge, progressChart } from './charts.js?v=4';
import { makeDemo } from './demo.js?v=4';
import { esc, num, fDeg, fSec, fCm, fDate, fDateTime, fShortDate, levelOf, STATUS, scoreColor } from './format.js?v=4';

const app = document.getElementById('app');
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const state = { current: null, demo: null, cleanup: [] };
const MAX_SECONDS = 90;

const onLeave = (fn) => state.cleanup.push(fn);
const runCleanup = () => state.cleanup.splice(0).forEach((fn) => { try { fn(); } catch (e) { console.warn(e); } });
const tick = () => new Promise((r) => setTimeout(r, 0));

function toast(msg, type = 'info') {
  const el = $('#toast');
  el.textContent = msg;
  el.className = `toast show ${type}`;
  clearTimeout(el._t);
  el._t = setTimeout(() => (el.className = 'toast'), 3500);
}

function download(blob, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

const slug = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const errorBox = (msg, back = '#/') => `<div class="page narrow"><div class="card error-card"><h2>Une erreur est survenue</h2><p>${esc(msg)}</p><a class="btn btn-primary" href="${back}">Retour</a></div></div>`;

// ---------------------------------------------------------------------------
// Routage
// ---------------------------------------------------------------------------
async function route() {
  runCleanup();
  const hash = location.hash.slice(1) || '/';
  const [path, qs] = hash.split('?');
  const parts = path.split('/').filter(Boolean);
  const params = new URLSearchParams(qs || '');
  $$('[data-nav]').forEach((a) => a.classList.toggle('active', a.dataset.nav === (parts[0] || 'home')));
  window.scrollTo(0, 0);
  try {
    switch (parts[0]) {
      case undefined: return await viewHome();
      case 'clients': return await viewClients();
      case 'client': return await viewClient(parts[1]);
      case 'nouvelle': return await viewNew(params.get('client'), params.get('ex'));
      case 'analyse': return viewPlayer();
      case 'rapport': return await viewReport(parts[1]);
      default: return await viewHome();
    }
  } catch (e) {
    console.error(e);
    app.innerHTML = errorBox(e.message);
  }
}
window.addEventListener('hashchange', route);

// ---------------------------------------------------------------------------
// Tableau de bord
// ---------------------------------------------------------------------------
function sessionRow(s, withClient = true) {
  const sc = s.result?.summary?.score;
  const lv = levelOf(sc);
  return `<a class="row-item" href="#/rapport/${s.id}">
    <div class="ri-score" style="--c:${lv.color}">${isFinite(sc) ? sc : '—'}</div>
    <div class="ri-main"><b>${esc(s.result.exerciseName)}</b><span>${withClient ? `${esc(s.clientName || 'Sans client')} · ` : ''}${fDateTime(s.date)}</span></div>
    <div class="ri-side"><span>${s.result.summary.repCount} rép.</span><span class="lvl" style="--c:${lv.color}">${lv.label}</span></div>
  </a>`;
}

async function viewHome() {
  const [clients, sessions] = await Promise.all([Clients.all(), Sessions.all()]);
  const scores = sessions.map((s) => s.result?.summary?.score).filter(isFinite);
  const avg = scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : null;
  app.innerHTML = `
  <section class="page hero">
    <div class="hero-text">
      <p class="eyebrow">Analyse vidéo pour coachs sportifs</p>
      <h1>Chaque répétition de vos clients, <span class="chrome">mesurée et expliquée.</span></h1>
      <p class="lead">Importez une vidéo ou filmez en direct. MediaPipe suit 33 points du corps à chaque image : CoachVision compte les répétitions, mesure angles, tempo et vitesse, note la technique et génère un rapport détaillé en français.</p>
      <div class="cta">
        <a class="btn btn-primary btn-lg" href="#/nouvelle">Nouvelle analyse</a>
        <button class="btn btn-ghost btn-lg" id="demoBtn">Voir un exemple de rapport</button>
      </div>
      <p class="fine">Traitement 100 % local : les vidéos ne quittent jamais cet ordinateur.</p>
    </div>
    <div class="hero-stats">
      <div class="stat"><b>${clients.length}</b><span>client${clients.length > 1 ? 's' : ''}</span></div>
      <div class="stat"><b>${sessions.length}</b><span>analyse${sessions.length > 1 ? 's' : ''}</span></div>
      <div class="stat"><b>${avg ?? '—'}</b><span>score moyen</span></div>
      <div class="stat"><b>${EXERCISE_LIST.length}</b><span>exercices</span></div>
    </div>
  </section>

  <section class="page">
    <div class="section-head"><h2>Analyses récentes</h2>${sessions.length ? '<a href="#/clients">Voir les clients →</a>' : ''}</div>
    ${sessions.length
      ? `<div class="list">${sessions.slice(0, 8).map((s) => sessionRow(s)).join('')}</div>`
      : `<div class="empty card"><p>Aucune analyse pour l'instant.</p><p class="muted">Commencez par créer un client, puis lancez une analyse à partir d'une vidéo filmée de profil.</p><a class="btn btn-primary" href="#/clients">Créer un client</a></div>`}
  </section>

  <section class="page">
    <div class="section-head"><h2>${EXERCISE_LIST.length} exercices pris en charge</h2><a href="#/nouvelle">Lancer une analyse →</a></div>
    <p class="muted">Classés par groupe musculaire principal. Cliquez sur un exercice pour lancer directement son analyse.</p>
    <div class="ex-overview">
      ${MUSCLE_GROUPS.map((m) => {
        const list = EXERCISE_LIST.filter((e) => e.muscles[0] === m);
        if (!list.length) return '';
        return `<div class="card ex-ov"><div class="ex-ov-h"><b>${esc(m)}</b><span class="muted">${list.length}</span></div>
          <div class="ex-ov-list">${list.map((e) => `<a href="#/nouvelle?ex=${e.id}" title="${esc(e.equipment)} · ${esc(e.level)} · ${esc(e.viewLabel)} · ${e.checks.length} critères">${esc(e.name)}</a>`).join('')}</div></div>`;
      }).join('')}
    </div>
  </section>

  <section class="page">
    <div class="section-head"><h2>Comment ça marche</h2></div>
    <div class="how">
      <div class="card"><span class="how-n">1</span><b>Filmez</b><p class="muted">De profil (de face pour les tractions), corps entier dans le cadre, caméra stable à hauteur de hanche.</p></div>
      <div class="card"><span class="how-n">2</span><b>Analysez</b><p class="muted">MediaPipe détecte 33 points du corps sur chaque image. Les répétitions et leurs phases sont découpées automatiquement.</p></div>
      <div class="card"><span class="how-n">3</span><b>Corrigez</b><p class="muted">Revoyez la vidéo annotée, partagez le rapport PDF et suivez la progression du client séance après séance.</p></div>
    </div>
  </section>`;
  $('#demoBtn').onclick = openDemo;
}

// ---------------------------------------------------------------------------
// Clients
// ---------------------------------------------------------------------------
const OBJECTIVES = ['Remise en forme', 'Force', 'Hypertrophie', 'Perte de poids', 'Performance sportive', 'Rééducation / prévention'];

function clientForm(c = {}) {
  return `
  <form class="client-form" id="clientForm">
    <label class="field"><span>Nom complet *</span><input name="name" required value="${esc(c.name || '')}" placeholder="Ex. Camille Martin"></label>
    <label class="field"><span>Taille (cm) *</span><input name="heightCm" type="number" min="100" max="230" required value="${c.heightCm || ''}" placeholder="175"></label>
    <label class="field"><span>Année de naissance</span><input name="birthYear" type="number" min="1920" max="2025" value="${c.birthYear || ''}"></label>
    <label class="field"><span>Objectif</span><select name="objective">${OBJECTIVES.map((o) => `<option ${o === c.objective ? 'selected' : ''}>${o}</option>`).join('')}</select></label>
    <label class="field full"><span>Notes (antécédents, matériel, points d'attention)</span><textarea name="notes" rows="2">${esc(c.notes || '')}</textarea></label>
    <div class="full form-actions"><button class="btn btn-primary" type="submit">${c.id ? 'Enregistrer' : 'Ajouter le client'}</button>${c.id ? '<button class="btn btn-ghost" type="button" id="cancelEdit">Annuler</button>' : ''}</div>
  </form>`;
}

function readClientForm(form, base = {}) {
  const d = Object.fromEntries(new FormData(form));
  return {
    ...base,
    id: base.id || uid(),
    name: d.name.trim(),
    heightCm: +d.heightCm,
    birthYear: d.birthYear ? +d.birthYear : null,
    objective: d.objective,
    notes: d.notes.trim(),
    createdAt: base.createdAt || new Date().toISOString(),
  };
}

async function viewClients() {
  const [clients, sessions] = await Promise.all([Clients.all(), Sessions.all()]);
  app.innerHTML = `
  <div class="page">
    <div class="section-head"><h1>Clients</h1></div>
    <div class="clients-layout">
      <div>
        ${clients.length ? `<div class="client-grid">${clients.map((c) => {
          const cs = sessions.filter((s) => s.clientId === c.id);
          const last = cs[0];
          const sc = last?.result?.summary?.score;
          return `<a class="card client-card" href="#/client/${c.id}">
            <div class="avatar">${esc(c.name.split(' ').map((w) => w[0]).slice(0, 2).join('').toUpperCase())}</div>
            <div class="cc-main"><b>${esc(c.name)}</b><span class="muted">${esc(c.objective || '')} · ${c.heightCm} cm</span>
              <span class="muted">${cs.length} analyse${cs.length > 1 ? 's' : ''}${last ? ` · dernière le ${fDate(last.date)}` : ''}</span></div>
            ${isFinite(sc) ? `<div class="ri-score" style="--c:${levelOf(sc).color}">${sc}</div>` : ''}
          </a>`;
        }).join('')}</div>` : '<div class="empty card"><p>Aucun client enregistré.</p><p class="muted">Ajoutez votre premier client avec le formulaire.</p></div>'}
      </div>
      <aside class="card"><h2>Nouveau client</h2>${clientForm()}</aside>
    </div>
  </div>`;
  $('#clientForm').onsubmit = async (e) => {
    e.preventDefault();
    const c = readClientForm(e.target);
    await Clients.put(c);
    toast(`${c.name} ajouté(e)`, 'ok');
    location.hash = `#/client/${c.id}`;
  };
}

async function viewClient(id) {
  const c = await Clients.get(id);
  if (!c) { app.innerHTML = errorBox('Client introuvable.', '#/clients'); return; }
  const sessions = await Sessions.byClient(id);
  const byEx = {};
  sessions.forEach((s) => (byEx[s.exerciseId] ??= []).push(s));
  const age = c.birthYear ? new Date().getFullYear() - c.birthYear : null;
  app.innerHTML = `
  <div class="page">
    <a class="back" href="#/clients">← Clients</a>
    <div class="client-head">
      <div class="avatar lg">${esc(c.name.split(' ').map((w) => w[0]).slice(0, 2).join('').toUpperCase())}</div>
      <div class="grow">
        <h1>${esc(c.name)}</h1>
        <p class="muted">${c.heightCm} cm${age ? ` · ${age} ans` : ''} · ${esc(c.objective || '')}</p>
        ${c.notes ? `<p class="client-notes">${esc(c.notes)}</p>` : ''}
      </div>
      <div class="actions">
        <a class="btn btn-primary" href="#/nouvelle?client=${c.id}">Nouvelle analyse</a>
        <button class="btn btn-ghost" id="editClient">Modifier</button>
        <button class="btn btn-ghost danger" id="delClient">Supprimer</button>
      </div>
    </div>
    <div id="editZone" class="card hidden">${clientForm(c)}</div>

    ${Object.keys(byEx).length ? `
    <div class="section-head"><h2>Progression par exercice</h2></div>
    <div class="progress-grid">
      ${Object.entries(byEx).map(([exId, list]) => {
        const sorted = [...list].sort((a, b) => a.date.localeCompare(b.date));
        const last = sorted[sorted.length - 1].result.summary;
        const first = sorted[0].result.summary;
        const delta = isFinite(last.score) && isFinite(first.score) ? last.score - first.score : null;
        return `<div class="card light-chart">
          <div class="pg-head"><b>${esc(EXERCISES[exId]?.name || exId)}</b><span>${sorted.length} séance${sorted.length > 1 ? 's' : ''}${delta !== null && sorted.length > 1 ? ` · <b style="color:${delta >= 0 ? '#27C26E' : '#FF4D4D'}">${delta >= 0 ? '+' : ''}${delta} pts</b>` : ''}</span></div>
          ${sorted.length > 1
            ? progressChart({ points: sorted.slice(-12).map((s) => ({ value: s.result.summary.score || 0, label: fShortDate(s.date) })), height: 170 })
            : `<p class="muted">Score actuel : <b>${last.score ?? '—'}</b>/100. Une deuxième analyse affichera la courbe de progression.</p>`}
        </div>`;
      }).join('')}
    </div>` : ''}

    <div class="section-head"><h2>Historique des analyses</h2></div>
    ${sessions.length ? `<div class="list">${sessions.map((s) => sessionRow(s, false)).join('')}</div>`
      : `<div class="empty card"><p>Aucune analyse pour ce client.</p><a class="btn btn-primary" href="#/nouvelle?client=${c.id}">Lancer une première analyse</a></div>`}
  </div>`;

  $('#editClient').onclick = () => $('#editZone').classList.toggle('hidden');
  $('#cancelEdit').onclick = () => $('#editZone').classList.add('hidden');
  $('#clientForm').onsubmit = async (e) => {
    e.preventDefault();
    await Clients.put(readClientForm(e.target, c));
    toast('Fiche client mise à jour', 'ok');
    route();
  };
  $('#delClient').onclick = async () => {
    if (!confirm(`Supprimer ${c.name} et ses ${sessions.length} analyse(s) ? Cette action est définitive.`)) return;
    await Clients.del(c.id);
    toast('Client supprimé');
    location.hash = '#/clients';
  };
}

// ---------------------------------------------------------------------------
// Nouvelle analyse
// ---------------------------------------------------------------------------
async function viewNew(preClientId, preExId) {
  const clients = await Clients.all();
  const form = {
    clientId: preClientId || clients[0]?.id || '',
    exerciseId: EXERCISES[preExId] ? preExId : 'squat', heightCm: 175, url: null, fileName: '', duration: 0, start: 0, end: 0, quality: 'standard',
  };
  const cl = clients.find((c) => c.id === form.clientId);
  if (cl) form.heightCm = cl.heightCm;

  app.innerHTML = `
  <div class="page narrow">
    <p class="eyebrow">Nouvelle analyse</p>
    <h1>Analyser <span class="chrome">une série.</span></h1>

    <div class="step card">
      <h2><span>1</span> Client</h2>
      <div class="field-row">
        <select id="fClient">
          <option value="">Sans client (analyse ponctuelle)</option>
          ${clients.map((c) => `<option value="${c.id}" ${c.id === form.clientId ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}
        </select>
        <a class="btn btn-ghost" href="#/clients">+ Nouveau client</a>
      </div>
      <label class="field"><span>Taille</span>
        <div class="input-unit"><input id="fHeight" type="number" min="100" max="230" value="${form.heightCm}"><em>cm</em></div>
        <small class="muted">Sert à convertir les pixels en centimètres et en vitesses réelles.</small>
      </label>
    </div>

    <div class="step card">
      <h2><span>2</span> Exercice</h2>
      <div class="ex-filters">
        <input type="search" id="exSearch" placeholder="Rechercher un exercice (ex. : squat, curl, poulie…)" autocomplete="off">
        <select id="exEquip"><option value="">Tout équipement</option>${EQUIPMENTS.map((q) => `<option>${esc(q)}</option>`).join('')}</select>
        <select id="exLevel"><option value="">Tous niveaux</option>${LEVELS.map((q) => `<option>${esc(q)}</option>`).join('')}</select>
      </div>
      <div class="ex-chips" id="exMuscles">
        <button type="button" class="chip active" data-m="">Tous</button>
        ${MUSCLE_GROUPS.map((m) => `<button type="button" class="chip" data-m="${esc(m)}">${esc(m)}</button>`).join('')}
      </div>
      <div class="ex-selected" id="exSelected"></div>
      <div class="ex-grid" id="exGrid"></div>
      <p class="muted ex-count" id="exCount"></p>
    </div>

    <div class="step card">
      <h2><span>3</span> Vidéo</h2>
      <div class="tabs">
        <button type="button" class="tab sel" data-tab="file">Importer une vidéo</button>
        <button type="button" class="tab" data-tab="cam">Filmer avec la webcam</button>
      </div>
      <div class="tab-pane" data-pane="file">
        <label class="drop" id="drop">
          <input type="file" id="fFile" accept="video/*,.mov,.mp4,.m4v,.webm" hidden>
          <b>Déposez la vidéo ici</b>
          <span>ou cliquez pour choisir un fichier (MP4, MOV, WebM). ${MAX_SECONDS} s maximum analysées.</span>
        </label>
      </div>
      <div class="tab-pane hidden" data-pane="cam">
        <div class="cam-choice" id="camChoice" role="group" aria-label="Choix de la caméra">
          <button type="button" class="cam-opt" data-facing="environment"><b>Caméra arrière</b><span>Pour filmer votre client</span></button>
          <button type="button" class="cam-opt" data-facing="user"><b>Caméra avant</b><span>Mode selfie, pour se filmer soi-même</span></button>
        </div>
        <label class="field cam-device hidden" id="camDeviceWrap"><span>Caméra utilisée</span><select id="camDevice"></select></label>
        <div class="cam-stage hidden" id="camStage">
          <video id="camVideo" playsinline muted></video>
          <canvas id="camCanvas"></canvas>
          <button type="button" class="cam-flip" id="camFlip" title="Basculer caméra avant / arrière" aria-label="Basculer caméra avant / arrière">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><path d="M9.5 13.5a2.5 2.5 0 0 1 4.6-1.4M14.5 13.5a2.5 2.5 0 0 1-4.6 1.4"/><path d="M14.4 10.6l-.3 1.5 1.5.3M9.6 16.4l.3-1.5-1.5-.3"/></svg>
          </button>
          <div class="cam-label" id="camLabel"></div>
          <div class="cam-count hidden" id="camCount"></div>
          <div class="cam-rec hidden" id="camRec">● REC <span id="camTime">0:00</span></div>
        </div>
        <div class="cam-actions">
          <button type="button" class="btn btn-ghost" id="camStart">Activer la caméra</button>
          <button type="button" class="btn btn-primary hidden" id="camRecord">Enregistrer (décompte de 5 s)</button>
          <button type="button" class="btn btn-danger hidden" id="camStop">Arrêter l'enregistrement</button>
        </div>
        <small class="muted">L'aperçu affiche le squelette en direct pour vérifier le cadrage (en mode selfie, l'aperçu est inversé comme un miroir, mais la vidéo enregistrée ne l'est pas). Enregistrement limité à 60 s.</small>
      </div>
      <div id="preview" class="preview hidden">
        <video id="pv" controls playsinline muted></video>
        <div class="trim">
          <label class="field"><span>Début (s)</span><input id="fStart" type="number" step="0.1" min="0" value="0"></label>
          <label class="field"><span>Fin (s)</span><input id="fEnd" type="number" step="0.1" min="0" value="0"></label>
          <button type="button" class="btn btn-ghost btn-sm" id="setStart">Début = position actuelle</button>
          <button type="button" class="btn btn-ghost btn-sm" id="setEnd">Fin = position actuelle</button>
        </div>
        <p class="muted" id="pvInfo"></p>
      </div>
    </div>

    <div class="step card">
      <h2><span>4</span> Précision</h2>
      <div class="q-grid">
        ${Object.entries(QUALITY).map(([k, q]) => `<label class="q-opt"><input type="radio" name="q" value="${k}" ${k === form.quality ? 'checked' : ''}><b>${q.label}</b><span>${q.detail}</span></label>`).join('')}
      </div>
    </div>

    <button class="btn btn-primary btn-lg btn-block" id="go" disabled>Analyser le mouvement</button>
    <p class="fine center">Traitement 100 % local dans votre navigateur : la vidéo n'est jamais envoyée sur un serveur.</p>
  </div>`;

  // Client & taille
  $('#fClient').onchange = (e) => {
    form.clientId = e.target.value;
    const c = clients.find((x) => x.id === form.clientId);
    if (c) { form.heightCm = c.heightCm; $('#fHeight').value = c.heightCm; }
  };
  $('#fHeight').oninput = (e) => (form.heightCm = +e.target.value);

  // Exercice
  const filt = { q: '', muscle: '', equip: '', level: '' };
  const norm = (x) => x.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const showSelected = () => {
    const e = EXERCISES[form.exerciseId];
    $('#exSelected').innerHTML = `<div><span class="eyebrow">Exercice choisi</span><b>${esc(e.name)}</b>
      <span class="muted">${esc(e.muscles.join(' · '))} — ${esc(e.equipment)} · ${esc(e.level)} · ${e.isometric ? 'maintien chronométré' : `${e.checks.length} critères`}</span></div>
      <p class="tip"><b>Cadrage conseillé (${esc(e.viewLabel.toLowerCase())}) :</b> ${esc(e.tip)}</p>`;
  };
  const renderGrid = () => {
    const words = norm(filt.q).split(/\s+/).filter(Boolean);
    const list = EXERCISE_LIST.filter((e) => {
      if (filt.muscle && !e.muscles.includes(filt.muscle)) return false;
      if (filt.equip && e.equipment !== filt.equip) return false;
      if (filt.level && e.level !== filt.level) return false;
      const hay = norm(`${e.name} ${e.muscles.join(' ')} ${e.equipment} ${e.level}`);
      return words.every((w) => hay.includes(w));
    });
    $('#exGrid').innerHTML = list.length
      ? list.map((e) => `<button type="button" class="ex-card ${e.id === form.exerciseId ? 'sel' : ''}" data-ex="${e.id}"><b>${esc(e.name)}</b><span>${esc(e.muscles[0])} · ${esc(e.equipment)}</span><em class="lvl lvl-${LEVELS.indexOf(e.level)}">${esc(e.level)}</em></button>`).join('')
      : '<p class="muted">Aucun exercice ne correspond à ces filtres.</p>';
    $('#exCount').textContent = `${list.length} exercice${list.length > 1 ? 's' : ''} sur ${EXERCISE_LIST.length}`;
    $$('#exGrid .ex-card').forEach((b) => (b.onclick = () => {
      form.exerciseId = b.dataset.ex;
      $$('#exGrid .ex-card').forEach((x) => x.classList.toggle('sel', x === b));
      showSelected();
    }));
  };
  showSelected(); renderGrid();
  $('#exSearch').oninput = (e) => { filt.q = e.target.value; renderGrid(); };
  $('#exEquip').onchange = (e) => { filt.equip = e.target.value; renderGrid(); };
  $('#exLevel').onchange = (e) => { filt.level = e.target.value; renderGrid(); };
  $$('#exMuscles .chip').forEach((c) => (c.onclick = () => {
    filt.muscle = c.dataset.m;
    $$('#exMuscles .chip').forEach((x) => x.classList.toggle('active', x === c));
    renderGrid();
  }));

  // Onglets
  $$('.tab').forEach((tb) => (tb.onclick = () => {
    $$('.tab').forEach((x) => x.classList.toggle('sel', x === tb));
    $$('.tab-pane').forEach((p) => p.classList.toggle('hidden', p.dataset.pane !== tb.dataset.tab));
    if (tb.dataset.tab !== 'cam') stopCam();
  }));

  // Fichier
  const setVideo = async (url, name) => {
    if (form.url && form.url !== url && state.current?.url !== form.url) URL.revokeObjectURL(form.url);
    form.url = url; form.fileName = name;
    const pv = $('#pv');
    $('#go').disabled = true;
    $('#preview').classList.remove('hidden');
    $('#pvInfo').textContent = `Chargement de « ${name} »…`;
    pv.src = url;
    try {
      await readyVideo(pv, 1); // Safari iOS : chargement explicite nécessaire
    } catch (e) {
      $('#pvInfo').textContent = e.message;
      toast(e.message, 'bad');
      return;
    }
    const d = await ensureDuration(pv);
    if (!(d > 0)) { toast('Durée de la vidéo illisible : essayez de l’exporter en MP4.', 'bad'); return; }
    form.duration = d; form.start = 0; form.end = Math.min(d, MAX_SECONDS);
    $('#fStart').value = 0; $('#fEnd').value = form.end.toFixed(1);
    $('#fStart').max = $('#fEnd').max = d.toFixed(1);
    $('#pvInfo').textContent = `${name} · ${num(d, 1)} s · ${pv.videoWidth}×${pv.videoHeight}${d > MAX_SECONDS ? ` · seules les ${MAX_SECONDS} premières secondes seront analysées (ajustez début/fin)` : ''}`;
    $('#go').disabled = false;
  };
  const fileInput = $('#fFile');
  fileInput.onchange = () => {
    const f = fileInput.files[0];
    fileInput.value = ''; // permet de resélectionner la même vidéo (iOS)
    if (f) setVideo(URL.createObjectURL(f), f.name || 'video-iphone.mov');
  };
  const drop = $('#drop');
  ['dragenter', 'dragover'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add('over'); }));
  ['dragleave', 'drop'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.remove('over'); }));
  drop.addEventListener('drop', (e) => {
    const f = [...e.dataTransfer.files].find((x) => x.type.startsWith('video/'));
    if (f) setVideo(URL.createObjectURL(f), f.name); else toast('Déposez un fichier vidéo.', 'bad');
  });

  // Découpage
  $('#fStart').oninput = (e) => (form.start = +e.target.value);
  $('#fEnd').oninput = (e) => (form.end = +e.target.value);
  $('#setStart').onclick = () => { form.start = $('#pv').currentTime; $('#fStart').value = form.start.toFixed(1); };
  $('#setEnd').onclick = () => { form.end = $('#pv').currentTime; $('#fEnd').value = form.end.toFixed(1); };

  // Webcam (caméra arrière par défaut : le coach filme son client)
  let stream = null, liveRaf = 0, recorder = null, recTimer = 0, countdown = 0, looping = false;
  let facing = localStorage.getItem('cv.facing') === 'user' ? 'user' : 'environment';
  let deviceId = null; // caméra précise choisie dans la liste (ordinateur avec plusieurs caméras)
  const showFacing = () => $$('#camChoice .cam-opt').forEach((b) => b.classList.toggle('sel', b.dataset.facing === facing));
  showFacing();
  const lockCamChoice = (locked) => {
    $$('#camChoice .cam-opt').forEach((b) => (b.disabled = locked));
    $('#camFlip').disabled = locked; $('#camDevice').disabled = locked;
  };
  const stopTracks = () => { stream?.getTracks().forEach((t) => t.stop()); stream = null; };
  const stopCam = () => {
    cancelAnimationFrame(liveRaf); looping = false; clearInterval(recTimer); clearInterval(countdown);
    if (recorder && recorder.state !== 'inactive') recorder.stop();
    stopTracks();
    $('#camStage')?.classList.add('hidden');
    $('#camCount')?.classList.add('hidden');
    ['camRecord', 'camStop'].forEach((id) => $(`#${id}`)?.classList.add('hidden'));
    $('#camStart')?.classList.remove('hidden');
    if ($('#camChoice')) lockCamChoice(false);
  };
  onLeave(stopCam);
  const fillDevices = async (currentId) => {
    try {
      const cams = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'videoinput');
      $('#camDeviceWrap').classList.toggle('hidden', cams.length < 2);
      $('#camFlip').classList.toggle('hidden', cams.length < 2);
      $('#camDevice').innerHTML = cams.map((d, k) => `<option value="${esc(d.deviceId)}" ${d.deviceId === currentId ? 'selected' : ''}>${esc(d.label || `Caméra ${k + 1}`)}</option>`).join('');
    } catch (e) { /* liste indisponible : on garde le choix avant / arrière */ }
  };
  const openCam = async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      toast("La caméra n'est accessible que sur une page sécurisée : ouvrez l'application via http://localhost:8765 (ou en HTTPS) dans Chrome, Edge ou Firefox.", 'bad');
      return;
    }
    stopTracks(); // indispensable sur mobile avant d'ouvrir l'autre caméra
    const video = { width: { ideal: 1280 }, height: { ideal: 720 } };
    if (deviceId) video.deviceId = { exact: deviceId }; else video.facingMode = { ideal: facing };
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video, audio: false });
    } catch (e) {
      const msg = {
        NotAllowedError: "Accès à la caméra refusé. Autorisez-le via l'icône de caméra dans la barre d'adresse, puis réessayez. Certains navigateurs intégrés bloquent la caméra : ouvrez alors l'application dans Chrome ou Edge.",
        NotFoundError: 'Aucune caméra détectée sur cet appareil.',
        NotReadableError: 'La caméra est déjà utilisée par une autre application (Teams, Zoom…). Fermez-la puis réessayez.',
        OverconstrainedError: 'La caméra ne prend pas en charge la résolution demandée.',
      }[e.name] || `Impossible d'accéder à la caméra (${e.name || e.message}).`;
      toast(msg, 'bad');
      if (deviceId) { deviceId = null; } // caméra débranchée : on revient au choix avant / arrière
      return;
    }
    const v = $('#camVideo'), cv = $('#camCanvas');
    v.srcObject = stream; await v.play();
    $('#camStage').classList.remove('hidden');
    $('#camStart').classList.add('hidden'); $('#camRecord').classList.remove('hidden');
    cv.width = v.videoWidth; cv.height = v.videoHeight;

    // Caméra réellement obtenue (certains appareils n'ont qu'une caméra)
    const set = stream.getVideoTracks()[0]?.getSettings?.() || {};
    const actual = set.facingMode || (deviceId ? '' : facing);
    const isFront = actual === 'user' || (!set.facingMode && facing === 'user');
    $('#camStage').classList.toggle('mirror', isFront);
    $$('#camChoice .cam-opt').forEach((b) => b.classList.toggle('sel', b.dataset.facing === (isFront ? 'user' : set.facingMode === 'environment' || !deviceId ? 'environment' : '')));
    $('#camLabel').textContent = isFront ? 'Caméra avant · aperçu miroir' : actual === 'environment' ? 'Caméra arrière' : 'Caméra';
    if (!deviceId && facing === 'environment' && set.facingMode === 'user') toast('Caméra arrière indisponible sur cet appareil : la caméra avant est utilisée.', 'bad');
    await fillDevices(set.deviceId);

    if (looping) return;
    looping = true;
    toast('Chargement du modèle de détection…');
    const ctx = cv.getContext('2d');
    let busy = false;
    const loop = async () => {
      liveRaf = requestAnimationFrame(loop);
      if (busy || v.readyState < 2 || !stream) return;
      busy = true;
      try {
        if (cv.width !== v.videoWidth || cv.height !== v.videoHeight) { cv.width = v.videoWidth; cv.height = v.videoHeight; }
        const lm = await detectLive(v, 'lite');
        ctx.clearRect(0, 0, cv.width, cv.height);
        if (lm) drawSkeleton(ctx, (j) => (lm[j].visibility > 0.3 ? [lm[j].x * cv.width, lm[j].y * cv.height] : null), { lw: Math.max(3, cv.width / 260) });
      } catch (e) { console.warn(e); }
      busy = false;
    };
    loop();
  };
  $('#camStart').onclick = openCam;
  const chooseFacing = (f) => {
    facing = f; deviceId = null;
    localStorage.setItem('cv.facing', f);
    showFacing();
    if (stream) openCam();
  };
  $$('#camChoice .cam-opt').forEach((b) => (b.onclick = () => chooseFacing(b.dataset.facing)));
  $('#camFlip').onclick = () => {
    // Ordinateur à plusieurs caméras (pas d'orientation avant/arrière connue) : caméra suivante de la liste
    const s = stream?.getVideoTracks()[0]?.getSettings?.() || {};
    const opts = [...$('#camDevice').options];
    if (stream && !s.facingMode && opts.length > 1) {
      const k = opts.findIndex((o) => o.value === s.deviceId);
      deviceId = opts[(k + 1) % opts.length].value;
      openCam();
      return;
    }
    const current = s.facingMode || facing; // caméra réellement active
    chooseFacing(current === 'user' ? 'environment' : 'user');
  };
  $('#camDevice').onchange = (e) => { deviceId = e.target.value; if (stream) openCam(); };
  $('#camRecord').onclick = () => {
    let n = 5;
    const cd = $('#camCount');
    cd.classList.remove('hidden'); cd.textContent = n;
    $('#camRecord').classList.add('hidden'); lockCamChoice(true); // pas de changement de caméra pendant la prise
    countdown = setInterval(() => {
      n--;
      if (n > 0) { cd.textContent = n; return; }
      clearInterval(countdown); cd.classList.add('hidden');
      const mime = ['video/mp4;codecs=avc1', 'video/webm;codecs=vp9', 'video/webm'].find((m) => MediaRecorder.isTypeSupported(m)) || '';
      recorder = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
      const chunks = [];
      recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      recorder.onstop = () => {
        clearInterval(recTimer);
        $('#camRec').classList.add('hidden'); lockCamChoice(false);
        if (!chunks.length) return;
        const blob = new Blob(chunks, { type: recorder.mimeType || 'video/webm' });
        const ext = blob.type.includes('mp4') ? 'mp4' : 'webm';
        setVideo(URL.createObjectURL(blob), `enregistrement-webcam-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-')}.${ext}`);
        $('#camStop').classList.add('hidden');
        if (stream) $('#camRecord').classList.remove('hidden'); // caméra encore active : nouvelle prise possible
        toast('Enregistrement terminé : vérifiez le découpage puis lancez l’analyse.', 'ok');
      };
      recorder.start(250);
      const t0 = Date.now();
      $('#camRec').classList.remove('hidden'); $('#camStop').classList.remove('hidden');
      recTimer = setInterval(() => {
        const s = Math.floor((Date.now() - t0) / 1000);
        $('#camTime').textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
        if (s >= 60 && recorder.state !== 'inactive') recorder.stop();
      }, 250);
    }, 1000);
  };
  $('#camStop').onclick = () => recorder && recorder.state !== 'inactive' && recorder.stop();

  // Lancement
  $$('input[name=q]').forEach((r) => (r.onchange = () => (form.quality = r.value)));
  $('#go').onclick = () => {
    if (!form.url) return toast('Ajoutez une vidéo.', 'bad');
    if (!(form.heightCm >= 100 && form.heightCm <= 230)) return toast('Indiquez une taille valide (100 à 230 cm).', 'bad');
    form.start = Math.max(0, Math.min(form.start, form.duration));
    form.end = Math.min(form.duration, form.end || form.duration);
    if (form.end - form.start > MAX_SECONDS) form.end = form.start + MAX_SECONDS;
    if (form.end - form.start < 1.5) return toast('La portion à analyser doit durer au moins 1,5 s.', 'bad');
    stopCam();
    runAnalysis({ ...form });
  };
}

// ---------------------------------------------------------------------------
// Traitement
// ---------------------------------------------------------------------------
async function runAnalysis(form) {
  let cancelled = false;
  app.innerHTML = `
  <div class="page narrow">
    <div class="card processing">
      <p class="eyebrow">Analyse en cours · ${esc(EXERCISES[form.exerciseId].name)}</p>
      <h1 id="pStage">Préparation…</h1>
      <canvas id="pCanvas" class="p-canvas"></canvas>
      <div class="progress"><i id="pBar"></i></div>
      <p class="muted" id="pInfo">&nbsp;</p>
      <button class="btn btn-ghost" id="pCancel">Annuler</button>
    </div>
  </div>`;
  onLeave(() => (cancelled = true));
  const stage = (s) => ($('#pStage').textContent = s);
  $('#pCancel').onclick = () => { cancelled = true; location.hash = '#/nouvelle'; };

  try {
    const video = await loadVideoElement(form.url);
    const q = QUALITY[form.quality];
    stage('Chargement du modèle MediaPipe…');
    await loadLandmarker(q.model);
    if (cancelled) return;
    stage('Détection de la pose image par image…');
    const pc = $('#pCanvas');
    const pk = Math.min(1, 480 / Math.max(video.videoWidth, video.videoHeight));
    pc.width = Math.round(video.videoWidth * pk); pc.height = Math.round(video.videoHeight * pk);
    const pctx = pc.getContext('2d');
    const t0 = performance.now();
    const raw = await processVideo(video, {
      model: q.model, fps: q.fps, start: form.start, end: form.end,
      isCancelled: () => cancelled,
      onProgress: (p, k, n) => {
        if (cancelled) return;
        $('#pBar').style.width = `${(p * 100).toFixed(1)}%`;
        const el = (performance.now() - t0) / 1000;
        const rest = p > 0.03 ? (el / p) * (1 - p) : NaN;
        $('#pInfo').textContent = `Image ${k} / ${n} · ${Math.round(p * 100)} %${isFinite(rest) ? ` · environ ${Math.ceil(rest)} s restantes` : ''}`;
      },
      onFrame: (fr, k) => {
        if (k % 3 || cancelled) return;
        pctx.drawImage(video, 0, 0, pc.width, pc.height);
        if (fr.lm) drawSkeleton(pctx, (j) => (fr.lm[j][3] > 0.3 ? [fr.lm[j][0] * pk, fr.lm[j][1] * pk] : null), { lw: 3 });
      },
    });
    if (cancelled) return;
    stage('Calcul des angles, du tempo et des scores…');
    await tick();
    const track = prepareTrack(raw);
    const { result, internal } = analyze(track, { exerciseId: form.exerciseId, heightCm: form.heightCm });
    stage('Création des vignettes du rapport…');
    const thumbs = await makeThumbs(video, internal, result);
    const client = form.clientId ? await Clients.get(form.clientId) : null;
    const session = {
      id: uid(), clientId: client?.id, clientName: client?.name || 'Sans client',
      date: new Date().toISOString(), exerciseId: form.exerciseId, fileName: form.fileName,
      heightCm: form.heightCm, quality: form.quality, result, thumbs, notes: '',
    };
    await Sessions.put(session);
    state.current = { session, internal, url: form.url, start: form.start, end: form.end };
    location.hash = '#/analyse';
  } catch (e) {
    if (cancelled) return;
    console.error(e);
    app.innerHTML = `<div class="page narrow"><div class="card error-card">
      <h2>L'analyse n'a pas pu aboutir</h2><p>${esc(e.message)}</p>
      <p class="muted">Conseils : ${esc(EXERCISES[form.exerciseId].tip)} Vérifiez aussi la connexion internet (le modèle MediaPipe est téléchargé au premier lancement).</p>
      <button class="btn btn-primary" id="retry">Recommencer</button></div></div>`;
    $('#retry').onclick = () => route();
  }
}

async function makeThumbs(video, internal, result) {
  // Vignette 3:4 recadrée sur l'athlète, en position basse de chaque répétition
  const { track } = internal;
  const tw = 300, th = 400;
  const c = document.createElement('canvas');
  c.width = tw; c.height = th;
  const ctx = c.getContext('2d');
  const ids = [0, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32];
  const out = [];
  for (const rp of result.reps.slice(0, 30)) {
    const i = rp.ib;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const j of ids) {
      const x = track.X[j][i], y = track.Y[j][i];
      if (!isFinite(x)) continue;
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
    }
    let h = Math.max((y1 - y0) * 1.35, ((x1 - x0) * 1.35 * th) / tw, 80);
    if (!isFinite(h)) h = track.height;
    const w = (h * tw) / th;
    const sx = (x0 + x1) / 2 - w / 2, sy = (y0 + y1) / 2 - h / 2;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#111826'; ctx.fillRect(0, 0, tw, th);
    if (video) { await seek(video, track.t[i]); ctx.drawImage(video, sx, sy, w, h, 0, 0, tw, th); }
    ctx.setTransform(tw / w, 0, 0, th / h, (-sx * tw) / w, (-sy * th) / h);
    drawOverlay(ctx, internal, i, { k: 1, trail: false, baseSize: h * 0.75 });
    out.push({ rep: rp.n, src: c.toDataURL('image/jpeg', 0.75) });
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  return out;
}

// ---------------------------------------------------------------------------
// Lecteur annoté
// ---------------------------------------------------------------------------
function fmtMetric(ex, key, v) {
  const m = ex.metrics[key];
  if (m?.fmt) return m.fmt(v);
  const u = m?.unit;
  return u === '°' ? fDeg(v) : u === 'cm' ? fCm(v) : num(v, 0);
}

function repAt(reps, i, ex) {
  let cur = null, inside = false;
  for (const rp of reps) {
    if (i >= rp.i0 && i <= rp.i1) { cur = rp; inside = true; break; }
    if (rp.i1 < i) cur = rp;
  }
  const p1 = ex.firstPhase === 'ecc' ? 'Excentrique' : 'Concentrique';
  const p2 = ex.firstPhase === 'ecc' ? 'Concentrique' : 'Excentrique';
  const phase = !inside ? 'Repos' : i < cur.b1 ? p1 : i <= cur.b2 ? ex.pauseLabel : p2;
  const done = reps.filter((r) => r.i1 <= i).length;
  return { cur, inside, phase, count: inside ? cur.n : done };
}

function viewPlayer() {
  const cur = state.current;
  if (!cur) {
    app.innerHTML = `<div class="page narrow"><div class="card empty"><h2>Aucune vidéo chargée</h2><p class="muted">La vidéo annotée est disponible juste après une analyse (les vidéos ne sont pas conservées pour préserver la confidentialité). Les rapports restent consultables depuis la fiche client.</p><a class="btn btn-primary" href="#/nouvelle">Nouvelle analyse</a></div></div>`;
    return;
  }
  const { session, internal } = cur;
  const r = session.result, ex = internal.ex, track = internal.track;
  const W = track.width, H = track.height;
  const s = r.summary, lv = levelOf(s.score);
  const t0 = cur.start, t1 = cur.end;
  const fps = track.fps;

  app.innerHTML = `
  <div class="page wide">
    <div class="player-head">
      <div><p class="eyebrow">${esc(session.clientName)} · ${fDate(session.date)}</p><h1>${esc(r.exerciseName)} <small>${esc(r.viewLabel)} · ${esc(r.sideLabel)}</small></h1></div>
      <div class="actions">
        <button class="btn btn-ghost" id="exportVid">Exporter la vidéo annotée</button>
        <a class="btn btn-primary" href="#/rapport/${session.id}">Rapport détaillé →</a>
      </div>
    </div>
    ${r.warnings.map((w) => `<div class="warn-banner">⚠ ${esc(w)}</div>`).join('')}
    <div class="player-grid">
      <div class="stage-col">
        <div class="stage" style="--ar:${W / H}">
          <video id="pVideo" playsinline muted preload="auto"></video>
          <canvas id="pOverlay"></canvas>
          <div class="stage-badge" id="phaseBadge">Repos</div>
        </div>
        <div class="timeline" id="timeline">
          ${r.reps.map((rp) => `<div class="tl-rep" style="left:${((rp.tStart - t0) / (t1 - t0)) * 100}%;width:${((rp.tEnd - rp.tStart) / (t1 - t0)) * 100}%;--c:${scoreColor(rp.score)}" title="Répétition ${rp.n} · ${rp.score}/100"><span>${rp.n}</span></div>`).join('')}
          <div class="tl-head" id="tlHead"></div>
        </div>
        <div class="controls">
          <button class="icon-btn" id="prevRep" title="Répétition précédente">⏮</button>
          <button class="icon-btn" id="stepBack" title="Image précédente (←)">◀︎</button>
          <button class="icon-btn play" id="playBtn" title="Lecture / pause (espace)">▶</button>
          <button class="icon-btn" id="stepFwd" title="Image suivante (→)">▶︎</button>
          <button class="icon-btn" id="nextRep" title="Répétition suivante">⏭</button>
          <span class="time" id="timeLbl">0,0 s</span>
          <span class="grow"></span>
          <label class="toggle"><input type="checkbox" id="optAngles" checked> Angles</label>
          <label class="toggle"><input type="checkbox" id="optTrail" checked> Trajectoire</label>
          ${ex.plumb ? '<label class="toggle"><input type="checkbox" id="optPlumb" checked> Aplomb</label>' : ''}
          <select id="speed" title="Vitesse de lecture"><option value="0.25">×0,25</option><option value="0.5">×0,5</option><option value="1" selected>×1</option></select>
        </div>
      </div>
      <aside class="hud-panel">
        <div class="hud-score">
          <div style="color:#fff">${gauge(s.score, lv.color, 96)}</div>
          <div><span class="level" style="--c:${lv.color}">${lv.label}</span><b>${s.repCount} répétition${s.repCount > 1 ? 's' : ''}</b><span class="muted">Tempo moy. ${s.repCount ? `${num(s.tempo.ecc, 1)}-${num(s.tempo.pauseBottom, 1)}-${num(s.tempo.con, 1)} s` : '—'}</span></div>
        </div>
        <div class="hud-rep"><div><small>Répétition</small><b id="repNow">0 / ${s.repCount}</b></div><div><small>Score rép.</small><b id="repScore">—</b></div><div><small>Phase</small><b id="repPhase">Repos</b></div></div>
        <h3>Mesures en direct</h3>
        <div class="live" id="liveMetrics">${ex.live.map((k) => `<div class="lm"><span>${esc(ex.metrics[k].label)}</span><b data-k="${k}">—</b></div>`).join('')}</div>
        <h3>Critères · répétition courante</h3>
        <ul class="checklist" id="checklist"><li class="muted">Lancez la lecture pour voir le détail.</li></ul>
        <h3>Répétitions</h3>
        <div class="rep-chips">${r.reps.map((rp) => `<button class="chip" data-rep="${rp.n}" style="--c:${scoreColor(rp.score)}">R${rp.n}<b>${rp.score}</b></button>`).join('') || '<span class="muted">Aucune répétition détectée.</span>'}</div>
      </aside>
    </div>
  </div>`;

  const video = $('#pVideo'), canvas = $('#pOverlay');
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext('2d');
  video.src = cur.url;
  // Safari iOS : chargement explicite, puis positionnement au début de la portion analysée
  readyVideo(video, 2).then(() => { video.currentTime = t0; }).catch((e) => toast(e.message, 'bad'));
  const opts = { angles: true, trail: true, plumb: true };

  const idxAt = (time) => {
    const t = track.t;
    let lo = 0, hi = t.length - 1;
    while (lo < hi) { const m = (lo + hi) >> 1; if (t[m] < time) lo = m + 1; else hi = m; }
    if (lo > 0 && Math.abs(t[lo - 1] - time) < Math.abs(t[lo] - time)) lo--;
    return lo;
  };
  const byId = Object.fromEntries(ex.checks.map((c) => [c.id, c]));
  let lastI = -1, lastRep = null, raf = 0;

  const updatePanel = (i) => {
    const info = repAt(r.reps, i, ex);
    $('#repNow').textContent = `${info.count} / ${s.repCount}`;
    $('#repPhase').textContent = info.phase;
    $('#phaseBadge').textContent = info.phase;
    $('#phaseBadge').classList.toggle('active', info.inside);
    $$('#liveMetrics b').forEach((b) => (b.textContent = fmtMetric(ex, b.dataset.k, internal.metrics[b.dataset.k][i])));
    if (info.cur !== lastRep) {
      lastRep = info.cur;
      const rp = info.cur;
      $('#repScore').textContent = rp ? rp.score : '—';
      $('#repScore').style.color = rp ? scoreColor(rp.score) : '';
      $('#checklist').innerHTML = rp
        ? rp.checks.map((c) => `<li><i style="background:${STATUS[c.status].color}"></i><span>${esc(byId[c.id].label)}</span><b>${esc(byId[c.id].fmt(c.value))}</b></li>`).join('')
        : '<li class="muted">Pas encore de répétition.</li>';
      $$('.chip').forEach((ch) => ch.classList.toggle('active', rp && +ch.dataset.rep === rp.n));
    }
  };

  const render = () => {
    raf = requestAnimationFrame(render);
    if (!video.paused && video.currentTime >= t1) { video.pause(); video.currentTime = t1; }
    const i = idxAt(video.currentTime);
    ctx.clearRect(0, 0, W, H);
    drawOverlay(ctx, internal, i, opts);
    $('#tlHead').style.left = `${Math.max(0, Math.min(100, ((video.currentTime - t0) / (t1 - t0)) * 100))}%`;
    $('#timeLbl').textContent = `${num(video.currentTime - t0, 1)} s / ${num(t1 - t0, 1)} s`;
    if (i !== lastI) { lastI = i; updatePanel(i); }
  };
  raf = requestAnimationFrame(render);

  const playBtn = $('#playBtn');
  const setPlayIcon = () => (playBtn.textContent = video.paused ? '▶' : '❚❚');
  video.addEventListener('play', setPlayIcon);
  video.addEventListener('pause', setPlayIcon);
  const togglePlay = () => {
    if (video.paused) { if (video.currentTime >= t1 - 0.05) video.currentTime = t0; video.play(); } else video.pause();
  };
  playBtn.onclick = togglePlay;
  const step = (d) => { video.pause(); video.currentTime = Math.max(t0, Math.min(t1, video.currentTime + d / fps)); };
  $('#stepBack').onclick = () => step(-1);
  $('#stepFwd').onclick = () => step(1);
  const jumpRep = (dir) => {
    const now = video.currentTime;
    const list = dir > 0 ? r.reps.filter((rp) => rp.tStart > now + 0.05) : r.reps.filter((rp) => rp.tStart < now - 0.3).reverse();
    if (list[0]) video.currentTime = list[0].tStart;
  };
  $('#prevRep').onclick = () => jumpRep(-1);
  $('#nextRep').onclick = () => jumpRep(1);
  $('#speed').onchange = (e) => (video.playbackRate = +e.target.value);
  $('#optAngles').onchange = (e) => (opts.angles = e.target.checked);
  $('#optTrail').onchange = (e) => (opts.trail = e.target.checked);
  if ($('#optPlumb')) $('#optPlumb').onchange = (e) => (opts.plumb = e.target.checked);
  $$('.chip').forEach((ch) => (ch.onclick = () => {
    const rp = r.reps.find((x) => x.n === +ch.dataset.rep);
    video.pause(); video.currentTime = rp.tBottom;
  }));
  const tl = $('#timeline');
  const seekTl = (e) => {
    const rect = tl.getBoundingClientRect();
    const p = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    video.currentTime = t0 + p * (t1 - t0);
  };
  let dragging = false;
  tl.onpointerdown = (e) => { dragging = true; tl.setPointerCapture(e.pointerId); seekTl(e); };
  tl.onpointermove = (e) => dragging && seekTl(e);
  tl.onpointerup = () => (dragging = false);
  const onKey = (e) => {
    if (['INPUT', 'SELECT', 'TEXTAREA'].includes(document.activeElement?.tagName)) return;
    if (e.code === 'Space') { e.preventDefault(); togglePlay(); }
    if (e.code === 'ArrowLeft') step(-1);
    if (e.code === 'ArrowRight') step(1);
  };
  document.addEventListener('keydown', onKey);
  $('#exportVid').onclick = () => exportAnnotated(cur, $('#exportVid'));

  onLeave(() => {
    cancelAnimationFrame(raf);
    document.removeEventListener('keydown', onKey);
    video.pause(); video.removeAttribute('src'); video.load();
  });
}

/** Rejoue la vidéo et enregistre la surcouche + le panneau d'informations. */
async function exportAnnotated(cur, btn) {
  if (btn.disabled) return;
  const { session, internal } = cur;
  const r = session.result, ex = internal.ex, track = internal.track;
  const k = Math.min(1, 1280 / Math.max(track.width, track.height));
  const cw = Math.round((track.width * k) / 2) * 2, ch = Math.round((track.height * k) / 2) * 2;
  const canvas = document.createElement('canvas');
  canvas.width = cw; canvas.height = ch;
  const ctx = canvas.getContext('2d');
  const mime = ['video/mp4;codecs=avc1', 'video/webm;codecs=vp9', 'video/webm'].find((m) => MediaRecorder.isTypeSupported(m));
  if (!mime) return toast("Ce navigateur ne permet pas l'export vidéo.", 'bad');
  const v = await loadVideoElement(cur.url);
  await seek(v, cur.start);
  const stream = canvas.captureStream(30);
  const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 8_000_000 });
  const chunks = [];
  rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  const label = btn.textContent;
  btn.disabled = true;
  const byId = Object.fromEntries(ex.checks.map((c) => [c.id, c]));
  const idxAt = (time) => { let best = 0; const t = track.t; let lo = 0, hi = t.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (t[m] < time) lo = m + 1; else hi = m; } best = lo; return best; };
  const drawFrame = () => {
    ctx.drawImage(v, 0, 0, cw, ch);
    const i = idxAt(v.currentTime);
    drawOverlay(ctx, internal, i, { k });
    const info = repAt(r.reps, i, ex);
    drawHud(ctx, cw, ch, {
      title: r.exerciseName, subtitle: `${session.clientName} · CoachVision`,
      rep: info.count, total: r.summary.repCount,
      score: info.cur?.score, scoreColor: info.cur ? scoreColor(info.cur.score) : '#fff',
      metrics: ex.live.slice(0, 3).map((key) => ({ label: ex.metrics[key].label, value: fmtMetric(ex, key, internal.metrics[key][i]) })),
      checks: info.cur ? info.cur.checks.slice(0, 6).map((c) => ({ label: byId[c.id].label, color: STATUS[c.status].color })) : [],
      phase: info.phase,
    });
    btn.textContent = `Export en cours… ${Math.round(((v.currentTime - cur.start) / (cur.end - cur.start)) * 100)} %`;
  };
  await new Promise((resolve) => {
    let done = false;
    const finish = () => { if (done) return; done = true; v.pause(); rec.stop(); };
    rec.onstop = resolve;
    rec.start(200);
    const useRvfc = 'requestVideoFrameCallback' in v;
    const loop = () => {
      if (done) return;
      drawFrame();
      if (v.currentTime >= cur.end || v.ended) return finish();
      useRvfc ? v.requestVideoFrameCallback(loop) : requestAnimationFrame(loop);
    };
    v.play().then(() => (useRvfc ? v.requestVideoFrameCallback(loop) : requestAnimationFrame(loop)));
    v.addEventListener('ended', finish, { once: true });
  });
  const blob = new Blob(chunks, { type: mime.split(';')[0] });
  download(blob, `coachvision-${slug(session.clientName)}-${slug(r.exerciseName)}-${session.date.slice(0, 10)}.${mime.includes('mp4') ? 'mp4' : 'webm'}`);
  btn.textContent = label; btn.disabled = false;
  toast('Vidéo annotée exportée', 'ok');
}

// ---------------------------------------------------------------------------
// Rapport
// ---------------------------------------------------------------------------
async function viewReport(id) {
  const isDemo = id === 'demo';
  const session = isDemo ? state.demo : await Sessions.get(id);
  if (!session) { app.innerHTML = errorBox(isDemo ? "L'exemple n'est plus en mémoire : relancez-le depuis le tableau de bord." : 'Rapport introuvable.'); return; }
  const history = session.clientId ? await Sessions.byClient(session.clientId) : [];
  const canPlay = state.current?.session.id === session.id;
  app.innerHTML = `
  <div class="page report-page">
    <div class="rp-toolbar no-print">
      <a class="btn btn-ghost" href="${session.clientId ? `#/client/${session.clientId}` : '#/'}">← Retour</a>
      ${canPlay ? '<a class="btn btn-ghost" href="#/analyse">Revoir la vidéo annotée</a>' : ''}
      <span class="grow"></span>
      ${isDemo ? '<span class="demo-tag">Exemple généré à partir de données simulées</span>' : ''}
      <button class="btn btn-ghost" id="rpJson">Exporter les données</button>
      ${isDemo ? '' : '<button class="btn btn-ghost danger" id="rpDel">Supprimer</button>'}
      <button class="btn btn-primary" id="rpPrint">Imprimer / PDF</button>
    </div>
    ${renderReport(session, history)}
  </div>`;
  $('#rpPrint').onclick = () => window.print();
  $('#rpJson').onclick = () => download(
    new Blob([JSON.stringify(session, null, 2)], { type: 'application/json' }),
    `rapport-${slug(session.clientName)}-${slug(session.result.exerciseName)}-${session.date.slice(0, 10)}.json`,
  );
  if ($('#rpDel')) $('#rpDel').onclick = async () => {
    if (!confirm('Supprimer définitivement ce rapport ?')) return;
    await Sessions.del(session.id);
    toast('Rapport supprimé');
    location.hash = session.clientId ? `#/client/${session.clientId}` : '#/';
  };
  const notes = $('#coachNotes');
  if (notes) {
    let tmr = 0;
    notes.oninput = () => {
      session.notes = notes.value;
      $('.rp-notes-print').textContent = notes.value;
      clearTimeout(tmr);
      if (!isDemo) tmr = setTimeout(() => Sessions.put(session).then(() => toast('Notes enregistrées', 'ok')), 800);
    };
  }
}

// ---------------------------------------------------------------------------
// Exemple
// ---------------------------------------------------------------------------
async function openDemo() {
  const raw = makeDemo();
  const track = prepareTrack(raw);
  const { result, internal } = analyze(track, { exerciseId: 'squat', heightCm: 178 });
  const thumbs = await makeThumbs(null, internal, result);
  state.demo = {
    id: 'demo', clientName: 'Client exemple', date: new Date().toISOString(), exerciseId: 'squat',
    fileName: 'série simulée (8 squats)', heightCm: 178, quality: 'standard', result, thumbs,
    notes: 'Charge : 80 kg × 8. Le client signale une gêne légère à la cheville gauche en fin de série.',
  };
  location.hash = '#/rapport/demo';
}

window.__coachvision = { state }; // accès console pour le débogage
route();
