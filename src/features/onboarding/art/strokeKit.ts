/**
 * The pen behind the onboarding plates. It turns shapes into SVG path text and reports how long each line is, so a
 * plate can be drawn on stroke by stroke. Every line is built from short straight pieces, each nudged sideways by
 * a hair, which is what makes it read as engraved by hand. The nudges come from a seeded generator, so a plate
 * looks the same on every launch and in every test.
 */

export type Point = readonly [number, number];

export interface Stroke {
  /** SVG path data: one or more subpaths made only of M and L commands, to a tenth of a unit. */
  readonly d: string;
  /** The length of the lines in `d`. A jump between subpaths adds nothing. It is the dash length when drawing on. */
  readonly length: number;
}

/** The straight pieces a line is cut into, in drawing units. Shorter looks smoother; longer looks rougher. */
const PIECE = 7;

/** A few lines, a good spread, and the same sequence for the same seed (mulberry32). */
function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const tenth = (value: number) => Math.round(value * 10) / 10;

/** Path text for the points, measured on the rounded numbers so the length matches what is drawn. */
function strokeThrough(points: readonly Point[]): Stroke {
  const rounded = points.map(([x, y]): Point => [tenth(x), tenth(y)]);
  let length = 0;
  for (let index = 1; index < rounded.length; index++) {
    length += Math.hypot(rounded[index][0] - rounded[index - 1][0], rounded[index][1] - rounded[index - 1][1]);
  }
  const d = rounded.map(([x, y], index) => `${index === 0 ? 'M' : 'L'}${x} ${y}`).join(' ');
  return { d, length };
}

/** Several strokes as one path. Drawn on together, they appear one after the other along the path. */
export function joinStrokes(...strokes: readonly Stroke[]): Stroke {
  return {
    d: strokes.map((stroke) => stroke.d).join(' '),
    length: strokes.reduce((sum, stroke) => sum + stroke.length, 0),
  };
}

/**
 * A pen with its own seed. `wobble` is how far, in drawing units, a line may wander from true. Corners and the
 * ends of lines are always exact, so shapes still meet and close.
 */
export function createPen(seed: number, wobble = 0.35) {
  const random = seededRandom(seed);
  const nudge = (scale = 1) => (random() * 2 - 1) * wobble * scale;

  /** The points along one straight edge after `from`, ending exactly on `to`. */
  function edge(from: Point, to: Point): Point[] {
    const dx = to[0] - from[0];
    const dy = to[1] - from[1];
    const length = Math.hypot(dx, dy);
    if (length === 0) return [to];
    const pieces = Math.max(1, Math.round(length / PIECE));
    const sideways: Point = [-dy / length, dx / length];
    const points: Point[] = [];
    for (let piece = 1; piece < pieces; piece++) {
      const along = piece / pieces;
      const off = nudge();
      points.push([from[0] + dx * along + sideways[0] * off, from[1] + dy * along + sideways[1] * off]);
    }
    points.push(to);
    return points;
  }

  function through(vertices: readonly Point[], closed: boolean): Stroke {
    const points: Point[] = [vertices[0]];
    const edges = closed ? vertices.length : vertices.length - 1;
    for (let index = 0; index < edges; index++) {
      points.push(...edge(vertices[index], vertices[(index + 1) % vertices.length]));
    }
    return strokeThrough(points);
  }

  function ellipse(cx: number, cy: number, rx: number, ry: number): Stroke {
    const circumference = Math.PI * (3 * (rx + ry) - Math.sqrt((3 * rx + ry) * (rx + 3 * ry)));
    const steps = Math.min(60, Math.max(14, Math.round(circumference / 4.5)));
    const start: Point = [cx, cy - ry];
    const points: Point[] = [start];
    for (let step = 1; step < steps; step++) {
      const angle = -Math.PI / 2 + (Math.PI * 2 * step) / steps;
      points.push([cx + Math.cos(angle) * (rx + nudge(0.8)), cy + Math.sin(angle) * (ry + nudge(0.8))]);
    }
    points.push(start);
    return strokeThrough(points);
  }

  function curve(from: Point, control1: Point, control2: Point, to: Point): Stroke {
    const guide =
      Math.hypot(control1[0] - from[0], control1[1] - from[1]) +
      Math.hypot(control2[0] - control1[0], control2[1] - control1[1]) +
      Math.hypot(to[0] - control2[0], to[1] - control2[1]);
    const steps = Math.min(40, Math.max(6, Math.ceil(guide / 5)));
    const points: Point[] = [from];
    for (let step = 1; step < steps; step++) {
      const t = step / steps;
      const u = 1 - t;
      const weights = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t];
      const x = weights[0] * from[0] + weights[1] * control1[0] + weights[2] * control2[0] + weights[3] * to[0];
      const y = weights[0] * from[1] + weights[1] * control1[1] + weights[2] * control2[1] + weights[3] * to[1];
      points.push([x + nudge(0.7), y + nudge(0.7)]);
    }
    points.push(to);
    return strokeThrough(points);
  }

  return {
    line: (x1: number, y1: number, x2: number, y2: number): Stroke =>
      through(
        [
          [x1, y1],
          [x2, y2],
        ],
        false
      ),
    /** Straight edges between the corners, joined back to the first when `closed`. */
    poly: (corners: readonly Point[], closed = false): Stroke => through(corners, closed),
    rect: (x: number, y: number, width: number, height: number): Stroke =>
      through(
        [
          [x, y],
          [x + width, y],
          [x + width, y + height],
          [x, y + height],
        ],
        true
      ),
    circle: (cx: number, cy: number, r: number): Stroke => ellipse(cx, cy, r, r),
    ellipse,
    /** A cubic curve from `from` to `to`, bent toward the two control points. */
    curve,
  };
}

export type Pen = ReturnType<typeof createPen>;
