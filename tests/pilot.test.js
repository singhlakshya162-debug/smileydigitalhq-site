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

test('shop: c3 pot row fits inside the phone gutters', async () => {
  const { page } = await openPage(null, { width: 360, height: 740 });
  await page.goto(`${srv.url}/example/skerry/shop/?from=c3`);
  await page.waitForFunction(() => [...document.querySelectorAll('.pot-row img')].every(i => i.complete));
  const boxes = await page.$$eval('.pot-row img', is => is.map(i => { const r = i.getBoundingClientRect(); return [r.left, r.right]; }));
  assert.equal(boxes.length, 4);
  assert.ok(Math.min(...boxes.map(b => b[0])) >= 15.5, `left ${boxes}`);
  assert.ok(Math.max(...boxes.map(b => b[1])) <= 344.5, `right ${boxes}`);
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

test('agent: on a phone the handoff reply leads to the owner card', async () => {
  const { page } = await openPage(null, { width: 360, height: 640 });
  await page.goto(AGENT());
  await page.locator('button.chip[data-q="pregnant"]').click();
  const link = page.locator('#log a.to-card');
  await link.waitFor();
  await link.click();
  await page.waitForTimeout(700);
  assert.equal(await page.evaluate(() => document.activeElement.id), 'handoff');
  const box = await page.locator('#handoff').boundingBox();
  assert.ok(box.y >= -2 && box.y < 640, `card on screen: ${JSON.stringify(box)}`);
});

test('shop: facts are sourced and consistent', async () => {
  const { page } = await openPage(null);
  await page.goto(`${srv.url}/example/skerry/shop/`);
  const body = await text(page, 'body');
  assert.doesNotMatch(body, /letterbox/i, 'unsourced letterbox claim');
  assert.doesNotMatch(await text(page, '#how'), /lid back on/i, 'foil comes off in one piece, so no lid to put back');
  await page.goto(`${srv.url}/example/skerry/shop/?from=c2`);
  assert.match(await text(page, '#hero .lede'), /Original/, 'c2 lede names the pot whose label it quotes');
});

test('shop and agent: reduced motion and visible focus', async () => {
  const { page } = await openPage(null, { reducedMotion: 'reduce' });
  await page.goto(`${srv.url}/example/skerry/shop/`);
  assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).scrollBehavior), 'auto');
  const lum = hex => { const c = hex.match(/\d+/g).slice(0, 3).map(v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126 * c[0] + .7152 * c[1] + .0722 * c[2]; };
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + .05) / (y + .05); };
  await page.locator('#hero .btn').first().focus();
  await page.keyboard.press('Shift+Tab'); await page.keyboard.press('Tab');
  const shopRing = await page.evaluate(() => getComputedStyle(document.activeElement).outlineColor);
  assert.ok(ratio(shopRing, 'rgb(238, 242, 239)') >= 3, `shop focus ring ${shopRing}`);
  await page.locator('#offer .buy').focus();
  await page.keyboard.press('Enter');
  await page.keyboard.press('Tab'); await page.keyboard.press('Shift+Tab');
  const dlgRing = await page.evaluate(() => document.activeElement.closest('dialog') ? getComputedStyle(document.activeElement).outlineColor : 'none');
  assert.ok(dlgRing !== 'none' && ratio(dlgRing, 'rgb(238, 242, 239)') >= 3, `dialog focus ring ${dlgRing}`);
  await page.keyboard.press('Escape');
  await page.goto(AGENT());
  await page.locator('button.chip').first().focus();
  await page.keyboard.press('Tab'); await page.keyboard.press('Shift+Tab');
  const chatRing = await page.evaluate(() => getComputedStyle(document.activeElement).outlineColor);
  assert.ok(ratio(chatRing, 'rgb(220, 228, 224)') >= 3, `chat focus ring ${chatRing}`);
});

// ---------- overview ----------
const OV = () => `${srv.url}/example/skerry/`;

test('overview: three concepts with shop links', async () => {
  const { page, errors } = await openPage(null, { width: 1280, height: 900 });
  const r = await page.goto(OV());
  assert.equal(r.status(), 200);
  for (const c of ['c1', 'c2', 'c3']) {
    const href = await page.locator(`.concept[data-c="${c}"] a.shop`).getAttribute('href');
    assert.equal(href, `shop/?from=${c}`);
    assert.ok(await page.locator(`.concept[data-c="${c}"] .phone img.ad`).count() === 1, `${c} img.ad`);
  }
  for (const c of ['c1', 'c2', 'c3']) {
    await page.goto(OV());
    await page.locator(`.concept[data-c="${c}"] a.shop`).click();
    await page.waitForURL(new RegExp(`shop/\\?from=${c}$`));
    assert.equal(await text(page, '#hero h1'), HEAD[c], c);
  }
  assert.deepEqual(errors, []);
});

test('overview: toggle swaps feed and stories', async () => {
  const { page } = await openPage(null, { width: 1280, height: 900 });
  await page.goto(OV());
  const k = page.locator('.concept[data-c="c2"]');
  const img = k.locator('img.ad');
  const src = () => k.locator('video source').first().getAttribute('src');
  assert.match(await img.getAttribute('src'), /ads\/c2_feed\.jpg$/);
  assert.match(await src(), /ads\/c2-4x5\.mp4$/);
  assert.equal(await k.locator('button[data-view="feed"]').getAttribute('aria-pressed'), 'true');
  await k.locator('button[data-view="story"]').click();
  assert.match(await img.getAttribute('src'), /ads\/c2_story\.jpg$/);
  assert.match(await src(), /ads\/c2-9x16\.mp4$/);
  assert.match(await k.locator('video').getAttribute('poster'), /ads\/c2_story\.jpg$/);
  assert.match(await img.getAttribute('alt'), /Stories ad/, 'alt follows the toggle');
  assert.match(await k.locator('video').getAttribute('aria-label'), /Stories/, 'video label follows the toggle');
  assert.equal(await k.locator('button[data-view="story"]').getAttribute('aria-pressed'), 'true');
  assert.equal(await k.locator('button[data-view="feed"]').getAttribute('aria-pressed'), 'false');
  assert.equal(await k.locator('.phone').getAttribute('data-view'), 'story');
  await k.locator('button[data-view="feed"]').click();
  assert.match(await img.getAttribute('src'), /ads\/c2_feed\.jpg$/);
});

test('overview: no video autoplays', async () => {
  const { page } = await openPage(null, { reducedMotion: 'reduce' });
  await page.goto(OV());
  const vids = page.locator('video');
  assert.equal(await vids.count(), 3);
  for (let i = 0; i < 3; i++) {
    const v = vids.nth(i);
    assert.equal(await v.getAttribute('autoplay'), null);
    assert.equal(await v.getAttribute('preload'), 'none');
    assert.ok(await v.getAttribute('poster'));
    assert.notEqual(await v.getAttribute('playsinline'), null);
  }
  await page.waitForTimeout(2000);
  assert.deepEqual(await page.$$eval('video', vs => vs.map(v => v.paused)), [true, true, true]);
});

test('overview: match table equals HEAD', async () => {
  const { page } = await openPage(null);
  await page.goto(OV());
  const rows = await page.$$eval('#page table tbody tr', trs => trs.map(tr => [...tr.querySelectorAll('td')].map(td => td.textContent.replace(/\s+/g, ' ').trim())));
  assert.equal(rows.length, 3);
  ['c1', 'c2', 'c3'].forEach((c, i) => {
    assert.ok(rows[i].filter(t => t === HEAD[c]).length >= 2, `${c} ad and page headline: ${rows[i]}`);
  });
});

test('overview: earlier work links', async () => {
  const { page } = await openPage(null);
  await page.goto(OV());
  const hrefs = await page.$$eval('#earlier a', as => as.map(a => a.getAttribute('href')));
  assert.ok(hrefs.includes('/example/'), hrefs.join());
  assert.ok(hrefs.includes('/example/halyard/'), hrefs.join());
  for (const id of ['brief', 'ads', 'page', 'agent', 'checks', 'earlier']) assert.equal(await page.locator('#' + id).count(), 1, id);
  assert.equal(await page.locator('#agent a[href="agent/"]').count() >= 1, true, 'agent link');
});

test('overview: no-JS shows all feed ads and links', async () => {
  const { page } = await openPage(null, { js: false });
  await page.goto(OV());
  for (const c of ['c1', 'c2', 'c3']) {
    const img = page.locator(`.concept[data-c="${c}"] img.ad`);
    assert.match(await img.getAttribute('src'), new RegExp(`ads/${c}_feed\\.jpg$`));
    assert.ok(await img.evaluate(e => e.complete && e.naturalWidth > 0), `${c} loads`);
    assert.ok(await page.locator(`.concept[data-c="${c}"] a.shop`).isVisible(), `${c} link`);
  }
});

test('overview: made-up label', async () => {
  const { page } = await openPage(null, { width: 390, height: 844 });
  await page.goto(OV());
  assert.match(await text(page, 'body'), LABEL);
  assert.match(await text(page, 'footer'), LABEL);
  const all = await text(page, 'body');
  assert.doesNotMatch(all, PRICE); assert.doesNotMatch(all, BANNED);
  assert.equal(await page.locator('meta[name=robots][content*=noindex]').count(), 0, 'overview is indexable, like the earlier examples');
  assert.match(await text(page, '#checks'), /no AI images, no stock photos/i);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= 390));
});

// ---------- all three pages ----------
const fs = require('node:fs');
const path = require('node:path');
const { ROOT } = require('./serve');

test('pilot: every page passes the rules', async () => {
  for (const p of PAGES) {
    const { page, errors } = await openPage(null, { width: 1280, height: 900 });
    let bytes = 0;
    page.on('response', async r => {
      if (/\.mp4(\?|$)/.test(r.url())) return;
      try { bytes += (await r.body()).length; } catch (e) { /* redirects have no body */ }
    });
    const r = await page.goto(srv.url + p, { waitUntil: 'networkidle' });
    assert.equal(r.status(), 200, p);
    assert.deepEqual(errors, [], p);
    const body = await text(page, 'body');
    assert.match(body, LABEL, p);
    assert.doesNotMatch(body, PRICE, p);
    assert.doesNotMatch(body, BANNED, p);
    const urls = await page.evaluate(() => [
      ...[...document.querySelectorAll('img[src]')].map(e => e.src),
      ...[...document.querySelectorAll('video source[src]')].map(e => e.src),
      ...[...document.querySelectorAll('video[poster]')].map(e => e.poster),
      ...[...document.querySelectorAll('link[href]')].map(e => e.href),
      ...[...document.querySelectorAll('script[src]')].map(e => e.src),
    ].filter(u => u.startsWith(location.origin)));
    for (const u of urls) {
      const res = await page.request.get(u);
      assert.equal(res.status(), 200, `${p}: ${u}`);
    }
    assert.ok(bytes <= 1.5 * 1024 * 1024, `${p} initial load ${Math.round(bytes / 1024)} KB`);
  }
});

test('pilot: small phones', async () => {
  for (const [w, h] of [[360, 640], [740, 360]]) {
    for (const p of PAGES) {
      const { page } = await openPage(null, { width: w, height: h });
      await page.goto(srv.url + p, { waitUntil: 'networkidle' });
      const sw = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
      assert.ok(sw[0] <= sw[1], `${p} at ${w}x${h}: scrollWidth ${sw[0]} > ${sw[1]}`);
      const phones = await page.$$eval('.phone', ps => ps.map(e => { const r = e.getBoundingClientRect(); return [r.left, r.right]; }));
      for (const [l, rt] of phones) assert.ok(l >= 0 && rt <= w, `${p} at ${w}x${h}: phone ${l}-${rt}`);
      if (p.endsWith('/agent/')) {
        await page.locator('#log').evaluate(e => e.scrollIntoView({ block: 'start' }));
        const first = await page.locator('.chips').boundingBox();
        assert.ok(first.y >= 0 && first.y + Math.min(first.height, 100) <= h, `agent chips start on screen at ${w}x${h}: ${JSON.stringify(first)}`);
        for (const q of ['allergens', 'pause', 'order']) {
          const n = await page.locator('#log .msg.bot').count();
          await page.locator(`button.chip[data-q="${q}"]`).click();
          await page.waitForFunction(n => document.querySelectorAll('#log .msg.bot:not(.typing)').length > n, n);
          await page.waitForTimeout(500);
          const box = await page.locator('.chips').boundingBox();
          assert.ok(box.y >= 0 && box.y + Math.min(box.height, 100) <= h, `agent chips on screen after ${q} at ${w}x${h}: ${JSON.stringify(box)}`);
          const last = await page.locator('#log .msg.bot').last().boundingBox();
          assert.ok(last.y + last.height > 0 && last.y < h, `latest reply visible after ${q} at ${w}x${h}: ${JSON.stringify(last)}`);
        }
      }
    }
  }
});

test('pilot: sitemap lists the overview, not the noindex demos', () => {
  const sm = fs.readFileSync(path.join(ROOT, 'sitemap.xml'), 'utf8');
  assert.match(sm, /<loc>https:\/\/smileydigitalhq\.com\/example\/skerry\/<\/loc>/);
  assert.doesNotMatch(sm, /skerry\/(shop|agent)/);
});

test('overview: play button is a plain button with a changing label', async () => {
  const { page } = await openPage(null, { width: 1280, height: 900 });
  await page.goto(OV());
  const k = page.locator('.concept[data-c="c1"]');
  const play = k.locator('.play');
  assert.equal(await play.getAttribute('aria-pressed'), null);
  await play.click();
  await page.waitForFunction(() => !document.querySelector('.concept[data-c="c1"] video').paused);
  assert.equal(await play.textContent(), 'Pause');
  assert.equal(await play.getAttribute('aria-pressed'), null, 'no toggle semantics mid-session');
  await play.click();
  assert.equal(await play.textContent(), 'Play');
});

test('overview: posters cost nothing extra on load', async () => {
  const { page } = await openPage(null, { width: 1280, height: 900 });
  const got = [];
  page.on('request', r => got.push(r.url()));
  await page.goto(OV(), { waitUntil: 'networkidle' });
  assert.deepEqual(got.filter(u => /-(4x5|9x16)\.(jpg|mp4)$/.test(u)), [], 'no separate poster or video downloads before Play');
  for (const c of ['c1', 'c2', 'c3']) assert.match(await page.locator(`.concept[data-c="${c}"] video`).getAttribute('poster'), new RegExp(`ads/${c}_feed\\.jpg$`));
});

test('pilot: the js class is set before first paint', () => {
  for (const f of ['example/skerry/index.html', 'example/skerry/shop/index.html', 'example/skerry/agent/index.html']) {
    const head = fs.readFileSync(path.join(ROOT, f), 'utf8').split('</head>')[0];
    assert.match(head, /<script>[^<]*classList\.add\('js'\)[^<]*<\/script>/, f);
  }
});

test('agent: no-JS view drops the pick-a-question note', async () => {
  const { page } = await openPage(null, { js: false });
  await page.goto(AGENT());
  assert.doesNotMatch(await page.evaluate(() => document.body.innerText), /Here you pick one/);
});

test('shop: nutrition caption fits every row', async () => {
  const { page } = await openPage(null);
  await page.goto(`${srv.url}/example/skerry/shop/`);
  const cap = await text(page, '#facts table caption');
  const rows = await page.$$eval('#facts table th', ths => ths.map(t => t.textContent));
  if (rows.some(r => /per box/i.test(r))) assert.doesNotMatch(cap, /^Per pot/i, cap);
});

module.exports = { HEAD, LABEL, PRICE, BANNED, PAGES };
