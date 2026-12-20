// SKERRY whole-pilot example: overview, shop (landing page) and support agent.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { startServer } = require('./serve');
const { openPage, closeAll } = require('./helpers');

// Ad headlines; the shop headline must match the ad that sent the visitor. Same strings as demos/skerry/tools/check.js.
const HEAD = { c1: 'Hot water. Three minutes.', c2: 'Read the back first.', c3: 'Four flavours. One taster box.' };
const LABEL = /SKERRY is a made-up brand for a Smiley Digital studio demo/;
const PRICE = /[£$₹]\s?\d/;
const BANNED = /keeps you full|boost|healthy|good for|cure|superfood|guilt-free|nutritious/i;
const PAGES = ['/example/skerry/', '/example/skerry/shop/', '/example/skerry/agent/'];

let srv;
before(async () => { srv = await startServer(); });
after(async () => { await closeAll(); await srv.close(); });
const text = (page, sel) => page.locator(sel).first().evaluate(e => e.textContent.replace(/\s+/g, ' ').trim());

// ---------- shop ----------
test('shop: headline matches each ad', async () => {
  const { page, errors } = await openPage(null, { width: 1280, height: 900 });
  for (const c of ['c1', 'c2', 'c3']) {
    const r = await page.goto(`${srv.url}/example/skerry/shop/?from=${c}`);
    assert.equal(r.status(), 200);
    assert.equal(await text(page, '#hero h1'), HEAD[c], c);
    assert.ok((await text(page, '#hero .lede')).length > 10, `${c} lede`);
  }
  assert.deepEqual(errors, []);
});

test('shop: unknown from falls back to c1', async () => {
  const { page } = await openPage(null);
  for (const q of ['?from=', '?from=zzz', '?from=c9', '?from=constructor', '']) {
    await page.goto(`${srv.url}/example/skerry/shop/${q}`);
    assert.equal(await text(page, '#hero h1'), HEAD.c1, q || '(none)');
    assert.doesNotMatch(await text(page, '#hero'), /undefined|null/, q);
  }
});

test('shop: no-JS shows c1', async () => {
  const { page } = await openPage(null, { js: false });
  await page.goto(`${srv.url}/example/skerry/shop/?from=c2`);
  assert.equal(await text(page, '#hero h1'), HEAD.c1);
});

test('shop: offer opens the demo note', async () => {
  const { page } = await openPage(null);
  const url = `${srv.url}/example/skerry/shop/?from=c3`;
  await page.goto(url);
  assert.equal(await page.locator('#offer form').count(), 0, 'no form');
  await page.locator('#offer button.buy').click();
  const d = page.locator('dialog#demo-note');
  assert.ok(await d.evaluate(e => e.open), 'dialog open');
  const t = await text(page, 'dialog#demo-note');
  assert.match(t, /This is a demo/); assert.match(t, /nothing is sold/);
  assert.equal(page.url(), url, 'no navigation');
  await page.keyboard.press('Escape');
  assert.equal(await d.evaluate(e => e.open), false, 'Escape closes');
});

test('shop: facts and flavours', async () => {
  const { page } = await openPage(null);
  await page.goto(`${srv.url}/example/skerry/shop/`);
  assert.equal(await page.locator('#flavours .flavour').count(), 4);
  const fl = await text(page, '#flavours');
  for (const f of ['Original', 'Golden Syrup', 'Cinnamon Apple', 'Dark Chocolate']) assert.match(fl, new RegExp(f));
  const facts = await text(page, '#facts');
  for (const f of ['20g', '6 ingredients', 'oats', 'milk']) assert.ok(facts.includes(f), `facts: ${f}`);
  const all = await text(page, 'body');
  assert.doesNotMatch(all, PRICE); assert.doesNotMatch(all, BANNED);
  assert.equal(await page.locator('meta[name=robots][content*=noindex]').count(), 1);
});

test('shop: made-up label at top and footer', async () => {
  const { page } = await openPage(null, { width: 390, height: 844 });
  await page.goto(`${srv.url}/example/skerry/shop/`);
  const top = await page.evaluate(() => [...document.querySelectorAll('body *')]
    .filter(e => e.children.length === 0 || e.matches('p,div,span,a,strong'))
    .filter(e => e.getBoundingClientRect().top < 600 && e.getBoundingClientRect().height > 0)
    .map(e => e.textContent).join(' '));
  assert.match(top.replace(/\s+/g, ' '), LABEL);
  assert.match(await text(page, 'footer'), LABEL);
});

module.exports = { HEAD, LABEL, PRICE, BANNED, PAGES };
