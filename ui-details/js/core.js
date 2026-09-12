/* core.js — shared runtime: registry, ticker, springs, pointer drag, canvas helpers */
(function () {
  'use strict';

  const reducedMQ = matchMedia('(prefers-reduced-motion: reduce)');
  const coarseMQ = matchMedia('(pointer: coarse)');

  const UI = {
    parts: [],
    register(p) { this.parts.push(p); },
    get reduced() { return reducedMQ.matches; },
    get coarse() { return coarseMQ.matches; },
    clamp(v, a, b) { return v < a ? a : v > b ? b : v; },
    lerp(a, b, t) { return a + (b - a) * t; },
    map(v, a, b, c, d) { return c + (d - c) * ((v - a) / (b - a)); },
    el(tag, attrs, children) {
      const ns = attrs && attrs.ns;
      const e = ns ? document.createElementNS(ns, tag) : document.createElement(tag);
      if (attrs) for (const k in attrs) {
        if (k === 'ns') continue;
        const v = attrs[k];
        if (k === 'class') e.setAttribute('class', v);
        else if (k === 'text') e.textContent = v;
        else if (k === 'html') e.innerHTML = v;
        else if (k === 'style') e.style.cssText = v;
        else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
        else e.setAttribute(k, v);
      }
      if (children) for (const c of children) if (c) e.append(c);
      return e;
    },
    svg(tag, attrs) { return UI.el(tag, Object.assign({ ns: 'http://www.w3.org/2000/svg' }, attrs)); },
    fmt(n, d = 0) { return n.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }); },
  };

  /* ---------- Ticker: single rAF loop shared by everything ---------- */
  const subs = new Set();
  let raf = 0, last = 0;
  function frame(now) {
    raf = 0;
    const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
    last = now;
    for (const fn of Array.from(subs)) {
      try { if (fn(dt, now) === false) subs.delete(fn); } catch (err) { subs.delete(fn); console.error(err); }
    }
    if (subs.size) raf = requestAnimationFrame(frame);
  }
  UI.tick = {
    add(fn) { subs.add(fn); if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); } return () => subs.delete(fn); },
    remove(fn) { subs.delete(fn); },
  };
  document.addEventListener('visibilitychange', () => { if (!document.hidden && subs.size && !raf) { last = performance.now(); raf = requestAnimationFrame(frame); } });

  /* ---------- Spring: retargetable, velocity-preserving ---------- */
  class Spring {
    constructor(opts = {}) {
      this.k = opts.stiffness ?? 180;
      this.c = opts.damping ?? 18;
      this.m = opts.mass ?? 1;
      this.precision = opts.precision ?? 0.005;
      this.value = opts.value ?? 0;
      this.target = this.value;
      this.velocity = 0;
      this.onUpdate = opts.onUpdate || null;
      this.onRest = opts.onRest || null;
      this.ctx = opts.ctx || null;
      this._stop = null;
      this._step = this._step.bind(this);
    }
    get active() { return !!this._stop; }
    set(target, opts) {
      this.target = target;
      if (opts && opts.velocity != null) this.velocity += opts.velocity;
      const instant = UI.reduced || (this.ctx && this.ctx.visible === false) || (opts && opts.instant);
      if (instant) return this.jump(target);
      if (!this._stop) this._stop = UI.tick.add(this._step);
      return this;
    }
    jump(v) {
      this.value = this.target = v; this.velocity = 0;
      if (this._stop) { this._stop(); this._stop = null; }
      if (this.onUpdate) this.onUpdate(this.value, this);
      if (this.onRest) this.onRest(this.value, this);
      return this;
    }
    kick(v) { this.velocity += v; if (!this._stop) this._stop = UI.tick.add(this._step); return this; }
    stop() { if (this._stop) { this._stop(); this._stop = null; } }
    _step(dt) {
      // sub-step for stability with stiff springs
      const n = Math.max(1, Math.ceil(dt / (1 / 120)));
      const h = dt / n;
      for (let i = 0; i < n; i++) {
        const f = -this.k * (this.value - this.target) - this.c * this.velocity;
        this.velocity += (f / this.m) * h;
        this.value += this.velocity * h;
      }
      const done = Math.abs(this.velocity) < this.precision && Math.abs(this.value - this.target) < this.precision;
      if (done) { this.value = this.target; this.velocity = 0; }
      if (this.onUpdate) this.onUpdate(this.value, this);
      if (done) { this._stop = null; if (this.onRest) this.onRest(this.value, this); return false; }
    }
  }
  UI.Spring = Spring;

  /* ---------- Pointer drag with capture, velocity, and keyboard-friendly helpers ---------- */
  UI.drag = function (el, h) {
    let id = null, sx = 0, sy = 0, lx = 0, ly = 0, lt = 0, vx = 0, vy = 0, state = null;
    const down = (e) => {
      if (id !== null) return;
      if (e.button != null && e.button !== 0) return;
      if (h.filter && !h.filter(e)) return;
      id = e.pointerId;
      try { el.setPointerCapture(id); } catch (_) {}
      sx = lx = e.clientX; sy = ly = e.clientY; lt = performance.now(); vx = vy = 0;
      state = { sx, sy, x: sx, y: sy, dx: 0, dy: 0, vx: 0, vy: 0, e, el, moved: false };
      if (h.start && h.start(state, e) === false) { release(); return; }
      if (h.preventDefault !== false) e.preventDefault();
    };
    const move = (e) => {
      if (e.pointerId !== id) return;
      const now = performance.now(), dt = Math.max(1, now - lt);
      const nvx = (e.clientX - lx) / dt * 1000, nvy = (e.clientY - ly) / dt * 1000;
      vx = vx * 0.5 + nvx * 0.5; vy = vy * 0.5 + nvy * 0.5;
      lx = e.clientX; ly = e.clientY; lt = now;
      state.x = lx; state.y = ly; state.dx = lx - sx; state.dy = ly - sy; state.vx = vx; state.vy = vy; state.e = e;
      if (!state.moved && Math.hypot(state.dx, state.dy) > 2) state.moved = true;
      if (h.move) h.move(state, e);
    };
    const up = (e) => {
      if (e.pointerId !== id) return;
      // stale velocity if pointer paused before release
      if (performance.now() - lt > 80) { state.vx = 0; state.vy = 0; }
      const s = state; release();
      if (h.end) h.end(s, e);
    };
    const release = () => { try { if (id !== null) el.releasePointerCapture(id); } catch (_) {} id = null; state = null; };
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('lostpointercapture', (e) => { if (e.pointerId === id && state) { const s = state; release(); if (h.end) h.end(s, e); } });
    if (h.touchAction !== false) el.style.touchAction = h.touchAction || 'none';
    return () => { el.removeEventListener('pointerdown', down); el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up); };
  };

  /* ---------- Hi-DPI canvas bound to an element's size ---------- */
  UI.canvas = function (host, draw, ctxRef) {
    const c = document.createElement('canvas');
    c.className = 'ui-canvas';
    host.append(c);
    const g = c.getContext('2d');
    const st = { c, g, w: 0, h: 0, dpr: 1, draw() { if (st.w && st.h) draw(g, st.w, st.h, st); } };
    const resize = () => {
      const r = host.getBoundingClientRect();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = Math.max(1, Math.round(r.width)), hh = Math.max(1, Math.round(r.height));
      if (w === st.w && hh === st.h && dpr === st.dpr) return;
      st.w = w; st.h = hh; st.dpr = dpr;
      c.width = Math.round(w * dpr); c.height = Math.round(hh * dpr);
      c.style.width = w + 'px'; c.style.height = hh + 'px';
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      st.draw();
    };
    const ro = new ResizeObserver(resize);
    ro.observe(host);
    resize();
    st.destroy = () => ro.disconnect();
    if (ctxRef) ctxRef.onDestroy(st.destroy);
    return st;
  };

  /* ---------- Per-instance context ---------- */
  UI.createContext = function (root, opts = {}) {
    const cleanups = [];
    const loops = new Set();
    const ctx = {
      root,
      visible: true,
      get reduced() { return UI.reduced; },
      get coarse() { return UI.coarse; },
      get em() { return parseFloat(getComputedStyle(root).fontSize) || 10; },
      spring(o) { const s = new Spring(Object.assign({ ctx }, o)); cleanups.push(() => s.stop()); return s; },
      loop(fn) {
        // animation loop that only runs while visible; returns stop()
        const rec = { fn, stop: null };
        const run = () => { if (!rec.stop && ctx.visible) rec.stop = UI.tick.add((dt, now) => { if (!ctx.visible) { rec.stop = null; return false; } return fn(dt, now); }); };
        rec.run = run; loops.add(rec); run();
        const stop = () => { if (rec.stop) rec.stop(); rec.stop = null; loops.delete(rec); };
        cleanups.push(stop);
        return stop;
      },
      setVisible(v) {
        if (ctx.visible === v) return;
        ctx.visible = v;
        if (v) loops.forEach((r) => r.run());
        root.classList.toggle('is-offscreen', !v);
      },
      timeout(fn, ms) { const t = setTimeout(fn, ms); cleanups.push(() => clearTimeout(t)); return t; },
      onDestroy(fn) { cleanups.push(fn); },
      listen(target, type, fn, o) { target.addEventListener(type, fn, o); cleanups.push(() => target.removeEventListener(type, fn, o)); },
      destroy() { cleanups.splice(0).forEach((f) => { try { f(); } catch (_) {} }); loops.clear(); },
    };
    return ctx;
  };

  UI.mount = function (part, host) {
    const root = document.createElement('div');
    root.className = 'part part-' + part.id + ' stage-' + (part.stage || 'dark');
    root.style.setProperty('--w', part.size[0] + 'em');
    root.style.setProperty('--h', part.size[1] + 'em');
    host.append(root);
    const ctx = UI.createContext(root);
    const api = part.mount(root, ctx) || {};
    return {
      root, ctx, api,
      destroy() { ctx.destroy(); if (api.destroy) api.destroy(); root.remove(); },
    };
  };

  window.UI = UI;
})();
