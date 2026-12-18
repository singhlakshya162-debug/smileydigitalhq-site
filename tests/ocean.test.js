// Task 4: the 3D ocean behind the chapters.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { startServer } = require('./serve');
const { openPage, closeAll } = require('./helpers');

let srv;
before(async () => { srv = await startServer(); });
after(async () => { await closeAll(); await srv.close(); });
// mascot.js arrives in Task 5; until then its 404 is expected
const real = errs => errs.filter(e => !/mascot\.js|puffer\.glb/.test(e));

test('scene renders', async () => {
  const { page, errors } = await openPage(null);
  await page.goto(srv.url + '/');
  await page.waitForTimeout(3000);
  assert.equal(await page.evaluate(() => document.documentElement.dataset.gl), 'on');
  assert.equal(await page.evaluate(() => document.documentElement.classList.contains('no-gl')), false);
  const png = (await page.screenshot({ clip: { x: 640, y: 100, width: 560, height: 500 } })).toString('base64');
  const sd = await page.evaluate(async b64 => {
    const img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode();
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
    const g = c.getContext('2d'); g.drawImage(img, 0, 0);
    const d = g.getImageData(0, 0, c.width, c.height).data; let s = 0, s2 = 0, n = 0;
    for (let i = 0; i < d.length; i += 4) { const v = (d[i] + d[i + 1] + d[i + 2]) / 3; s += v; s2 += v * v; n++; }
    return Math.sqrt(s2 / n - (s / n) ** 2);
  }, png);
  assert.ok(sd > 8, 'canvas looks flat, std dev ' + sd.toFixed(2));
  assert.deepEqual(real(errors), []);
});

test('webgl unavailable falls back', async () => {
  const { page, errors } = await openPage(null, { webgl: false });
  await page.goto(srv.url + '/');
  await page.waitForFunction(() => document.documentElement.classList.contains('no-gl'), null, { timeout: 5000 });
  for (let i = 0; i < await page.evaluate(() => SD.count); i++) {
    await page.evaluate(i => SD.goTo(i), i);
    await page.waitForTimeout(300);
    const id = await page.evaluate(i => document.querySelectorAll('section.chap')[i].id, i);
    const h = page.locator(`#${id} :is(h1,h2)`);
    assert.ok(await h.isVisible(), id + ' heading hidden');
    const box = await h.boundingBox();
    assert.ok(box.y >= 0 && box.y < 800, `${id} heading off screen at ${box.y}`);
  }
  assert.deepEqual(errors.filter(e => e.startsWith('pageerror')), []);
});

test('context loss falls back', async () => {
  const { page } = await openPage(null);
  await page.goto(srv.url + '/');
  await page.waitForFunction(() => document.documentElement.dataset.gl === 'on', null, { timeout: 5000 });
  await page.evaluate(() => {
    const c = document.getElementById('gl'), gl = c.getContext('webgl2') || c.getContext('webgl');
    gl.getExtension('WEBGL_lose_context').loseContext();
  });
  await page.waitForFunction(() => document.documentElement.classList.contains('no-gl'), null, { timeout: 1000 });
});

test('hidden tab stops rendering', async () => {
  const { page } = await openPage(null);
  await page.goto(srv.url + '/');
  await page.waitForFunction(() => window.Ocean && document.documentElement.dataset.gl === 'on', null, { timeout: 5000 });
  await page.evaluate(() => { window.__frames = 0; Ocean.onFrame(() => window.__frames++); });
  await page.waitForFunction(() => window.__frames > 2, null, { timeout: 5000 });
  const n0 = await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
    document.dispatchEvent(new Event('visibilitychange'));
    return window.__frames;
  });
  await page.waitForTimeout(1000);
  const n1 = await page.evaluate(() => window.__frames);
  assert.ok(n1 - n0 <= 1, `kept rendering while hidden: ${n1 - n0} frames`);
  await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); document.dispatchEvent(new Event('visibilitychange')); });
  await page.waitForFunction(n => window.__frames > n + 2, n1, { timeout: 5000 });
});
