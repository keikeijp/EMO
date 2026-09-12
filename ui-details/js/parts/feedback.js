/* parts/feedback.js — 25–30 フィードバック */
(function () {
  'use strict';
  const { el, svg, clamp } = UI;

  /* ============ 25 Scratch Path ============ */
  UI.register({
    id: 'scratch-path', num: 25, cat: 'feedback', stage: 'light', size: [26, 16],
    name: 'スクラッチ・パス', en: 'Scratch Path',
    desc: 'なぞった軌跡に沿ってコートが削れ、内容が現れます。',
    hint: 'drag to scratch · reset button',
    mount(root, ctx) {
      const under = el('div', { class: 'scr-under' }, [el('div', { class: 'scr-kicker', text: 'YOU FOUND' }), el('div', { class: 'scr-code mono', text: 'TD-30-LIME' }), el('div', { class: 'scr-sub', text: 'tactile details · 25 / 30' })]);
      const coatHost = el('div', { class: 'scr-coat' });
      const card = el('div', { class: 'scr', tabindex: '0', role: 'img', 'aria-label': 'スクラッチカード' }, [under, coatHost]);
      const pct = el('span', { class: 'mono', text: '0%' });
      const reset = el('button', { class: 'scr-reset', type: 'button', text: 'Reset' });
      root.append(el('div', { class: 'scr-wrap' }, [card, el('div', { class: 'scr-bar' }, [el('span', { class: 'scr-lbl', text: 'CLEARED ' }), pct, reset])]));
      let cells = null, cw = 0, ch = 0, cleared = 0, total = 1, revealed = false, fade = null;
      const CELL = 6;
      const cv = UI.canvas(coatHost, (g, w, h) => {
        // (re)paint coat
        g.globalCompositeOperation = 'source-over';
        g.clearRect(0, 0, w, h);
        const grad = g.createLinearGradient(0, 0, w, h);
        ['#d7dae0', '#f4f5f7', '#9ca2ab', '#e6e8ec', '#b3b8c0', '#f0f1f3', '#a8adb6'].forEach((c, i, a) => grad.addColorStop(i / (a.length - 1), c));
        g.fillStyle = grad; g.fillRect(0, 0, w, h);
        g.globalAlpha = 0.18; g.fillStyle = '#000';
        for (let y = 0; y < h; y += 3) g.fillRect(0, y, w, 1);
        g.globalAlpha = 1;
        g.fillStyle = 'rgba(20,22,26,.55)'; g.font = `600 ${Math.round(h * 0.11)}px ${getComputedStyle(root).fontFamily}`; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText('SCRATCH HERE', w / 2, h / 2);
        g.strokeStyle = 'rgba(20,22,26,.25)'; g.lineWidth = 1; g.strokeRect(0.5, 0.5, w - 1, h - 1);
        cw = Math.ceil(w / CELL); ch = Math.ceil(h / CELL); cells = new Uint8Array(cw * ch); total = cw * ch; cleared = 0; pct.textContent = '0%';
        revealed = false; card.classList.remove('is-revealed'); coatHost.style.opacity = 1;
      }, ctx);
      const brush = () => 2.6 * ctx.em;
      function scratch(x0, y0, x1, y1) {
        if (revealed) return;
        const g = cv.g;
        g.globalCompositeOperation = 'destination-out';
        g.lineCap = 'round'; g.lineJoin = 'round'; g.lineWidth = brush(); g.strokeStyle = '#000';
        g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
        g.lineWidth = brush() * 1.5; g.strokeStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
        g.globalCompositeOperation = 'source-over';
        const r = brush() / 2, steps = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / CELL) + 1;
        for (let s = 0; s <= steps; s++) {
          const x = x0 + (x1 - x0) * (s / steps), y = y0 + (y1 - y0) * (s / steps);
          const cx0 = Math.max(0, Math.floor((x - r) / CELL)), cx1 = Math.min(cw - 1, Math.floor((x + r) / CELL)), cy0 = Math.max(0, Math.floor((y - r) / CELL)), cy1 = Math.min(ch - 1, Math.floor((y + r) / CELL));
          for (let cy = cy0; cy <= cy1; cy++) for (let cx = cx0; cx <= cx1; cx++) { const dx = (cx + 0.5) * CELL - x, dy = (cy + 0.5) * CELL - y; if (dx * dx + dy * dy <= r * r && !cells[cy * cw + cx]) { cells[cy * cw + cx] = 1; cleared++; } }
        }
        const p = cleared / total; pct.textContent = Math.round(p * 100) + '%';
        if (p > 0.5) { revealed = true; card.classList.add('is-revealed'); pct.textContent = '100%'; }
      }
      let lx = 0, ly = 0;
      const local = (s) => { const r = coatHost.getBoundingClientRect(); return [s.x - r.left, s.y - r.top]; };
      UI.drag(card, { start(s) { [lx, ly] = local(s); scratch(lx, ly, lx + 0.01, ly); card.classList.add('is-grab'); }, move(s) { const [x, y] = local(s); scratch(lx, ly, x, y); lx = x; ly = y; }, end() { card.classList.remove('is-grab'); } });
      ctx.listen(reset, 'click', () => cv.draw());
      ctx.listen(card, 'keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); revealed = true; card.classList.add('is-revealed'); pct.textContent = '100%'; } });
    },
  });

  /* ============ 26 Focus Ring ============ */
  UI.register({
    id: 'focus-ring', num: 26, cat: 'feedback', stage: 'dark', size: [22, 17],
    name: 'フォーカス・リング', en: 'Focus Ring',
    desc: '長押しでリングが満ち、途中で離すと戻ります。満ちると確定。',
    hint: 'press and hold · hold space',
    mount(root, ctx) {
      const R = 46, C = 2 * Math.PI * R, HOLD = 1.1;
      const s = svg('svg', { viewBox: '-50 -50 100 100', class: 'fr-svg' });
      const track = svg('circle', { r: R, class: 'fr-track' }), ring = svg('circle', { r: R, class: 'fr-ring' }), spark = svg('circle', { r: 2.6, class: 'fr-spark' });
      s.append(track, ring, spark);
      ring.style.strokeDasharray = C; ring.style.strokeDashoffset = C;
      const btn = el('button', { class: 'fr-btn', type: 'button', 'aria-label': '長押しで確定' }, [el('span', { class: 'fr-face' }, [el('span', { class: 'fr-lbl', text: 'HOLD' }), el('span', { class: 'fr-ok', html: '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7"/></svg>' })])]);
      const wrap = el('div', { class: 'fr' }, [s, btn, el('div', { class: 'fr-status mono', text: 'HOLD TO CONFIRM' })]);
      root.append(wrap);
      const status = wrap.querySelector('.fr-status');
      let p = 0, holding = false, done = false, stop = null;
      const render = () => {
        ring.style.strokeDashoffset = C * (1 - p);
        const a = p * Math.PI * 2 - Math.PI / 2;
        spark.setAttribute('cx', Math.cos(a) * R); spark.setAttribute('cy', Math.sin(a) * R); spark.style.opacity = p > 0.01 && p < 1 ? 1 : 0;
        wrap.style.setProperty('--p', p.toFixed(3));
      };
      const run = () => { if (stop) return; stop = ctx.loop((dt) => { if (holding) p = Math.min(1, p + dt / (UI.reduced ? 0.01 : HOLD)); else p = Math.max(0, p - dt / 0.45); render(); if (holding && p >= 1) { complete(); stop = null; return false; } if (!holding && p <= 0) { stop = null; return false; } }); };
      const complete = () => {
        done = true; holding = false; wrap.classList.add('is-done'); status.textContent = 'CONFIRMED';
        ctx.timeout(() => { wrap.classList.remove('is-done'); status.textContent = 'HOLD TO CONFIRM'; p = 0; render(); done = false; }, 1600);
      };
      const hold = (v) => { if (done) return; holding = v; wrap.classList.toggle('is-hold', v); status.textContent = v ? 'HOLDING…' : p > 0 ? 'RELEASED' : 'HOLD TO CONFIRM'; run(); };
      UI.drag(btn, { start() { hold(true); }, end() { hold(false); } });
      ctx.listen(btn, 'keydown', (e) => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); hold(true); } });
      ctx.listen(btn, 'keyup', (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); hold(false); } });
      ctx.listen(btn, 'blur', () => hold(false));
      ctx.listen(btn, 'click', (e) => e.preventDefault());
      render();
    },
  });

  /* ============ 27 Sync Button ============ */
  UI.register({
    id: 'sync-button', num: 27, cat: 'feedback', stage: 'dark', size: [26, 12],
    name: 'シンク・ボタン', en: 'Sync Button',
    desc: '待機・進行・完了が同じボタンの中でつながります。',
    hint: 'click to sync · enter',
    mount(root, ctx) {
      const R = 16, C = 2 * Math.PI * R;
      const btn = el('button', { class: 'sync', type: 'button', 'aria-live': 'polite' }, [
        el('span', { class: 'sync-bg' }),
        el('span', { class: 'sync-ico', html: `<svg viewBox="-20 -20 40 40"><circle class="sync-track" r="${R}"/><circle class="sync-arc" r="${R}"/><path class="sync-arrows" d="M-9 -3a9.5 9.5 0 0 1 17 -3M-8 -10v5h5M9 3a9.5 9.5 0 0 1 -17 3M8 10v-5h-5"/><path class="sync-check" d="M-8 0l5.5 5.5L9 -6"/></svg>` }),
        el('span', { class: 'sync-lbl' }, [el('span', { class: 'l idle', text: 'Sync now' }), el('span', { class: 'l busy', text: 'Syncing' }), el('span', { class: 'l done', text: 'Synced' })]),
      ]);
      root.append(el('div', { class: 'sync-wrap' }, [btn, el('div', { class: 'sync-meta mono', text: 'LAST SYNC · 2 MIN AGO' })]));
      const arc = btn.querySelector('.sync-arc'), meta = root.querySelector('.sync-meta');
      arc.style.strokeDasharray = C; arc.style.strokeDashoffset = C;
      let state = 'idle', prog = 0, tm = 0;
      const width = ctx.spring({ stiffness: 220, damping: 22, value: 1 });
      width.onUpdate = (v) => btn.style.setProperty('--w', clamp(v, 0, 1).toFixed(4));
      const setState = (s) => { state = s; btn.dataset.state = s; btn.classList.toggle('is-busy', s === 'busy'); btn.classList.toggle('is-done', s === 'done'); btn.disabled = s !== 'idle'; };
      const start = () => {
        if (state !== 'idle') return;
        setState('busy'); prog = 0; tm = 0; width.set(0); meta.textContent = 'SYNCING…';
        ctx.loop((dt) => {
          tm += dt; const T = UI.reduced ? 0.2 : 1.7;
          const u = clamp(tm / T, 0, 1); prog = 1 - Math.pow(1 - u, 3);
          arc.style.strokeDashoffset = C * (1 - prog);
          btn.style.setProperty('--spin', (tm * 220).toFixed(1) + 'deg');
          if (u >= 1) { setState('done'); width.set(1); meta.textContent = 'LAST SYNC · JUST NOW'; ctx.timeout(() => { setState('idle'); arc.style.strokeDashoffset = C; }, 1600); return false; }
        });
      };
      ctx.listen(btn, 'click', start);
      setState('idle');
    },
  });

  /* ============ 28 Stack Toast ============ */
  UI.register({
    id: 'stack-toast', num: 28, cat: 'feedback', stage: 'light', size: [26, 20],
    name: 'スタック・トースト', en: 'Stack Toast',
    desc: '通知が奥行きを保って重なります。ホバーで展開、横に払って消去。',
    hint: 'click notify · hover the stack · swipe a toast sideways',
    mount(root, ctx) {
      const MSGS = [['Export finished', 'report-q3.pdf is ready', 'lime'], ['New comment', 'Mika replied to your thread', 'cobalt'], ['Sync paused', 'Reconnect to continue', 'orange'], ['Build passed', '30/30 checks green', 'lime'], ['Reminder', 'Design review at 15:00', 'cobalt']];
      const stack = el('div', { class: 'toast-stack', role: 'region', 'aria-label': '通知' });
      const btn = el('button', { class: 'toast-btn', type: 'button', text: 'Notify' });
      root.append(el('div', { class: 'toast-wrap' }, [btn, stack]));
      const toasts = []; let n = 0, expanded = false;
      const layout = () => {
        const list = toasts.slice().reverse(); // newest first
        let offset = 0;
        list.forEach((t, i) => {
          if (expanded) { t.y.set(-offset); offset += t.el.offsetHeight + 0.8 * ctx.em; t.s.set(1); t.o.set(1); }
          else { t.y.set(-i * 1.1 * ctx.em); t.s.set(1 - i * 0.06); t.o.set(i > 3 ? 0 : 1); }
          t.el.style.zIndex = 10 - i;
          t.el.classList.toggle('is-back', !expanded && i > 0);
        });
        stack.classList.toggle('is-expanded', expanded);
      };
      const remove = (t) => { const i = toasts.indexOf(t); if (i < 0) return; toasts.splice(i, 1); t.el.classList.add('is-out'); clearTimeout(t.timer); ctx.timeout(() => t.el.remove(), 320); layout(); };
      const add = () => {
        const [title, body, tone] = MSGS[n++ % MSGS.length];
        const e = el('div', { class: 'toast tone-' + tone, role: 'status' }, [el('span', { class: 'toast-dot' }), el('div', { class: 'toast-body' }, [el('div', { class: 'toast-title', text: title }), el('div', { class: 'toast-text', text: body })]), el('button', { class: 'toast-x', type: 'button', 'aria-label': '閉じる', text: '✕' }), el('span', { class: 'toast-timer' })]);
        const t = { el: e, x: ctx.spring({ stiffness: 260, damping: 22 }), y: ctx.spring({ stiffness: 260, damping: 22, value: 3 * ctx.em }), s: ctx.spring({ stiffness: 260, damping: 22, value: 0.9 }), o: ctx.spring({ stiffness: 200, damping: 22, value: 0 }), timer: 0 };
        const render = () => { e.style.transform = `translate(${t.x.value.toFixed(1)}px, ${t.y.value.toFixed(1)}px) scale(${t.s.value.toFixed(3)})`; e.style.opacity = clamp(t.o.value - Math.abs(t.x.value) / (e.offsetWidth || 200), 0, 1).toFixed(3); };
        t.x.onUpdate = t.y.onUpdate = t.s.onUpdate = t.o.onUpdate = render;
        e.querySelector('.toast-x').addEventListener('click', () => remove(t));
        let x0 = 0;
        UI.drag(e, { filter: (ev) => !ev.target.closest('.toast-x'), start() { x0 = t.x.value; e.classList.add('is-grab'); }, move(s) { t.x.jump(x0 + s.dx); }, end(s) { e.classList.remove('is-grab'); const w = e.offsetWidth; if (Math.abs(t.x.value + s.vx * 0.1) > w * 0.45) { t.x.set(Math.sign(t.x.value || s.vx) * w * 1.3); ctx.timeout(() => remove(t), 200); } else t.x.set(0); } });
        stack.append(e); toasts.push(t);
        if (toasts.length > 3) remove(toasts[0]);
        t.timer = setTimeout(() => remove(t), 6000);
        e.style.setProperty('--life', '6s');
        layout(); render();
      };
      ctx.listen(btn, 'click', add);
      ctx.listen(stack, 'pointerenter', (e) => { if (e.pointerType === 'mouse') { expanded = true; layout(); } });
      ctx.listen(stack, 'pointerleave', (e) => { if (e.pointerType === 'mouse') { expanded = false; layout(); } });
      ctx.listen(stack, 'click', (e) => { if (e.target.closest('.toast-x')) return; if (!e.target.closest('.toast')) return; if (UI.coarse) { expanded = !expanded; layout(); } });
      ctx.onDestroy(() => toasts.forEach((t) => clearTimeout(t.timer)));
      ctx.timeout(add, 400);
    },
  });

  /* ============ 29 Folder Stack ============ */
  UI.register({
    id: 'folder-stack', num: 29, cat: 'feedback', stage: 'light', size: [24, 19],
    name: 'フォルダー・スタック', en: 'Folder Stack',
    desc: 'フォルダーが開き、中のファイルが展開します。',
    hint: 'click the folder · hover a file · enter',
    mount(root, ctx) {
      const files = [['Brief.pdf', '#ff6a1a'], ['Tokens.json', '#1a4dff'], ['Cover.png', '#9ee600']];
      const fileEls = files.map(([n, c], i) => el('div', { class: 'fold-file', style: `--c:${c};--i:${i}` }, [el('span', { class: 'fold-file-bar' }), el('span', { class: 'fold-file-name mono', text: n })]));
      const folder = el('button', { class: 'fold', type: 'button', 'aria-expanded': 'false', 'aria-label': 'フォルダー' }, [
        el('span', { class: 'fold-back' }), el('span', { class: 'fold-tab' }), ...fileEls, el('span', { class: 'fold-front' }, [el('span', { class: 'fold-lbl', text: 'Projects' }), el('span', { class: 'fold-cnt mono', text: '3' })]),
      ]);
      root.append(el('div', { class: 'fold-scene' }, [folder]));
      let open = false;
      const t = ctx.spring({ stiffness: 190, damping: 16 });
      t.onUpdate = (v) => folder.style.setProperty('--t', clamp(v, -0.1, 1.15).toFixed(4));
      const springs = fileEls.map(() => ctx.spring({ stiffness: 200, damping: 15 }));
      fileEls.forEach((f, i) => { springs[i].onUpdate = (v) => f.style.setProperty('--o', clamp(v, -0.1, 1.2).toFixed(4)); springs[i].jump(0); });
      let timers = [];
      const setOpen = (v) => { open = v; folder.setAttribute('aria-expanded', v); folder.classList.toggle('is-open', v); t.set(v ? 1 : 0); timers.forEach(clearTimeout); timers = fileEls.map((_, i) => setTimeout(() => springs[i].set(v ? 1 : 0), UI.reduced ? 0 : (v ? 80 + i * 60 : (2 - i) * 40))); };
      ctx.onDestroy(() => timers.forEach(clearTimeout));
      ctx.listen(folder, 'click', () => setOpen(!open));
      fileEls.forEach((f, i) => { f.addEventListener('pointerenter', () => open && springs[i].set(1.12)); f.addEventListener('pointerleave', () => open && springs[i].set(1)); });
      t.jump(0);
    },
  });

  /* ============ 30 Replay Timeline ============ */
  UI.register({
    id: 'replay-timeline', num: 30, cat: 'feedback', stage: 'dark', size: [26, 14],
    name: 'リプレイ・タイムライン', en: 'Replay Timeline',
    desc: '波形をドラッグして再生位置を変更できます。再生中のスクラブも可能。',
    hint: 'drag the waveform · play button · ← → · space',
    mount(root, ctx) {
      const DUR = 48, N = 96;
      const wave = Array.from({ length: N }, (_, i) => 0.25 + 0.75 * Math.abs(Math.sin(i * 0.37) * 0.6 + Math.sin(i * 1.3) * 0.25 + Math.sin(i * 0.11) * 0.4));
      const host = el('div', { class: 'rt-wave', tabindex: '0', role: 'slider', 'aria-label': '再生位置', 'aria-valuemin': '0', 'aria-valuemax': String(DUR), 'aria-valuenow': '0' });
      const tip = el('div', { class: 'rt-tip mono', text: '0:00' });
      const play = el('button', { class: 'rt-play', type: 'button', 'aria-label': '再生', 'aria-pressed': 'false', html: '<svg viewBox="0 0 24 24"><path class="p" d="M8 5l11 7-11 7z"/><path class="q" d="M7 5h3v14H7zM14 5h3v14h-3z"/></svg>' });
      const time = el('div', { class: 'rt-time mono' }, [el('span', { text: '0:00' }), el('span', { class: 'sep', text: ' / ' }), el('span', { text: '0:48' })]);
      root.append(el('div', { class: 'rt' }, [el('div', { class: 'rt-top' }, [play, time]), el('div', { class: 'rt-wave-wrap' }, [host, tip])]));
      let pos = 0, playing = false, hover = -1, stop = null;
      const fmt = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
      const head = ctx.spring({ stiffness: 400, damping: 30 });
      const cv = UI.canvas(host, (g, w, h) => {
        g.clearRect(0, 0, w, h);
        const p = head.value / DUR, bw = w / N, mid = h / 2;
        for (let i = 0; i < N; i++) {
          const x = i * bw, a = wave[i] * (h * 0.46), u = i / N;
          const played = u < p;
          const near = hover >= 0 ? Math.exp(-Math.pow((u - hover) * 22, 2)) : 0;
          g.fillStyle = played ? `rgba(77,120,255,${(0.9).toFixed(2)})` : `rgba(255,255,255,${(0.28 + near * 0.5).toFixed(3)})`;
          if (played && u > p - 0.02) g.fillStyle = '#c6ff2e';
          const hh = a * (1 + near * 0.35);
          g.beginPath(); g.roundRect(x + bw * 0.2, mid - hh, bw * 0.6, hh * 2, bw * 0.3); g.fill();
        }
        const hx = p * w;
        g.fillStyle = '#fff'; g.fillRect(hx - 1, 0, 2, h);
        g.beginPath(); g.arc(hx, 6, 4, 0, Math.PI * 2); g.fill();
        g.beginPath(); g.arc(hx, h - 6, 4, 0, Math.PI * 2); g.fill();
      }, ctx);
      head.onUpdate = () => { cv.draw(); time.firstChild.textContent = fmt(head.value); host.setAttribute('aria-valuenow', Math.round(head.value)); };
      const seek = (t, hard) => { pos = clamp(t, 0, DUR); hard ? head.jump(pos) : head.set(pos); };
      const setPlaying = (v) => {
        playing = v; play.setAttribute('aria-pressed', v); play.setAttribute('aria-label', v ? '一時停止' : '再生'); play.classList.toggle('is-playing', v);
        if (v && !stop) stop = ctx.loop((dt) => { pos += dt; if (pos >= DUR) { pos = DUR; head.jump(pos); setPlaying(false); return false; } head.jump(pos); });
        if (!v && stop) { stop(); stop = null; }
      };
      ctx.listen(play, 'click', () => { if (pos >= DUR) seek(0, true); setPlaying(!playing); });
      const tAt = (x) => { const r = host.getBoundingClientRect(); return clamp((x - r.left) / r.width, 0, 1) * DUR; };
      const showTip = (x) => { const r = host.getBoundingClientRect(); const u = clamp((x - r.left) / r.width, 0, 1); hover = u; tip.textContent = fmt(u * DUR); tip.style.left = (u * 100).toFixed(2) + '%'; tip.classList.add('is-on'); cv.draw(); };
      ctx.listen(host, 'pointermove', (e) => showTip(e.clientX));
      ctx.listen(host, 'pointerleave', () => { hover = -1; tip.classList.remove('is-on'); cv.draw(); });
      UI.drag(host, { start(s) { host.classList.add('is-grab'); host.focus({ preventScroll: true }); seek(tAt(s.x), true); showTip(s.x); }, move(s) { seek(tAt(s.x), true); showTip(s.x); }, end(s, e) { host.classList.remove('is-grab'); if (e.pointerType !== 'mouse') { hover = -1; tip.classList.remove('is-on'); cv.draw(); } } });
      ctx.listen(host, 'keydown', (e) => { if (e.key === 'ArrowRight') { e.preventDefault(); seek(pos + 2); } if (e.key === 'ArrowLeft') { e.preventDefault(); seek(pos - 2); } if (e.key === ' ') { e.preventDefault(); setPlaying(!playing); } if (e.key === 'Home') seek(0); });
      head.jump(0);
    },
  });
})();
