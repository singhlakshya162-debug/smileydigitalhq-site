// Final review: how real visitors move through the journey (scrolling over text, phone address bars,
// Back, first paint, reduced motion, short and tablet screens).
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), path = require('path');
const { startServer, ROOT } = require('./serve');
const { openPage, closeAll, IDX } = require('./helpers');

let srv;
before(async () => { srv = await startServer(); });
after(async () => { await closeAll(); await srv.close(); });
const settle = (page, i) => page.waitForFunction(i => window.SD && SD.active() === i &&
  document.querySelectorAll('section.chap')[i].classList.contains('on'), i, { timeout: 8000 });
const chapTop = (page, i) => page.evaluate(i => (document.documentElement.scrollHeight - innerHeight) * i / (SD.count - 1), i);

test('scrolling over a chapter panel moves to the next chapter', async () => {
  const { page } = await openPage(null);
  await page.goto(srv.url + '/');
  await page.waitForFunction(() => document.documentElement.dataset.gl === 'on', null, { timeout: 8000 });
  await page.evaluate(i => SD.goTo(i), IDX.about);
  await settle(page, IDX.about);
  await page.waitForTimeout(300);
  const box = await page.locator('#about .panel').boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  for (let n = 0; n < 8; n++) { await page.mouse.wheel(0, 120); await page.waitForTimeout(60); }
  await page.waitForFunction(i => SD.active() > i, IDX.about, { timeout: 3000 });
});

test('a phone address bar hiding does not move the page', async () => {
  const { page } = await openPage(null, { width: 390, height: 844 });
  await page.goto(srv.url + '/');
  await page.waitForFunction(() => !!window.SD);
  await page.evaluate(() => scrollTo(0, 450));
  await page.waitForTimeout(400);
  await page.setViewportSize({ width: 390, height: 788 });
  await page.waitForTimeout(800);
  const y = await page.evaluate(() => scrollY);
  assert.ok(Math.abs(y - 450) < 30, 'scroll jumped to ' + y);
});

test('Back after a CTA click returns to the first chapter', async () => {
  const { page } = await openPage(null);
  await page.goto(srv.url + '/');
  await page.waitForFunction(() => !!window.SD);
  await page.click('header .cta');
  await settle(page, IDX.contact);
  // a visitor reads the contact chapter before pressing Back
  await page.waitForFunction(() => scrollY > document.documentElement.scrollHeight - innerHeight - 5, null, { timeout: 5000 });
  await page.goBack();
  await settle(page, IDX.top);
  await page.waitForFunction(() => scrollY < 5, null, { timeout: 3000 }).catch(async e => { throw new Error('scrollY stayed ' + await page.evaluate(() => [scrollY, SD.active(), location.href])); });
  assert.equal(await page.textContent('#cn'), '00');
});

test('the first screen does not jump when the 3D scripts arrive', async () => {
  const { page } = await openPage(null, { width: 390, height: 844 });
  await page.route('**/js/vendor/three.min.js', async r => { await new Promise(x => setTimeout(x, 2000)); await r.continue(); });
  await page.goto(srv.url + '/', { waitUntil: 'commit' });
  await page.locator('#top h1').waitFor({ state: 'visible', timeout: 1500 });
  await page.waitForTimeout(1200); // let the chapter's 0.8 s fade-in finish
  const early = await page.evaluate(() => ({ three: !!window.THREE, top: document.querySelector('#top h1').getBoundingClientRect().top }));
  assert.equal(early.three, false, 'three.js arrived too early for this test');
  await page.waitForFunction(() => document.documentElement.dataset.gl === 'on', null, { timeout: 8000 });
  await page.waitForTimeout(1000);
  const late = await page.evaluate(() => document.querySelector('#top h1').getBoundingClientRect().top);
  assert.ok(Math.abs(late - early.top) < 4, `headline jumped from ${early.top} to ${late}`);
});

test('reduced motion: the camera holds still between chapters', async () => {
  const { page } = await openPage(null, { reducedMotion: 'reduce' });
  await page.goto(srv.url + '/');
  await page.waitForFunction(() => window.Ocean && document.documentElement.dataset.gl === 'on', null, { timeout: 8000 });
  const camZ = async at => {
    await page.evaluate(y => scrollTo(0, y), await chapTop(page, at));
    await page.waitForTimeout(500);
    return page.evaluate(() => Ocean.cam.position.z);
  };
  const z1 = await camZ(1), z14 = await camZ(1.4), z2 = await camZ(2);
  assert.ok(Math.abs(z14 - z1) < 0.01, `camera moved inside chapter 1: ${z1} -> ${z14}`);
  assert.ok(Math.abs(z2 - z1) > 1, 'camera should snap to chapter 2');
});

// screen boxes of the puffer and the visible 3D ads, and the text they must stay clear of
async function layout(page) {
  return page.evaluate(() => {
    const T = THREE, v = new T.Vector3();
    const rect = o => {
      let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
      o.updateMatrixWorld(true);
      o.traverse(m => {
        if (!m.isMesh || !m.visible) return;
        const a = m.geometry.attributes.position;
        for (let k = 0; k < a.count; k++) {
          v.fromBufferAttribute(a, k).applyMatrix4(m.matrixWorld).project(Ocean.cam);
          const x = (v.x + 1) / 2 * innerWidth, y = (1 - v.y) / 2 * innerHeight;
          x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
        }
      });
      return { x0, y0, x1, y1 };
    };
    const puffer = Ocean.guideScene.children.find(o => o.type === 'Group');
    const ads = Ocean.props.filter(o => o.visible && o.material.opacity > 0.05);
    const el = s => { const r = document.querySelector(s); if (!r || !r.offsetParent && getComputedStyle(r).position !== 'fixed') return null; const b = r.getBoundingClientRect(); return b.width ? { x0: b.left, y0: b.top, x1: b.right, y1: b.bottom } : null; };
    const chap = document.querySelector('section.chap.on');
    // text a visitor can see: the kicker, the heading and the panel's lines, cut to the panel's scroll window
    const pan = chap.querySelector('.panel').getBoundingClientRect();
    const text = [...chap.querySelectorAll('.kick,h1,h2,.panel > *')].filter(n => n.offsetParent).map(n => {
      const b = n.getBoundingClientRect(), inP = n.parentElement.classList.contains('panel');
      const y0 = inP ? Math.max(b.top, pan.top) : b.top, y1 = inP ? Math.min(b.bottom, pan.bottom) : b.bottom;
      return { x0: b.left, y0, x1: b.right, y1, id: chap.id + ' ' + (n.className || n.tagName) };
    }).filter(t => t.y1 > t.y0);
    const bar = [...document.querySelector('header.bar').children].filter(c => c.offsetParent).map(c => { const b = c.getBoundingClientRect(); return { x0: b.left, y0: b.top, x1: b.right, y1: b.bottom }; }).filter(b => b.x1 > b.x0);
    const rl = document.querySelector('.chap-nav .rail'), rr = rl && rl.getBoundingClientRect();
    const rail = rr && rr.width && getComputedStyle(document.querySelector('.chap-nav')).display !== 'none' ? { x0: rr.left, y0: rr.top, x1: rr.right, y1: rr.bottom } : null;
    return { puffer: puffer ? rect(puffer) : null, ads: ads.map(rect), text, bar, rail, nav: getComputedStyle(document.querySelector('.chap-nav ol')).display !== 'none' ? el('.chap-nav ol') : null, w: innerWidth, h: innerHeight };
  });
}
const hit = (a, b, m = 2) => a.x0 < b.x1 - m && a.x1 > b.x0 + m && a.y0 < b.y1 - m && a.y1 > b.y0 + m;
const onScreen = a => a.x1 > 0 && a.x0 < 10000 && a.y1 > 0;
function assertClear(L, label) {
  const things = (L.puffer ? [['puffer', L.puffer]] : []).concat(L.ads.map((a, k) => ['ad ' + k, a]));
  for (const [name, b] of things) {
    if (!onScreen(b) || b.x0 > L.w || b.y0 > L.h) continue;
    for (const t of L.text) assert.ok(!hit(b, t), `${label}: ${name} covers text in #${t.id} (${JSON.stringify(b)} vs ${JSON.stringify(t)})`);
    if (L.nav) assert.ok(!hit(b, L.nav), `${label}: ${name} covers the chapter list`);
    if (L.rail) assert.ok(!hit(b, L.rail), `${label}: ${name} covers the chapter progress line (${JSON.stringify(b)} vs ${JSON.stringify(L.rail)})`);
    for (const h of L.bar) assert.ok(!hit(b, h), `${label}: ${name} runs under the header (${JSON.stringify(b)} vs ${JSON.stringify(h)})`);
  }
}
async function checkChapters(page, label, list = [0, 1]) {
  for (const i of list) {
    await page.evaluate(i => SD.goTo(i), i);
    await settle(page, i);
    // wait for the camera to finish easing to the chapter (software rendering is slow, so watch its progress)
    await page.evaluate(() => { if (!window.__eased) { window.__eased = 1; Ocean.onFrame((t, p, tg) => { window.__gap = Math.abs(tg - p); window.__frame = (window.__frame || 0) + 1; }); } });
    await page.waitForFunction(i => Math.abs(SD.progress() - i / (SD.count - 1)) < 0.001, i, { timeout: 15000 });
    await page.waitForFunction(() => window.__gap !== undefined && window.__gap < 0.0005, null, { timeout: 30000 });
    const f = await page.evaluate(() => window.__frame);
    await page.waitForFunction(f => window.__frame > f + 1, f, { timeout: 10000 });
    assertClear(await layout(page), `${label} chapter ${i}`);
  }
}
const ready = page => page.waitForFunction(() => document.documentElement.dataset.mascot === 'ready' && window.Ocean, null, { timeout: 10000 });

test('the puffer and the ads stay clear of the text', async () => {
  for (const [w, h] of [[844, 390], [1280, 800], [390, 844], [800, 1024]]) {
    const { page } = await openPage(null, { width: w, height: h });
    await page.goto(srv.url + '/');
    await ready(page);
    await checkChapters(page, `${w}x${h}`, [IDX.top, IDX.ads, IDX.sites, IDX.agents, IDX.pilot]);
  }
});

test('small phones: the puffer and the pictures stay clear of the text and the header', async () => {
  for (const [w, h] of [[360, 640], [740, 360]]) {
    const { page } = await openPage(null, { width: w, height: h });
    await page.goto(srv.url + '/');
    await ready(page);
    await checkChapters(page, `${w}x${h}`, [IDX.ads, IDX.sites, IDX.agents, IDX.rules]);
  }
});

test('turning a phone sideways re-lays the scene', async () => {
  const { page } = await openPage(null, { width: 390, height: 844 });
  await page.goto(srv.url + '/');
  await ready(page);
  await page.setViewportSize({ width: 844, height: 390 });
  await page.waitForTimeout(800);
  await checkChapters(page, 'rotated 844x390', [IDX.top, IDX.ads, IDX.sites, IDX.agents, IDX.pilot]);
});

test('resizing on the agents chapter re-lays the scene', async () => {
  const { page } = await openPage(null, { width: 1280, height: 800 });
  await page.goto(srv.url + '/#agents');
  await ready(page);
  await checkChapters(page, '1280x800', [IDX.agents]);
  for (const [w, h] of [[390, 844], [844, 390], [1280, 800]]) {
    await page.setViewportSize({ width: w, height: h });
    await page.waitForTimeout(800);
    await checkChapters(page, `resized to ${w}x${h}`, [IDX.agents]);
  }
});

test('tablet landscape: the pictures stay clear of the chapter list and the text', async () => {
  for (const [w, h] of [[1180, 820], [1024, 768], [1100, 700]]) {
    const { page } = await openPage(null, { width: w, height: h });
    await page.goto(srv.url + '/');
    await ready(page);
    await checkChapters(page, `${w}x${h}`, [IDX.ads, IDX.sites, IDX.agents]);
  }
});

test('tablets and narrow windows: the chapter stays clear of the chapter list', async () => {
  for (const [w, h] of [[768, 1024], [800, 1024], [834, 1194], [800, 600], [820, 700]]) {
    const { page } = await openPage(null, { width: w, height: h });
    await page.goto(srv.url + '/#faq');
    await settle(page, IDX.faq);
    const r = await page.evaluate(() => {
      const nav = document.querySelector('.chap-nav ol').getBoundingClientRect(), c = document.getElementById('faq').getBoundingClientRect();
      return { right: c.right, nav: nav.width ? nav.left : Infinity };
    });
    assert.ok(r.right <= r.nav - 8, `${w}: chapter right ${r.right} runs under the chapter list at ${r.nav}`);
  }
});

test('the chapter list stays clear of the header', async () => {
  for (const [w, h] of [[844, 390], [740, 360], [1280, 800], [800, 600], [1366, 600]]) {
    const { page } = await openPage(null, { width: w, height: h });
    await page.goto(srv.url + '/');
    await page.waitForFunction(() => document.documentElement.dataset.gl === 'on', null, { timeout: 8000 });
    const r = await page.evaluate(() => {
      const nav = document.querySelector('.chap-nav ol'), bar = document.querySelector('header.bar');
      if (getComputedStyle(nav).display === 'none') return null;
      const n = nav.getBoundingClientRect(), b = [...bar.children].map(c => c.getBoundingClientRect()).reduce((m, c) => Math.max(m, c.bottom), 0);
      const items = [...nav.querySelectorAll('button')].map(x => x.getBoundingClientRect().height);
      return { top: n.top, bottom: n.bottom, bar: b, ih: innerHeight, minItem: Math.min(...items) };
    });
    if (!r) continue;
    assert.ok(r.top >= r.bar + 4, `${w}x${h}: chapter list top ${r.top} runs into the header (${r.bar})`);
    assert.ok(r.bottom <= r.ih, `${w}x${h}: chapter list bottom ${r.bottom} below the screen`);
    assert.ok(r.minItem >= 24, `${w}x${h}: chapter buttons ${r.minItem}px tall, under 24px`);
  }
});

test('reference pages under tools/ are not indexed', () => {
  const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);
  for (const f of walk(path.join(ROOT, 'tools')).filter(f => f.endsWith('.html')))
    assert.match(fs.readFileSync(f, 'utf8'), /<meta name="robots" content="noindex/, path.relative(ROOT, f) + ' can be indexed');
});
