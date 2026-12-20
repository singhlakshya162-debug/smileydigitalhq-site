// SKERRY overview: feed/Stories toggle and the play button for each concept's animated version.
// Nothing plays on its own: a video loads and plays only when someone presses Play.
(function () {
  document.documentElement.classList.add('js');
  var SIZE = { feed: { img: 'feed', vid: '4x5' }, story: { img: 'story', vid: '9x16' } };

  document.querySelectorAll('.concept').forEach(function (k) {
    var c = k.getAttribute('data-c');
    var phone = k.querySelector('.phone'), img = k.querySelector('img.ad');
    var video = k.querySelector('video'), source = video.querySelector('source');
    var play = k.querySelector('.play'), segs = k.querySelectorAll('.seg');

    function label(state) {
      play.textContent = state === 'playing' ? 'Pause' : state === 'ended' ? 'Play it again' : state === 'paused' ? 'Play' : 'Play the animated version';
      play.setAttribute('aria-pressed', state === 'playing' ? 'true' : 'false');
    }
    function showStill() { video.pause(); video.hidden = true; img.hidden = false; label('idle'); }

    function setView(v) {
      var s = SIZE[v];
      phone.setAttribute('data-view', v);
      segs.forEach(function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-view') === v ? 'true' : 'false'); });
      img.src = 'ads/' + c + '_' + s.img + '.jpg';
      img.setAttribute('width', 1080); img.setAttribute('height', v === 'story' ? 1920 : 1350);
      showStill();
      video.poster = 'ads/' + c + '-' + s.vid + '.jpg';
      source.src = 'ads/' + c + '-' + s.vid + '.mp4';
      video.load();
    }

    segs.forEach(function (b) {
      b.addEventListener('click', function () {
        if (b.getAttribute('aria-pressed') !== 'true') setView(b.getAttribute('data-view'));
      });
    });

    play.addEventListener('click', function () {
      if (!video.paused) { video.pause(); return; }
      img.hidden = true; video.hidden = false;
      if (video.ended) video.currentTime = 0;
      var p = video.play();
      if (p && p.catch) p.catch(function () { showStill(); });
    });
    video.addEventListener('play', function () { label('playing'); });
    video.addEventListener('pause', function () { if (!video.ended && !video.hidden) label('paused'); });
    video.addEventListener('ended', function () { label('ended'); });
  });
})();
