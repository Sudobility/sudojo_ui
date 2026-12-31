import { parsePuzzleString, type SudokuCell } from '@sudobility/sudojo_lib';
import type { SolverHintStep } from '@sudobility/sudojo_types';

export const PUZZLE =
  '530070000600195000098000060800060003400803001700020006060000280000419005000080079';
export const SOLUTION =
  '534678912672195348198342567859761423426853791713924856961537284287419635345286179';

/** The puzzle's 81 cells: 30 givens, the rest empty. */
export function cells(): SudokuCell[] {
  return parsePuzzleString(PUZZLE, SOLUTION);
}

/**
 * The puzzle with a right input at cell 2 (4), a wrong one at cell 3 (9,
 * the solution is 6) and pencilmarks 1, 2 and 9 at cell 5.
 */
export function playedCells(): SudokuCell[] {
  return cells().map(cell =>
    cell.index === 2
      ? { ...cell, input: 4 }
      : cell.index === 3
        ? { ...cell, input: 9 }
        : cell.index === 5
          ? { ...cell, pencilmarks: [1, 2, 9] }
          : cell
  );
}

const NO_ACTIONS = {
  select: '0',
  unselect: '0',
  add: '',
  remove: '',
  highlight: '',
};

/** A chain hint: a blue row, two named groups, a strong and a weak link. */
export const CHAIN_HINT = {
  title: 'X-Chain',
  text: 'Follow the chain.',
  areas: [{ type: 'row', color: 'blue', index: 0 }],
  cells: [
    { row: 0, column: 2, color: 'green', fill: true, actions: NO_ACTIONS },
  ],
  links: [
    { fromRow: 0, fromCol: 0, toRow: 0, toCol: 5, type: 'strong', digit: 9 },
    { fromRow: 0, fromCol: 5, toRow: 4, toCol: 4, type: 'weak', digit: 2 },
  ],
  groups: [
    {
      name: 'ALS A',
      color: 'blue',
      cells: [
        [0, 5],
        [0, 6],
      ],
    },
    {
      name: 'ALS B',
      color: 'green',
      cells: [
        [0, 5],
        [1, 6],
      ],
    },
  ],
} as unknown as SolverHintStep;

/** A conflict hint: an orange column, a red block and a conflict link. */
export const CONFLICT_HINT = {
  title: 'Invalid Entry',
  text: 'Two 5s share a column.',
  areas: [
    { type: 'column', color: 'orange', index: 0 },
    { type: 'block', color: 'red', index: 4 },
    { type: 'row', color: 'gray', index: 8 },
  ],
  cells: [],
  links: [
    { fromRow: 0, fromCol: 0, toRow: 3, toCol: 0, type: 'conflict', digit: 5 },
  ],
} as unknown as SolverHintStep;
