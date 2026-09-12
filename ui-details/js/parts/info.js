/* parts/info.js — 19–24 情報表示 */
(function () {
  'use strict';
  const { el, svg, clamp } = UI;

  /* ============ 19 Dot Chart ============ */
  UI.register({
    id: 'dot-chart', num: 19, cat: 'info', stage: 'light', size: [26, 16],
    name: 'ドット・チャート', en: 'Dot Chart',
    desc: '点の密度で描いたグラフ。なぞると各列の値を確認できます。',
    hint: 'hover / drag across the columns · ← →',
    mount(root, ctx) {
      const MONTHS = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];
      const data = [42, 58, 51, 73, 88, 64, 95, 82, 70, 61, 77, 90];
      const ROWS = 12, COLS = data.length;
      const host = el('div', { class: 'dot-host', tabindex: '0', role: 'img', 'aria-label': '月別ドットチャート' });
      const tip = el('div', { class: 'dot-tip mono' }, [el('span', { class: 'm', text: '' }), el('span', { class: 'v', text: '' })]);
      root.append(el('div', { class: 'dot' }, [host, tip, el('div', { class: 'dot-axis' }, MONTHS.map((m) => el('span', { text: m })))]));
      const hl = data.map(() => ctx.spring({ stiffness: 260, damping: 20 }));
      const reveal = ctx.spring({ stiffness: 70, damping: 14 });
      let active = -1;
      const cv = UI.canvas(host, (g, w, h) => {
        g.clearRect(0, 0, w, h);
        const padX = w * 0.04, padY = h * 0.06, cw = (w - padX * 2) / COLS, rh = (h - padY * 2) / ROWS;
        const r0 = Math.min(cw, rh) * 0.2;
        for (let c = 0; c < COLS; c++) {
          const filled = Math.round((data[c] / 100) * ROWS);
          const a = hl[c].value;
          const cx = padX + cw * (c + 0.5);
          const rv = clamp(reveal.value * COLS * 1.4 - c, 0, 1);
          for (let r = 0; r < ROWS; r++) {
            const cy = h - padY - rh * (r + 0.5);
            const on = r < filled;
            const dens = on ? 0.55 + (r / filled) * 0.45 : 0;
            const size = (on ? r0 * (0.9 + dens * 0.6) : r0 * 0.55) * (1 + a * 0.45) * rv;
            if (size <= 0) continue;
            g.beginPath(); g.arc(cx, cy - a * 1.5, size, 0, Math.PI * 2);
            if (on) { g.fillStyle = a > 0.01 ? `rgba(26,77,255,${(0.65 + dens * 0.35).toFixed(3)})` : `rgba(20,22,26,${(0.3 + dens * 0.6).toFixed(3)})`; }
            else g.fillStyle = 'rgba(20,22,26,.08)';
            g.fill();
          }
          if (a > 0.02) { g.fillStyle = `rgba(26,77,255,${(a * 0.08).toFixed(3)})`; g.fillRect(cx - cw / 2, 0, cw, h); }
        }
      }, ctx);
      hl.forEach((s) => (s.onUpdate = cv.draw)); reveal.onUpdate = cv.draw;
      const setActive = (i) => {
        if (i === active) return; active = i;
        hl.forEach((s, k) => s.set(k === i ? 1 : 0));
        if (i < 0) { tip.classList.remove('is-on'); return; }
        tip.classList.add('is-on');
        tip.firstChild.textContent = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][i];
        tip.lastChild.textContent = data[i];
        const padX = cv.w * 0.04, cw = (cv.w - padX * 2) / COLS;
        tip.style.left = (padX + cw * (i + 0.5)).toFixed(1) + 'px';
      };
      const colAt = (x) => { const r = host.getBoundingClientRect(); const padX = r.width * 0.04; return clamp(Math.floor((x - r.left - padX) / ((r.width - padX * 2) / COLS)), 0, COLS - 1); };
      ctx.listen(host, 'pointermove', (e) => setActive(colAt(e.clientX)));
      ctx.listen(host, 'pointerleave', () => setActive(-1));
      UI.drag(host, { start(s) { setActive(colAt(s.x)); }, move(s) { setActive(colAt(s.x)); }, end(s, e) { if (e.pointerType !== 'mouse') ctx.timeout(() => setActive(-1), 900); } });
      ctx.listen(host, 'keydown', (e) => { if (e.key === 'ArrowRight') { e.preventDefault(); setActive(clamp(active + 1, 0, COLS - 1)); } if (e.key === 'ArrowLeft') { e.preventDefault(); setActive(clamp(active < 0 ? COLS : active - 1, 0, COLS - 1)); } if (e.key === 'Escape') setActive(-1); });
      ctx.listen(host, 'blur', () => setActive(-1));
      let revealed = false;
      const kick = () => { if (!revealed && ctx.visible) { revealed = true; reveal.set(1); } };
      const io = new IntersectionObserver((en) => en.forEach((x) => x.isIntersecting && kick()), { threshold: 0.3 }); io.observe(host); ctx.onDestroy(() => io.disconnect());
    },
  });

  /* ============ 20 Spectrum Mixer ============ */
  UI.register({
    id: 'spectrum-mixer', num: 20, cat: 'info', stage: 'dark', size: [26, 16],
    name: 'スペクトラム・ミキサー', en: 'Spectrum Mixer',
    desc: 'レベル操作に合わせて波形のバーが変化します。3バンドのフェーダー。',
    hint: 'drag the faders · ↑ ↓ on a fader',
    mount(root, ctx) {
      const bands = [['LOW', 0.75], ['MID', 0.55], ['HIGH', 0.4]];
      const levels = bands.map((b) => b[1]);
      const shown = bands.map((b, i) => ctx.spring({ stiffness: 220, damping: 20, value: b[1] }));
      const scope = el('div', { class: 'mix-scope' });
      const faders = bands.map(([n], i) => {
        const f = el('div', { class: 'mix-fader', tabindex: '0', role: 'slider', 'aria-label': n, 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': Math.round(levels[i] * 100) }, [el('div', { class: 'mix-rail' }, [el('div', { class: 'mix-fill' })]), el('div', { class: 'mix-cap' }), el('div', { class: 'mix-lbl mono', text: n })]);
        const cap = f.querySelector('.mix-cap'), fill = f.querySelector('.mix-fill');
        shown[i].onUpdate = (v) => { cap.style.transform = `translateY(${((1 - v) * (f.clientHeight - cap.offsetHeight - 2.4 * ctx.em)).toFixed(1)}px)`; fill.style.transform = `scaleY(${v.toFixed(3)})`; };
        const set = (v) => { levels[i] = clamp(v, 0, 1); f.setAttribute('aria-valuenow', Math.round(levels[i] * 100)); shown[i].set(levels[i]); };
        let v0 = 0;
        UI.drag(f, { start(s) { v0 = levels[i]; f.classList.add('is-grab'); f.focus({ preventScroll: true }); }, move(s) { shown[i].jump(clamp(v0 - s.dy / (f.clientHeight - cap.offsetHeight - 2.4 * ctx.em), 0, 1)); levels[i] = shown[i].value; f.setAttribute('aria-valuenow', Math.round(levels[i] * 100)); }, end() { f.classList.remove('is-grab'); } });
        f.addEventListener('keydown', (e) => { if (e.key === 'ArrowUp') { e.preventDefault(); set(levels[i] + 0.05); } if (e.key === 'ArrowDown') { e.preventDefault(); set(levels[i] - 0.05); } });
        return f;
      });
      root.append(el('div', { class: 'mix' }, [scope, el('div', { class: 'mix-faders' }, faders)]));
      const ro = new ResizeObserver(() => shown.forEach((s, i) => s.jump(levels[i]))); ro.observe(root); ctx.onDestroy(() => ro.disconnect());
      const N = 28, bars = new Float32Array(N), seeds = Array.from({ length: N }, () => Math.random() * 10);
      let t = 0;
      const cv = UI.canvas(scope, (g, w, h) => {
        g.clearRect(0, 0, w, h);
        const gap = w / N * 0.35, bw = w / N - gap;
        for (let i = 0; i < N; i++) {
          const v = bars[i], x = i * (bw + gap) + gap / 2, bh = Math.max(2, v * (h - 8));
          const grad = g.createLinearGradient(0, h, 0, h - bh);
          const u = i / (N - 1);
          grad.addColorStop(0, u < 0.5 ? 'rgba(26,77,255,.9)' : 'rgba(158,230,0,.9)');
          grad.addColorStop(1, u < 0.35 ? '#4d78ff' : u < 0.7 ? '#c6ff2e' : '#ff6a1a');
          g.fillStyle = grad;
          const r = Math.min(bw / 2, 3);
          g.beginPath(); g.roundRect(x, h - 4 - bh, bw, bh, r); g.fill();
          g.fillStyle = 'rgba(255,255,255,.08)'; g.fillRect(x, h - 4, bw, 1);
        }
      }, ctx);
      ctx.loop((dt, now) => {
        t += dt;
        for (let i = 0; i < N; i++) {
          const u = i / (N - 1);
          const wl = clamp(1 - u * 2, 0, 1), wh = clamp(u * 2 - 1, 0, 1), wm = 1 - wl - wh;
          const lvl = wl * shown[0].value + wm * shown[1].value + wh * shown[2].value;
          const s = 0.55 + 0.45 * Math.sin(t * (2.2 + u * 3) + seeds[i]) * Math.sin(t * 0.9 + seeds[i] * 1.7);
          const target = clamp(lvl * s * (0.75 + 0.25 * Math.sin(t * 5 + seeds[i] * 3)), 0.02, 1);
          bars[i] += (target - bars[i]) * Math.min(1, dt * (target > bars[i] ? 14 : 6));
        }
        cv.draw();
      });
    },
  });

  /* ============ 21 Split Flap ============ */
  UI.register({
    id: 'split-flap', num: 21, cat: 'info', stage: 'dark', size: [26, 14],
    name: 'スプリット・フラップ', en: 'Split Flap',
    desc: '機械式の表示板がめくれて数字が変わります。連打しても順に処理します。',
    hint: 'click − / + / shuffle · click a digit',
    mount(root, ctx) {
      const DIGITS = 4;
      let value = 30;
      const cells = [];
      const makeCell = (i) => {
        const c = el('button', { class: 'flap', type: 'button', 'aria-label': `桁 ${DIGITS - i}` }, [
          el('div', { class: 'flap-half top' }, [el('span', { text: '0' })]), el('div', { class: 'flap-half bottom' }, [el('span', { text: '0' })]),
          el('div', { class: 'flap-half flip-top' }, [el('span', { text: '0' })]), el('div', { class: 'flap-half flip-bottom' }, [el('span', { text: '0' })]),
          el('div', { class: 'flap-axis' }),
        ]);
        const st = { el: c, cur: 0, target: 0, busy: false, top: c.querySelector('.top span'), bottom: c.querySelector('.bottom span'), ft: c.querySelector('.flip-top'), fb: c.querySelector('.flip-bottom') };
        c.addEventListener('click', () => setValue(value + Math.pow(10, DIGITS - 1 - i)));
        return st;
      };
      for (let i = 0; i < DIGITS; i++) cells.push(makeCell(i));
      const board = el('div', { class: 'flap-board', role: 'status', 'aria-live': 'polite', 'aria-label': '0030' }, cells.map((c) => c.el));
      const mk = (t, fn, cls) => el('button', { class: 'flap-btn ' + (cls || ''), type: 'button', text: t, onclick: fn });
      root.append(el('div', { class: 'flap-wrap' }, [board, el('div', { class: 'flap-ctrl' }, [mk('−', () => setValue(value - 1)), mk('+', () => setValue(value + 1)), mk('shuffle', () => setValue(Math.floor(Math.random() * 10000)), 'wide')])]));
      const FLIP = 110;
      function step(c) {
        if (c.busy || c.cur === c.target) return;
        c.busy = true;
        const next = (c.cur + 1) % 10;
        if (UI.reduced || !ctx.visible) { c.cur = next; c.top.textContent = c.bottom.textContent = next; c.busy = false; step(c); return; }
        c.ft.firstChild.textContent = c.cur; c.fb.firstChild.textContent = next; c.top.textContent = next;
        c.el.classList.add('is-flipping');
        c.ft.style.animation = `flap-top ${FLIP}ms ease-in forwards`;
        c.fb.style.animation = `flap-bottom ${FLIP}ms ${FLIP * 0.55}ms cubic-bezier(.2,1.6,.5,1) forwards`;
        ctx.timeout(() => { c.bottom.textContent = next; c.cur = next; c.el.classList.remove('is-flipping'); c.ft.style.animation = ''; c.fb.style.animation = ''; c.busy = false; step(c); }, FLIP * 1.6);
      }
      function setValue(v) {
        value = ((v % 10000) + 10000) % 10000;
        const s = String(value).padStart(DIGITS, '0');
        board.setAttribute('aria-label', s);
        cells.forEach((c, i) => { c.target = +s[i]; step(c); });
      }
      cells.forEach((c, i) => { const d = +String(value).padStart(DIGITS, '0')[i]; c.cur = c.target = d; c.top.textContent = c.bottom.textContent = d; });
    },
  });

  /* ============ 22 Radial Progress ============ */
  UI.register({
    id: 'radial-progress', num: 22, cat: 'info', stage: 'dark', size: [24, 20],
    name: 'ラジアル・プログレス', en: 'Radial Progress',
    desc: 'リング、目盛り、数値が連動します。リングをドラッグして値を変更。',
    hint: 'drag around the ring · ← → (shift ×10)',
    mount(root, ctx) {
      const N = 60, R = 42;
      const s = svg('svg', { viewBox: '-50 -50 100 100', class: 'rad', tabindex: '0', role: 'slider', 'aria-label': '進捗', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': '64' });
      const ticks = [];
      for (let i = 0; i < N; i++) { const a = (i / N) * Math.PI * 2 - Math.PI / 2, major = i % 5 === 0; const r1 = 47.5, r2 = major ? 44.5 : 46; ticks.push(svg('line', { x1: Math.cos(a) * r1, y1: Math.sin(a) * r1, x2: Math.cos(a) * r2, y2: Math.sin(a) * r2, class: 'rad-tick' + (major ? ' major' : '') })); }
      const track = svg('circle', { r: R, class: 'rad-track' }), glow = svg('circle', { r: R, class: 'rad-glow' }), arc = svg('circle', { r: R, class: 'rad-arc' }), head = svg('circle', { r: 3.4, class: 'rad-head' });
      s.append(...ticks, track, glow, arc, head);
      const num = el('div', { class: 'rad-num mono' }, [el('span', { class: 'v', text: '64' }), el('span', { class: 'u', text: '%' })]);
      root.append(el('div', { class: 'rad-wrap' }, [s, num, el('div', { class: 'rad-lbl', text: 'UPLOAD' })]));
      const C = 2 * Math.PI * R;
      arc.style.strokeDasharray = C; glow.style.strokeDasharray = C;
      let value = 64;
      const shown = ctx.spring({ stiffness: 200, damping: 22, value });
      shown.onUpdate = (v) => {
        const p = clamp(v, 0, 100) / 100;
        arc.style.strokeDashoffset = C * (1 - p); glow.style.strokeDashoffset = C * (1 - p);
        const a = p * Math.PI * 2 - Math.PI / 2;
        head.setAttribute('cx', Math.cos(a) * R); head.setAttribute('cy', Math.sin(a) * R);
        num.firstChild.textContent = Math.round(v);
        const lit = Math.round(p * N);
        ticks.forEach((t, i) => t.setAttribute('class', 'rad-tick' + (i % 5 === 0 ? ' major' : '') + (i < lit ? ' lit' : '')));
        s.style.setProperty('--p', p.toFixed(3));
      };
      shown.jump(value);
      const setValue = (v, hard) => { value = clamp(v, 0, 100); s.setAttribute('aria-valuenow', Math.round(value)); hard ? shown.jump(value) : shown.set(value); };
      const angleVal = (x, y) => { const r = s.getBoundingClientRect(); const a = Math.atan2(y - (r.top + r.height / 2), x - (r.left + r.width / 2)) + Math.PI / 2; return (((a / (Math.PI * 2)) % 1) + 1) % 1 * 100; };
      let prev = 0;
      UI.drag(s, {
        start(st) { prev = angleVal(st.x, st.y); s.classList.add('is-grab'); s.focus({ preventScroll: true }); if (!st.moved) setValue(prev); },
        move(st) { const a = angleVal(st.x, st.y); let d = a - prev; if (d > 50) d -= 100; if (d < -50) d += 100; prev = a; setValue(value + d, true); },
        end() { s.classList.remove('is-grab'); },
      });
      ctx.listen(s, 'keydown', (e) => { const st = e.shiftKey ? 10 : 1; if (e.key === 'ArrowRight' || e.key === 'ArrowUp') { e.preventDefault(); setValue(value + st); } if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') { e.preventDefault(); setValue(value - st); } });
    },
  });

  /* ============ 23 Mini Calendar ============ */
  UI.register({
    id: 'mini-calendar', num: 23, cat: 'info', stage: 'light', size: [24, 20],
    name: 'ミニ・カレンダー', en: 'Mini Calendar',
    desc: '日付を選ぶと選択面が移動します。月送りは面ごとスライド。',
    hint: 'click a day · ← ↑ → ↓ · PageUp / PageDown',
    mount(root, ctx) {
      const MON = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
      let year = 2026, month = 8, sel = new Date(2026, 8, 12);
      const title = el('div', { class: 'cal-title' });
      const nav = (d, lbl) => el('button', { class: 'cal-nav', type: 'button', 'aria-label': lbl, text: d < 0 ? '‹' : '›', onclick: () => shift(d) });
      const head = el('div', { class: 'cal-head' }, [nav(-1, '前の月'), title, nav(1, '次の月')]);
      const dow = el('div', { class: 'cal-dow' }, ['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d) => el('span', { text: d })));
      const gridWrap = el('div', { class: 'cal-grid-wrap' });
      const pill = el('div', { class: 'cal-pill' });
      const grid = el('div', { class: 'cal-grid', role: 'grid' });
      gridWrap.append(pill, grid);
      const foot = el('div', { class: 'cal-foot mono' });
      root.append(el('div', { class: 'cal', tabindex: '0', 'aria-label': 'カレンダー' }, [head, dow, gridWrap, foot]));
      const cal = root.firstChild;
      const px = ctx.spring({ stiffness: 300, damping: 24 }), py = ctx.spring({ stiffness: 300, damping: 24 });
      const scale = ctx.spring({ stiffness: 300, damping: 18, value: 1 });
      const slide = ctx.spring({ stiffness: 220, damping: 24 });
      const renderPill = () => { pill.style.transform = `translate(${px.value.toFixed(1)}px, ${py.value.toFixed(1)}px) scale(${scale.value.toFixed(3)})`; };
      px.onUpdate = py.onUpdate = scale.onUpdate = renderPill;
      slide.onUpdate = (v) => { grid.style.transform = `translateX(${(v * 100).toFixed(2)}%)`; grid.style.opacity = (1 - Math.abs(v) * 1.6).toFixed(3); };
      let cells = [];
      function build() {
        grid.replaceChildren(); cells = [];
        title.textContent = `${MON[month]} ${year}`;
        const first = new Date(year, month, 1).getDay(), days = new Date(year, month + 1, 0).getDate();
        for (let i = 0; i < first; i++) grid.append(el('span', { class: 'cal-cell empty' }));
        for (let d = 1; d <= days; d++) {
          const c = el('button', { class: 'cal-cell', type: 'button', role: 'gridcell', tabindex: '-1', text: d, 'aria-label': `${MON[month]} ${d}` });
          c.addEventListener('click', () => select(new Date(year, month, d)));
          grid.append(c); cells.push(c);
        }
        const today = new Date(2026, 8, 12);
        cells.forEach((c, i) => { const d = i + 1; c.classList.toggle('is-today', year === today.getFullYear() && month === today.getMonth() && d === today.getDate()); });
        placePill(true);
      }
      function placePill(instant) {
        const inMonth = sel.getFullYear() === year && sel.getMonth() === month;
        cells.forEach((c, i) => c.classList.toggle('is-sel', inMonth && i + 1 === sel.getDate()));
        pill.style.opacity = inMonth ? 1 : 0;
        if (!inMonth) return;
        const c = cells[sel.getDate() - 1];
        const x = c.offsetLeft + (c.offsetWidth - pill.offsetWidth) / 2, y = c.offsetTop + (c.offsetHeight - pill.offsetHeight) / 2;
        if (instant) { px.jump(x); py.jump(y); } else { px.set(x); py.set(y); scale.jump(0.86); scale.set(1); }
        foot.textContent = sel.toDateString().toUpperCase();
      }
      function select(d) { sel = d; if (d.getMonth() !== month || d.getFullYear() !== year) { shift(d.getMonth() - month + (d.getFullYear() - year) * 12); return; } placePill(false); }
      let sliding = false;
      function shift(dm) {
        if (sliding) return; sliding = true;
        const dir = dm > 0 ? -1 : 1;
        const finish = () => { month += dm; while (month < 0) { month += 12; year--; } while (month > 11) { month -= 12; year++; } build(); slide.jump(-dir); slide.set(0); sliding = false; };
        if (UI.reduced) { finish(); slide.jump(0); return; }
        slide.set(dir); slide.onRest = () => { slide.onRest = null; finish(); };
      }
      ctx.listen(cal, 'keydown', (e) => {
        const m = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
        if (e.key in m) { e.preventDefault(); select(new Date(sel.getFullYear(), sel.getMonth(), sel.getDate() + m[e.key])); }
        if (e.key === 'PageUp') { e.preventDefault(); shift(-1); } if (e.key === 'PageDown') { e.preventDefault(); shift(1); }
      });
      const ro = new ResizeObserver(() => placePill(true)); ro.observe(gridWrap); ctx.onDestroy(() => ro.disconnect());
      build();
    },
  });

  /* ============ 24 Thermal Gauge ============ */
  UI.register({
    id: 'thermal-gauge', num: 24, cat: 'info', stage: 'dark', size: [26, 14],
    name: 'サーマル・ゲージ', en: 'Thermal Gauge',
    desc: '強度に合わせてメーターの本数と色が変わります。なぞって調整。',
    hint: 'drag across the meter · ← → (shift ×10)',
    mount(root, ctx) {
      const N = 28;
      const bars = Array.from({ length: N }, (_, i) => el('span', { class: 'th-bar', style: `--i:${i}` }));
      const meter = el('div', { class: 'th-meter', tabindex: '0', role: 'slider', 'aria-label': '強度', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': '42' }, bars);
      const read = el('div', { class: 'th-read' }, [el('span', { class: 'mono v', text: '42' }), el('span', { class: 'u', text: '°' }), el('span', { class: 'th-state', text: 'WARM' })]);
      root.append(el('div', { class: 'th' }, [read, meter, el('div', { class: 'th-scale mono' }, ['COOL', 'WARM', 'HOT'].map((t) => el('span', { text: t })))]));
      let value = 42;
      const shown = ctx.spring({ stiffness: 200, damping: 20, value });
      const color = (u) => u < 0.5 ? `color-mix(in srgb, #1a4dff ${100 - u * 200}%, #c6ff2e)` : `color-mix(in srgb, #c6ff2e ${100 - (u - 0.5) * 200}%, #ff6a1a)`;
      bars.forEach((b, i) => b.style.setProperty('--c', color(i / (N - 1))));
      shown.onUpdate = (v) => {
        const lit = (v / 100) * N;
        bars.forEach((b, i) => { const a = clamp(lit - i, 0, 1); b.style.setProperty('--on', a.toFixed(3)); b.classList.toggle('is-tip', i === Math.floor(lit) && lit > 0); });
        read.firstChild.textContent = Math.round(v);
        const u = v / 100;
        read.querySelector('.th-state').textContent = u < 0.33 ? 'COOL' : u < 0.7 ? 'WARM' : 'HOT';
        read.style.setProperty('--c', color(u));
        meter.style.setProperty('--glow', color(u));
      };
      shown.jump(value);
      const setValue = (v, hard) => { value = clamp(v, 0, 100); meter.setAttribute('aria-valuenow', Math.round(value)); hard ? shown.jump(value) : shown.set(value); };
      const valAt = (x) => { const r = meter.getBoundingClientRect(); return ((x - r.left) / r.width) * 100; };
      UI.drag(meter, { start(s) { setValue(valAt(s.x)); meter.focus({ preventScroll: true }); }, move(s) { setValue(valAt(s.x), true); } });
      ctx.listen(meter, 'keydown', (e) => { const st = e.shiftKey ? 10 : 2; if (e.key === 'ArrowRight' || e.key === 'ArrowUp') { e.preventDefault(); setValue(value + st); } if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') { e.preventDefault(); setValue(value - st); } });
    },
  });
})();
