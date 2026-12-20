// Optional ambient sound, off by default. A small button in the bottom-left corner turns it on and off.
// The sound is generated in the browser (no audio file): a slow, breathing pad chord, a little air, and now
// and then a soft glassy chime. The pad brightens as the flower opens and darkens as it closes into a bud.
// To use your own track instead, see the note at the bottom of this file.

const PAD = [110.0, 164.81, 246.94, 277.18, 329.63]; // A2 E3 B3 C#4 E4: open, airy chord
const CHIMES = [659.25, 739.99, 880.0, 987.77, 1108.73, 1318.51]; // A major pentatonic, high
const VOLUME = 0.16;

export function startSound(lily) {
  const btn = document.createElement('button');
  btn.className = 'snd';
  btn.type = 'button';
  btn.setAttribute('aria-pressed', 'false');
  btn.setAttribute('aria-label', 'Sound');
  btn.innerHTML = '<span class="bars" aria-hidden="true"><i></i><i></i><i></i><i></i></span><span class="lbl">Sound off</span>';
  document.body.append(btn);

  let ctx = null, master = null, filter = null, on = false, chimeTimer = 0;

  function build() {
    ctx = new AudioContext();
    master = ctx.createGain();
    master.gain.value = 0;
    master.connect(ctx.destination);

    // soft echo shared by everything, for space
    const delay = ctx.createDelay(2);
    delay.delayTime.value = 0.42;
    const fb = ctx.createGain(); fb.gain.value = 0.38;
    const wet = ctx.createGain(); wet.gain.value = 0.35;
    delay.connect(fb).connect(delay);
    delay.connect(wet).connect(master);

    filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 900;
    filter.Q.value = 0.4;
    filter.connect(master);
    filter.connect(delay);

    // pad: two slightly detuned oscillators per note, each note breathing at its own slow rate
    PAD.forEach((f, i) => {
      const g = ctx.createGain();
      g.gain.value = 0.05;
      const lfo = ctx.createOscillator(); lfo.frequency.value = 0.04 + i * 0.013;
      const lfoAmt = ctx.createGain(); lfoAmt.gain.value = 0.035;
      lfo.connect(lfoAmt).connect(g.gain);
      lfo.start();
      for (const [type, cents] of [['sine', -5], ['triangle', 6]]) {
        const o = ctx.createOscillator();
        o.type = type; o.frequency.value = f; o.detune.value = cents;
        o.connect(g);
        o.start();
      }
      g.connect(filter);
    });

    // air: filtered noise, very quiet
    const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource(); src.buffer = noise; src.loop = true;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 2400; bp.Q.value = 0.6;
    const ng = ctx.createGain(); ng.gain.value = 0.012;
    src.connect(bp).connect(ng).connect(master);
    src.start();

    // follow the flower: brighter when open, darker as a bud
    setInterval(() => {
      if (!on) return;
      const b = lily.state.bloom ?? 0.5;
      filter.frequency.setTargetAtTime(420 + b * 1300, ctx.currentTime, 0.8);
    }, 200);

    function chime() {
      if (on) {
        const t = ctx.currentTime;
        const o = ctx.createOscillator(); o.type = 'sine';
        o.frequency.value = CHIMES[Math.floor(Math.random() * CHIMES.length)];
        const g = ctx.createGain();
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(0.035, t + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 3.5);
        o.connect(g); g.connect(master); g.connect(delay);
        o.start(t); o.stop(t + 3.6);
      }
      chimeTimer = setTimeout(chime, 4000 + Math.random() * 6000);
    }
    chimeTimer = setTimeout(chime, 2500);
  }

  async function set(next) {
    on = next;
    btn.setAttribute('aria-pressed', String(on));
    btn.querySelector('.lbl').textContent = on ? 'Sound on' : 'Sound off';
    btn.classList.toggle('on', on);
    if (on) {
      if (!ctx) build();
      await ctx.resume();
      master.gain.cancelScheduledValues(ctx.currentTime);
      master.gain.setTargetAtTime(VOLUME, ctx.currentTime, 0.8); // fade in
    } else if (ctx) {
      master.gain.cancelScheduledValues(ctx.currentTime);
      master.gain.setTargetAtTime(0, ctx.currentTime, 0.3); // fade out, then sleep
      setTimeout(() => { if (!on) ctx.suspend(); }, 1500);
    }
  }
  btn.addEventListener('click', () => set(!on));
  // pause when the tab is hidden
  document.addEventListener('visibilitychange', () => {
    if (!ctx || !on) return;
    if (document.hidden) ctx.suspend(); else ctx.resume();
  });
  void chimeTimer;
}

// Using your own track: put e.g. public/audio/ambient.mp3 in the project, then in set() replace the
// AudioContext parts with an <audio loop src="/audio/ambient.mp3"> element and call .play() / .pause().
