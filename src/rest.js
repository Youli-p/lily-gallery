// Resting places in the story: the stretches where a stage is complete (its words sharp, its picture finished).
// 1. One swipe or spin of the wheel carries you to the next stage at most, however hard it is; the next one goes on.
// 2. If you stop between two stages, the page glides on to finish the move (or back, if you had barely left).
// Inside a stage, and from Digital Art onward, scrolling is free. Any input takes over from a glide at once.
const REST = {
  leave: 0.12,        // how far into the way to the next stage counts as setting off (a share of it)
  still: 180,         // ms without input before it glides (keys and touch: `stillNative`)
  stillNative: 320,
  held: 850,          // ms a stage holds against the rest of the same swipe
  ahead: 0.9,         // how far the page may run ahead of what is on screen, in screens (keeps hard swipes calm)
};

// places: () => [[from, to], …] in page px, in order; the last one runs to the end of the page
export function createRests(places) {
  let lenis = null, lastInput = 0, lastMoved = 0, dir = 1, touching = false, native = false, gliding = false;
  let gate = null, size = 0; // gate: { y, dir, at }, the stage holding the current swipe; size: how strong the swipe is (smoothed)

  // every wheel event passes here first (lenis's `virtualScroll`): it can shorten the step
  function wheel(data) {
    const e = data.event;
    if (!lenis || !e.type.includes('wheel') || e.ctrlKey || lenis.isStopped || !data.deltaY) return true;
    const now = performance.now(), gap = now - lastInput, abs = Math.abs(data.deltaY), way = Math.sign(data.deltaY);
    const fresh = gap > 200 || way !== dir || (abs > size * 1.7 + 6 && gate && now - gate.at > 250); // a new push, not the tail of the last
    size = fresh ? abs : size * 0.8 + abs * 0.2;
    lastInput = now; dir = way; native = false; gliding = false;
    if (gate && (fresh || now - gate.at > REST.held)) gate = null;
    const at = lenis.targetScroll, list = places();
    if (Math.max(at, lenis.animatedScroll) > list[list.length - 1][0] + 2) { gate = null; return true; } // past the story
    const far = innerHeight * REST.ahead;
    let to = way > 0 ? Math.min(at + data.deltaY, Math.max(at, lenis.animatedScroll + far)) : Math.max(at + data.deltaY, Math.min(at, lenis.animatedScroll - far));
    if (gate) to = gate.y;
    else for (const [from, end] of way > 0 ? list : [...list].reverse()) {
      const y = way > 0 ? from : end;
      if (way > 0 ? at < y - 2 && to >= y : at > y + 2 && to <= y) { to = y; gate = { y, dir: way, at: now }; break; }
    }
    data.deltaY = to - at || 0.001 * way; // (never 0: the page would scroll by itself)
    return true;
  }

  function settle() {
    if (!lenis || gliding || touching || lenis.isStopped) return;
    const now = performance.now();
    if (now - lastInput < REST.still || now - lastMoved < (native ? REST.stillNative : 60)) return;
    const y = lenis.animatedScroll, list = places();
    const next = list.findIndex(([from]) => from > y + 2);
    if (next < 1 || y <= list[next - 1][1] + 2) return; // in a stage, or past the story
    const a = list[next - 1][1], b = list[next][0], t = (y - a) / (b - a);
    const on = dir > 0 ? t > REST.leave : t > 1 - REST.leave, to = on ? b : a;
    gliding = true; gate = null;
    const far = Math.abs(to - y) / innerHeight;
    lenis.scrollTo(to, { duration: Math.min(3, 0.9 + far * 0.95), easing: (x) => 0.5 - Math.cos(Math.PI * x) / 2, onComplete: () => { gliding = false; } });
  }

  // lenis: once it exists
  wheel.start = (l) => {
    lenis = l;
    let last = l.animatedScroll;
    l.on('scroll', () => {
      const d = l.animatedScroll - last; last = l.animatedScroll;
      if (gliding) return;
      if (Math.abs(d) > 0.8) lastMoved = performance.now();
      if (l.isScrolling === 'native' && d) { native = true; dir = Math.sign(d); }
    });
    const hand = (down) => () => { touching = down; gliding = false; lastInput = performance.now(); };
    addEventListener('touchstart', hand(true), { passive: true });
    for (const n of ['touchend', 'touchcancel']) addEventListener(n, (e) => { if (!e.touches.length) hand(false)(); }, { passive: true });
    addEventListener('keydown', () => { gliding = false; lastInput = performance.now(); });
    setInterval(settle, 60);
  };
  return wheel;
}
