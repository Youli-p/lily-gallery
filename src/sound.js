// Background music, on by default: it starts after the opening where the browser allows that. Most hold sound back until
// the visitor's first click, tap or key (scrolling does not count), so there it starts with that. A small button in the
// bottom-left corner turns it off and on, and the choice is remembered for the next visit.
// The track is only downloaded once it plays, loops, fades in and out, and pauses
// while the tab is hidden. (The earlier generated sound, which changed with each chapter, is in git history.)

// Chopin, Prelude Op. 28 No. 15 "Raindrop". Recording from "Musopen - The Complete Chopin Collection"
// (https://archive.org/details/musopen-chopin), released CC0 (public domain); re-encoded to AAC, 80 kbps.
const TRACK = '/audio/raindrop.m4a';
const VOLUME = 0.17; // the recording averages about -23 dB; this puts it near -38 dB, a quiet background

const KEY = 'yp-sound'; // 'off' once someone has turned it off

export function startSound() {
  const btn = document.createElement('button');
  btn.className = 'snd';
  btn.type = 'button';
  btn.setAttribute('aria-pressed', 'false');
  btn.setAttribute('aria-label', 'Sound');
  btn.innerHTML = '<span class="bars" aria-hidden="true"><i></i><i></i><i></i><i></i></span><span class="lbl">Sound off</span>';
  document.body.append(btn);

  let ctx = null, gain = null, audio = null, on = false, sleep = 0, film = false;

  // Web Audio for the volume: iPhones ignore an <audio> element's own volume setting
  function build() {
    audio = new Audio(TRACK);
    audio.preload = 'none';
    audio.loop = true;
    ctx = new AudioContext();
    gain = ctx.createGain(); gain.gain.value = 0;
    ctx.createMediaElementSource(audio).connect(gain).connect(ctx.destination);
  }

  function show() {
    btn.setAttribute('aria-pressed', String(on));
    btn.querySelector('.lbl').textContent = on ? 'Sound on' : 'Sound off';
    btn.classList.toggle('on', on);
  }

  function fade(to, seconds) {
    gain.gain.cancelScheduledValues(ctx.currentTime);
    gain.gain.setTargetAtTime(to, ctx.currentTime, seconds);
  }

  // auto: started by the page itself; the button only says "on" once it is really playing
  async function set(next, auto = false) {
    on = next;
    if (!auto) show();
    clearTimeout(sleep);
    if (on) {
      if (!ctx) build();
      try {
        await Promise.all([ctx.resume(), audio.play()]); // both inside the click, as phones require
      } catch {
        if (on) { on = false; show(); }                  // missing file or blocked: the button says so
        return;
      }
      if (on) { show(); stopWaiting(); fade(film ? 0 : VOLUME, auto ? 2 : 0.9); }
    } else if (ctx) {
      fade(0, 0.3);
      sleep = setTimeout(() => { audio.pause(); ctx.suspend(); }, 1500);
    }
  }
  btn.addEventListener('click', () => {
    stopWaiting();
    try { localStorage.setItem(KEY, on ? 'off' : 'on'); } catch (e) {}
    set(!on);
  });

  const TOUCHES = ['pointerdown', 'pointerup', 'click', 'keydown'];
  function first(e) {
    if (on || btn.contains(e.target) || navigator.userActivation?.isActive === false) return;
    set(true, true);
  }
  function stopWaiting() { for (const t of TOUCHES) removeEventListener(t, first, true); }
  let wanted = true;
  try { wanted = localStorage.getItem(KEY) !== 'off'; } catch (e) {}
  if (wanted) {
    for (const t of TOUCHES) addEventListener(t, first, true);
    const begin = () => { if (!on && !document.hidden) set(true, true); };
    if (document.documentElement.classList.contains('intro-on')) addEventListener('intro:done', begin, { once: true }); else begin();
  }
  // the music gives way while a film with its own sound is open (viewer.js)
  addEventListener('film', (e) => { film = e.detail.open; if (ctx && on) fade(film ? 0 : VOLUME, film ? 0.25 : 0.9); });
  document.addEventListener('visibilitychange', () => {
    if (!ctx || !on) return;
    if (document.hidden) { audio.pause(); ctx.suspend(); }
    else { ctx.resume(); audio.play().catch(() => {}); }
  });
}
