// The 3D ocean behind the chapters: a glowing line the camera flies along, rings at each chapter,
// drifting particles, light rays and the floating pictures at chapters 1 to 3.
// Exposes window.Ocean = { scene, guideScene, cam, curve, props, small, short, onFrame(fn), barBottom(), kickTop(k) }; small and short follow the window size.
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

    // pictures that float beside the text at their chapter: 01 the example ads, 02 this site on a desktop and a
    // phone, 03 an example support conversation. Placed by screen position from the camera's pose at their chapter:
    // between the text and the chapter list on wide screens, across the top on phones.
    // grid: cols, gx/gy = centre as a fraction of half-width/half-height, ah = picture height,
    // ref = image height (px) that gets height ah (else every picture is ah tall), jit = up/down offset by column,
    // al = 'l'/'r' per picture: align it left or right in its column and push it out by stag (a conversation).
    // Separate values for phones and wide screens. On wide screens the group shrinks, if it must, to fit between
    // the text and the chapter list (tablets in landscape).
    var IL = new T.ImageLoader(), props = [], unit = new T.PlaneGeometry(1, 1), pose = new T.PerspectiveCamera(52, 1, 0.1, 400);
    var grids = {};
    function addProps(k, srcs, grid) {
      grids[k] = grid;
      // each source is [file, width, height, link]: the size is known up front, so pictures never shift as others load;
      // the link is where a click on the picture goes (the text links stay the keyboard and screen-reader route)
      srcs.forEach(function (s, j) {
        var pm = new T.Mesh(unit, new T.MeshBasicMaterial({ color: 0xdadada, transparent: true, opacity: 0 }));
        pm.userData = { k: k, j: j, y: 0, s: j + k, src: s[0], href: s[3], ok: false, aspect: s[1] / s[2], px: s[2] };
        pm.visible = false; scene.add(pm); props.push(pm);
      });
    }
    // textures load when the visitor gets near their chapter; a picture that fails to load never shows.
    // A picture that also sits in the page's flat version reuses that <img>, so the file is fetched once.
    function loadNear(f) {
      props.forEach(function (pm) {
        var d = pm.userData;
        if (d.loading || Math.abs(f - d.k) > 1.5) return;
        d.loading = true;
        var use = function (img) {
          var tex = new T.Texture(img); tex.encoding = T.sRGBEncoding; tex.anisotropy = 4; tex.needsUpdate = true;
          pm.material.map = tex; pm.material.needsUpdate = true; d.ok = true;
        };
        var fail = function () { d.ok = false; d.fail = true; placeProps(); };
        var el = document.querySelector('.flat img[src="' + d.src + '"]');
        if (!el) { IL.load(d.src, use, undefined, fail); return; }
        if (el.complete) { if (el.naturalWidth) use(el); else fail(); return; }
        el.addEventListener('load', function () { use(el); }, { once: true });
        el.addEventListener('error', fail, { once: true });
        el.loading = 'eager';
      });
    }
    // screen y (px) of the header's lowest item, and of chapter k's kicker as it sits when shown (without its fade-in offset)
    function barBottom() {
      var b = 0, bar = document.querySelector('header.bar');
      if (bar) for (var i = 0; i < bar.children.length; i++) b = Math.max(b, bar.children[i].getBoundingClientRect().bottom);
      return b;
    }
    function kickTop(k) {
      var s = document.querySelectorAll('section.chap')[k], kk = s && s.querySelector('.kick');
      if (!kk) return null;
      var tf = getComputedStyle(s).transform, dy = tf && tf !== 'none' ? new DOMMatrixReadOnly(tf).m42 : 0;
      return kk.getBoundingClientRect().top - dy;
    }
    function placeProps() {
      pose.fov = cam.fov; pose.aspect = innerWidth / innerHeight; pose.updateProjectionMatrix();
      Object.keys(grids).forEach(function (key) {
        var k = +key, g = grids[k][small ? 'small' : 'wide'], u = k / (C - 1), gap = g.gap || 0.18;
        var lk = curve.getPointAt(Math.min(0.004 + u * 0.9 + 0.028, 1));
        camAt(u, pose.position); pose.lookAt(lk.x - (small ? 1.4 : 2.4), lk.y + (small ? 1.3 : 0.7), lk.z); pose.updateMatrixWorld();
        var pe = pose.matrixWorld.elements, D = small ? 9 : 10, hh = D * Math.tan(pose.fov * Math.PI / 360), hw = hh * pose.aspect;
        var mine = props.filter(function (m) { return m.userData.k === k && !m.userData.fail; });
        if (!mine.length) return;
        var rows = Math.ceil(mine.length / g.cols), colW = [], rowH = [];
        var size = mine.map(function (m, j) {
          var d = m.userData, h = g.ref ? g.ah * d.px / g.ref : g.ah, w = h * d.aspect, c = j % g.cols, r = Math.floor(j / g.cols);
          colW[c] = Math.max(colW[c] || 0, w); rowH[r] = Math.max(rowH[r] || 0, h);
          return { w: w, h: h, c: c, r: r };
        });
        var totW = colW.reduce(function (a, b) { return a + b + gap; }, -gap), totH = rowH.reduce(function (a, b) { return a + b + gap; }, -gap);
        var spread = totW + 2 * (g.stag || 0), fit = 1, cx = g.gx * hw;
        if (!small) {
          // room between the text and the chapter list, as a fraction of the half-width
          var ch = document.querySelector('section.chap'), nv = document.querySelector('.chap-nav ol');
          var l0 = ch ? (ch.getBoundingClientRect().right + 16) / innerWidth * 2 - 1 : -1, nr = nv && nv.getBoundingClientRect();
          var r0 = nr && nr.width ? (nr.left - 16) / innerWidth * 2 - 1 : 1, room = (r0 - l0) * hw;
          if (room > 0 && spread > room) fit = room / spread;
          cx = Math.min(Math.max(cx, l0 * hw + spread * fit / 2), r0 * hw - spread * fit / 2);
        }
        // keep the group below the header and, on phones, above its chapter's kicker (the text sits under the pictures)
        var yc = g.gy * hh, pad = (g.jit || 0) + 0.15, top = 1 - 2 * (barBottom() + 10) / innerHeight, bot = -1 + 20 / innerHeight;
        if (small) { var kt = kickTop(k); if (kt !== null) bot = 1 - 2 * (kt - 10) / innerHeight; }
        var band = (top - bot) * hh, need = totH + 2 * pad;
        if (band > 0 && need * fit > band) fit = band / need;
        yc = Math.min(Math.max(yc, bot * hh + need * fit / 2), top * hh - need * fit / 2);
        mine.forEach(function (pm, j) {
          var z = size[j], x0 = -totW / 2, y0 = totH / 2, al = g.al && g.al[j];
          for (var c = 0; c < z.c; c++) x0 += colW[c] + gap;
          for (var r = 0; r < z.r; r++) y0 -= rowH[r] + gap;
          var lx = x0 + (al === 'l' ? z.w / 2 - (g.stag || 0) : al === 'r' ? colW[z.c] - z.w / 2 + (g.stag || 0) : colW[z.c] / 2);
          var ax = cx + lx * fit;
          var ay = yc + (y0 - rowH[z.r] / 2 + (g.jit ? (z.c % 2 ? -g.jit : g.jit) : 0)) * fit;
          pm.scale.set(z.w * fit, z.h * fit, 1);
          pm.position.set(pose.position.x - pe[8] * D + pe[0] * ax + pe[4] * ay, pose.position.y - pe[9] * D + pe[1] * ax + pe[5] * ay, pose.position.z - pe[10] * D + pe[2] * ax + pe[6] * ay);
          pm.userData.y = pm.position.y;
        });
      });
    }
    addProps(1, [['example/skerry/ads/c1_feed.jpg', 1080, 1350, '/example/skerry/shop/?from=c1'], ['example/skerry/ads/c2_feed.jpg', 1080, 1350, '/example/skerry/shop/?from=c2'], ['example/skerry/ads/c3_feed.jpg', 1080, 1350, '/example/skerry/shop/?from=c3'], ['example/halyard/v1_feed.jpg', 1080, 1350, '/example/halyard/']],
      { small: { cols: 2, gx: 0, gy: 0.4, ah: 1.9, jit: 0.12 }, wide: { cols: 2, gx: 0.42, gy: 0.3, ah: 2.05, jit: 0.12 } });
    addProps(2, [['assets/props/site-desktop.webp', 1000, 660, '/example/skerry/shop/?from=c1'], ['assets/props/site-phone.webp', 420, 872, '/example/skerry/shop/?from=c1']],
      { small: { cols: 2, gx: 0, gy: 0.4, ah: 1.9 }, wide: { cols: 2, gx: 0.42, gy: 0.28, ah: 2.2 } });
    var talk = ['l', 'l', 'r', 'l', 'r'];
    addProps(3, [['assets/props/label.webp', 711, 161, '/example/skerry/agent/'], ['assets/props/card-1.webp', 714, 209, '/example/skerry/agent/'], ['assets/props/card-2.webp', 774, 264, '/example/skerry/agent/'],
      ['assets/props/card-3.webp', 714, 209, '/example/skerry/agent/'], ['assets/props/card-4.webp', 774, 264, '/example/skerry/agent/']],
      { small: { cols: 1, gx: 0, gy: 0.39, ah: 1.05, ref: 315, gap: 0.07, stag: 0.14, al: talk }, wide: { cols: 1, gx: 0.42, gy: 0.28, ah: 1.05, ref: 315, gap: 0.12, stag: 0.15, al: talk } });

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
      placeProps();
    }
    addEventListener('resize', size); size();
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(placeProps); // the kicker moves once web fonts arrive

    var p = SD.progress(), px = 0, py = 0, tpx = 0, tpy = 0, vis = !document.hidden, frameFns = [];
    addEventListener('pointermove', function (e) { if (!SD.reduced) { tpx = e.clientX / innerWidth - 0.5; tpy = e.clientY / innerHeight - 0.5; } }, { passive: true });
    document.addEventListener('visibilitychange', function () { vis = !document.hidden; });

    // pictures are links: find the shown picture under the pointer, unless the pointer is on the page's own text or controls
    var ray = new T.Raycaster(), ndc = new T.Vector2();
    function picAt(e) {
      if (e.target.closest && e.target.closest('a, button, input, summary, header, nav, .chap')) return null;
      ndc.set(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
      ray.setFromCamera(ndc, cam);
      var live = props.filter(function (m) { return m.visible && m.userData.href && m.material.opacity > 0.5; });
      var hit = ray.intersectObjects(live, false)[0];
      return hit ? hit.object.userData.href : null;
    }
    addEventListener('pointermove', function (e) { root.style.cursor = picAt(e) ? 'pointer' : ''; }, { passive: true });
    addEventListener('click', function (e) { var h = e.button === 0 && picAt(e); if (h) location.href = h; });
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
      loadNear(f);
      props.forEach(function (m) {
        var d = m.userData, nearK = short ? 0 : Math.max(0, 1 - Math.abs(f - d.k) * 1.6);
        m.material.opacity = nearK; m.visible = d.ok && nearK > 0.01;
        m.position.y = still ? d.y : d.y + Math.sin(t * 0.6 + d.s) * 0.12;
        m.lookAt(cam.position);
      });
      if (!still) { dust.rotation.y = Math.sin(t * 0.05) * 0.03; dust.position.y = Math.sin(t * 0.2) * 0.3; }
      glow.material.opacity = 0.15 + 0.05 * Math.sin(t * 1.3);
      for (var i = 0; i < frameFns.length; i++) frameFns[i](t, p, target);
      if (composer) composer.render();
      else { R.autoClear = false; R.clear(); R.render(scene, cam); R.clearDepth(); R.render(guideScene, cam); }
    }

    window.Ocean = { scene: scene, guideScene: guideScene, cam: cam, curve: curve, props: props, onFrame: function (fn) { frameFns.push(fn); },
      barBottom: barBottom, kickTop: kickTop, get small() { return small; }, get short() { return short; } };
    root.dataset.gl = 'on';
    frame();
  }
})();
