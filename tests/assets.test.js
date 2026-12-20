const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const { ROOT } = require('./serve');

const VENDOR = ['three.min.js', 'CopyShader.js', 'LuminosityHighPassShader.js', 'EffectComposer.js',
  'RenderPass.js', 'ShaderPass.js', 'UnrealBloomPass.js', 'GLTFLoader.js'];

test('vendor libraries present', () => {
  for (const f of VENDOR) {
    const p = path.join(ROOT, 'js/vendor', f);
    assert.ok(fs.existsSync(p), `${f} missing`);
    assert.ok(fs.statSync(p).size > 500, `${f} too small`);
  }
  assert.equal(require(path.join(ROOT, 'js/vendor/three.min.js')).REVISION, '128');
});

test('mascot has the named nodes', () => {
  const p = path.join(ROOT, 'assets/puffer.glb');
  assert.ok(fs.existsSync(p), 'assets/puffer.glb missing');
  const b = fs.readFileSync(p);
  assert.equal(b.toString('ascii', 0, 4), 'glTF');
  const len = b.readUInt32LE(12);
  const js = JSON.parse(b.toString('utf8', 20, 20 + len));
  const nodes = js.nodes.map(n => n.name), mats = js.materials.map(m => m.name);
  for (const n of ['Smiley', 'Body', 'Spikes', 'FinL', 'FinR', 'Tail', 'EyeL', 'EyeR', 'ShineL', 'ShineR', 'Smile'])
    assert.ok(nodes.includes(n), `node ${n} missing`);
  for (const m of ['Body', 'Ink', 'Shine', 'Fin', 'Blush', 'Spike']) assert.ok(mats.includes(m), `material ${m} missing`);
});

test('examples untouched', () => {
  execSync("git diff --quiet main -- example ':!example/skerry'", { cwd: ROOT });
  execSync("git diff --quiet -- example ':!example/skerry'", { cwd: ROOT });
});
