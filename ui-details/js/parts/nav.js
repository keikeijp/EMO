/* parts/nav.js — 13–18 ナビゲーション */
(function () {
  'use strict';
  const { el, svg, clamp } = UI;
  const ICON = {
    home: 'M3 10.5 12 3l9 7.5V21h-6v-6H9v6H3z', search: 'M11 4a7 7 0 1 1 0 14 7 7 0 0 1 0-14zm5.5 12.5L21 21',
    layers: 'M12 3l9 5-9 5-9-5 9-5zm-9 9 9 5 9-5M3 16l9 5 9-5', user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm-8 9a8 8 0 0 1 16 0',
    mail: 'M3 6h18v12H3zM3 7l9 6 9-6', star: 'M12 3l2.8 5.8 6.2.9-4.5 4.4 1.1 6.2L12 17.3 6.4 20.3l1.1-6.2L3 9.7l6.2-.9z',
    bolt: 'M13 2 4 14h6l-1 8 9-12h-6z', bell: 'M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 21h4',
    plus: 'M12 5v14M5 12h14', check: 'M5 12.5l4.5 4.5L19 7', x: 'M6 6l12 12M18 6 6 18',
    link: 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1',
    image: 'M4 5h16v14H4zM4 15l5-5 4 4 3-3 4 4', share: 'M4 12v7h16v-7M12 3v12M8 7l4-4 4 4', copy: 'M8 8h12v12H8zM4 16V4h12', archive: 'M3 5h18v4H3zM5 9v10h14V9M10 13h4', file: 'M6 3h8l4 4v14H6zM14 3v4h4',
    bold: 'M7 4h6a4 4 0 0 1 0 8H7zM7 12h7a4 4 0 0 1 0 8H7z', italic: 'M10 4h8M6 20h8M14 4l-4 16', underline: 'M6 4v6a6 6 0 0 0 12 0V4M5 20h14', palette: 'M12 3a9 9 0 0 0 0 18c1.5 0 2-1 2-2s-1-2 0-3 4 0 5-2a9 9 0 0 0-7-11zM8 10h.01M12 7h.01M16 10h.01',
  };
  const icon = (name, cls) => { const s = svg('svg', { viewBox: '0 0 24 24', class: cls || '' }); s.append(svg('path', { d: ICON[name] })); return s; };

  /* ============ 13 Magnet Dock ============ */
  UI.register({
    id: 'magnet-dock', num: 13, cat: 'nav', stage: 'dark', size: [26, 13],
    name: 'マグネット・ドック', en: 'Magnet Dock',
    desc: '近づくと膨らみ、選択したアイコンが持ち上がります。',
    hint: 'hover along the dock · click · ← → · drag on touch',
    mount(root, ctx) {
      const items = [['home', '#4d78ff'], ['mail', '#ff6a1a'], ['layers', '#c6ff2e'], ['image', '#e2e5ea'], ['bell', '#ff6a1a'], ['user', '#4d78ff']];
      const dock = el('div', { class: 'dock', role: 'tablist' });
      const btns = items.map(([n, c], i) => {
        const b = el('button', { class: 'dock-btn', type: 'button', role: 'tab', 'aria-label': n, 'aria-selected': i === 0, tabindex: i === 0 ? '0' : '-1', style: `--c:${c}` }, [el('span', { class: 'dock-tile' }, [icon(n)]), el('span', { class: 'dock-dot' })]);
        dock.append(b); return b;
      });
      root.append(el('div', { class: 'dock-wrap' }, [dock]));
      const mag = btns.map(() => ctx.spring({ stiffness: 320, damping: 22 }));
      const lift = btns.map(() => ctx.spring({ stiffness: 240, damping: 12 }));
      btns.forEach((b, i) => {
        const render = () => { b.style.setProperty('--m', mag[i].value.toFixed(3)); b.style.setProperty('--lift', lift[i].value.toFixed(3)); };
        mag[i].onUpdate = render; lift[i].onUpdate = render;
      });
      let sel = 0;
      const aim = (x) => {
        btns.forEach((b, i) => { const r = b.getBoundingClientRect(); const d = Math.abs(x - (r.left + r.width / 2)) / (r.width * 1.6); mag[i].set(Math.exp(-d * d * 2.2)); });
      };
      const rest = () => mag.forEach((m) => m.set(0));
      ctx.listen(dock, 'pointermove', (e) => aim(e.clientX));
      ctx.listen(dock, 'pointerleave', rest);
      ctx.listen(dock, 'pointerdown', (e) => { if (e.pointerType !== 'mouse') aim(e.clientX); });
      ctx.listen(dock, 'pointerup', (e) => { if (e.pointerType !== 'mouse') ctx.timeout(rest, 600); });
      const select = (i, focus) => {
        sel = clamp(i, 0, btns.length - 1);
        btns.forEach((b, k) => { b.setAttribute('aria-selected', k === sel); b.tabIndex = k === sel ? 0 : -1; b.classList.toggle('is-sel', k === sel); lift[k].set(k === sel ? 1 : 0); if (k === sel) lift[k].kick(9); });
        if (focus) btns[sel].focus();
      };
      btns.forEach((b, i) => b.addEventListener('click', () => select(i)));
      ctx.listen(dock, 'keydown', (e) => { if (e.key === 'ArrowRight') { e.preventDefault(); select(sel + 1, true); } if (e.key === 'ArrowLeft') { e.preventDefault(); select(sel - 1, true); } });
      lift[0].jump(1); btns[0].classList.add('is-sel');
    },
  });

  /* ============ 14 Morph Menu ============ */
  UI.register({
    id: 'morph-menu', num: 14, cat: 'nav', stage: 'light', size: [24, 19],
    name: 'モーフ・メニュー', en: 'Morph Menu',
    desc: '小さなボタンが、その場でメニューの面に広がります。',
    hint: 'click the button · esc to close · ↑ ↓ enter',
    mount(root, ctx) {
      const items = [['file', 'New file'], ['copy', 'Duplicate'], ['share', 'Share'], ['archive', 'Archive']];
      const list = el('div', { class: 'mm-list', role: 'menu' });
      const rows = items.map(([ic, t], i) => { const r = el('button', { class: 'mm-item', type: 'button', role: 'menuitem', tabindex: '-1', style: `--i:${i}` }, [icon(ic), el('span', { text: t })]); list.append(r); return r; });
      const plus = icon('plus', 'mm-plus');
      const trigger = el('button', { class: 'mm-trigger', type: 'button', 'aria-haspopup': 'menu', 'aria-expanded': 'false', 'aria-label': 'メニュー' }, [plus]);
      const surface = el('div', { class: 'mm-surface' }, [el('div', { class: 'mm-head', text: 'Actions' }), list]);
      const wrap = el('div', { class: 'mm' }, [surface, trigger]);
      const status = el('div', { class: 'mm-status mono', text: 'READY' });
      root.append(el('div', { class: 'mm-scene' }, [wrap, status]));
      let open = false;
      const t = ctx.spring({ stiffness: 260, damping: 24 });
      t.onUpdate = (v) => { wrap.style.setProperty('--t', clamp(v, 0, 1.1).toFixed(4)); };
      const setOpen = (v) => {
        open = v; wrap.classList.toggle('is-open', v); trigger.setAttribute('aria-expanded', v); t.set(v ? 1 : 0);
        rows.forEach((r) => (r.tabIndex = v ? 0 : -1));
        if (v) ctx.timeout(() => rows[0].focus({ preventScroll: true }), 60); else trigger.focus({ preventScroll: true });
      };
      ctx.listen(trigger, 'click', () => setOpen(!open));
      rows.forEach((r, i) => r.addEventListener('click', () => { status.textContent = items[i][1].toUpperCase(); wrap.classList.add('is-flash'); ctx.timeout(() => wrap.classList.remove('is-flash'), 300); setOpen(false); }));
      ctx.listen(wrap, 'keydown', (e) => {
        if (e.key === 'Escape' && open) { e.preventDefault(); setOpen(false); }
        const i = rows.indexOf(document.activeElement);
        if (e.key === 'ArrowDown' && open) { e.preventDefault(); rows[(i + 1) % rows.length].focus(); }
        if (e.key === 'ArrowUp' && open) { e.preventDefault(); rows[(i - 1 + rows.length) % rows.length].focus(); }
      });
      ctx.listen(document, 'pointerdown', (e) => { if (open && !wrap.contains(e.target)) setOpen(false); });
    },
  });

  /* ============ 15 Orbital Menu ============ */
  UI.register({
    id: 'orbital-menu', num: 15, cat: 'nav', stage: 'dark', size: [24, 20],
    name: 'オービタル・メニュー', en: 'Orbital Menu',
    desc: '中心から複数の操作ボタンが円形に展開します。',
    hint: 'click the center · pick a satellite · space',
    mount(root, ctx) {
      const items = ['star', 'mail', 'bolt', 'image', 'link', 'bell'];
      const center = el('button', { class: 'orb-center', type: 'button', 'aria-expanded': 'false', 'aria-label': 'メニューを開く' }, [icon('plus', 'orb-plus')]);
      const sats = items.map((n, i) => el('button', { class: 'orb-sat', type: 'button', 'aria-label': n, tabindex: '-1', style: `--i:${i}` }, [icon(n)]));
      const ringEl = el('div', { class: 'orb-ring' });
      const wrap = el('div', { class: 'orb' }, [ringEl, ...sats, center]);
      root.append(wrap);
      const springs = sats.map(() => ctx.spring({ stiffness: 200, damping: 14 }));
      sats.forEach((s, i) => { springs[i].onUpdate = (v) => { const a = (i * 60 - 90) * Math.PI / 180, r = clamp(v, -0.2, 1.2) * 7.2; s.style.transform = `translate(${(Math.cos(a) * r).toFixed(3)}em, ${(Math.sin(a) * r).toFixed(3)}em) scale(${clamp(0.3 + v * 0.7, 0.3, 1.15).toFixed(3)}) rotate(${((1 - v) * -90).toFixed(1)}deg)`; s.style.opacity = clamp(v * 1.4, 0, 1).toFixed(3); s.style.pointerEvents = v > 0.5 ? '' : 'none'; }; springs[i].jump(0); });
      let open = false, timers = [];
      const ringS = ctx.spring({ stiffness: 180, damping: 16 });
      ringS.onUpdate = (v) => { ringEl.style.transform = `scale(${clamp(v, 0, 1.2).toFixed(3)})`; ringEl.style.opacity = clamp(v, 0, 1).toFixed(3); };
      const setOpen = (v) => {
        open = v; wrap.classList.toggle('is-open', v); center.setAttribute('aria-expanded', v); center.setAttribute('aria-label', v ? '閉じる' : 'メニューを開く');
        timers.forEach(clearTimeout); timers = [];
        ringS.set(v ? 1 : 0);
        sats.forEach((s, i) => { s.tabIndex = v ? 0 : -1; const d = v ? i * 35 : (sats.length - i) * 20; timers.push(setTimeout(() => springs[i].set(v ? 1 : 0), UI.reduced ? 0 : d)); });
      };
      ctx.onDestroy(() => timers.forEach(clearTimeout));
      ctx.listen(center, 'click', () => setOpen(!open));
      sats.forEach((s, i) => s.addEventListener('click', () => { center.replaceChildren(icon(items[i], 'orb-pick')); center.classList.add('is-picked'); setOpen(false); ctx.timeout(() => { center.replaceChildren(icon('plus', 'orb-plus')); center.classList.remove('is-picked'); }, 1400); }));
      ctx.listen(wrap, 'keydown', (e) => { if (e.key === 'Escape' && open) { setOpen(false); center.focus(); } });
      ctx.listen(document, 'pointerdown', (e) => { if (open && !wrap.contains(e.target)) setOpen(false); });
    },
  });

  /* ============ 16 Stack Browser ============ */
  UI.register({
    id: 'stack-browser', num: 16, cat: 'nav', stage: 'dark', size: [26, 19],
    name: 'スタック・ブラウザー', en: 'Stack Browser',
    desc: '奥行きを保ちながらカードの前後が入れ替わります。左右にドラッグ。',
    hint: 'drag the front card left / right · ← → · click a back card',
    mount(root, ctx) {
      const data = [['Cobalt', '#1a4dff', '01'], ['Ember', '#ff6a1a', '02'], ['Lime', '#9ee600', '03'], ['Graphite', '#3b4149', '04']];
      let order = [0, 1, 2, 3];
      const cards = data.map(([t, c, n], i) => el('div', { class: 'stk-card', style: `--c:${c}`, 'data-i': i }, [el('div', { class: 'stk-glass' }), el('div', { class: 'stk-title', text: t }), el('div', { class: 'stk-num mono', text: n + ' / 04' }), el('div', { class: 'stk-lines' })]));
      const stack = el('div', { class: 'stk', tabindex: '0', role: 'listbox', 'aria-label': 'カードスタック' }, cards);
      root.append(el('div', { class: 'stk-scene' }, [stack]));
      const p = ctx.spring({ stiffness: 240, damping: 22 });
      let dir = 1;
      function place() {
        const t = clamp(Math.abs(p.value), 0, 1), sign = p.value < 0 ? -1 : 1;
        order.forEach((ci, pos) => {
          const c = cards[ci];
          const depth = pos - (pos === 0 ? 0 : t); // cards behind advance
          const z = order.length - pos;
          if (pos === 0) {
            const W = stack.clientWidth || 200;
            c.style.transform = `translateX(${(sign * t * W * 1.15).toFixed(1)}px) translateY(${(-t * 1.2).toFixed(2)}em) rotate(${(sign * t * 14).toFixed(2)}deg) scale(${(1 - t * 0.02).toFixed(3)})`;
            c.style.zIndex = t > 0.6 ? 0 : z + 1; c.style.opacity = 1 - Math.max(0, t - 0.7) * 3.3;
          } else {
            c.style.transform = `translateY(${(-depth * 1.3).toFixed(2)}em) scale(${(1 - depth * 0.07).toFixed(3)})`;
            c.style.zIndex = z; c.style.opacity = 1 - Math.max(0, depth - 2.2) * 0.9;
          }
          c.style.setProperty('--depth', depth.toFixed(3));
          c.classList.toggle('is-front', pos === 0);
          c.setAttribute('aria-selected', pos === 0);
        });
      }
      p.onUpdate = place;
      p.onRest = (v) => { if (Math.abs(v) >= 1) { order.push(order.shift()); p.jump(0); } };
      const advance = (sgn) => { if (Math.abs(p.value) >= 1) return; dir = sgn; p.set(sgn); };
      let p0 = 0;
      UI.drag(stack, {
        start(s, e) { const front = cards[order[0]]; if (!front.contains(e.target)) { const target = e.target.closest('.stk-card'); if (target) { advance(1); } return false; } p0 = p.value; stack.classList.add('is-grab'); },
        move(s) { p.jump(clamp(p0 + s.dx / stack.clientWidth, -1, 1)); },
        end(s) { stack.classList.remove('is-grab'); const v = s.vx / stack.clientWidth; const proj = p.value + v * 0.15; if (Math.abs(proj) > 0.4) advance(proj < 0 ? -1 : 1); else p.set(0); },
      });
      ctx.listen(stack, 'keydown', (e) => { if (e.key === 'ArrowRight') { e.preventDefault(); advance(1); } if (e.key === 'ArrowLeft') { e.preventDefault(); advance(-1); } });
      const ro = new ResizeObserver(place); ro.observe(stack); ctx.onDestroy(() => ro.disconnect());
      place();
    },
  });

  /* ============ 17 Segment Rail ============ */
  UI.register({
    id: 'segment-rail', num: 17, cat: 'nav', stage: 'light', size: [26, 10],
    name: 'セグメント・レール', en: 'Segment Rail',
    desc: '選択面が伸び縮みしてタブ間を移動します。先端が先に、後端が遅れて動きます。',
    hint: 'click a segment · drag the pill · ← →',
    mount(root, ctx) {
      const labels = ['Day', 'Week', 'Month', 'Year'];
      const rail = el('div', { class: 'seg', role: 'tablist' });
      const pill = el('div', { class: 'seg-pill' });
      rail.append(pill);
      const btns = labels.map((t, i) => { const b = el('button', { class: 'seg-btn', type: 'button', role: 'tab', 'aria-selected': i === 0, tabindex: i === 0 ? '0' : '-1', text: t }); rail.append(b); return b; });
      root.append(rail);
      let sel = 0;
      const L = ctx.spring({ stiffness: 340, damping: 26 }), R = ctx.spring({ stiffness: 340, damping: 26 });
      const render = () => { const l = Math.min(L.value, R.value), r = Math.max(L.value, R.value); pill.style.transform = `translateX(${l.toFixed(2)}px)`; pill.style.width = Math.max(4, r - l).toFixed(2) + 'px'; btns.forEach((b, i) => { const c = b.offsetLeft + b.offsetWidth / 2; b.classList.toggle('is-under', c > l && c < r); }); };
      L.onUpdate = R.onUpdate = render;
      const go = (i, focus) => {
        i = clamp(i, 0, btns.length - 1);
        const b = btns[i], l = b.offsetLeft, r = l + b.offsetWidth;
        const movingRight = i > sel;
        // leading edge is stiff/fast, trailing edge is softer → stretch
        L.k = movingRight ? 220 : 380; L.c = movingRight ? 22 : 28; R.k = movingRight ? 380 : 220; R.c = movingRight ? 28 : 22;
        sel = i; btns.forEach((x, k) => { x.setAttribute('aria-selected', k === sel); x.tabIndex = k === sel ? 0 : -1; x.classList.toggle('is-sel', k === sel); });
        L.set(l); R.set(r); if (focus) b.focus();
      };
      btns.forEach((b, i) => b.addEventListener('click', () => go(i)));
      ctx.listen(rail, 'keydown', (e) => { if (e.key === 'ArrowRight') { e.preventDefault(); go(sel + 1, true); } if (e.key === 'ArrowLeft') { e.preventDefault(); go(sel - 1, true); } });
      let l0 = 0, w0 = 0;
      UI.drag(pill, {
        start() { l0 = L.value; w0 = R.value - L.value; pill.classList.add('is-grab'); },
        move(s) { const l = clamp(l0 + s.dx, btns[0].offsetLeft, btns[btns.length - 1].offsetLeft + btns[btns.length - 1].offsetWidth - w0); L.jump(l); R.jump(l + w0); },
        end(s) { pill.classList.remove('is-grab'); const c = (L.value + R.value) / 2 + s.vx * 0.06; let best = 0, bd = 1e9; btns.forEach((b, i) => { const d = Math.abs(b.offsetLeft + b.offsetWidth / 2 - c); if (d < bd) { bd = d; best = i; } }); const cur = sel; sel = -1; go(best); if (best === cur) sel = cur; },
      });
      const ro = new ResizeObserver(() => { const b = btns[sel]; L.jump(b.offsetLeft); R.jump(b.offsetLeft + b.offsetWidth); }); ro.observe(rail); ctx.onDestroy(() => ro.disconnect());
      L.jump(btns[0].offsetLeft); R.jump(btns[0].offsetLeft + btns[0].offsetWidth); btns[0].classList.add('is-sel');
    },
  });

  /* ============ 18 Context Toolbar ============ */
  UI.register({
    id: 'context-toolbar', num: 18, cat: 'nav', stage: 'dark', size: [26, 12],
    name: 'コンテキスト・ツールバー', en: 'Context Toolbar',
    desc: '丸いボタンが横に広がり、道具が現れます。',
    hint: 'click the round button · pick a tool · esc',
    mount(root, ctx) {
      const tools = [['bold', 'Bold'], ['italic', 'Italic'], ['underline', 'Underline'], ['link', 'Link'], ['palette', 'Color']];
      const tbtns = tools.map(([n, t], i) => el('button', { class: 'ctb-tool', type: 'button', 'aria-label': t, 'aria-pressed': 'false', tabindex: '-1', style: `--i:${i}` }, [icon(n)]));
      const knob = el('button', { class: 'ctb-knob', type: 'button', 'aria-expanded': 'false', 'aria-label': 'ツールを表示' }, [icon('plus', 'ctb-plus')]);
      const bar = el('div', { class: 'ctb' }, [el('div', { class: 'ctb-bg' }), el('div', { class: 'ctb-tools' }, tbtns), knob]);
      const sample = el('div', { class: 'ctb-sample', html: 'Select a <span class="ctb-word">tool</span>' });
      root.append(el('div', { class: 'ctb-scene' }, [sample, bar]));
      const word = sample.querySelector('.ctb-word');
      let open = false;
      const w = ctx.spring({ stiffness: 260, damping: 22 });
      w.onUpdate = (v) => bar.style.setProperty('--t', clamp(v, -0.1, 1.1).toFixed(4));
      const setOpen = (v) => { open = v; bar.classList.toggle('is-open', v); knob.setAttribute('aria-expanded', v); w.set(v ? 1 : 0); tbtns.forEach((b) => (b.tabIndex = v ? 0 : -1)); if (!v) knob.focus({ preventScroll: true }); };
      ctx.listen(knob, 'click', () => setOpen(!open));
      tbtns.forEach((b, i) => b.addEventListener('click', () => { const on = b.getAttribute('aria-pressed') !== 'true'; b.setAttribute('aria-pressed', on); b.classList.toggle('is-on', on); word.classList.toggle('t-' + tools[i][0], on); }));
      ctx.listen(bar, 'keydown', (e) => { if (e.key === 'Escape' && open) setOpen(false); });
      ctx.listen(document, 'pointerdown', (e) => { if (open && !bar.contains(e.target)) setOpen(false); });
      w.jump(0);
    },
  });
})();
