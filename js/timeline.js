/* Timeline graduée (IRL + in-game) :
   - piste des Major Orders (couleur = faction ciblée)
   - rangée des moments clés au-dessus
   - repères (mises à jour, warbonds) juste sous les dates */
(function () {
  const HD = window.HD;
  const PIN_COLORS = (HD.PIN_COLORS = { update: '#4fb9e3', warbond: '#e8e6df' });
  const NEAR = 135; // distance (px) à laquelle un repère s'ouvre en étiquette

  class Timeline {
    constructor(root, data, opts) {
      this.root = root;
      this.mos = data.mos; this.moments = data.moments; this.pins = data.pins;
      this.opts = opts;
      this.start = opts.start; this.end = opts.end;
      this.t = this.start;
      this.zoom = 1;
      this.scroll = root.querySelector('.tl-scroll');
      this.inner = root.querySelector('.tl-inner');
      this.axis = root.querySelector('.tl-axis');
      this.momEl = root.querySelector('.tl-moments');
      this.moEl = root.querySelector('.tl-mos');
      this.pinEl = root.querySelector('.tl-pins');
      this.cursor = root.querySelector('.tl-cursor');
      this.progress = root.querySelector('.tl-progress');
      this.items = { mo: this.mos, moment: this.moments, pin: this.pins };
      this.assignLanes();
      this.bind();
      this.layout();
      window.addEventListener('resize', () => this.layout());
      if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => this.layout()); // largeurs mesurées avec la bonne police
    }

    width() { return Math.max(this.scroll.clientWidth, this.scroll.clientWidth * this.zoom); }
    tToX(t) { const pad = 14; return pad + ((t - this.start) / (this.end - this.start)) * (this.width() - pad * 2); }
    xToT(x) { const pad = 14; return this.start + ((x - pad) / (this.width() - pad * 2)) * (this.end - this.start); }

    // Major Orders : un ordre seul prend toute la hauteur ; ceux qui se chevauchent se la partagent (3 rangées au plus)
    assignLanes() {
      let ends = [], group = [];
      const close = () => group.forEach((m) => (m._lanes = ends.length));
      this.mos.slice().sort((p, q) => p._t - q._t).forEach((m) => {
        if (ends.every((x) => x <= m._t)) { close(); ends = []; group = []; }
        let l = ends.findIndex((x) => x <= m._t);
        if (l < 0) l = ends.length < 3 ? ends.length : ends.indexOf(Math.min(...ends));
        ends[l] = m._end || m._t + HD.DAY; m._lane = l; group.push(m);
      });
      close();
    }

    layout() {
      const W = this.width();
      this.inner.style.width = W + 'px';
      let html = '';
      const s = new Date(this.start);
      const monthPx = (W / ((this.end - this.start) / HD.DAY)) * 30.4;
      for (let y = s.getUTCFullYear(), m = s.getUTCMonth(); Date.UTC(y, m, 1) <= this.end; m++) {
        if (m > 11) { m = 0; y++; }
        const t = Math.max(this.start, Date.UTC(y, m, 1)); // premier mois entamé : repère au bord gauche
        const isYear = m === 0;
        const showLbl = isYear || monthPx > 34 || (monthPx > 18 && m % 3 === 0);
        html += `<div class="tick${isYear ? ' year' : ''}" style="left:${this.tToX(t)}px">${showLbl ? `<span class="irl">${isYear ? y : HD.MONTHS[m]}${!isYear && monthPx > 70 ? ' ' + y : ''}</span><span class="ig">${isYear || monthPx > 50 ? (y + HD.IG_OFFSET) : ''}</span>` : ''}</div>`;
        if (monthPx > 220) for (let d = 8; d < 29; d += 7) html += `<div class="tick" style="left:${this.tToX(Date.UTC(y, m, d))}px;height:8px;opacity:.6"></div>`;
      }
      this.axis.innerHTML = html;
      this.render();
      this.setTime(this.t, true);
    }

    render() {
      // Major Orders
      const avail = this.scroll.clientHeight - this.moEl.offsetTop - 4; // les barres occupent tout le bas de la timeline
      const H = Math.max(30, avail);
      this.moEl.style.height = H + 'px';
      this.moEl.innerHTML = this.mos.map((m, i) => {
        const x = this.tToX(m._t), w = Math.max(3, this.tToX(m._end || m._t + HD.DAY) - x - 1); // 1 px d'air entre deux ordres qui se suivent
        const res = (m.mo && m.mo.result) || '', h = (H + 2) / m._lanes;
        return `<div class="tl-mo ${res}" data-k="mo" data-i="${i}" style="left:${x}px;width:${w}px;top:${(m._lane * h).toFixed(1)}px;--h:${(h - 2).toFixed(1)}px;--c:${HD.moColor(m)}">${w > 70 ? `<span>${HD.esc(m.title)}</span>` : ''}</div>`;
      }).join('');
      // moments clés : icône toujours, nom si la place le permet
      let lastRight = -1e9;
      const xs = this.moments.map((m) => this.tToX(m._t));
      this.momEl.innerHTML = this.moments.map((m, i) => {
        const x = xs[i];
        const lw = m.title.length * 6.6 + 8, next = i + 1 < xs.length ? xs[i + 1] - 13 : Infinity;
        const lbl = x - 11 > lastRight && x + 14 + lw < next;
        lastRight = lbl ? x + 14 + lw : x + 11;
        return `<div class="tl-mom" data-k="moment" data-i="${i}" style="left:${x}px;--c:${m.color}"><i>${HD.glyphSvg(m.icon, '#000', 13)}</i>${lbl ? `<span>${HD.esc(m.title)}</span>` : ''}</div>`;
      }).join('');
      // repères (mises à jour, warbonds) : simples traits, qui s'ouvrent en étiquettes à l'approche de la souris
      this.pinX = this.pins.map((p) => this.tToX(p._t));
      this.pinEl.innerHTML = this.pins.map((p, i) => `<div class="tl-pin" data-k="pin" data-i="${i}" style="left:${this.pinX[i]}px;--c:${PIN_COLORS[p.cat]}"><b><span>${HD.esc(p.tag || '')}</span></b></div>`).join('');
      this.pinEls = [...this.pinEl.children];
      this.pinW = this.pinEls.map((el) => Math.max(18, el.querySelector('span').offsetWidth + 10));
      this.placeTags();
      this.els = [...this.inner.querySelectorAll('[data-k]')].map((el) => [el, this.items[el.dataset.k][+el.dataset.i]]);
      this._past = null;
      this.markPast(this.t);
      if (this._active) this.setActiveIds(this._active);
    }

    // place des étiquettes : côte à côte, groupées autour de leurs vraies dates (fixe, elles ne bougent donc pas sous la souris)
    placeTags() {
      const g = [], left = (c) => Math.max(2, Math.min(this.width() - 2 - c.w, c.sum / c.ids.length - c.w / 2));
      this.pinX.forEach((x, i) => {
        let c = { ids: [i], sum: x, w: this.pinW[i] };
        while (g.length && left(g[g.length - 1]) + g[g.length - 1].w + 2 > left(c)) { const p = g.pop(); c = { ids: p.ids.concat(c.ids), sum: p.sum + c.sum, w: p.w + 2 + c.w }; }
        g.push(c);
      });
      this.tagX = [];
      g.forEach((c) => { let l = left(c); c.ids.forEach((i) => {
        this.tagX[i] = l + this.pinW[i] / 2; l += this.pinW[i] + 2;
        this.pinEls[i].style.setProperty('--dx', (this.tagX[i] - this.pinX[i]).toFixed(1) + 'px'); this.pinEls[i].style.setProperty('--w', this.pinW[i] + 'px');
      }); });
    }
    // ouvre les repères proches de la souris (x, y : position dans la timeline), les autres restent des traits
    approach(x, y) {
      const inY = y >= 0 && y <= 100;
      this.pinEls.forEach((el, i) => {
        const on = inY && Math.min(Math.abs(this.pinX[i] - x), Math.abs(this.tagX[i] - x)) <= NEAR;
        if (el._near !== on) { el._near = on; el.classList.toggle('near', on); }
      });
    }

    setTime(t, silent) {
      this.t = Math.max(this.start, Math.min(this.end, t));
      const x = this.tToX(this.t);
      this.cursor.style.transform = `translate3d(${x}px,0,0)`;
      this.progress.style.transform = `scaleX(${x / this.width()})`;
      if (this.zoom > 1) {
        const sl = this.scroll.scrollLeft, w = this.scroll.clientWidth;
        if (x < sl + 40 || x > sl + w - 60) this.scroll.scrollLeft = x - w * 0.3;
      }
      if (!silent && this.opts.onChange) this.opts.onChange(this.t);
    }

    markPast(t) {
      (this.els || []).forEach(([el, it]) => { const p = (it._end || it._t) < t; if (el._past !== p) { el._past = p; el.classList.toggle('past', p); } });
    }

    setActiveIds(ids) {
      this._active = ids;
      (this.els || []).forEach(([el, it]) => { const a = ids.has(it.id); if (el._act !== a) { el._act = a; el.classList.toggle('active', a); } });
    }

    setZoom(z, anchorT) {
      const at = anchorT != null ? anchorT : this.t;
      const relX = this.tToX(at) - this.scroll.scrollLeft;
      this.zoom = Math.max(1, Math.min(40, z));
      this.layout();
      this.scroll.scrollLeft = this.tToX(at) - relX;
      if (this.opts.onZoom) this.opts.onZoom(this.zoom);
    }

    itemOf(e) {
      const el = e.target.closest && e.target.closest('[data-k]');
      return el ? [el.dataset.k, this.items[el.dataset.k][+el.dataset.i]] : null;
    }

    bind() {
      let dragging = false;
      const tAt = (e) => { const r = this.inner.getBoundingClientRect(); return this.xToT(e.clientX - r.left); };
      this.scroll.addEventListener('pointerdown', (e) => {
        if (this.itemOf(e)) return; // géré par click
        dragging = true; this.scroll.setPointerCapture(e.pointerId);
        this.setTime(tAt(e));
      });
      this.scroll.addEventListener('pointermove', (e) => {
        if (dragging) this.setTime(tAt(e));
        const r = this.inner.getBoundingClientRect();
        this.approach(dragging ? -1e6 : e.clientX - r.left, dragging ? -1 : e.clientY - r.top);
        if (this.opts.onHover) { const it = !dragging && this.itemOf(e); this.opts.onHover(it ? it[1] : null, e, it ? it[0] : null); }
      });
      this.scroll.addEventListener('pointerleave', () => { this.approach(-1e6, -1); if (this.opts.onHover) this.opts.onHover(null); });
      this.scroll.addEventListener('pointerup', () => (dragging = false));
      this.scroll.addEventListener('click', (e) => {
        const it = this.itemOf(e);
        if (it && this.opts.onItemClick) this.opts.onItemClick(it[1], it[0]);
      });
      this.scroll.addEventListener('wheel', (e) => {
        if (e.ctrlKey || Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
          e.preventDefault();
          if (e.ctrlKey || e.altKey || this.zoom > 1 || e.deltaY < 0) this.setZoom(this.zoom * Math.pow(1.0018, -e.deltaY), tAt(e));
        }
      }, { passive: false });
    }
  }

  HD.Timeline = Timeline;
})();
