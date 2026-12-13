/* Rendu des pages d'archives (Avant la guerre / Helldivers I) */
(function () {
  const HD = window.HD, L = window.HD_LORE || {};
  const page = document.body.dataset.page; // 'pre' | 'hd1'
  HD.renderTopbar(page);
  const data = page === 'pre' ? L.preHD1 : L.hd1;
  const META = {
    pre: { kicker: 'FILE 0000-ALPHA // BEFORE 2044', title: 'Before the<br>First Galactic War' },
    hd1: { kicker: 'FILE 2044-2084 // HELLDIVERS I', title: 'The First<br>Galactic War' },
  }[page];
  const facColor = (f) => (f && HD.FACTIONS[f] ? HD.FACTIONS[f].color : '#ffe81f');
  const facKey = (name) => /bug|terminid/i.test(name) ? 'Terminids' : /cyborg/i.test(name) ? 'Cyborgs' : /illuminate/i.test(name) ? 'Illuminate' : 'Humans';
  const root = document.getElementById('lore');
  if (!data) { root.innerHTML = '<p class="empty">Data not found (data/lore.js).</p>'; return; }
  let html = `
    <section class="lore-hero">
      <div class="kicker">${META.kicker}</div>
      <h1>${META.title}</h1>
      <p>${HD.esc(data.intro)}</p>
    </section>`;
  if (data.factions && data.factions.length) {
    html += `<h2 class="section-h">The Enemies of Liberty</h2><div class="factions-grid">` +
      data.factions.map((f) => `<div class="f-card" style="--c:${facColor(facKey(f.name))}"><h3>${HD.esc(f.name)}</h3><p>${HD.esc(f.text)}</p></div>`).join('') + `</div>`;
  }
  html += `<h2 class="section-h">Official Chronology</h2><div class="chrono">` +
    data.entries.map((e) => `
      <div class="c-entry" style="--c:${facColor(e.faction)}">
        <div class="year">${HD.esc(e.year)}</div>
        <div class="c-card">
          <h3>${HD.esc(e.title)}</h3>
          <p>${HD.esc(e.text)}</p>
          ${e.irl ? `<div class="irl-note"><b>ARCHIVIST'S NOTE — OUT OF LORE</b>${HD.esc(e.irl)}</div>` : ''}
        </div>
      </div>`).join('') + `</div>`;
  if (data.irl) html += `<h2 class="section-h">The Game, in Real Life</h2><div class="irl-box"><b class="lbl">DECLASSIFIED FILE — OUT OF LORE</b>${HD.esc(data.irl)}</div>`;
  html += `<div class="footer-note">${page === 'hd1' ? '* According to the Ministry of Truth. ' : ''}SOURCES: ${(data.sources || []).map((s) => `<a href="${HD.esc(s)}" target="_blank" rel="noopener">${HD.esc(s.replace(/^https?:\/\//, ''))}</a>`).join(' · ')}
    <br>Unofficial fan site. Helldivers is a trademark of Arrowhead Game Studios / Sony Interactive Entertainment.
    <br><a href="${page === 'pre' ? 'hd1.html' : 'index.html'}">→ Next file: ${page === 'pre' ? 'the First Galactic War (Helldivers I)' : 'the Second Galactic War (Helldivers II)'}</a></div>`;
  root.innerHTML = html;
})();
