# CoachVision — Analyse du mouvement pour coachs sportifs

Application web qui analyse la technique d'exécution de vos clients à partir d'une vidéo (fichier ou webcam), avec **MediaPipe Pose Landmarker** de Google (33 points du corps par image). Tout est traité **localement dans le navigateur** : aucune vidéo n'est envoyée sur un serveur.

## Version en ligne

👉 **<https://spetit77.github.io/coachvision/>** (hébergée sur GitHub Pages, en HTTPS : la webcam y fonctionne).

Les clients et analyses sont enregistrés dans le navigateur de l'appareil utilisé (IndexedDB) : ils ne sont pas partagés entre appareils ni envoyés sur un serveur.

## Lancer l'application en local

Il faut un petit serveur web local (les modules JavaScript ne se chargent pas en ouvrant `index.html` directement) :

```powershell
cd coachvision
python -m http.server 8765
```

Puis ouvrez <http://localhost:8765> dans Chrome ou Edge (recommandés pour l'accélération GPU et l'export MP4).
Une connexion internet est nécessaire au premier lancement pour télécharger MediaPipe et le modèle de pose (CDN Google / jsDelivr).

> La webcam ne fonctionne que sur `localhost` ou en HTTPS (règle des navigateurs).

## Fonctionnalités

- **Fiches clients** : taille, objectif, notes, historique des analyses et courbes de progression par exercice.
- **96 exercices** classés par muscle, équipement et niveau (Débutant / Intermédiaire / Avancé), avec recherche et filtres dans le sélecteur :
  - **Quadriceps** : squats (barre, avant, goblet, sumo, box, pause, Smith, hack, vue de face pour les genoux), presse, pistol, fentes (avant, arrière, bulgare, marchées, latérale), step-up, leg extension, chaise contre le mur ;
  - **Fessiers & ischios** : soulevés de terre (classique, roumain barre/haltères, jambes tendues, sumo, trap bar, unijambiste), good morning, hip thrust, pont fessier, kettlebell swing, leg curl allongé/assis, extension lombaire ;
  - **Mollets** : debout, assis, unilatéral ;
  - **Pectoraux** : développés (couché, incliné, décliné, haltères, prise serrée, machine), écarté, dips, pompes (classique, genoux, inclinée, déclinée, diamant, large) ;
  - **Épaules & trapèzes** : développés (militaire, haltères, Arnold, push press), pompe pike, pompe en équilibre, élévations latérales et frontales, oiseau, rowing menton, shrug, face pull ;
  - **Dos** : tractions (pronation, supination, assistée), tirage vertical, rowings (barre, Pendlay, T-bar, haltère, poulie, inversé), pull-over poulie ;
  - **Bras** : curls (barre, EZ, haltères, marteau, inversé, pupitre, concentré, poulie, incliné), extensions triceps (poulie, au-dessus de la tête, barre au front, kickback), dips sur banc ;
  - **Abdominaux** : crunch, sit-up, relevés de jambes (allongé, suspendu), relevé de genoux, roulette, planche, gainage latéral.
- **Exercices isométriques** (planche, gainage latéral, chaise) : détection automatique du maintien, durée, alignement et stabilité de la position.
- **Sources vidéo** : import (MP4, MOV, WebM) avec découpage début/fin, ou enregistrement webcam avec squelette en direct et décompte.
- **3 niveaux de précision** : Heavy 30 img/s, Full 30 img/s (défaut), Lite 15 img/s.
- **Analyse automatique** : détection et découpage des répétitions (phases excentrique, pause, concentrique), amplitude, tempo, vitesse moyenne et de pointe (m/s, calibrée sur la taille du client), perte de vitesse, répétitions en réserve estimées, régularité, temps sous tension.
- **Critères techniques notés par répétition** (5 à 7 par exercice), avec score sur 100 pondéré.
- **Lecteur annoté** : squelette, angles articulaires, ligne d'aplomb, trajectoire, phase en cours, critères de la répétition courante, navigation par répétition et image par image (← → espace).
- **Export de la vidéo annotée** (MP4 ou WebM) avec panneau d'informations incrusté.
- **Rapport détaillé en français** : score et verdict, priorité n°1, indicateurs clés, tableau critère par critère, courbe du mouvement, scores et vitesses par répétition, vignettes de la position basse de chaque répétition, points forts / axes d'amélioration, analyse de fatigue et recommandation de charge, plan d'action (pourquoi, consigne, exercices correctifs), évolution du client, notes du coach. Impression / PDF et export JSON.

## Conseils de tournage

- Caméra **fixe**, à hauteur de hanche, à 3–4 m.
- **De profil** pour la plupart des exercices ; **de face** pour les tractions, tirages verticaux, élévations latérales, shrugs, fentes latérales et le squat « contrôle des genoux ». Le cadrage conseillé s'affiche dès que vous choisissez l'exercice.
- Corps **entier** visible pendant tout le mouvement, une seule personne dans le champ, bon éclairage.

## Structure du code

| Fichier | Rôle |
|---|---|
| `index.html`, `css/styles.css` | Page et thème (application sombre, rapport clair imprimable) |
| `js/app.js` | Interface : routage, clients, nouvelle analyse, webcam, lecteur, export vidéo, rapport |
| `js/pose.js` | Intégration MediaPipe (chargement du modèle, analyse image par image) |
| `js/analysis.js` | Moteur : lissage, choix du côté, échelle px→cm, détection des répétitions, scores, synthèse |
| `js/exercises.js` | Exercices de base, classement (muscles, équipement, niveau) et assemblage du catalogue |
| `js/exercise-kit.js` | Boîte à outils : bibliothèque de métriques (angles, distances) et gabarits de critères réutilisables |
| `js/exercises-extra.js` | Catalogue étendu : gabarits de mouvement (squat, charnière, tirage, poussée, curl…) et exercices isométriques |
| `js/report.js`, `js/charts.js` | Rapport HTML et graphiques SVG |
| `js/overlay.js` | Dessin du squelette, des angles et du panneau incrusté |
| `js/storage.js` | Stockage local (IndexedDB) des clients et analyses |
| `js/demo.js` | Série simulée pour l'exemple de rapport |

## Ajouter ou ajuster un exercice

Le plus simple est d'ajouter une entrée dans `js/exercises-extra.js` à partir d'un gabarit de mouvement (`T.squat`, `T.hinge`, `T.row`, `T.curl`…) et des critères tout faits de `C` (ex. `C.depthThigh()`, `C.elbowLockout(160, 150)`, `C.swing()`), en renseignant `muscles`, `equipment`, `level` et un conseil de cadrage `tip`. Pour un exercice de maintien, définissez `isometric: { hold: (m) => … }` (condition « position tenue » sur les métriques). Chaque exercice définit :

- `primary` : la métrique utilisée pour compter les répétitions, `restHigh` (la position de repos correspond-elle à une valeur haute ?) et `firstPhase` (`'ecc'` ou `'con'`) ;
- `metrics` : les angles ou distances calculés à chaque image ;
- `checks` : les critères, chacun avec un poids, une cible, un texte « pourquoi », une consigne, des exercices correctifs et une fonction `eval` qui renvoie `ok`, `warn` ou `bad`.

Les seuils (ex. `le(v, 95, 110)` = conforme ≤ 95, à surveiller ≤ 110, sinon à corriger) peuvent être adaptés à votre méthode.

## Limites

Les mesures sont en 2D dans le plan de la caméra : un angle de vue de biais fausse les angles. Les distances et vitesses dépendent de la taille déclarée et de la qualité de détection. Les estimations de RIR sont indicatives. Les données sont stockées dans le navigateur utilisé : vider les données du site efface clients et rapports (pensez à exporter les rapports importants en PDF ou JSON).
