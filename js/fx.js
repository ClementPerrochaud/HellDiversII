/* Effets animés de la carte (dessinés en coordonnées écran sur le canvas).
   Chaque moment clé a son propre effet : HD.FX[type](ctx, a)
   a = { x, y : position écran du lieu principal · r : rayon de la planète (px) · T : horloge (ms)
         prog : avancement du moment (0 → 1) · color · pts : positions écran de tous les lieux
         P(nom) : position écran d'une planète · fx : paramètres du moment } */
(function () {
  const HD = window.HD;
  const TAU = Math.PI * 2;
  const rnd = (n) => { const s = Math.sin(n * 12.9898 + 78.233) * 43758.5453; return s - Math.floor(s); };
  const glyphPaths = {};
  function glyph(ctx, key, x, y, size, col, rot) {
    const d = HD.GLYPHS[key]; if (!d) return;
    const p = glyphPaths[key] || (glyphPaths[key] = new Path2D(d));
    ctx.save(); ctx.translate(x, y); if (rot) ctx.rotate(rot); ctx.scale(size / 10, size / 10);
    if (HD.GLYPH_FILLED[key]) { ctx.fillStyle = col; ctx.fill(p, 'evenodd'); }
    else { ctx.strokeStyle = col; ctx.lineWidth = 1.6; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.stroke(p); }
    ctx.restore();
  }
  HD.drawGlyph = glyph;
  function ring(ctx, x, y, r, col, lw, alpha) {
    if (r <= 0 || alpha <= 0) return;
    ctx.globalAlpha = Math.min(1, alpha); ctx.strokeStyle = col; ctx.lineWidth = lw;
    ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.stroke(); ctx.globalAlpha = 1;
  }
  function pulses(ctx, a, col, period, n, maxR, lw) {
    for (let i = 0; i < n; i++) { const ph = (a.T / period + i / n) % 1; ring(ctx, a.x, a.y, a.r + ph * maxR, col, lw || 2, (1 - ph) * 0.85); }
  }
  function glow(ctx, x, y, r, inner, outer) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, inner); g.addColorStop(1, outer);
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
  }
  function arrow(ctx, x1, y1, x2, y2, col, T, lw, stopShort) {
    const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy) || 1, ux = dx / len, uy = dy / len;
    const ex = x2 - ux * (stopShort || 0), ey = y2 - uy * (stopShort || 0);
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(0,0,0,.65)'; ctx.lineWidth = (lw || 2.6) + 3; ctx.setLineDash([]);
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(ex, ey); ctx.stroke();
    ctx.strokeStyle = col; ctx.lineWidth = lw || 2.6; ctx.setLineDash([9, 6]); ctx.lineDashOffset = -T / 40;
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(ex, ey); ctx.stroke();
    ctx.setLineDash([]); ctx.lineDashOffset = 0;
    ctx.fillStyle = col; ctx.beginPath();
    ctx.moveTo(ex + ux * 3, ey + uy * 3); ctx.lineTo(ex - ux * 10 - uy * 6, ey - uy * 10 + ux * 6); ctx.lineTo(ex - ux * 10 + uy * 6, ey - uy * 10 - ux * 6);
    ctx.closePath(); ctx.fill();
  }
  HD.drawArrow = arrow;
  function dirTo(ax, ay, bx, by) { return Math.atan2(by - ay, bx - ax); }

  HD.FX = {
    burst(ctx, a) {
      pulses(ctx, a, a.color, 1800, 3, a.r * 5);
      ctx.save(); ctx.translate(a.x, a.y); ctx.rotate(a.T / 2000);
      ctx.setLineDash([6, 5]); ring(ctx, 0, 0, a.r + 9, a.color, 2, 0.9); ctx.restore(); ctx.setLineDash([]);
    },
    /* Malevelon Creek : la « rivière » rouge qui serpente autour de la planète et s'écoule sans fin,
       un cœur qui bat (double battement) et un crâne qui tourne lentement en orbite. */
    creek(ctx, a) {
      const T = a.T, R = a.r * 2.5 + 6;
      // battement de cœur « lub-dub » toutes les 1,6 s
      const ph = (T % 1600) / 1600, beat = Math.max(Math.exp(-Math.pow((ph - 0.05) / 0.05, 2)), 0.7 * Math.exp(-Math.pow((ph - 0.22) / 0.05, 2)));
      glow(ctx, a.x, a.y, R * (1.25 + 0.15 * beat), `rgba(150,20,14,${0.28 + 0.25 * beat})`, 'rgba(150,20,14,0)');
      // le méandre : un anneau ondulé, épais et sombre, parcouru par un courant clair
      const path = (lobes, amp, rot, rr) => {
        ctx.beginPath();
        for (let i = 0; i <= 96; i++) {
          const t = (i / 96) * TAU, rad = rr * (1 + amp * Math.sin(lobes * t + rot));
          const x = a.x + Math.cos(t) * rad, y = a.y + Math.sin(t) * rad;
          i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
        }
        ctx.closePath();
      };
      ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
      path(5, 0.13, T / 2400, R);
      ctx.strokeStyle = 'rgba(30,0,0,.6)'; ctx.lineWidth = 8; ctx.stroke();
      ctx.strokeStyle = `rgba(255,74,61,${0.55 + 0.3 * beat})`; ctx.lineWidth = 2.2; ctx.setLineDash([14, 10]); ctx.lineDashOffset = -T / 45; ctx.stroke();
      // un affluent plus fin, décalé, qui coule dans l'autre sens
      path(7, 0.09, -T / 3100 + 1.3, R * 1.32);
      ctx.strokeStyle = 'rgba(255,74,61,.28)'; ctx.lineWidth = 1; ctx.setLineDash([4, 9]); ctx.lineDashOffset = T / 60; ctx.stroke();
      ctx.setLineDash([]); ctx.lineDashOffset = 0;
      // le crâne en orbite lente
      const an = -T / 5200, sx = a.x + Math.cos(an) * R * 1.32, sy = a.y + Math.sin(an) * R * 1.32;
      ctx.fillStyle = 'rgba(0,0,0,.8)'; ctx.beginPath(); ctx.arc(sx, sy, 10, 0, TAU); ctx.fill();
      glyph(ctx, 'skull', sx, sy, 14, `rgba(255,74,61,${0.75 + 0.25 * beat})`);
      ctx.restore();
    },
    supercolony(ctx, a) {
      const R = a.r * 2.8 * (1 + 0.08 * Math.sin(a.T / 300));
      glow(ctx, a.x, a.y, R * 1.6, 'rgba(255,150,0,.45)', 'rgba(120,40,140,0)');
      ctx.save(); ctx.translate(a.x, a.y); ctx.rotate(a.T / 4000);
      for (let i = 0; i < 6; i++) { const an = i / 6 * TAU; glyph(ctx, 'hive', Math.cos(an) * R, Math.sin(an) * R, a.r * 0.9, `rgba(255,190,60,${0.55 + 0.35 * Math.sin(a.T / 250 + i)})`); }
      ctx.restore();
      pulses(ctx, a, '#ffb000', 1600, 2, a.r * 5);
    },
    collapse(ctx, a) {
      if (a.prog < 0.1) glow(ctx, a.x, a.y, a.r * (3 + a.prog * 40), `rgba(255,255,255,${1 - a.prog / 0.1})`, 'rgba(255,200,120,0)');
      for (let i = 0; i < 4; i++) { const ph = (a.T / 1000 + i / 4) % 1; ring(ctx, a.x, a.y, (1 - ph) * a.r * 8, '#ffb05a', 2, ph * 0.9); }
    },
    gloom(ctx, a) {
      // spores dérivant autour des mondes engloutis (le nuage lui-même est dessiné en permanence par la carte)
      a.pts.forEach(([x, y], j) => {
        for (let i = 0; i < 14; i++) {
          const ph = (a.T / 6000 + rnd(i + j * 31)) % 1, an = rnd(i * 3 + j) * TAU + ph;
          const d = a.r * (1 + ph * 6);
          ctx.globalAlpha = Math.sin(ph * Math.PI) * 0.8; ctx.fillStyle = '#e0a050';
          ctx.beginPath(); ctx.arc(x + Math.cos(an) * d, y + Math.sin(an) * d, 1.6, 0, TAU); ctx.fill();
        }
      });
      ctx.globalAlpha = 1;
    },
    jets(ctx, a) {
      const pts = a.pts; if (pts.length < 1) return;
      const path = pts.length > 1 ? pts : [[pts[0][0] - 80, pts[0][1] - 40], pts[0]];
      const seg = []; let tot = 0;
      for (let i = 0; i < path.length - 1; i++) { const l = Math.hypot(path[i + 1][0] - path[i][0], path[i + 1][1] - path[i][1]); seg.push(l); tot += l; }
      const at = (s) => { let d = s * tot; for (let i = 0; i < seg.length; i++) { if (d <= seg[i] || i === seg.length - 1) { const f = seg[i] ? Math.min(1, d / seg[i]) : 0; return [path[i][0] + (path[i + 1][0] - path[i][0]) * f, path[i][1] + (path[i + 1][1] - path[i][1]) * f, Math.atan2(path[i + 1][1] - path[i][1], path[i + 1][0] - path[i][0])]; } d -= seg[i]; } return path[0]; };
      ctx.strokeStyle = 'rgba(255,74,61,.25)'; ctx.lineWidth = 1.5; ctx.setLineDash([2, 6]);
      ctx.beginPath(); path.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.stroke(); ctx.setLineDash([]);
      for (let i = 0; i < 7; i++) {
        const s = (a.T / 3200 + i / 7) % 1, [x, y, an] = at(s), [tx, ty] = at(Math.max(0, s - 0.05));
        ctx.globalAlpha = Math.sin(s * Math.PI);
        ctx.strokeStyle = 'rgba(255,140,80,.8)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(x, y); ctx.stroke();
        glyph(ctx, 'jet', x, y, 13, '#ff4a3d', an + Math.PI / 2);
      }
      ctx.globalAlpha = 1;
      a.pts.forEach(([x, y]) => pulses(ctx, { ...a, x, y }, '#ff4a3d', 1500, 2, a.r * 3));
    },
    fireworks(ctx, a) {
      const cols = ['#ffe81f', '#4fb9e3', '#ffffff', '#ff4a3d'];
      for (let j = 0; j < 5; j++) {
        const cyc = 1600, tt = a.T + j * 320, ph = (tt / cyc) % 1, id = Math.floor(tt / cyc) * 5 + j;
        const cx = a.x + (rnd(id) - 0.5) * a.r * 7, cy = a.y + (rnd(id + 1) - 0.5) * a.r * 6;
        ctx.fillStyle = cols[Math.floor(rnd(id + 2) * 4)]; ctx.globalAlpha = 1 - ph;
        for (let k = 0; k < 12; k++) { const an = k / 12 * TAU, d = ph * a.r * 2.6; ctx.beginPath(); ctx.arc(cx + Math.cos(an) * d, cy + Math.sin(an) * d + ph * ph * 8, 1.8, 0, TAU); ctx.fill(); }
      }
      ctx.globalAlpha = 1;
    },
    station(ctx, a) { pulses(ctx, a, '#ffe81f', 2000, 3, a.r * 4); },
    arrival(ctx, a) {
      a.pts.forEach(([x, y], j) => {
        for (let i = 0; i < 3; i++) { const ph = (a.T / 1300 + i / 3) % 1; ring(ctx, x, y, a.r * (0.6 + ph * 3), '#a873ff', 2, (1 - ph) * 0.9); }
        for (let i = 0; i < 4; i++) {
          const ph = (a.T / 2600 + i / 4 + j * 0.13) % 1, base = -2.3 + i * 0.5 + j, d = (1 - ph) * a.r * 9 + a.r;
          const sx = x + Math.cos(base) * d, sy = y + Math.sin(base) * d;
          ctx.globalAlpha = Math.min(1, ph * 3) * (1 - ph * 0.3);
          ctx.strokeStyle = 'rgba(168,115,255,.5)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx + Math.cos(base) * 16, sy + Math.sin(base) * 16); ctx.stroke();
          glyph(ctx, 'ship', sx, sy, 12, '#c9a8ff', base - Math.PI / 2);
        }
        ctx.globalAlpha = 1;
      });
    },
    shatter(ctx, a) {
      const p = a.prog;
      if (p < 0.15) glow(ctx, a.x, a.y, a.r * (2 + p * 50), `rgba(255,255,255,${1 - p / 0.15})`, 'rgba(255,170,90,0)');
      ctx.strokeStyle = 'rgba(255,230,200,.75)'; ctx.lineWidth = 1.4;
      for (let i = 0; i < 6; i++) {
        const an = rnd(i + 5) * TAU; let x = a.x, y = a.y; ctx.beginPath(); ctx.moveTo(x, y);
        for (let s = 1; s <= 3; s++) { const aa = an + (rnd(i * 7 + s) - 0.5) * 0.9, d = a.r * 0.6; x += Math.cos(aa) * d; y += Math.sin(aa) * d; ctx.lineTo(x, y); }
        ctx.stroke();
      }
      for (let i = 0; i < 18; i++) {
        const ph = (a.T / 3200 + rnd(i)) % 1, an = rnd(i + 40) * TAU, d = a.r * (1.1 + ph * 4.5);
        ctx.globalAlpha = 1 - ph; ctx.fillStyle = i % 3 ? '#d9cfc4' : '#ffb05a';
        ctx.save(); ctx.translate(a.x + Math.cos(an) * d, a.y + Math.sin(an) * d); ctx.rotate(ph * 6 + i); ctx.fillRect(-2, -1.2, 4, 2.4); ctx.restore();
      }
      ctx.globalAlpha = 1;
      pulses(ctx, a, '#ffffff', 2200, 2, a.r * 4, 1.5);
    },
    gravity(ctx, a) {
      for (let i = 0; i < 4; i++) { const ph = (a.T / 1500 + i / 4) % 1; ring(ctx, a.x, a.y, a.r + ph * a.r * 10, '#7fd6ff', 2, (1 - ph) * 0.8); }
      const t = a.fx.to && a.P(a.fx.to);
      if (t) arrow(ctx, a.x, a.y, t[0], t[1], '#7fd6ff', a.T, 2.2, a.r * 1.6);
    },
    host(ctx, a) {
      const f = a.fx.from && a.P(a.fx.from), t = a.fx.to && a.P(a.fx.to); if (!f || !t) return;
      const dx = t[0] - f[0], dy = t[1] - f[1], len = Math.hypot(dx, dy) || 1, nx = -dy / len, ny = dx / len;
      const cx = (f[0] + t[0]) / 2 + nx * len * 0.18, cy = (f[1] + t[1]) / 2 + ny * len * 0.18;
      const bez = (s) => [(1 - s) * (1 - s) * f[0] + 2 * (1 - s) * s * cx + s * s * t[0], (1 - s) * (1 - s) * f[1] + 2 * (1 - s) * s * cy + s * s * t[1]];
      ctx.strokeStyle = 'rgba(168,115,255,.18)'; ctx.lineWidth = 16; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(f[0], f[1]); ctx.quadraticCurveTo(cx, cy, t[0], t[1]); ctx.stroke();
      for (let i = 0; i < 48; i++) {
        const s = (a.T / 6000 + rnd(i)) % 1, [x, y] = bez(s), [x2, y2] = bez(Math.min(1, s + 0.01));
        const j = (rnd(i + 9) - 0.5) * 30 * Math.sin(s * Math.PI);
        ctx.globalAlpha = Math.sin(s * Math.PI);
        glyph(ctx, 'ship', x + nx * j, y + ny * j, 8, '#c9a8ff', dirTo(x, y, x2, y2) + Math.PI / 2);
      }
      ctx.globalAlpha = 1;
      ring(ctx, f[0], f[1], a.r * 2 + 4 * Math.sin(a.T / 200), '#a873ff', 2, 0.8);
    },
    siege(ctx, a) {
      ring(ctx, a.x, a.y, a.r * 2.4, '#4fb9e3', 3, 0.45 + 0.3 * Math.sin(a.T / 250));
      const R = a.r * 4.4;
      for (let i = 0; i < 12; i++) {
        const an = i / 12 * TAU + a.T / 7000, sx = a.x + Math.cos(an) * R, sy = a.y + Math.sin(an) * R;
        glyph(ctx, 'ship', sx, sy, 11, '#c9a8ff', an + Math.PI);
        if (rnd(Math.floor(a.T / 260) + i * 13) > 0.8) {
          ctx.strokeStyle = 'rgba(200,160,255,.9)'; ctx.lineWidth = 1.6;
          const ex = a.x + Math.cos(an) * a.r * 2.4, ey = a.y + Math.sin(an) * a.r * 2.4;
          ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(ex, ey); ctx.stroke();
          glow(ctx, ex, ey, 7, 'rgba(255,255,255,.9)', 'rgba(79,185,227,0)');
        }
      }
    },
    hive(ctx, a) {
      ctx.save(); ctx.translate(a.x, a.y); ctx.rotate(-a.T / 5000);
      for (let i = 0; i < 6; i++) { const an = i / 6 * TAU; glyph(ctx, 'hive', Math.cos(an) * a.r * 2.3, Math.sin(an) * a.r * 2.3, a.r * 1.1, `rgba(255,176,0,${0.5 + 0.4 * Math.sin(a.T / 300 + i)})`); }
      ctx.restore();
      pulses(ctx, a, '#ffe81f', 1700, 2, a.r * 4);
    },
    beam(ctx, a) {
      const f = a.fx.from && a.P(a.fx.from); if (!f) return;
      const fl = 0.75 + 0.25 * Math.sin(a.T / 35);
      ctx.lineCap = 'round';
      ctx.strokeStyle = `rgba(255,232,31,${0.25 * fl})`; ctx.lineWidth = 12; ctx.beginPath(); ctx.moveTo(f[0], f[1]); ctx.lineTo(a.x, a.y); ctx.stroke();
      ctx.strokeStyle = `rgba(255,255,230,${fl})`; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(f[0], f[1]); ctx.lineTo(a.x, a.y); ctx.stroke();
      glow(ctx, a.x, a.y, a.r * (2 + 0.4 * Math.sin(a.T / 60)), 'rgba(255,255,255,.95)', 'rgba(255,232,31,0)');
      pulses(ctx, a, '#ffffff', 1200, 3, a.r * 4);
    },
    assault(ctx, a) {
      (a.fx.from || []).forEach((n) => { const s = a.P(n); if (s) arrow(ctx, s[0], s[1], a.x, a.y, '#ffe81f', a.T, 2.6, a.r * 1.8); });
      glow(ctx, a.x, a.y, a.r * 3.5, 'rgba(255,74,61,.45)', 'rgba(255,74,61,0)');
      ctx.save(); ctx.translate(a.x, a.y); ctx.rotate(a.T / 3000);
      ctx.strokeStyle = '#ff4a3d'; ctx.lineWidth = 2; const s = a.r * 2.1; ctx.strokeRect(-s, -s, s * 2, s * 2); ctx.restore();
      pulses(ctx, a, '#ffe81f', 1400, 2, a.r * 3);
    },
    vortex(ctx, a) {
      glow(ctx, a.x, a.y, a.r * 4.5, 'rgba(0,0,0,.85)', 'rgba(60,20,140,0)');
      ctx.lineWidth = 2; ctx.lineCap = 'round';
      for (let j = 0; j < 3; j++) {
        ctx.strokeStyle = 'rgba(150,100,255,.75)'; ctx.beginPath();
        for (let s = 0; s <= 1.0001; s += 0.05) { const an = j * TAU / 3 + a.T / 1400 + s * 4.2, r = a.r * (0.6 + s * 3.6); const x = a.x + Math.cos(an) * r, y = a.y + Math.sin(an) * r; s ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
        ctx.stroke();
      }
    },
    piercer(ctx, a) {
      const f = a.fx.from && a.P(a.fx.from);
      const vr = a.r * 4.5 * Math.max(0, 1 - a.prog);
      if (vr > 2) glow(ctx, a.x, a.y, vr, 'rgba(0,0,0,.8)', 'rgba(60,20,140,0)');
      if (f) arrow(ctx, f[0], f[1], a.x, a.y, '#ffe81f', a.T, 3, a.r * 1.4);
      for (let i = 0; i < 3; i++) { const ph = (a.T / 1200 + i / 3) % 1; ring(ctx, a.x, a.y, a.r + ph * a.r * 5, '#ffffff', 2, (1 - ph)); }
    },
  };

  /* ---------- sprites pré-rendus (Gloom, Void, disque d'accrétion) ---------- */
  function sprite(size, fn) { const c = document.createElement('canvas'); c.width = c.height = size; fn(c.getContext('2d'), size); return c; }
  HD.FXSPRITES = {
    gloom: sprite(256, (g, S) => {
      // nuage de spores : brun-vert sombre et opaque (il « avale » la lumière), liseré ocre
      const blob = (x, y, r, c0, c1) => { const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, c0); gr.addColorStop(1, c1 || 'rgba(60,45,20,0)'); g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); };
      blob(128, 128, 124, 'rgba(150,105,45,.5)', 'rgba(150,105,45,0)');
      for (let i = 0; i < 12; i++) { const an = rnd(i) * TAU, d = rnd(i + 20) * 62; blob(128 + Math.cos(an) * d, 128 + Math.sin(an) * d, 34 + rnd(i + 40) * 40, `rgba(${45 + rnd(i + 3) * 25 | 0},${38 + rnd(i + 5) * 18 | 0},${18 + rnd(i + 6) * 10 | 0},.75)`); }
      blob(128, 128, 70, 'rgba(18,14,8,.6)');
      g.fillStyle = 'rgba(230,170,80,.55)';
      for (let i = 0; i < 70; i++) { const an = rnd(i + 100) * TAU, d = Math.sqrt(rnd(i + 200)) * 100; g.beginPath(); g.arc(128 + Math.cos(an) * d, 128 + Math.sin(an) * d, 0.8 + rnd(i + 300) * 1.4, 0, TAU); g.fill(); }
    }),
    void: sprite(256, (g) => {
      const gr = g.createRadialGradient(128, 128, 0, 128, 128, 126);
      gr.addColorStop(0, 'rgba(0,0,0,.95)'); gr.addColorStop(0.55, 'rgba(10,0,25,.85)'); gr.addColorStop(0.78, 'rgba(110,60,230,.45)'); gr.addColorStop(1, 'rgba(110,60,230,0)');
      g.fillStyle = gr; g.beginPath(); g.arc(128, 128, 126, 0, TAU); g.fill();
      g.strokeStyle = 'rgba(170,130,255,.35)'; g.lineWidth = 3;
      for (let j = 0; j < 4; j++) { g.beginPath(); for (let s = 0; s <= 1; s += 0.04) { const an = j * TAU / 4 + s * 3.5, r = 20 + s * 90; const x = 128 + Math.cos(an) * r, y = 128 + Math.sin(an) * r; s ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke(); }
    }),
    disk: sprite(256, (g) => {
      const gr = g.createRadialGradient(128, 128, 0, 128, 128, 126);
      gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(0.22, 'rgba(0,0,0,0)'); gr.addColorStop(0.3, 'rgba(255,240,200,.95)');
      gr.addColorStop(0.45, 'rgba(255,170,70,.75)'); gr.addColorStop(0.7, 'rgba(255,90,30,.3)'); gr.addColorStop(1, 'rgba(255,60,20,0)');
      g.fillStyle = gr; g.beginPath(); g.arc(128, 128, 126, 0, TAU); g.fill();
      g.strokeStyle = 'rgba(255,220,160,.5)'; g.lineWidth = 2;
      for (let j = 0; j < 7; j++) { const r = 45 + j * 10; g.beginPath(); g.arc(128, 128, r, rnd(j) * TAU, rnd(j) * TAU + 1.6 + rnd(j + 9)); g.stroke(); }
    }),
  };
})();
