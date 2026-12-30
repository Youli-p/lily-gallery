// Optional background music, off by default. A small button in the bottom-left corner turns it on and off.
// The track is only downloaded when someone first turns the sound on, loops, fades in and out, and pauses
// while the tab is hidden. (The earlier generated sound, which changed with each chapter, is in git history.)

// Chopin, Prelude Op. 28 No. 15 "Raindrop". Recording from "Musopen - The Complete Chopin Collection"
// (https://archive.org/details/musopen-chopin), released CC0 (public domain); re-encoded to AAC, 80 kbps.
const TRACK = '/audio/raindrop.m4a';
const VOLUME = 0.17; // the recording averages about -23 dB; this puts it near -38 dB, a quiet background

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

  async function set(next) {
    on = next;
    show();
    clearTimeout(sleep);
    if (on) {
      if (!ctx) build();
      try {
        await Promise.all([ctx.resume(), audio.play()]); // both inside the click, as phones require
      } catch {
        if (on) { on = false; show(); }                  // missing file or blocked: the button says so
        return;
      }
      if (on) fade(film ? 0 : VOLUME, 0.9);
    } else if (ctx) {
      fade(0, 0.3);
      sleep = setTimeout(() => { audio.pause(); ctx.suspend(); }, 1500);
    }
  }
  btn.addEventListener('click', () => set(!on));
  // the music gives way while a film with its own sound is open (viewer.js)
  addEventListener('film', (e) => { film = e.detail.open; if (ctx && on) fade(film ? 0 : VOLUME, film ? 0.25 : 0.9); });
  document.addEventListener('visibilitychange', () => {
    if (!ctx || !on) return;
    if (document.hidden) { audio.pause(); ctx.suspend(); }
    else { ctx.resume(); audio.play().catch(() => {}); }
  });
}
