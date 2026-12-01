export interface ChartPoint {
  x: number;
  y: number;
}

const fmt = (value: number): string => value.toFixed(2);

/**
 * SVG path through `points` using a monotone cubic spline (Fritsch-Carlson). Unlike a plain Catmull-Rom
 * curve it never overshoots between points, so a rising series never dips and a plateau stays flat.
 * Points must be sorted by `x` ascending.
 */
export function buildSmoothPath(points: readonly ChartPoint[]): string {
  const n = points.length;
  if (n === 0) return '';
  if (n === 1) return `M${fmt(points[0].x)},${fmt(points[0].y)}`;

  const dx: number[] = [];
  const slope: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    const width = points[i + 1].x - points[i].x || Number.EPSILON;
    dx.push(width);
    slope.push((points[i + 1].y - points[i].y) / width);
  }

  const tangent: number[] = new Array<number>(n);
  tangent[0] = slope[0];
  tangent[n - 1] = slope[n - 2];
  for (let i = 1; i < n - 1; i++) {
    tangent[i] = slope[i - 1] * slope[i] <= 0 ? 0 : (slope[i - 1] + slope[i]) / 2;
  }

  // Clamp tangents so each segment stays monotone.
  for (let i = 0; i < n - 1; i++) {
    if (slope[i] === 0) {
      tangent[i] = 0;
      tangent[i + 1] = 0;
      continue;
    }
    const a = tangent[i] / slope[i];
    const b = tangent[i + 1] / slope[i];
    const magnitude = a * a + b * b;
    if (magnitude > 9) {
      const scale = 3 / Math.sqrt(magnitude);
      tangent[i] = scale * a * slope[i];
      tangent[i + 1] = scale * b * slope[i];
    }
  }

  let path = `M${fmt(points[0].x)},${fmt(points[0].y)}`;
  for (let i = 0; i < n - 1; i++) {
    const third = dx[i] / 3;
    const from = points[i];
    const to = points[i + 1];
    path +=
      `C${fmt(from.x + third)},${fmt(from.y + tangent[i] * third)}` +
      ` ${fmt(to.x - third)},${fmt(to.y - tangent[i + 1] * third)}` +
      ` ${fmt(to.x)},${fmt(to.y)}`;
  }
  return path;
}

/** Closes a line path down to `baselineY` so it can be filled as an area. */
export function buildAreaPath(linePath: string, points: readonly ChartPoint[], baselineY: number): string {
  if (points.length === 0) return '';
  const first = points[0];
  const last = points[points.length - 1];
  return `${linePath}L${fmt(last.x)},${fmt(baselineY)}L${fmt(first.x)},${fmt(baselineY)}Z`;
}

/** Straight-line length of the polyline through `points`. A close upper bound for a smooth curve's dash length. */
export function polylineLength(points: readonly ChartPoint[]): number {
  let length = 0;
  for (let i = 1; i < points.length; i++) {
    length += Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
  }
  return length;
}
