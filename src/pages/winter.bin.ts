// Build the model once. Each vertex has XYZ (signed millimetres),
// RGB material or packed normal, and a group ID. No runtime model parser or textures.
type Point = [number, number, number];
export function GET() {
  const data: number[] = [];
  let group = 0;
  function vertex(color: number, point: Point) {
    for (const value of point) {
      const n = Math.round(value * 1000);
      data.push(n & 255, (n >> 8) & 255);
    }
    data.push(color >> 16, (color >> 8) & 255, color & 255, group);
  }
  function triangle(color: number, ...points: [Point, Point, Point]) {
    for (const point of points) vertex(color, point);
  }
  function quad(color: number, a: Point, b: Point, c: Point, d: Point) {
    triangle(color, a, b, c);
    triangle(color, a, c, d);
  }
  function join(a: Point[], b: Point[], color: number) {
    a.forEach((v, i) => {
      const j = (i + 1) % a.length;
      quad(color, v, a[j], b[j], b[i]);
    });
  }
  function box(
    color: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
  ) {
    const face = (z: number): Point[] => [
      [x - w / 2, y - h / 2, z],
      [x + w / 2, y - h / 2, z],
      [x + w / 2, y + h / 2, z],
      [x - w / 2, y + h / 2, z],
    ];
    const a = face(z + d / 2),
      b = face(z - d / 2);
    join(a, b, color);
    quad(color, a[0], a[1], a[2], a[3]);
    quad(color, b[0], b[1], b[2], b[3]);
  }
  group = 3;
  // Macintosh, inset screen and keyboard
  const ivory = 0xffedce,
    ink = 0x182037;
  box(0xb6afae, -1.46, -1.05, 0.24, 1.17, 0.24, 1.04);
  box(ivory, -1.46, -0.12, 0.24, 1.34, 1.68, 1.13);
  box(0xa19488, -1.46, 0.06, 0.817, 1.14, 1, 0.06);
  box(ink, -1.46, 0.06, 0.854, 1.02, 0.84, 0.025);
  box(0x153c48, -1.46, 0.06, 0.872, 0.94, 0.76, 0.02);
  for (const x of [-1.62, -1.31])
    box(0x83ffda, x, 0.17, 0.89, 0.06, 0.17, 0.02);
  box(0x83ffda, -1.46, -0.107, 0.89, 0.28, 0.047, 0.02);
  for (const x of [-1.625, -1.295])
    box(0x83ffda, x, -0.061, 0.89, 0.053, 0.055, 0.02);
  box(ink, -1.2, -0.668, 0.81, 0.53, 0.049, 0.02);
  [0x69c270, 0xffce59, 0xff843e, 0xf8567a, 0x9584ea, 0x5bc9ff].forEach((c, i) =>
    box(c, -1.94, -0.628 - i * 0.024, 0.819, 0.121, 0.024, 0.018),
  );
  box(0xb5afae, -1.32, -1.09, 1.36, 1.32, 0.12, 0.49);
  for (let i = 0; i < 10; i++)
    for (let j = 0; j < 3; j++)
      box(ivory, -1.895 + i * 0.127, -1, 1.2 + j * 0.14, 0.106, 0.068, 0.103);
  group = 1;
  const flag = (i: number, j: number): Point => [
    0.97 + i * 0.19,
    2.29 - j * 0.17,
    -1.1,
  ];
  [0x61d9ff, 0xffadbf, 0xffffff, 0xffadbf, 0x61d9ff].forEach((c, j) => {
    for (let i = 0; i < 8; i++)
      quad(c, flag(i, j), flag(i + 1, j), flag(i + 1, j + 1), flag(i, j + 1));
  });
  // On the plush the RGB bytes carry smooth normals instead of a flat color.
  // A section describes a centre and two radii perpendicular to its axis.
  type Section = [number, number, number, number, number];
  function loft(axis: "x" | "y" | "z", sections: Section[], sides = 8) {
    const rings = sections.map(([x, y, z, a, b]) =>
      Array.from({ length: sides }, (_, i): Point => {
        const angle = (i * 2 * Math.PI) / sides;
        const u = a * Math.cos(angle),
          v = b * Math.sin(angle);
        if (axis === "x") return [x, y + u, z + v];
        if (axis === "y") return [x + u, y, z + v];
        return [x + u, y + v, z];
      }),
    );
    const direction = (a: Point, b: Point) => a.map((value, i) => value - b[i]);
    const normals = new Map<Point, number>();
    rings.forEach((ring, j) =>
      ring.forEach((p, i) => {
        const [x, y, z] = direction(
          ring[(i + 1) % sides],
          ring[(i + sides - 1) % sides],
        );
        const [u, v, w] = direction(
          rings[Math.min(j + 1, rings.length - 1)][i],
          rings[Math.max(0, j - 1)][i],
        );
        const normal = [y * w - z * v, z * u - x * w, x * v - y * u];
        const [cx, cy, cz] = sections[j];
        const radial = direction(p, [cx, cy, cz]);
        const sign =
          normal.reduce((sum, n, k) => sum + n * radial[k], 0) < 0 ? -1 : 1;
        const scale = (sign * 127) / Math.hypot(...normal);
        normals.set(
          p,
          normal.reduce(
            (rgb, n) => (rgb << 8) + Math.round(128 + n * scale),
            0,
          ),
        );
      }),
    );
    function face(a: Point, b: Point, c: Point) {
      for (const p of [a, b, c]) vertex(normals.get(p)!, p);
    }
    rings.slice(1).forEach((ring, j) =>
      ring.forEach((p, i) => {
        const next = (i + 1) % sides;
        face(rings[j][i], rings[j][next], p);
        face(p, rings[j][next], ring[next]);
      }),
    );
    for (const ring of [rings[0], rings[rings.length - 1]]) {
      for (let i = 2; i < sides; i++) face(ring[0], ring[i - 1], ring[i]);
    }
  }
  group = 2;
  // Broad flattened snout, full belly and a long, gently rising tail.
  loft(
    "x",
    [
      [-1.2, 0.044, 0, 0.065, 0.15],
      [-1.165, 0.044, 0, 0.16, 0.32],
      [-1.09, 0.041, 0, 0.247, 0.48],
      [-0.97, 0.023, 0, 0.349, 0.57],
      [-0.77, 0.004, 0, 0.437, 0.63],
      [-0.48, -0.008, 0, 0.509, 0.662],
      [-0.13, -0.008, 0, 0.562, 0.678],
      [0.22, 0, 0, 0.591, 0.647],
      [0.5, 0.025, 0, 0.566, 0.601],
      [0.78, 0.027, 0, 0.478, 0.5],
      [1.1, 0.045, 0, 0.35, 0.394],
      [1.43, 0.074, 0, 0.278, 0.291],
      [1.72, 0.123, 0, 0.198, 0.216],
      [1.99, 0.18, 0, 0.14, 0.147],
      [2.17, 0.211, 0, 0.082, 0.089],
    ],
    16,
  );
  group = 4;
  loft("y", [
    [0.52, 0.46, 0, 0.327, 0.151],
    [0.56, 0.667, 0, 0.241, 0.108],
    [0.626, 0.923, 0, 0.158, 0.078],
    [0.721, 1.128, 0, 0.113, 0.062],
    [0.816, 1.259, 0, 0.082, 0.049],
    [0.854, 1.284, 0, 0.021, 0.021],
  ]);
  loft("y", [
    [1.51, 0.28, 0, 0.13, 0.07],
    [1.55, 0.38, 0, 0.074, 0.047],
    [1.595, 0.502, 0, 0.026, 0.017],
  ]);
  for (const s of [-1, 1]) {
    loft("z", [
      [0.293, -0.268, 0.421 * s, 0.28, 0.136],
      [0.364, -0.338, 0.659 * s, 0.27, 0.12],
      [0.464, -0.459, 0.88 * s, 0.237, 0.099],
      [0.627, -0.546, 1.092 * s, 0.188, 0.08],
      [0.779, -0.577, 1.239 * s, 0.135, 0.072],
      [0.883, -0.566, 1.317 * s, 0.057, 0.045],
      [0.907, -0.554, 1.33 * s, 0.019, 0.022],
    ]);
  }
  loft("y", [
    [2.411, -0.238, 0, 0.036, 0.024],
    [2.36, -0.213, 0, 0.104, 0.061],
    [2.198, -0.09, 0, 0.179, 0.091],
    [2.115, 0.117, 0, 0.161, 0.136],
    [2.11, 0.291, 0, 0.149, 0.134],
    [2.227, 0.547, 0, 0.149, 0.105],
    [2.375, 0.81, 0, 0.116, 0.083],
    [2.492, 0.991, 0, 0.071, 0.05],
    [2.51, 1.009, 0, 0.025, 0.018],
  ]);
  return new Response(new Uint8Array(data), {
    headers: { "Content-Type": "application/octet-stream" },
  });
}
