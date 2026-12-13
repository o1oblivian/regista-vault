import { createPen, joinStrokes, type Pen, type Point, type Stroke } from './strokeKit';

/**
 * Plate I, "Everything you own, in one place": four pieces on a curio shelf, each wearing a price tag, with a
 * ledger line beneath that adds them up. Everything is drawn in a 300 by 200 box and scales to fit. The tags show
 * a price was recorded, never what a piece is worth: the app's cost basis is the cost entered, not a market value.
 */
export const PLATE_WIDTH = 300;
export const PLATE_HEIGHT = 200;

/** How long the whole drawing takes, from the first line of the frame to the last mark under the ledger. */
export const PLATE_DRAW_MS = 3000;

/** The part of the drawing time, from 0 to 1, in which a stroke is being drawn. */
export interface DrawWindow {
  readonly from: number;
  readonly to: number;
}
const during = (from: number, to: number): DrawWindow => ({ from, to });

const SHELF_Y = 150;

export interface PlatePiece {
  readonly id: 'watch' | 'camera' | 'bag' | 'guitar';
  readonly outline: Stroke;
  /** Light diagonal strokes that shade the piece, drawn once the outline is done. */
  readonly shade: Stroke;
  readonly outlineWindow: DrawWindow;
  readonly shadeWindow: DrawWindow;
  /** Where the string of the piece's tag meets the piece. */
  readonly tagAt: Point;
  /** How far the tag leans once it has settled, in degrees. */
  readonly tilt: number;
  /** When the tag drops in, in milliseconds from the start of the drawing. */
  readonly tagDelayMs: number;
  /** The centre of the piece along the shelf: where its tick sits on the ledger. */
  readonly centreX: number;
}

function watch(pen: Pen): Stroke {
  const cx = 58;
  const cy = 118;
  return joinStrokes(
    pen.circle(cx, cy, 19),
    pen.circle(cx, cy, 15.4),
    pen.line(cx, cy - 15, cx, cy - 12),
    pen.line(cx + 15, cy, cx + 12, cy),
    pen.line(cx, cy + 15, cx, cy + 12),
    pen.line(cx - 15, cy, cx - 12, cy),
    pen.line(cx, cy, cx, cy - 9),
    pen.line(cx, cy, cx + 6, cy + 3),
    pen.circle(cx, cy, 1.3),
    pen.poly(
      [
        [77.5, 114],
        [80.5, 114],
        [80.5, 122],
        [77.5, 122],
      ],
      true
    ),
    pen.poly([
      [51.5, 100.2],
      [51, 85],
      [53, 81],
      [63, 81],
      [65, 85],
      [64.5, 100.2],
    ]),
    pen.poly([
      [51.5, 135.8],
      [51, 144],
    ]),
    pen.poly([
      [64.5, 135.8],
      [65, 144],
    ]),
    pen.circle(58, 88, 0.9),
    pen.circle(58, 93, 0.9),
    pen.poly([
      [44, SHELF_Y],
      [46.5, 144],
      [69.5, 144],
      [72, SHELF_Y],
    ])
  );
}

function watchShade(pen: Pen): Stroke {
  return joinStrokes(pen.line(62.2, 83, 62.2, 99), pen.line(60.6, 83, 60.6, 99), pen.line(62.2, 137, 62.2, 143));
}

function camera(pen: Pen): Stroke {
  return joinStrokes(
    pen.poly(
      [
        [96, SHELF_Y],
        [96, 121],
        [99, 118],
        [147, 118],
        [150, 121],
        [150, SHELF_Y],
      ],
      true
    ),
    pen.poly([
      [106, 118],
      [106, 112],
      [124, 112],
      [124, 118],
    ]),
    pen.poly([
      [131, 118],
      [131, 114],
      [140, 114],
      [140, 118],
    ]),
    pen.circle(118, 135, 12),
    pen.circle(118, 135, 8),
    pen.circle(118, 135, 3.4),
    pen.curve([111.5, 131], [113, 128.8], [115, 127.6], [117.5, 127.1]),
    pen.rect(133, 124, 9, 6),
    pen.rect(101, 124, 7, 5)
  );
}

function cameraShade(pen: Pen): Stroke {
  return joinStrokes(pen.line(134, 141, 141, 134), pen.line(134, 147, 147, 134), pen.line(140, 147, 147, 140));
}

function bag(pen: Pen): Stroke {
  return joinStrokes(
    pen.poly(
      [
        [170, SHELF_Y],
        [175, 121],
        [217, 121],
        [222, SHELF_Y],
      ],
      true
    ),
    pen.curve([174.5, 129], [190, 143], [202, 143], [217.5, 129]),
    pen.rect(192, 134, 8, 6),
    pen.curve([183, 121], [183, 99], [209, 99], [209, 121]),
    pen.curve([186, 121], [186, 104], [206, 104], [206, 121])
  );
}

function bagShade(pen: Pen): Stroke {
  return joinStrokes(...[0, 1, 2, 3].map((step) => pen.line(203 + step * 4, SHELF_Y, 208 + step * 4, 145)));
}

function guitar(pen: Pen): Stroke {
  const pegs = [34, 38, 42].flatMap((y) => [pen.line(248.2, y, 245, y), pen.line(257.8, y, 261, y)]);
  const frets = [54, 64, 74, 84, 94].map((y) => pen.line(250, y, 256, y));
  return joinStrokes(
    pen.curve([249, 100], [239, 100], [237, 112], [240.5, 118]),
    pen.curve([240.5, 118], [244, 123], [236, 126], [236, 136]),
    pen.curve([236, 136], [236, 154], [270, 154], [270, 136]),
    pen.curve([270, 136], [270, 126], [262, 123], [265.5, 118]),
    pen.curve([265.5, 118], [269, 112], [267, 100], [257, 100]),
    pen.line(250, 100, 250, 44),
    pen.line(256, 100, 256, 44),
    pen.poly(
      [
        [249, 44],
        [248, 30],
        [258, 30],
        [257, 44],
      ],
      true
    ),
    ...pegs,
    ...frets,
    pen.circle(253, 133, 5.5),
    pen.circle(253, 133, 7.6),
    pen.line(245.5, 145, 260.5, 145),
    pen.line(251.7, 44, 251.7, 145),
    pen.line(254.3, 44, 254.3, 145)
  );
}

function guitarShade(pen: Pen): Stroke {
  return joinStrokes(pen.line(259, 148, 267, 140), pen.line(263, 148, 267.5, 141.5), pen.line(255, 150, 263, 142));
}

function buildPieces(pen: Pen): PlatePiece[] {
  return [
    {
      id: 'watch',
      outline: watch(pen),
      shade: watchShade(pen),
      outlineWindow: during(0.2, 0.38),
      shadeWindow: during(0.3, 0.46),
      tagAt: [58, 80],
      tilt: -5,
      tagDelayMs: 1920,
      centreX: 58,
    },
    {
      id: 'camera',
      outline: camera(pen),
      shade: cameraShade(pen),
      outlineWindow: during(0.28, 0.46),
      shadeWindow: during(0.38, 0.54),
      tagAt: [115, 112],
      tilt: 4,
      tagDelayMs: 2120,
      centreX: 123,
    },
    {
      id: 'bag',
      outline: bag(pen),
      shade: bagShade(pen),
      outlineWindow: during(0.36, 0.54),
      shadeWindow: during(0.46, 0.62),
      tagAt: [196, 103],
      tilt: -4,
      tagDelayMs: 2320,
      centreX: 196,
    },
    {
      id: 'guitar',
      outline: guitar(pen),
      shade: guitarShade(pen),
      outlineWindow: during(0.44, 0.66),
      shadeWindow: during(0.56, 0.7),
      tagAt: [272, 106],
      tilt: 6,
      tagDelayMs: 2520,
      centreX: 253,
    },
  ];
}

/** The ink strokes of the plate, and when each is drawn. Built once: every plate looks the same. */
function buildPlate() {
  const pen = createPen(1);
  const pieces = buildPieces(pen);
  const shelf = joinStrokes(
    pen.line(14, SHELF_Y, 286, SHELF_Y),
    pen.poly([
      [14, SHELF_Y],
      [14, 156],
      [286, 156],
      [286, SHELF_Y],
    ])
  );
  const shelfShadow = joinStrokes(
    ...Array.from({ length: 29 }, (_, index) => pen.line(22 + index * 9, 156, 17 + index * 9, 164))
  );
  const ledgerY = 177;
  const ledger = joinStrokes(
    pen.line(40, ledgerY, 266, ledgerY),
    ...pieces.map((piece) => pen.line(piece.centreX, 168, piece.centreX, ledgerY))
  );
  // The double rule under a sum, the mark an accountant draws beneath a total.
  const total = joinStrokes(pen.line(190, 183.5, 266, 183.5), pen.line(190, 186.5, 266, 186.5));
  return {
    frame: pen.poly(
      [
        [10, 4],
        [290, 4],
        [296, 10],
        [296, 190],
        [290, 196],
        [10, 196],
        [4, 190],
        [4, 10],
      ],
      true
    ),
    frameInner: pen.poly(
      [
        [15, 9],
        [285, 9],
        [291, 15],
        [291, 185],
        [285, 191],
        [15, 191],
        [9, 185],
        [9, 15],
      ],
      true
    ),
    shelf,
    shelfShadow,
    pieces,
    ledger,
    total,
    frameWindow: during(0, 0.15),
    frameInnerWindow: during(0.04, 0.19),
    shelfWindow: during(0.12, 0.28),
    shelfShadowWindow: during(0.2, 0.34),
    ledgerWindow: during(0.78, 0.92),
    totalWindow: during(0.9, 1),
    labelWindow: during(0.14, 0.24),
  };
}

export const COLLECTION_PLATE = buildPlate();

/** The tag a piece wears, in a 20 by 40 box: the card on top, and its string running down to the piece. */
export const TAG_WIDTH = 20;
export const TAG_HEIGHT = 40;
export const PRICE_TAG: Stroke = (() => {
  const pen = createPen(7, 0.25);
  return joinStrokes(
    pen.poly(
      [
        [5, 0.5],
        [15, 0.5],
        [19, 4.5],
        [19, 25],
        [1, 25],
        [1, 4.5],
      ],
      true
    ),
    pen.circle(10, 6, 1.5),
    pen.line(5, 13, 15, 13),
    pen.line(5, 18, 12, 18),
    pen.line(10, 25, 10, TAG_HEIGHT - 1)
  );
})();
