const { chromium } = require('playwright');
const GL = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
const browsers = {};
async function browser(webgl = true) {
  const k = webgl ? 'gl' : 'nogl';
  if (!browsers[k]) browsers[k] = await chromium.launch({ args: webgl ? GL : ['--disable-webgl', '--disable-webgl2', '--disable-3d-apis'] });
  return browsers[k];
}
// Opens a page with fonts blocked and errors collected.
async function openPage(_b, { width = 1280, height = 800, js = true, reducedMotion = 'no-preference', webgl = true } = {}) {
  const b = await browser(webgl);
  const ctx = await b.newContext({ viewport: { width, height }, javaScriptEnabled: js, reducedMotion });
  const page = await ctx.newPage();
  const errors = [];
  await page.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { const u = (m.location() || {}).url || ''; if (m.type() === 'error' && !/net::ERR_FAILED|fonts\.g/.test(m.text() + u)) errors.push('console: ' + m.text() + ' @ ' + u); });
  return { page, errors, ctx };
}
async function closeAll() { for (const k in browsers) { await browsers[k].close(); delete browsers[k]; } }
module.exports = { openPage, closeAll };
