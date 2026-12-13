/* Configuration partagée : factions, catégories, dates, icônes */
(function () {
  const HD = (window.HD = window.HD || {});

  HD.FACTIONS = {
    Humans:     { label: 'Super Earth', color: '#4fb9e3' },
    Terminids:  { label: 'Terminids',   color: '#ffb000' },
    Automaton:  { label: 'Automatons',  color: '#ff4a3d' },
    Illuminate: { label: 'Illuminate',  color: '#a873ff' },
    Destroyed:  { label: 'Destroyed',    color: '#ffffff' },
    Cyborgs:    { label: 'Cyborgs',     color: '#ff4a3d' },
  };

  // Catégories de la timeline (lanes) — l'ordre = ordre d'affichage
  HD.CATS = {
    mo:        { label: 'Major Orders', color: '#ffe81f' },
    war:       { label: 'Front',        color: '#ff6a3d' },
    community: { label: 'Community',   color: '#74e07a' },
    lore:      { label: 'Lore',         color: '#a873ff' },
    update:    { label: 'Updates', color: '#4fb9e3' },
    warbond:   { label: 'Warbonds',     color: '#e8e6df' },
  };

  HD.KINDS = {
    attack:      { label: 'Enemy attack' },
    offensive:   { label: 'Offensive' },
    victory:     { label: 'Victory' },
    liberation:  { label: 'Liberation' },
    defeat:      { label: 'Defeat' },
    defense:     { label: 'Defense' },
    destruction: { label: 'Destruction' },
    major:       { label: 'Major event' },
    'new-enemy': { label: 'New threat' },
  };

  // couleur d'un marqueur de carte selon le type d'événement
  HD.kindColor = function (ev) {
    const f = ev.faction && HD.FACTIONS[ev.faction] ? HD.FACTIONS[ev.faction].color : '#ffe81f';
    switch (ev.kind) {
      case 'offensive': return '#ffe81f';
      case 'victory': case 'liberation': return '#74e07a';
      case 'defense': return '#4fb9e3';
      case 'defeat': return '#ff3b3b';
      case 'destruction': return '#ffffff';
      case 'major': return '#ffe81f';
      case 'attack': case 'new-enemy': return ev.faction === 'Humans' ? '#ffe81f' : f;
      default: return ev.cat && HD.CATS[ev.cat] ? HD.CATS[ev.cat].color : '#ffe81f';
    }
  };

  // Petits glyphes (dans un repère -5..5) pour les marqueurs de carte
  HD.GLYPHS = {
    attack: 'M-3.5 -3.5 L3.5 3.5 M3.5 -3.5 L-3.5 3.5',                 // croix (stroke)
    offensive: 'M-3.5 -3 L0 0 L-3.5 3 M0 -3 L3.5 0 L0 3',               // chevrons (stroke)
    victory: 'M0 -4 L1.2 -1.2 L4 -1.2 L1.8 0.7 L2.6 3.8 L0 2 L-2.6 3.8 L-1.8 0.7 L-4 -1.2 L-1.2 -1.2 Z', // étoile (fill)
    liberation: 'M-2.5 4 L-2.5 -4 L3.5 -2.5 L-2.5 -0.5',               // drapeau (stroke)
    defeat: 'M-3 -3 L3 3 M3 -3 L-3 3 M0 -4.2 L0 -4.2',                  // croix
    defense: 'M0 -4 L3.5 -2.5 L3 1 L0 4 L-3 1 L-3.5 -2.5 Z',            // bouclier (fill)
    destruction: 'M0 -4.5 L1 -1.5 L4 -2 L2 0.5 L4 3 L0.8 2 L0 4.5 L-0.8 2 L-4 3 L-2 0.5 L-4 -2 L-1 -1.5 Z', // explosion (fill)
    major: 'M0 -3.8 L0 1 M0 3 L0 3.4',                                  // ! (stroke)
    'new-enemy': 'M-4 0 Q0 -4 4 0 Q0 4 -4 0 Z M0 -1.3 A1.3 1.3 0 1 0 0.01 -1.3', // oeil
    dot: 'M0 -1.6 A1.6 1.6 0 1 0 0.01 -1.6',
    // glyphes des moments clés
    skull: 'M-3.6 0 A3.6 3.6 0 1 1 3.6 0 L3.6 1.6 L2 1.6 L2 3.8 L-2 3.8 L-2 1.6 L-3.6 1.6 Z M-2.1 -0.6 A1 1 0 1 0 -0.1 -0.6 A1 1 0 1 0 -2.1 -0.6 Z M0.1 -0.6 A1 1 0 1 0 2.1 -0.6 A1 1 0 1 0 0.1 -0.6 Z',
    mech: 'M-2.5 -3.2 L2.5 -3.2 L2.5 0.6 L-2.5 0.6 Z M-1.5 0.6 L-2.6 4.2 M1.5 0.6 L2.6 4.2 M2.5 -1.6 L4.6 -1.6 M-2.5 -1.6 L-4.6 -1.6',
    hole: 'M0 0 A1 1 0 0 1 1.5 0.5 A2 2 0 0 1 -1 2.5 A3 3 0 0 1 -3.5 -1 A4 4 0 0 1 2 -3.8',
    cloud: 'M-4 2 A2 2 0 0 1 -3 -1.5 A2.5 2.5 0 0 1 1.5 -2.5 A2 2 0 0 1 4 1 A1.5 1.5 0 0 1 3 3 L-3 3 A1.2 1.2 0 0 1 -4 2 Z',
    jet: 'M0 -4.6 L1 -1 L4.6 1.5 L4.6 2.6 L1 1.6 L0.8 3.4 L2 4.6 L-2 4.6 L-0.8 3.4 L-1 1.6 L-4.6 2.6 L-4.6 1.5 L-1 -1 Z',
    firework: 'M0 -4.5 L0 -1.5 M0 1.5 L0 4.5 M-4.5 0 L-1.5 0 M1.5 0 L4.5 0 M-3.2 -3.2 L-1.1 -1.1 M1.1 1.1 L3.2 3.2 M3.2 -3.2 L1.1 -1.1 M-1.1 1.1 L-3.2 3.2',
    station: 'M-1.3 -1.3 L1.3 -1.3 L1.3 1.3 L-1.3 1.3 Z M-4.6 -1.4 L-4.6 1.4 L-1.3 1.4 M-4.6 -1.4 L-1.3 -1.4 M4.6 -1.4 L4.6 1.4 L1.3 1.4 M4.6 -1.4 L1.3 -1.4 M0 -1.3 L0 -3.8',
    ship: 'M-4.6 1 Q0 -4.2 4.6 1 Q0 2.8 -4.6 1 Z',
    wave: 'M1.2 -1.6 A2 2 0 0 1 1.2 1.6 M-0.6 -3.2 A4 4 0 0 1 -0.6 3.2 M-2.6 -4.4 A6 6 0 0 1 -2.6 4.4',
    swarm: 'M-4.5 -3.5 L-2 -2.5 L-4.5 -1.5 Z M0 -4.5 L2.5 -3.5 L0 -2.5 Z M-1.5 -0.5 L1 0.5 L-1.5 1.5 Z M2 1 L4.5 2 L2 3 Z M-4.5 2.5 L-2 3.5 L-4.5 4.5 Z',
    hive: 'M0 -4.5 L3.9 -2.25 L3.9 2.25 L0 4.5 L-3.9 2.25 L-3.9 -2.25 Z M0 -1.8 L1.56 -0.9 L1.56 0.9 L0 1.8 L-1.56 0.9 L-1.56 -0.9 Z',
    flame: 'M0 -4.6 Q3.6 -1 2.6 2 Q1.8 4.6 0 4.6 Q-1.8 4.6 -2.6 2 Q-3 0 -1 -1.6 Q-1 0.5 0 0.8 Q0.6 -2 0 -4.6 Z',
    beam: 'M1.6 -4.6 L-1.6 0 L1.6 0 L-1.6 4.6',
    assault: 'M-3.6 0 L0 -3.2 L3.6 0 M-3.6 3.8 L0 0.6 L3.6 3.8',
    vortex: 'M0 -0.5 A0.8 0.8 0 1 1 -0.8 0.6 A2 2 0 0 1 1.8 -1.6 A3 3 0 0 1 -1.5 3.6 A4.2 4.2 0 0 1 -3.9 -2',
    pierce: 'M-4.6 4.6 L4.2 -4.2 M4.2 -4.2 L1.2 -4.2 M4.2 -4.2 L4.2 -1.2 M-2.4 0 A2.4 2.4 0 1 0 2.4 0 A2.4 2.4 0 1 0 -2.4 0',
  };
  HD.GLYPH_FILLED = { victory: 1, defense: 1, destruction: 1, dot: 1, skull: 1, cloud: 1, jet: 1, ship: 1, swarm: 1, flame: 1 };
  // petite icône SVG autonome (timeline, fenêtres)
  HD.glyphSvg = function (key, color, size) {
    const d = HD.GLYPHS[key] || HD.GLYPHS.dot, f = HD.GLYPH_FILLED[key];
    return `<svg viewBox="-6 -6 12 12" width="${size || 14}" height="${size || 14}" aria-hidden="true"><path d="${d}" fill-rule="evenodd" ${f ? `fill="${color}"` : `fill="none" stroke="${color}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"`}/></svg>`;
  };
  // couleur d'un Major Order selon la faction ciblée
  HD.moColor = (ev) => ({ Terminids: '#ffb000', Automaton: '#ff4a3d', Illuminate: '#a873ff' }[ev.faction] || '#ffe81f');

  /* ---------- Dates ---------- */
  HD.IG_OFFSET = 160; // calendrier in-game = IRL + 160 ans
  HD.MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
  HD.MONTHS_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  HD.DAY = 86400000;
  HD.parse = (s) => { const [y, m, d] = s.split('-').map(Number); return Date.UTC(y, (m || 1) - 1, d || 1); };
  HD.pad = (n) => String(n).padStart(2, '0');
  HD.fmtIRL = (t) => { const d = new Date(t); return `${HD.MONTHS_LONG[d.getUTCMonth()]} ${d.getUTCDate()}, ${d.getUTCFullYear()}`; };
  HD.fmtIG = (t) => { const d = new Date(t); return `${HD.pad(d.getUTCDate())}.${HD.pad(d.getUTCMonth() + 1)}.${d.getUTCFullYear() + HD.IG_OFFSET}`; };
  HD.fmtShort = (t) => { const d = new Date(t); return `${HD.pad(d.getUTCDate())}/${HD.pad(d.getUTCMonth() + 1)}/${String(d.getUTCFullYear()).slice(2)}`; };

  HD.esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /* ---------- Emblème (même fichier que l'icône de page) ---------- */
  HD.EMBLEM = '<img src="img/logo.svg" alt="">';

  /* ---------- Barre de navigation commune ---------- */
  HD.renderTopbar = function (active, extraHtml) {
    const links = [
      ['pre-hd1.html', 'pre', 'Before the War'],
      ['hd1.html', 'hd1', '1st War (2084)'],
      ['index.html', 'war', '2nd War (2184+)'],
    ];
    const el = document.createElement('header');
    el.className = 'topbar';
    el.innerHTML = `
      <a class="brand" href="index.html">${HD.EMBLEM}
        <span class="brand-txt"><b>GALACTIC ARCHIVES</b><small>MINISTRY OF TRUTH // CITIZEN ACCESS</small></span></a>
      <nav class="nav">${links.map(([h, k, l]) => `<a href="${h}" class="${k === active ? 'active' : ''}">${l}</a>`).join('')}</nav>
      ${extraHtml || ''}`;
    document.body.prepend(el);
    return el;
  };
})();
