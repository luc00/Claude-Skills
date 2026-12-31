export type LoadingStage =
  | 'building'
  | 'skills-snap'
  | 'arrow'
  | 'claude-logo'
  | 'exiting'
  | 'done';

export interface LoadingTimeline {
  buildingStart: number;
  skillsSnapStart: number;
  arrowStart: number;
  claudeLogoStart: number;
  exitingStart: number;
  totalDuration: number;
}

export interface StageState {
  stage: LoadingStage;
  progress: number;
  elapsed: number;
}

export interface Point {
  x: number;
  y: number;
}

export interface PuzzlePieceData {
  id: string;
  row: number;
  col: number;
  isCenter: boolean;
  path: string;
  cx: number;
  cy: number;
  bounds: { x: number; y: number; width: number; height: number };
  /** Normalized entry vector (in SVG px) from which the piece flies in. */
  entryOffset: Point;
  /** Subtle initial tilt (degrees) before locking flush. */
  entryRotate: number;
  /** Build order index for outer pieces (0..N-1). Center piece uses -1. */
  buildOrder: number;
  /** Staggered delay in ms for outer piece arrival. */
  delayMs: number;
  /** Slight shading variation to emulate realistic matte charcoal studio lighting. */
  shadeVariant: number;
}

export interface PuzzleGrid {
  viewBoxWidth: number;
  viewBoxHeight: number;
  outerPieces: PuzzlePieceData[];
  centerPiece: PuzzlePieceData;
  cavityPath: string;
}

export const DEFAULT_TIMELINE: LoadingTimeline = {
  buildingStart: 0,
  skillsSnapStart: 2100,
  arrowStart: 3650,
  claudeLogoStart: 5400,
  exitingStart: 7150,
  totalDuration: 7750,
};

export function getStageAtTime(
  elapsedMs: number,
  timeline: LoadingTimeline = DEFAULT_TIMELINE
): StageState {
  const elapsed = Math.max(0, elapsedMs);

  if (elapsed < timeline.skillsSnapStart) {
    const span = timeline.skillsSnapStart - timeline.buildingStart;
    return {
      stage: 'building',
      progress: clamp01((elapsed - timeline.buildingStart) / span),
      elapsed,
    };
  }
  if (elapsed < timeline.arrowStart) {
    const span = timeline.arrowStart - timeline.skillsSnapStart;
    return {
      stage: 'skills-snap',
      progress: clamp01((elapsed - timeline.skillsSnapStart) / span),
      elapsed,
    };
  }
  if (elapsed < timeline.claudeLogoStart) {
    const span = timeline.claudeLogoStart - timeline.arrowStart;
    return {
      stage: 'arrow',
      progress: clamp01((elapsed - timeline.arrowStart) / span),
      elapsed,
    };
  }
  if (elapsed < timeline.exitingStart) {
    const span = timeline.exitingStart - timeline.claudeLogoStart;
    return {
      stage: 'claude-logo',
      progress: clamp01((elapsed - timeline.claudeLogoStart) / span),
      elapsed,
    };
  }
  if (elapsed < timeline.totalDuration) {
    const span = timeline.totalDuration - timeline.exitingStart;
    return {
      stage: 'exiting',
      progress: clamp01((elapsed - timeline.exitingStart) / span),
      elapsed,
    };
  }
  return {
    stage: 'done',
    progress: 1,
    elapsed: timeline.totalDuration,
  };
}

function clamp01(value: number): number {
  if (value <= 0) return 0;
  if (value >= 1) return 1;
  return value;
}

function round(n: number): number {
  return Math.round(n * 100) / 100;
}

/**
 * Generates SVG commands (excluding leading `M`) for a single jigsaw edge from p0 -> p1.
 *
 * The curve is strictly symmetric around the edge midpoint so reversing p0/p1 and
 * negating `tabDir` yields the exact complementary edge with zero gap or overlap.
 *
 * @param tabDir  0 = straight edge, +1 = outward tab (to the right of p0->p1 in screen coords),
 *                -1 = inward socket.
 * @param tabSpan Width of the jigsaw knob region in SVG units (kept uniform across H/V edges).
 */
export function buildJigsawEdgeCommands(
  p0: Point,
  p1: Point,
  tabDir: -1 | 0 | 1,
  tabSpan: number
): string {
  if (tabDir === 0) {
    return `L ${round(p1.x)} ${round(p1.y)}`;
  }

  const dx = p1.x - p0.x;
  const dy = p1.y - p0.y;
  const len = Math.hypot(dx, dy);
  if (len === 0) return '';

  // Unit tangent along the edge (p0 -> p1)
  const tx = dx / len;
  const ty = dy / len;
  // Unit normal pointing left of vector in screen coords (Wait: screen Y is down, so (ty, -tx) points
  // UP on a left->right edge and RIGHT on a top->bottom edge, i.e. counter-clockwise outward normal
  // for clockwise piece loops!).
  const nx = ty * tabDir;
  const ny = -tx * tabDir;

  const mid = len / 2;
  const effectiveSpan = Math.min(tabSpan, len * 0.86);
  const startOffset = mid - effectiveSpan / 2;

  const pt = (u: number, v: number): string => {
    const along = startOffset + u * effectiveSpan;
    const perp = v * effectiveSpan;
    return `${round(p0.x + tx * along + nx * perp)} ${round(p0.y + ty * along + ny * perp)}`;
  };

  // Symmetric classic jigsaw profile around u = 0.50:
  // Pinch neck -> plump circular bulb -> pinch neck.
  return [
    `L ${pt(0.32, 0)}`,
    `C ${pt(0.38, 0.0)} ${pt(0.41, 0.05)} ${pt(0.37, 0.12)}`,
    `C ${pt(0.30, 0.23)} ${pt(0.32, 0.36)} ${pt(0.50, 0.36)}`,
    `C ${pt(0.68, 0.36)} ${pt(0.70, 0.23)} ${pt(0.63, 0.12)}`,
    `C ${pt(0.59, 0.05)} ${pt(0.62, 0.0)} ${pt(0.68, 0.0)}`,
    `L ${round(p1.x)} ${round(p1.y)}`,
  ].join(' ');
}

/**
 * Shared edge tab orientations for the 5×3 puzzle layout.
 *
 * Horizontal edges `hTabs[r][c]` belong to the seam between row `r-1` and row `r`
 * across column `c` (`r = 1..2`, `c = 0..4`). Sign convention: `+1` means the seam
 * protrudes UP (into row `r-1`); `-1` means it protrudes DOWN (into row `r`).
 *
 * Vertical edges `vTabs[r][c]` belong to the seam between col `c-1` and col `c`
 * across row `r` (`r = 0..2`, `c = 1..4`). Sign convention: `+1` means the seam
 * protrudes RIGHT (into col `c`); `-1` means it protrudes LEFT (into col `c-1`).
 */
export interface PuzzleTabMatrix {
  hTabs: (-1 | 0 | 1)[][];
  vTabs: (-1 | 0 | 1)[][];
}

export const DEFAULT_COLS = [230, 326, 328, 326, 230] as const;
export const DEFAULT_ROWS = [230, 440, 230] as const;

export const DEFAULT_TAB_MATRIX: PuzzleTabMatrix = {
  // hTabs[0] = top seam of row 1 (y = 230)
  // hTabs[1] = bottom seam of row 1 (y = 670)
  // For the center SKILLS piece (row 1, cols 1..3):
  //   top:    [-1, +1, -1] => left dark tab bites DOWN, middle SKILLS tab pokes UP, right dark tab bites DOWN
  //   bottom: [-1, +1, -1] => wait: flipped sign convention below so bottom matches nicely:
  //     hTabs = +1 means protrudes UP (into row r-1).
  //     So on hTabs[1] (between row 1 and row 2):
  //       col 1 = -1 (SKILLS pokes DOWN), col 2 = +1 (dark piece pokes UP), col 3 = -1 (SKILLS pokes DOWN)
  //   Wait: let's mirror the photo faithfully! Look closely at the photo:
  //     Left & right sides: dark knobs bite INTO the terracotta center piece.
  //     Top seam: dark knob bites DOWN on left & right, center-right has a slight notch/tab alternating.
  //     Bottom seam: dark knobs poke UP cleanly on left & center-right!
  hTabs: [
    // seam y = 230 (between row 0 and row 1); +1 = pokes UP into row 0, -1 = pokes DOWN into row 1
    [1, -1, 1, -1, 1],
    // seam y = 670 (between row 1 and row 2); +1 = pokes UP into row 1, -1 = pokes DOWN into row 2
    [-1, 1, -1, 1, -1],
  ],
  // seam x = col boundary; +1 = pokes RIGHT into col c, -1 = pokes LEFT into col c-1
  vTabs: [
    // row 0: vertical seams at cols 1,2,3,4
    [1, -1, 1, -1],
    // row 1: seam 1 (left edge of center): +1 pokes RIGHT into center (dark knob bites in!)
    //        seam 4 (right edge of center): -1 pokes LEFT into center (dark knob bites in!)
    //        seams 2,3 are inside the merged SKILLS piece (unused)
    [1, 0, 0, -1],
    // row 2: vertical seams at cols 1,2,3,4
    [-1, 1, -1, 1],
  ],
};

function cumulativePositions(sizes: readonly number[], bleed: number): number[] {
  const pts: number[] = [-bleed];
  let acc = 0;
  for (let i = 0; i < sizes.length; i++) {
    acc += sizes[i];
    if (i === sizes.length - 1) {
      pts.push(acc + bleed);
    } else {
      pts.push(acc);
    }
  }
  return pts;
}

/**
 * Computes the complete interlocking 5×3 puzzle geometry covering the full screen.
 * Outer edges bleed past the viewport bounds so subtle camera transforms never reveal seams.
 */
export function buildPuzzleGrid(
  cols: readonly number[] = DEFAULT_COLS,
  rows: readonly number[] = DEFAULT_ROWS,
  tabs: PuzzleTabMatrix = DEFAULT_TAB_MATRIX,
  bleed = 120,
  tabSpan = 164
): PuzzleGrid {
  const viewBoxWidth = cols.reduce((a, b) => a + b, 0);
  const viewBoxHeight = rows.reduce((a, b) => a + b, 0);
  const xs = cumulativePositions(cols, bleed);
  const ys = cumulativePositions(rows, bleed);

  const numRows = rows.length;
  const numCols = cols.length;

  // Build horizontal seam getter: going left->right, outward UP normal = +1
  const getHTab = (seamRow: number, col: number): -1 | 0 | 1 => {
    if (seamRow <= 0 || seamRow >= numRows) return 0;
    return tabs.hTabs[seamRow - 1][col];
  };

  // Build vertical seam getter: going top->bottom, outward RIGHT normal = +1
  const getVTab = (row: number, seamCol: number): -1 | 0 | 1 => {
    if (seamCol <= 0 || seamCol >= numCols) return 0;
    return tabs.vTabs[row][seamCol - 1];
  };

  const makeOuterPiecePath = (r: number, c: number): string => {
    const x0 = xs[c];
    const x1 = xs[c + 1];
    const y0 = ys[r];
    const y1 = ys[r + 1];

    // Clockwise traversal:
    // Top edge: (x0,y0) -> (x1,y0). Left-hand normal is UP (-y), matching getHTab sign (+1 = UP).
    const topDir = getHTab(r, c);
    // Right edge: (x1,y0) -> (x1,y1). Left-hand normal is RIGHT (+x), matching getVTab sign (+1 = RIGHT).
    const rightDir = getVTab(r, c + 1);
    // Bottom edge: (x1,y1) -> (x0,y1). Left-hand normal is DOWN (+y), opposite of getHTab (+1 = UP).
    const bottomDir = (-getHTab(r + 1, c) || 0) as -1 | 0 | 1;
    // Left edge: (x0,y1) -> (x0,y0). Left-hand normal is LEFT (-x), opposite of getVTab (+1 = RIGHT).
    const leftDir = (-getVTab(r, c) || 0) as -1 | 0 | 1;

    return [
      `M ${round(x0)} ${round(y0)}`,
      buildJigsawEdgeCommands({ x: x0, y: y0 }, { x: x1, y: y0 }, topDir, tabSpan),
      buildJigsawEdgeCommands({ x: x1, y: y0 }, { x: x1, y: y1 }, rightDir, tabSpan),
      buildJigsawEdgeCommands({ x: x1, y: y1 }, { x: x0, y: y1 }, bottomDir, tabSpan),
      buildJigsawEdgeCommands({ x: x0, y: y1 }, { x: x0, y: y0 }, leftDir, tabSpan),
      'Z',
    ].join(' ');
  };

  // Spiral/organic build order for the 12 outer pieces so the puzzle builds cinematically
  const orderedCoords: Array<[number, number]> = [
    [0, 0],
    [0, 4],
    [2, 4],
    [2, 0],
    [0, 1],
    [2, 3],
    [1, 0],
    [1, 4],
    [0, 3],
    [2, 1],
    [0, 2],
    [2, 2],
  ];

  const orderMap = new Map<string, number>();
  orderedCoords.forEach(([r, c], idx) => orderMap.set(`${r}-${c}`, idx));

  const outerPieces: PuzzlePieceData[] = [];
  const centerX = viewBoxWidth / 2;
  const centerY = viewBoxHeight / 2;

  for (let r = 0; r < numRows; r++) {
    for (let c = 0; c < numCols; c++) {
      // Skip the merged central SKILLS slot (row 1, cols 1..3)
      if (r === 1 && c >= 1 && c <= 3) continue;

      const x0 = xs[c];
      const x1 = xs[c + 1];
      const y0 = ys[r];
      const y1 = ys[r + 1];
      const cx = (x0 + x1) / 2;
      const cy = (y0 + y1) / 2;

      const dx = cx - centerX;
      const dy = cy - centerY;
      const dist = Math.hypot(dx, dy) || 1;
      const pushDist = 260 + (c % 2) * 55 + (r % 2) * 40;
      const buildOrder = orderMap.get(`${r}-${c}`) ?? 0;

      // Subtle shade offset across matte charcoal pieces (emulates studio softbox from top-left)
      const diag = (r / (numRows - 1)) * 0.6 + (c / (numCols - 1)) * 0.4;
      const shadeVariant = Math.round(diag * 100) / 100;

      outerPieces.push({
        id: `piece-${r}-${c}`,
        row: r,
        col: c,
        isCenter: false,
        path: makeOuterPiecePath(r, c),
        cx,
        cy,
        bounds: { x: x0, y: y0, width: x1 - x0, height: y1 - y0 },
        entryOffset: {
          x: round((dx / dist) * pushDist),
          y: round((dy / dist) * pushDist),
        },
        entryRotate: (buildOrder % 2 === 0 ? -1 : 1) * (6 + (buildOrder % 3) * 2.5),
        buildOrder,
        delayMs: buildOrder * 115,
        shadeVariant,
      });
    }
  }

  // Sort by build order so later pieces render crisply above earlier ones while landing
  outerPieces.sort((a, b) => a.buildOrder - b.buildOrder);

  // Build the merged large central terracotta "SKILLS" piece (row 1, cols 1..3)
  const cx0 = xs[1];
  const cx1 = xs[4];
  const cy0 = ys[1];
  const cy1 = ys[2];

  const centerPath = [
    `M ${round(cx0)} ${round(cy0)}`,
    // Top edge across cols 1, 2, 3 (left -> right)
    buildJigsawEdgeCommands({ x: xs[1], y: cy0 }, { x: xs[2], y: cy0 }, getHTab(1, 1), tabSpan),
    buildJigsawEdgeCommands({ x: xs[2], y: cy0 }, { x: xs[3], y: cy0 }, getHTab(1, 2), tabSpan),
    buildJigsawEdgeCommands({ x: xs[3], y: cy0 }, { x: xs[4], y: cy0 }, getHTab(1, 3), tabSpan),
    // Right edge (top -> bottom)
    buildJigsawEdgeCommands({ x: cx1, y: cy0 }, { x: cx1, y: cy1 }, getVTab(1, 4), tabSpan),
    // Bottom edge across cols 3, 2, 1 (right -> left)
    buildJigsawEdgeCommands(
      { x: xs[4], y: cy1 },
      { x: xs[3], y: cy1 },
      (-getHTab(2, 3) || 0) as -1 | 0 | 1,
      tabSpan
    ),
    buildJigsawEdgeCommands(
      { x: xs[3], y: cy1 },
      { x: xs[2], y: cy1 },
      (-getHTab(2, 2) || 0) as -1 | 0 | 1,
      tabSpan
    ),
    buildJigsawEdgeCommands(
      { x: xs[2], y: cy1 },
      { x: xs[1], y: cy1 },
      (-getHTab(2, 1) || 0) as -1 | 0 | 1,
      tabSpan
    ),
    // Left edge (bottom -> top)
    buildJigsawEdgeCommands(
      { x: cx0, y: cy1 },
      { x: cx0, y: cy0 },
      (-getVTab(1, 1) || 0) as -1 | 0 | 1,
      tabSpan
    ),
    'Z',
  ].join(' ');

  const centerPiece: PuzzlePieceData = {
    id: 'piece-skills-center',
    row: 1,
    col: 1,
    isCenter: true,
    path: centerPath,
    cx: (cx0 + cx1) / 2,
    cy: (cy0 + cy1) / 2,
    bounds: { x: cx0, y: cy0, width: cx1 - cx0, height: cy1 - cy0 },
    entryOffset: { x: 0, y: -90 },
    entryRotate: -4.5,
    buildOrder: -1,
    delayMs: 0,
    shadeVariant: 0,
  };

  return {
    viewBoxWidth,
    viewBoxHeight,
    outerPieces,
    centerPiece,
    cavityPath: centerPath,
  };
}

/**
 * Helper to verify that two edges are mathematically exact complements (used by unit tests).
 */
export function edgesAreComplementary(
  aStart: Point,
  aEnd: Point,
  aDir: -1 | 0 | 1,
  bStart: Point,
  bEnd: Point,
  bDir: -1 | 0 | 1
): boolean {
  const matchesPoints =
    Math.abs(aStart.x - bEnd.x) < 1e-6 &&
    Math.abs(aStart.y - bEnd.y) < 1e-6 &&
    Math.abs(aEnd.x - bStart.x) < 1e-6 &&
    Math.abs(aEnd.y - bStart.y) < 1e-6;
  return matchesPoints && aDir === -bDir;
}
