// The pictures for the websites and agents chapters: the image files, their flat versions in the
// text panel (no 3D, short screens), and the 3D planes.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), path = require('path');
const { startServer, ROOT } = require('./serve');
const { openPage, closeAll, IDX } = require('./helpers');

const FILES = ['site-desktop', 'site-phone', 'card-1', 'card-2', 'card-3', 'card-4'].map(n => 'assets/props/' + n + '.webp');
let srv;
before(async () => { srv = await startServer(); });
after(async () => { await closeAll(); await srv.close(); });
const settle = (page, i) => page.waitForFunction(i => window.SD && SD.active() === i &&
  document.querySelectorAll('section.chap')[i].classList.contains('on'), i, { timeout: 8000 });

test('prop images exist and fit the budget', () => {
  let total = 0;
  for (const f of FILES) {
    const p = path.join(ROOT, f);
    assert.ok(fs.existsSync(p), f + ' missing');
    const b = fs.readFileSync(p);
    assert.equal(b.toString('ascii', 0, 4) + b.toString('ascii', 8, 12), 'RIFFWEBP', f + ' is not WebP');
    total += b.length;
  }
  assert.ok(total <= 300000, `prop images ${total} bytes, over 300,000`);
});

test('cards use the made-up brand', () => {
  const s = fs.readFileSync(path.join(ROOT, 'tools/props/cards.html'), 'utf8');
  assert.match(s, /HALYARD/);
  assert.match(s, /Can I take this while pregnant\?/);
  assert.match(s, /I&#39;ll pass this to our team so the right person can answer\.|I'll pass this to our team so the right person can answer\./);
});

test('flat versions show without 3D', async () => {
  const { page } = await openPage(null, { js: false });
  await page.goto(srv.url + '/');
  await page.waitForLoadState('load');
  assert.equal(await page.locator('.sites-flat img').count(), 2);
  assert.equal(await page.locator('.agents-flat img').count(), 4);
  for (const img of await page.locator('.sites-flat img, .agents-flat img').all()) {
    await img.scrollIntoViewIfNeeded();
    assert.ok(await img.isVisible(), 'flat image hidden');
    assert.ok(await img.evaluate(i => i.complete && i.naturalWidth > 0), 'flat image did not load');
  }
  assert.ok(await page.locator('#agents .flat-label', { hasText: 'Example conversation' }).isVisible());
});

test('flat versions hide in the full 3D layout and show on short screens', async () => {
  for (const [w, h, shown] of [[1280, 800, false], [844, 390, true]]) {
    const { page } = await openPage(null, { width: w, height: h });
    await page.goto(srv.url + '/#sites');
    await page.waitForFunction(() => document.documentElement.dataset.gl === 'on', null, { timeout: 8000 });
    await settle(page, IDX.sites);
    assert.equal(await page.locator('.sites-flat').isVisible(), shown, `${w}x${h} sites-flat`);
    await page.evaluate(i => SD.goTo(i), IDX.agents);
    await settle(page, IDX.agents);
    await page.waitForTimeout(900);
    assert.equal(await page.locator('.agents-flat').isVisible(), shown, `${w}x${h} agents-flat`);
    // the label names what the cards are, so it shows whenever the cards could be seen
    assert.ok(await page.locator('#agents .flat-label').isVisible(), `${w}x${h} label`);
  }
});
