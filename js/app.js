/* Contrôleur de la page "Guerre Galactique II" */
(function () {
  const HD = window.HD;
  const $ = (s, r = document) => r.querySelector(s);

  /* ---------- Préparation des données ---------- */
  // la timeline commence la veille du premier Major Order
  const START = Math.min(...window.HD_EVENTS.filter((e) => e.cat === 'mo').map((e) => HD.parse(e.date))) - HD.DAY;
  const TODAY = HD.parse(window.HD_TODAY || '2026-12-12');
  const END = TODAY + 14 * HD.DAY;
  const LAUNCH = HD.parse('2024-02-08');
  const planets = (window.HD_PLANETS || []).filter((p) => p.s !== 'Tbd'); // 'Tbd' : planètes fantômes de l'API, en 0,0
  (window.HD_PLANETS_EXTRA || []).forEach((p) => { if (!planets.some((q) => q.n === p.n)) planets.push(p); }); // ex. Mars (lore)
  const events = (window.HD_EVENTS || []).map((e) => ({ ...e }));
  events.forEach((e) => {
    e._t = e.t0 ? Date.parse(e.t0) : HD.parse(e.date); // t0 / t1 : heures exactes des Major Orders
    e._end = e.t1 ? Date.parse(e.t1) : e.mo && e.mo.result === 'ongoing' ? TODAY + HD.DAY - 1 : e.end ? HD.parse(e.end) + HD.DAY - 1 : null;
  });
  events.sort((a, b) => a._t - b._t);
  const evById = new Map(events.map((e) => [e.id, e]));

  const pmap = new Map(planets.map((p) => [p.n.toLowerCase(), p]));
  const findP = (n) => (n ? pmap.get(String(n).toLowerCase()) : null);
  const byIdx = new Map(planets.map((p) => [p.i, p]));

  // Major Orders, moments clés, épingles (mises à jour / warbonds)
  const MOS = events.filter((e) => e.cat === 'mo');
  // cibles réelles du MO (« targets ») ; « planets » peut aussi citer des planètes simplement mentionnées
  MOS.forEach((m) => { m._targets = m.targets || m.planets || []; });
  MOS.forEach((m) => { if (!m._end) m._end = m._t + 2 * HD.DAY; m.title = m.title.replace(/^Major Orders?\s*(d'\S+\s*)?:\s*/i, (s, g) => (g ? '' : '')).replace(/^./, (c) => c.toUpperCase()); });
  const MOMENTS = (window.HD_MOMENTS || []).map((m) => {
    const ref = evById.get(m.ref) || {};
    return { ...m, kind: 'moment', _t: HD.parse(m.date), _end: m.end ? HD.parse(m.end) + HD.DAY - 1 : HD.parse(m.date) + 7 * HD.DAY, _ref: ref };
  }).sort((a, b) => a._t - b._t);
  const PINS = events.filter((e) => e.cat === 'update' || e.cat === 'warbond').sort((a, b) => a._t - b._t);

  // Historique réel (War History Central) : propriétaires + campagnes
  const HIST = window.HD_HISTORY || null;
  const OWN_CODE = { H: 'Humans', T: 'Terminids', A: 'Automaton', I: 'Illuminate', X: 'Destroyed' };
  const histChanges = HIST ? HIST.own.map(([m, i, o]) => ({ t: m * 60000, n: (byIdx.get(i) || {}).n, o: OWN_CODE[o] })).filter((c) => c.n) : [];
  const histPlanets = new Set(histChanges.map((c) => c.n));
  const camps = HIST ? HIST.camps.map((c) => [c[0] * 60000, c[1] ? c[1] * 60000 : Infinity, c[2], c[3], c[4], c[5] || '']) : [];
  const addedAt = HIST ? Object.entries(HIST.added).map(([i, m]) => [+i, m * 60000]) : [];

  // Phénomènes spéciaux (Gloom, Void, DSS, planètes errantes)
  const SPEC = window.HD_SPECIALS || { gloom: [], void: [], dss: [], moves: {} };
  const gloomEv = SPEC.gloom.map(([m, i, l]) => [m * 60000, i, l]).sort((a, b) => a[0] - b[0]);
  const voidEv = SPEC.void.map(([m, i, v]) => [m * 60000, i, v]).sort((a, b) => a[0] - b[0]);
  const dssEv = SPEC.dss.map(([m, i]) => [m * 60000, i]);
  /* Les relevés bruts contiennent des « glitchs » (positions erronées corrigées quelques heures plus tard
     par Arrowhead, petits allers-retours). On les filtre pour obtenir une trajectoire propre :
     1) filtre de Hampel : on écarte un point trop loin de la médiane de ses voisins ;
     2) pas de marche arrière : chaque point doit avancer dans la direction générale du trajet. */
  function cleanPath(K) {
    const med = (a) => { const s = a.slice().sort((p, q) => p - q), n = s.length; return n % 2 ? s[n >> 1] : (s[n / 2 - 1] + s[n / 2]) / 2; };
    let L = K.filter((k, j) => {
      const w = K.slice(Math.max(0, j - 3), j + 4);
      return Math.hypot(k[1] - med(w.map((p) => p[1])), k[2] - med(w.map((p) => p[2]))) < 0.0045;
    });
    if (L.length < 2) return L;
    const dx = L[L.length - 1][1] - L[0][1], dy = L[L.length - 1][2] - L[0][2], dl = Math.hypot(dx, dy) || 1;
    const out = [L[0]];
    for (const k of L.slice(1)) { const pv = out[out.length - 1]; if (((k[1] - pv[1]) * dx + (k[2] - pv[2]) * dy) / dl > 0 && k[0] > pv[0]) out.push(k); }
    return out;
  }
  const moves = Object.entries(SPEC.moves).map(([i, arr]) => ({ i: +i, keys: cleanPath(arr.map(([m, x, y]) => [m * 60000, x, y])) }))
    .filter((mv) => byIdx.get(mv.i) && mv.keys.length > 1 && Math.hypot(mv.keys[0][1] - mv.keys[mv.keys.length - 1][1], mv.keys[0][2] - mv.keys[mv.keys.length - 1][2]) > 0.005);
  // position d'origine = premier point connu (Meridia était bien plus à l'est en 2024)
  moves.forEach((mv) => { const p = byIdx.get(mv.i); p.x = mv.keys[0][1]; p.y = mv.keys[0][2]; });
  function specialsAt(t) {
    const gloom = new Map(), voids = new Set();
    for (const [tt, i, l] of gloomEv) { if (tt > t) break; if (l) gloom.set(i, l); else gloom.delete(i); }
    for (const [tt, i, v] of voidEv) { if (tt > t) break; if (v) voids.add(i); else voids.delete(i); }
    let dss = null, dssStay = Infinity, lo = 0, hi = dssEv.length - 1;
    while (lo <= hi) { const mid = (lo + hi) >> 1; if (dssEv[mid][0] <= t) { dss = dssEv[mid][1]; dssStay = mid + 1 < dssEv.length ? dssEv[mid + 1][0] - dssEv[mid][0] : Infinity; lo = mid + 1; } else hi = mid - 1; }
    const floating = new Map();
    moves.forEach((mv) => {
      const K = mv.keys; if (t < K[0][0]) return;
      let j = 0; while (j < K.length - 1 && K[j + 1][0] <= t) j++;
      let x = K[j][1], y = K[j][2];
      if (j < K.length - 1) { const f = (t - K[j][0]) / (K[j + 1][0] - K[j][0]); x += (K[j + 1][1] - x) * f; y += (K[j + 1][2] - y) * f; }
      floating.set(mv.i, { x, y, trail: K.slice(0, j + 1).map((k) => [k[1], k[2]]).concat([[x, y]]) });
    });
    return { gloom, voids, dss, dssStay, floating };
  }

  // Événement final : synchronisation avec l'état réel du front (données de l'API au moment du téléchargement)
  (function addSync() {
    const st = {};
    histChanges.forEach((c) => (st[c.n] = c.o));
    events.forEach((e) => (e.control || []).forEach((c) => { const p = findP(c.planet); if (p && !histPlanets.has(p.n)) st[p.n] = c.owner; }));
    const ctl = planets.filter((p) => p.co && (st[p.n] || p.io) !== p.co && (st[p.n] !== 'Destroyed')).map((p) => ({ planet: p.n, owner: p.co }));
    if (!ctl.length) return;
    const ev = {
      id: 'sync-front-actuel', date: new Date(TODAY).toISOString().slice(0, 10), cat: 'war', kind: null, faction: null,
      title: 'Situation report: current state of the front',
      text: "The Ministry of Truth hereby publishes the official, up-to-date map of the Galactic War. Every planet shown here is either free, or about to be thanks to your heroism. Visible enemy territory consists solely of zones of scheduled liberation. Back to the fight, Helldiver!",
      control: ctl, planets: [], _t: TODAY, _end: null,
    };
    events.push(ev); evById.set(ev.id, ev);
  })();

  // priorité aux données réelles ; les "control" saisis à la main ne servent que pour les planètes absentes de l'historique
  const changes = histChanges.slice();
  events.forEach((e) => {
    (e.control || []).forEach((c) => { const p = findP(c.planet); if (p && (!histPlanets.has(p.n) || e.id === 'sync-front-actuel')) changes.push({ t: e._t, n: p.n, o: c.owner }); });
    if (e.kind === 'destruction' && !(e.control || []).length) (e.planets || []).forEach((n) => { const p = findP(n); if (p && !histPlanets.has(p.n)) changes.push({ t: e._t, n: p.n, o: 'Destroyed' }); });
  });
  changes.sort((a, b) => a.t - b.t);

  /* Moteur d'état incrémental : on avance/recule à partir de la position courante,
     avec des instantanés tous les 64 changements → coût constant quelle que soit la date. */
  planets.forEach((p, k) => (p._k = k));
  changes.forEach((c) => (c.k = findP(c.n)._k));
  const BASE = planets.map((p) => p.io);
  const SNAP_EVERY = 64, snaps = [BASE.slice()];
  (function () { const st = BASE.slice(); changes.forEach((c, i) => { st[c.k] = c.o; if ((i + 1) % SNAP_EVERY === 0) snaps.push(st.slice()); }); })();
  let ownState = BASE.slice(), applied = 0, ownVersion = 0, frontTicks = [];
  function advanceOwners(t) {
    let target = applied;
    while (target < changes.length && changes[target].t <= t) target++;
    while (target > 0 && changes[target - 1].t > t) target--;
    if (target === applied) return false;
    if (target < applied) {
      const si = Math.floor(target / SNAP_EVERY);
      ownState = snaps[si].slice(); applied = si * SNAP_EVERY;
    }
    for (; applied < target; applied++) {
      const c = changes[applied], prev = ownState[c.k];
      // tics sonores : passage aux mains humaines = avancée, perte d'une planète humaine = recul
      if (prev !== c.o && c.o !== 'Destroyed' && prev !== 'Destroyed' && (c.o === 'Humans' || prev === 'Humans'))
        frontTicks.push({ up: c.o === 'Humans', x: planets[c.k].x, y: planets[c.k].y });
      ownState[c.k] = c.o;
    }
    ownVersion++;
    return true;
  }
  const ownerOf = (p) => ownState[p._k];

  /* ---------- UI statique ---------- */
  HD.renderTopbar('war', `
    <div class="top-date">
      <div class="date-block ingame"><small>GALACTIC CALENDAR</small><b id="dIG">--.--.----</b></div>
    </div>`);

  $('#moLegend').innerHTML = `<span class="tl-label">MO</span>` +
    [['Terminids', '#ffb000'], ['Automatons', '#ff4a3d'], ['Illuminate', '#a873ff'], ['Other', '#ffe81f']].map(([l, c]) => `<span class="lg" title="${l}"><i style="background:${c}"></i><span class="lg-txt">${l}</span></span>`).join('') +
    `<span class="lg"><i class="dia"></i>Key moments</span>` +
    [['update', 'Updates'], ['warbond', 'Warbonds']].map(([k, l]) => `<span class="lg"><i class="pin" style="--c:${HD.PIN_COLORS[k]}"></i>${l}</span>`).join('');

  // légende de la carte
  $('#legend').innerHTML = ['Humans', 'Terminids', 'Automaton', 'Illuminate'].map((f) => `<div class="row"><span class="sw" style="background:${HD.FACTIONS[f].color}"></span>${HD.FACTIONS[f].label}</div>`).join('') +
    `<div class="row"><span class="sw" style="background:#9a6a2a;box-shadow:0 0 6px #c98a3a"></span>Gloom</div><div class="row"><span class="sw" style="background:#000;box-shadow:0 0 0 2px #6e3ce6"></span>Void</div>` +
    (HIST ? `<label class="row" style="cursor:pointer;border-left:1px solid var(--line-soft);padding-left:12px"><input type="checkbox" id="showFronts" checked> Active fronts (<span id="frontCount">0</span>)</label>` : '<span id="frontCount" hidden></span>');
  if (HIST) $('#showFronts').onchange = (e) => map.setFrontsVisible(e.target.checked);
  const CAMP_LBL = { L: 'Liberation offensive under way', D: 'Defense under way', V: 'Invasion under way' };
  const GLOOM_LBL = ['', 'Light Gloom', 'Moderate Gloom', 'Dense Gloom', 'Gloom wall'];

  /* ---------- Tooltip ---------- */
  const tip = $('#tooltip');
  function showTip(html, e) {
    if (!html || !e) { tip.style.display = 'none'; return; }
    tip.innerHTML = html; tip.style.display = 'block';
    const x = Math.min(window.innerWidth - tip.offsetWidth - 10, e.clientX + 14), y = Math.max(8, e.clientY - tip.offsetHeight - 10);
    tip.style.left = x + 'px'; tip.style.top = y + 'px';
  }

  /* ---------- Carte ---------- */
  let hoverPlanet = null, selectedPlanet = null, focusItem = null, currentCamps = [], spec = specialsAt(START);
  const map = new HD.GalaxyMap($('#map'), planets, {
    onHover(p) { hoverPlanet = p; renderRight(); },
    onPlanetClick(p) { selectPlanet(p); },
    onMomentHover(m, e) { showTip(m ? `${HD.esc(m.title)}<small>${HD.esc(m.short)}</small>` : null, e); },
    onMomentClick(m) { setFocus(m); },
    onBackgroundClick() { if (selectedPlanet) selectPlanet(null); }, // clic dans le vide : désélectionne
    onSectorHover(name) {
      const hud = $('#sectorHud');
      if (!name) { hud.classList.remove('on'); return; }
      if (hud._name !== name) {
        hud._name = name;
        const ps = planets.filter((p) => p.s === name && !(update._hk || '').split(',').includes(String(p.i)));
        const cnt = {}; ps.forEach((p) => { const o = ownerOf(p); cnt[o] = (cnt[o] || 0) + 1; });
        const parts = Object.entries(cnt).map(([o, n]) => `<i style="color:${(HD.FACTIONS[o] || {}).color}">${n} ${(HD.FACTIONS[o] || { label: o }).label.toUpperCase()}</i>`).join(' · ');
        hud.innerHTML = `<b>${HD.esc(name)} Sector</b><span>${ps.length} PLANET${ps.length > 1 ? 'S' : ''} · ${parts}</span>`;
      }
      hud.classList.add('on');
    },
  });
  // fin de l'histoire de chaque planète errante = fin du dernier moment clé qui la concerne
  map.setStoryEnds(new Map(moves.map((mv) => { const n = byIdx.get(mv.i).n;
    const ends = MOMENTS.filter((m) => (m.planets || []).concat(m.fx && m.fx.from ? [].concat(m.fx.from) : [], m.fx && m.fx.to ? [].concat(m.fx.to) : []).includes(n)).map((m) => m._end);
    return [n, ends.length ? Math.max(...ends) : Infinity]; })));
  HD.loadPlanetArt().then(() => { map.refreshArt(); renderRight(true); });
  $('#zoomIn').onclick = () => map.zoomBy(0.7);
  $('#zoomOut').onclick = () => map.zoomBy(1.4);
  $('#zoomFit').onclick = () => map.fit();
  $('#archBtn').onclick = () => toggleArchive();

  /* ---------- Timeline ---------- */
  const timeline = new HD.Timeline($('#timeline'), { mos: MOS, moments: MOMENTS, pins: PINS }, {
    start: START, end: END,
    onChange(t) { now = t; update(); },
    onHover(it, e, kind) {
      if (!it) return showTip(null);
      const lbl = kind === 'moment' ? 'KEY MOMENT' : kind === 'mo' ? 'MAJOR ORDER' : HD.CATS[it.cat].label.toUpperCase();
      showTip(`${HD.esc(it.title)}<small>${lbl} · ${HD.fmtIG(it._t)} (${new Date(it._t).getUTCFullYear()})${kind === 'moment' ? '<br>' + HD.esc(it.short) : ''}</small>`, e);
    },
    onItemClick(it) { jumpTo(it); },
    onZoom(z) { $('#tlZoomVal').textContent = z.toFixed(1) + '×'; },
  });
  $('#tlZoomIn').onclick = () => timeline.setZoom(timeline.zoom * 1.6);
  $('#tlZoomOut').onclick = () => timeline.setZoom(timeline.zoom / 1.6);

  /* ---------- Lecture ---------- */
  let now = START, playing = false, lastFrame = 0;
  const playBtn = $('#play');
  const ICON_PLAY = '<svg viewBox="0 0 10 10"><path d="M2 1 L9 5 L2 9 Z" fill="currentColor"/></svg>';
  const ICON_PAUSE = '<svg viewBox="0 0 10 10"><path d="M2 1h2.2v8H2zM5.8 1H8v8H5.8z" fill="currentColor"/></svg>';
  playBtn.innerHTML = ICON_PLAY;
  function setPlaying(p) {
    playing = p; playBtn.innerHTML = p ? ICON_PAUSE : ICON_PLAY;
    if (p) { if (now >= END - HD.DAY) timeline.setTime(START); lastFrame = performance.now(); requestAnimationFrame(tick); }
  }
  function tick(ts) {
    if (!playing) return;
    const dt = Math.max(0, Math.min(0.1, (ts - lastFrame) / 1000)); lastFrame = ts; // jamais négatif : ts peut précéder le clic sur lecture
    const speed = speedOf(); // jours / seconde
    let nt = now + dt * speed * HD.DAY;
    if ($('#autoPause').checked) { // pause automatique sur les moments clés
      const hit = MOMENTS.find((m) => m._t > now && m._t <= nt);
      if (hit) { timeline.setTime(hit._t + 1); setPlaying(false); setFocus(hit); return; }
    }
    if (nt >= END) { nt = END; timeline.setTime(nt); setPlaying(false); return; }
    timeline.setTime(nt);
    requestAnimationFrame(tick);
  }
  playBtn.onclick = () => setPlaying(!playing);
  // son : débloqué au premier geste, coupable via la case SON (mémorisée)
  try { HD.Sound.enabled = localStorage.getItem('hd-sound') !== '0'; } catch (e) {}
  $('#sound').checked = HD.Sound.enabled;
  $('#sound').onchange = (e) => { HD.Sound.enabled = e.target.checked; HD.Sound.unlock(); try { localStorage.setItem('hd-sound', e.target.checked ? '1' : '0'); } catch (er) {} };
  ['pointerdown', 'keydown'].forEach((ev) => document.addEventListener(ev, () => HD.Sound.unlock(), true));
  // vitesse : curseur logarithmique de 1 à 120 jours par seconde
  const speedOf = () => Math.pow(120, $('#speed').value / 100);
  const showSpeed = () => { const v = speedOf(); $('#speedVal').textContent = (v < 10 ? v.toFixed(1).replace('.0', '') : Math.round(v)) + ' D/S'; };
  $('#speed').addEventListener('input', showSpeed); showSpeed();
  const navItems = () => MOS.concat(MOMENTS, PINS).sort((a, b) => a._t - b._t);
  $('#prevEv').onclick = () => { const l = navItems().filter((e) => e._t < now - HD.DAY / 2); if (l.length) jumpTo(l[l.length - 1]); };
  $('#nextEv').onclick = () => { const n = navItems().find((e) => e._t > now + HD.DAY / 2); if (n) jumpTo(n); };
  $('#toStart').onclick = () => timeline.setTime(START);
  $('#toEnd').onclick = () => timeline.setTime(TODAY);

  document.addEventListener('keydown', (e) => {
    if (e.target.matches('input, select, textarea')) return;
    if (e.code === 'Space') { e.preventDefault(); setPlaying(!playing); }
    else if (e.key === 'ArrowRight') { e.shiftKey ? $('#nextEv').click() : timeline.setTime(now + HD.DAY); }
    else if (e.key === 'ArrowLeft') { e.shiftKey ? $('#prevEv').click() : timeline.setTime(now - HD.DAY); }
    else if (e.key === 'Escape') { if (!$('#archiveWin').hidden) toggleArchive(false); else if (focusItem) setFocus(null); else selectPlanet(null); }
  });

  function jumpTo(it) {
    setPlaying(false);
    timeline.setTime(it._t + 1);
    setFocus(it);
  }
  function setFocus(it) {
    focusItem = it || null;
    if (it) {
      const names = (it.planets || []).concat(((it.fx && it.fx.from) ? [].concat(it.fx.from) : []), (it.arrows || []).map((a) => a.from)).filter(findP);
      if (names.length) map.focus(names, 0.55);
    }
    renderLeft();
    // moment déjà affiché en grand : on le fait défiler jusqu'à lui et on le signale brièvement
    const w = it && leftCol.querySelector(`[data-item="mom:${CSS.escape(it.id)}"], [data-item="mo:${CSS.escape(it.id)}"], .focus-win`);
    if (w) { leftCol.scrollTo({ top: leftCol.scrollTop + w.getBoundingClientRect().top - leftCol.getBoundingClientRect().top, behavior: 'smooth' }); w.classList.remove('flash'); void w.offsetWidth; w.classList.add('flash'); }
  }

  /* ---------- Fenêtres ---------- */
  const leftCol = $('#leftCol'), nowCol = $('#nowCol'), rightCol = $('#rightCol'), archWin = $('#archiveWin');
  const RES_LBL = { ongoing: 'Ongoing', success: 'Accomplished', failure: 'Failed', partial: 'Partial' };
  // pastille à côté de OUTCOME : coche (réussite), croix (échec), tilde (partiel), points (en cours)
  const RES_ICO = { success: 'M3 6.4 5.2 8.6 9.2 3.9', failure: 'M3.6 3.6 8.4 8.4M8.4 3.6 3.6 8.4', partial: 'M3 6.6Q4.5 4.6 6 6T9 5.4', ongoing: 'M3.2 6h.01M6 6h.01M8.8 6h.01' };
  const outcomeBox = (mo) => {
    if (!mo || !mo.outcome) return '';
    const r = RES_ICO[mo.result] ? mo.result : 'ongoing';
    return `<div class="details outcome"><i class="mo-lbl">OUTCOME<svg class="res-ico ${r}" viewBox="0 0 12 12" role="img" aria-label="${RES_LBL[r]}"><title>${RES_LBL[r]}</title><circle cx="6" cy="6" r="6"/><path d="${RES_ICO[r]}"/></svg></i>${paras(mo.outcome)}</div>`;
  };
  const firstSentence = (s) => { const m = String(s || '').match(/^.{20,220}?[.!?](\s|$)/); return m ? m[0].trim() : String(s || '').slice(0, 200); };
  const chipsOf = (names) => (names || []).filter(findP).map((n) => `<button class="chip" data-planet="${HD.esc(findP(n).n)}">${HD.esc(findP(n).n)}</button>`).join('');
  const srcOf = (list) => (list || []).slice(0, 3).map((u) => `<a href="${HD.esc(u)}" target="_blank" rel="noopener">${HD.esc(u.replace(/^https?:\/\/(www\.)?/, '').slice(0, 48))}</a>`).join(' · ');
  // noms de planètes en gras dans les textes (sensible à la casse, mots entiers, noms d'au moins 3 lettres)
  const PLANET_RE = new RegExp('(?<![\\p{L}\\d])(' + planets.map((p) => HD.esc(p.n)).filter((n) => n.length >= 3)
    .sort((a, b) => b.length - a.length).map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') + ')(?![\\p{L}\\d])', 'gu');
  const bp = (s) => HD.esc(s).replace(PLANET_RE, '<b class="pl">$1</b>');
  const paras = (s) => String(s || '').split(/\n\s*\n/).map((x) => `<p>${bp(x)}</p>`).join('');
  const yr = (t) => `<span class="yr">(${new Date(t).getUTCFullYear()})</span>`;

  function moWindow(mo) {
    const color = HD.moColor(mo), ongoing = now <= mo._end;
    const res = ongoing ? 'ongoing' : (mo.mo && mo.mo.result) || 'ongoing';
    const fac = HD.FACTIONS[mo.faction];
    const brief = (mo.mo && mo.mo.objective) || firstSentence(mo.text);
    return `<section class="win mo-win" style="--c:${color}" data-item="mo:${HD.esc(mo.id)}">
      <div class="win-head"><span class="win-kicker">MAJOR ORDER</span>${fac && mo.faction !== 'Humans' ? `<span class="win-fac">${fac.label}</span>` : ''}</div>
      <h3>${HD.esc(mo.title)}</h3>
      <div class="details story">${paras(mo.text)}</div>
      <p class="brief"><i class="mo-lbl">ORDERS</i>${bp(brief)}</p>
      ${outcomeBox(mo.mo)}
      <div class="meta"><span>${HD.fmtIG(mo._t)} → ${HD.fmtIG(mo._end)} ${yr(mo._t)}</span>${mo.mo && mo.mo.reward ? `<span>REWARD: ${HD.esc(mo.mo.reward)}</span>` : ''}</div>
      ${chipsOf(mo._targets) ? `<div class="chips">${chipsOf(mo._targets)}</div>` : ''}
    </section>`;
  }
  const wikiUrl = (t) => 'https://helldivers.wiki.gg/wiki/' + t.split('/').map((x) => encodeURIComponent(x.replace(/ /g, '_'))).join('/');
  function focusWindow(it, big) {
    const isMoment = it.kind === 'moment', ref = isMoment ? it._ref : it;
    const color = isMoment ? it.color : it.cat === 'mo' ? HD.moColor(it) : (HD.CATS[it.cat] || {}).color;
    const kicker = isMoment ? 'KEY MOMENT' : (HD.CATS[it.cat] || {}).label.toUpperCase();
    const brief = isMoment ? it.short : (it.mo && it.mo.objective) || '';
    return `<section class="win ${big ? 'mo-win moment-win' : 'focus-win'}" style="--c:${color}"${big ? ` data-item="mom:${HD.esc(it.id)}"` : ''}>
      <div class="win-head">${isMoment ? `<i class="win-ico">${HD.glyphSvg(it.icon, '#000', 13)}</i>` : ''}<span class="win-kicker">${kicker}</span><span class="d-date">${HD.fmtIG(it._t)} ${yr(it._t)}</span>${it.wiki ? `<a class="wiki-link" href="${wikiUrl(it.wiki)}" target="_blank" rel="noopener" title="“${HD.esc(it.wiki.split('/').pop())}” on the Helldivers wiki (new tab)">WIKI <span>↗</span></a>` : ''}${big ? '' : '<button class="win-x" data-close="focus" title="Close">×</button>'}</div>
      <h3>${HD.esc(it.title)}</h3>
      ${brief ? `<p class="brief">${bp(brief)}</p>` : ''}
      ${it.text || ref.text ? `<div class="details story">${paras(it.text || ref.text)}</div>` : ''}
      ${isMoment ? '' : outcomeBox(it.mo)}
      ${chipsOf(it.planets) ? `<div class="chips">${chipsOf(it.planets)}</div>` : ''}
      ${!big && srcOf(ref.sources) ? `<div class="src">SOURCES: ${srcOf(ref.sources)}</div>` : ''}
    </section>`;
  }
  let activeMOs = [], activeMoments = [], recentMoments = [];
  const RECENT_DAYS = 30;
  // retire les moments récents les plus anciens tant que la fenêtre déborde (les moments en cours restent toujours)
  function fitNow() {
    const past = [...nowCol.querySelectorAll('.now-item.past')];
    const stack = nowCol.parentElement;
    const tooBig = () => nowCol.scrollHeight > nowCol.clientHeight + 1 || leftCol.scrollHeight + 10 + nowCol.offsetHeight > stack.clientHeight;
    while (past.length && tooBig()) past.pop().remove();
    if (!nowCol.querySelector('.now-item.past')) {
      const sub = nowCol.querySelector('.now-sub'); if (sub) sub.remove();
      if (!nowCol.querySelector('.now-item')) nowCol.innerHTML = '';
    }
  }
  window.addEventListener('resize', () => { renderLeft._now = null; renderLeft(); });
  function renderLeft() {
    let html = '';
    if (now < LAUNCH) html += `<section class="win mo-win none"><div class="win-head"><span class="win-kicker">BEFORE DEPLOYMENT</span></div><h3>The war has not begun</h3><p class="brief">Press ▶ or drag the timeline cursor to begin your service, Helldiver.</p></section>`;
    else if (activeMOs.length) html += activeMOs.map(moWindow).join('');
    else html += `<section class="win mo-win none"><div class="win-head"><span class="win-kicker">MAJOR ORDER</span></div><h3>No active Major Order</h3><p class="brief">High Command is preparing its next directives. Keep spreading Managed Democracy.</p></section>`;
    // moments clés en cours : grandes fenêtres, le plus récent en premier
    if (now >= LAUNCH) html += activeMoments.slice().reverse().map((m) => focusWindow(m, true)).join('');
    if (focusItem && !activeMOs.includes(focusItem) && !activeMoments.includes(focusItem)) html += focusWindow(focusItem);
    // « En ce moment » : fenêtre séparée, en bas à gauche, suivie des moments « récents »
    // (terminés depuis moins de RECENT_DAYS jours), atténués ; les plus anciens disparaissent s'il manque de place
    const others = [];
    const recent = recentMoments.filter((m) => m !== focusItem);
    const item = (m, past) => `<button class="now-item${past ? ' past' : ''}" data-moment="${HD.esc(m.id)}" style="--c:${m.color}"><i class="now-ico">${HD.glyphSvg(m.icon, '#000', past ? 12 : 15)}</i><b>${HD.esc(m.title)}</b><span>${bp(m.short)}</span></button>`;
    const plural = (n) => `${n} KEY MOMENT${n > 1 ? 'S' : ''}`;
    let nowHtml = '';
    if (others.length) nowHtml = `<div class="win-head"><span class="win-kicker">RIGHT NOW</span><span class="d-date">${plural(others.length)}</span></div>${others.map((m) => item(m)).join('')}` + (recent.length ? `<div class="now-sub">RECENTLY</div>` : '');
    else if (recent.length) nowHtml = `<div class="win-head"><span class="win-kicker past">RECENTLY</span></div>`;
    if (nowHtml) nowHtml = `<section class="win now-win">${nowHtml}${recent.map((m) => item(m, true)).join('')}</section>`;
    const st = leftCol.scrollTop;
    leftCol.innerHTML = html;
    leftCol.scrollTop = st;
    // la place disponible dépend aussi de la fenêtre du haut : on recalcule si l'une ou l'autre change
    if (nowHtml + html !== renderLeft._now) { renderLeft._now = nowHtml + html; nowCol.innerHTML = nowHtml; fitNow(); }
  }

  // fenêtre planète : survol → aperçu ; sélection → reste affichée
  function selectPlanet(p) { selectedPlanet = p || null; map.select(selectedPlanet); renderRight(true); }
  function renderRight(force) {
    const p = hoverPlanet || selectedPlanet;
    const key = p ? p.i + ownerOf(p) + Math.floor(now / HD.DAY) + (p === selectedPlanet) + (update._ak || '') : '';
    if (!force && key === renderRight._k) return;
    renderRight._k = key;
    if (!p) { rightCol.innerHTML = ''; rightCol.classList.remove('pinned'); return; }
    const o = ownerOf(p), f = HD.FACTIONS[o] || HD.FACTIONS.Humans, pinned = p === selectedPlanet;
    // biome de l'époque (certaines planètes en ont changé) ; sa description est la même pour toutes les planètes du biome
    const biome = HD.planetBiome(p, now), desc = biome === p.b ? p.bd : (planets.find((q) => q.b === biome && q.bd) || {}).bd;
    rightCol.classList.toggle('pinned', pinned);
    const pc = camps.filter((c) => c[2] === p.i && c[0] <= now);
    const n = (k) => pc.filter((c) => c[3] === k).length, w = (k) => pc.filter((c) => c[3] === k && c[5] === 'W').length;
    const cur = pc.find((c) => now < c[1]);
    const mo = activeMOs.find((m) => m._targets.some((x) => findP(x) === p));
    const moms = activeMoments.filter((m) => (m.planets || []).some((x) => findP(x) === p));
    const gl = spec.gloom.get(p.i), vd = spec.voids.has(p.i), dss = spec.dss === p.i;
    const status = [
      mo ? `<div class="pstat" style="--c:${HD.moColor(mo)}">◆ MAJOR ORDER TARGET: ${HD.esc(mo.title)}</div>` : '',
      ...moms.map((m) => `<div class="pstat" style="--c:${m.color}">${HD.glyphSvg(m.icon, m.color, 12)} ${HD.esc(m.title)}</div>`),
      cur ? `<div class="pstat" style="--c:var(--yellow)">⚔ ${CAMP_LBL[cur[3]]}</div>` : '',
      gl ? `<div class="pstat" style="--c:#c98a3a">☁ ${GLOOM_LBL[gl]}</div>` : '',
      vd ? `<div class="pstat" style="--c:#8f6bff">◉ Engulfed by the Void</div>` : '',
      dss ? `<div class="pstat" style="--c:var(--yellow)">${HD.glyphSvg('station', '#ffe81f', 12)} Democracy Space Station in orbit</div>` : '',
    ].join('');
    const hist = events.filter((e) => (e.planets || []).some((x) => findP(x) === p) || (e.control || []).some((c) => findP(c.planet) === p))
      .concat(MOMENTS.filter((m) => (m.planets || []).some((x) => findP(x) === p))).sort((a, b) => a._t - b._t).reverse(); // le plus récent en haut
    rightCol.innerHTML = `<section class="win planet-win" style="--c:${f.color}">
      <div class="win-head"><span class="win-kicker">PLANETARY FILE #${p.i}</span>${pinned ? '<button class="win-x" data-close="planet" title="Close">×</button>' : '<span class="d-date">PREVIEW</span>'}</div>
      <img class="biome-art" alt="" src="${HD.planetArtSrc(p, now)}">
      <h2>${HD.esc(p.n)}</h2>
      <div class="sub">${HD.esc(p.s).toUpperCase()} SECTOR</div>
      <div class="owner-pill" style="color:${f.color}"><i style="background:${f.color}"></i>${f.label}</div>
      ${status}
      <dl class="kv">
        <dt>Biome</dt><dd>${HD.esc(biome || 'Unknown')}</dd>
        <dt>Hazards</dt><dd>${p.h && p.h.length ? p.h.map(HD.esc).join(', ') : 'None known'}</dd>
        ${HIST ? `<dt>Battles</dt><dd>${pc.length ? `${n('L')} offensive(s) (${w('L')} won) · ${n('D')} defense(s) (${w('D')} held) · ${n('V')} invasion(s) (${w('V')} repelled)` : 'None as of this date'}</dd>` : ''}
        ${pinned ? `<dt>Supply lines</dt><dd>${(p.w || []).map((i) => byIdx.get(i)).filter(Boolean).map((q) => `<button class="chip" data-planet="${HD.esc(q.n)}">${HD.esc(q.n)}</button>`).join(' ') || '—'}</dd>` : ''}
      </dl>
      ${desc ? `<p class="biome-desc">${HD.esc(desc)}</p>` : ''}
      ${hist.length ? `<div class="panel-title">History (${hist.length})</div>${hist.map((e) => `<div class="hist-item${e._t > now ? ' future' : ''}" data-jump="${HD.esc(e.id)}"><span class="d-date">${HD.fmtShort(e._t)}</span><span>${HD.esc(e.title)}</span></div>`).join('')}` : ''}
      ${pinned ? '' : '<div class="hint-sm">CLICK TO PIN THIS FILE</div>'}
    </section>`;
  }

  // archives : toutes les transmissions + moments clés
  function toggleArchive(show) {
    const on = show != null ? show : archWin.hidden;
    archWin.hidden = !on;
    $('#archBtn').classList.toggle('on', on);
    if (on) renderArchive(true);
  }
  function renderArchive(focusInput) {
    const q = (window._archQ || '').toLowerCase();
    const all = events.concat(MOMENTS).sort((a, b) => a._t - b._t);
    const list = all.filter((e) => !q || (e.title + ' ' + (e.short || '') + ' ' + (e.text || '') + ' ' + ((e.mo && e.mo.objective + ' ' + e.mo.outcome) || '') + ' ' + (e.planets || []).join(' ')).toLowerCase().includes(q));
    archWin.innerHTML = `<div class="win-head"><span class="win-kicker">FULL ARCHIVES (${list.length})</span><button class="win-x" data-close="archive" title="Close">×</button></div>
      <input id="archQ" placeholder="SEARCH…" value="${HD.esc(window._archQ || '')}">
      <div class="arch-list">${list.map((e) => {
        const isM = e.kind === 'moment', c = isM ? e.color : e.cat === 'mo' ? HD.moColor(e) : HD.CATS[e.cat].color;
        return `<div class="hist-item${e._t > now ? ' future' : ''}" data-jump="${HD.esc(e.id)}"><span class="d-date">${HD.fmtShort(e._t)}</span><span><span class="tag" style="--c:${c};margin-right:6px">${isM ? 'Key moment' : HD.CATS[e.cat].label}</span>${HD.esc(e.title)}</span></div>`;
      }).join('')}</div>`;
    const inp = $('#archQ');
    inp.oninput = () => { window._archQ = inp.value; const pos = inp.selectionStart; renderArchive(); const nn = $('#archQ'); nn.focus(); nn.setSelectionRange(pos, pos); };
    if (focusInput) inp.focus();
  }

  const itemById = (id) => evById.get(id) || MOMENTS.find((m) => m.id === id);
  document.addEventListener('click', (e) => {
    const inWin = e.target.closest('.win, .win-col'); if (!inWin) return;
    const x = e.target.closest('[data-close]');
    if (x) { const w = x.dataset.close; if (w === 'focus') setFocus(null); else if (w === 'planet') selectPlanet(null); else toggleArchive(false); return; }
    const c = e.target.closest('[data-planet]');
    if (c) { const p = findP(c.dataset.planet); if (p) { selectPlanet(p); map.focus([p.n], 0.5); } return; }
    const mm = e.target.closest('[data-moment]');
    if (mm) { setFocus(MOMENTS.find((m) => m.id === mm.dataset.moment)); return; }
    const j = e.target.closest('[data-jump]');
    if (j) { const it = itemById(j.dataset.jump); if (it) { jumpTo(it); if (inWin === archWin) toggleArchive(false); } return; }
    const mw = e.target.closest('.mo-win[data-item]');
    if (mw && !e.target.closest('summary, a, button')) {
      const [kind, id] = [mw.dataset.item.slice(0, mw.dataset.item.indexOf(':')), mw.dataset.item.slice(mw.dataset.item.indexOf(':') + 1)];
      const it = kind === 'mom' ? MOMENTS.find((m) => m.id === id) : evById.get(id);
      const names = it ? (kind === 'mo' ? it._targets.concat(it.planets || []) : it.planets || []).filter(findP) : [];
      if (names.length) map.focus(names, 0.55);
    }
  });

  /* ---------- Boucle de mise à jour ---------- */
  let lastDay = -1, hashTimer = 0;
  function update(force) {
    const day = Math.floor(now / HD.DAY);
    if (day !== lastDay || force) {
      lastDay = day;
      $('#dIG').innerHTML = `${HD.fmtIG(now)} ${yr(now)}`;
      timeline.markPast(now);
    }
    frontTicks = [];
    if (advanceOwners(now) || force) map.setOwners(ownState);
    // sons uniquement en lecture ou en avançant pas à pas (pas lors d'un saut dans la frise)
    const dtSim = now - (update._prevNow ?? now); update._prevNow = now;
    const soundOK = dtSim > 0 && (playing || dtSim <= 2 * HD.DAY);
    if (frontTicks.length && soundOK) HD.Sound.ticks(frontTicks);
    map.setSimTime(now);
    const hour = Math.floor(now / 3600000);
    if (hour === update._hour && !force) return finishUpdate();
    update._hour = hour;
    const hid = new Set(addedAt.filter(([, t]) => t > now).map(([i]) => i));
    const hk = [...hid].join(','); if (hk !== update._hk) { update._hk = hk; map.setHidden(hid); }
    spec = specialsAt(now);
    // durée réelle (en secondes) pendant laquelle la DSS va rester sur sa planète, à la vitesse de lecture actuelle
    spec.dssStayReal = playing ? spec.dssStay / HD.DAY / speedOf() : Infinity;
    map.setSpecial(spec);
    // souffle discret quand la DSS change de système
    if (soundOK && update._dss != null && spec.dss != null && spec.dss !== update._dss) {
      const a = planets.find((p) => p.i === update._dss), b = planets.find((p) => p.i === spec.dss);
      if (a && b) HD.Sound.dss(a.x, a.y, b.x, b.y, spec.dssStayReal);
    }
    update._dss = spec.dss;
    currentCamps = camps.filter((c) => c[0] <= now && now < c[1]);
    map.setFronts(currentCamps, ownVersion);
    if (currentCamps.length !== update._cc) { update._cc = currentCamps.length; $('#frontCount').textContent = currentCamps.length; }
    // la fiche détaillée se ferme d'elle-même quand on s'éloigne nettement de son époque
    if (focusItem && (now < focusItem._t - 2 * HD.DAY || now > (focusItem._end || focusItem._t) + 10 * HD.DAY)) { focusItem = null; force = true; }
    // Major Orders et moments clés actifs
    activeMOs = now >= LAUNCH ? MOS.filter((m) => m._t <= now && now <= m._end) : [];
    activeMoments = MOMENTS.filter((m) => m._t <= now && now <= m._end);
    recentMoments = MOMENTS.filter((m) => m._end < now && now <= m._end + RECENT_DAYS * HD.DAY).sort((a, b) => b._end - a._end);
    // petits jingles : début / fin de Major Order, moment clé (seulement en avançant normalement)
    if (soundOK && update._prevA) {
      const centre = (names) => { const ps = (names || []).map(findP).filter(Boolean); return ps.length ? [ps.reduce((a, p) => a + p.x, 0) / ps.length, ps.reduce((a, p) => a + p.y, 0) / ps.length] : [0, 0]; };
      const newMom = activeMoments.find((m) => !update._prevA.has(m) && now - m._t < 2 * HD.DAY);
      const newMO = activeMOs.find((m) => !update._prevA.has(m) && now - m._t < 2 * HD.DAY);
      // s'ils tombent ensemble, seule l'alerte du moment clé sonne, sans retard ni superposition
      if (newMom) HD.Sound.moment(...centre(newMom.planets)); else if (newMO) HD.Sound.moStart(...centre(newMO._targets));
      [...update._prevA].filter((m) => m.cat === 'mo' && !activeMOs.includes(m) && now > m._end).slice(0, 1).forEach((m) => HD.Sound.moEnd(!(m.mo && m.mo.result === 'failure'), ...centre(m._targets)));
    }
    update._prevA = new Set(activeMOs.concat(activeMoments));
    const ak = activeMOs.concat(activeMoments).map((e) => e.id).join('|') + '/' + recentMoments.map((e) => e.id).join('|') + (now < LAUNCH);
    if (ak !== update._ak || force) {
      update._ak = ak;
      map.setMOs(activeMOs.map((m) => ({ color: HD.moColor(m), planets: m._targets })));
      map.setMoments(activeMoments);
      const arrows = [];
      activeMOs.forEach((m) => (m.arrows || []).forEach((a) => arrows.push({ from: a.from, to: a.to, color: a.type === 'attack' ? (HD.FACTIONS[m.faction] || {}).color || '#ff4a3d' : '#ffe81f' })));
      map.setArrows(arrows);
      timeline.setActiveIds(new Set(activeMOs.concat(activeMoments).map((e) => e.id)));
      renderLeft();
    }
    finishUpdate();
  }
  function finishUpdate() {
    renderRight();
    clearTimeout(hashTimer);
    if (!playing) hashTimer = setTimeout(() => { try { history.replaceState(null, '', '#' + new Date(now).toISOString().slice(0, 10)); } catch (e) {} }, 400);
  }

  // démarrage : date depuis l'URL (#2024-04-01) sinon début de la timeline
  const h = location.hash.slice(1);
  const t0 = /^\d{4}-\d{2}-\d{2}$/.test(h) ? HD.parse(h) : START;
  window.__setT = (t) => timeline.setTime(t); window.__map = map; // hooks de test
  timeline.setTime(t0);
  window.addEventListener('hashchange', () => {
    const hh = location.hash.slice(1);
    if (/^\d{4}-\d{2}-\d{2}$/.test(hh)) { setPlaying(false); timeline.setTime(HD.parse(hh) + 1); }
  });
  update(true);
})();
