/* Carte galactique interactive — SVG vectoriel (cellules de Voronoï), planètes stylisées par biome */
(function () {
  const HD = window.HD;
  const NS = 'http://www.w3.org/2000/svg';
  const REACH = 0.2;   // portée d'influence d'une planète (unités carte)
  const GAL_R = 1.0;
  const DETAIL_AT = 0.55;

  function el(tag, attrs, parent) {
    const e = document.createElementNS(NS, tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }
  const sy = (y) => -y; // nord en haut
  const f3 = (v) => Math.round(v * 10000) / 10000;

  /* ---------- géométrie ---------- */
  function circlePoly(cx, cy, r, n) {
    const out = [];
    for (let k = 0; k < n; k++) { const a = (k / n) * Math.PI * 2; out.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); }
    return out;
  }
  // Sutherland–Hodgman : découpe du polygone subj par le polygone convexe clip (sens trigo)
  function clipPoly(subj, clip) {
    let out = subj;
    for (let i = 0; i < clip.length && out.length; i++) {
      const A = clip[i], B = clip[(i + 1) % clip.length];
      const inside = (p) => (B[0] - A[0]) * (p[1] - A[1]) - (B[1] - A[1]) * (p[0] - A[0]) >= 0;
      const inter = (p, q) => {
        const a1 = B[1] - A[1], b1 = A[0] - B[0], c1 = a1 * A[0] + b1 * A[1];
        const a2 = q[1] - p[1], b2 = p[0] - q[0], c2 = a2 * p[0] + b2 * p[1];
        const d = a1 * b2 - a2 * b1;
        return [(b2 * c1 - b1 * c2) / d, (a1 * c2 - a2 * c1) / d];
      };
      const inp = out; out = [];
      for (let j = 0; j < inp.length; j++) {
        const P = inp[j], Q = inp[(j + 1) % inp.length];
        const pin = inside(P), qin = inside(Q);
        if (pin) { out.push(P); if (!qin) out.push(inter(P, Q)); }
        else if (qin) out.push(inter(P, Q));
      }
    }
    return out;
  }
  const area = (poly) => { let s = 0; for (let i = 0; i < poly.length; i++) { const a = poly[i], b = poly[(i + 1) % poly.length]; s += a[0] * b[1] - b[0] * a[1]; } return s / 2; };
  const polyD = (poly) => poly.length ? 'M' + poly.map((p) => f3(p[0]) + ' ' + f3(p[1])).join('L') + 'Z' : '';

  /* ---------- styles de biomes ---------- */
  // c: [clair, base, sombre], d: type de détail, dc: couleur du détail, atm: couleur d'atmosphère
  const BIOMES = {
    desert:    { c: ['#f3d18f', '#d9a95b', '#8a5a2b'], d: 'dunes', dc: '#b9853f', atm: '#ffd9a0' },
    canyon:    { c: ['#e0a07a', '#b0674a', '#5e2e1c'], d: 'canyons', dc: '#6e3220', atm: '#ffb08a' },
    plains:    { c: ['#cfe39a', '#8fae5a', '#3f5a26'], d: 'continents', dc: '#6d8d3f', atm: '#bfe8ff' },
    forest:    { c: ['#f0b070', '#c7783a', '#5c3215'], d: 'spots', dc: '#9a5a26', atm: '#ffd4a0' },
    ice:       { c: ['#ffffff', '#cfe6f3', '#6f97b5'], d: 'cracks', dc: '#8fb6d0', atm: '#dff4ff' },
    tundra:    { c: ['#dfe7e2', '#a7b8b1', '#53645d'], d: 'cap', dc: '#f4f8f6', atm: '#e6f2ff' },
    swamp:     { c: ['#9aaa63', '#5e6e3a', '#273015'], d: 'spots', dc: '#3d4a24', atm: '#c7d99a' },
    haunted:   { c: ['#8e7fa6', '#4a3f5c', '#1b1526'], d: 'mist', dc: '#a99cc4', atm: '#b8a8e0' },
    boneyard:  { c: ['#f0e9cc', '#cfc7a8', '#7d765c'], d: 'craters', dc: '#a69e80', atm: '#f5eed5' },
    ethereal:  { c: ['#8ff0de', '#3fb7a5', '#135b50'], d: 'swirl', dc: '#b8fff2', atm: '#9ffcec' },
    volcanic:  { c: ['#7aa860', '#3f6b2f', '#16290f'], d: 'cracks', dc: '#ff6a2a', atm: '#ff9a6a' },
    ionic:     { c: ['#6fd2c0', '#2d7a6a', '#0f3029'], d: 'bands', dc: '#7ad8ff', atm: '#8ae6ff' },
    crimson:   { c: ['#e8667a', '#a3243a', '#420c17'], d: 'bands', dc: '#ff8fa0', atm: '#ff9aa8' },
    acid:      { c: ['#e3ec7a', '#a8b23a', '#4a4f12'], d: 'spots', dc: '#e9ff5a', atm: '#eaff8a' },
    moor:      { c: ['#b5805e', '#7a4a32', '#2e1a10'], d: 'canyons', dc: '#4a2a1a', atm: '#d9a080' },
    dead:      { c: ['#a59a8f', '#6b6158', '#2a2520'], d: 'craters', dc: '#4f4740', atm: '#c9beb2' },
    moon:      { c: ['#d6d6d6', '#9a9a9a', '#3e3e3e'], d: 'craters', dc: '#777777', atm: null },
    magma:     { c: ['#5a2a1e', '#2a1210', '#0a0404'], d: 'cracks', dc: '#ff7a1a', atm: '#ff5a1a' },
    hive:      { c: ['#e8bb5a', '#b5862a', '#4d340c'], d: 'hive', dc: '#6e4a10', atm: '#ffcc6a' },
    voidf:     { c: ['#5a4f8a', '#1b1830', '#07060f'], d: 'mist', dc: '#a873ff', atm: '#a873ff' },
    cyber:     { c: ['#6a6a74', '#3a3a40', '#141416'], d: 'grid', dc: '#ff4a3d', atm: '#ff6a5a' },
    earth:     { c: ['#7fc4ff', '#3a7bd5', '#122f63'], d: 'continents', dc: '#4f9a4a', atm: '#9fe0ff' },
    mars:      { c: ['#f2a273', '#c1440e', '#4f1505'], d: 'craters', dc: '#8a2c08', atm: '#ffb08a' },
    ash:       { c: ['#6a5650', '#2e2422', '#0b0807'], d: 'cracks', dc: '#ff5a1a', atm: '#ff7a3a' },
    blackhole: { c: ['#000', '#000', '#000'], d: 'hole', dc: '#ffb05a', atm: null },
  };
  const BIOME_OF = {
    'Desert Dunes': 'desert', 'Desert Cliffs': 'desert', 'Desert Oasis': 'desert', 'Rocky Canyons': 'canyon', 'Plains': 'plains',
    'Deciduous Forest': 'plains', 'Autumn Forest': 'forest', 'Icy Glaciers': 'ice', 'Tundra': 'tundra', 'Basic Swamp': 'swamp',
    'Haunted Swamp': 'haunted', 'Boneyard': 'boneyard', 'Ethereal Jungle': 'ethereal', 'Volcanic Jungle': 'volcanic', 'Ionic Jungle': 'ionic',
    'Ionic Crimson': 'crimson', 'Acidic Badlands': 'acid', 'Scorched Moor': 'moor', 'Deadlands': 'dead', 'Moon': 'moon', 'Magma': 'magma',
    'Hive World': 'hive', 'Supercolony': 'hive', 'Void Forest': 'voidf', 'Cyberstan Megafactory': 'cyber', 'Super Earth': 'earth', 'Mars Training': 'mars',
  };
  // détruite : trou noir par défaut, ou style propre à la planète (ex. Mars rasée → cendres)
  HD.biomeKey = (p, destroyed) => destroyed ? (p.ruin || 'blackhole') : (BIOME_OF[p.b] || 'dead');

  function detailSvg(key, s) {
    const dc = s.dc;
    switch (s.d) {
      case 'dunes': return `<g fill="none" stroke="${dc}" stroke-width=".09" opacity=".75"><path d="M-1 -.45 Q-.5 -.6 0 -.45 T1 -.45"/><path d="M-1 -.05 Q-.5 -.2 0 -.05 T1 -.05"/><path d="M-1 .35 Q-.5 .2 0 .35 T1 .35"/><path d="M-1 .7 Q-.5 .55 0 .7 T1 .7"/></g>`;
      case 'canyons': return `<g fill="none" stroke="${dc}" stroke-width=".1" stroke-linecap="round" opacity=".85"><path d="M-.9 -.3 L-.4 -.1 L-.2 .3 L.3 .4 L.8 .2"/><path d="M-.3 -.8 L-.1 -.45 L.35 -.35 L.5 .05"/><path d="M-.6 .55 L-.3 .7"/></g>`;
      case 'continents': return `<g fill="${dc}" opacity=".9"><path d="M-.7 -.4 Q-.3 -.75 .1 -.5 Q.2 -.2 -.15 -.05 Q-.5 .05 -.7 -.4Z"/><path d="M.15 .1 Q.6 -.05 .75 .3 Q.6 .7 .2 .6 Q0 .4 .15 .1Z"/><path d="M-.65 .35 Q-.4 .3 -.35 .55 Q-.5 .7 -.65 .35Z"/></g>`;
      case 'spots': return `<g fill="${dc}" opacity=".8"><ellipse cx="-.35" cy="-.3" rx=".28" ry=".18"/><ellipse cx=".35" cy=".15" rx=".22" ry=".3"/><ellipse cx="-.2" cy=".5" rx=".3" ry=".13"/><ellipse cx=".45" cy="-.5" rx=".12" ry=".1"/></g>`;
      case 'cracks': return `<g fill="none" stroke="${dc}" stroke-width=".07" stroke-linecap="round" opacity=".95"><path d="M-.8 -.2 L-.35 -.05 L-.1 -.4 L.3 -.3 L.7 -.6"/><path d="M-.35 -.05 L-.2 .4 L.25 .5 L.6 .25"/><path d="M-.2 .4 L-.55 .7"/><path d="M.3 -.3 L.45 .05"/></g>`;
      case 'cap': return `<g fill="${dc}"><ellipse cx="0" cy="-.95" rx=".8" ry=".32"/><ellipse cx="0" cy=".97" rx=".6" ry=".2"/></g><g fill="none" stroke="${s.c[2]}" stroke-width=".05" opacity=".5"><path d="M-.8 .1 Q0 0 .8 .15"/><path d="M-.7 .4 Q0 .3 .7 .45"/></g>`;
      case 'mist': return `<g fill="${dc}" opacity=".35"><ellipse cx="-.2" cy="-.3" rx=".7" ry=".16"/><ellipse cx=".2" cy=".1" rx=".8" ry=".13"/><ellipse cx="-.1" cy=".5" rx=".6" ry=".12"/></g>`;
      case 'craters': return `<g fill="${dc}" opacity=".7"><circle cx="-.35" cy="-.3" r=".2"/><circle cx=".3" cy=".25" r=".26"/><circle cx="-.2" cy=".5" r=".12"/><circle cx=".5" cy="-.45" r=".1"/><circle cx="-.6" cy=".15" r=".08"/></g><g fill="none" stroke="${s.c[0]}" stroke-width=".04" opacity=".5"><circle cx="-.35" cy="-.3" r=".2"/><circle cx=".3" cy=".25" r=".26"/></g>`;
      case 'swirl': return `<g fill="none" stroke="${dc}" stroke-width=".08" opacity=".6"><path d="M-.7 0 Q-.4 -.6 .1 -.4 Q.5 -.2 .2 .15 Q-.1 .4 .4 .55"/><path d="M-.5 .5 Q-.2 .2 .1 .45"/></g>`;
      case 'bands': return `<g fill="${dc}" opacity=".45"><rect x="-1" y="-.55" width="2" height=".14"/><rect x="-1" y="-.15" width="2" height=".22"/><rect x="-1" y=".35" width="2" height=".1"/><rect x="-1" y=".62" width="2" height=".08"/></g>`;
      case 'hive': return `<g fill="none" stroke="${dc}" stroke-width=".06" opacity=".85">${[[-.4, -.35], [0, -.35], [.4, -.35], [-.2, 0], [.2, 0], [.6, 0], [-.6, 0], [-.4, .35], [0, .35], [.4, .35]].map(([x, y]) => `<path d="M${x - .17} ${y} L${x - .085} ${y - .15} L${x + .085} ${y - .15} L${x + .17} ${y} L${x + .085} ${y + .15} L${x - .085} ${y + .15}Z"/>`).join('')}</g>`;
      case 'grid': return `<g stroke="${dc}" stroke-width=".035" opacity=".8">${[-.6, -.3, 0, .3, .6].map((v) => `<line x1="-1" y1="${v}" x2="1" y2="${v}"/><line x1="${v}" y1="-1" x2="${v}" y2="1"/>`).join('')}</g><g fill="${dc}"><circle cx="-.3" cy="-.3" r=".06"/><circle cx=".3" cy="0" r=".06"/><circle cx="0" cy=".3" r=".06"/></g>`;
      case 'hole': return '';
      default: return '';
    }
  }

  function buildBiomeDefs(defs) {
    let s = `
      <clipPath id="pclip" clipPathUnits="userSpaceOnUse"><circle r="1"/></clipPath>
      <radialGradient id="pshade" cx="-.35" cy="-.4" r="1.45" gradientUnits="userSpaceOnUse">
        <stop offset="0" stop-color="#fff" stop-opacity=".18"/><stop offset=".45" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".78"/></radialGradient>
      <radialGradient id="holeG"><stop offset=".45" stop-color="#000"/><stop offset=".62" stop-color="#ffb05a" stop-opacity=".9"/><stop offset=".75" stop-color="#ff5a1a" stop-opacity=".4"/><stop offset="1" stop-color="#ff5a1a" stop-opacity="0"/></radialGradient>
      <symbol id="pl-shade" viewBox="-1.3 -1.3 2.6 2.6" overflow="visible"><circle r="1" fill="url(#pshade)"/></symbol>`;
    Object.entries(BIOMES).forEach(([k, b]) => {
      if (k === 'blackhole') {
        s += `<symbol id="bio-${k}" viewBox="-1.3 -1.3 2.6 2.6" overflow="visible"><circle r="1.3" fill="url(#holeG)"/><ellipse rx="1.25" ry=".28" fill="none" stroke="#ffcf8a" stroke-width=".08" opacity=".8" transform="rotate(-20)"/><circle r=".5" fill="#000"/></symbol>`;
        return;
      }
      s += `<radialGradient id="bg-${k}" cx="-.3" cy="-.35" r="1.3" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="${b.c[0]}"/><stop offset=".55" stop-color="${b.c[1]}"/><stop offset="1" stop-color="${b.c[2]}"/></radialGradient>`;
      s += `<symbol id="bio-${k}" viewBox="-1.3 -1.3 2.6 2.6" overflow="visible">
        ${b.atm ? `<circle r="1.12" fill="none" stroke="${b.atm}" stroke-width=".12" opacity=".35"/>` : ''}
        <circle r="1" fill="url(#bg-${k})"/>
        <g clip-path="url(#pclip)">${detailSvg(k, b)}</g>
      </symbol>`;
    });
    defs.insertAdjacentHTML('beforeend', s);
  }

  // Rasterise chaque biome une seule fois (PNG) : des <image> sont bien moins coûteuses que des <use> avec masques
  function biomeSvgString(k) {
    const b = BIOMES[k];
    let defs = `<clipPath id="c"><circle r="1"/></clipPath><radialGradient id="sh" cx="-.35" cy="-.4" r="1.45" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#fff" stop-opacity=".18"/><stop offset=".45" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".78"/></radialGradient>`;
    let body;
    if (k === 'blackhole') {
      defs += `<radialGradient id="h"><stop offset=".45" stop-color="#000"/><stop offset=".62" stop-color="#ffb05a" stop-opacity=".9"/><stop offset=".75" stop-color="#ff5a1a" stop-opacity=".4"/><stop offset="1" stop-color="#ff5a1a" stop-opacity="0"/></radialGradient>`;
      body = `<circle r="1.3" fill="url(#h)"/><ellipse rx="1.25" ry=".28" fill="none" stroke="#ffcf8a" stroke-width=".08" opacity=".8" transform="rotate(-20)"/><circle r=".5" fill="#000"/>`;
    } else {
      defs += `<radialGradient id="g" cx="-.3" cy="-.35" r="1.3" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="${b.c[0]}"/><stop offset=".55" stop-color="${b.c[1]}"/><stop offset="1" stop-color="${b.c[2]}"/></radialGradient>`;
      body = `${b.atm ? `<circle r="1.12" fill="none" stroke="${b.atm}" stroke-width=".12" opacity=".35"/>` : ''}<circle r="1" fill="url(#g)"/><g clip-path="url(#c)">${detailSvg(k, b)}</g><circle r="1" fill="url(#sh)"/>`;
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="-1.3 -1.3 2.6 2.6"><defs>${defs}</defs>${body}</svg>`;
  }
  HD.biomeImages = {};
  HD.biomeCanvas = {};
  HD.loadBiomeImages = function () {
    return Promise.all(Object.keys(BIOMES).map((k) => new Promise((res) => {
      const img = new Image();
      img.onload = () => {
        try {
          const c = document.createElement('canvas'); c.width = c.height = 128;
          c.getContext('2d').drawImage(img, 0, 0, 128, 128);
          HD.biomeCanvas[k] = c; // utilisé directement par le canvas de la carte
          HD.biomeImages[k] = c.toDataURL('image/png');
        } catch (e) { HD.biomeImages[k] = img.src; } // file:// peut bloquer toDataURL : on garde le SVG
        res();
      };
      img.onerror = () => res();
      img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(biomeSvgString(k));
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
      this.simT = 0; this._capRects = [];
      this.computeGeometry();
      this.bindPanZoom();
      this.setOwners(this.own.slice(), true);
      this.applyView();
      if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => this.invalidate());
    }

    find(name) { return name ? this.byName.get(String(name).toLowerCase()) : null; }
    ownerOf(p) { return this.own[p._k]; }
    invalidate() { this.dirty = true; this.kick(); }

    /* --- Voronoï : cellules + voisinages + bordures de secteurs --- */
    computeGeometry() {
      const P = this.planets, pts = P.map((p, k) => { const f = this.floating.get(k); return f ? [f.x, sy(f.y)] : [p.x, sy(p.y)]; });
      const vis = P.map((p, k) => k).filter((k) => !this.hidden.has(P[k].i) && !P[k].special && !this.floating.has(k));
      this.specials = P.map((p, k) => k).filter((k) => P[k].special || this.floating.has(k));
      this._moDirty = true; this._gloomDirty = true;
      const del = d3.Delaunay.from(vis.map((k) => pts[k]));
      const vor = del.voronoi([-1.2, -1.2, 1.2, 1.2]);
      const galaxy = circlePoly(0, 0, GAL_R, 128);
      const vIndex = new Map(vis.map((k, vi) => [k, vi]));
      this.del = del; this.vis = vis; this.pts = pts;
      this.cells = P.map((p, k) => {
        if (!vIndex.has(k)) return [];
        let poly = vor.cellPolygon(vIndex.get(k)); if (!poly) return [];
        poly = poly.slice(0, -1);
        if (area(poly) < 0) poly.reverse();
        poly = clipPoly(poly, circlePoly(pts[k][0], pts[k][1], REACH, 40));
        return clipPoly(poly, galaxy);
      });
      const inCell = (x, y) => {
        if (x * x + y * y > GAL_R * GAL_R) return -1;
        const j = vis[del.find(x, y)];
        const dx = pts[j][0] - x, dy = pts[j][1] - y;
        return dx * dx + dy * dy <= REACH * REACH ? j : -1;
      };
      this.edges = [];
      this.cells.forEach((poly, k) => {
        for (let e = 0; e < poly.length; e++) {
          const a = poly[e], b = poly[(e + 1) % poly.length];
          const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, len = Math.hypot(b[0] - a[0], b[1] - a[1]);
          if (len < 1e-6) continue;
          const nx = (b[1] - a[1]) / len, ny = -(b[0] - a[0]) / len;
          const j = inCell(mx + nx * 0.003, my + ny * 0.003);
          if (j === k) continue;
          this.edges.push([k, j, a[0], a[1], b[0], b[1]]);
        }
      });
      const sb = new Path2D();
      this.edges.forEach(([k, j, x1, y1, x2, y2]) => { if (j === -1 || (k < j && P[k].s !== P[j].s)) { sb.moveTo(x1, y1); sb.lineTo(x2, y2); } });
      this.sectorBorder = sb;
      this.sectors = {};
      P.forEach((p, k) => { if (!p.s || this.hidden.has(p.i) || p.special || this.floating.has(k)) return; (this.sectors[p.s] = this.sectors[p.s] || []).push(k); });
      this.sectorPath = {};   // construit à la demande (survol)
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
    sectorShape(name) {
      if (!this.sectorPath[name]) this.sectorPath[name] = polysPath((this.sectors[name] || []).map((k) => this.cells[k]));
      return this.sectorPath[name];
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
      this.cells.forEach((poly, k) => { if (poly.length && lists[this.own[k]]) lists[this.own[k]].push(poly); });
      this.terr = Object.entries(lists).map(([o, l]) => [OWNER_FILL[o], polysPath(l)]);
      const fl = { Terminids: new Path2D(), Automaton: new Path2D(), Illuminate: new Path2D() };
      this.edges.forEach(([k, j, x1, y1, x2, y2]) => {
        const o = this.own[k]; if (!fl[o] || (j !== -1 && this.own[j] === o)) return;
        fl[o].moveTo(x1, y1); fl[o].lineTo(x2, y2);
      });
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
    setSimTime(t) { this.simT = t; }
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
        add(this.gloomPaths[lvl], c); add(this.gloomAll, c);
      });
      this.edges.forEach(([k, j, x1, y1, x2, y2]) => {
        if (this.gloom.get(k) && (j === -1 || !this.gloom.get(j))) { this.gloomEdge.moveTo(x1, y1); this.gloomEdge.lineTo(x2, y2); }
      });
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
        if (this._moDirty) { this.mos.forEach((m) => (m.path = polysPath(m.ks.map((kk) => this.cells[kk]).filter((c) => c && c.length)))); this._moDirty = false; }
        const pul = 0.5 + 0.5 * Math.sin(T / 450);
        ctx.lineJoin = 'round';
        this.mos.forEach((m) => {
          ctx.globalAlpha = 0.12 + 0.12 * pul; ctx.fillStyle = m.color; ctx.fill(m.path);
          ctx.globalAlpha = 0.9; ctx.lineWidth = 1.8 * u; ctx.strokeStyle = m.color; ctx.stroke(m.path);
        });
        ctx.globalAlpha = 1;
      }
      // bordures de secteurs
      ctx.lineJoin = 'round'; ctx.lineCap = 'round';
      ctx.lineWidth = u; ctx.strokeStyle = 'rgba(150,195,225,0.26)'; ctx.stroke(this.sectorBorder);
      // anneaux + bord de galaxie
      ctx.strokeStyle = 'rgba(79,185,227,0.07)';
      [0.25, 0.5, 0.75].forEach((r) => { ctx.beginPath(); ctx.arc(0, 0, r, 0, 7); ctx.stroke(); });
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
        const sp = this.sectorShape(this._hoverSector);
        ctx.fillStyle = 'rgba(255,232,31,0.08)'; ctx.fill(sp);
        ctx.lineWidth = 1.6 * u; ctx.strokeStyle = 'rgba(255,232,31,0.8)'; ctx.stroke(sp);
      }
      // lueur de Super Earth
      ctx.fillStyle = this._seGlow; ctx.beginPath(); ctx.arc(0, 0, 0.07, 0, 7); ctx.fill();

      // ---- passage en coordonnées écran (tailles constantes en pixels) ----
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const M = 80, inView = (sx, sy2) => sx > -M && sx < W + M && sy2 > -M && sy2 < H + M;
      const SX = (kk) => [X(this.pts[kk][0]), Y(this.pts[kk][1])];
      const detail = this._detail, imgs = HD.biomeCanvas || {};
      const rDot = 5.5 * grow, rImg = 9.1 * grow, rRing = 8.4 * grow;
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
        const bkey = HD.biomeKey(p, dead);
        // singularité : disque d'accrétion en rotation
        if (dead && bkey === 'blackhole' && SINGULARITIES.has(p.n) && SP.disk) {
          const R = Math.max(rImg * 2.6, 0.035 * k);
          ctx.save(); ctx.translate(sx, sy2); ctx.scale(1, 0.42); ctx.rotate(T / 1600);
          ctx.drawImage(SP.disk, -R, -R, 2 * R, 2 * R); ctx.restore();
          ctx.strokeStyle = 'rgba(255,200,130,.6)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(sx, sy2, R * 0.36, 0, 7); ctx.stroke();
          ctx.fillStyle = '#000'; ctx.beginPath(); ctx.arc(sx, sy2, R * 0.33, 0, 7); ctx.fill();
        }
        const img = detail && imgs[bkey];
        if (img) {
          ctx.drawImage(img, sx - rImg * 1.0, sy2 - rImg * 1.0, rImg * 2, rImg * 2);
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
      if (this.del && w.x * w.x + w.y * w.y <= GAL_R * GAL_R) {
        const vi = this.del.find(w.x, w.y, this._lastFind || 0);
        this._lastFind = vi;
        const kk = this.vis[vi], p = this.planets[kk];
        const d = Math.hypot(this.pts[kk][0] - w.x, this.pts[kk][1] - w.y);
        if (d <= REACH) { sector = p.s || null; cell = p; }
        const hitR = (this._detail ? 9.5 : 6) * (this._grow || 1) + 6;
        if (d * w.scale <= hitR) planet = p;
        // planètes spéciales (hors Voronoï) : test direct, prioritaires si plus proches
        let best = planet ? d : Infinity;
        (this.specials || []).forEach((k2) => { const d2 = Math.hypot(this.pts[k2][0] - w.x, this.pts[k2][1] - w.y); if (d2 * w.scale <= hitR && d2 < best) { best = d2; planet = this.planets[k2]; } });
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
