// Turns the stacked sections into one-screen chapters driven by scroll.
// Exposes window.SD = { count, progress(), active(), goTo(i), reduced, onChange(fn) }.
// If the 3D scene fails it adds html.no-gl and this switches back to the plain stacked page.
(function () {
  var root = document.documentElement;
  root.classList.add('js');
  try { history.scrollRestoration = 'manual'; } catch (e) {}

  var chaps = [].slice.call(document.querySelectorAll('section.chap'));
  var C = chaps.length, ids = chaps.map(function (c) { return c.id; });
  var btns = [].slice.call(document.querySelectorAll('#navlist button'));
  var cn = document.getElementById('cn'), rail = document.getElementById('rail'), hint = document.getElementById('hint');
  var mq = window.matchMedia('(prefers-reduced-motion: reduce)');
  var active = -1, lock = null, listeners = [], lastW = innerWidth, lastH = innerHeight, resizeT = null, keepAt = -1;

  var stacked = function () { return root.classList.contains('no-gl'); };
  var maxScroll = function () { return Math.max(1, document.documentElement.scrollHeight - innerHeight); };
  var clamp = function (v, a, b) { return Math.min(b, Math.max(a, v)); };
  var progress = function () { return clamp(scrollY / maxScroll(), 0, 1); };
  var barH = function () { var b = document.querySelector('header.bar'); return b ? b.getBoundingClientRect().height : 0; };

  function topFor(i) {
    if (stacked()) return Math.max(0, chaps[i].getBoundingClientRect().top + scrollY - barH());
    return maxScroll() * i / (C - 1);
  }
  function fromScroll() {
    if (!stacked()) return Math.round(progress() * (C - 1));
    var line = innerHeight * 0.4, i = 0;
    chaps.forEach(function (c, k) { if (c.getBoundingClientRect().top <= line) i = k; });
    return i;
  }

  function paint() {
    if (rail) rail.style.transform = 'scaleY(' + progress().toFixed(4) + ')'; // a transform: no page layout on every scroll
    if (hint) hint.style.opacity = progress() > 0.03 ? 0 : 1;
  }
  function setActive(i, fromScrollEvent) {
    paint();
    if (i === active) return;
    active = i;
    var flat = stacked();
    chaps.forEach(function (c, k) {
      var on = k === i;
      c.classList.toggle('on', on);
      c.inert = !flat && !on;
      c.setAttribute('aria-hidden', !flat && !on ? 'true' : 'false');
    });
    btns.forEach(function (b, k) { if (k === i) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current'); });
    if (cn) cn.textContent = String(i).padStart(2, '0');
    if (fromScrollEvent && location.hash !== '#' + ids[i]) history.replaceState(history.state, '', '#' + ids[i]);
    listeners.forEach(function (fn) { fn(i); });
  }

  function goTo(i, opts) {
    opts = opts || {};
    i = clamp(i | 0, 0, C - 1);
    if (opts.push !== false && location.hash !== '#' + ids[i]) history.pushState({ chap: i }, '', '#' + ids[i]);
    var top = topFor(i), smooth = !mq.matches && !opts.instant;
    lock = { i: i, top: top, until: performance.now() + 2500 };
    setActive(i, false);
    window.scrollTo({ top: top, behavior: smooth ? 'smooth' : 'auto' });
    if (opts.focus) {
      var h = chaps[i].querySelector('h1,h2');
      if (h) h.focus({ preventScroll: true });
    }
  }

  function onScroll() {
    // the browser can scroll before it reports a resize; keep the chapter until the resize handler re-anchors
    if (resizeT !== null || innerWidth !== lastW || Math.abs(innerHeight - lastH) >= lastH * 0.2) { paint(); return; }
    if (lock) {
      var arrived = Math.abs(scrollY - lock.top) < 2 || performance.now() > lock.until;
      if (!arrived) { paint(); return; }
      lock = null;
    }
    setActive(fromScroll(), true);
  }

  // old links: #make was the ads chapter before it was renamed
  function alias(h) { return h === 'make' ? 'ads' : h; }

  // a bare URL (Back to the page as first opened) means the first chapter
  function fromHash(instant, bareIsTop) {
    var h = alias(location.hash.slice(1)), i = h ? ids.indexOf(h) : (bareIsTop ? 0 : -1);
    if (i < 0) return false;
    goTo(i, { push: false, instant: instant });
    return true;
  }

  document.addEventListener('click', function (e) {
    var a = e.target.closest('[data-go], a[href^="#"]');
    if (!a) return;
    var i = a.hasAttribute('data-go') ? +a.getAttribute('data-go') : ids.indexOf(alias(a.getAttribute('href').slice(1)));
    if (i < 0 || isNaN(i)) return;
    e.preventDefault();
    goTo(i, { focus: true });
  });
  addEventListener('scroll', onScroll, { passive: true });
  addEventListener('popstate', function () { fromHash(true, true); });
  addEventListener('hashchange', function () { fromHash(true, true); });

  // re-anchor only on a real layout change (rotation, window resize); a phone address bar
  // showing or hiding changes the height a little and must not move the page
  // the chapter to return to is taken once, when the layout change starts (the target if a chapter
  // scroll is still running), and scroll events are ignored until the page is re-anchored there
  addEventListener('resize', function () {
    var w = innerWidth, h = innerHeight;
    if (w === lastW && Math.abs(h - lastH) < lastH * 0.2) return;
    lastW = w; lastH = h;
    if (resizeT === null) keepAt = lock ? lock.i : active;
    clearTimeout(resizeT);
    resizeT = setTimeout(function () { resizeT = null; if (keepAt >= 0) goTo(keepAt, { push: false, instant: true }); }, 120);
  });

  // when the 3D scene gives up, fall back to the stacked page at the same chapter
  // (only when no-gl flips: translation tools and extensions add their own classes)
  var wasStacked = stacked();
  new MutationObserver(function () {
    if (stacked() === wasStacked) return;
    wasStacked = stacked();
    var keep = Math.max(0, active);
    active = -1; setActive(keep, false);
    goTo(keep, { push: false, instant: true });
  }).observe(root, { attributes: true, attributeFilter: ['class'] });

  window.SD = {
    count: C,
    progress: progress,
    active: function () { return active; },
    goTo: function (i) { goTo(i, { focus: false }); },
    get reduced() { return mq.matches; },
    onChange: function (fn) { listeners.push(fn); },
  };

  if (!fromHash(true)) setActive(fromScroll(), false);
})();
