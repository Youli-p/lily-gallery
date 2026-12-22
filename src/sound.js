// Optional ambient sound, off by default. A small button in the bottom-left corner turns it on and off.
// Everything is generated in the browser (no audio file), in four layers on one steady pulse:
//   pad    a slow, breathing chord. It brightens as the flower opens and darkens as it closes into a bud.
//   piano  light felt-piano broken chords that climb and turn, like something growing; two bars per chapter,
//          in turn, with every fourth bar ending early to breathe.
//   flute  a breathy, gently wavering melody over it, starting on a downbeat.
//   glass  now and then a high glassy chime, on the beat, more of them around the seed.
// Each chapter of the story has its own mood (CHAPTERS): chord, brightness, piano pattern. As you scroll,
// the pad glides to the next chord and the piano moves to the new pattern at the start of the next bar.
// All of it goes through one room reverb and a gentle compressor, so it stays soft and even.
// To use your own track instead, see the note at the bottom of this file.

const VOLUME = 0.18; // quiet background: peaks around 0.05
const midi = (m) => 440 * 2 ** ((m - 69) / 12);

// Per chapter: a pad chord (MIDI notes, low to high), the notes the flute may play, and the feel.
//   bright  pad filter multiplier   gap  [min, max] seconds between flute phrases
//   piano   two bars of eighth notes (null = rest) the piano plays in turn, on one steady pulse (BPM);
//           half: play only every other note, for the quieter chapters   glass  chimes per second
// Calm and bright: every chord is major (or open and suspended); the piano plays broken chords that climb
// and turn, like something growing, and the flute keeps to major pentatonic notes, so nothing clashes.
const BPM = 84, STEP = 30 / BPM;                               // one eighth note, in seconds
const A_MAJ9 = [45, 57, 64, 68, 71], A_PENT = [69, 71, 73, 76, 78, 81, 83, 85];
const A_PIANO = [[69, 76, 81, 85, 88, 85, 81, 76], [69, 76, 81, 83, 85, 83, 81, null]];
const D_PIANO = [[62, 69, 74, 78, 81, 78, 74, 69], [62, 69, 73, 76, 78, 76, 73, null]];
const CHAPTERS = [
  { sel: '.hero', chord: A_MAJ9, scale: A_PENT, bright: 1.1, gap: [4, 7], glass: 0.08, piano: A_PIANO, half: true },
  { sel: '.story:not([id])', chord: A_MAJ9, scale: A_PENT, bright: 1.25, gap: [3, 5], glass: 0.1, piano: A_PIANO }, // bloom
  { sel: '#story-constraint', chord: [42, 54, 57, 62, 69], scale: [66, 69, 71, 74, 76, 78], bright: 0.85,
    gap: [5, 8], glass: 0.03, piano: [[66, 69, 74, 78, 81, 78, 74, 69], [66, 69, 74, 76, 78, 76, 74, null]], half: true }, // D/F#: lines, softer
  { sel: '#story-end', chord: [38, 50, 57, 61, 64], scale: [74, 76, 78, 81, 83, 86], bright: 1.05, gap: [6, 9], glass: 0.06,
    piano: D_PIANO },                                                                                          // Dmaj9: the chains become rhythm
  { sel: '#story-rise', chord: [40, 52, 59, 63, 66], scale: [76, 78, 80, 83, 85, 88], bright: 1.4, gap: [2.5, 4.5], glass: 0.12,
    piano: [[64, 71, 76, 80, 83, 80, 76, 71], [64, 71, 76, 80, 85, 83, 80, null]] },                           // E6/9: lift
  { sel: '#story-rebirth', chord: [40, 52, 57, 59, 64], scale: [69, 71, 76, 78, 81], bright: 1, gap: [4.5, 7.5], glass: 0.08,
    piano: [[64, 69, 71, 76, 78, 76, 71, 69], [64, 69, 71, 76, 81, 76, 71, null]], half: true },                // Asus2 over E: hushed, open
  { sel: '#story-seed', chord: [45, 57, 64, 66, 71], scale: [78, 81, 83, 85, 88, 90], bright: 1.2, gap: [4, 7], glass: 0.2,
    piano: [[69, 76, 81, 83, 88, 83, 81, 76], [69, 76, 81, 85, 88, 85, 83, null]], half: true },                // A add9, high: the seed's light
  { sel: '#story-grow', chord: A_MAJ9, scale: A_PENT, bright: 1.1, gap: [3.5, 6], glass: 0.08, piano: A_PIANO },
  { sel: '#art, #side, #about', chord: [38, 50, 57, 61, 66], scale: [74, 76, 78, 81, 83], bright: 1, gap: [6, 10], glass: 0.05,
    piano: D_PIANO, half: true },                                                                              // Dmaj9, quiet while browsing
  { sel: '#contact', chord: A_MAJ9, scale: A_PENT, bright: 1.25, gap: [3, 5.5], glass: 0.1, piano: A_PIANO },
];

export function startSound(lily) {
  const btn = document.createElement('button');
  btn.className = 'snd';
  btn.type = 'button';
  btn.setAttribute('aria-pressed', 'false');
  btn.setAttribute('aria-label', 'Sound');
  btn.innerHTML = '<span class="bars" aria-hidden="true"><i></i><i></i><i></i><i></i></span><span class="lbl">Sound off</span>';
  document.body.append(btn);

  let ctx = null, master = null, bus = null, verb = null, padFilter = null, air = null, on = false;
  let chapter = null, playing = null, nextPhrase = 0, nextStep = 0, stepN = 0, lastNote = 0;
  const pads = new Map();                                      // chord → its gain, built on first use

  // which chapter is on screen: the last one whose top has passed the middle of the screen
  const els = CHAPTERS.map((c) => [...document.querySelectorAll(c.sel)]);
  function current() {
    let k = 0;
    els.forEach((list, i) => { if (list.some((e) => e.getBoundingClientRect().top < innerHeight * 0.55)) k = i; });
    return CHAPTERS[k];
  }

  // a dark, soft room: stereo noise that fades out and loses its highs as it goes
  function room(seconds = 3.4) {
    const n = Math.floor(ctx.sampleRate * seconds), ir = ctx.createBuffer(2, n, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < n; i++) {
        const t = i / n;
        lp += (Math.random() * 2 - 1 - lp) * (0.85 - 0.6 * t);  // later = darker, but still airy
        d[i] = lp * (1 - t) ** 2.2;
      }
    }
    return ir;
  }

  function build() {
    ctx = new AudioContext();
    master = ctx.createGain(); master.gain.value = 0;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -20; comp.ratio.value = 3; comp.attack.value = 0.03; comp.release.value = 0.4;
    master.connect(comp).connect(ctx.destination);

    bus = ctx.createGain(); bus.connect(master);               // dry
    verb = ctx.createConvolver(); verb.buffer = room();
    const wet = ctx.createGain(); wet.gain.value = 0.45;
    verb.connect(wet).connect(master);

    padFilter = ctx.createBiquadFilter();
    padFilter.type = 'lowpass'; padFilter.frequency.value = 800; padFilter.Q.value = 0.5;
    const padOut = ctx.createGain(); padOut.gain.value = 0.5;   // a thin wash under the melody
    padFilter.connect(padOut); padOut.connect(bus); padOut.connect(verb);

    // air: filtered noise, very quiet, only in the reverb
    const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    air = noise;
    const src = ctx.createBufferSource(); src.buffer = noise; src.loop = true;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 2600; bp.Q.value = 0.5;
    const ng = ctx.createGain(); ng.gain.value = 0.008;
    src.connect(bp).connect(ng).connect(verb);
    src.start();

    setInterval(update, 120);
  }

  // pad for one chord: per note a sine and a soft triangle, slightly apart, each breathing at its own rate
  function pad(chord) {
    const key = chord.join();
    if (pads.has(key)) return pads.get(key);
    const g = ctx.createGain(); g.gain.value = 0; g.connect(padFilter);
    chord.forEach((m, i) => {
      const v = ctx.createGain(); v.gain.value = i === 0 ? 0.02 : i === 1 ? 0.028 : 0.036; // low notes soft: lighter
      const lfo = ctx.createOscillator(); lfo.frequency.value = 0.035 + i * 0.011;
      const amt = ctx.createGain(); amt.gain.value = 0.018;
      lfo.connect(amt).connect(v.gain); lfo.start();
      for (const [type, cents, lvl] of [['sine', -4, 1], ['triangle', 5, 0.55]]) {
        const o = ctx.createOscillator(), og = ctx.createGain();
        o.type = type; o.frequency.value = midi(m); o.detune.value = cents; og.gain.value = lvl;
        o.connect(og).connect(v); o.start();
      }
      v.connect(g);
    });
    pads.set(key, g);
    return g;
  }

  // felt piano, light: a few harmonics that die away (the higher ones sooner) and a soft hammer thump
  function piano(m, t, vel = 1, ring = 1) {
    const f = midi(m), out = ctx.createGain(), lp = ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 1600 + 2600 * vel; lp.Q.value = 0.3;
    out.gain.value = 0.085 * vel;
    lp.connect(out); out.connect(bus); out.connect(verb);
    const len = (3.2 - (m - 60) * 0.03) * ring;                // higher notes ring shorter
    [[1, 1, 1], [2, 0.38, 0.55], [3, 0.16, 0.38], [4.01, 0.08, 0.26]].forEach(([r, a, dk], i) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'sine'; o.frequency.value = f * r; if (i === 0) o.detune.value = (Math.random() - 0.5) * 4;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(a, t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t + len * dk);
      o.connect(g).connect(lp); o.start(t); o.stop(t + len * dk + 0.05);
    });
    const n = ctx.createBufferSource(), nb = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.04), ctx.sampleRate), nd = nb.getChannelData(0);
    for (let i = 0; i < nd.length; i++) nd[i] = (Math.random() * 2 - 1) * (1 - i / nd.length) ** 3;
    n.buffer = nb;
    const nf = ctx.createBiquadFilter(); nf.type = 'lowpass'; nf.frequency.value = 900;
    const thump = ctx.createGain(); thump.gain.value = 0.035 * vel;
    n.connect(nf).connect(thump).connect(lp); n.start(t);
  }

  // flute: a pure tone with a little of its overtones, a breath of air on top, a soft swell in and a
  // gentle vibrato that only starts once the note has settled
  function flute(m, t, dur, vel = 1) {
    const f = midi(m), out = ctx.createGain(), lp = ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 3200; lp.Q.value = 0.2;
    lp.connect(out); out.connect(bus); out.connect(verb);
    const end = t + dur, rel = 0.55;
    out.gain.setValueAtTime(0, t);
    out.gain.linearRampToValueAtTime(0.055 * vel, t + 0.14);
    out.gain.setTargetAtTime(0.045 * vel, t + 0.14, 0.4);
    out.gain.setTargetAtTime(0, end, rel / 3);
    const vib = ctx.createOscillator(), depth = ctx.createGain();
    vib.frequency.value = 4.8 + Math.random() * 0.6;
    depth.gain.setValueAtTime(0, t); depth.gain.linearRampToValueAtTime(f * 0.0035, t + 0.6); // about 6 cents
    vib.connect(depth); vib.start(t); vib.stop(end + rel);
    [[1, 1], [2, 0.16], [3, 0.05]].forEach(([r, a]) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'sine'; o.frequency.value = f * r; g.gain.value = a;
      const dv = ctx.createGain(); dv.gain.value = r; depth.connect(dv).connect(o.frequency);
      o.connect(g).connect(lp); o.start(t); o.stop(end + rel);
    });
    const n = ctx.createBufferSource(); n.buffer = air; n.loop = true;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f * 2; bp.Q.value = 1.4;
    const ng = ctx.createGain(); ng.gain.value = 0.12;
    n.connect(bp).connect(ng).connect(lp); n.start(t, Math.random()); n.stop(end + rel);
  }

  // glass: a pure tone with the bright, slightly out-of-tune overtones of a struck glass
  function glass(m, t, vel = 1) {
    const f = midi(m), out = ctx.createGain(); out.gain.value = 0.022 * vel;
    out.connect(verb); out.connect(bus);
    [[1, 1, 4], [2.76, 0.35, 1.6], [5.4, 0.12, 0.7]].forEach(([r, a, len]) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'sine'; o.frequency.value = f * r;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(a, t + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, t + len);
      o.connect(g).connect(out); o.start(t); o.stop(t + len + 0.05);
    });
  }

  // the melody walks the scale in small steps, so it sounds like a phrase rather than random notes
  function step(scale) {
    let i = scale.indexOf(lastNote);
    if (i < 0) i = Math.floor(Math.random() * scale.length);
    i = Math.max(0, Math.min(scale.length - 1, i + [-2, -1, 1, 1, 2, 2][Math.floor(Math.random() * 6)])); // leans upward
    return (lastNote = scale[i]);
  }
  // a flute phrase: a few long, joined notes, each a whole number of beats, so it moves with the piano
  function phrase(c, t, n = 2 + Math.floor(Math.random() * 2)) {
    for (let k = 0; k < n; k++) {
      const dur = STEP * [3, 4, 4, 6][Math.floor(Math.random() * 4)];
      flute(step(c.scale), t, dur, 0.75 + Math.random() * 0.25);
      t += dur;
    }
    if (Math.random() < 0.3) glass(lastNote + 12, t, 0.55);   // a little sparkle to end on
    return t;                                                  // when the phrase ends
  }

  function update() {
    if (!on) return;
    const now = ctx.currentTime, c = current();

    if (c !== chapter) {                                       // a new chapter: glide the pad; the piano follows at the next bar
      chapter = c;
      const g = pad(c.chord);
      for (const p of pads.values()) p.gain.setTargetAtTime(p === g ? 1 : 0, now, 1.1);
      nextPhrase = Math.max(nextPhrase, now + 3 + Math.random() * 2);
    }

    // follow the flower: brighter when open, darker as a bud; each chapter shades it
    const b = lily.state.bloom ?? 0.5;
    padFilter.frequency.setTargetAtTime((560 + b * 1400) * c.bright, now, 0.9);

    // the piano: one steady pulse. Patterns change only at the start of a bar, so it never stumbles.
    if (nextStep < now) { nextStep = now + 0.1; stepN = 0; } // (re)start cleanly after a pause
    while (nextStep < now + 0.3) {
      const inBar = stepN % 8, bar = Math.floor(stepN / 8);
      if (inBar === 0) playing = chapter;
      const p = playing, notes = p.piano[bar % 2];
      const breathe = bar % 4 === 3 && inBar >= 5;             // every fourth bar ends early: room to breathe
      if (notes[inBar] != null && !breathe && !(p.half && inBar % 2)) {
        const accent = inBar === 0 ? 0.52 : inBar === 4 ? 0.42 : 0.32;
        const t = nextStep + (Math.random() - 0.5) * 0.012;    // a touch of human timing
        piano(notes[inBar], t, accent + Math.random() * 0.05, 0.55);
      }
      if (Math.random() < p.glass * STEP) {                    // chimes land on the beat too
        const hi = p.scale.slice(-3);
        glass(hi[Math.floor(Math.random() * hi.length)] + 12, nextStep, 0.5 + Math.random() * 0.3);
      }
      if (now >= nextPhrase && inBar === 0) {                  // flute phrases begin on a downbeat
        const end = phrase(p, nextStep);
        nextPhrase = end + p.gap[0] + Math.random() * (p.gap[1] - p.gap[0]);
      }
      nextStep += STEP; stepN++;
    }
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
      master.gain.setTargetAtTime(VOLUME, ctx.currentTime, 0.9); // fade in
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
}

// Using your own track: put e.g. public/audio/ambient.mp3 in the project, then in set() replace the
// AudioContext parts with an <audio loop src="/audio/ambient.mp3"> element and call .play() / .pause().
