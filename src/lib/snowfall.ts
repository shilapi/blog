// All motion takes place in the opacity mask. The underlying type never moves.
const cellWidth = 4;
const cellHeight = 6;
const gold = "#ffdaa1",
  ice = "#f8fcff";
function glyphTile(context: CanvasRenderingContext2D, tone?: string) {
  const tile = document.createElement("canvas");
  tile.width = cellWidth * 80 * 2;
  tile.height = cellHeight * 48 * 2;
  const ctx = tile.getContext("2d")!;
  ctx.scale(2, 2);
  ctx.font = "bold 6px monospace";
  const chars = ".:;-=+ox%#@/+=:";
  let seed = 237;
  for (let y = 0; y < tile.height / 2; y += cellHeight) {
    for (let x = 0; x < tile.width / 2; x += cellWidth) {
      seed = (seed * 16807) % 2147483647;
      ctx.fillStyle =
        tone ?? ((x / cellWidth + y / cellHeight) % 2 ? gold : ice);
      ctx.fillText(chars[seed % chars.length], x, y + 5);
    }
  }
  const pattern = context.createPattern(tile, "repeat")!;
  pattern.setTransform(new DOMMatrix().scale(0.5));
  return pattern;
}

export function startSnow(canvas: HTMLCanvasElement) {
  const home = document.body.classList.contains("landing");
  const main = document.querySelector("main")!;
  let left = 0,
    right = 0,
    span = 0;
  const ctx = canvas.getContext("2d", { alpha: true })!;
  const colors = [glyphTile(ctx, gold), glyphTile(ctx, ice)];
  const bank = glyphTile(ctx);
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let cols = 0,
    width = 0,
    height = 0,
    depth = new Float32Array(),
    limit = new Float32Array();
  let elapsed = 0;
  function spawn(tone: number, scattered = false) {
    const r = 4 + Math.random() ** 1.4 * (width < 700 ? 1.5 : 3);
    // Sample only the two visible gutters on reading and archive pages.
    const offset = Math.random() * span;
    return {
      tone,
      x: home || offset < left ? offset : right + offset - left,
      y: scattered ? Math.random() * height : -r * 1.5,
      phase: Math.random() * Math.PI * 2,
      r,
      speed: 19 + r * 4.4,
      brightness: 0.58 + Math.random() * 0.42,
    };
  }
  let flakes: ReturnType<typeof spawn>[] = [];

  // Deposit a soft mound on adjacent columns, up to a rolling snow line.
  function settle(x: number, r: number) {
    const spread = 23 + r * 5;
    for (
      let i = Math.max(0, Math.floor((x - spread) / cellWidth));
      i < Math.min(cols, (x + spread) / cellWidth);
      i++
    ) {
      const distance = (i * cellWidth - x) / spread;
      depth[i] = Math.min(
        limit[i],
        depth[i] + r * 0.85 * Math.max(0, 1 - distance * distance) ** 2,
      );
    }
  }
  function draw(dt: number) {
    elapsed += dt;
    ctx.clearRect(0, 0, width, height);
    for (const flake of flakes) {
      const { phase, r } = flake;
      flake.x +=
        dt *
        (5 * Math.sin(elapsed * 0.61 + phase) + 2 * Math.sin(elapsed * 0.35));
      flake.y += dt * flake.speed;
      const { x, y } = flake;
      const col = Math.min(cols - 1, Math.max(0, Math.floor(x / cellWidth)));
      const landed = y + r >= height - depth[col];
      if (dt > 0 && (landed || x < -r || x > width + r)) {
        if (landed) settle(x, r);
        Object.assign(flake, spawn(flake.tone));
      }
      // Fade toward the column. Only the rim of a flake can cross its edge.
      const distance = Math.max(left - flake.x, flake.x - right);
      if (!home && distance <= 0) continue;
      // A circle only reveals ink from the fixed grid, with no solid underlay.
      ctx.beginPath();
      ctx.arc(flake.x, flake.y, flake.r, 0, Math.PI * 2);
      ctx.globalAlpha =
        flake.tone === 1
          ? Math.min(1, flake.brightness + 0.1)
          : flake.brightness;
      if (!home) ctx.globalAlpha *= Math.min(1, distance / 26);
      ctx.fillStyle = colors[flake.tone];
      ctx.fill();
    }
    ctx.beginPath();
    ctx.moveTo(0, height);
    for (let i = 0; i < cols; i++) ctx.lineTo(i * cellWidth, height - depth[i]);
    ctx.lineTo(width, height);
    ctx.closePath();
    ctx.globalAlpha = 0.47;
    ctx.fillStyle = bank;
    ctx.fill();
  }
  let previous = 0,
    timer = 0;
  function tick() {
    const now = performance.now();
    draw(Math.min(0.12, (now - previous) / 1000));
    previous = now;
    timer = window.setTimeout(tick, 1000 / 20);
  }
  function sync() {
    clearTimeout(timer);
    if (!cols || document.hidden) return;
    if (reduced.matches) return draw(0);
    previous = performance.now();
    tick();
  }
  const observer = new ResizeObserver(() => {
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    if (!w || !h) return;
    const bounds = main.getBoundingClientRect();
    if (
      cols &&
      w === width &&
      h === height &&
      bounds.left === left &&
      bounds.right === right
    )
      return;
    left = bounds.left;
    right = bounds.right;
    span = home ? w : left + w - right;
    const oldDepth = depth;
    const oldLimit = limit;
    width = w;
    height = h;
    cols = Math.ceil(w / cellWidth) + 1;
    const density = Math.min(
      1.5,
      devicePixelRatio,
      Math.sqrt(1800000 / (w * h)),
    );
    canvas.width = Math.round(w * density);
    canvas.height = Math.round(h * density);
    ctx.setTransform(canvas.width / w, 0, 0, canvas.height / h, 0, 0);
    const cap = Math.min(64, h * 0.084);
    // Taper the bank to zero before the reading column, even in narrow gutters.
    const taper = Math.min(64, span / 3);
    limit = Float32Array.from({ length: cols }, (_, i) => {
      const x = i * cellWidth;
      const distance = Math.max(left - x, x - right);
      const scale = home
        ? 1
        : Math.min(1, Math.max(0, distance - cellWidth) / taper);
      return (
        cap *
        scale *
        (0.69 +
          0.15 * Math.sin(x * 0.016) +
          0.094 * Math.cos(x * 0.035) +
          0.041 * Math.sin(x * 0.099))
      );
    });
    depth = limit.map((max, i) => {
      const index = Math.floor((i * oldDepth.length) / cols);
      return (
        max *
        (oldLimit[index] > 0
          ? oldDepth[index] / oldLimit[index]
          : reduced.matches
            ? 0.95
            : 0.24)
      );
    });
    const pairs = Math.min(
      130,
      Math.max(home ? 0 : 12, Math.ceil((span * h) / 16600)),
    );
    flakes = Array.from({ length: pairs * 2 }, (_, i) => spawn(i % 2, true));
    sync();
  });
  observer.observe(canvas);
  if (!home) observer.observe(main);
  reduced.addEventListener("change", sync);
  document.addEventListener("visibilitychange", sync);
}
