/**
 * The micro-dot mesh behind the vault shimmer: a tight grid of tiny round dots that fills the whole box edge to
 * edge and thins out only in a narrow band at the outer border. The dots are small and faint so whatever sits
 * under them stays crystal clear. Pure geometry, so the look can be tested without a renderer.
 */

/** Distance between dot centres, in dp. */
export const DOT_PITCH = 4;
/** Radius of a dot in the open middle of the box, in dp. */
export const DOT_RADIUS = 0.85;
/** The smallest a dot gets, at the very border. */
export const MIN_DOT_RADIUS = 0.75;
/** The strongest a dot is ever drawn. The colour laid through the dots can only lower it. */
export const MAX_DOT_OPACITY = 0.55;

/** How far in from the border the fade reaches, in dp. Past this the mesh is at full strength. */
export const FADE_DISTANCE = 12;
/** How much of its strength a dot at the very border keeps, so the mesh still reaches the edge. */
const BORDER_FADE = 0.25;
/** The three strengths dots are drawn at: the open middle, the band where it thins, and the border. */
const TIER_FADE = [0.85, 0.5] as const;
const TIER_OPACITY = [MAX_DOT_OPACITY, 0.4, 0.26] as const;

export interface Dot {
  x: number;
  y: number;
  /** Radius in dp, to two decimals. */
  radius: number;
  /** 1 in the open middle of the box, falling to a quarter at the border. */
  fade: number;
}

export interface DotTier {
  opacity: number;
  /** One compound SVG path that draws every dot of this strength. */
  d: string;
}

export interface DotField {
  tiers: readonly DotTier[];
  count: number;
}

function smoothstep(from: number, to: number, value: number): number {
  const t = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
}

/** 1 anywhere but the outer band of the box, then easing down to a quarter at the border. The box is a rectangle, not an oval. */
export function borderFade(x: number, y: number, width: number, height: number): number {
  if (width <= 0 || height <= 0) return 0;
  const toBorder = Math.min(x, width - x, y, height - y);
  return BORDER_FADE + (1 - BORDER_FADE) * smoothstep(0, FADE_DISTANCE, toBorder);
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

/** Every dot of the mesh, centred in the box. */
export function dotGrid(width: number, height: number, pitch = DOT_PITCH): Dot[] {
  const cols = Math.floor(width / pitch);
  const rows = Math.floor(height / pitch);
  if (cols < 1 || rows < 1) return [];

  const left = (width - (cols - 1) * pitch) / 2;
  const top = (height - (rows - 1) * pitch) / 2;
  const dots: Dot[] = [];
  for (let row = 0; row < rows; row += 1) {
    const y = top + row * pitch;
    for (let col = 0; col < cols; col += 1) {
      const x = left + col * pitch;
      const fade = borderFade(x, y, width, height);
      dots.push({ x, y, radius: round2(DOT_RADIUS * (0.88 + 0.12 * fade)), fade });
    }
  }
  return dots;
}

function tierOf(fade: number): number {
  if (fade >= TIER_FADE[0]) return 0;
  if (fade >= TIER_FADE[1]) return 1;
  return 2;
}

/** The dots as three compound paths, one per strength. Three nodes keep the drawing light however many dots there are. */
export function buildDotField(width: number, height: number, pitch = DOT_PITCH): DotField {
  const parts: string[][] = TIER_OPACITY.map(() => []);
  const dots = dotGrid(width, height, pitch);
  for (const dot of dots) {
    const { radius } = dot;
    const span = round2(radius * 2);
    parts[tierOf(dot.fade)].push(
      `M${round2(dot.x - radius)} ${round2(dot.y)}a${radius} ${radius} 0 1 0 ${span} 0a${radius} ${radius} 0 1 0 -${span} 0`
    );
  }
  const tiers = TIER_OPACITY.map((opacity, index) => ({ opacity, d: parts[index].join('') })).filter((tier) => tier.d.length > 0);
  return { tiers, count: dots.length };
}
