import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_COLS,
  DEFAULT_ROWS,
  DEFAULT_TAB_MATRIX,
  DEFAULT_TIMELINE,
  buildJigsawEdgeCommands,
  buildPuzzleGrid,
  edgesAreComplementary,
  getStageAtTime,
} from './puzzleLayout';

test('buildPuzzleGrid generates 12 outer matte pieces plus 1 merged center SKILLS piece', () => {
  const grid = buildPuzzleGrid();
  assert.equal(grid.viewBoxWidth, 1440);
  assert.equal(grid.viewBoxHeight, 900);
  assert.equal(grid.outerPieces.length, 12);
  assert.equal(grid.centerPiece.id, 'piece-skills-center');
  assert.equal(grid.centerPiece.isCenter, true);
  assert.equal(grid.cavityPath, grid.centerPiece.path);

  // Center piece spans columns 1..3 (width 980) and row 1 (height 440)
  assert.equal(grid.centerPiece.bounds.x, DEFAULT_COLS[0]);
  assert.equal(grid.centerPiece.bounds.y, DEFAULT_ROWS[0]);
  assert.equal(
    grid.centerPiece.bounds.width,
    DEFAULT_COLS[1] + DEFAULT_COLS[2] + DEFAULT_COLS[3]
  );
  assert.equal(grid.centerPiece.bounds.height, DEFAULT_ROWS[1]);

  // Every piece must have a closed SVG path with cubic curves for interlocking tabs
  for (const piece of [...grid.outerPieces, grid.centerPiece]) {
    assert.ok(piece.path.startsWith('M '), `${piece.id} path should start with M`);
    assert.ok(piece.path.endsWith('Z'), `${piece.id} path should end with Z`);
    assert.ok(piece.path.includes('C '), `${piece.id} path should contain jigsaw curves`);
  }
});

test('outer piece build orders are contiguous and staggered chronologically', () => {
  const grid = buildPuzzleGrid();
  const orders = grid.outerPieces.map((p) => p.buildOrder);
  assert.deepEqual(orders, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
  for (let i = 1; i < grid.outerPieces.length; i++) {
    assert.ok(
      grid.outerPieces[i].delayMs > grid.outerPieces[i - 1].delayMs,
      'Piece delays should strictly increase'
    );
  }
});

test('center SKILLS piece has interlocking opposite seams with surrounding pieces', () => {
  const t = DEFAULT_TAB_MATRIX;
  // Top seams (cols 1, 2, 3): row 0 bottom edge uses -hTabs[0][c], center top edge uses +hTabs[0][c]
  for (const c of [1, 2, 3]) {
    assert.equal(
      edgesAreComplementary(
        { x: c, y: 1 },
        { x: c + 1, y: 1 },
        t.hTabs[0][c],
        { x: c + 1, y: 1 },
        { x: c, y: 1 },
        (-t.hTabs[0][c] || 0) as -1 | 0 | 1
      ),
      true
    );
  }

  // Side seams must both protrude into the center cavity (locking SKILLS visually on left & right)
  assert.equal(t.vTabs[1][0], 1, 'Left piece should have a tab protruding right into SKILLS');
  assert.equal(t.vTabs[1][3], -1, 'Right piece should have a tab protruding left into SKILLS');
});

test('buildJigsawEdgeCommands produces reversible symmetric curves for matching seams', () => {
  const forward = buildJigsawEdgeCommands({ x: 0, y: 0 }, { x: 300, y: 0 }, 1, 160);
  const straight = buildJigsawEdgeCommands({ x: 0, y: 0 }, { x: 300, y: 0 }, 0, 160);
  assert.equal(straight, 'L 300 0');
  assert.ok(forward.includes('C '));
  // Knob apex reaches midpoint x = 150 with outward y = -0.36 * 160 = -57.6
  assert.ok(forward.includes('150 -57.6'), `Expected apex 150 -57.6 in "${forward}"`);

  const reverse = buildJigsawEdgeCommands({ x: 300, y: 0 }, { x: 0, y: 0 }, -1, 160);
  assert.ok(reverse.includes('150 -57.6'), `Reversed complementary edge must meet apex 150 -57.6 in "${reverse}"`);
});

test('getStageAtTime advances cleanly through all loading stages and clamps bounds', () => {
  const tl = DEFAULT_TIMELINE;
  assert.equal(getStageAtTime(-100, tl).stage, 'building');
  assert.equal(getStageAtTime(0, tl).progress, 0);
  assert.equal(getStageAtTime(tl.skillsSnapStart - 1, tl).stage, 'building');

  assert.equal(getStageAtTime(tl.skillsSnapStart, tl).stage, 'skills-snap');
  assert.equal(getStageAtTime(tl.arrowStart, tl).stage, 'arrow');
  assert.equal(getStageAtTime(tl.claudeLogoStart, tl).stage, 'claude-logo');
  assert.equal(getStageAtTime(tl.exitingStart, tl).stage, 'exiting');
  assert.equal(getStageAtTime(tl.totalDuration, tl).stage, 'done');
  assert.equal(getStageAtTime(tl.totalDuration + 5000, tl).stage, 'done');
  assert.equal(getStageAtTime(tl.totalDuration + 5000, tl).progress, 1);
});
