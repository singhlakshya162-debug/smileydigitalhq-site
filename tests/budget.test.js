// Task 6: load order and page weight.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), path = require('path');
const { startServer, ROOT } = require('./serve');
const { openPage, closeAll } = require('./helpers');

let srv;
before(async () => { srv = await startServer(); });
after(async () => { await closeAll(); await srv.close(); });

test('scripts are deferred', () => {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const tags = html.match(/<script[^>]*\ssrc=[^>]*>/g) || [];
  assert.ok(tags.length >= 11, 'expected the vendor and site scripts');
  for (const t of tags) assert.match(t, /\sdefer[\s>]/, 'not deferred: ' + t);
});

test('first screen has text before 3D', async () => {
  const { page } = await openPage(null);
  await page.route('**/js/vendor/**', async r => { await new Promise(x => setTimeout(x, 3000)); await r.continue(); });
  const t0 = Date.now();
  await page.goto(srv.url + '/', { waitUntil: 'commit' });
  await page.locator('#top h1').waitFor({ state: 'visible', timeout: 1000 });
  assert.ok(Date.now() - t0 < 1500, 'headline took ' + (Date.now() - t0) + ' ms');
});

test('weight budget', () => {
  const files = ['index.html', 'css/site.css', 'assets/puffer.glb']
    .concat(fs.readdirSync(path.join(ROOT, 'js')).filter(f => f.endsWith('.js')).map(f => 'js/' + f))
    .concat(fs.readdirSync(path.join(ROOT, 'js/vendor')).map(f => 'js/vendor/' + f));
  const total = files.reduce((s, f) => s + fs.statSync(path.join(ROOT, f)).size, 0);
  assert.ok(total <= 1250000, `page weight ${total} bytes is over 1,250,000`);
});
