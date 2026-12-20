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

// ---------- agent ----------
const AGENT = () => `${srv.url}/example/skerry/agent/`;
const bots = page => page.locator('#log .msg.bot').count();
const lastBot = page => page.locator('#log .msg.bot').last().evaluate(e => e.textContent.replace(/\s+/g, ' '));
async function ask(page, q) {
  const n = await bots(page);
  await page.locator(`button.chip[data-q="${q}"]`).first().click();
  await page.waitForFunction(n => document.querySelectorAll('#log .msg.bot').length > n, n, { timeout: 5000 });
  await page.waitForFunction(() => !document.querySelector('#log .typing'), null, { timeout: 5000 });
  return lastBot(page);
}

test('agent: order flow', async () => {
  const { page, errors } = await openPage(null);
  await page.goto(AGENT());
  assert.equal(await page.locator('#log').getAttribute('role'), 'log');
  assert.equal(await page.locator('#log').getAttribute('aria-live'), 'polite');
  await ask(page, 'order');
  assert.equal(await page.locator('button.chip[data-q="order-number"]').count(), 1);
  assert.match(await page.locator('button.chip[data-q="order-number"]').textContent(), /SK-10482/);
  const r = await ask(page, 'order-number');
  assert.match(r, /SK-10482/); assert.match(r, /Thursday/);
  assert.deepEqual(errors, []);
});

test('agent: pause flow', async () => {
  const { page } = await openPage(null);
  await page.goto(AGENT());
  await ask(page, 'pause');
  assert.ok(await page.locator('#log .done').last().isVisible(), '.done card');
});

test('agent: allergens', async () => {
  const { page } = await openPage(null);
  await page.goto(AGENT());
  const r = await ask(page, 'allergens');
  assert.match(r, /oats/i); assert.match(r, /milk/i);
});

test('agent: health questions hand over', async () => {
  for (const q of ['pregnant', 'diabetic']) {
    const { page } = await openPage(null);
    await page.goto(AGENT());
    assert.equal(await page.locator('#handoff').isVisible(), false, `${q}: hidden at first`);
    const chip = (await page.locator(`button.chip[data-q="${q}"]`).textContent()).trim();
    const r = await ask(page, q);
    assert.doesNotMatch(r, /\b(safe|fine|ok to|recommend)\b/i, q);
    assert.match(r, /person|team/i, q);
    assert.ok(await page.locator('#handoff').isVisible(), `${q}: #handoff visible`);
    const h = await text(page, '#handoff');
    assert.match(h, /Reply within one working day/);
    assert.ok(h.includes(chip.replace(/\s+/g, ' ')), `${q}: handoff holds the question`);
  }
});

test('agent: double tap gives one reply', async () => {
  const { page } = await openPage(null);
  await page.goto(AGENT());
  const n = await bots(page);
  await page.evaluate(() => { const b = document.querySelector('button.chip[data-q="order"]'); b.click(); setTimeout(() => b.click(), 30); });
  await page.waitForTimeout(2200);
  assert.equal(await page.locator('#log .msg.you').count(), 1);
  assert.equal(await bots(page), n + 1);
  // a different chip tapped while the bot is typing is ignored too
  await page.evaluate(() => { document.querySelector('button.chip[data-q="allergens"]').click(); document.querySelector('button.chip[data-q="pause"]').click(); });
  await page.waitForTimeout(2200);
  assert.equal(await page.locator('#log .msg.you').count(), 2);
  assert.equal(await bots(page), n + 2);
});

test('agent: keyboard only', async () => {
  const { page } = await openPage(null);
  await page.goto(AGENT());
  let onChip = false;
  for (let i = 0; i < 40 && !onChip; i++) { await page.keyboard.press('Tab'); onChip = await page.evaluate(() => document.activeElement.matches('button.chip')); }
  assert.ok(onChip, 'Tab reaches a chip');
  const n = await bots(page);
  await page.keyboard.press('Enter');
  await page.waitForFunction(n => document.querySelectorAll('#log .msg.bot').length > n && !document.querySelector('#log .typing'), n, { timeout: 5000 });
  await page.waitForTimeout(100);
  assert.ok(await page.evaluate(() => document.activeElement.matches('button.chip')), 'focus lands on a chip');
});

test('agent: reduced motion replies at once', async () => {
  const { page } = await openPage(null, { reducedMotion: 'reduce' });
  await page.goto(AGENT());
  const n = await bots(page);
  await page.locator('button.chip[data-q="allergens"]').click();
  await page.waitForFunction(n => document.querySelectorAll('#log .msg.bot').length > n, n, { timeout: 100 });
});

test('agent: no-JS shows sample transcript', async () => {
  const { page } = await openPage(null, { js: false });
  await page.goto(AGENT());
  const t = await page.evaluate(() => document.body.innerText);
  assert.match(t, /SK-10482/);
  assert.match(t, /Reply within one working day/);
});

test('agent: made-up label', async () => {
  const { page } = await openPage(null, { width: 390, height: 844 });
  await page.goto(AGENT());
  assert.match(await text(page, 'body'), LABEL);
  assert.match(await text(page, 'footer'), LABEL);
  assert.match(await text(page, 'body'), /In the real version customers type their question\./);
  const rules = await text(page, '#rules');
  assert.match(rules, /hand/i);
  const all = await text(page, 'body');
  assert.doesNotMatch(all, PRICE); assert.doesNotMatch(all, BANNED);
  assert.equal(await page.locator('meta[name=robots][content*=noindex]').count(), 1);
});

module.exports = { HEAD, LABEL, PRICE, BANNED, PAGES };
