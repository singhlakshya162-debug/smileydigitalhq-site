// Task 3: scroll-driven chapters (JavaScript on, before the 3D scene exists).
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { startServer } = require('./serve');
const { openPage, closeAll } = require('./helpers');

const IDS = ['top', 'make', 'pilot', 'about', 'rules', 'faq', 'contact'];
let srv;
before(async () => { srv = await startServer(); });
after(async () => { await closeAll(); await srv.close(); });
const pageErrors = errs => errs.filter(e => e.startsWith('pageerror'));
const settle = (page, i) => page.waitForFunction(i => window.SD && SD.active() === i &&
  document.querySelectorAll('section.chap')[i].classList.contains('on'), i, { timeout: 8000 });

test('nav changes chapter', async () => {
  const { page, errors } = await openPage(null);
  await page.goto(srv.url + '/');
  await page.waitForFunction(() => !!window.SD);
  for (const i of [3, 1, 6, 0, 5, 2, 4]) {
    await page.click(`#navlist button[data-go="${i}"]`);
    await settle(page, i);
    assert.equal(await page.textContent('#cn'), '0' + i);
    assert.deepEqual(await page.$$eval('#navlist button', bs => bs.map(b => b.getAttribute('aria-current'))),
      IDS.map((_, k) => k === i ? 'step' : null));
    assert.equal(await page.evaluate(() => location.hash), '#' + IDS[i]);
    assert.equal(await page.evaluate(() => document.activeElement.id), IDS[i] + '-h');
  }
  assert.deepEqual(pageErrors(errors), []);
});

test('old anchors open their chapter', async () => {
  const { page } = await openPage(null);
  await page.goto(srv.url + '/#rules');
  await settle(page, 4);
  assert.equal(await page.textContent('#cn'), '04');
  await page.goto(srv.url + '/#pilot');
  await settle(page, 2);
  await page.goBack();
  await settle(page, 4);
  assert.equal(await page.evaluate(() => location.hash), '#rules');
});

test('only the active chapter is focusable', async () => {
  const { page } = await openPage(null);
  await page.goto(srv.url + '/');
  await settle(page, 0);
  const states = await page.$$eval('section.chap', s => s.map(x => [x.inert, x.getAttribute('aria-hidden')]));
  assert.deepEqual(states, IDS.map((_, k) => k === 0 ? [false, 'false'] : [true, 'true']));
  for (let n = 0; n < 30; n++) {
    await page.keyboard.press('Tab');
    const bad = await page.evaluate(() => { const s = document.activeElement.closest('section.chap'); return !!s && !s.classList.contains('on'); });
    assert.equal(bad, false, 'focus entered an inactive chapter on tab ' + n);
  }
});

test('long panel fits the viewport', async () => {
  for (const [w, h] of [[844, 390], [360, 640]]) {
    const { page } = await openPage(null, { width: w, height: h });
    await page.goto(srv.url + '/#faq');
    await settle(page, 5);
    await page.$$eval('#faq details', ds => ds.forEach(d => d.open = true));
    await page.waitForTimeout(1000);
    const r = await page.evaluate(() => {
      const bar = document.querySelector('header.bar').getBoundingClientRect();
      const chap = document.getElementById('faq').getBoundingClientRect();
      const panel = document.querySelector('#faq .panel');
      return { barBottom: bar.bottom, top: chap.top, bottom: chap.bottom, ih: innerHeight, sh: panel.scrollHeight, ch: panel.clientHeight };
    });
    assert.ok(r.top >= r.barBottom - 1, `${w}x${h}: chapter top ${r.top} under the header (${r.barBottom})`);
    assert.ok(r.bottom <= r.ih, `${w}x${h}: chapter bottom ${r.bottom} below the screen ${r.ih}`);
    assert.ok(r.sh > r.ch, `${w}x${h}: panel should scroll`);
  }
});

test('resize keeps the chapter', async () => {
  const { page } = await openPage(null);
  await page.goto(srv.url + '/');
  await page.waitForFunction(() => !!window.SD);
  await page.evaluate(() => SD.goTo(3));
  await settle(page, 3);
  for (const [w, h] of [[390, 844], [1280, 800]]) {
    await page.setViewportSize({ width: w, height: h });
    await page.waitForTimeout(700);
    assert.equal(await page.evaluate(() => SD.active()), 3, `active after resize to ${w}`);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `no horizontal scroll at ${w}`);
  }
});

test('reduced motion', async () => {
  const { page, errors } = await openPage(null, { reducedMotion: 'reduce' });
  await page.goto(srv.url + '/');
  await page.waitForFunction(() => !!window.SD);
  assert.equal(await page.evaluate(() => SD.reduced), true);
  const i = await page.evaluate(async () => { SD.goTo(5); await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); return SD.active(); });
  assert.equal(i, 5);
  assert.equal(await page.evaluate(() => Math.abs(scrollY - (document.documentElement.scrollHeight - innerHeight) * 5 / 6) < 2), true);
  assert.deepEqual(pageErrors(errors), []);
});
