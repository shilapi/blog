type Point = [number, number, number];

// Each vertex stores its position and whether it belongs to a fin.
export function sharkMesh() {
  const data: number[] = [];
  let fin = 0;
  function triangle(a: Point, b: Point, c: Point) {
    data.push(...a, fin, ...b, fin, ...c, fin);
  }
  // A section describes a centre and two radii perpendicular to its axis.
  type Section = [number, number, number, number, number];
  function loft(axis: "x" | "y" | "z", sections: Section[], sides = 6) {
    const rings = sections.map(([x, y, z, a, b], row) =>
      Array.from({ length: sides }, (_, i): Point => {
        // Stagger body rings by half a face for broad, interlocking triangles.
        const offset = axis === "x" && row % 2 ? 0.5 : 0;
        const angle = ((i + offset) * 2 * Math.PI) / sides;
        const u = a * Math.cos(angle),
          v = b * Math.sin(angle);
        if (axis === "x") return [x, y + u, z + v];
        if (axis === "y") return [x + u, y, z + v];
        return [x + u, y + v, z];
      }),
    );
    rings.slice(1).forEach((ring, j) => {
      const previous = rings[j];
      previous.forEach((a, i) => {
        const next = (i + 1) % sides;
        const b = previous[next],
          c = ring[next],
          d = ring[i];
        if (axis === "x" && j % 2 === 0) {
          triangle(a, b, d);
          triangle(b, c, d);
        } else {
          triangle(a, b, c);
          triangle(a, c, d);
        }
      });
    });
    for (const ring of [rings[0], rings[rings.length - 1]]) {
      for (let i = 2; i < sides; i++) triangle(ring[0], ring[i - 1], ring[i]);
    }
  }
  // Closely spaced rings round the snout; the torso keeps its broad facets.
  loft(
    "x",
    [
      [-1.225, 0.043, 0, 0.038, 0.07],
      [-1.191, 0.041, 0, 0.158, 0.264],
      [-1.108, 0.036, 0, 0.267, 0.413],
      [-0.966, 0.022, 0, 0.368, 0.541],
      [-0.76, 0.008, 0, 0.452, 0.614],
      [-0.49, -0.004, 0, 0.53, 0.665],
      [-0.13, -0.008, 0, 0.562, 0.678],
      [0.22, 0, 0, 0.591, 0.647],
      [0.78, 0.027, 0, 0.478, 0.5],
      [1.1, 0.045, 0, 0.35, 0.394],
      [1.72, 0.123, 0, 0.198, 0.216],
      [2.17, 0.211, 0, 0.082, 0.089],
    ],
    10,
  );
  fin = 1;
  loft("y", [
    [0.52, 0.46, 0, 0.327, 0.151],
    [0.56, 0.667, 0, 0.241, 0.108],
    [0.721, 1.128, 0, 0.113, 0.062],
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
      [0.883, -0.566, 1.317 * s, 0.057, 0.045],
      [0.907, -0.554, 1.33 * s, 0.019, 0.022],
    ]);
  }
  loft("y", [
    [2.411, -0.238, 0, 0.036, 0.024],
    [2.198, -0.09, 0, 0.179, 0.091],
    [2.115, 0.117, 0, 0.161, 0.136],
    [2.11, 0.291, 0, 0.149, 0.134],
    [2.227, 0.547, 0, 0.149, 0.105],
    [2.492, 0.991, 0, 0.071, 0.05],
    [2.51, 1.009, 0, 0.025, 0.018],
  ]);
  return new Float32Array(data);
}
