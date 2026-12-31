
(function () {
  var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var MAX = 9, cur = null;

  function reset(el) {
    el.classList.remove('live');
    el.style.setProperty('--rx', '0deg');
    el.style.setProperty('--ry', '0deg');
  }

  document.addEventListener('pointermove', function (e) {
    if (reduce || e.pointerType === 'touch') return;
    var el = e.target.closest ? e.target.closest('[data-tilt]') : null;
    if (cur && cur !== el) reset(cur);
    cur = el;
    if (!el) return;
    var max = +el.dataset.range || MAX;
    var r = el.getBoundingClientRect();
    var x = (e.clientX - r.left) / r.width;
    var y = (e.clientY - r.top) / r.height;
    el.classList.add('live');
    el.style.setProperty('--rx', ((.5 - y) * max * 2).toFixed(1) + 'deg');
    el.style.setProperty('--ry', ((x - .5) * max * 2).toFixed(1) + 'deg');
    el.style.setProperty('--gx', (x * 100) + '%');
    el.style.setProperty('--gy', (y * 100) + '%');
  });

  document.addEventListener('pointerleave', function () { if (cur) { reset(cur); cur = null; } });
})();
