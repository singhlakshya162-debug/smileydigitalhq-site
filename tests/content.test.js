// Task 2: the homepage content as a plain page (JavaScript off), plus the 404 page.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const { startServer, ROOT } = require('./serve');
const { openPage, closeAll } = require('./helpers');

const OLD = execSync('git show 5ad2024:index.html', { cwd: ROOT, encoding: 'utf8' });
const IDS = ['top', 'make', 'pilot', 'about', 'rules', 'faq', 'contact'];
const norm = s => s.replace(/\s+/g, ' ').trim();
let srv, page, oldPage;

before(async () => {
  srv = await startServer();
  ({ page } = await openPage(null, { js: false }));
  await page.goto(srv.url + '/');
  ({ page: oldPage } = await openPage(null, { js: false }));
  await oldPage.setContent(OLD);
});
after(async () => { await closeAll(); await srv.close(); });

test('seven chapters in order', async () => {
  assert.deepEqual(await page.$$eval('section.chap', s => s.map(x => x.id)), IDS);
  assert.equal(await page.locator('h1').count(), 1);
  assert.equal(await page.locator('#top h1').count(), 1);
});

test('head tags kept', async () => {
  assert.equal(await page.title(), 'Smiley Digital');
  const get = (p, sel, attr) => p.$eval(sel, (e, a) => e.getAttribute(a), attr);
  for (const [sel, attr] of [['meta[name="description"]', 'content'], ['link[rel="canonical"]', 'href'],
    ['meta[property="og:type"]', 'content'], ['meta[property="og:url"]', 'content'],
    ['meta[property="og:title"]', 'content'], ['meta[property="og:description"]', 'content']])
    assert.equal(await get(page, sel, attr), await get(oldPage, sel, attr), sel);
  const icon = await get(page, 'link[rel="icon"]', 'href');
  assert.match(icon, /%23f6c945/i); assert.match(icon, /%230b3d63/i);
});

// copy added since the redesign, approved by the owner
const ADDED = [
  'Websites',
  'Fast, custom websites that turn ad clicks into enquiries, built for phones first, from simple landing pages to scroll journeys like this one.',
];

test('websites are listed as a service', async () => {
  const items = await page.$$eval('#make .services li', ls => ls.map(l => [l.querySelector('h3').textContent, l.querySelector('p').textContent]));
  assert.deepEqual(items[items.length - 1].map(norm), ADDED);
  assert.equal(items.length, 5);
});

test('copy is from the live page', async () => {
  const oldText = norm(await oldPage.evaluate(() => document.body.textContent)) + ' ' + ADDED.join(' ');
  const texts = await page.$$eval('main p, main summary, main h3, main li', els =>
    els.filter(e => !e.querySelector('p,h3,summary')).map(e => e.textContent));
  assert.ok(texts.length > 25, 'expected the full content, got ' + texts.length + ' blocks');
  for (const t of texts.map(norm).filter(Boolean)) assert.ok(oldText.includes(t), 'not on the live page: ' + t);
});

test('no prices', async () => {
  const body = await page.evaluate(() => document.body.textContent);
  assert.doesNotMatch(body, /[£$€₹]|\d+\s?k\b/i);
  assert.doesNotMatch(fs.readFileSync(path.join(ROOT, '404.html'), 'utf8'), /[£$€₹]/);
});

test('contact link', async () => {
  const href = await page.$eval('#contact a[href^="mailto:"]', e => e.getAttribute('href'));
  const oldHref = await oldPage.$eval('a[href^="mailto:"][href*="body="]', e => e.getAttribute('href'));
  assert.equal(href, oldHref);
  const links = await page.$$eval('a', as => as.map(a => a.getAttribute('href')));
  assert.ok(links.includes('/example/'), 'link to /example/');
  assert.ok(links.includes('/example/halyard/'), 'link to /example/halyard/');
});

test('no horizontal scroll', async () => {
  const { page: p } = await openPage(null, { js: false, width: 360, height: 740 });
  await p.goto(srv.url + '/');
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  for (const id of IDS) assert.ok(await p.locator('#' + id + ' :is(h1,h2)').isVisible(), id + ' heading hidden');
});

test('404 restyled', async () => {
  const s = fs.readFileSync(path.join(ROOT, '404.html'), 'utf8');
  assert.match(s, /#06223a/i);
  assert.match(s, /href="\/"/);
  assert.doesNotMatch(s, /<script/i);
  const res = await page.goto(srv.url + '/nope');
  assert.equal(res.status(), 404);
});
