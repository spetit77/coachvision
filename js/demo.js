// Génère une série de squats synthétique (points MediaPipe simulés) pour l'exemple de rapport.
// La fatigue est simulée : profondeur, vitesse et posture se dégradent sur les dernières répétitions.

export function makeDemo({ fps = 30, reps = 8, seed = 7 } = {}) {
  const W = 720, H = 1280, f = 1, B = 1000; // B = taille du corps en pixels
  const L = { shin: 0.246 * B, thigh: 0.245 * B, torso: 0.30 * B, upper: 0.186 * B, fore: 0.146 * B };
  const ankle = [300, 1160];
  let rnd = seed;
  const rand = () => { rnd = (rnd * 16807) % 2147483647; return rnd / 2147483647 - 0.5; };
  const ease = (x) => 0.5 - 0.5 * Math.cos(Math.PI * x);

  const segs = [];
  let t = 0;
  const push = (dur, a, b, r) => { segs.push({ t0: t, t1: t + dur, a, b, r }); t += dur; };
  push(1.0, 0, 0, 0);
  for (let r = 0; r < reps; r++) {
    const fat = r / (reps - 1);
    push(1.7 - 0.45 * fat, 0, 1, r);
    push(0.3 - 0.2 * fat, 1, 1, r);
    push(0.85 + 0.7 * fat ** 1.4, 1, 0, r);
    push(0.8, 0, 0, r);
  }
  const total = t + 0.4;
  const params = (r) => {
    const fat = r / (reps - 1);
    return { thighB: 97 - 26 * fat ** 1.6, shinB: 36, lean: 2 + 9 * fat ** 1.3, heel: r >= reps - 2 ? 16 : 0 };
  };

  const frames = [];
  for (let k = 0; k * (1 / fps) <= total; k++) {
    const tau = k / fps;
    const sg = segs.find((s) => tau >= s.t0 && tau < s.t1) || segs[segs.length - 1];
    const x = sg.t1 > sg.t0 ? Math.min(1, (tau - sg.t0) / (sg.t1 - sg.t0)) : 1;
    const u = sg.a + (sg.b - sg.a) * ease(x);
    const P = params(sg.r);
    const rd = (d) => (d * Math.PI) / 180;
    const s = rd(2 + u * (P.shinB - 2));
    const a = rd(3 + u * (P.thighB - 3));
    const phi = s + rd(u * P.lean) - rd(2 * (1 - u));
    const knee = [ankle[0] + L.shin * Math.sin(s) * f, ankle[1] - L.shin * Math.cos(s)];
    const hip = [knee[0] - L.thigh * Math.sin(a) * f, knee[1] - L.thigh * Math.cos(a)];
    const sh = [hip[0] + L.torso * Math.sin(phi) * f, hip[1] - L.torso * Math.cos(phi)];
    const elbow = [sh[0] - 0.7 * L.upper * f, sh[1] + 0.55 * L.upper];
    const wrist = [sh[0] - 0.25 * L.upper * f, sh[1] - 0.1 * L.upper];
    const neck = [sh[0] + 0.12 * B * Math.sin(phi) * f, sh[1] - 0.12 * B * Math.cos(phi)];
    const nose = [neck[0] + 0.05 * B * f, neck[1] + 0.01 * B];
    const ear = [neck[0] - 0.005 * B * f, neck[1]];
    const mouth = [nose[0] - 0.005 * B * f, nose[1] + 0.025 * B];
    const heel = [ankle[0] - 0.05 * B * f, ankle[1] + 0.025 * B - u * P.heel];
    const toe = [ankle[0] + 0.13 * B * f, ankle[1] + 0.035 * B];

    const near = { 0: nose, 7: ear, 9: mouth, 11: sh, 13: elbow, 15: wrist, 23: hip, 25: knee, 27: ankle, 29: heel, 31: toe };
    const lm = new Array(33);
    const set = (j, p, vis, off) => { lm[j] = [p[0] + off[0] + rand() * 3, p[1] + off[1] + rand() * 3, 0, vis]; };
    for (const [j, p] of Object.entries(near)) {
      const jj = +j;
      set(jj, p, 0.96, [0, 0]);
      if (jj !== 0) set(jj + 1, p, 0.55, [-8, -5]);
    }
    for (const j of [1, 2, 3, 4, 5, 6]) set(j, nose, 0.9, [0, -8]);
    for (const j of [17, 19, 21]) set(j, wrist, 0.8, [0, 0]);
    for (const j of [18, 20, 22]) set(j, wrist, 0.5, [-8, -5]);
    frames.push({ t: tau, lm });
  }
  return { frames, width: W, height: H, fps, duration: total, start: 0 };
}
