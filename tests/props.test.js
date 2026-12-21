// The pictures for the websites and agents chapters: the image files, their flat versions in the
// text panel (no 3D, short screens), and the 3D planes.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), path = require('path');
const { startServer, ROOT } = require('./serve');
const { openPage, closeAll, IDX } = require('./helpers');

const FILES = ['site-desktop', 'site-phone', 'label', 'card-1', 'card-2', 'card-3', 'card-4'].map(n => 'assets/props/' + n + '.webp');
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
  // the same conversation the SKERRY agent demo has (/example/skerry/agent/)
  assert.match(s, /SKERRY support · AI agent/);
  assert.doesNotMatch(s, /HALYARD/);
  assert.match(s, /Is it OK in pregnancy\?/);
  assert.match(s, /reply within one working day/);
  assert.match(fs.readFileSync(path.join(ROOT, 'tools/props/shoot.js'), 'utf8'), /example\/skerry\/shop\//, 'website pictures are the SKERRY landing page');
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

// go to a chapter and wait for the camera to finish easing there
async function arrive(page, i) {
  await page.evaluate(i => SD.goTo(i), i);
  await settle(page, i);
  await page.evaluate(() => { if (!window.__eased) { window.__eased = 1; Ocean.onFrame((t, p, tg) => { window.__gap = Math.abs(tg - p); window.__frame = (window.__frame || 0) + 1; }); } });
  await page.waitForFunction(i => Math.abs(SD.progress() - i / (SD.count - 1)) < 0.001, i, { timeout: 15000 });
  await page.waitForFunction(() => window.__gap !== undefined && window.__gap < 0.0005, null, { timeout: 30000 });
  const f = await page.evaluate(() => window.__frame);
  await page.waitForFunction(f => window.__frame > f + 1, f, { timeout: 10000 });
}
const shown = page => page.evaluate(() => Ocean.props.filter(m => m.visible && m.material.opacity > 0.05)
  .map(m => ({ k: m.userData.k, x: m.position.x, y: m.position.y, z: m.position.z })));
const ready = page => page.waitForFunction(() => document.documentElement.dataset.gl === 'on' && window.Ocean, null, { timeout: 10000 });

test('each prop chapter shows only its own props', async () => {
  const { page, errors } = await openPage(null);
  await page.goto(srv.url + '/');
  await ready(page);
  for (const i of [IDX.top, IDX.ads, IDX.sites, IDX.agents, IDX.pilot]) {
    await arrive(page, i);
    // textures load lazily; give them a moment before judging
    await page.waitForTimeout(600);
    const s = await shown(page);
    if ([IDX.ads, IDX.sites, IDX.agents].includes(i)) {
      assert.ok(s.length > 0, `chapter ${i}: no props shown`);
      for (const m of s) assert.equal(m.k, i, `chapter ${i} shows a prop of chapter ${m.k}`);
    } else assert.equal(s.length, 0, `chapter ${i} shows props`);
  }
  assert.equal(await page.evaluate(() => Ocean.props.filter(m => m.userData.k === 2).length), 2);
  assert.equal(await page.evaluate(() => Ocean.props.filter(m => m.userData.k === 3).length), 5);
  assert.deepEqual(errors.filter(e => e.startsWith('pageerror')), []);
});

test('props hold still with reduced motion', async () => {
  const { page } = await openPage(null, { reducedMotion: 'reduce' });
  await page.goto(srv.url + '/#agents');
  await ready(page);
  await arrive(page, IDX.agents);
  await page.waitForTimeout(600);
  const a = await shown(page);
  await page.waitForTimeout(500);
  const b = await shown(page);
  assert.ok(a.length > 0, 'no props shown');
  assert.deepEqual(b, a);
});

test('a missing prop image breaks nothing', async () => {
  const { page, errors } = await openPage(null);
  await page.route('**/assets/props/**', r => r.fulfill({ status: 404, body: 'nope' }));
  await page.goto(srv.url + '/');
  await ready(page);
  for (const i of [IDX.sites, IDX.agents]) {
    await arrive(page, i);
    await page.waitForTimeout(800);
    assert.deepEqual(await shown(page), [], `chapter ${i} shows a plane without its picture`);
    assert.ok(await page.locator(`section.chap:nth-of-type(${i + 1}) h2`).isVisible());
  }
  assert.deepEqual(errors.filter(e => e.startsWith('pageerror')), []);
});

// each picture's place is known before it loads, so the ones already showing never shift
test('cards hold their place while the pictures load', async () => {
  const { page } = await openPage(null, { reducedMotion: 'reduce' });
  let release;
  const late = new Promise(r => { release = r; });
  await page.route('**/assets/props/card-4.webp', async r => { await late; await r.continue(); });
  await page.goto(srv.url + '/#agents', { waitUntil: 'domcontentloaded' });
  await ready(page);
  await arrive(page, IDX.agents);
  const snap = () => page.evaluate(() => Ocean.props.filter(o => o.userData.k === 3)
    .map(o => ({ src: o.userData.src, ok: o.userData.ok, p: o.position.toArray().map(n => +n.toFixed(4)), s: o.scale.toArray().map(n => +n.toFixed(4)) })));
  await page.waitForFunction(() => Ocean.props.filter(o => o.userData.k === 3 && o.userData.ok).length === 4, null, { timeout: 15000 });
  const before = await snap();
  release();
  await page.waitForFunction(() => Ocean.props.filter(o => o.userData.k === 3).every(o => o.userData.ok), null, { timeout: 15000 });
  await page.waitForTimeout(300);
  const after = await snap();
  for (const b of before.filter(x => x.ok)) {
    const a = after.find(x => x.src === b.src);
    assert.deepEqual({ p: a.p, s: a.s }, { p: b.p, s: b.s }, `${b.src} moved when the last card loaded`);
  }
});

test('a picture that fails to load is asked for once', async () => {
  const { page } = await openPage(null);
  let n = 0;
  await page.route('**/assets/props/card-1.webp', r => { n++; return r.abort(); });
  await page.goto(srv.url + '/');
  await ready(page);
  await arrive(page, IDX.agents);
  await page.waitForTimeout(1500);
  assert.equal(n, 1, `card-1.webp was requested ${n} times`);
});

// the 3D cards must say they are an example, in letters a visitor can read
test('the example label reads in 3D', async () => {
  for (const [w, h] of [[1280, 800], [1180, 820], [390, 844], [360, 640]]) {
    const { page } = await openPage(null, { width: w, height: h });
    await page.goto(srv.url + '/');
    await ready(page);
    await arrive(page, IDX.agents);
    await page.waitForTimeout(800);
    const r = await page.evaluate(() => {
      const T = THREE, v = new T.Vector3();
      const m = Ocean.props.find(o => /label\.webp$/.test(o.userData.src));
      if (!m || !m.visible) return null;
      m.updateMatrixWorld();
      const a = m.geometry.attributes.position; let y0 = 1e9, y1 = -1e9;
      for (let k = 0; k < a.count; k++) { v.fromBufferAttribute(a, k).applyMatrix4(m.matrixWorld).project(Ocean.cam); const y = (1 - v.y) / 2 * innerHeight; y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
      const bar = Math.max(...[...document.querySelector('header.bar').children].map(c => c.getBoundingClientRect().bottom));
      return { h: y1 - y0, top: y0, bar };
    });
    assert.ok(r, `${w}x${h}: no example label shown with the cards`);
    assert.ok(r.h >= 22, `${w}x${h}: example label only ${r.h.toFixed(1)}px tall`);
    assert.ok(r.top >= r.bar, `${w}x${h}: example label at ${r.top.toFixed(0)} is under the header (${r.bar.toFixed(0)})`);
  }
});

// every picture is also a link: an ad opens the page it sends people to, the website shots open that page,
// and the chat cards open the agent demo (the text links stay the keyboard and screen-reader route)
const PIC_LINKS = {
  'example/skerry/ads/c1_feed.jpg': '/example/skerry/shop/?from=c1',
  'example/skerry/ads/c2_feed.jpg': '/example/skerry/shop/?from=c2',
  'example/skerry/ads/c3_feed.jpg': '/example/skerry/shop/?from=c3',
  'example/halyard/v1_feed.jpg': '/example/halyard/',
  'assets/props/site-desktop.webp': '/example/skerry/shop/?from=c1',
  'assets/props/site-phone.webp': '/example/skerry/shop/?from=c1',
  'assets/props/card-1.webp': '/example/skerry/agent/',
  'assets/props/card-4.webp': '/example/skerry/agent/',
};

test('flat pictures link to the example they show', async () => {
  const { page } = await openPage(null, { js: false });
  await page.goto(srv.url + '/');
  for (const [src, href] of Object.entries(PIC_LINKS)) {
    const a = page.locator(`.flat a:has(img[src="${src}"])`);
    assert.equal(await a.getAttribute('href'), href, src);
    assert.equal(await a.getAttribute('tabindex'), '-1', src + ' stays out of the tab order (the text link is the keyboard route)');
  }
});

test('3D pictures open the example they show', async () => {
  for (const [hash, src] of [['#ads', 'example/skerry/ads/c2_feed.jpg'], ['#sites', 'assets/props/site-desktop.webp'], ['#agents', 'assets/props/card-4.webp']]) {
    const { page } = await openPage(null, { width: 1280, height: 800 });
    await page.goto(srv.url + '/' + hash);
    await page.waitForFunction(() => document.documentElement.dataset.gl === 'on', null, { timeout: 8000 });
    await page.waitForFunction(s => { const m = Ocean.props.find(o => o.userData.src === s); return m && m.visible && m.material.opacity > 0.9; }, src, { timeout: 15000 });
    await page.waitForTimeout(400);
    const pt = await page.evaluate(s => {
      const m = Ocean.props.find(o => o.userData.src === s), v = m.position.clone().project(Ocean.cam);
      return { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight };
    }, src);
    await page.mouse.move(pt.x, pt.y);
    await page.waitForTimeout(100);
    assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).cursor), 'pointer', hash + ' hover shows a pointer');
    await Promise.all([page.waitForURL(u => u.pathname + u.search === PIC_LINKS[src], { timeout: 8000 }), page.mouse.click(pt.x, pt.y)]);
  }
});
