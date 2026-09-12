/* app.js — gallery: grid, filters, modal */
(function () {
  'use strict';
  const CATS = { texture: '質感', control: '操作', nav: 'ナビ', info: '情報', feedback: '反応' };
  const parts = UI.parts.slice().sort((a, b) => a.num - b.num);
  const grid = document.getElementById('grid');
  const instances = new Map();
  const pad = (n) => String(n).padStart(2, '0');

  /* ---------- build grid ---------- */
  const io = new IntersectionObserver((entries) => {
    for (const en of entries) {
      const inst = instances.get(en.target);
      if (inst) inst.ctx.setVisible(en.isIntersecting);
    }
  }, { rootMargin: '80px 0px' });

  for (const p of parts) {
    const card = UI.el('article', { class: 'card', 'data-cat': p.cat, 'data-id': p.id });
    const stage = UI.el('div', { class: 'card-stage' + (p.stage === 'light' ? ' light' : '') });
    card.append(
      UI.el('div', { class: 'card-head' }, [
        UI.el('span', { class: 'card-num', text: pad(p.num) }),
        UI.el('h3', { class: 'card-title', html: `${p.name}<small>${p.en}</small>` }),
        UI.el('span', { class: 'card-cat', text: CATS[p.cat] }),
      ]),
      stage,
      UI.el('div', { class: 'card-foot' }, [
        UI.el('p', { class: 'card-desc', text: p.desc }),
        UI.el('button', {
          class: 'card-zoom', type: 'button', 'aria-label': `${p.name} を拡大`,
          html: '<svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M7 1h4v4M11 1 6.5 5.5M5 11H1V7M1 11l4.5-4.5"/></svg>拡大',
          onclick: () => openModal(p),
        }),
      ])
    );
    grid.append(card);
    const inst = UI.mount(p, stage);
    instances.set(stage, inst);
    io.observe(stage);
  }

  /* ---------- filters ---------- */
  const chips = Array.from(document.querySelectorAll('.chip'));
  const glider = document.querySelector('.chip-glider');
  const gx = new UI.Spring({ stiffness: 260, damping: 26 });
  const gw = new UI.Spring({ stiffness: 260, damping: 26 });
  gx.onUpdate = (v) => (glider.style.transform = `translateX(${v}px)`);
  gw.onUpdate = (v) => (glider.style.width = v + 'px');
  for (const c of chips) {
    const cat = c.dataset.cat;
    const n = cat === 'all' ? parts.length : parts.filter((p) => p.cat === cat).length;
    c.querySelector('.count').textContent = n;
  }
  let current = 'all';
  function moveGlider(chip, instant) {
    const x = chip.offsetLeft, w = chip.offsetWidth;
    if (instant) { gx.jump(x); gw.jump(w); } else { gx.set(x); gw.set(w); }
  }
  function setFilter(cat) {
    current = cat;
    for (const c of chips) {
      const on = c.dataset.cat === cat;
      c.classList.toggle('is-active', on);
      c.setAttribute('aria-selected', on);
      if (on) moveGlider(c);
    }
    const cards = Array.from(grid.children);
    for (const card of cards) {
      const show = cat === 'all' || card.dataset.cat === cat;
      const was = !card.classList.contains('is-hidden');
      card.classList.toggle('is-hidden', !show);
      if (show && !was) {
        card.classList.add('is-enter');
        requestAnimationFrame(() => requestAnimationFrame(() => card.classList.remove('is-enter')));
      }
    }
    if (location.hash.startsWith('#cat=') || cat !== 'all') history.replaceState(null, '', cat === 'all' ? location.pathname : '#cat=' + cat);
  }
  chips.forEach((c) => c.addEventListener('click', () => setFilter(c.dataset.cat)));
  document.querySelector('.filters-inner').addEventListener('keydown', (e) => {
    const i = chips.findIndex((c) => c.classList.contains('is-active'));
    if (e.key === 'ArrowRight') { chips[(i + 1) % chips.length].focus(); setFilter(chips[(i + 1) % chips.length].dataset.cat); }
    if (e.key === 'ArrowLeft') { chips[(i - 1 + chips.length) % chips.length].focus(); setFilter(chips[(i - 1 + chips.length) % chips.length].dataset.cat); }
  });
  const initial = (location.hash.match(/cat=(\w+)/) || [])[1];
  moveGlider(chips[0], true);
  if (initial && CATS[initial]) setFilter(initial);
  window.addEventListener('resize', () => moveGlider(chips.find((c) => c.classList.contains('is-active')), true));

  /* ---------- modal ---------- */
  const modal = document.getElementById('modal');
  const mstage = document.getElementById('modal-stage');
  let mInst = null, mPart = null, lastFocus = null;
  function fitFont(p) {
    const r = mstage.getBoundingClientRect();
    const w = r.width || window.innerWidth * 0.9, h = r.height || window.innerHeight * 0.6;
    const px = Math.min((w - 24) / p.size[0], (h - 24) / p.size[1]);
    return UI.clamp(px, 9, 24);
  }
  function mountModal(p) {
    if (mInst) { mInst.destroy(); mInst = null; }
    mPart = p;
    document.getElementById('modal-num').textContent = pad(p.num);
    document.getElementById('modal-title').textContent = p.name;
    document.getElementById('modal-desc').textContent = p.desc;
    document.getElementById('modal-hint').textContent = p.hint || '';
    mstage.classList.toggle('light', p.stage === 'light');
    mstage.style.fontSize = fitFont(p) + 'px';
    mInst = UI.mount(p, mstage);
    history.replaceState(null, '', '#' + p.id);
  }
  function openModal(p) {
    lastFocus = document.activeElement;
    if (!modal.open) modal.showModal();
    mountModal(p);
    document.getElementById('modal-close').focus();
  }
  function closeModal() { if (modal.open) modal.close(); }
  modal.addEventListener('close', () => {
    if (mInst) { mInst.destroy(); mInst = null; }
    mPart = null;
    if (location.hash && !location.hash.startsWith('#cat=')) history.replaceState(null, '', location.pathname);
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  });
  modal.addEventListener('click', (e) => { if (e.target === modal) closeModal(); });
  document.getElementById('modal-close').addEventListener('click', closeModal);
  document.getElementById('modal-reset').addEventListener('click', () => mPart && mountModal(mPart));
  const step = (d) => { if (!mPart) return; const i = parts.indexOf(mPart); mountModal(parts[(i + d + parts.length) % parts.length]); };
  document.getElementById('modal-prev').addEventListener('click', () => step(-1));
  document.getElementById('modal-next').addEventListener('click', () => step(1));
  modal.addEventListener('keydown', (e) => {
    if (e.target !== modal && e.target.closest('.modal-stage')) return; // parts own their keys
    if (e.key === 'ArrowLeft' && e.altKey) step(-1);
    if (e.key === 'ArrowRight' && e.altKey) step(1);
  });
  let rt = 0;
  window.addEventListener('resize', () => { if (!mPart) return; clearTimeout(rt); rt = setTimeout(() => { mstage.style.fontSize = fitFont(mPart) + 'px'; }, 120); });
  const deep = parts.find((p) => '#' + p.id === location.hash);
  if (deep) openModal(deep);

  window.__gallery = { parts, instances, openModal, closeModal, setFilter, get modalInstance() { return mInst; } };
})();
