// Makes the pictures for the websites (02) and agents (03) chapters:
//   assets/props/site-desktop.webp  the home page in a browser frame
//   assets/props/site-phone.webp    /example/ in a phone frame
//   assets/props/label.webp         the "Example conversation" label shown above the cards
//   assets/props/card-1..4.webp     the example HALYARD support conversation (tools/props/cards.html)
// Run: node tools/props/shoot.js   (needs Playwright's Chromium; WebP comes from Chromium's own encoder)
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const { startServer, ROOT } = require('../../tests/serve');
const OUT = path.join(ROOT, 'assets/props');
const GL = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'];

// PNG buffer -> WebP file, encoded by Chromium (keeps transparency)
async function webp(page, png, file, quality, maxW) {
  const data = await page.evaluate(async ([b64, q, maxW]) => {
    const img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode();
    const k = Math.min(1, maxW / img.width), c = document.createElement('canvas');
    c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
    const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL('image/webp', q).split(',')[1];
  }, [png.toString('base64'), quality, maxW]);
  fs.writeFileSync(path.join(OUT, file), Buffer.from(data, 'base64'));
  console.log(file, fs.statSync(path.join(OUT, file)).size, 'bytes');
}

// draws a screenshot inside a code-drawn frame and returns the framed PNG
async function frame(page, shot, kind) {
  const src = 'data:image/png;base64,' + shot.toString('base64');
  const desk = `<div id="f" style="display:inline-block;background:#0e2a42;border-radius:18px;padding:0 0 0;overflow:hidden;border:2px solid rgba(255,255,255,.22)">
      <div style="height:44px;display:flex;align-items:center;gap:9px;padding:0 18px;background:#123552">
        <i style="width:12px;height:12px;border-radius:50%;background:#f6c945"></i><i style="width:12px;height:12px;border-radius:50%;background:#5b7a93"></i><i style="width:12px;height:12px;border-radius:50%;background:#5b7a93"></i>
        <span style="margin-left:18px;flex:1;max-width:420px;height:26px;border-radius:13px;background:#0b2a44;color:#bcd3e6;font:500 14px/26px system-ui,sans-serif;padding:0 14px">smileydigitalhq.com</span></div>
      <img src="${src}" style="display:block;width:1280px;height:800px"></div>`;
  const phone = `<div id="f" style="display:inline-block;background:#0b1e30;border-radius:54px;padding:14px;border:2px solid rgba(255,255,255,.25)">
      <div style="border-radius:42px;overflow:hidden;width:390px;height:844px"><img src="${src}" style="display:block;width:390px;height:844px"></div></div>`;
  await page.setContent(`<body style="margin:0;padding:10px;background:transparent">${kind === 'desk' ? desk : phone}</body>`);
  await page.waitForFunction(() => document.images[0].complete);
  return page.locator('#f').screenshot({ omitBackground: true });
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const srv = await startServer();
  const b = await chromium.launch({ args: GL });
  const tool = await (await b.newContext()).newPage();

  // 02: the home page as a visitor sees it first (3D on), and the worked example on a phone
  const home = await (await b.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
  await home.goto(srv.url + '/');
  await home.waitForFunction(() => document.documentElement.dataset.mascot === 'ready', null, { timeout: 20000 });
  await home.evaluate(() => document.fonts.ready);
  await home.waitForTimeout(3000);
  const homeShot = await home.screenshot();
  const ex = await (await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 })).newPage();
  await ex.goto(srv.url + '/example/');
  await ex.evaluate(() => document.fonts.ready);
  await ex.waitForTimeout(1500);
  const exShot = await ex.screenshot();
  await webp(tool, await frame(tool, homeShot, 'desk'), 'site-desktop.webp', 0.78, 1000);
  await webp(tool, await frame(tool, exShot, 'phone'), 'site-phone.webp', 0.8, 420);

  // 03: one image per message, transparent around the bubble (room left for its shadow)
  const cards = await (await b.newContext({ viewport: { width: 620, height: 1100 }, deviceScaleFactor: 1.5 })).newPage();
  await cards.goto(srv.url + '/tools/props/cards.html');
  await cards.evaluate(() => document.fonts.ready);
  for (const id of ['label', 'card-1', 'card-2', 'card-3', 'card-4']) {
    const bb = await cards.locator('#' + id).boundingBox(), m = 18;
    const png = await cards.screenshot({ omitBackground: true, clip: { x: bb.x - m, y: bb.y - m / 2, width: bb.width + 2 * m, height: bb.height + 2 * m } });
    await webp(tool, png, `${id}.webp`, 0.85, 900);
  }
  await b.close(); await srv.close();
})().catch(e => { console.error(e); process.exit(1); });
