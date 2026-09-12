const loadPlaywright = async () => { try { return await import('playwright'); } catch { const { execSync } = await import('node:child_process'); return import(execSync('npm root -g').toString().trim() + '/playwright/index.mjs'); } };
const { chromium } = await loadPlaywright();
const out = new URL('./shots/', import.meta.url).pathname; (await import('node:fs')).mkdirSync(out, { recursive: true });
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
const errors = [], results = [];
page.on('pageerror', e => errors.push('pageerror: ' + e.message));
page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
await page.goto(process.env.BASE || 'http://localhost:8123/ui-details/', { waitUntil: 'networkidle' });
await page.waitForTimeout(400);

const open = async (id) => { await page.evaluate((id) => { const p = window.__gallery.parts.find(p => p.id === id); window.__gallery.openModal(p); }, id); await page.waitForTimeout(350); };
const stage = () => page.locator('#modal-stage');
const box = async (sel) => { const b = await stage().locator(sel).first().boundingBox(); if (!b) throw new Error('no box ' + sel); return { ...b, cx: b.x + b.width / 2, cy: b.y + b.height / 2 }; };
const drag = async (x0, y0, x1, y1, steps = 12, holdMs = 0) => { await page.mouse.move(x0, y0); await page.mouse.down(); for (let i = 1; i <= steps; i++) { await page.mouse.move(x0 + (x1 - x0) * i / steps, y0 + (y1 - y0) * i / steps); await page.waitForTimeout(16); } if (holdMs) await page.waitForTimeout(holdMs); };
const shot = (n) => page.screenshot({ path: `${out}/${n}.png`, clip: { x: 40, y: 20, width: 1200, height: 860 } });
const check = (name, ok, info = '') => { results.push(`${ok ? 'PASS' : 'FAIL'} ${name} ${info}`); };
const txt = (sel) => stage().locator(sel).first().textContent();
const attr = (sel, a) => stage().locator(sel).first().getAttribute(a);

// 01 dial: drag around center
await open('chrome-dial');
{ const b = await box('.dial-knob'); const r = b.width * 0.3; const a0 = -2.2, a1 = 0.6; await page.mouse.move(b.cx + Math.sin(a0) * r, b.cy - Math.cos(a0) * r); await page.mouse.down(); for (let i = 1; i <= 20; i++) { const a = a0 + (a1 - a0) * i / 20; await page.mouse.move(b.cx + Math.sin(a) * r, b.cy - Math.cos(a) * r); await page.waitForTimeout(16); } await shot('01-dial-drag'); await page.mouse.up(); const v = +(await txt('.dial-readout .v')); check('01 dial drag changes value', v > 60, 'v=' + v); await page.keyboard.press('ArrowRight'); await page.waitForTimeout(300); check('01 dial keyboard', +(await txt('.dial-readout .v')) === v + 1); }
// 02 toggle: click, then drag back
await open('metal-toggle');
{ const b = await box('.mtog-track'); await page.mouse.click(b.cx, b.cy); await page.waitForTimeout(500); check('02 toggle click on', (await attr('.mtog-track', 'aria-checked')) === 'true'); await shot('02-toggle-on'); const k = await box('.mtog-knob'); await drag(k.cx, k.cy, k.cx - b.width, k.cy); await page.mouse.up(); await page.waitForTimeout(500); check('02 toggle drag off', (await attr('.mtog-track', 'aria-checked')) === 'false'); }
// 03 holo: hover
await open('holo-card');
{ const b = await box('.holo'); await page.mouse.move(b.x + b.width * 0.8, b.y + b.height * 0.25, { steps: 8 }); await page.waitForTimeout(500); await shot('03-holo-hover'); const t = await stage().locator('.holo').evaluate(e => e.style.transform); check('03 holo tilts', /rotateY\((-?\d+\.?\d*)deg\)/.test(t) && Math.abs(+t.match(/rotateY\((-?\d+\.?\d*)deg\)/)[1]) > 3, t); }
// 04 peel: drag corner
await open('peel-ticket');
{ const b = await box('.peel'); await drag(b.x + b.width - 6, b.y + b.height - 6, b.x + b.width * 0.35, b.y + b.height * 0.2, 16, 400); await shot('04-peel-drag'); const cp = await stage().locator('.peel-front').evaluate(e => e.style.clipPath); check('04 peel clips front', cp.startsWith('polygon'), cp.slice(0, 40)); await page.mouse.up(); await page.waitForTimeout(900); const cp2 = await stage().locator('.peel-front').evaluate(e => e.style.clipPath); check('04 peel springs back', cp2 === ''); }
// 05 liquid tab
await open('liquid-tab');
{ const b = await box('.ltab-btn:nth-of-type(4)'); await page.mouse.click(b.cx, b.cy); await page.waitForTimeout(120); await shot('05-tab-moving'); await page.waitForTimeout(700); check('05 tab select', (await attr('.ltab-btn:nth-of-type(4)', 'aria-selected')) === 'true'); const l = await box('.ltab-lens'); check('05 lens moved', Math.abs(l.cx - b.cx) < 6, `${l.cx} vs ${b.cx}`); }
// 06 edge light: hover + press
await open('edge-light');
{ const b = await box('.edge'); await page.mouse.move(b.x + b.width * 0.9, b.cy, { steps: 5 }); await page.waitForTimeout(500); await page.mouse.down(); await page.waitForTimeout(400); await shot('06-edge-press'); check('06 edge pressed', (await attr('.edge', 'aria-pressed')) === 'true'); await page.mouse.up(); await page.waitForTimeout(200); check('06 edge released', (await attr('.edge', 'aria-pressed')) === 'false'); }
// 07 spring slider
await open('spring-slider');
{ const k = await box('.sspr-knob'); await drag(k.cx, k.cy, k.cx + 160, k.cy, 10); await shot('07-spring-drag'); await page.mouse.up(); await page.waitForTimeout(700); const v = +(await txt('.sspr-readout')); check('07 slider drag', v > 60, 'v=' + v); }
// 08 pressure
await open('pressure-button');
{ const b = await box('.pbtn'); await page.mouse.move(b.cx, b.cy); await page.mouse.down(); await page.waitForTimeout(350); await shot('08-press-down'); const d = await stage().locator('.pbtn').evaluate(e => e.style.getPropertyValue('--d')); check('08 pressed depth', +d > 0.4, d); await page.mouse.up(); await page.waitForTimeout(400); check('08 count', (await txt('.pbtn-cnt')) === '1'); for (let i = 0; i < 5; i++) { await page.mouse.down(); await page.mouse.up(); } await page.waitForTimeout(300); check('08 rapid clicks', (await txt('.pbtn-cnt')) === '6', await txt('.pbtn-cnt')); }
// 09 slide to send: partial release, then full
await open('slide-to-send');
{ const h = await box('.sts-handle'); const t = await box('.sts'); await drag(h.cx, h.cy, h.cx + t.width * 0.4, h.cy, 8); await shot('09-slide-partial'); await page.mouse.up(); await page.waitForTimeout(700); const p = await stage().locator('.sts').evaluate(e => +e.style.getPropertyValue('--p')); check('09 partial returns', p < 0.02, 'p=' + p); await drag(h.cx, h.cy, h.cx + t.width, h.cy, 12); await page.mouse.up(); await page.waitForTimeout(300); check('09 complete', await stage().locator('.sts').evaluate(e => e.classList.contains('is-done'))); await shot('09-slide-done'); await page.waitForTimeout(2000); check('09 resets', await stage().locator('.sts').evaluate(e => !e.classList.contains('is-done'))); }
// 10 magnetic
await open('magnetic-button');
{ const b = await box('.mag'); await page.mouse.move(b.cx + 70, b.cy - 30, { steps: 6 }); await page.waitForTimeout(500); await shot('10-mag-near'); console.log('MAG', await stage().locator('.mag').evaluate(e => e.style.transform), await stage().locator('.mag-field').evaluate(e => e.style.getPropertyValue('--near'))); const t = await stage().locator('.mag').evaluate(e => e.style.transform); const m = t.match(/translate\((-?\d+\.?\d*)px/); check('10 magnetic offset', m && +m[1] > 8, t); await page.mouse.move(10, 10); await page.waitForTimeout(900); }
// 11 shutter
await open('shutter-toggle');
{ const b = await box('.shut'); await page.mouse.click(b.cx, b.cy); await page.waitForTimeout(700); await shot('11-shutter-closed'); check('11 shutter closed', (await attr('.shut', 'aria-checked')) === 'false'); const lbl = await txt('.shut-lbl'); check('11 shutter label', lbl.includes('CLOSED'), lbl); await page.mouse.click(b.cx, b.cy); await page.waitForTimeout(700); check('11 shutter reopened', (await attr('.shut', 'aria-checked')) === 'true'); }
// 12 morph player
await open('morph-player');
{ const b = await box('.mp-btn'); await page.mouse.click(b.cx, b.cy); await page.waitForTimeout(150); await shot('12-morphing'); await page.waitForTimeout(1500); check('12 playing', (await attr('.mp-btn', 'aria-pressed')) === 'true'); const t = await txt('.mp-time span'); check('12 time advances', t !== '0:00', t); await shot('12-playing'); await page.mouse.click(b.cx, b.cy); await page.mouse.click(b.cx, b.cy); await page.mouse.click(b.cx, b.cy); await page.waitForTimeout(300); check('12 triple click ends paused', (await attr('.mp-btn', 'aria-pressed')) === 'false'); }
// 13 dock
await open('magnet-dock');
{ const b = await box('.dock-btn:nth-child(3)'); await page.mouse.move(b.cx, b.cy, { steps: 6 }); await page.waitForTimeout(400); await shot('13-dock-hover'); const m = await stage().locator('.dock-btn:nth-child(3)').evaluate(e => +e.style.getPropertyValue('--m')); check('13 dock magnify', m > 0.8, 'm=' + m); await page.mouse.click(b.cx, b.cy); await page.waitForTimeout(500); check('13 dock select', (await attr('.dock-btn:nth-child(3)', 'aria-selected')) === 'true'); }
// 14 morph menu
await open('morph-menu');
{ const b = await box('.mm-trigger'); await page.mouse.click(b.cx, b.cy); await page.waitForTimeout(600); await shot('14-menu-open'); check('14 menu open', (await attr('.mm-trigger', 'aria-expanded')) === 'true'); const it = await box('.mm-item:nth-child(3)'); await page.mouse.click(it.cx, it.cy); await page.waitForTimeout(500); check('14 menu pick', (await txt('.mm-status')) === 'SHARE', await txt('.mm-status')); check('14 menu closed', (await attr('.mm-trigger', 'aria-expanded')) === 'false'); }
// 15 orbital
await open('orbital-menu');
{ const b = await box('.orb-center'); await page.mouse.click(b.cx, b.cy); await page.waitForTimeout(700); await shot('15-orbit-open'); const s = await box('.orb-sat:nth-of-type(2)'); check('15 satellites out', Math.hypot(s.cx - b.cx, s.cy - b.cy) > 80, `${Math.hypot(s.cx - b.cx, s.cy - b.cy)}`); await page.mouse.click(s.cx, s.cy); await page.waitForTimeout(500); check('15 picked', await stage().locator('.orb-center').evaluate(e => e.classList.contains('is-picked'))); }
// 16 stack
await open('stack-browser');
{ const b = await box('.stk'); const before = await stage().locator('.stk-card.is-front').getAttribute('data-i'); await drag(b.cx, b.cy, b.cx + 110, b.cy, 8); await shot('16-stack-drag'); await page.mouse.move(b.cx + 200, b.cy, { steps: 4 }); await page.mouse.up(); await page.waitForTimeout(900); const after = await stage().locator('.stk-card.is-front').getAttribute('data-i'); check('16 stack advances', before !== after, `${before}->${after}`); await page.keyboard.press('ArrowLeft'); await page.waitForTimeout(900); }
// 17 segment
await open('segment-rail');
{ const b = await box('.seg-btn:nth-of-type(4)'); await page.mouse.click(b.cx, b.cy); await page.waitForTimeout(90); await shot('17-seg-stretch'); await page.waitForTimeout(700); const p = await box('.seg-pill'); check('17 pill under Year', Math.abs(p.cx - b.cx) < 6, `${p.cx} vs ${b.cx}`); }
// 18 toolbar
await open('context-toolbar');
{ const k = await box('.ctb-knob'); await page.mouse.click(k.cx, k.cy); await page.waitForTimeout(600); await shot('18-toolbar-open'); const t = await box('.ctb-tool:nth-child(1)'); await page.mouse.click(t.cx, t.cy); await page.waitForTimeout(200); check('18 tool toggled', (await attr('.ctb-tool', 'aria-pressed')) === 'true'); check('18 word bold', await stage().locator('.ctb-word').evaluate(e => e.classList.contains('t-bold'))); }
// 19 dot chart
await open('dot-chart');
{ const b = await box('.dot-host'); await page.mouse.move(b.x + b.width * 0.55, b.cy, { steps: 5 }); await page.waitForTimeout(400); await shot('19-dot-hover'); check('19 tip shows', await stage().locator('.dot-tip').evaluate(e => e.classList.contains('is-on'))); check('19 tip value', (await txt('.dot-tip .v')) === '95', await txt('.dot-tip .v')); }
// 20 mixer
await open('spectrum-mixer');
{ const f = await box('.mix-fader:nth-child(3)'); await drag(f.cx, f.cy + 10, f.cx, f.y + 5, 8); await page.mouse.up(); await page.waitForTimeout(400); await shot('20-mixer'); const v = +(await attr('.mix-fader:nth-child(3)', 'aria-valuenow')); check('20 fader up', v > 85, 'v=' + v); }
// 21 flap
await open('split-flap');
{ const b = await box('.flap-btn:nth-child(2)'); for (let i = 0; i < 4; i++) { await page.mouse.click(b.cx, b.cy); await page.waitForTimeout(30); } await page.waitForTimeout(120); await shot('21-flap-flipping'); await page.waitForTimeout(1200); check('21 flap 0034', (await attr('.flap-board', 'aria-label')) === '0034' && (await stage().locator('.flap .bottom span').allTextContents()).join('') === '0034', (await stage().locator('.flap .bottom span').allTextContents()).join('')); }
// 22 radial
await open('radial-progress');
{ const b = await box('.rad'); const r = b.width * 0.42; const a0 = 0.64 * Math.PI * 2 - Math.PI / 2, a1 = 0.85 * Math.PI * 2 - Math.PI / 2; await page.mouse.move(b.cx + Math.cos(a0) * r, b.cy + Math.sin(a0) * r); await page.mouse.down(); for (let i = 1; i <= 12; i++) { const a = a0 + (a1 - a0) * i / 12; await page.mouse.move(b.cx + Math.cos(a) * r, b.cy + Math.sin(a) * r); await page.waitForTimeout(16); } await shot('22-radial-drag'); await page.mouse.up(); await page.waitForTimeout(300); const v = +(await txt('.rad-num .v')); check('22 radial drag', v > 80 && v < 90, 'v=' + v); }
// 23 calendar
await open('mini-calendar');
{ const c = await box('button.cal-cell:nth-of-type(24)'); await page.mouse.click(c.cx, c.cy); await page.waitForTimeout(600); await shot('23-cal-select'); check('23 cal selected', (await txt('.cal-foot')).includes('SEP 24'), await txt('.cal-foot')); const n = await box('.cal-nav:last-child'); await page.mouse.click(n.cx, n.cy); await page.waitForTimeout(900); check('23 cal next month', (await txt('.cal-title')) === 'October 2026', await txt('.cal-title')); }
// 24 thermal
await open('thermal-gauge');
{ const b = await box('.th-meter'); await drag(b.x + b.width * 0.3, b.cy, b.x + b.width * 0.9, b.cy, 10); await page.mouse.up(); await page.waitForTimeout(500); await shot('24-thermal'); const v = +(await txt('.th-read .v')); check('24 thermal drag', v > 85, 'v=' + v); check('24 thermal HOT', (await txt('.th-state')) === 'HOT'); }
// 25 scratch
await open('scratch-path');
{ const b = await box('.scr'); await drag(b.x + 20, b.y + 30, b.x + b.width - 20, b.y + b.height - 30, 20); await page.mouse.up(); await drag(b.x + 20, b.y + b.height - 30, b.x + b.width - 20, b.y + 30, 20); await page.mouse.up(); await page.waitForTimeout(300); await shot('25-scratch'); const p = parseInt(await txt('.scr-bar .mono')); check('25 scratch percent', p > 15, 'p=' + p); for (let y = 0; y < 6; y++) { await drag(b.x + 10, b.y + 20 + y * (b.height - 40) / 5, b.x + b.width - 10, b.y + 20 + y * (b.height - 40) / 5, 10); await page.mouse.up(); } await page.waitForTimeout(800); check('25 scratch revealed', await stage().locator('.scr').evaluate(e => e.classList.contains('is-revealed'))); const r = await box('.scr-reset'); await page.mouse.click(r.cx, r.cy); await page.waitForTimeout(200); check('25 scratch reset', (await txt('.scr-bar .mono')) === '0%'); }
// 26 focus ring: partial then full
await open('focus-ring');
{ const b = await box('.fr-btn'); await page.mouse.move(b.cx, b.cy); await page.mouse.down(); await page.waitForTimeout(500); await shot('26-ring-partial'); await page.mouse.up(); await page.waitForTimeout(800); const p = await stage().locator('.fr').evaluate(e => +e.style.getPropertyValue('--p')); check('26 ring drains', p < 0.05, 'p=' + p); await page.mouse.down(); await page.waitForTimeout(1400); await page.mouse.up(); check('26 ring confirmed', await stage().locator('.fr').evaluate(e => e.classList.contains('is-done'))); await shot('26-ring-done'); }
// 27 sync
await open('sync-button');
{ const b = await box('.sync'); await page.mouse.click(b.cx, b.cy); await page.waitForTimeout(600); await shot('27-sync-busy'); check('27 sync busy', (await attr('.sync', 'data-state')) === 'busy'); await page.mouse.click(b.cx, b.cy).catch(() => {}); await page.waitForTimeout(1600); check('27 sync done', (await attr('.sync', 'data-state')) === 'done'); await shot('27-sync-done'); await page.waitForTimeout(1800); check('27 sync idle again', (await attr('.sync', 'data-state')) === 'idle'); }
// 28 toast
await open('stack-toast');
{ const b = await box('.toast-btn'); await page.waitForTimeout(500); for (let i = 0; i < 3; i++) { await page.mouse.click(b.cx, b.cy); await page.waitForTimeout(150); } await page.waitForTimeout(600); await shot('28-toast-stack'); check('28 toasts count', (await stage().locator('.toast').count()) === 3, String(await stage().locator('.toast').count())); const t = await box('.toast'); await page.mouse.move(t.cx, t.cy, { steps: 4 }); await page.waitForTimeout(600); await shot('28-toast-expanded'); check('28 toast expanded', await stage().locator('.toast-stack').evaluate(e => e.classList.contains('is-expanded'))); const top = await box('.toast:last-child'); await drag(top.cx, top.cy, top.cx + 260, top.cy, 8); await page.mouse.up(); await page.waitForTimeout(700); check('28 toast swiped', (await stage().locator('.toast').count()) === 2, String(await stage().locator('.toast').count())); }
// 29 folder
await open('folder-stack');
{ const b = await box('.fold'); await page.mouse.click(b.cx, b.cy + 40); await page.waitForTimeout(900); await shot('29-folder-open'); check('29 folder open', (await attr('.fold', 'aria-expanded')) === 'true'); const f = await box('.fold-file:nth-of-type(2)'); check('29 files raised', f.y < b.y, `${f.y} vs ${b.y}`); }
// 30 timeline
await open('replay-timeline');
{ const b = await box('.rt-wave'); await drag(b.x + 10, b.cy, b.x + b.width * 0.5, b.cy, 10); await shot('30-timeline-scrub'); await page.mouse.up(); await page.waitForTimeout(200); const v = +(await attr('.rt-wave', 'aria-valuenow')); check('30 scrub', v > 20 && v < 28, 'v=' + v); const p = await box('.rt-play'); await page.mouse.click(p.cx, p.cy); await page.waitForTimeout(1200); const v2 = +(await attr('.rt-wave', 'aria-valuenow')); check('30 plays', v2 > v, `${v}->${v2}`); await page.mouse.click(p.cx, p.cy); }

await page.evaluate(() => window.__gallery.closeModal());
console.log(results.join('\n'));
console.log('ERRORS:', errors.length ? errors.join('\n') : 'none');
await browser.close();
