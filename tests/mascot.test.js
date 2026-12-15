// Task 5: the puffer mascot.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { startServer } = require('./serve');
const { openPage, closeAll } = require('./helpers');

let srv;
before(async () => { srv = await startServer(); });
after(async () => { await closeAll(); await srv.close(); });
const ready = page => page.waitForFunction(() => document.documentElement.dataset.mascot === 'ready', null, { timeout: 8000 });
async function scrollFor(page, ms) {
  let peak = 0;
  for (let t = 0; t < ms; t += 100) {
    await page.mouse.wheel(0, 200);
    await page.waitForTimeout(100);
    peak = Math.max(peak, await page.evaluate(() => Mascot.facing()));
  }
  return peak;
}

test('mascot loads', async () => {
  const { page, errors } = await openPage(null);
  await page.goto(srv.url + '/');
  await ready(page);
  await page.waitForTimeout(500);
  assert.deepEqual(errors, []);
});

test('faces visitor at rest, swims while scrolling', async () => {
  const { page } = await openPage(null);
  await page.goto(srv.url + '/');
  await ready(page);
  await page.mouse.move(400, 400);
  await page.waitForTimeout(3000);
  assert.ok(await page.evaluate(() => Mascot.facing()) < 0.15, 'should face the visitor at rest');
  const peak = await scrollFor(page, 1500);
  assert.ok(peak > 0.6, 'should turn to swim while scrolling, peak ' + peak.toFixed(2));
  await page.waitForTimeout(8000);
  const back = await page.evaluate(() => Mascot.facing());
  assert.ok(back < 0.15, 'should turn back after scrolling stops, got ' + back.toFixed(2));
});

test('reduced motion keeps it still', async () => {
  const { page } = await openPage(null, { reducedMotion: 'reduce' });
  await page.goto(srv.url + '/');
  await ready(page);
  await page.mouse.move(400, 400);
  const peak = await scrollFor(page, 1500);
  assert.equal(peak, 0);
});

test('missing model does not break the page', async () => {
  const { page, errors } = await openPage(null);
  await page.route('**/assets/puffer.glb', r => r.fulfill({ status: 404, body: 'nope' }));
  await page.goto(srv.url + '/');
  await page.waitForFunction(() => document.documentElement.dataset.mascot === 'failed', null, { timeout: 8000 });
  assert.equal(await page.evaluate(() => document.documentElement.dataset.gl), 'on');
  assert.deepEqual(errors.filter(e => !/puffer\.glb/.test(e)), []);
});
