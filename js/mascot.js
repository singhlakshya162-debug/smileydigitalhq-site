// The puffer: Smiley Digital's mascot, modelled in Blender (tools/mascot/build_puffer.py).
// It stays at a steady spot in view. At rest it turns to the visitor, smiles and puffs its spikes;
// while they scroll it smooths its spikes down and swims ahead along the line.
// Sets html[data-mascot] to "ready" or "failed"; exposes window.Mascot.facing() (0 = facing you, 1 = swimming).
(function () {
  var root = document.documentElement, O = window.Ocean, SD = window.SD, T = window.THREE;
  function failed() { root.dataset.mascot = 'failed'; }
  if (!O || !SD || !T || !T.GLTFLoader) { failed(); return; }

  var cam = O.cam, C = SD.count;
  var g = { root: null, fins: [], tail: null, spikes: null, body: null, eyes: [], shines: [], turn: 0, lag: 0, last: 0 };
  // Warm light from below keeps the yellow a yellow (blue light from below turns it olive);
  // the water shows as a blue edge from behind instead.
  var hemi = new T.HemisphereLight(0xffffff, 0xd2b070, 0.8);
  var sun = new T.DirectionalLight(0xffffff, 0.32), rim = new T.DirectionalLight(0x6cc4ff, 0.36), lineLight = new T.PointLight(0xffd46a, 0.3, 7, 1.6);
  O.guideScene.add(hemi, sun, sun.target, rim, rim.target, lineLight);

  var COLS = { Body: 0xf6c945, Ink: 0x0b3d63, Shine: 0xffffff, Fin: 0xc9e0ee, Blush: 0xf29a52, Spike: 0xfff3cf };
  new T.GLTFLoader().load('assets/puffer.glb', function (gltf) {
    gltf.scene.traverse(function (o) {
      if (!o.isMesh) return;
      var n = o.material.name, shine = n === 'Shine';
      o.material = new T.MeshStandardMaterial({ color: COLS[n] || 0xffffff, roughness: n === 'Ink' ? 0.3 : 0.55, metalness: 0,
        emissive: shine ? 0xffffff : n === 'Fin' ? 0x2b5f86 : 0x000000, emissiveIntensity: shine ? 0.5 : n === 'Fin' ? 0.22 : 0 });
    });
    var r = gltf.scene.getObjectByName('Smiley') || gltf.scene;
    ['FinL', 'FinR'].forEach(function (n, i) { var o = r.getObjectByName(n); if (o) g.fins.push({ o: o, q: o.quaternion.clone(), s: i ? 1 : -1 }); });
    var tl = r.getObjectByName('Tail'); if (tl) g.tail = { o: tl, q: tl.quaternion.clone() };
    g.spikes = r.getObjectByName('Spikes'); g.body = r.getObjectByName('Body');
    ['EyeL', 'EyeR'].forEach(function (n) { var o = r.getObjectByName(n); if (o) g.eyes.push({ o: o, y: o.scale.y }); });
    ['ShineL', 'ShineR'].forEach(function (n) { var o = r.getObjectByName(n); if (o) g.shines.push(o); });
    var holder = new T.Group(); holder.add(gltf.scene); holder.scale.setScalar(O.small ? 1.15 : 1.4);
    O.guideScene.add(holder); g.root = holder;
    root.dataset.mascot = 'ready';
  }, undefined, failed);

  var qF = new T.Quaternion(), qC = new T.Quaternion(), qA = new T.Quaternion(), dummy = new T.Object3D();
  var AY = new T.Vector3(0, 1, 0), AZ = new T.Vector3(0, 0, 1), ahead = new T.Vector3();
  var smooth = function (x) { return x * x * (3 - 2 * x); };
  // per-frame easing written for 60 fps, scaled so slow devices move at the same speed
  var ease = function (k, dt) { return 1 - Math.pow(1 - k, dt * 60); };

  O.onFrame(function (t, p, target) {
    if (!g.root) return;
    var dt = Math.min(0.1, Math.max(0, t - g.last)); g.last = t;
    var still = SD.reduced;
    var u = Math.min(0.004 + p * 0.9 + 0.003, 0.995), pt = O.curve.getPointAt(u), tg = O.curve.getTangentAt(u);
    var bob = still ? 0 : Math.sin(t * 1.7) * 0.09;

    // a steady spot in view, right of the text; it steps aside for the pictures at chapters 1 to 3
    cam.updateMatrixWorld();
    var small = O.small, short = O.short, me = cam.matrixWorld.elements;
    // steps aside for the pictures at chapters 1 to 3 (ads, websites, agents) and eases back by chapter 4
    var f = p * (C - 1), wP = 0;
    for (var k = 1; k <= 3; k++) wP = Math.max(wP, 1 - Math.abs(f - k) * 1.6);
    wP = short ? 0 : Math.max(0, f > 1 && f < 3 ? 1 : wP);
    var e1 = smooth(wP);
    var d = small ? 7 : 8, hw = d * Math.tan(cam.fov * Math.PI / 360) * cam.aspect;
    // on phones it swims right off the screen to leave room for the pictures
    var ax0 = 0.3, ay0 = 2.5, fitS = 1;
    // phones: rest in the free space above the chapter's text, below the header; when that strip is too thin
    // (a phone on its side with a long chapter) use the strip beside the text, left of the progress line, or shrink to fit
    if (small) {
      var H = innerHeight, W = innerWidth, hh = d * Math.tan(cam.fov * Math.PI / 360), ppu = H / 2 / hh, Rp = 1.25 * ppu; // half its width side-on, at phone size
      var ci = Math.min(C - 1, Math.max(0, Math.round(f))), sec = document.querySelectorAll('section.chap')[ci];
      var top = O.barBottom() + 6, kt = O.kickTop(ci), sr = sec ? sec.getBoundingClientRect().right : W;
      var rl = document.querySelector('.chap-nav .rail'), rr = rl && rl.getBoundingClientRect(), edge = rr && rr.width ? rr.left - 6 : W - 6;
      var bot = (kt === null ? H * 0.3 : kt) - 6, rA = Math.min((bot - top) / 2, W / 2), rB = Math.min((edge - sr - 6) / 2, (H - 6 - top) / 2);
      var cx = W / 2 + ax0 * ppu, cy = H / 2 - ay0 * ppu;
      if (rA >= Rp) cy = Math.min(Math.max(cy, top + Rp), bot - Rp);
      else if (rB > rA) { fitS = Math.min(1, Math.max(0.5, rB / Rp)); cx = (sr + 6 + edge) / 2; cy = top + Rp * fitS; }
      else { fitS = Math.max(0.5, rA / Rp); cy = (top + bot) / 2; }
      ax0 = (cx - W / 2) / ppu; ay0 = (H / 2 - cy) / ppu;
    }
    // wide screens: larger on the first and last screens, smaller under the pictures, which are the point there
    var home = small || short ? 0 : smooth(Math.max(0, 1 - Math.min(f, C - 1 - f) * 1.8)), big = 1 + 0.34 * home - 0.3 * e1;
    var ax = small ? ax0 + e1 * (hw + 1.9 - ax0) : 1.5 + home * 0.35 + e1 * 1.0, ay = small ? ay0 + e1 * (0.2 - ay0) + bob : 0.8 - e1 * 3.1 + bob;
    g.root.visible = !(small && e1 > 0.98);
    // wide screens: stay between the text and the chapter list (tablets in landscape have little room there)
    if (!small && !short) {
      var nv = document.querySelector('.chap-nav ol'), nr = nv && nv.getBoundingClientRect(), ch = document.querySelector('section.chap');
      if (nr && nr.width && ch) {
        var R = 1.05 * big, l0 = ((ch.getBoundingClientRect().right + 12) / innerWidth * 2 - 1) * hw, r0 = ((nr.left - 12) / innerWidth * 2 - 1) * hw;
        // too narrow for the puffer: shrink it to fit and centre it in the gap
        if (r0 - l0 < 2 * R) { fitS = Math.max(0.6, (r0 - l0) / (2 * R)); ax = (l0 + r0) / 2; }
        else ax = Math.min(Math.max(ax, l0 + R), r0 - R);
      }
    }
    // short landscape screens: between the narrowed text and the chapter list
    if (short) { ax = 0.38 * hw; ay = 0.05 * hw / cam.aspect + bob; }
    g.root.scale.setScalar((small || short ? 1.15 : 1.4 * big) * fitS);
    g.root.position.set(cam.position.x - me[8] * d + me[0] * ax + me[4] * ay,
      cam.position.y - me[9] * d + me[1] * ax + me[5] * ay,
      cam.position.z - me[10] * d + me[2] * ax + me[6] * ay);

    // scrolling = swims ahead (you see its tail); resting = turns round to smile at you
    g.lag += (Math.abs(target - p) - g.lag) * ease(0.2, dt);
    var want = still ? 0 : Math.min(1, g.lag * 60);
    if (still) g.turn = 0; else g.turn += (want - g.turn) * ease(want > g.turn ? 0.12 : 0.035, dt);
    dummy.position.copy(g.root.position);
    dummy.lookAt(ahead.copy(g.root.position).add(tg)); qF.copy(dummy.quaternion);
    dummy.lookAt(cam.position.x + 0.6, cam.position.y - 0.3, cam.position.z); qC.copy(dummy.quaternion);
    var e = smooth(g.turn);
    g.root.quaternion.copy(qC).slerp(qF, e);
    if (!still) g.root.rotateZ(Math.sin(t * 1.7 + 0.6) * 0.06 * (1 - e) + Math.sin(t * 9) * 0.03 * e);

    // fins and tail: a lazy paddle at rest, quick strokes while swimming
    var amp = still ? 0 : 0.22 + e * 0.38, ph = t * (1.8 + e * 7);
    g.fins.forEach(function (f) { qA.setFromAxisAngle(AZ, f.s * Math.sin(ph + (f.s > 0 ? 0 : 0.35)) * amp); f.o.quaternion.copy(f.q).premultiply(qA); });
    if (g.tail) { qA.setFromAxisAngle(AY, Math.sin(ph * 0.9) * (still ? 0 : 0.25 + e * 0.35)); g.tail.o.quaternion.copy(g.tail.q).premultiply(qA); }
    // puffs its spikes while it rests, smooths them down to swim
    if (g.spikes) {
      var br = still ? 0 : 0.5 + 0.5 * Math.sin(t * 2.2);
      g.spikes.scale.setScalar(1 + 0.07 * br * (1 - e) - 0.05 * e);
      if (g.body) g.body.scale.setScalar(1 + 0.025 * br * (1 - e));
    }
    // a blink every few seconds
    var bl = still ? 1 : ((t % 4.3) < 0.13 ? 0.12 : 1);
    g.eyes.forEach(function (x) { x.o.scale.y = x.y * bl; });
    g.shines.forEach(function (o) { o.visible = bl > 0.5; });

    sun.position.set(g.root.position.x - 3, g.root.position.y + 8, g.root.position.z + 4); sun.target.position.copy(g.root.position);
    rim.position.set(g.root.position.x + 5, g.root.position.y - 2, g.root.position.z - 6); rim.target.position.copy(g.root.position);
    lineLight.position.copy(pt);
  });

  window.Mascot = { facing: function () { return smooth(Math.min(1, Math.max(0, g.turn))); } };
})();
