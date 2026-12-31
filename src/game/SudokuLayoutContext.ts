/**
 * The space a game has, as `SudokuLayout` measured it. Outside a
 * `SudokuLayout` the value is `{ isLandscape: false, 0, 0 }`, and a board
 * without a `size` draws nothing.
 */
import { createContext, useContext } from 'react';

export interface SudokuLayoutContextValue {
  /** Wide enough for the side column. */
  isLandscape: boolean;
  availableWidth: number;
  /** 0 when only the width is measured (`SudokuLayout fit='width'`). */
  availableHeight: number;
}

export const SudokuLayoutContext = createContext<SudokuLayoutContextValue>({
  isLandscape: false,
  availableWidth: 0,
  availableHeight: 0,
});

export function useSudokuLayout(): SudokuLayoutContextValue {
  return useContext(SudokuLayoutContext);
}
