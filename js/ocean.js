// The 3D ocean behind the chapters: a glowing line the camera flies along, rings at each chapter,
// drifting particles, light rays and the floating example ads at chapter 1.
// Exposes window.Ocean = { scene, guideScene, cam, curve, small, short, onFrame(fn) }; small and short follow the window size.
// On any failure (no WebGL, missing three.js, context lost) it adds html.no-gl and the page goes stacked.
(function () {
  var root = document.documentElement;
  function fail() { root.dataset.gl = 'off'; root.classList.add('no-gl'); }
  try {
    if (!window.THREE || !window.SD) throw new Error('three.js or chapters missing');
    start();
  } catch (e) { fail(); }

  function start() {
    var T = THREE, SD = window.SD, C = SD.count, cv = document.getElementById('gl');
    var R = new T.WebGLRenderer({ canvas: cv, antialias: true, powerPreference: 'high-performance' });
    // small = phone layout; short = a wide but short screen (landscape phone), where the ads go into the text panel
    // portrait tablets take the phone layout too; the same query sits in site.css
    var phone = matchMedia('(max-width:760px), (max-aspect-ratio:4/5)'), small, short;
    function mode() { small = phone.matches; short = !small && innerHeight <= 520; }
    mode();
    var low = small || (navigator.hardwareConcurrency || 8) <= 4;
    var lost = false;
    cv.addEventListener('webglcontextlost', function (e) { e.preventDefault(); lost = true; fail(); });
    R.setPixelRatio(Math.min(devicePixelRatio, small ? 1.5 : 2));

    var scene = new T.Scene();
    var pal = [0x1a6596, 0x17628f, 0x145a8a, 0x125486, 0x0f4b7c, 0x0c3f6b, 0x0b3a63, 0x0a345a, 0x0d4670].map(function (c) { return new T.Color(c); });
    var bg = pal[0].clone(); scene.background = bg; scene.fog = new T.FogExp2(bg, 0.028);
    var cam = new T.PerspectiveCamera(52, 1, 0.1, 400);
    // the mascot is drawn in its own pass after the water, so the line never cuts across it
    var guideScene = new T.Scene(); guideScene.fog = scene.fog;

    // the path: a calm line that wanders forward into the deep
    var P = [];
    for (var i = 0; i <= 46; i++) P.push(new T.Vector3(Math.sin(i * 0.55) * 5.5 + Math.sin(i * 0.21) * 3, Math.cos(i * 0.37) * 2.4 - i * 0.35, -i * 11));
    var curve = new T.CatmullRomCurve3(P, false, 'catmullrom', 0.5);
    var core = new T.Mesh(new T.TubeGeometry(curve, 1400, 0.045, 8, false), new T.MeshBasicMaterial({ color: new T.Color(1.0, 0.86, 0.42) }));
    var glow = new T.Mesh(new T.TubeGeometry(curve, 700, 0.2, 10, false), new T.MeshBasicMaterial({ color: 0xf6c945, transparent: true, opacity: 0.18, blending: T.AdditiveBlending, depthWrite: false }));
    scene.add(core, glow);

    // a soft ring of light where each chapter sits on the line
    var U = function (k) { return 0.02 + k * (0.9 / (C - 1)); };
    var ringMat = new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55, blending: T.AdditiveBlending, depthWrite: false });
    var rings = [];
    for (var k = 1; k < C; k++) {
      var u = U(k) + 0.012, p0 = curve.getPointAt(u), tg = curve.getTangentAt(u);
      var m = new T.Mesh(new T.TorusGeometry(1.4, 0.025, 8, 96), ringMat.clone());
      m.position.copy(p0); m.lookAt(p0.clone().add(tg)); m.userData.k = k; scene.add(m); rings.push(m);
    }

    // drifting particles
    var N = low ? 1000 : 2200, pos = new Float32Array(N * 3);
    for (var n = 0; n < N; n++) {
      var c = curve.getPointAt(Math.random());
      pos[n * 3] = c.x + (Math.random() - 0.5) * 34; pos[n * 3 + 1] = c.y + (Math.random() - 0.5) * 20; pos[n * 3 + 2] = c.z + (Math.random() - 0.5) * 24;
    }
    var pg = new T.BufferGeometry(); pg.setAttribute('position', new T.BufferAttribute(pos, 3));
    var dot = document.createElement('canvas'); dot.width = dot.height = 64;
    var dg = dot.getContext('2d'), rg = dg.createRadialGradient(32, 32, 0, 32, 32, 32);
    rg.addColorStop(0, 'rgba(255,255,255,1)'); rg.addColorStop(0.35, 'rgba(220,240,255,.5)'); rg.addColorStop(1, 'rgba(220,240,255,0)');
    dg.fillStyle = rg; dg.fillRect(0, 0, 64, 64);
    var dust = new T.Points(pg, new T.PointsMaterial({ size: 0.22, map: new T.CanvasTexture(dot), transparent: true, opacity: 0.7, depthWrite: false, blending: T.AdditiveBlending, color: 0xcfe8ff }));
    scene.add(dust);

    // light rays from the surface
    var rc = document.createElement('canvas'); rc.width = 64; rc.height = 256;
    var rx = rc.getContext('2d'), lg = rx.createLinearGradient(0, 0, 0, 256);
    lg.addColorStop(0, 'rgba(255,255,255,.55)'); lg.addColorStop(1, 'rgba(255,255,255,0)'); rx.fillStyle = lg; rx.fillRect(0, 0, 64, 256);
    var hg = rx.createLinearGradient(0, 0, 64, 0); hg.addColorStop(0, 'rgba(0,0,0,1)'); hg.addColorStop(0.5, 'rgba(0,0,0,0)'); hg.addColorStop(1, 'rgba(0,0,0,1)');
    rx.globalCompositeOperation = 'destination-out'; rx.fillStyle = hg; rx.fillRect(0, 0, 64, 256);
    var rayTex = new T.CanvasTexture(rc), rays = new T.Group();
    for (var r = 0; r < 9; r++) {
      var ray = new T.Mesh(new T.PlaneGeometry(2.2 + Math.random() * 3, 46), new T.MeshBasicMaterial({ map: rayTex, transparent: true, opacity: 0.2, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide, fog: false }));
      ray.position.set((r - 4) * 5.5 + Math.random() * 3, 14, -14 - Math.random() * 20); ray.rotation.z = -0.28 + Math.random() * 0.12; ray.rotation.y = Math.random() * 0.6 - 0.3;
      rays.add(ray);
    }
    scene.add(rays);

    var camAt = function (pp, out) {
      var v = curve.getPointAt(Math.min(0.004 + pp * 0.9, 0.999));
      return out.set(v.x - (small ? 1.6 : 3.0), v.y + (small ? -1.5 : 0.8), v.z + (small ? 6.2 : 6.5));
    };

    // chapter 1: the four example ads float in front of the camera, away from the text
    var ads = ['example/c1a_feed.jpg', 'example/c2b_feed.jpg', 'example/halyard/v1_feed.jpg', 'example/halyard/v3_feed.jpg'];
    // placed by screen position from the camera's pose at chapter 1: a 2x2 grid between the text and the
    // chapter list on wide screens, across the top on phones
    var L = new T.TextureLoader(), panels = [], plane = new T.PlaneGeometry(0.8, 1);
    ads.forEach(function (src, k) {
      var tex = L.load(src); tex.encoding = T.sRGBEncoding; tex.anisotropy = 4;
      var pm = new T.Mesh(plane, new T.MeshBasicMaterial({ map: tex, color: 0xdadada, transparent: true, opacity: 0 }));
      pm.userData = { y: 0, s: k }; pm.visible = false; scene.add(pm); panels.push(pm);
    });
    var pose = new T.PerspectiveCamera(52, 1, 0.1, 400);
    function placeAds() {
      var l1 = curve.getPointAt(Math.min(0.004 + 0.9 / (C - 1) + 0.028, 1));
      pose.fov = cam.fov; pose.aspect = innerWidth / innerHeight; pose.updateProjectionMatrix();
      camAt(1 / (C - 1), pose.position); pose.lookAt(l1.x - (small ? 1.4 : 2.4), l1.y + (small ? 1.3 : 0.7), l1.z); pose.updateMatrixWorld();
      var pe = pose.matrixWorld.elements, D = small ? 9 : 10, hh = D * Math.tan(pose.fov * Math.PI / 360), hw = hh * pose.aspect;
      var gx = small ? 0 : 0.42, gy = small ? 0.4 : 0.3, ah = small ? 1.9 : 2.05, aw = ah * 0.8, gap = 0.18;
      panels.forEach(function (pm, k) {
        var ax = gx * hw + ((k % 2) - 0.5) * (aw + gap), ay = gy * hh + (0.5 - Math.floor(k / 2)) * (ah + gap) + (k % 2 ? -0.12 : 0.12);
        pm.scale.set(ah, ah, 1);
        pm.position.set(pose.position.x - pe[8] * D + pe[0] * ax + pe[4] * ay, pose.position.y - pe[9] * D + pe[1] * ax + pe[5] * ay, pose.position.z - pe[10] * D + pe[2] * ax + pe[6] * ay);
        pm.userData.y = pm.position.y;
      });
    }

    // bloom on capable devices; a second pass draws the mascot on top
    var composer = null;
    if (!low && T.EffectComposer && T.UnrealBloomPass) {
      composer = new T.EffectComposer(R);
      composer.addPass(new T.RenderPass(scene, cam));
      var gp = new T.RenderPass(guideScene, cam); gp.clear = false; gp.clearDepth = true; composer.addPass(gp);
      composer.addPass(new T.UnrealBloomPass(new T.Vector2(innerWidth, innerHeight), 0.7, 0.5, 0.8));
    }
    function size() {
      var w = innerWidth, h = innerHeight; mode();
      R.setSize(w, h, false); cam.fov = small ? 62 : 52; cam.aspect = w / h; cam.updateProjectionMatrix();
      if (composer) composer.setSize(w, h);
      placeAds();
    }
    addEventListener('resize', size); size();

    var p = SD.progress(), px = 0, py = 0, tpx = 0, tpy = 0, vis = !document.hidden, frameFns = [];
    addEventListener('pointermove', function (e) { if (!SD.reduced) { tpx = e.clientX / innerWidth - 0.5; tpy = e.clientY / innerHeight - 0.5; } }, { passive: true });
    document.addEventListener('visibilitychange', function () { vis = !document.hidden; });
    var look = new T.Vector3(), clock = new T.Clock(), lastT = 0;

    function frame() {
      requestAnimationFrame(frame);
      if (!vis || lost || root.classList.contains('no-gl')) return;
      var t = clock.getElapsedTime(), still = SD.reduced, dt = Math.min(0.1, t - lastT); lastT = t;
      // with reduced motion the camera jumps from chapter to chapter instead of flying with the scroll
      var target = still ? Math.max(0, SD.active()) / (C - 1) : SD.progress();
      // the camera eases toward the scroll position at the same speed whatever the frame rate
      p += still ? (target - p) : (target - p) * (1 - Math.pow(0.93, dt * 60));
      px += (tpx - px) * 0.05; py += (tpy - py) * 0.05;
      var u = 0.004 + p * 0.9;
      curve.getPointAt(Math.min(u + 0.028, 1), look);
      camAt(p, cam.position); cam.position.x += px * 1.6; cam.position.y -= py * 1.0;
      cam.lookAt(look.x - (small ? 1.4 : 2.4) + px * 1.2, look.y + (small ? 1.3 : 0.7) - py * 0.6, look.z);
      // the water deepens chapter by chapter
      var f = p * (C - 1), a = Math.floor(f), b = Math.min(C - 1, a + 1);
      bg.copy(pal[a]).lerp(pal[b], f - a); scene.fog.color.copy(bg);
      rays.position.set(cam.position.x, cam.position.y, cam.position.z - 6);
      rays.children.forEach(function (m, i) { m.material.opacity = (0.13 + 0.08 * Math.sin(t * 0.4 + i * 1.7)) * (1 - p * 0.6); });
      rings.forEach(function (m) {
        var near = Math.abs(f - m.userData.k);
        m.material.opacity = 0.25 + 0.6 * Math.max(0, 1 - near);
        m.material.color.set(near < 0.5 ? 0xf6c945 : 0xffffff);
        if (!still) m.rotation.z = t * 0.15 * (m.userData.k % 2 ? 1 : -1);
      });
      var near1 = short ? 0 : Math.max(0, 1 - Math.abs(f - 1) * 1.6);
      panels.forEach(function (m) {
        m.material.opacity = near1; m.visible = near1 > 0.01;
        if (!still) m.position.y = m.userData.y + Math.sin(t * 0.6 + m.userData.s) * 0.12;
        m.lookAt(cam.position);
      });
      if (!still) { dust.rotation.y = Math.sin(t * 0.05) * 0.03; dust.position.y = Math.sin(t * 0.2) * 0.3; }
      glow.material.opacity = 0.15 + 0.05 * Math.sin(t * 1.3);
      for (var i = 0; i < frameFns.length; i++) frameFns[i](t, p, target);
      if (composer) composer.render();
      else { R.autoClear = false; R.clear(); R.render(scene, cam); R.clearDepth(); R.render(guideScene, cam); }
    }

    window.Ocean = { scene: scene, guideScene: guideScene, cam: cam, curve: curve, onFrame: function (fn) { frameFns.push(fn); },
      get small() { return small; }, get short() { return short; } };
    root.dataset.gl = 'on';
    frame();
  }
})();
