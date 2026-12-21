// The homepage content as a plain page (JavaScript off), plus the 404 page.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const { startServer, ROOT } = require('./serve');
const { openPage, closeAll } = require('./helpers');

const OLD = execSync('git show 5ad2024:index.html', { cwd: ROOT, encoding: 'utf8' });
const IDS = ['top', 'ads', 'sites', 'agents', 'pilot', 'about', 'rules', 'faq', 'contact'];
const PILOT_MAILTO = "mailto:lakshya@smileydigitalhq.com?subject=Pilot%20request&body=Brand%3A%0AProduct%20for%20the%20pilot%3A%0AWho%20will%20launch%20the%20ads%20(you%20or%20your%20media%20buyer)%3A%0ALink%20to%20the%20ad%20you%27re%20running%20now%3A%0A";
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

test('nine chapters in order', async () => {
  assert.deepEqual(await page.$$eval('section.chap', s => s.map(x => x.id)), IDS);
  assert.equal(await page.locator('h1').count(), 1);
  assert.equal(await page.locator('#top h1').count(), 1);
  assert.equal(norm(await page.locator('.count').textContent()), '00 / 08');
  assert.deepEqual((await page.$$eval('#navlist button', bs => bs.map(b => b.lastChild.textContent))),
    ['Home', 'Meta ads', 'Websites', 'AI agents', 'The pilot', 'About', 'How we work', 'Questions', 'Say hello']);
});

test('head tags kept', async () => {
  assert.equal(await page.title(), 'Smiley Digital');
  const get = (p, sel, attr) => p.$eval(sel, (e, a) => e.getAttribute(a), attr);
  for (const [sel, attr] of [['link[rel="canonical"]', 'href'],
    ['meta[property="og:type"]', 'content'], ['meta[property="og:url"]', 'content'],
    ['meta[property="og:title"]', 'content']])
    assert.equal(await get(page, sel, attr), await get(oldPage, sel, attr), sel);
  const icon = await get(page, 'link[rel="icon"]', 'href');
  assert.match(icon, /%23f6c945/i); assert.match(icon, /%230b3d63/i);
});

test('headings are the approved copy', async () => {
  const H = {
    top: 'Meta ads, websites and AI agents for supplement brands.',
    ads: "Ads built from what's already working.",
    sites: 'Pages that turn ad clicks into customers.',
    agents: 'AI agents that handle the busywork.',
    pilot: 'One product. Two concepts. Five working days.',
    about: 'A small AI studio for supplement brands.',
    rules: 'Five rules we work by.',
    faq: 'Questions, answered.',
    contact: 'Ready to start with two new ads?',
  };
  for (const [id, h] of Object.entries(H)) assert.equal(norm(await page.locator('#' + id + ' :is(h1,h2)').textContent()), h, id);
  assert.equal(norm(await page.locator('#top .panel p').first().textContent()),
    "We make the ads that bring people in, the pages that turn them into customers, and the AI agents that handle the busywork after. Everything starts from what's already working in your account.");
  assert.match(norm(await page.locator('#about .panel p').first().textContent()), /builds Meta ads, websites and AI agents for sports-nutrition and supplement brands/);
  assert.ok((await page.locator('#pilot').textContent()).includes("Want a website or an agent instead? Say so in your email and we'll scope that."));
  assert.ok((await page.locator('#sites').textContent()).includes('Shown: the landing page for SKERRY, a made-up brand.'));
  assert.ok((await page.locator('#agents').textContent()).includes('Every agent is scoped and tested with you before it goes live.'));
});

test('services per chapter', async () => {
  const h3 = id => page.$$eval('#' + id + ' .services h3', hs => hs.map(h => h.textContent.trim()));
  assert.deepEqual(await h3('ads'), ['Static ads', 'Animated ads', 'Ad teardowns', 'The next test']);
  assert.deepEqual(await h3('sites'), ['Landing pages', 'Product pages', 'Full sites']);
  assert.deepEqual(await h3('agents'), ['Support agent', 'Weekly ad report', 'Review miner', 'Custom workflows']);
  assert.match(await page.locator('#agents .services').textContent(), /Anything about health goes to a person on your team\./);
});

test('five rules', async () => {
  assert.deepEqual(await page.$$eval('#rules .rules h3', hs => hs.map(h => h.textContent.trim())),
    ['Your photography only.', 'Every claim sourced.', 'Checked before you see it.', 'Agents never give health advice.', 'Scope agreed before you pay.']);
});

test('nine questions', async () => {
  const q = await page.$$eval('#faq summary', s => s.map(x => x.textContent.trim()));
  assert.equal(q.length, 9);
  for (const s of ['What can an AI agent actually do for us?', 'Will an agent talk to our customers without us checking?', 'Do you build websites on our current platform?'])
    assert.ok(q.includes(s), s);
});

test('meta copy', async () => {
  assert.equal(await page.$eval('meta[name="description"]', e => e.content),
    'Smiley Digital builds Meta ads, websites and AI agents for sports-nutrition and supplement brands. Start with a two-concept ad pilot, delivered in five working days.');
  assert.equal(await page.$eval('meta[property="og:description"]', e => e.content), 'Meta ads, websites and AI agents for supplement brands.');
});

test('no prices, no dashes, no invented proof', async () => {
  const body = await page.evaluate(() => document.body.textContent);
  assert.doesNotMatch(body, /[£$€₹]|\d+\s?k\b/i);
  assert.doesNotMatch(body, /—/);
  assert.doesNotMatch(body, /trusted by|our clients|case stud|testimonial/i);
  assert.doesNotMatch(fs.readFileSync(path.join(ROOT, '404.html'), 'utf8'), /[£$€₹]/);
});

test('contact links', async () => {
  const hrefs = await page.$$eval('#contact a[href^="mailto:"]', es => es.map(e => e.getAttribute('href')));
  assert.equal(hrefs[0], PILOT_MAILTO);
  assert.ok(hrefs.some(h => h.includes('subject=Website%20or%20agent%20enquiry')), 'website/agent mailto');
  assert.ok((await page.locator('#contact').textContent()).includes('Ask about a website or an agent →'));
  const links = await page.$$eval('a', as => as.map(a => a.getAttribute('href')));
  assert.ok(links.includes('/example/'), 'link to /example/');
  assert.ok(links.includes('/example/halyard/'), 'link to /example/halyard/');
  assert.ok(links.includes('/example/skerry/'), 'link to /example/skerry/');
  assert.equal(await page.locator('#ads .row a[href="/example/skerry/"]').count(), 1, 'whole pilot link in #ads');
  assert.equal(await page.locator('#sites .row a[href="/example/skerry/shop/?from=c1"]').count(), 1, 'landing page link in #sites');
  assert.equal(await page.locator('#agents .row a[href="/example/skerry/agent/"]').count(), 1, 'agent link in #agents');
});

test('SKERRY is named and shown in the ads, websites and agents chapters', async () => {
  // the whole pilot leads the ads chapter's links, and every SKERRY link says SKERRY
  assert.equal(await page.locator('#ads .row a').first().getAttribute('href'), '/example/skerry/');
  for (const sel of ['#ads .row a[href="/example/skerry/"]', '#sites .row a[href="/example/skerry/shop/?from=c1"]', '#agents .row a[href="/example/skerry/agent/"]'])
    assert.match(await page.locator(sel).textContent(), /SKERRY/, sel);
  // the ad pictures lead with the three SKERRY concepts (flat versions and the 3D cards alike)
  const flat = await page.$$eval('.ads-flat img', is => is.map(i => i.getAttribute('src')));
  assert.deepEqual(flat.slice(0, 3), ['example/skerry/ads/c1_feed.jpg', 'example/skerry/ads/c2_feed.jpg', 'example/skerry/ads/c3_feed.jpg']);
  const js = fs.readFileSync(path.join(ROOT, 'js/ocean.js'), 'utf8');
  const ads = js.match(/addProps\(1, \[(.*?)\]\],/s)[1];
  assert.deepEqual([...ads.matchAll(/'([^']+\.jpg)'/g)].map(m => m[1]).slice(0, 3), flat.slice(0, 3));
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
