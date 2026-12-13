/* Sons de la carte, générés à la volée (Web Audio), aucun fichier audio.
   - Tics du front : aigu = avancée humaine, grave = recul.
   - Spatialisation BINAURALE (HRTF) : chaque son est placé devant l'auditeur selon la position
     de la planète dans la galaxie — gauche/droite = ouest/est, haut/bas = nord/sud —
     avec une légère réverbération spatiale commune pour donner de la profondeur.
   - Signaux tactiques : début de Major Order, fin (réussite / échec), mini alerte de moment clé.
   - Grondement très grave quand la DSS change de système. */
(function () {
  const HD = (window.HD = window.HD || {});
  let ctx = null, master = null, verb = null, nextFree = 0, dssVoice = null;
  const DSS_PEAK = 0.6; // grondement de la DSS (très grave, donc gain élevé pour rester audible)
  const S = (HD.Sound = {
    enabled: true,
    // à appeler depuis un geste de l'utilisateur (clic, touche) : les navigateurs bloquent l'audio sinon
    unlock() {
      if (!S.enabled) return;
      try {
        if (!ctx) {
          ctx = new (window.AudioContext || window.webkitAudioContext)();
          master = ctx.createGain(); master.gain.value = 0.55; master.connect(ctx.destination);
          // réverbération : réponse impulsionnelle stéréo décorrélée générée (bruit qui décroît)
          const len = Math.floor(ctx.sampleRate * 1.6), ir = ctx.createBuffer(2, len, ctx.sampleRate);
          for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2); }
          const conv = ctx.createConvolver(); conv.buffer = ir;
          verb = ctx.createGain(); verb.gain.value = 0.22; verb.connect(conv); conv.connect(master);
          const L = ctx.listener; // auditeur au centre, regard vers -z (le « nord » de la galaxie)
          if (L.positionX) { L.positionX.value = 0; L.positionY.value = 0; L.positionZ.value = 0; L.forwardZ.value = -1; L.forwardY.value = 0; L.upY.value = 1; }
          else if (L.setPosition) { L.setPosition(0, 0, 0); L.setOrientation(0, 0, -1, 0, 1, 0); }
        }
        if (ctx.state === 'suspended') ctx.resume();
      } catch (e) { ctx = null; }
    },
    ready() { return S.enabled && ctx && ctx.state === 'running'; },
    /* list : [{ up: true|false, x: -1..1, y: -1..1 }] */
    ticks(list) {
      if (!S.ready() || !list.length) return;
      const MAX = 6; // au-delà, on échantillonne pour ne pas saturer en lecture rapide
      if (list.length > MAX) { const step = list.length / MAX; list = Array.from({ length: MAX }, (_, i) => list[Math.floor(i * step)]); }
      const t0 = ctx.currentTime;
      if (nextFree < t0) nextFree = t0;
      for (const it of list) {
        if (nextFree - t0 > 0.12) break; // file trop longue : on lâche le reste
        tick(nextFree + 0.005, it.up, it.x, it.y || 0);
        nextFree += 0.022;
      }
    },
    /* Sons « tactiques » : terminal de commandement, radio, artillerie lointaine. */
    // début d'un Major Order : grésillement radio puis signal de trois notes du terminal de commandement
    moStart(x, y) {
      if (!S.ready()) return;
      const t = ctx.currentTime + 0.03, out = place(x, y, 0.8);
      squelch(out, t, 0.09, 0.16);
      const list = [77, 76, 69]; // fa - mi - la
      list.forEach((n, i) => {
        const last = i === list.length - 1;
        beep(out, 'square', 440 * Math.pow(2, (n - 69) / 12), t + 0.1 + i * 0.11, last ? 0.16 : 0.07, 0.05, last ? 1800 : 1400);
      });
      thump(out, t + 0.1, 70, 0.35);
    },
    // fin d'un Major Order : très discret, au niveau des tics — deux petits tons (montants = réussite, descendants = échec)
    moEnd(ok, x, y) {
      if (!S.ready()) return;
      const t = ctx.currentTime + 0.03, out = place(x, y, 0.35);
      if (ok) { beep(out, 'sine', 660, t, 0.05, 0.12, 0, 0.12); beep(out, 'sine', 880, t + 0.09, 0.06, 0.12, 0, 0.18); }
      else { beep(out, 'triangle', 392, t, 0.06, 0.14, 0, 0.12); beep(out, 'triangle', 294, t + 0.1, 0.08, 0.14, 0, 0.2); }
    },
    // moment clé : mini alerte de quatre notes sur un coup sourd. motif = [[note MIDI, début (s), durée (s)], ...]
    // fa - mi - ré - la : les quatre notes du thème de Helldivers (données par l'utilisateur)
    MOTIF: [[77, 0, 0.11], [76, 0.17, 0.11], [74, 0.34, 0.11], [69, 0.51, 0.2]],
    moment(x, y, motif) {
      if (!S.ready()) return;
      const t = ctx.currentTime + 0.03, out = place(x, y, 1.95);
      thump(out, t, 75, 0.3);
      const list = motif || S.MOTIF;
      list.forEach(([n, d, len], i) => beep(out, 'sawtooth', 440 * Math.pow(2, (n - 69) / 12), t + d, len, 0.06, 2200, i === list.length - 1 ? 0.2 : 0.03));
    },
    // déplacement de la DSS : grondement discret qui glisse du système de départ à celui d'arrivée
    // stay : durée réelle (s) de la prochaine escale ; plus elle est courte, plus le souffle est bref
    // Une seule voix continue, relancée à chaque départ depuis son état courant : elle répond à l'instant
    // même si la station saute sans arrêt (le souffle se prolonge alors et suit sa position).
    dss(x0, y0, x1, y1, stay) {
      if (!S.ready()) return;
      const V = dssVoice || (dssVoice = makeDssVoice());
      const t = ctx.currentTime + 0.005, dur = Math.max(0.12, Math.min(0.6, stay || 0.6)), att = Math.min(0.06, dur * 0.35);
      const to = (p, v, at, tau) => p.setTargetAtTime(v, at, tau);
      const fresh = t > V.end; V.end = t + dur * 1.3;
      [V.g.gain, V.bp.frequency].concat(V.pos).forEach((p) => p.cancelScheduledValues(t));
      if (fresh) { V.bp.frequency.setValueAtTime(50, t); V.pos.forEach((p, k) => p.setValueAtTime(V.at(x0, y0)[k], t)); }
      V.pos.forEach((p, k) => to(p, V.at(x1, y1)[k], t, dur / 3.5));
      to(V.g.gain, DSS_PEAK, t, att / 2.5); to(V.g.gain, 0, t + att, (dur - att) / 3.5);
      to(V.bp.frequency, 105, t, att / 2); to(V.bp.frequency, 55, t + att, (dur - att) / 2.5);
    },
  });

  // largeur stéréo : les positions intermédiaires sont poussées vers les côtés, la source passe presque à hauteur
  // des oreilles, et un panoramique classique creuse encore l'écart (seul efficace sur les sons très graves)
  const FRONT = -0.9, PAN = 0.4;
  const wide = (x) => x * (1.5 - 0.5 * Math.abs(x));
  // place une source sonore dans l'espace : x = gauche/droite, y = devant (nord) / derrière (sud)
  function place(x, y, gain) {
    const g = ctx.createGain(); g.gain.value = gain;
    let node = g;
    if (ctx.createPanner) {
      const p = ctx.createPanner();
      p.panningModel = 'HRTF'; p.distanceModel = 'inverse'; p.refDistance = 1; p.rolloffFactor = 0.5;
      // gauche/droite = ouest/est ; haut/bas = nord/sud ; la source reste devant l'auditeur
      const cl = (v) => Math.max(-1, Math.min(1, v)), cx = cl(x), cy = cl(y);
      const px = wide(cx) * 2.6, py = cy * 2.2, pz = FRONT;
      if (p.positionX) { p.positionX.value = px; p.positionY.value = py; p.positionZ.value = pz; } else p.setPosition(px, py, pz);
      // indice d'élévation renforcé : un son « en haut » est un peu plus brillant, « en bas » un peu plus sourd
      const sh = ctx.createBiquadFilter(); sh.type = 'highshelf'; sh.frequency.value = 3500; sh.gain.value = cy * 6;
      g.connect(sh); sh.connect(p); node = p;
      if (ctx.createStereoPanner) { const sp = ctx.createStereoPanner(); sp.pan.value = wide(cx) * PAN; p.connect(sp); node = sp; }
    }
    node.connect(master); node.connect(verb);
    setTimeout(() => { try { g.disconnect(); node.disconnect(); } catch (e) {} }, 4000);
    return g;
  }
  // souffle de la DSS : bruit en boucle, muet au repos. pos = paramètres de position, at(x, y) = leurs valeurs
  function makeDssVoice() {
    const n = noise(2), bp = ctx.createBiquadFilter(), g = ctx.createGain(), sh = ctx.createBiquadFilter(), lp = ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 160; // coupe le souffle : il ne reste que le grondement
    n.loop = true; bp.type = 'bandpass'; bp.Q.value = 1.6; g.gain.value = 0; sh.type = 'highshelf'; sh.frequency.value = 3500;
    n.connect(bp); bp.connect(lp); lp.connect(g); g.connect(sh);
    const cl = (v) => Math.max(-1, Math.min(1, v)), V = { g, bp, end: 0, pos: [], at: () => [] };
    let last = sh;
    const p = ctx.createPanner && ctx.createPanner();
    if (p && p.positionX) {
      p.panningModel = 'HRTF'; p.distanceModel = 'inverse'; p.refDistance = 1; p.rolloffFactor = 0.5; p.positionZ.value = FRONT;
      sh.connect(p); last = p;
      V.pos = [p.positionX, p.positionY, sh.gain]; V.at = (x, y) => [wide(cl(x)) * 2.6, cl(y) * 2.2, cl(y) * 6, wide(cl(x)) * PAN];
      if (ctx.createStereoPanner) { const sp = ctx.createStereoPanner(); p.connect(sp); last = sp; V.pos.push(sp.pan); }
    }
    last.connect(master); last.connect(verb); n.start();
    return V;
  }
  function env(g, t, peak, att, dec) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + att);
    g.gain.exponentialRampToValueAtTime(0.0001, t + att + dec);
  }
  function noise(dur) {
    const len = Math.floor(ctx.sampleRate * dur), buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const s = ctx.createBufferSource(); s.buffer = buf; return s;
  }
  // bip de terminal : onde filtrée, attaque nette
  function beep(out, type, f, t, dur, peak, lpf, tail) {
    const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.value = f;
    let src = o;
    if (lpf) { const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = lpf; o.connect(lp); src = lp; }
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + 0.004);
    g.gain.setValueAtTime(peak, t + dur); g.gain.exponentialRampToValueAtTime(0.0001, t + dur + (tail || 0.03));
    src.connect(g); g.connect(out); o.start(t); o.stop(t + dur + (tail || 0.03) + 0.02);
  }
  // grésillement radio (bruit filtré en bande)
  function squelch(out, t, dur, peak) {
    const n = noise(dur + 0.05), bp = ctx.createBiquadFilter(), g = ctx.createGain();
    bp.type = 'bandpass'; bp.frequency.value = 2400; bp.Q.value = 0.8;
    env(g, t, peak, 0.003, dur); n.connect(bp); bp.connect(g); g.connect(out); n.start(t);
  }
  // coup sourd (grave qui chute)
  function thump(out, t, f, peak, dec) {
    const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'sine';
    o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 0.5, t + (dec || 0.35));
    env(g, t, peak, 0.008, dec || 0.35); o.connect(g); g.connect(out); o.start(t); o.stop(t + (dec || 0.35) + 0.05);
  }
  function tick(t, up, x, y) {
    const f = (up ? 1180 : 860) * (1 + (Math.random() - 0.5) * 0.04);
    const osc = ctx.createOscillator(), g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(f, t);
    osc.frequency.exponentialRampToValueAtTime(f * (up ? 1.06 : 0.94), t + 0.05); // léger glissement vers le haut / le bas
    env(g, t, 0.22, 0.003, 0.057);
    osc.connect(g); g.connect(place(x, y, 1));
    osc.start(t); osc.stop(t + 0.07);
  }
})();
