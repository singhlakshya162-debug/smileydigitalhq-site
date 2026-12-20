// SKERRY demo storefront. The headline matches the ad that sent the visitor (?from=c1|c2|c3); anything else shows c1.
(function () {
  document.documentElement.classList.add('js');
  var COPY = {
    c1: { h1: 'Hot water. Three minutes.', lede: 'Peel, pour to the line, stir. Three minutes later it\u2019s porridge, with 20g protein in every pot.',
      img: 'img/pot-syrup-front.webp', alt: 'A SKERRY Golden Syrup porridge pot, rendered in code' },
    c2: { h1: 'Read the back first.', lede: 'Six ingredients, all on the back of the Original pot: oats, oat bran, two plant proteins, sea salt and natural flavouring.',
      img: 'img/pot-original-back.webp', alt: 'The back label of a SKERRY Original pot, rendered in code' },
    c3: { h1: 'Four flavours. One taster box.', lede: 'Original, Golden Syrup, Cinnamon Apple and Dark Chocolate. The taster box has one pot of each.' },
  };
  var from = new URLSearchParams(location.search).get('from');
  var key = Object.prototype.hasOwnProperty.call(COPY, from) ? from : 'c1';
  var c = COPY[key], hero = document.getElementById('hero');
  hero.dataset.from = key;
  hero.querySelector('h1').textContent = c.h1;
  hero.querySelector('.lede').textContent = c.lede;
  if (c.img) { var img = hero.querySelector('.pot-one'); img.src = c.img; img.alt = c.alt; }
  else hero.querySelector('.pot-row').hidden = false;

  // the offer button only explains that this is a demo
  var note = document.getElementById('demo-note');
  document.querySelector('#offer .buy').addEventListener('click', function () {
    if (note.showModal) note.showModal(); else note.setAttribute('open', '');
  });
})();
