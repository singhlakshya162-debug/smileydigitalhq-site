// Small fixes after launch: translation tools, the copy button, no-JS anchors, nav semantics, odd URLs.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { startServer } = require('./serve');
const { openPage, closeAll, IDX } = require('./helpers');

let srv;
before(async () => { srv = await startServer(); });
after(async () => { await closeAll(); await srv.close(); });
const settle = (page, i) => page.waitForFunction(i => window.SD && SD.active() === i &&
  document.querySelectorAll('section.chap')[i].classList.contains('on'), i, { timeout: 8000 });

test('a translation tool changing the page class does not move the page', async () => {
  const { page } = await openPage(null);
  await page.goto(srv.url + '/');
  await page.waitForFunction(() => document.documentElement.dataset.gl === 'on', null, { timeout: 8000 });
  await page.evaluate(() => scrollTo(0, (document.documentElement.scrollHeight - innerHeight) * 2.3 / (SD.count - 1)));
  await page.waitForTimeout(500);
  const y0 = await page.evaluate(() => scrollY);
  await page.evaluate(() => document.documentElement.classList.add('translated-ltr'));
  await page.waitForTimeout(600);
  const y1 = await page.evaluate(() => scrollY);
  assert.ok(Math.abs(y1 - y0) < 2, `page moved from ${y0} to ${y1}`);
});

test('copy button selects the address when the clipboard is unavailable', async () => {
  const { page } = await openPage(null);
  await page.addInitScript(() => Object.defineProperty(Navigator.prototype, 'clipboard', { get: () => undefined, configurable: true }));
  await page.goto(srv.url + '/#contact');
  await settle(page, IDX.contact);
  await page.waitForTimeout(800);
  await page.click('#copy');
  assert.equal(await page.evaluate(() => getSelection().toString().trim()), await page.textContent('#addr'));
  assert.match(await page.textContent('#copy'), /Ctrl\+C|⌘C/);
});

test('copy button selects the address when the clipboard refuses', async () => {
  const { page } = await openPage(null);
  await page.addInitScript(() => Object.defineProperty(Navigator.prototype, 'clipboard', { get: () => ({ writeText: () => Promise.reject(new Error('denied')) }), configurable: true }));
  await page.goto(srv.url + '/#contact');
  await settle(page, IDX.contact);
  await page.waitForTimeout(800);
  await page.click('#copy');
  await page.waitForFunction(() => getSelection().toString().trim() === document.getElementById('addr').textContent, null, { timeout: 2000 });
});

test('without JavaScript, old anchors land below the header', async () => {
  // #make is an empty anchor inside #ads, kept for links sent before the rename
  for (const id of ['make', 'ads', 'sites', 'agents', 'rules', 'faq', 'contact']) {
    const { page } = await openPage(null, { js: false });
    await page.goto(srv.url + '/#' + id);
    await page.waitForTimeout(300);
    const r = await page.evaluate(id => ({ kick: document.querySelector('#' + id).closest('section').querySelector('.kick').getBoundingClientRect().top, bar: document.querySelector('header.bar').getBoundingClientRect().bottom }), id);
    assert.ok(r.kick >= r.bar, `#${id}: kicker at ${r.kick} is under the header (${r.bar})`);
  }
});

test('the chapter list marks the current step', async () => {
  const { page } = await openPage(null);
  await page.goto(srv.url + '/#pilot');
  await settle(page, IDX.pilot);
  const cur = await page.$$eval('#navlist button', bs => bs.map(b => b.getAttribute('aria-current')));
  assert.deepEqual(cur, Object.values(IDX).map(k => k === IDX.pilot ? 'step' : null));
});

test('a malformed link opens the first chapter', async () => {
  const { page, errors } = await openPage(null);
  await page.goto(srv.url + '/#%E0%A4%A');
  await settle(page, IDX.top);
  assert.deepEqual(errors.filter(e => e.startsWith('pageerror')), []);
});
