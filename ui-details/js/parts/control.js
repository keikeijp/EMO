/* parts/control.js — 07–12 操作 */
(function () {
  'use strict';
  const { el, svg, clamp } = UI;

  /* ============ 07 Spring Slider ============ */
  UI.register({
    id: 'spring-slider', num: 7, cat: 'control', stage: 'dark', size: [26, 12],
    name: 'スプリング・スライダー', en: 'Spring Slider',
    desc: 'ノブに合わせてコイルが伸び縮みします。離すと余韻で揺れます。',
    hint: 'drag the knob · click the track · ← → (shift ×10)',
    mount(root, ctx) {
      const W = 22, PAD = 1.4;
      const wrap = el('div', { class: 'sspr' });
      const track = el('div', { class: 'sspr-track' });
      const coil = svg('svg', { class: 'sspr-coil', viewBox: `0 0 ${W * 10} 40`, preserveAspectRatio: 'none', 'aria-hidden': 'true' });
      const shadowPath = svg('path', { class: 'coil-shadow' }), backPath = svg('path', { class: 'coil-back' }), frontPath = svg('path', { class: 'coil-front' });
      coil.append(shadowPath, backPath, frontPath);
      const anchor = el('div', { class: 'sspr-anchor' });
      const knob = el('div', { class: 'sspr-knob', tabindex: '0', role: 'slider', 'aria-label': 'スプリングスライダー', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': '40' }, [el('div', { class: 'sspr-knob-face' })]);
      const readout = el('div', { class: 'sspr-readout mono', text: '40' });
      wrap.append(track, coil, anchor, knob, readout);
      root.append(wrap);
      let value = 40;
      const pos = ctx.spring({ stiffness: 260, damping: 13, value: 40 });
      const range = () => wrap.clientWidth - PAD * 2 * ctx.em;
      function drawCoil(px) {
        const x0 = PAD * 10 * 0.5 + 6, x1 = px / ctx.em * 10 + PAD * 10 - 4; // in viewBox units (10 per em)
        const len = Math.max(4, x1 - x0), n = 16, amp = 12, cy = 20;
        let back = `M${x0} ${cy}`, front = '';
        for (let i = 0; i < n; i++) {
          const xa = x0 + (len * i) / n, xb = x0 + (len * (i + 0.5)) / n, xc = x0 + (len * (i + 1)) / n;
          back += ` C ${xa + len / n * 0.3} ${cy - amp}, ${xb - len / n * 0.3} ${cy - amp}, ${xb} ${cy}`;
          front += ` M${xb} ${cy} C ${xb + len / n * 0.3} ${cy + amp}, ${xc - len / n * 0.3} ${cy + amp}, ${xc} ${cy}`;
        }
        backPath.setAttribute('d', back); frontPath.setAttribute('d', front); shadowPath.setAttribute('d', back + front.replace(/M/g, 'M'));
        const compress = clamp(1 - len / (W * 10 - 40), 0, 1);
        coil.style.setProperty('--stress', compress.toFixed(3));
      }
      pos.onUpdate = (v) => {
        const px = (v / 100) * range();
        knob.style.transform = `translateX(${px}px)`;
        drawCoil(px);
        readout.textContent = Math.round(v);
        track.style.setProperty('--p', (v / 100).toFixed(4));
      };
      const setValue = (v, hard) => { value = clamp(v, 0, 100); knob.setAttribute('aria-valuenow', Math.round(value)); hard ? pos.jump(value) : pos.set(value); };
      let v0 = 0;
      UI.drag(knob, {
        start() { v0 = value; knob.classList.add('is-grab'); knob.focus({ preventScroll: true }); },
        move(s) { setValue(v0 + (s.dx / range()) * 100, true); },
        end(s) { knob.classList.remove('is-grab'); pos.kick((s.vx / range()) * 100 * 0.6); pos.set(value); },
      });
      ctx.listen(track, 'pointerdown', (e) => { const r = wrap.getBoundingClientRect(); setValue(((e.clientX - r.left - PAD * ctx.em) / range()) * 100); knob.focus({ preventScroll: true }); });
      ctx.listen(knob, 'keydown', (e) => {
        const st = e.shiftKey ? 10 : 2;
        if (e.key === 'ArrowRight' || e.key === 'ArrowUp') { e.preventDefault(); setValue(value + st); }
        if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') { e.preventDefault(); setValue(value - st); }
        if (e.key === 'Home') setValue(0); if (e.key === 'End') setValue(100);
      });
      const ro = new ResizeObserver(() => pos.jump(value)); ro.observe(wrap); ctx.onDestroy(() => ro.disconnect());
      pos.jump(value);
    },
  });

  /* ============ 08 Pressure Button ============ */
  UI.register({
    id: 'pressure-button', num: 8, cat: 'control', stage: 'light', size: [24, 15],
    name: 'プレッシャー・ボタン', en: 'Pressure Button',
    desc: '押すとキャップが沈み、側面の厚みと接地する影が変わります。',
    hint: 'press and hold · space / enter',
    mount(root, ctx) {
      let count = 0;
      const cap = el('div', { class: 'pbtn-cap' }, [el('div', { class: 'pbtn-face' }, [el('span', { class: 'pbtn-lbl', text: 'PRESS' }), el('span', { class: 'pbtn-cnt mono', text: '0' })])]);
      const btn = el('button', { class: 'pbtn', type: 'button', 'aria-label': 'プレッシャーボタン' }, [el('div', { class: 'pbtn-shadow' }), el('div', { class: 'pbtn-side' }), cap]);
      root.append(el('div', { class: 'pbtn-wrap' }, [btn]));
      const depth = ctx.spring({ stiffness: 420, damping: 22 });
      depth.onUpdate = (d) => { btn.style.setProperty('--d', clamp(d, -0.15, 1.1).toFixed(4)); };
      let down = false;
      const press = (v, pressure) => {
        if (down === v && v) { depth.set(clamp(0.55 + pressure * 0.6, 0.55, 1.1)); return; }
        down = v; btn.classList.toggle('is-down', v);
        if (v) depth.set(clamp(0.55 + pressure * 0.6, 0.55, 1.1));
        else { depth.set(0); count++; cap.querySelector('.pbtn-cnt').textContent = count; btn.classList.add('is-pop'); ctx.timeout(() => btn.classList.remove('is-pop'), 300); }
      };
      UI.drag(btn, {
        start(s, e) { press(true, e.pointerType === 'mouse' ? 0.5 : e.pressure || 0.5); },
        move(s, e) { if (e.pointerType !== 'mouse') press(true, e.pressure || 0.5); },
        end() { press(false); },
      });
      ctx.listen(btn, 'keydown', (e) => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); press(true, 0.6); } });
      ctx.listen(btn, 'keyup', (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); if (down) press(false); } });
      ctx.listen(btn, 'blur', () => { if (down) press(false); });
      ctx.listen(btn, 'click', (e) => e.preventDefault());
    },
  });

  /* ============ 09 Slide to Send ============ */
  UI.register({
    id: 'slide-to-send', num: 9, cat: 'control', stage: 'dark', size: [26, 10],
    name: 'スライド・トゥ・センド', en: 'Slide to Send',
    desc: '右端まで引くと送信完了。途中で離すと戻ります。',
    hint: 'drag the handle to the end · → to advance, enter to send',
    mount(root, ctx) {
      const handle = el('div', { class: 'sts-handle', tabindex: '0', role: 'slider', 'aria-label': 'スライドして送信', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': '0' }, [
        svg('svg', { viewBox: '0 0 24 24', class: 'sts-arrow' }), svg('svg', { viewBox: '0 0 24 24', class: 'sts-check' }),
      ]);
      handle.querySelector('.sts-arrow').append(svg('path', { d: 'M5 12h13M13 6l6 6-6 6' }));
      handle.querySelector('.sts-check').append(svg('path', { d: 'M5 12.5l4.5 4.5L19 7' }));
      const track = el('div', { class: 'sts' }, [el('div', { class: 'sts-fill' }), el('div', { class: 'sts-label', text: 'Slide to send' }), el('div', { class: 'sts-done', text: 'Sent' }), handle]);
      root.append(track);
      let done = false, travel = 0, p = 0;
      const pos = ctx.spring({ stiffness: 300, damping: 24 });
      const measure = () => { travel = track.clientWidth - handle.offsetWidth - 0.8 * ctx.em; };
      const ro = new ResizeObserver(() => { measure(); pos.jump(pos.value); }); ro.observe(track); ctx.onDestroy(() => ro.disconnect());
      pos.onUpdate = (v) => { handle.style.transform = `translateX(${v * travel}px)`; track.style.setProperty('--p', clamp(v, 0, 1).toFixed(4)); handle.setAttribute('aria-valuenow', Math.round(clamp(v, 0, 1) * 100)); };
      const complete = () => {
        if (done) return; done = true; p = 1; pos.set(1);
        track.classList.add('is-done'); handle.setAttribute('aria-valuetext', '送信しました');
        ctx.timeout(() => { done = false; track.classList.remove('is-done'); p = 0; pos.set(0); handle.removeAttribute('aria-valuetext'); }, 1800);
      };
      let p0 = 0;
      UI.drag(handle, {
        start() { if (done) return false; p0 = pos.value; handle.classList.add('is-grab'); handle.focus({ preventScroll: true }); },
        move(s) { p = clamp(p0 + s.dx / travel, 0, 1); pos.jump(p); if (p >= 0.995) complete(); },
        end(s) { handle.classList.remove('is-grab'); if (done) return; if (p + s.vx / travel * 0.12 >= 0.95) complete(); else { p = 0; pos.set(0); } },
      });
      ctx.listen(handle, 'keydown', (e) => {
        if (done) return;
        if (e.key === 'ArrowRight') { e.preventDefault(); p = clamp(p + 0.15, 0, 1); pos.set(p); if (p >= 1) complete(); }
        if (e.key === 'ArrowLeft') { e.preventDefault(); p = clamp(p - 0.15, 0, 1); pos.set(p); }
        if (e.key === 'Enter') { e.preventDefault(); complete(); }
        if (e.key === 'Escape') { p = 0; pos.set(0); }
      });
      measure(); pos.jump(0);
    },
  });

  /* ============ 10 Magnetic Button ============ */
  UI.register({
    id: 'magnetic-button', num: 10, cat: 'control', stage: 'dark', size: [26, 14],
    name: 'マグネティック・ボタン', en: 'Magnetic Button',
    desc: 'カーソルに表面が吸い付くように追従し、離れると揺れて戻ります。',
    hint: 'move the pointer near the button · click',
    mount(root, ctx) {
      const btn = el('button', { class: 'mag', type: 'button' }, [el('span', { class: 'mag-body' }, [el('span', { class: 'mag-gloss' }), el('span', { class: 'mag-lbl', text: 'Attract' }), el('span', { class: 'mag-ico', text: '⟶' })])]);
      const field = el('div', { class: 'mag-field' }, [el('div', { class: 'mag-ring' }), btn]);
      root.append(field);
      const body = btn.querySelector('.mag-body'), lbl = btn.querySelector('.mag-lbl');
      const x = ctx.spring({ stiffness: 140, damping: 9 }), y = ctx.spring({ stiffness: 140, damping: 9 });
      const gx = ctx.spring({ stiffness: 200, damping: 18, value: 0.5 }), gy = ctx.spring({ stiffness: 200, damping: 18, value: 0.3 });
      const press = ctx.spring({ stiffness: 500, damping: 26 });
      const render = () => {
        btn.style.transform = `translate(${x.value.toFixed(2)}px, ${y.value.toFixed(2)}px) scale(${(1 - press.value * 0.06).toFixed(3)})`;
        lbl.style.transform = `translate(${(x.value * 0.35).toFixed(2)}px, ${(y.value * 0.35).toFixed(2)}px)`;
        body.style.setProperty('--gx', (gx.value * 100).toFixed(1) + '%');
        body.style.setProperty('--gy', (gy.value * 100).toFixed(1) + '%');
      };
      x.onUpdate = y.onUpdate = gx.onUpdate = gy.onUpdate = press.onUpdate = render;
      render();
      const R = () => 8 * ctx.em;
      const aim = (cx, cy) => {
        // measure from the untransformed layout position so the target never depends on the current offset
        const fr = field.getBoundingClientRect();
        const r = { left: fr.left + btn.offsetLeft, top: fr.top + btn.offsetTop, width: btn.offsetWidth, height: btn.offsetHeight };
        const dx = cx - (r.left + r.width / 2), dy = cy - (r.top + r.height / 2);
        const d = Math.hypot(dx, dy), rad = R();
        if (d < rad + r.width / 2) {
          const f = 0.42 * clamp(1 - Math.max(0, d - r.width / 2) / rad, 0, 1) + 0.12;
          x.set(dx * f); y.set(dy * f);
          gx.set(clamp((cx - r.left) / r.width, 0, 1)); gy.set(clamp((cy - r.top) / r.height, 0, 1));
          btn.classList.add('is-near');
          field.style.setProperty('--near', 1);
        } else rest();
      };
      const rest = () => { x.set(0); y.set(0); gx.set(0.5); gy.set(0.3); btn.classList.remove('is-near'); field.style.setProperty('--near', 0); };
      ctx.listen(field, 'pointermove', (e) => aim(e.clientX, e.clientY));
      ctx.listen(field, 'pointerleave', rest);
      ctx.listen(btn, 'pointerdown', () => press.set(1));
      ctx.listen(btn, 'pointerup', () => press.set(0));
      ctx.listen(btn, 'pointercancel', () => press.set(0));
      ctx.listen(btn, 'keydown', (e) => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { press.set(1); x.set(0); y.set(-4); } });
      ctx.listen(btn, 'keyup', () => { press.set(0); y.set(0); });
      ctx.listen(btn, 'click', () => { press.jump(1); press.set(0); btn.classList.add('is-hit'); ctx.timeout(() => btn.classList.remove('is-hit'), 380); });
    },
  });

  /* ============ 11 Shutter Toggle ============ */
  UI.register({
    id: 'shutter-toggle', num: 11, cat: 'control', stage: 'dark', size: [22, 18],
    name: 'シャッター・トグル', en: 'Shutter Toggle',
    desc: 'レンズの羽根が連動して開閉します。ドラッグで絞りを連続的に調整。',
    hint: 'click to toggle · drag around the ring · space · ← →',
    mount(root, ctx) {
      const N = 6, R = 44, OPEN = 16, CLOSED = 90;
      const s = svg('svg', { class: 'shut', viewBox: '-50 -50 100 100', tabindex: '0', role: 'switch', 'aria-checked': 'true', 'aria-label': 'シャッター' });
      const defs = svg('defs');
      defs.innerHTML = `<clipPath id="shut-clip-${ctx.em}-${Math.random().toString(36).slice(2, 6)}"><circle r="${R}"/></clipPath>
        <radialGradient id="shut-lens" cx="35%" cy="30%" r="80%"><stop offset="0" stop-color="#3b6cff"/><stop offset=".45" stop-color="#0b1e5e"/><stop offset="1" stop-color="#03071a"/></radialGradient>
        <linearGradient id="shut-blade-${ctx.em}" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="${R * 0.9}" y2="0"><stop offset="0" stop-color="#8a9099"/><stop offset=".12" stop-color="#5a616a"/><stop offset=".55" stop-color="#3a3f47"/><stop offset="1" stop-color="#2a2e34"/></linearGradient>`;
      const clipId = defs.querySelector('clipPath').id;
      s.append(defs);
      const ring = svg('circle', { r: 48, class: 'shut-ring' });
      const lens = svg('circle', { r: R, fill: 'url(#shut-lens)' });
      const bladesG = svg('g', { 'clip-path': `url(#${clipId})` });
      const blades = [];
      for (let i = 0; i < N; i++) {
        const g = svg('g', { transform: `rotate(${(i * 360) / N})` });
        const inner = svg('g', { transform: `translate(${R} 0)` });
        const b = svg('g');
        b.append(svg('path', { d: `M0 -${3 * R} L0 ${3 * R} L${3 * R} ${3 * R} L${3 * R} -${3 * R} Z`, class: 'shut-blade', fill: `url(#shut-blade-${ctx.em})` }), svg('line', { x1: 0, y1: -3 * R, x2: 0, y2: 3 * R, class: 'shut-edge' }), svg('line', { x1: 1.2, y1: -3 * R, x2: 1.2, y2: 3 * R, class: 'shut-edge2' }));
        inner.append(b); g.append(inner); bladesG.append(g); blades.push(b);
      }
      const glass = svg('circle', { r: R, class: 'shut-glass' });
      const bezel = svg('circle', { r: 47, class: 'shut-bezel' });
      s.append(ring, lens, bladesG, glass, bezel);
      const wrap = el('div', { class: 'shut-wrap' }, [s, el('div', { class: 'shut-lbl mono', text: 'OPEN  f/1.8' })]);
      root.append(wrap);
      const lbl = wrap.querySelector('.shut-lbl');
      let open = true;
      const beta = ctx.spring({ stiffness: 190, damping: 17, value: OPEN });
      beta.onUpdate = (b) => {
        blades.forEach((bl) => bl.setAttribute('transform', `rotate(${b})`));
        const t = clamp((b - OPEN) / (CLOSED - OPEN), 0, 1);
        s.style.setProperty('--open', (1 - t).toFixed(3));
        lbl.textContent = (t > 0.98 ? 'CLOSED' : t < 0.05 ? 'OPEN ' : 'STOP ') + '  f/' + (1.8 + t * 20.2).toFixed(1);
      };
      beta.jump(OPEN);
      const commit = (o) => { open = o; s.setAttribute('aria-checked', o); beta.set(o ? OPEN : CLOSED); };
      let prev = 0, b0 = 0;
      const angleOf = (x, y) => { const r = s.getBoundingClientRect(); return Math.atan2(y - (r.top + r.height / 2), x - (r.left + r.width / 2)) * 180 / Math.PI; };
      UI.drag(s, {
        start(st) { prev = angleOf(st.x, st.y); b0 = beta.value; },
        move(st) { const a = angleOf(st.x, st.y); let d = a - prev; d = ((d + 540) % 360) - 180; prev = a; b0 = clamp(b0 + d * 0.8, OPEN - 4, CLOSED + 3); beta.jump(b0); },
        end(st) { if (!st.moved) commit(!open); else commit(beta.value < (OPEN + CLOSED) / 2); },
      });
      ctx.listen(s, 'keydown', (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); commit(!open); } if (e.key === 'ArrowLeft') commit(true); if (e.key === 'ArrowRight') commit(false); });
    },
  });

  /* ============ 12 Morph Player ============ */
  UI.register({
    id: 'morph-player', num: 12, cat: 'control', stage: 'dark', size: [22, 16],
    name: 'モーフ・プレイヤー', en: 'Morph Player',
    desc: '再生と停止のアイコンが滑らかに変形します。リングが進行を示します。',
    hint: 'click to play / pause · space',
    mount(root, ctx) {
      const PAUSE = [[7, 5, 10, 5, 10, 19, 7, 19], [14, 5, 17, 5, 17, 19, 14, 19]];
      const PLAY = [[7, 4, 13, 8, 13, 16, 7, 20], [13, 8, 19, 12, 19, 12, 13, 16]];
      const s = svg('svg', { viewBox: '0 0 24 24', class: 'mp-icon' });
      const p1 = svg('path'), p2 = svg('path'); s.append(p1, p2);
      const ringS = svg('svg', { viewBox: '0 0 120 120', class: 'mp-ring' });
      const rTrack = svg('circle', { cx: 60, cy: 60, r: 54, class: 'mp-track' }), rProg = svg('circle', { cx: 60, cy: 60, r: 54, class: 'mp-prog' }), rHead = svg('circle', { r: 3.2, class: 'mp-head' });
      ringS.append(rTrack, rProg, rHead);
      const btn = el('button', { class: 'mp-btn', type: 'button', 'aria-label': '再生', 'aria-pressed': 'false' }, [el('span', { class: 'mp-face' }, [s])]);
      const time = el('div', { class: 'mp-time mono', html: '<span>0:00</span><span class="sep">/</span><span>0:30</span>' });
      root.append(el('div', { class: 'mp' }, [ringS, btn, time]));
      const C = 2 * Math.PI * 54;
      rProg.style.strokeDasharray = C; rProg.style.strokeDashoffset = C;
      let playing = false, t = 0, progress = 0;
      const morph = ctx.spring({ stiffness: 260, damping: 20 });
      const lerpPath = (A, B, k) => 'M' + A.map((v, i) => (v + (B[i] - v) * k).toFixed(2)).reduce((acc, v, i) => acc + (i % 2 ? ' ' + v : (i ? ' L' : '') + v), '') + ' Z';
      morph.onUpdate = (k) => { p1.setAttribute('d', lerpPath(PLAY[0], PAUSE[0], k)); p2.setAttribute('d', lerpPath(PLAY[1], PAUSE[1], k)); btn.style.setProperty('--k', k.toFixed(3)); };
      morph.jump(0);
      const renderRing = () => {
        rProg.style.strokeDashoffset = C * (1 - progress);
        const a = progress * Math.PI * 2 - Math.PI / 2;
        rHead.setAttribute('cx', 60 + Math.cos(a) * 54); rHead.setAttribute('cy', 60 + Math.sin(a) * 54);
        time.firstChild.textContent = '0:' + String(Math.floor(progress * 30)).padStart(2, '0');
      };
      renderRing();
      let stopLoop = null;
      const toggle = () => {
        playing = !playing; btn.setAttribute('aria-pressed', playing); btn.setAttribute('aria-label', playing ? '一時停止' : '再生'); btn.classList.toggle('is-playing', playing);
        morph.set(playing ? 1 : 0);
        if (playing && !stopLoop) stopLoop = ctx.loop((dt) => { progress += dt / 30; if (progress >= 1) { progress = 0; toggle(); return false; } renderRing(); });
        if (!playing && stopLoop) { stopLoop(); stopLoop = null; }
      };
      ctx.listen(btn, 'click', toggle);
      ctx.listen(btn, 'keydown', (e) => { if (e.key === ' ' && !e.repeat) { e.preventDefault(); toggle(); } });
    },
  });
})();
