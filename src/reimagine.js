// "Reimagine Roselily": a small glass pill in the bottom-right corner that remakes the flower in another material
// (the looks are in lily.js, LOOKS). Each click moves to the next one; the new look sweeps up the flower.
// It stays through the story and steps aside once the Digital Art section begins. Every visit starts on Frost.

export function startReimagine(lily) {
  const btn = document.createElement('button');
  btn.className = 'reimagine away';
  btn.type = 'button';
  btn.innerHTML = '<span class="spark" aria-hidden="true">✦</span><span class="lbl">Reimagine Roselily</span>'
    + '<span class="name" aria-live="polite">' + lily.looks[0] + '</span>';
  document.body.append(btn);
  const name = btn.querySelector('.name'), spark = btn.querySelector('.spark');

  // get the looks ready as the pointer (or keyboard focus) reaches the button, before the click
  for (const ev of ['pointerenter', 'focus', 'touchstart']) btn.addEventListener(ev, () => lily.prepare?.(), { once: true, passive: true });
  btn.addEventListener('click', () => {
    name.textContent = lily.reimagine();
    for (const el of [name, spark]) { el.classList.remove('flip'); void el.offsetWidth; el.classList.add('flip'); }
  });

  // shown once the flower has loaded, until Digital Art comes up the screen
  const art = document.getElementById('art');
  let ready = false, queued = false;
  const check = () => {
    queued = false;
    const past = art && art.getBoundingClientRect().top < innerHeight * 0.55;
    btn.classList.toggle('away', !ready || past);
  };
  const onScroll = () => { if (!queued) { queued = true; requestAnimationFrame(check); } };
  addEventListener('scroll', onScroll, { passive: true });
  addEventListener('resize', onScroll);
  lily.ready.then(() => { ready = true; setTimeout(check, 900); });
}
