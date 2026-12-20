// SKERRY support agent demo: scripted replies to picked questions.
// One reply at a time: while the agent is "typing", every chip is aria-disabled and taps are ignored.
(function () {
  document.documentElement.classList.add('js');
  var log = document.getElementById('log'), chips = document.querySelector('.chips');
  var handoff = document.getElementById('handoff');
  var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var busy = false, order = null;

  // replies: text paragraphs, optional extra (a card), optional follow-up chips, optional handoff
  var R = {
    order: { say: ['I can check that. What\u2019s your order number? It starts with SK.'],
      next: [{ q: 'order-number', label: 'SK-10482' }] },
    'order-number': { say: ['Order SK-10482 is one taster box. It left the warehouse yesterday and is due on Thursday.',
      'You\u2019ll get an email when it\u2019s out for delivery.'], set: function () { order = 'SK-10482 (one taster box)'; } },
    pause: { say: ['Done. Your subscription is paused, so nothing more will be sent until you restart it.'],
      card: '<strong>Subscription paused</strong><span>Next box: none until you restart. You can change this any time.</span>' },
    allergens: { say: ['Every SKERRY pot contains oats, and they\u2019re made in a site that also handles milk.',
      'The allergens are printed on the back of each pot too.'] },
    pregnant: { handoff: true }, diabetic: { handoff: true },
  };
  var HANDOFF = ['That\u2019s one for a person on our team, not for me.',
    'I\u2019ve passed your question on, with your order if you gave me one, and they\u2019ll reply within one working day.'];

  function el(tag, cls, html) { var e = document.createElement(tag); e.className = cls; if (html != null) e.innerHTML = html; return e; }
  function para(t) { return '<p>' + t.replace(/&/g, '&amp;').replace(/</g, '&lt;') + '</p>'; }
  function add(node) { if (!reduce) node.classList.add('enter'); log.appendChild(node); log.scrollTop = log.scrollHeight; return node; }
  function setBusy(b) {
    busy = b;
    chips.querySelectorAll('.chip').forEach(function (c) { if (b) c.setAttribute('aria-disabled', 'true'); else c.removeAttribute('aria-disabled'); });
  }

  function answer(q, label) {
    var r = R[q], fresh = [];
    if (r.handoff) {
      // on a phone the owner's card sits below the chat, so the reply links to it
      add(el('div', 'msg bot', HANDOFF.map(para).join('') + '<p class="to-card-p"><a class="to-card" href="#handoff">See the card the owner gets \u2193</a></p>'));
      document.getElementById('handoff-q').textContent = '\u201c' + label + '\u201d';
      document.getElementById('handoff-order').textContent = order || 'None given';
      handoff.hidden = false;
    } else {
      if (r.set) r.set();
      add(el('div', 'msg bot', r.say.map(para).join('')));
      if (r.card) add(el('div', 'done', r.card));
    }
    // follow-up chips go first; a chip that has been answered for good is removed
    if (q === 'order-number') chips.querySelectorAll('[data-q="order-number"]').forEach(function (c) { c.remove(); });
    (r.next || []).forEach(function (n) {
      if (chips.querySelector('[data-q="' + n.q + '"]')) return;
      var b = el('button', 'chip new', null); b.type = 'button'; b.dataset.q = n.q; b.textContent = n.label;
      chips.insertBefore(b, chips.firstChild); fresh.push(b);
    });
    setBusy(false);
    var focusTo = fresh[0] || chips.querySelector('.chip');
    if (focusTo) focusTo.focus({ preventScroll: true });
    // keep the chips (and the reply above them) in view as the conversation grows
    chips.scrollIntoView({ block: 'nearest', behavior: reduce ? 'auto' : 'smooth' });
  }

  log.addEventListener('click', function (e) {
    var a = e.target.closest('a.to-card');
    if (!a) return;
    e.preventDefault();
    handoff.scrollIntoView({ block: 'start' });
    handoff.focus({ preventScroll: true });
  });

  chips.addEventListener('click', function (e) {
    var c = e.target.closest('.chip');
    if (!c || busy || !R[c.dataset.q]) return;
    var label = c.textContent.trim();
    setBusy(true);
    add(el('div', 'msg you', para(label)));
    if (reduce) { answer(c.dataset.q, label); return; }
    var dots = add(el('div', 'msg bot typing', '<i></i><i></i><i></i>'));
    dots.setAttribute('aria-label', 'SKERRY is typing');
    setTimeout(function () { dots.remove(); answer(c.dataset.q, label); }, 500 + Math.random() * 400);
  });
})();
