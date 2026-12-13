/* Carte galactique interactive — secteurs officiels en anneaux (data/sectors.js), partagés entre leurs planètes, planètes illustrées */
(function () {
  const HD = window.HD;
  const GAL_R = 1.0;
  const DETAIL_AT = 0.55;

  const sy = (y) => -y; // nord en haut

  /* ---------- géométrie des secteurs (data/sectors.js) ----------
     Repère écran (y vers le bas) ; les angles partent du nord, dans le sens horaire. */
  const SECTORS = (function () {
    const G = window.HD_SECTORS, R0 = G.centerRadius, TAU = Math.PI * 2, SLOTS = 24, STEPS = 8;
    const rows = G.rings.map((row) => row.flatMap(([s, n]) => Array(n).fill(s))), N = rows.length;
    const rad = (k) => R0 + ((GAL_R - R0) * k) / N, ang = (j) => (j / SLOTS) * TAU;
    const pt = (r, a) => [Math.sin(a) * r, -Math.cos(a) * r];
    const at = (x, y) => {
      const r = Math.hypot(x, y); if (r > GAL_R) return null; if (r < R0) return G.center;
      const a = (Math.atan2(x, -y) + TAU) % TAU;
      return rows[Math.min(N - 1, Math.floor(((r - R0) / (GAL_R - R0)) * N))][Math.floor((a / TAU) * SLOTS) % SLOTS];
    };
    // chaque secteur = une liste de morceaux d'anneau (polygones)
    const pieces = {}, walls = []; // murs : [secteur d'un côté, de l'autre, tracé]
    const wall = (a, b, draw) => { if (a !== b) walls.push([a, b, draw]); };
    pieces[G.center] = [Array.from({ length: SLOTS * STEPS }, (_, q) => pt(R0, (q / (SLOTS * STEPS)) * TAU))];
    rows.forEach((row, k) => row.forEach((s, j) => {
      const r0 = rad(k), r1 = rad(k + 1), poly = [];
      for (let q = 0; q <= STEPS; q++) poly.push(pt(r1, ang(j + q / STEPS)));
      for (let q = STEPS; q >= 0; q--) poly.push(pt(r0, ang(j + q / STEPS)));
      (pieces[s] = pieces[s] || []).push(poly);
      wall(s, k ? rows[k - 1][j] : G.center, (p) => { p.moveTo(...pt(r0, ang(j))); p.arc(0, 0, r0, ang(j) - TAU / 4, ang(j + 1) - TAU / 4); });
      wall(s, row[(j + 1) % SLOTS], (p) => { p.moveTo(...pt(r0, ang(j + 1))); p.lineTo(...pt(r1, ang(j + 1))); });
      if (k === N - 1) wall(s, null, (p) => { p.moveTo(...pt(r1, ang(j))); p.arc(0, 0, r1, ang(j) - TAU / 4, ang(j + 1) - TAU / 4); });
    }));
    const border = new Path2D(); walls.forEach(([, , draw]) => draw(border));
    const shapes = {}, outlines = {};
    return {
      pieces, border, at,
      shape: (s) => shapes[s] || (shapes[s] = polysPath(pieces[s] || [])),
      outline: (s) => { if (!outlines[s]) { const p = (outlines[s] = new Path2D()); walls.forEach(([a, b, draw]) => { if (a === s || b === s) draw(p); }); } return outlines[s]; },
    };
  })();
  // garde la partie du polygone plus proche de A que de B (Sutherland–Hodgman avec la médiatrice)
  function clipCloser(poly, A, B) {
    const nx = B[0] - A[0], ny = B[1] - A[1], c = (nx * (A[0] + B[0]) + ny * (A[1] + B[1])) / 2;
    const f = (p) => p[0] * nx + p[1] * ny - c, out = [];
    for (let i = 0; i < poly.length; i++) {
      const p = poly[i], q = poly[(i + 1) % poly.length], a = f(p), b = f(q);
      if (a <= 0) out.push(p);
      if ((a <= 0) !== (b <= 0)) { const t = a / (a - b); out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); }
    }
    return out;
  }

  /* ---------- apparence des planètes (data/planet-art.js, images du Helldivers Wiki) ---------- */
  const lastAt = (L, t) => { let v = L[0][1]; for (const [m, x] of L) { if (m * 60000 > t) break; v = x; } return v; };
  HD.planetArt = (p, t) => { const L = (window.HD_PLANET_ART || {})[p.n]; return L ? lastAt(L, t) : null; };
  HD.planetArtSrc = (p, t) => { const k = HD.planetArt(p, t); return k ? `img/planets/${k}.webp` : ''; };
  HD.planetBiome = (p, t) => { const L = (window.HD_PLANET_BIOMES || {})[p.n]; return L ? lastAt(L, t) : p.b; };
  // chaque image est gardée en deux tailles : réduire une grande image à 18 px à chaque trame la ferait scintiller
  const ART = {};
  HD.loadPlanetArt = function () {
    const keys = new Set(Object.values(window.HD_PLANET_ART || {}).flatMap((L) => L.map((x) => x[1])));
    return Promise.all([...keys].map((k) => new Promise((res) => {
      const img = new Image();
      img.onload = () => {
        const small = document.createElement('canvas'); small.width = small.height = 48;
        const g = small.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, 48, 48);
        ART[k] = { big: img, small }; res();
      };
      img.onerror = () => res(); // image absente : la planète reste un simple point de couleur
      img.src = `img/planets/${k}.webp`;
    })));
  };

  /* ===================================================================
     Rendu CANVAS de la carte : tout est redessiné par nos soins en quelques ms
     (territoires, bordures, routes, fronts, planètes, noms). Le SVG #mapfx ne garde
     que les quelques marqueurs d'événements animés.
     =================================================================== */
  const OWNER_FILL = {
    Humans: 'rgba(79,185,227,0.075)', Terminids: 'rgba(255,176,0,0.26)', Automaton: 'rgba(255,74,61,0.26)',
    Illuminate: 'rgba(168,115,255,0.28)', Destroyed: 'rgba(0,0,0,0.7)',
  };
  const FONT = '"Barlow Condensed", "Arial Narrow", sans-serif';
  function polysPath(list) {
    const p = new Path2D();
    list.forEach((poly) => { if (!poly.length) return; p.moveTo(poly[0][0], poly[0][1]); for (let i = 1; i < poly.length; i++) p.lineTo(poly[i][0], poly[i][1]); p.closePath(); });
    return p;
  }

  const SINGULARITIES = new Set(['Meridia', 'Penta']); // trous noirs animés (disque d'accrétion)

  /* Fond étoilé : deux plans de profondeur dessinés sur leur propre canvas.
     e : sensibilité au zoom (0 = immobile, 1 = colle à la carte) · pan : sensibilité au déplacement · par : à la souris */
  const STAR_LAYERS = [
    { e: 0.45, pan: 0.3, par: 0.3, n: 38, r: 0.65, a: 0.5 },
    { e: 0.8, pan: 0.6, par: 0.6, n: 30, r: 0.9, a: 0.7 },
  ];
  const PAR_X = 50, PAR_Y = 30; // amplitude de la parallaxe (px) ; la carte déborde d'autant de l'écran (marges négatives dans le CSS)
  const STAR_TILE = 700; // côté (px) du motif d'étoiles répété
  const srnd = (n) => { const s = Math.sin(n * 12.9898 + 4.1414) * 43758.5453; return s - Math.floor(s); };
  STAR_LAYERS.forEach((L, i) => {
    L.stars = Array.from({ length: L.n }, (_, q) => { const b = i * 1000 + q * 4; return [srnd(b), srnd(b + 1), 0.5 + 0.5 * srnd(b + 2), 0.75 + 0.5 * srnd(b + 3)]; });
  });

  class GalaxyMap {
    constructor(canvas, planets, opts) {
      this.cv = canvas;
      this.ctx = canvas.getContext('2d');
      this.stage = canvas.parentElement;
      this.stars = this.stage.parentElement.querySelector('.starfield');
      this.planets = planets;
      this.byName = new Map(planets.map((p) => [p.n.toLowerCase(), p]));
      this.byIndex = new Map(planets.map((p) => [p.i, p]));
      planets.forEach((p, k) => (p._k = k));
      this.opts = opts || {};
      this.view = { x: -1.06, y: -1.06, w: 2.12, h: 2.12 };
      this.own = planets.map((p) => p.io);
      this.selected = null;
      this.hot = new Set();
      this.hidden = new Set();
      this.fronts = [];
      this.showFronts = true;
      // couches animées
      this.mos = []; this.moments = []; this.arrows = [];
      this.gloom = new Map(); this.voids = new Set(); this.dss = null;
      this.floating = new Map(); // k → {x, y, trail} : planètes en mouvement (Meridia)
      this.simT = 0; this.art = []; this._capRects = [];
      this.computeGeometry();
      this.bindPanZoom();
      this.setOwners(this.own.slice(), true);
      this.applyView();
      if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => this.invalidate());
    }

    find(name) { return name ? this.byName.get(String(name).toLowerCase()) : null; }
    ownerOf(p) { return this.own[p._k]; }
    invalidate() { this.dirty = true; this.kick(); }

    /* --- territoires : chaque secteur est partagé entre ses planètes, chaque point revenant à la plus proche --- */
    computeGeometry() {
      const P = this.planets, pts = P.map((p, k) => { const f = this.floating.get(k); return f ? [f.x, sy(f.y)] : [p.x, sy(p.y)]; });
      this.pts = pts;
      this._moDirty = true; this._gloomDirty = true;
      this.sectors = {}; // secteur → planètes présentes
      P.forEach((p, k) => { if (!p.s || this.hidden.has(p.i) || p.special || this.floating.has(k)) return; (this.sectors[p.s] = this.sectors[p.s] || []).push(k); });
      this.cells = P.map(() => []); // planète → liste de polygones
      Object.entries(this.sectors).forEach(([s, ks]) => ks.forEach((k) => (SECTORS.pieces[s] || []).forEach((piece) => {
        let poly = piece;
        for (const j of ks) { if (j !== k && poly.length) poly = clipCloser(poly, pts[k], pts[j]); }
        if (poly.length > 2) this.cells[k].push(poly);
      })));
      // arêtes des territoires : [planète, planète d'en face (-1 : aucune), x1, y1, x2, y2]
      const EPS = 0.0015, edges = (this.edges = []);
      this.cells.forEach((polys, k) => polys.forEach((poly) => {
        for (let e = 0; e < poly.length; e++) {
          const a = poly[e], b = poly[(e + 1) % poly.length], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
          if (len < 1e-5) continue;
          const nx = ((b[1] - a[1]) / len) * EPS, ny = (-(b[0] - a[0]) / len) * EPS;
          const on = (t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
          const face = (t) => { // -2 : pas une vraie frontière de k
            const [x, y] = on(t);
            if (this.locate(x - nx, y - ny) !== k) return -2;
            const j = this.locate(x + nx, y + ny); return j === k ? -2 : j;
          };
          // en face, la planète peut changer en cours de route : on coupe l'arête exactement là
          const n = Math.max(1, Math.ceil(len / 0.03)), tiny = Math.min(0.2, 1e-4 / len);
          for (let q = 0; q < n; q++) {
            let t0 = q / n; const t1 = (q + 1) / n, f1 = face(t1 - tiny / n); let f0 = face(t0 + tiny / n);
            if (f0 !== f1) {
              let lo = t0, hi = t1;
              for (let it = 0; it < 14; it++) { const m = (lo + hi) / 2; if (face(m) === f0) lo = m; else hi = m; }
              if (f0 !== -2) edges.push([k, f0, ...on(t0), ...on(hi)]);
              t0 = hi; f0 = f1;
            }
            if (f0 !== -2) edges.push([k, f0, ...on(t0), ...on(t1)]);
          }
        }
      }));
      this.sectorLabels = Object.entries(this.sectors).map(([name, ks]) => {
        let cx = 0, cy = 0; ks.forEach((k) => { cx += pts[k][0]; cy += pts[k][1]; });
        return { name, x: cx / ks.length, y: cy / ks.length, text: name.toUpperCase() };
      });
      // routes de ravitaillement
      const sp = new Path2D(), seen = new Set();
      P.forEach((p) => (p.w || []).forEach((wi) => {
        const q = this.byIndex.get(wi); if (!q || this.hidden.has(p.i) || this.hidden.has(q.i)) return;
        const key = p.i < wi ? p.i + '-' + wi : wi + '-' + p.i; if (seen.has(key)) return; seen.add(key);
        sp.moveTo(p.x, sy(p.y)); sp.lineTo(q.x, sy(q.y));
      }));
      this.supply = sp;
      if (!this.neigh) {
        this.neigh = new Map(P.map((p) => [p.i, new Set(p.w || [])]));
        P.forEach((p) => (p.w || []).forEach((i) => this.neigh.get(i) && this.neigh.get(i).add(p.i)));
      }
      P.forEach((p) => (p._label = p.n.toUpperCase()));
    }
    // planète dont le territoire contient ce point (-1 : aucune)
    locate(x, y) {
      let best = -1, bd = Infinity;
      for (const k of this.sectors[SECTORS.at(x, y)] || []) { const dx = this.pts[k][0] - x, dy = this.pts[k][1] - y, d = dx * dx + dy * dy; if (d < bd) { bd = d; best = k; } }
      return best;
    }
    // ajoute au tracé les arêtes retenues, en enchaînant celles qui se suivent (pointillés continus)
    strokeEdges(path, keep) {
      let lx = NaN, ly = NaN;
      this.edges.forEach(([k, j, x1, y1, x2, y2]) => {
        if (!keep(k, j)) return;
        if (Math.abs(x1 - lx) + Math.abs(y1 - ly) > 1e-7) path.moveTo(x1, y1);
        path.lineTo(x2, y2); lx = x2; ly = y2;
      });
    }

    hoverSector(name, e) {
      if (this._hoverSector !== name) { this._hoverSector = name; this.invalidate(); }
      if (this.opts.onSectorHover) this.opts.onSectorHover(name, e);
    }

    /* --- état --- */
    setOwners(own, force) {
      let changed = !!force;
      for (let k = 0; k < own.length; k++) if (this.own[k] !== own[k]) { changed = true; break; }
      this.own = own.slice();
      if (!changed) return false;
      const lists = { Humans: [], Terminids: [], Automaton: [], Illuminate: [], Destroyed: [] };
      this.cells.forEach((polys, k) => { if (lists[this.own[k]]) lists[this.own[k]].push(...polys); });
      this.terr = Object.entries(lists).map(([o, l]) => [OWNER_FILL[o], polysPath(l)]);
      const fl = { Terminids: new Path2D(), Automaton: new Path2D(), Illuminate: new Path2D() };
      Object.keys(fl).forEach((o) => this.strokeEdges(fl[o], (k, j) => this.own[k] === o && (j === -1 || this.own[j] !== o)));
      this.frontLines = Object.entries(fl).map(([o, p]) => [HD.FACTIONS[o].color, p]);
      this._frontKey = null;
      this.invalidate();
      return true;
    }
    setHidden(set) { this.hidden = set; this.computeGeometry(); this.setOwners(this.own, true); }

    setFronts(camps, version) {
      const key = camps.map((c) => c[2] + c[3]).join(',') + '|' + version;
      if (key === this._frontKey) return;
      this._frontKey = key;
      this.fronts = [];
      camps.forEach((c) => {
        const tgt = this.byIndex.get(c[2]); if (!tgt || this.hidden.has(tgt.i)) return;
        const attacker = c[3] === 'L' ? 'Humans' : ({ T: 'Terminids', A: 'Automaton', I: 'Illuminate' }[c[4]] || null);
        const col = c[3] === 'L' ? '#ffe81f' : (HD.FACTIONS[attacker] || {}).color || '#fff';
        const srcs = [...(this.neigh.get(tgt.i) || [])].map((i) => this.byIndex.get(i)).filter((p) => p && !this.hidden.has(p.i) && this.ownerOf(p) === attacker).slice(0, 2);
        this.fronts.push({ p: tgt, col, srcs });
      });
      this.invalidate();
    }
    setFrontsVisible(v) { this.showFronts = v; this.invalidate(); }
    setArt() { this.invalidate(); }
    refreshArt() { this.invalidate(); }

    /* --- couches animées (canvas) --- */
    ks(names) { return (names || []).map((n) => this.find(n)).filter((p) => p && !this.hidden.has(p.i)).map((p) => p._k); }
    refreshHot() {
      this.hot = new Set();
      this.moColor = new Map();
      this.mos.forEach((m) => m.ks.forEach((k) => { this.hot.add(this.planets[k]); if (!this.moColor.has(k)) this.moColor.set(k, m.color); }));
      this.moments.forEach((m) => m.ks.forEach((k) => this.hot.add(this.planets[k])));
      this.arrows.forEach((a) => { this.hot.add(a.p); this.hot.add(a.q); });
    }
    // Major Orders actifs : [{color, planets:[noms]}]
    setMOs(list) { this.mos = list.map((m) => ({ ...m, ks: this.ks(m.planets) })); this._moDirty = true; this.refreshHot(); this.invalidate(); }
    // moments clés actifs (objets de data/moments.js)
    setMoments(list) { this.moments = list.map((m) => ({ m, ks: this.ks(m.planets) })); this.refreshHot(); this.invalidate(); }
    // flèches narratives : [{from, to, color}]
    setArrows(list) {
      this.arrows = list.map((a) => ({ p: this.find(a.from), q: this.find(a.to), color: a.color })).filter((a) => a.p && a.q);
      this.refreshHot(); this.invalidate();
    }
    setSimTime(t) { this.simT = t; this.planets.forEach((p, k) => { this.art[k] = HD.planetArt(p, t); }); }
    /* planète errante dont l'histoire est terminée (tous ses moments clés passés) : plus de nom affiché d'office */
    setStoryEnds(m) { this.storyEnd = m; }
    quiet(k) { const e = this.storyEnd && this.storyEnd.get(this.planets[k].n); return e != null && this.simT > e; }
    /* DSS : vrai déplacement physique. La station « poursuit » sa planète cible avec un ressort amorti :
       si la cible change en route, elle vire en douceur vers la nouvelle au lieu de se téléporter. */
    stepDss(T) {
      const last = this._dssT || T; this._dssT = T;
      if (this.dss == null) { this.dssP = null; return; }
      const [tx, ty] = this.pts[this.dss];
      if (!this.dssP) { this.dssP = [tx, ty]; this.dssV = [0, 0]; this.dssTrail = []; }
      // pulsation du ressort : ~0,6 s pour rejoindre la cible ; si la station ne reste que très peu de temps
      // (réel) sur chaque planète, on accélère pour qu'elle arrive avant de repartir au lieu de « convulser »
      const W = Math.min(60, Math.max(7.5, 5 / Math.max(0.01, this.dssStayReal || Infinity)));
      const P = this.dssP, V = this.dssV;
      let dt = Math.min(0.1, (T - last) / 1000);
      while (dt > 0) { const h = Math.min(dt, 1 / 120, 0.25 / W); dt -= h;
        for (let j = 0; j < 2; j++) { const a = W * W * ([tx, ty][j] - P[j]) - 2 * W * V[j]; V[j] += a * h; P[j] += V[j] * h; } }
      const tr = this.dssTrail; tr.push([P[0], P[1], T]);
      while (tr.length && T - tr[0][2] > 450) tr.shift();
    }
    /* état spécial issu des archives : gloom Map(index→niveau), voids Set(index), dss index|null,
       floating Map(index→{x, y, trail}) */
    setSpecial(s) {
      const toK = (i) => { const p = this.byIndex.get(i); return p ? p._k : -1; };
      this.gloom = new Map(); s.gloom.forEach((lvl, i) => { const k = toK(i); if (k >= 0 && lvl) this.gloom.set(k, lvl); });
      const gk = [...this.gloom].join(';'); if (gk !== this._gloomKey) { this._gloomKey = gk; this._gloomDirty = true; }
      this.voids = new Set(); s.voids.forEach((i) => { const k = toK(i); if (k >= 0) this.voids.add(k); });
      const nd = s.dss != null && toK(s.dss) >= 0 ? toK(s.dss) : null;
      if (nd !== this.dss) {
        // en lecture : la station vole vers sa nouvelle cible ; lors d'un saut dans la frise : placement direct
        const smooth = this.dss != null && nd != null && Math.abs(this.simT - (this._dssSimT ?? -1e15)) < 5 * 864e5;
        if (smooth && this.dssP) this.dssDepart = { x: this.dssP[0], y: this.dssP[1], t0: performance.now() };
        else { this.dssP = null; this.dssDepart = null; }
        this.dss = nd;
      }
      this._dssSimT = this.simT; this.dssStayReal = s.dssStayReal ?? Infinity;
      const fl = new Map(); s.floating.forEach((v, i) => { const k = toK(i); if (k >= 0) fl.set(k, v); });
      const sameSet = fl.size === this.floating.size && [...fl.keys()].every((k) => this.floating.has(k));
      this.floating = fl;
      if (!sameSet) { this.computeGeometry(); this.setOwners(this.own, true); this.refreshHot(); }
      else fl.forEach((v, k) => { this.pts[k] = [v.x, sy(v.y)]; });
      this.invalidate();
    }
    // zones du Gloom : cellules par niveau + lisière extérieure
    buildGloom() {
      this._gloomDirty = false;
      this.gloomPaths = [null, new Path2D(), new Path2D(), new Path2D(), new Path2D()];
      this.gloomAll = new Path2D(); this.gloomEdge = new Path2D();
      const add = (p, c) => { p.moveTo(c[0][0], c[0][1]); for (let i = 1; i < c.length; i++) p.lineTo(c[i][0], c[i][1]); p.closePath(); };
      this.gloom.forEach((lvl, k) => {
        const c = this.cells[k]; if (!c || !c.length || this.hidden.has(this.planets[k].i)) return;
        c.forEach((poly) => { add(this.gloomPaths[lvl], poly); add(this.gloomAll, poly); });
      });
      this.strokeEdges(this.gloomEdge, (k, j) => this.gloom.get(k) && (j === -1 || !this.gloom.get(j)));
    }
    animating() { return this.mos.length || this.moments.length || this.arrows.length || this.gloom.size || this.voids.size || this.dss != null || this.floating.size; }
    // position écran d'une planète (pour les effets)
    screenOf(k) {
      const S = this._S, v = this.view, kk = S / v.w;
      return [(this._W - S) / 2 + (this.pts[k][0] - v.x) * kk, (this._H - S) / 2 + (this.pts[k][1] - v.y) * kk];
    }

    select(p) { this.selected = p || null; this.invalidate(); }

    /* --- vue --- */
    measure() {
      this._W = this.stage.clientWidth; this._H = this.stage.clientHeight; this._S = Math.min(this._W - 2 * PAR_X, this._H - 2 * PAR_Y) || 800;
      this.dpr = Math.min(2, window.devicePixelRatio || 1);
      this.cv.width = Math.round(this._W * this.dpr); this.cv.height = Math.round(this._H * this.dpr);
      this._vb = null; this.dirty = true;
      if (this.stars) { this.stars.width = this.cv.width; this.stars.height = this.cv.height; this._starKey = null; }
    }
    /* Zoom sans fin : chaque plan superpose deux tailles du même motif en fondu, donc la densité reste constante
       alors que les étoiles s'écartent (zoom avant) ou se resserrent (zoom arrière). */
    drawStars() {
      const v = this.view, P = this.par; if (!this.stars) return;
      const key = this._vb + '|' + P.x.toFixed(2) + '|' + P.y.toFixed(2);
      if (key === this._starKey) return;
      this._starKey = key;
      const ctx = this.stars.getContext('2d'), W = this._W, H = this._H, TAU = Math.PI * 2;
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); ctx.clearRect(0, 0, W, H); ctx.fillStyle = '#fff';
      const camX = v.x + v.w / 2, camY = v.y + v.w / 2, z = Math.log2(2.12 / v.w);
      const near = Math.max(0, Math.min(1, z / 1.5)); // zoomé, les territoires voilent le fond : étoiles plus vives pour rester visibles
      STAR_LAYERS.forEach((L) => {
        const l = z * L.e, j0 = Math.floor(l), K = (this._S / 2.12) * L.pan * Math.pow(2, l);
        const cx = W / 2 + P.x * L.par - camX * K, cy = H / 2 + P.y * L.par - camY * K;
        for (let j = j0; j <= j0 + 1; j++) {
          const x = l - j, wgt = Math.cos((x * Math.PI) / 2); if (wgt < 0.02) continue;
          const size = STAR_TILE * Math.pow(2, x), rad = L.r * (1 + 0.35 * x) * (1 + 0.3 * near);
          const jx = srnd(j * 7 + 500), jy = srnd(j * 7 + 503); // motif décalé à chaque taille
          L.stars.forEach(([sx0, sy0, al, rr]) => {
            const fx = cx + (sx0 + jx) * size, fy = cy + (sy0 + jy) * size, r = rad * rr;
            ctx.globalAlpha = Math.min(1, L.a * al * wgt * (1 + 1.6 * near));
            for (let px = fx - Math.floor((fx + 2) / size) * size; px < W + 2; px += size)
              for (let py = fy - Math.floor((fy + 2) / size) * size; py < H + 2; py += size) { ctx.beginPath(); ctx.arc(px, py, r, 0, TAU); ctx.fill(); }
          });
        }
      });
      ctx.globalAlpha = 1;
    }
    pxPerUnit() { return this._S / this.view.w; }
    applyView() {
      const v = this.view;
      const vb = `${v.x.toFixed(5)} ${v.y.toFixed(5)} ${v.w.toFixed(5)} ${v.h.toFixed(5)}`;
      if (vb === this._vb) return;
      this._vb = vb;
      const s = v.w / 2.12;
      const grow = Math.min(6, Math.max(1, Math.pow(1 / s, 0.72)));
      this._grow = grow; this._s = s;
      this._detail = s < DETAIL_AT; this._near = s < 0.3; this._far = s > 0.8;
      this.dirty = true;
    }

    /* --- dessin --- */
    draw() {
      this.dirty = false;
      const T = performance.now();
      const ctx = this.ctx, dpr = this.dpr, W = this._W, H = this._H, S = this._S, v = this.view;
      const k = S / v.w, u = 1 / k, grow = this._grow || 1;
      const ox = (W - S) / 2 - v.x * k, oy = (H - S) / 2 - v.y * k;
      const X = (x) => ox + x * k, Y = (y) => oy + y * k;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, this.cv.width, this.cv.height);
      ctx.setTransform(dpr * k, 0, 0, dpr * k, dpr * ox, dpr * oy);
      // halo galactique
      if (!this._glow) {
        const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1.15);
        g.addColorStop(0, 'rgba(29,67,97,.6)'); g.addColorStop(0.4, 'rgba(15,34,51,.35)'); g.addColorStop(1, 'rgba(5,7,10,0)');
        this._glow = g;
        const s2 = ctx.createRadialGradient(0, 0, 0, 0, 0, 0.07);
        s2.addColorStop(0, 'rgba(155,227,255,1)'); s2.addColorStop(0.4, 'rgba(79,185,227,.55)'); s2.addColorStop(1, 'rgba(79,185,227,0)');
        this._seGlow = s2;
      }
      ctx.fillStyle = this._glow; ctx.beginPath(); ctx.arc(0, 0, 1.15, 0, 7); ctx.fill();
      // territoires
      this.terr.forEach(([fill, path]) => { ctx.fillStyle = fill; ctx.fill(path); });
      // Major Orders : cellules ciblées, pulsation douce
      if (this.mos.length) {
        if (this._moDirty) { this.mos.forEach((m) => {
          const ks = new Set(m.ks);
          m.path = polysPath(m.ks.flatMap((kk) => this.cells[kk]));
          m.line = new Path2D(); this.strokeEdges(m.line, (kk) => ks.has(kk));
        }); this._moDirty = false; }
        const pul = 0.5 + 0.5 * Math.sin(T / 450);
        ctx.lineJoin = 'round';
        this.mos.forEach((m) => {
          ctx.globalAlpha = 0.12 + 0.12 * pul; ctx.fillStyle = m.color; ctx.fill(m.path);
          ctx.globalAlpha = 0.9; ctx.lineWidth = 1.8 * u; ctx.strokeStyle = m.color; ctx.stroke(m.line);
        });
        ctx.globalAlpha = 1;
      }
      // bordures de secteurs
      ctx.lineJoin = 'round'; ctx.lineCap = 'round';
      ctx.lineWidth = u; ctx.strokeStyle = 'rgba(150,195,225,0.4)'; ctx.stroke(SECTORS.border);
      // bord de galaxie
      ctx.lineWidth = 1.5 * u; ctx.strokeStyle = 'rgba(79,185,227,0.28)'; ctx.beginPath(); ctx.arc(0, 0, GAL_R, 0, 7); ctx.stroke();
      // lignes de front entre propriétaires
      ctx.lineWidth = 1.6 * u; ctx.globalAlpha = 0.85;
      this.frontLines.forEach(([col, path]) => { ctx.strokeStyle = col; ctx.stroke(path); });
      ctx.globalAlpha = 1;
      // routes de ravitaillement
      ctx.lineWidth = u; ctx.strokeStyle = this._detail ? 'rgba(170,200,220,0.3)' : 'rgba(170,200,220,0.16)';
      if (this._detail) ctx.setLineDash([3 * u, 3 * u]);
      ctx.stroke(this.supply); ctx.setLineDash([]);
      // le Gloom : nuage de spores, plus dense selon le niveau
      const SP = HD.FXSPRITES || {};
      // appliqué aux cellules des planètes touchées : un effet de zone, pas un simple rond
      if (this.gloom.size && SP.gloom) {
        if (this._gloomDirty) this.buildGloom();
        const GA = [0, 0.28, 0.42, 0.56, 0.68];
        this.gloomPaths.forEach((path, lvl) => { if (path) { ctx.fillStyle = `rgba(34,27,14,${GA[lvl]})`; ctx.fill(path); } });
        // texture de spores animée, découpée à la forme de la zone
        ctx.save(); ctx.clip(this.gloomAll);
        this.gloom.forEach((lvl, kk) => {
          if (this.hidden.has(this.planets[kk].i)) return;
          const [x, y] = this.pts[kk], r = 0.17 * (1 + 0.05 * Math.sin(T / 1500 + kk));
          ctx.save(); ctx.translate(x, y); ctx.rotate(T * 0.00003 + kk); ctx.globalAlpha = 0.3 + lvl * 0.12;
          ctx.drawImage(SP.gloom, -r, -r, 2 * r, 2 * r); ctx.restore();
        });
        ctx.restore(); ctx.globalAlpha = 1;
        // lisière du nuage
        ctx.setLineDash([4 * u, 3 * u]); ctx.lineDashOffset = -(T / 300) * u;
        ctx.lineWidth = 1.8 * u; ctx.strokeStyle = 'rgba(214,150,60,.85)'; ctx.stroke(this.gloomEdge);
        ctx.setLineDash([]); ctx.lineDashOffset = 0;
      }
      // le Void : ténèbres illuminate
      if (this.voids.size && SP.void) {
        this.voids.forEach((kk) => {
          if (this.hidden.has(this.planets[kk].i)) return;
          const [x, y] = this.pts[kk], r = 0.075;
          ctx.save(); ctx.translate(x, y); ctx.rotate(-T * 0.0002 + kk); ctx.drawImage(SP.void, -r, -r, 2 * r, 2 * r); ctx.restore();
        });
      }
      // secteur survolé
      if (this._hoverSector && this.sectors[this._hoverSector]) {
        const sp = SECTORS.shape(this._hoverSector), line = SECTORS.outline(this._hoverSector);
        ctx.fillStyle = 'rgba(255,232,31,0.08)'; ctx.fill(sp);
        ctx.lineWidth = 1.6 * u; ctx.strokeStyle = 'rgba(255,232,31,0.8)'; ctx.stroke(line);
      }
      // lueur de Super Earth
      ctx.fillStyle = this._seGlow; ctx.beginPath(); ctx.arc(0, 0, 0.07, 0, 7); ctx.fill();

      // ---- passage en coordonnées écran (tailles constantes en pixels) ----
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const M = 80, inView = (sx, sy2) => sx > -M && sx < W + M && sy2 > -M && sy2 < H + M;
      const SX = (kk) => [X(this.pts[kk][0]), Y(this.pts[kk][1])];
      const detail = this._detail;
      const rDot = 5.5 * grow, rImg = 7.4 * grow, rRing = 8.4 * grow;
      // noms de secteurs SOUS les planètes (sauf le secteur en surbrillance, dessiné plus haut)
      const sectorText = (l, color) => {
        ctx.font = `700 13px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        if ('letterSpacing' in ctx) ctx.letterSpacing = '3px';
        ctx.fillStyle = color; ctx.fillText(l.text, X(l.x), Y(l.y));
        if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
      };
      if (!this._far) this.sectorLabels.forEach((l) => {
        if (l.name === this._hoverSector || !inView(X(l.x), Y(l.y))) return;
        sectorText(l, 'rgba(150,185,210,0.28)');
      });
      // fronts actifs (statiques)
      if (this.showFronts && this.fronts.length) {
        ctx.setLineDash([5, 4]); ctx.lineWidth = 1.6;
        this.fronts.forEach((f) => {
          const tx = X(f.p.x), ty = Y(sy(f.p.y));
          ctx.strokeStyle = f.col; ctx.fillStyle = f.col; ctx.globalAlpha = 0.8;
          f.srcs.forEach((s) => {
            const sx = X(s.x), s_y = Y(sy(s.y)), len = Math.hypot(tx - sx, ty - s_y) || 1;
            const ux = (tx - sx) / len, uy = (ty - s_y) / len, end = Math.max(0, len - (12.5 * grow + 2));
            const ex = sx + ux * end, ey = s_y + uy * end;
            ctx.beginPath(); ctx.moveTo(sx, s_y); ctx.lineTo(ex, ey); ctx.stroke();
            ctx.setLineDash([]); ctx.beginPath(); ctx.moveTo(ex + ux * 2, ey + uy * 2); ctx.lineTo(ex - ux * 7 - uy * 4, ey - uy * 7 + ux * 4); ctx.lineTo(ex - ux * 7 + uy * 4, ey - uy * 7 - ux * 4); ctx.closePath(); ctx.fill(); ctx.setLineDash([5, 4]);
          });
          ctx.globalAlpha = 1; ctx.lineWidth = 1.8; ctx.setLineDash([4, 3]);
          ctx.beginPath(); ctx.arc(tx, ty, 12.5 * grow, 0, 7); ctx.stroke(); ctx.setLineDash([5, 4]); ctx.lineWidth = 1.6;
        });
        ctx.setLineDash([]); ctx.globalAlpha = 1;
      }
      // trajectoire des planètes errantes (Meridian Singularity)
      this.floating.forEach((f) => {
        if (!f.trail || f.trail.length < 2) return;
        ctx.strokeStyle = 'rgba(255,176,90,.55)'; ctx.lineWidth = 1.6; ctx.setLineDash([2, 5]);
        ctx.beginPath(); f.trail.forEach(([x, y], i) => (i ? ctx.lineTo(X(x), Y(sy(y))) : ctx.moveTo(X(x), Y(sy(y))))); ctx.stroke(); ctx.setLineDash([]);
      });
      // effets des moments clés
      if (this.moments.length && HD.FX) {
        const P = (name) => { const p = this.find(name); return p && !this.hidden.has(p.i) ? SX(p._k) : null; };
        this.moments.forEach(({ m, ks }) => {
          const fn = HD.FX[m.fx && m.fx.type]; if (!fn || !ks.length) return;
          const pts = ks.map(SX), span = Math.max(HD.DAY, (m._end || m._t) - m._t);
          const prog = Math.max(0, Math.min(1, (this.simT - m._t) / span));
          ctx.save();
          fn(ctx, { x: pts[0][0], y: pts[0][1], r: rRing, T, prog, color: m.color, pts, P, fx: m.fx });
          ctx.restore();
        });
      }
      // flèches narratives
      this.arrows.forEach((a) => { const [x1, y1] = SX(a.p._k), [x2, y2] = SX(a.q._k); HD.drawArrow(ctx, x1, y1, x2, y2, a.color, T, 2.6, rRing + 7); });
      // Major Orders : réticules sur les planètes ciblées
      this.mos.forEach((m) => m.ks.forEach((kk) => {
        const [sx, sy2] = SX(kk); if (!inView(sx, sy2)) return;
        const R = (detail ? 11 : 9.5) * grow + 6;
        ctx.save(); ctx.translate(sx, sy2);
        ctx.strokeStyle = m.color; ctx.lineWidth = 2;
        ctx.rotate(T / 1800); ctx.setLineDash([7, 5]); ctx.beginPath(); ctx.arc(0, 0, R, 0, 7); ctx.stroke(); ctx.setLineDash([]);
        ctx.rotate(-T / 700); ctx.lineWidth = 2.6;
        for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.arc(0, 0, R + 6, i * Math.PI / 2 - 0.32, i * Math.PI / 2 + 0.32); ctx.stroke(); }
        ctx.restore();
        const ph = (T / 1700) % 1;
        ctx.globalAlpha = 1 - ph; ctx.strokeStyle = m.color; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(sx, sy2, R + 6 + ph * 26, 0, 7); ctx.stroke(); ctx.globalAlpha = 1;
      }));
      // planètes
      const labels = [];
      const drawPlanet = (i, sx, sy2) => {
        const p = this.planets[i];
        const o = this.own[i], col = (HD.FACTIONS[o] || HD.FACTIONS.Humans).color, dead = o === 'Destroyed';
        const key = this.art[i], hole = dead && SINGULARITIES.has(p.n);
        const art = detail || hole ? ART[key] : null;
        if (hole && art) {
          // trou noir : tourbillon en rotation, plus large que la planète qu'il a dévorée
          const R = Math.max(rImg * 2.6, 0.035 * k) * (key === 'black-hole-meridia' ? 1.3 : 0.8);
          ctx.save(); ctx.translate(sx, sy2); ctx.rotate(T / 2600); ctx.drawImage(art.big, -R, -R, 2 * R, 2 * R); ctx.restore();
        } else if (art) {
          const r = dead ? rRing : rImg; // détruite : pas d'anneau de faction
          ctx.drawImage(r * dpr > 26 ? art.big : art.small, sx - r, sy2 - r, r * 2, r * 2);
          if (!dead) { ctx.lineWidth = 2; ctx.strokeStyle = col; ctx.beginPath(); ctx.arc(sx, sy2, rRing, 0, 7); ctx.stroke(); }
        } else {
          ctx.beginPath(); ctx.arc(sx, sy2, rDot, 0, 7);
          ctx.fillStyle = dead ? '#000' : col; ctx.fill();
          ctx.lineWidth = 1.2; ctx.strokeStyle = dead ? '#fff' : 'rgba(0,0,0,0.7)'; ctx.stroke();
        }
        const isSel = p === this.selected, isHov = p === this._hoverPlanet, isHot = this.hot.has(p);
        if (isSel || isHov) {
          ctx.lineWidth = isSel ? 2.5 : 2; ctx.strokeStyle = isSel ? '#ffe81f' : col;
          ctx.beginPath(); ctx.arc(sx, sy2, (detail ? 11 : 9.5) * grow, 0, 7); ctx.stroke();
        }
        return isSel || isHov || isHot || (this.floating.has(i) && !this.quiet(i));
      };
      let selDraw = null;
      for (let i = 0; i < this.planets.length; i++) {
        const p = this.planets[i]; if (this.hidden.has(p.i)) continue;
        const sx = X(this.pts[i][0]), sy2 = Y(this.pts[i][1]); if (!inView(sx, sy2)) continue;
        const strong = drawPlanet(i, sx, sy2);
        if (p === this.selected) selDraw = [i, sx, sy2];
        if (this._near || strong) labels.push([i, sx, sy2, strong]);
      }
      // DSS en orbite
      const dssLabel = (qx, qy) => {
        ctx.font = `12px "Share Tech Mono", monospace`; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
        ctx.lineWidth = 3; ctx.strokeStyle = '#000'; ctx.strokeText('DSS', qx + 10, qy - 9); ctx.fillStyle = '#ffe81f'; ctx.fillText('DSS', qx + 10, qy - 9);
      };
      this.stepDss(T);
      if (this.dss != null && this.dssP && !this.hidden.has(this.planets[this.dss].i)) {
        const [tx, ty] = SX(this.dss), px = X(this.dssP[0]), py = Y(this.dssP[1]);
        const dist = Math.hypot(tx - px, ty - py), speed = Math.hypot(this.dssV[0], this.dssV[1]) * k; // px/s
        const settle = Math.max(0, 1 - dist / 28); const st = settle * settle * (3 - 2 * settle); // 1 = en orbite
        const fly = Math.min(1, speed / 220); // 1 = en plein vol
        ctx.save();
        // onde de départ
        const dp = this.dssDepart;
        if (dp) { const e = (T - dp.t0) / 500; if (e >= 1) this.dssDepart = null; else { ctx.strokeStyle = `rgba(255,232,31,${0.5 * (1 - e)})`; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(X(dp.x), Y(dp.y), 5 + e * 26, 0, 7); ctx.stroke(); } }
        // sillage : traînée qui s'estompe derrière la station
        const tr = this.dssTrail;
        for (let j = 1; j < tr.length; j++) {
          const a = 1 - (T - tr[j][2]) / 450; if (a <= 0) continue;
          ctx.strokeStyle = `rgba(255,232,31,${0.6 * a * a})`; ctx.lineWidth = 1 + 2 * a;
          ctx.beginPath(); ctx.moveTo(X(tr[j - 1][0]), Y(tr[j - 1][1])); ctx.lineTo(X(tr[j][0]), Y(tr[j][1])); ctx.stroke();
        }
        if (inView(tx, ty) || inView(px, py)) {
          // orbite autour de la cible, qui apparaît à l'approche
          const R0 = 15 * grow + 9, R = R0 * st, an = T / 2600;
          if (st > 0.02) { ctx.strokeStyle = `rgba(255,232,31,${0.35 * st})`; ctx.lineWidth = 1; ctx.setLineDash([3, 4]); ctx.beginPath(); ctx.arc(tx, ty, R0 * (0.6 + 0.4 * st), 0, 7); ctx.stroke(); ctx.setLineDash([]); }
          const qx = px + Math.cos(an) * R, qy = py + Math.sin(an) * R;
          if (fly > 0.05) { const g = ctx.createRadialGradient(qx, qy, 0, qx, qy, 18); g.addColorStop(0, `rgba(255,232,31,${0.45 * fly})`); g.addColorStop(1, 'rgba(255,232,31,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(qx, qy, 18, 0, 7); ctx.fill(); }
          ctx.fillStyle = 'rgba(0,0,0,.8)'; ctx.beginPath(); ctx.arc(qx, qy, 8, 0, 7); ctx.fill();
          HD.drawGlyph(ctx, 'station', qx, qy, 13, '#ffe81f', an);
          ctx.restore();
          dssLabel(qx, qy);
        } else ctx.restore();
      }
      // secteur en surbrillance : son nom passe AU-DESSUS des planètes…
      const hl = !this._far && this.sectorLabels.find((l) => l.name === this._hoverSector);
      if (hl) {
        sectorText(hl, 'rgba(255,232,31,.9)');
        // … sauf la planète sélectionnée, qui reste toujours visible par-dessus
        if (selDraw) drawPlanet(selDraw[0], selDraw[1], selDraw[2]);
      }
      // noms : dessinés EN DERNIER, donc par-dessus toutes les planètes
      ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
      if ('letterSpacing' in ctx) ctx.letterSpacing = '0.5px';
      const dx = 9 * grow + 5;
      labels.forEach(([i, sx, sy2, strong]) => {
        const p = this.planets[i], fl = this.floating.has(i) && this.own[i] === 'Destroyed' && SINGULARITIES.has(p.n) && !this.quiet(i);
        const txt = fl ? p._label + ' SINGULARITY' : p._label;
        ctx.font = `600 ${strong ? 13 : (detail ? 14 : 13)}px ${FONT}`;
        ctx.lineWidth = 3.5; ctx.strokeStyle = 'rgba(0,0,0,0.9)'; ctx.strokeText(txt, sx + dx, sy2 + 1);
        ctx.fillStyle = fl ? '#ffb05a' : (this.moColor && this.moColor.get(i)) || (strong ? '#ffe81f' : 'rgba(232,230,223,0.9)');
        ctx.fillText(txt, sx + dx, sy2 + 1);
      });
      if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
      // légendes des moments clés (cliquables)
      this._capRects = [];
      const obst = [];
      if (this.moments.length) {
        this.floating.forEach((f, kk) => obst.push(SX(kk)));
        this.mos.forEach((m) => m.ks.forEach((kk) => obst.push(SX(kk))));
        this.moments.forEach(({ ks }) => ks.forEach((kk) => obst.push(SX(kk))));
        if (this.dss != null) obst.push(SX(this.dss));
      }
      this.moments.forEach(({ m, ks }) => {
        if (!ks.length) return;
        const [sx, sy2] = SX(ks[0]); if (!inView(sx, sy2)) return;
        const title = m.title.toUpperCase();
        ctx.font = `700 14px ${FONT}`; if ('letterSpacing' in ctx) ctx.letterSpacing = '1px';
        const tw = ctx.measureText(title).width, date = HD.fmtIG(m._t);
        ctx.font = `10px "Share Tech Mono", monospace`;
        const w = Math.max(tw, ctx.measureText(date).width) + 38, h = 34; // la ligne la plus large des deux
        ctx.font = `700 14px ${FONT}`;
        // placement : la position candidate qui ne masque ni une autre légende ni un point important
        let best = null;
        [sx + rRing + 22, sx - rRing - 22 - w].forEach((cx, side) => [-rRing - 50, rRing + 16, -rRing - 90, rRing + 56, -rRing - 130].forEach((dy, di) => {
          const cy = sy2 + dy;
          let sc = side + di * 2;
          if (cx < PAR_X + 4 || cx + w > W - PAR_X - 4 || cy < PAR_Y + 4 || cy + h > H - PAR_Y - 4) sc += 1000;
          this._capRects.forEach((c) => { if (cx < c.x + c.w + 4 && cx + w + 4 > c.x && cy < c.y + c.h + 4 && cy + h + 4 > c.y) sc += 200; });
          obst.forEach(([ox2, oy2]) => { if (ox2 > cx - 14 && ox2 < cx + w + 14 && oy2 > cy - 14 && oy2 < cy + h + 14) sc += 40; });
          if (!best || sc < best[2]) best = [cx, cy, sc];
        }));
        const x0 = best[0], y0 = best[1];
        const hov = this._hoverCap && this._hoverCap.m === m;
        const lx = x0 < sx ? x0 + w : x0;
        ctx.strokeStyle = m.color; ctx.lineWidth = 1.2; ctx.globalAlpha = 0.8;
        const below = y0 > sy2;
        ctx.beginPath(); ctx.moveTo(sx + (x0 < sx ? -1 : 1) * rRing * 0.75, sy2 + (below ? 1 : -1) * rRing * 0.75); ctx.lineTo(lx, below ? y0 : y0 + h); ctx.stroke(); ctx.globalAlpha = 1;
        ctx.fillStyle = hov ? 'rgba(20,18,8,.92)' : 'rgba(0,0,0,.78)'; ctx.fillRect(x0, y0, w, h);
        ctx.fillStyle = m.color; ctx.fillRect(x0, y0, 3, h);
        if (hov) { ctx.strokeStyle = m.color; ctx.lineWidth = 1; ctx.strokeRect(x0 + 0.5, y0 + 0.5, w - 1, h - 1); }
        HD.drawGlyph(ctx, m.icon, x0 + 16, y0 + 12, 12, m.color);
        ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#f2efe6'; ctx.fillText(title, x0 + 28, y0 + 12);
        if ('letterSpacing' in ctx) ctx.letterSpacing = '1px';
        ctx.font = `10px "Share Tech Mono", monospace`; ctx.fillStyle = 'rgba(232,230,223,.6)';
        ctx.fillText(date, x0 + 28, y0 + 26);
        if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
        this._capRects.push({ x: x0, y: y0, w, h, m });
      });
    }

    /* --- boucle unique : interpolation de la vue, parallaxe, survol, dessin --- */
    clampW(w) { return Math.min(2.6, Math.max(0.07, w)); }
    setTarget(t, snap) {
      this.target = { x: t.x, y: t.y, w: t.w, h: t.w };
      if (snap) this.view = { ...this.target };
      this.kick();
    }
    fit() { this.ease = 0.12; this.setTarget({ x: -1.06, y: -1.06, w: 2.12 }); }
    zoomBy(f) {
      const t = this.target, w = this.clampW(t.w * f), cx = t.x + t.w / 2, cy = t.y + t.h / 2;
      this.ease = 0.16; this.setTarget({ x: cx - w / 2, y: cy - w / 2, w });
    }
    focus(names, minW) {
      const ps = names.map((n) => this.find(n)).filter(Boolean); if (!ps.length) return;
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      ps.forEach((p) => { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, sy(p.y)); y1 = Math.max(y1, sy(p.y)); });
      const w = this.clampW(Math.max(minW || 0.6, (x1 - x0) * 1.6, (y1 - y0) * 1.6));
      this.ease = 0.1; this.setTarget({ x: (x0 + x1) / 2 - w / 2, y: (y0 + y1) / 2 - w / 2, w });
    }
    kick() { if (!this._loop) { this._loop = true; this._last = performance.now(); requestAnimationFrame((t) => this.frame(t)); } }
    frame(now) {
      const dt = Math.min(64, now - this._last) / 16.67; this._last = now;
      let busy = false;
      const v = this.view, t = this.target, k = 1 - Math.pow(1 - (this.ease || 0.2), dt);
      const dw = t.w - v.w, dx = t.x - v.x, dy = t.y - v.y;
      if (Math.abs(dw) > v.w * 1e-4 || Math.abs(dx) > v.w * 1e-4 || Math.abs(dy) > v.w * 1e-4) {
        v.x += dx * k; v.y += dy * k; v.w += dw * k; v.h = v.w; busy = true;
      } else if (dw || dx || dy) { this.view = { ...t }; }
      this.applyView();
      const P = this.par, kp = 1 - Math.pow(1 - 0.07, dt);
      const ex = P.tx - P.x, ey = P.ty - P.y;
      if (Math.abs(ex) > 0.05 || Math.abs(ey) > 0.05) {
        P.x += ex * kp; P.y += ey * kp; busy = true;
        this.stage.style.transform = `translate3d(${P.x.toFixed(2)}px, ${P.y.toFixed(2)}px, 0)`;
      }
      this.drawStars();
      if (this._hoverPending) { this._hoverPending = false; this.hitTest(this._mx, this._my, this._mev); }
      const anim = this.animating() && !document.hidden;
      if (this.dirty || anim) this.draw();
      if (busy || this.dirty || anim) requestAnimationFrame((tt) => this.frame(tt)); else this._loop = false;
    }

    clientToWorld(cx, cy, view) {
      const r = this.stage.getBoundingClientRect(), v = view || this.view;
      const scale = this._S / v.w;
      const ox = (this._W - this._S) / 2, oy = (this._H - this._S) / 2;
      return { x: v.x + (cx - r.left - ox) / scale, y: v.y + (cy - r.top - oy) / scale, scale };
    }

    hitTest(cx, cy, e) {
      const w = this.clientToWorld(cx, cy);
      let planet = null, sector = null, cell = null;
      // légendes des moments clés : prioritaires
      const r = this.stage.getBoundingClientRect(), mx = cx - r.left, my = cy - r.top;
      const cap = this._capRects.find((c) => mx >= c.x && mx <= c.x + c.w && my >= c.y && my <= c.y + c.h) || null;
      if (cap !== this._hoverCap) { this._hoverCap = cap; this.invalidate(); if (this.opts.onMomentHover) this.opts.onMomentHover(cap && cap.m, e); }
      if (cap) {
        this.hoverSector(null, e);
        if (this._hoverPlanet) { this._hoverPlanet = null; this.invalidate(); if (this.opts.onHover) this.opts.onHover(null, e); }
        this.cv.classList.add('over-planet');
        return;
      }
      if (w.x * w.x + w.y * w.y <= GAL_R * GAL_R) {
        const kk = this.locate(w.x, w.y);
        sector = SECTORS.at(w.x, w.y);
        if (kk !== -1) cell = this.planets[kk];
        const hitR = (this._detail ? 9.5 : 6) * (this._grow || 1) + 6;
        // planète sous le curseur : la plus proche, même si elle déborde sur le secteur voisin
        let best = hitR / w.scale;
        this.planets.forEach((p, k2) => { if (this.hidden.has(p.i)) return; const d = Math.hypot(this.pts[k2][0] - w.x, this.pts[k2][1] - w.y); if (d <= best) { best = d; planet = p; } });
      }
      this.hoverSector(sector, e);
      this.cv.classList.toggle('over-planet', !!planet);
      // toute la cellule compte comme la planète, sauf si une planète est épinglée (elle garde la fenêtre)
      if (!planet && !this.selected) planet = cell;
      if (planet !== this._hoverPlanet) {
        this._hoverPlanet = planet;
        this.invalidate();
        if (this.opts.onHover) this.opts.onHover(planet, e);
      }
    }

    clearHover() {
      if (this._hoverSector) this.hoverSector(null);
      if (this._hoverCap) { this._hoverCap = null; if (this.opts.onMomentHover) this.opts.onMomentHover(null); }
      if (this._hoverPlanet) { this._hoverPlanet = null; if (this.opts.onHover) this.opts.onHover(null); }
      this.cv.classList.remove('over-planet');
      this.invalidate();
    }

    bindPanZoom() {
      const stage = this.stage, wrap = stage.parentElement;
      this.measure();
      this.target = { ...this.view };
      this.par = { x: 0, y: 0, tx: 0, ty: 0 };
      stage.addEventListener('wheel', (e) => {
        e.preventDefault();
        const t = this.target, wpt = this.clientToWorld(e.clientX, e.clientY, t);
        const delta = e.deltaMode === 1 ? e.deltaY * 33 : e.deltaY;
        const nw = this.clampW(t.w * Math.pow(1.0018, Math.max(-250, Math.min(250, delta))));
        const f = nw / t.w;
        this.ease = 0.2;
        this.setTarget({ x: wpt.x - (wpt.x - t.x) * f, y: wpt.y - (wpt.y - t.y) * f, w: nw });
      }, { passive: false });
      let drag = null;
      stage.addEventListener('pointerdown', (e) => {
        if (e.button !== 0) return;
        drag = { x: e.clientX, y: e.clientY, vx: this.view.x, vy: this.view.y, scale: this.clientToWorld(e.clientX, e.clientY).scale };
        this._moved = false;
      });
      window.addEventListener('pointermove', (e) => {
        if (!drag) return;
        const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
        if (!this._moved && Math.abs(dx) + Math.abs(dy) > 4) { this._moved = true; this.cv.classList.add('dragging'); }
        if (this._moved) this.setTarget({ x: drag.vx - dx / drag.scale, y: drag.vy - dy / drag.scale, w: this.view.w }, true);
      });
      // parallaxe : suit la souris sur TOUT l'écran (barre du haut et timeline comprises)
      window.addEventListener('pointermove', (e) => {
        if (drag && this._moved) return;
        const W = window.innerWidth || 1, H = window.innerHeight || 1;
        this.par.tx = -(Math.max(0, Math.min(1, e.clientX / W)) - 0.5) * 2 * PAR_X;
        this.par.ty = -(Math.max(0, Math.min(1, e.clientY / H)) - 0.5) * 2 * PAR_Y;
        this.kick();
      });
      // survol des planètes : uniquement au-dessus de la carte
      wrap.addEventListener('pointermove', (e) => {
        if (drag && this._moved) return;
        if (e.target.closest && e.target.closest('.map-stage')) { this._mx = e.clientX; this._my = e.clientY; this._mev = e; this._hoverPending = true; }
        else this.clearHover();
        this.kick();
      });
      wrap.addEventListener('pointerleave', () => { this.clearHover(); this.kick(); });
      document.addEventListener('pointerout', (e) => { if (!e.relatedTarget) { this.par.tx = 0; this.par.ty = 0; this.kick(); } }); // souris sortie de la fenêtre
      window.addEventListener('pointerup', () => { drag = null; this.cv.classList.remove('dragging'); setTimeout(() => (this._moved = false), 0); });
      stage.addEventListener('click', (e) => {
        if (this._moved) return;
        this.hitTest(e.clientX, e.clientY, e); // état de survol à jour au moment exact du clic
        if (this._hoverCap) { if (this.opts.onMomentClick) this.opts.onMomentClick(this._hoverCap.m); }
        else if (this._hoverPlanet) { if (this.opts.onPlanetClick) this.opts.onPlanetClick(this._hoverPlanet); }
        else if (this.opts.onBackgroundClick) this.opts.onBackgroundClick(); // clic dans le vide
        this.hitTest(e.clientX, e.clientY, e); // la sélection vient peut-être de changer
      });
      window.addEventListener('resize', () => { this.measure(); this.applyView(); this.invalidate(); });
    }
  }

  HD.GalaxyMap = GalaxyMap;
})();
