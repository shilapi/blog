// One capped clock lets the browser composite snow and models together.
type Draw = (seconds: number) => void;
const active = new Set<Draw>();
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const compact = matchMedia("(max-width: 700px), (pointer: coarse)");
let timer = 0;
let last = 0;

function tick() {
  const now = performance.now();
  const dt = Math.min(0.12, (now - last) / 1000);
  last = now;
  for (const draw of active) draw(dt);
  timer = window.setTimeout(tick, 1000 / (compact.matches ? 15 : 20));
}

function sync() {
  clearTimeout(timer);
  timer = 0;
  if (document.hidden || !active.size) return;
  last = performance.now();
  if (reduced.matches) {
    for (const draw of active) draw(0);
  } else tick();
}

export function setAnimation(draw: Draw, enabled: boolean) {
  if (enabled) {
    active.add(draw);
    if (timer) draw(0);
    else sync();
  } else {
    active.delete(draw);
    if (!active.size) sync();
  }
}

reduced.addEventListener("change", sync);
document.addEventListener("visibilitychange", sync);
