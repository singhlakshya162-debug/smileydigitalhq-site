// Keeps the page smooth: pictures reach the graphics chip while the page is still, never mid-scroll,
// and a device that cannot keep up gets a lighter picture instead of a choppy one.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { startServer } = require('./serve');
const { openPage, closeAll } = require('./helpers');

let srv;
before(async () => { srv = await startServer(); });
after(async () => { await closeAll(); await srv.close(); });

const ready = page => page.waitForFunction(() => document.documentElement.dataset.mascot === 'ready' && window.Ocean, null, { timeout: 20000 });

test('pictures are uploaded while the page rests, not while it scrolls', async () => {
  const { page } = await openPage(null, { width: 390, height: 844 });
  await page.addInitScript(() => {
    window.__big = [];
    const o = WebGL2RenderingContext.prototype.texImage2D;
    WebGL2RenderingContext.prototype.texImage2D = function () { const s = arguments[arguments.length - 1]; if (s instanceof ImageBitmap || s instanceof HTMLImageElement) window.__big.push(s.width); return o.apply(this, arguments); };
  });
  await page.goto(srv.url + '/');
  await ready(page);
  await page.waitForFunction(() => Ocean.props.every(m => m.userData.ok), null, { timeout: 25000 });
  const before = await page.evaluate(() => { const b = window.__big.slice(); window.__big.length = 0; return b; });
  assert.ok(before.length >= Ocean_COUNT, `only ${before.length} pictures uploaded at rest`);
  assert.ok(Math.max(...before) <= 640, `a phone gets a ${Math.max(...before)}px wide picture`);
  await page.evaluate(async () => {
    const H = document.documentElement.scrollHeight - innerHeight, t0 = performance.now();
    while (performance.now() - t0 < 4000) { scrollTo(0, H * 0.5 * (performance.now() - t0) / 4000); await new Promise(requestAnimationFrame); }
  });
  assert.deepEqual(await page.evaluate(() => window.__big), [], 'pictures uploaded during the scroll');
});
const Ocean_COUNT = 11;

// a stand-in for a slow graphics chip: every frame costs time in proportion to the pixels drawn (or a fixed time)
async function slow(perPixel) {
  const { page } = await openPage(null, { width: 500, height: 640 });
  await page.goto(srv.url + '/');
  await ready(page);
  return page.evaluate(async perPixel => {
    const cv = document.getElementById('gl'), px0 = cv.width * cv.height;
    Ocean.onFrame(() => { const ms = perPixel ? 90 * (cv.width * cv.height) / px0 : 90, t = performance.now(); while (performance.now() - t < ms); });
    const t0 = performance.now();
    while (!Ocean.quality.settled && performance.now() - t0 < 40000) await new Promise(r => setTimeout(r, 200));
    return { settled: Ocean.quality.settled, level: Ocean.quality.level, share: cv.width * cv.height / px0 };
  }, perPixel);
}
test('a slow graphics chip gets fewer pixels', async () => {
  const r = await slow(true);
  assert.ok(r.settled && r.level > 0 && r.share < 0.7, JSON.stringify(r));
});
test('detail comes back when lowering it does not help', async () => {
  const r = await slow(false);
  assert.ok(r.settled && r.level === 0 && r.share > 0.99, JSON.stringify(r));
});

test('a sharp laptop screen is not drawn at every pixel', async () => {
  const { page, ctx } = await openPage(null, { width: 1440, height: 900 });
  await page.addInitScript(() => Object.defineProperty(window, 'devicePixelRatio', { get: () => 2 }));
  await page.goto(srv.url + '/');
  await page.waitForFunction(() => window.Ocean, null, { timeout: 20000 });
  const n = await page.evaluate(() => { const c = document.getElementById('gl'); return c.width * c.height; });
  assert.ok(n <= 3300000, `draws ${n} pixels a frame`);
  await ctx.close();
});
