const loadPlaywright = async () => { try { return await import('playwright'); } catch { const { execSync } = await import('node:child_process'); return import(execSync('npm root -g').toString().trim() + '/playwright/index.mjs'); } };
const { chromium, devices } = await loadPlaywright();
const out = new URL('./shots/', import.meta.url).pathname; (await import('node:fs')).mkdirSync(out, { recursive: true });
const browser = await chromium.launch();
const results = [], errors = [];
const check = (n, ok, info = '') => results.push(`${ok ? 'PASS' : 'FAIL'} ${n} ${info}`);
// --- mobile (touch) ---
const ctx = await browser.newContext({ ...devices['iPhone 13'], isMobile: true, hasTouch: true });
const page = await ctx.newPage();
page.on('pageerror', e => errors.push('pageerror: ' + e.message));
await page.goto(process.env.BASE || 'http://localhost:8123/ui-details/', { waitUntil: 'networkidle' });
await page.waitForTimeout(400);
const cols = await page.evaluate(() => getComputedStyle(document.getElementById('grid')).gridTemplateColumns.split(' ').length);
check('mobile 1 column', cols === 1, 'cols=' + cols);
check('no horizontal scroll', await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), await page.evaluate(() => document.documentElement.scrollWidth + '/' + window.innerWidth));
await page.screenshot({ path: out + '/m-top.png' });
const cdp = await ctx.newCDPSession(page);
const touchDrag = async (x0, y0, x1, y1, steps = 10) => {
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x0, y: y0 }] });
  for (let i = 1; i <= steps; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x0 + (x1 - x0) * i / steps, y: y0 + (y1 - y0) * i / steps }] }); await page.waitForTimeout(16); }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
};
// tap toggle in the grid
{ const t = page.locator('.card[data-id="metal-toggle"] .mtog-track'); await t.scrollIntoViewIfNeeded(); await page.waitForTimeout(300); await t.tap(); await page.waitForTimeout(500); check('touch tap toggle', (await t.getAttribute('aria-checked')) === 'true'); }
// touch drag slider in grid (should not scroll the page)
{ const k = page.locator('.card[data-id="spring-slider"] .sspr-knob'); await k.scrollIntoViewIfNeeded(); await page.waitForTimeout(300); const sy = await page.evaluate(() => scrollY); const b = await k.boundingBox(); await touchDrag(b.x + b.width / 2, b.y + b.height / 2, b.x + b.width / 2 + 90, b.y + b.height / 2 + 30); await page.waitForTimeout(600); const v = +(await page.locator('.card[data-id="spring-slider"] .sspr-readout').textContent()); check('touch drag slider', v > 60, 'v=' + v); check('touch drag does not scroll', Math.abs(await page.evaluate(() => scrollY) - sy) < 2); }
// touch drag slide-to-send fully
{ const h = page.locator('.card[data-id="slide-to-send"] .sts-handle'); await h.scrollIntoViewIfNeeded(); await page.waitForTimeout(300); const b = await h.boundingBox(); const t = await page.locator('.card[data-id="slide-to-send"] .sts').boundingBox(); await touchDrag(b.x + b.width / 2, b.y + b.height / 2, b.x + t.width, b.y + b.height / 2, 14); await page.waitForTimeout(300); check('touch slide to send', await page.locator('.card[data-id="slide-to-send"] .sts').evaluate(e => e.classList.contains('is-done'))); }
// open modal on mobile
await page.evaluate(() => window.__gallery.openModal(window.__gallery.parts[0]));
await page.waitForTimeout(500);
await page.screenshot({ path: out + '/m-modal-dial.png' });
const fs = await page.evaluate(() => document.getElementById('modal-stage').style.fontSize);
check('mobile modal font fits', parseFloat(fs) >= 9, fs);
const inside = await page.evaluate(() => { const s = document.getElementById('modal-stage').getBoundingClientRect(); const p = document.querySelector('#modal-stage .part').getBoundingClientRect(); return p.left >= s.left - 1 && p.right <= s.right + 1 && p.top >= s.top - 1 && p.bottom <= s.bottom + 1; });
check('mobile modal part inside stage', inside);
for (const id of ['mini-calendar', 'stack-toast', 'spectrum-mixer']) { await page.evaluate((id) => window.__gallery.openModal(window.__gallery.parts.find(p => p.id === id)), id); await page.waitForTimeout(500); await page.screenshot({ path: `${out}/m-modal-${id}.png` }); const ok = await page.evaluate(() => { const s = document.getElementById('modal-stage').getBoundingClientRect(); const p = document.querySelector('#modal-stage .part').getBoundingClientRect(); return p.left >= s.left - 1 && p.right <= s.right + 1 && p.top >= s.top - 1 && p.bottom <= s.bottom + 1; }); check('mobile modal fits ' + id, ok); }
await page.evaluate(() => window.__gallery.closeModal());
// filter
await page.locator('.chip[data-cat="nav"]').tap(); await page.waitForTimeout(400);
check('filter nav count', (await page.locator('.card:not(.is-hidden)').count()) === 6);
await page.screenshot({ path: out + '/m-filter.png' });
await ctx.close();

// --- tablet columns ---
const tp = await browser.newPage({ viewport: { width: 900, height: 900 } });
await tp.goto(process.env.BASE || 'http://localhost:8123/ui-details/', { waitUntil: 'networkidle' });
check('tablet 2 columns', (await tp.evaluate(() => getComputedStyle(document.getElementById('grid')).gridTemplateColumns.split(' ').length)) === 2);
await tp.close();

// --- reduced motion ---
const rctx = await browser.newContext({ reducedMotion: 'reduce', viewport: { width: 1280, height: 900 } });
const rp = await rctx.newPage();
rp.on('pageerror', e => errors.push('pageerror(rm): ' + e.message));
await rp.goto(process.env.BASE || 'http://localhost:8123/ui-details/', { waitUntil: 'networkidle' });
await rp.waitForTimeout(300);
check('reduced detected', await rp.evaluate(() => UI.reduced));
{ const t = rp.locator('.card[data-id="metal-toggle"] .mtog-track'); await t.click(); await rp.waitForTimeout(30); const x = await rp.locator('.card[data-id="metal-toggle"] .mtog-knob').evaluate(e => e.style.transform); const travel = await rp.locator('.card[data-id="metal-toggle"] .mtog-track').evaluate(e => e.clientWidth - e.querySelector('.mtog-knob').offsetWidth - 8); check('reduced: toggle jumps instantly', Math.abs(parseFloat(x.match(/[-\d.]+/)[0]) - travel) < 1, x + ' travel=' + travel); }
{ await rp.locator('.card[data-id="orbital-menu"] .orb-center').click(); await rp.waitForTimeout(60); const op = await rp.locator('.card[data-id="orbital-menu"] .orb-sat').first().evaluate(e => e.style.opacity); check('reduced: orbital instant', op === '1', op); }
await rctx.close();

// --- keyboard ---
const kp = await browser.newPage({ viewport: { width: 1280, height: 900 } });
kp.on('pageerror', e => errors.push('pageerror(kb): ' + e.message));
await kp.goto(process.env.BASE || 'http://localhost:8123/ui-details/', { waitUntil: 'networkidle' });
await kp.waitForTimeout(300);
{ const t = kp.locator('.card[data-id="metal-toggle"] .mtog-track'); await t.focus(); await kp.keyboard.press('Space'); await kp.waitForTimeout(400); check('kb toggle space', (await t.getAttribute('aria-checked')) === 'true'); }
{ const s = kp.locator('.card[data-id="segment-rail"] .seg-btn').first(); await s.focus(); await kp.keyboard.press('ArrowRight'); await kp.keyboard.press('ArrowRight'); await kp.waitForTimeout(500); check('kb segment arrows', (await kp.locator('.card[data-id="segment-rail"] .seg-btn').nth(2).getAttribute('aria-selected')) === 'true'); }
{ const c = kp.locator('.card[data-id="mini-calendar"] .cal'); await c.focus(); await kp.keyboard.press('ArrowDown'); await kp.waitForTimeout(400); check('kb calendar down', (await kp.locator('.card[data-id="mini-calendar"] .cal-foot').textContent()).includes('SEP 19')); }
{ const f = kp.locator('.card[data-id="focus-ring"] .fr-btn'); await f.focus(); await kp.keyboard.down('Space'); await kp.waitForTimeout(1400); await kp.keyboard.up('Space'); check('kb hold space confirms', await kp.locator('.card[data-id="focus-ring"] .fr').evaluate(e => e.classList.contains('is-done'))); }
{ const r = kp.locator('.card[data-id="radial-progress"] .rad'); await r.focus(); await kp.keyboard.press('Shift+ArrowRight'); await kp.waitForTimeout(500); check('kb radial shift', (await kp.locator('.card[data-id="radial-progress"] .rad-num .v').textContent()) === '74'); }
{ await kp.locator('.card[data-id="morph-menu"] .mm-trigger').click(); await kp.waitForTimeout(400); await kp.keyboard.press('ArrowDown'); await kp.keyboard.press('Enter'); await kp.waitForTimeout(300); check('kb menu enter', (await kp.locator('.card[data-id="morph-menu"] .mm-status').textContent()) === 'DUPLICATE'); await kp.keyboard.press('Escape'); }
// visibility pausing: offscreen parts get is-offscreen
await kp.evaluate(() => scrollTo(0, 0)); await kp.waitForTimeout(400);
check('offscreen parts paused', (await kp.locator('.part.is-offscreen').count()) > 10, String(await kp.locator('.part.is-offscreen').count()));
// modal esc closes and restores focus
await kp.locator('.card[data-id="chrome-dial"] .card-zoom').click(); await kp.waitForTimeout(300); check('modal open', await kp.evaluate(() => document.getElementById('modal').open)); await kp.keyboard.press('Escape'); await kp.waitForTimeout(200); check('modal esc closes', await kp.evaluate(() => !document.getElementById('modal').open)); check('focus restored', await kp.evaluate(() => document.activeElement.classList.contains('card-zoom')));
await kp.close();
console.log(results.join('\n'));
console.log('ERRORS:', errors.length ? errors.join('\n') : 'none');
await browser.close();
