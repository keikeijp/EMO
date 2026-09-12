/* parts/texture.js — 01–06 質感 */
(function () {
  'use strict';
  const { el, svg, clamp } = UI;
  const wrapAngle = (a) => ((a + 180) % 360 + 360) % 360 - 180;

  /* ============ 01 Chrome Dial ============ */
  UI.register({
    id: 'chrome-dial', num: 1, cat: 'texture', stage: 'dark', size: [26, 22],
    name: 'クローム・ダイヤル', en: 'Chrome Dial',
    desc: 'ドラッグで回る金属のダイヤル。目盛りと数値が連動します。',
    hint: 'drag to rotate · wheel · ← → (shift ×10) · Home / End',
    mount(root, ctx) {
      const N = 41, START = -135, SWEEP = 270;
      const ticksSvg = svg('svg', { class: 'dial-ticks', viewBox: '0 0 200 200', 'aria-hidden': 'true' });
      const ticks = [];
      for (let i = 0; i < N; i++) {
        const a = (START + (SWEEP * i) / (N - 1)) * Math.PI / 180;
        const major = i % 5 === 0;
        const r1 = 84, r2 = major ? 94 : 90;
        const t = svg('line', { x1: 100 + Math.sin(a) * r1, y1: 100 - Math.cos(a) * r1, x2: 100 + Math.sin(a) * r2, y2: 100 - Math.cos(a) * r2, class: 'tick' + (major ? ' major' : '') });
        ticksSvg.append(t); ticks.push(t);
      }
      const knob = el('div', { class: 'dial-knob', tabindex: '0', role: 'slider', 'aria-label': 'ダイヤル', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': '35' }, [
        el('div', { class: 'dial-brush' }), el('div', { class: 'dial-cap' }), el('div', { class: 'dial-notch' }),
      ]);
      const gloss = el('div', { class: 'dial-gloss' });
      const readout = el('div', { class: 'dial-readout mono' }, [el('span', { class: 'v', text: '35' }), el('span', { class: 'u', text: '%' })]);
      const wrap = el('div', { class: 'dial-wrap' }, [ticksSvg, el('div', { class: 'dial-well' }), knob, gloss]);
      root.append(wrap, readout);

      let value = 35;
      const shown = ctx.spring({ stiffness: 520, damping: 34, value });
      shown.onUpdate = (v) => {
        const ang = START + (SWEEP * v) / 100;
        knob.style.transform = `rotate(${ang}deg)`;
        readout.firstChild.textContent = Math.round(v);
        const lit = Math.round(((N - 1) * v) / 100);
        for (let i = 0; i < N; i++) ticks[i].setAttribute('class', 'tick' + (i % 5 === 0 ? ' major' : '') + (i < lit ? ' lit' : i === lit ? ' cur' : ''));
      };
      shown.jump(value);
      const setValue = (v, instant) => {
        value = clamp(v, 0, 100);
        knob.setAttribute('aria-valuenow', Math.round(value));
        instant ? shown.jump(value) : shown.set(value);
      };
      // angular drag
      let prev = 0;
      const angleOf = (x, y) => { const r = wrap.getBoundingClientRect(); return Math.atan2(x - (r.left + r.width / 2), -(y - (r.top + r.height / 2))) * 180 / Math.PI; };
      UI.drag(knob, {
        start(s) { prev = angleOf(s.x, s.y); knob.classList.add('is-grab'); knob.focus({ preventScroll: true }); },
        move(s) { const a = angleOf(s.x, s.y); const d = wrapAngle(a - prev); prev = a; setValue(value + (d / SWEEP) * 100, true); },
        end() { knob.classList.remove('is-grab'); },
      });
      ctx.listen(wrap, 'wheel', (e) => { e.preventDefault(); setValue(value + (e.deltaY > 0 ? -2 : 2)); }, { passive: false });
      ctx.listen(knob, 'keydown', (e) => {
        const st = e.shiftKey ? 10 : 1;
        const m = { ArrowRight: st, ArrowUp: st, ArrowLeft: -st, ArrowDown: -st };
        if (e.key in m) { e.preventDefault(); setValue(value + m[e.key]); }
        else if (e.key === 'Home') { e.preventDefault(); setValue(0); }
        else if (e.key === 'End') { e.preventDefault(); setValue(100); }
      });
    },
  });

  /* ============ 02 Metal Toggle ============ */
  UI.register({
    id: 'metal-toggle', num: 2, cat: 'texture', stage: 'dark', size: [22, 12],
    name: 'メタル・トグル', en: 'Metal Toggle',
    desc: '金属のノブが滑り、ON/OFFとランプが切り替わります。',
    hint: 'click or drag the knob · space / enter',
    mount(root, ctx) {
      const track = el('div', { class: 'mtog-track', role: 'switch', 'aria-checked': 'false', tabindex: '0', 'aria-label': '電源' }, [
        el('div', { class: 'mtog-fill' }),
        el('div', { class: 'mtog-knob' }, [el('div', { class: 'mtog-knob-face' }), el('div', { class: 'mtog-knob-grip' })]),
      ]);
      const lamp = el('div', { class: 'mtog-lamp' }, [el('span', { class: 'bulb' }), el('span', { class: 'lbl', text: 'OFF' })]);
      root.append(el('div', { class: 'mtog' }, [track, lamp]));
      const knob = track.querySelector('.mtog-knob'), fill = track.querySelector('.mtog-fill');
      let on = false, travel = 0;
      const pos = ctx.spring({ stiffness: 520, damping: 30 });
      const measure = () => { travel = track.clientWidth - knob.offsetWidth - 2 * (0.4 * ctx.em); };
      const ro = new ResizeObserver(() => { measure(); pos.jump(on ? 1 : 0); }); ro.observe(track); ctx.onDestroy(() => ro.disconnect());
      measure();
      pos.onUpdate = (t) => {
        knob.style.transform = `translateX(${t * travel}px)`;
        fill.style.opacity = clamp(t, 0, 1);
        const mix = clamp(t, 0, 1);
        lamp.style.setProperty('--on', mix);
      };
      const commit = (v) => {
        on = v; track.setAttribute('aria-checked', on); track.classList.toggle('is-on', on);
        lamp.querySelector('.lbl').textContent = on ? 'ON' : 'OFF';
        pos.set(on ? 1 : 0);
      };
      let startT = 0;
      UI.drag(track, {
        start(s) { startT = pos.value; knob.classList.add('is-grab'); },
        move(s) { pos.jump(clamp(startT + s.dx / travel, -0.08, 1.08)); },
        end(s) {
          knob.classList.remove('is-grab');
          if (!s.moved) commit(!on);
          else commit(Math.abs(s.vx) > 250 ? s.vx > 0 : pos.value > 0.5);
        },
      });
      ctx.listen(track, 'keydown', (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); commit(!on); } if (e.key === 'ArrowRight') commit(true); if (e.key === 'ArrowLeft') commit(false); });
      pos.jump(0);
    },
  });

  /* ============ 03 Holo Card ============ */
  UI.register({
    id: 'holo-card', num: 3, cat: 'texture', stage: 'dark', size: [26, 17],
    name: 'ホログラム・カード', en: 'Holographic Card',
    desc: 'ポインターの位置に応じて箔の色と反射が変わります。',
    hint: 'hover / drag over the card · ↑↓←→ to tilt',
    mount(root, ctx) {
      const card = el('div', { class: 'holo', tabindex: '0', 'aria-label': 'ホログラムカード' }, [
        el('div', { class: 'holo-base' }, [
          el('div', { class: 'holo-chip' }),
          el('div', { class: 'holo-title', html: 'TACTILE<br>DETAILS' }),
          el('div', { class: 'holo-no mono', text: 'No. 0030 / 03' }),
          el('div', { class: 'holo-tag', text: 'HOLOGRAPHIC' }),
        ]),
        el('div', { class: 'holo-foil' }),
        el('div', { class: 'holo-lines' }),
        el('div', { class: 'holo-gloss' }),
        el('div', { class: 'holo-rim' }),
      ]);
      const scene = el('div', { class: 'holo-scene' }, [card]);
      root.append(scene);
      const rx = ctx.spring({ stiffness: 160, damping: 16 }), ry = ctx.spring({ stiffness: 160, damping: 16 });
      const px = ctx.spring({ stiffness: 200, damping: 22, value: 0.5 }), py = ctx.spring({ stiffness: 200, damping: 22, value: 0.5 });
      const render = () => {
        card.style.transform = `rotateX(${rx.value}deg) rotateY(${ry.value}deg)`;
        card.style.setProperty('--px', (px.value * 100).toFixed(2) + '%');
        card.style.setProperty('--py', (py.value * 100).toFixed(2) + '%');
        card.style.setProperty('--hue', ((px.value - 0.5) * 140 + (py.value - 0.5) * 60).toFixed(1) + 'deg');
        const ang = Math.atan2(py.value - 0.5, px.value - 0.5) * 180 / Math.PI + 90;
        card.style.setProperty('--ang', ang.toFixed(1) + 'deg');
        const lift = Math.hypot(rx.value, ry.value) / 12;
        card.style.setProperty('--lift', lift.toFixed(3));
      };
      rx.onUpdate = ry.onUpdate = px.onUpdate = py.onUpdate = render;
      render();
      const aim = (x, y, hard) => {
        const r = scene.getBoundingClientRect(); // static rect: the tilted card must not move the hit-test
        const nx = clamp((x - r.left) / r.width, 0, 1), ny = clamp((y - r.top) / r.height, 0, 1);
        const f = hard ? 'jump' : 'set';
        px[f](nx); py[f](ny); ry[f]((nx - 0.5) * 24); rx[f](-(ny - 0.5) * 18);
        card.classList.add('is-active');
      };
      const rest = () => { rx.set(0); ry.set(0); px.set(0.5); py.set(0.5); card.classList.remove('is-active'); };
      ctx.listen(scene, 'pointermove', (e) => { if (e.pointerType === 'mouse') aim(e.clientX, e.clientY); });
      ctx.listen(scene, 'pointerleave', (e) => { if (e.pointerType === 'mouse') rest(); });
      UI.drag(scene, { start(s) { aim(s.x, s.y); }, move(s) { aim(s.x, s.y); }, end() { rest(); } });
      ctx.listen(card, 'keydown', (e) => {
        const m = { ArrowLeft: [-0.25, 0], ArrowRight: [0.25, 0], ArrowUp: [0, -0.25], ArrowDown: [0, 0.25] };
        if (!(e.key in m)) return; e.preventDefault();
        const nx = clamp(px.target + m[e.key][0], 0, 1), ny = clamp(py.target + m[e.key][1], 0, 1);
        px.set(nx); py.set(ny); ry.set((nx - 0.5) * 24); rx.set(-(ny - 0.5) * 18); card.classList.add('is-active');
      });
      ctx.listen(card, 'blur', rest);
    },
  });

  /* ============ 04 Peel Ticket ============ */
  UI.register({
    id: 'peel-ticket', num: 4, cat: 'texture', stage: 'light', size: [26, 16],
    name: 'ピール・チケット', en: 'Peel Ticket',
    desc: '角を引くと裏面と影が現れてめくれます。離すと戻ります。',
    hint: 'drag the bottom-right corner · ← ↑ to peel, → ↓ to release',
    mount(root, ctx) {
      const front = el('div', { class: 'peel-front' }, [
        el('div', { class: 'peel-stub' }, [el('div', { class: 'peel-punch' }), el('div', { class: 'mono s', text: 'A-30' })]),
        el('div', { class: 'peel-body' }, [
          el('div', { class: 'peel-kicker', text: 'ADMIT ONE' }),
          el('div', { class: 'peel-title', text: 'Tactile Details' }),
          el('div', { class: 'peel-meta mono', text: 'ROW 04 · SEAT 30 · 19:30' }),
          el('div', { class: 'peel-bar' }),
        ]),
        el('div', { class: 'peel-shade' }),
      ]);
      const back = el('div', { class: 'peel-back' }, [el('div', { class: 'peel-back-inner' }, [el('div', { class: 'peel-back-mark' }), el('div', { class: 'peel-back-grid' })])]);
      const flap = el('div', { class: 'peel-flap' }, [back]);
      const ticket = el('div', { class: 'peel', tabindex: '0', role: 'img', 'aria-label': 'めくれるチケット' }, [el('div', { class: 'peel-under' }), front, flap, el('div', { class: 'peel-hint' })]);
      root.append(ticket);
      let W = 0, H = 0;
      const measure = () => { W = ticket.clientWidth; H = ticket.clientHeight; };
      const ro = new ResizeObserver(() => { measure(); render(); }); ro.observe(ticket); ctx.onDestroy(() => ro.disconnect());
      const sx = ctx.spring({ stiffness: 220, damping: 22 }), sy = ctx.spring({ stiffness: 220, damping: 22 });
      // clip rect by half-plane (X - M)·n <= 0
      function clipPoly(mx, my, nx, ny) {
        const pts = [[0, 0], [W, 0], [W, H], [0, H]];
        const out = [];
        for (let i = 0; i < 4; i++) {
          const a = pts[i], b = pts[(i + 1) % 4];
          const da = (a[0] - mx) * nx + (a[1] - my) * ny, db = (b[0] - mx) * nx + (b[1] - my) * ny;
          if (da <= 0) out.push(a);
          if ((da <= 0) !== (db <= 0)) { const t = da / (da - db); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
        }
        return out.length ? 'polygon(' + out.map((p) => `${p[0].toFixed(1)}px ${p[1].toFixed(1)}px`).join(',') + ')' : 'polygon(0 0,0 0,0 0)';
      }
      function render() {
        if (!W) return;
        const dx = sx.value, dy = sy.value; // displacement of corner (negative = toward inside)
        const d = Math.hypot(dx, dy);
        if (d < 0.5) { front.style.clipPath = ''; flap.style.display = 'none'; front.querySelector('.peel-shade').style.opacity = 0; ticket.style.setProperty('--peel', 0); return; }
        flap.style.display = '';
        const cx = W, cy = H, pxp = W + dx, pyp = H + dy;
        const mx = (cx + pxp) / 2, my = (cy + pyp) / 2;
        const nx = (cx - pxp) / d, ny = (cy - pyp) / d;
        // front keeps the negative side; the flap is the positive side reflected across the fold
        front.style.clipPath = clipPoly(mx, my, nx, ny);
        back.style.clipPath = clipPoly(mx, my, -nx, -ny);
        // reflection across fold line: X' = X - 2((X-M)·n)n
        const a = 1 - 2 * nx * nx, b = -2 * nx * ny, c = -2 * nx * ny, dd = 1 - 2 * ny * ny;
        const e = mx - (a * mx + c * my), f = my - (b * mx + dd * my);
        back.style.transform = `matrix(${a.toFixed(5)},${b.toFixed(5)},${c.toFixed(5)},${dd.toFixed(5)},${e.toFixed(2)},${f.toFixed(2)})`;
        // linear-gradient geometry: distance of the fold line along a unit direction g
        const grad = (gx, gy) => { const deg = (Math.atan2(gx, -gy) * 180 / Math.PI + 360) % 360; const L = Math.abs(W * gx) + Math.abs(H * gy); const sxp = W / 2 - gx * L / 2, syp = H / 2 - gy * L / 2; return { deg, t: (mx - sxp) * gx + (my - syp) * gy }; };
        const w = clamp(d * 0.35, 12, 60);
        const gb = grad(nx, ny); // in the flap's local space the flap lies on the +n side of the fold
        back.style.setProperty('--fold', `linear-gradient(${gb.deg}deg, transparent ${gb.t - 2}px, rgba(0,0,0,.38) ${gb.t}px, rgba(0,0,0,.05) ${gb.t + w}px, rgba(255,255,255,.18) ${gb.t + w * 1.6}px, transparent ${gb.t + w * 2.4}px)`);
        const gf = grad(-nx, -ny); // the front is shaded on the −n side, just past the fold
        const shade = front.querySelector('.peel-shade');
        shade.style.background = `linear-gradient(${gf.deg}deg, transparent ${gf.t - 2}px, rgba(0,0,0,.22) ${gf.t}px, transparent ${gf.t + w * 1.5}px)`;
        shade.style.opacity = 1;
        ticket.style.setProperty('--peel', clamp(d / Math.hypot(W, H), 0, 1).toFixed(3));
        const sh = clamp(d / 60, 0, 1);
        flap.style.filter = `drop-shadow(${(-nx * 6 * sh).toFixed(1)}px ${(-ny * 6 * sh + 4 * sh).toFixed(1)}px ${(8 + 10 * sh).toFixed(1)}px rgba(20,22,26,${(0.25 + 0.2 * sh).toFixed(2)}))`;
      }
      sx.onUpdate = sy.onUpdate = render;
      const setCorner = (dx, dy, hard) => {
        // keep the corner within the ticket diagonal span
        const maxD = Math.hypot(W, H) * 1.02;
        let d = Math.hypot(dx, dy);
        if (d > maxD) { dx *= maxD / d; dy *= maxD / d; }
        if (dx > 0) dx = 0; if (dy > 0) dy = 0;
        const f = hard ? 'jump' : 'set';
        sx[f](dx); sy[f](dy);
      };
      let ox = 0, oy = 0;
      UI.drag(ticket, {
        start(s) { const r = ticket.getBoundingClientRect(); ox = sx.value - (s.x - r.right); oy = sy.value - (s.y - r.bottom); ticket.classList.add('is-grab'); },
        move(s) { const r = ticket.getBoundingClientRect(); setCorner(s.x - r.right + ox, s.y - r.bottom + oy, true); },
        end() { ticket.classList.remove('is-grab'); sx.set(0); sy.set(0); },
      });
      ctx.listen(ticket, 'keydown', (e) => {
        const st = 0.12;
        const m = { ArrowLeft: [-W * st, -H * st * 0.5], ArrowUp: [-W * st * 0.5, -H * st], ArrowRight: [W * st, H * st * 0.5], ArrowDown: [W * st * 0.5, H * st] };
        if (!(e.key in m)) return; e.preventDefault();
        setCorner(sx.target + m[e.key][0], sy.target + m[e.key][1]);
      });
      ctx.listen(ticket, 'blur', () => { sx.set(0); sy.set(0); });
      measure(); render();
    },
  });

  /* ============ 05 Liquid Tab ============ */
  UI.register({
    id: 'liquid-tab', num: 5, cat: 'texture', stage: 'dark', size: [26, 10],
    name: 'リキッド・タブ', en: 'Liquid Tab',
    desc: 'ガラスの選択面がアイコン間を移動します。移動中は液体のように伸びます。',
    hint: 'click an icon · drag the glass · ← →',
    mount(root, ctx) {
      const ICONS = [
        ['home', 'M3 10.5 12 3l9 7.5V21h-6v-6H9v6H3z'],
        ['search', 'M11 4a7 7 0 1 1 0 14 7 7 0 0 1 0-14zm5.5 12.5L21 21'],
        ['layers', 'M12 3l9 5-9 5-9-5 9-5zm-9 9 9 5 9-5M3 16l9 5 9-5'],
        ['user', 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm-8 9a8 8 0 0 1 16 0'],
      ];
      const bar = el('div', { class: 'ltab', role: 'tablist' });
      const lens = el('div', { class: 'ltab-lens' }, [el('div', { class: 'ltab-lens-hi' })]);
      bar.append(lens);
      const btns = ICONS.map(([n, d], i) => {
        const b = el('button', { class: 'ltab-btn', type: 'button', role: 'tab', 'aria-selected': i === 0, 'aria-label': n, tabindex: i === 0 ? '0' : '-1' });
        b.append(svg('svg', { viewBox: '0 0 24 24' }), el('span', { class: 'ltab-dot' }));
        b.querySelector('svg').append(svg('path', { d }));
        bar.append(b);
        return b;
      });
      root.append(bar);
      let sel = 0;
      const x = ctx.spring({ stiffness: 240, damping: 18 });
      const centerOf = (i) => btns[i].offsetLeft + btns[i].offsetWidth / 2;
      const w = () => lens.offsetWidth;
      x.onUpdate = (v, s) => {
        const vel = clamp(Math.abs(s.velocity) / (14 * ctx.em), 0, 1.4);
        const stretch = 1 + vel * 0.45;
        lens.style.transform = `translateX(${v - w() / 2}px) scale(${stretch.toFixed(3)}, ${(1 / Math.sqrt(stretch)).toFixed(3)})`;
        for (let i = 0; i < btns.length; i++) {
          const d = Math.abs(centerOf(i) - v) / btns[i].offsetWidth;
          btns[i].style.setProperty('--near', clamp(1 - d, 0, 1).toFixed(3));
        }
      };
      const select = (i, focus) => {
        sel = clamp(i, 0, btns.length - 1);
        btns.forEach((b, k) => { b.setAttribute('aria-selected', k === sel); b.tabIndex = k === sel ? 0 : -1; b.classList.toggle('is-sel', k === sel); });
        x.set(centerOf(sel));
        if (focus) btns[sel].focus();
      };
      btns.forEach((b, i) => { b.addEventListener('click', () => select(i)); });
      ctx.listen(bar, 'keydown', (e) => { if (e.key === 'ArrowRight') { e.preventDefault(); select(sel + 1, true); } if (e.key === 'ArrowLeft') { e.preventDefault(); select(sel - 1, true); } });
      let sx0 = 0;
      UI.drag(lens, {
        start() { sx0 = x.value; lens.classList.add('is-grab'); },
        move(s) { x.jump(clamp(sx0 + s.dx, centerOf(0), centerOf(btns.length - 1))); },
        end(s) { lens.classList.remove('is-grab'); let best = 0, bd = 1e9; const proj = x.value + s.vx * 0.08; btns.forEach((_, i) => { const d = Math.abs(centerOf(i) - proj); if (d < bd) { bd = d; best = i; } }); select(best); },
      });
      const ro = new ResizeObserver(() => x.jump(centerOf(sel))); ro.observe(bar); ctx.onDestroy(() => ro.disconnect());
      x.jump(centerOf(0)); select(0);
    },
  });

  /* ============ 06 Edge Light ============ */
  UI.register({
    id: 'edge-light', num: 6, cat: 'texture', stage: 'dark', size: [26, 16],
    name: 'エッジ・ライト', en: 'Edge Light',
    desc: '細い輪郭を光が巡り、ポインターに引き寄せられます。押すと光が広がります。',
    hint: 'hover to attract the light · press to flare · space',
    mount(root, ctx) {
      const panel = el('div', { class: 'edge', tabindex: '0', role: 'button', 'aria-pressed': 'false', 'aria-label': 'エッジライト' }, [
        el('div', { class: 'edge-glow' }), el('div', { class: 'edge-line' }), el('div', { class: 'edge-glass' }),
        el('div', { class: 'edge-content' }, [el('div', { class: 'edge-k', text: 'EDGE' }), el('div', { class: 'edge-t', text: 'Light on the rim' }), el('div', { class: 'edge-s mono', text: 'IDLE · ORBIT' })]),
      ]);
      root.append(panel);
      const status = panel.querySelector('.edge-s');
      let angle = 0, drift = 40, targetAngle = null, pressed = false;
      const spread = ctx.spring({ stiffness: 180, damping: 18, value: 0 });
      spread.onUpdate = (v) => { panel.style.setProperty('--spread', v.toFixed(3)); };
      const follow = ctx.spring({ stiffness: 90, damping: 14 });
      follow.onUpdate = () => {};
      ctx.loop((dt) => {
        if (targetAngle == null) { angle += drift * dt * (ctx.reduced ? 0 : 1); }
        else {
          const d = wrapAngle(targetAngle - angle);
          angle += d * Math.min(1, dt * 9);
        }
        panel.style.setProperty('--a', (angle % 360).toFixed(2) + 'deg');
      });
      const aim = (x, y) => {
        const r = panel.getBoundingClientRect();
        targetAngle = Math.atan2(x - (r.left + r.width / 2), -(y - (r.top + r.height / 2))) * 180 / Math.PI;
        panel.classList.add('is-hover');
        status.textContent = pressed ? 'FLARE' : 'TRACK · ' + Math.round((targetAngle + 360) % 360) + '°';
      };
      const rest = () => { targetAngle = null; panel.classList.remove('is-hover'); status.textContent = 'IDLE · ORBIT'; };
      ctx.listen(panel, 'pointermove', (e) => aim(e.clientX, e.clientY));
      ctx.listen(panel, 'pointerleave', rest);
      const press = (v) => { pressed = v; panel.setAttribute('aria-pressed', v); panel.classList.toggle('is-press', v); spread.set(v ? 1 : 0); status.textContent = v ? 'FLARE' : (targetAngle == null ? 'IDLE · ORBIT' : 'TRACK'); };
      UI.drag(panel, { start(s) { press(true); aim(s.x, s.y); }, move(s) { aim(s.x, s.y); }, end(s, e) { press(false); if (e.pointerType !== 'mouse') rest(); } });
      ctx.listen(panel, 'keydown', (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); if (!e.repeat) press(true); } });
      ctx.listen(panel, 'keyup', (e) => { if (e.key === ' ' || e.key === 'Enter') press(false); });
      ctx.listen(panel, 'blur', () => press(false));
    },
  });
})();
