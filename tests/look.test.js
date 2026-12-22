// What the journey should look like: true colours in the pictures, the line never crossing words,
// the puffer fully out of the way on phones, headlines that break by sentence.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { startServer } = require('./serve');
const { openPage, closeAll, IDX } = require('./helpers');

let srv;
before(async () => { srv = await startServer(); });
after(async () => { await closeAll(); await srv.close(); });

async function open(opts, i, cores = 4) {
  const { page } = await openPage(null, opts);
  // 8 cores turns the bloom pass on, 4 leaves it off: both are real visitors
  await page.addInitScript(n => Object.defineProperty(navigator, 'hardwareConcurrency', { get: () => n }), cores);
  await page.goto(srv.url + '/');
  await page.waitForFunction(() => document.documentElement.dataset.mascot === 'ready' && window.Ocean, null, { timeout: 20000 });
  await page.evaluate(i => { SD.goTo(i); Ocean.onFrame((t, p, tg) => { window.__gap = Math.abs(tg - p); }); }, i);
  await page.waitForFunction(i => SD.active() === i && Math.abs(SD.progress() - i / (SD.count - 1)) < 0.001 && window.__gap < 0.0005, i, { timeout: 40000 });
  await page.waitForTimeout(900);
  return page;
}
// pixels of a screenshot region, counted or averaged in the page
const pixels = (page, clip, mode) => page.screenshot({ clip }).then(png => page.evaluate(async ([b64, mode]) => {
  const img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode();
  const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
  const g = c.getContext('2d'); g.drawImage(img, 0, 0);
  const d = g.getImageData(0, 0, c.width, c.height).data; let r = 0, gg = 0, b = 0, y = 0, n = 0;
  for (let i = 0; i < d.length; i += 4) { r += d[i]; gg += d[i + 1]; b += d[i + 2]; n++; if (d[i] > 150 && d[i + 1] > 130 && d[i] - d[i + 2] > 40) y++; }
  return mode === 'yellow' ? y : [r / n, gg / n, b / n];
}, [png.toString('base64'), mode]));

test('pictures keep their own colours', async () => {
  for (const cores of [4, 8]) {
    const page = await open({}, IDX.ads, cores);
    await page.waitForFunction(() => Ocean.props.filter(o => o.userData.k === 1).every(o => o.visible && o.material.opacity > 0.95), null, { timeout: 15000 });
    for (const src of ['example/skerry/ads/c2_feed.jpg', 'example/halyard/v1_feed.jpg']) {
      const { clip, want } = await page.evaluate(async src => {
        const m = Ocean.props.find(o => o.userData.src === src), v = m.position.clone().project(Ocean.cam);
        const x = (v.x + 1) / 2 * innerWidth, y = (1 - v.y) / 2 * innerHeight, w = 80, h = 100;
        const img = new Image(); img.src = src; await img.decode();
        const top = m.position.clone(); top.y += m.scale.y / 2; const px = 2 * Math.abs((1 - top.project(Ocean.cam).y) / 2 * innerHeight - y);
        const k = img.height / px, c = document.createElement('canvas'); c.width = w; c.height = h;
        const g = c.getContext('2d'); g.drawImage(img, img.width / 2 - w * k / 2, img.height / 2 - h * k / 2, w * k, h * k, 0, 0, w, h);
        const d = g.getImageData(0, 0, w, h).data, s = [0, 0, 0]; for (let i = 0; i < d.length; i += 4) for (let j = 0; j < 3; j++) s[j] += d[i + j] / (w * h);
        return { clip: { x: x - w / 2, y: y - h / 2, width: w, height: h }, want: s };
      }, src);
      const got = await pixels(page, clip, 'mean');
      got.forEach((v, j) => assert.ok(Math.abs(v - want[j]) < 26, `${cores} cores, ${src}: shows ${got.map(Math.round)}, the file is ${want.map(Math.round)}`));
    }
    await page.context().close();
  }
});

test('the line never runs through the chapter list', async () => {
  for (const i of [IDX.pilot, IDX.faq]) {
    const page = await open({}, i);
    const box = await page.evaluate(() => { const b = document.querySelector('.chap-nav ol').getBoundingClientRect(); document.querySelector('.chap-nav').style.visibility = 'hidden'; return { x: b.left, y: b.top, width: b.width, height: b.height }; });
    assert.ok(await pixels(page, box, 'yellow') < 40, `chapter ${i}: the line is bright behind the chapter list`);
    await page.context().close();
  }
});

test('phones: the line never runs through the text', async () => {
  for (const i of [IDX.about, IDX.rules]) {
    const page = await open({ width: 390, height: 844 }, i);
    const box = await page.evaluate(() => { const c = document.querySelector('.chap.on'), b = c.getBoundingClientRect(); c.style.visibility = 'hidden'; return { x: b.left, y: b.top + 10, width: b.width, height: b.height - 10 }; });
    assert.ok(await pixels(page, box, 'yellow') < 60, `chapter ${i}: the line is bright behind the text`);
    await page.context().close();
  }
});

test('phones: the puffer leaves completely while the pictures show', async () => {
  const page = await open({ width: 390, height: 844 }, IDX.sites);
  const x0 = await page.evaluate(() => {
    const v = new THREE.Vector3(), g = Ocean.guideScene.children.find(o => o.type === 'Group'); let x0 = 1e9;
    if (!g.visible) return Infinity;
    g.traverse(m => { if (m.isMesh) { const a = m.geometry.attributes.position; for (let k = 0; k < a.count; k++) { v.fromBufferAttribute(a, k).applyMatrix4(m.matrixWorld).project(Ocean.cam); x0 = Math.min(x0, (v.x + 1) / 2 * innerWidth); } } });
    return x0;
  });
  assert.ok(x0 >= 390, `part of the puffer shows at x=${x0}`);
});

test('the pilot headline breaks by sentence', async () => {
  const { page } = await openPage(null, { js: false });
  await page.goto(srv.url + '/');
  const s = await page.$$eval('#pilot-h span', es => es.map(e => ({ t: e.textContent, top: e.getBoundingClientRect().top, lines: Math.round(e.getBoundingClientRect().height / parseFloat(getComputedStyle(e).lineHeight)) })));
  assert.deepEqual(s.map(x => x.t), ['One product.', 'Two concepts.', 'Five working days.']);
  for (const x of s) assert.equal(x.lines, 1, x.t + ' wraps');
});
