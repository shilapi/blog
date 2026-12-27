import { setAnimation } from "./animation";

// All motion takes place in the opacity mask. The underlying type never moves.
const cellWidth = 4;
const cellHeight = 6;
const gold = "#ffdaa1",
  ice = "#f8fcff";
function glyphTile(context: CanvasRenderingContext2D, tone?: string) {
  const tile = document.createElement("canvas");
  tile.width = cellWidth * 40 * 2;
  tile.height = cellHeight * 24 * 2;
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

export function startSnow(layer: HTMLElement) {
  const home = document.body.classList.contains("landing");
  const main = document.querySelector("main")!;
  let left = 0,
    right = 0,
    span = 0;
  const contexts = Array.from(layer.querySelectorAll("canvas"), (canvas) =>
    canvas.getContext("2d")!,
  );
  // A few small masks reveal the same stationary grid in article whitespace.
  // Keep the two gutter buffers small and avoid measuring text on scroll.
  const article = main.querySelector(".post-detail");
  const accents: CanvasRenderingContext2D[] = [];
  const ctx = contexts[0];
  const colors = [glyphTile(ctx, gold), glyphTile(ctx, ice)];
  const bank = glyphTile(ctx);
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let cols = 0,
    width = 0,
    height = 0,
    depth = new Float32Array(),
    limit = new Float32Array();
  let elapsed = 0;
  let bankPath: Path2D | undefined;
  function spawn(tone: number, scattered = false, interior = false) {
    const r = 4 + Math.random() ** 1.4 * (width < 700 ? 1.5 : 3);
    // Sample only the two visible gutters on reading and archive pages.
    const offset = Math.random() * span;
    return {
      tone,
      interior,
      x: interior
        ? left + Math.random() * (right - left)
        : home || offset < left
          ? offset
          : right + offset - left,
      y: scattered ? Math.random() * height : -r * 1.5,
      phase: Math.random() * Math.PI * 2,
      r,
      speed: 19 + r * 4.4,
      brightness: 0.58 + Math.random() * 0.42,
    };
  }
  let flakes: ReturnType<typeof spawn>[] = [];

  function drawAccent(
    context: CanvasRenderingContext2D,
    flake: ReturnType<typeof spawn>,
  ) {
    const { x, y, r, tone } = flake;
    const dx = Math.floor(x) - 8,
      dy = Math.floor(y) - 8;
    context.canvas.style.transform = `translate(${dx}px,${dy}px)`;
    context.setTransform(1, 0, 0, 1, -dx, -dy);
    context.clearRect(dx, dy, 16, 16);
    context.beginPath();
    context.arc(x, y, r, 0, Math.PI * 2);
    context.globalAlpha = 0.48 * flake.brightness;
    context.fillStyle = colors[tone];
    context.fill();
  }

  // Deposit a soft mound on adjacent columns, up to a rolling snow line.
  function settle(x: number, r: number) {
    const spread = 23 + r * 5;
    for (
      let i = Math.max(0, Math.floor((x - spread) / cellWidth));
      i < Math.min(cols, (x + spread) / cellWidth);
      i++
    ) {
      if (depth[i] >= limit[i]) continue;
      bankPath = undefined;
      const distance = (i * cellWidth - x) / spread;
      depth[i] = Math.min(
        limit[i],
        depth[i] + r * 0.85 * Math.max(0, 1 - distance * distance) ** 2,
      );
    }
  }
  // Batch the circular masks by color and opacity instead of filling each flake.
  const levels = 8;
  const batches = Array.from(
    { length: levels * 2 * contexts.length },
    () => [] as typeof flakes,
  );
  function draw(dt: number) {
    elapsed += dt;
    for (const context of contexts) context.clearRect(0, 0, width, height);
    const wind = 2 * Math.sin(elapsed * 0.35);
    let accent = 0;
    for (const flake of flakes) {
      const { phase, r } = flake;
      flake.x += dt * (5 * Math.sin(elapsed * 0.61 + phase) + wind);
      flake.y += dt * flake.speed;
      const { x, y } = flake;
      const col = Math.min(cols - 1, Math.max(0, Math.floor(x / cellWidth)));
      const landed = y + r >= height - depth[col];
      if (dt > 0 && (landed || x < -r || x > width + r)) {
        if (landed && !flake.interior) settle(x, r);
        Object.assign(flake, spawn(flake.tone, false, flake.interior));
      }
      if (flake.interior) {
        drawAccent(accents[accent++], flake);
        continue;
      }
      // Fade toward the column. Only the rim of a flake can cross its edge.
      const distance = Math.max(left - flake.x, flake.x - right);
      if (!home && distance <= 0) continue;
      const alpha =
        (flake.brightness + flake.tone * 0.1) *
        (home ? 1 : Math.min(1, distance / 26));
      const level = Math.min(levels, Math.round(alpha * levels));
      const side = !home && flake.x >= right ? 1 : 0;
      if (level)
        batches[(side * 2 + flake.tone) * levels + level - 1].push(flake);
    }
    for (let i = 0; i < batches.length; i++) {
      const batch = batches[i];
      if (!batch.length) continue;
      const ctx = contexts[Math.floor(i / (levels * 2))];
      ctx.beginPath();
      for (const { x, y, r } of batch) {
        ctx.moveTo(x + r, y);
        ctx.arc(x, y, r, 0, Math.PI * 2);
      }
      ctx.globalAlpha = ((i % levels) + 1) / levels;
      ctx.fillStyle = colors[Math.floor(i / levels) % 2];
      ctx.fill();
      batch.length = 0;
    }
    if (!bankPath) {
      bankPath = new Path2D();
      bankPath.moveTo(0, height);
      for (let i = 0; i < cols; i++)
        bankPath.lineTo(i * cellWidth, height - depth[i]);
      bankPath.lineTo(width, height);
      bankPath.closePath();
    }
    for (const context of contexts) {
      context.globalAlpha = 0.47;
      context.fillStyle = bank;
      context.fill(bankPath);
    }
  }
  const observer = new ResizeObserver(() => {
    const w = layer.clientWidth,
      h = layer.clientHeight;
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
    // Keep the glyph grid in viewport coordinates without allocating a
    // transparent full-screen buffer underneath the reading column.
    const density = Math.min(
      1.25,
      devicePixelRatio,
      Math.sqrt(1300000 / (span * h)),
    );
    contexts.forEach((context, i) => {
      const canvas = context.canvas;
      const strip = home ? w : Math.ceil((i === 0 ? left : w - right) + 8);
      canvas.style.width = strip + "px";
      canvas.width = Math.round(strip * density);
      canvas.height = Math.round(h * density);
      context.setTransform(canvas.width / strip, 0, 0, canvas.height / h, 0, 0);
      if (i === 1) context.translate(strip - w, 0);
    });
    bankPath = undefined;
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
    if (article) {
      const count = 2 * Math.min(12, Math.ceil(((right - left) * h) / 58000));
      while (accents.length > count) accents.pop()!.canvas.remove();
      for (let i = 0; i < count; i++) {
        if (!accents[i]) {
          const mask = document.createElement("canvas");
          mask.width = mask.height = 16;
          mask.style.position = "absolute";
          layer.append(mask);
          accents.push(mask.getContext("2d")!);
        }
        flakes.push(spawn(i % 2, true, true));
      }
    }
    setAnimation(draw, true);
  });
  observer.observe(layer);
  if (!home) observer.observe(main);
}
