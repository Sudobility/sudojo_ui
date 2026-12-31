export * from './host';
export * from './texts';
export * from './icons';

// Board
export {
  SudokuCanvas,
  type SudokuBoardCapture,
  type SudokuCanvasHandle,
  type SudokuCanvasProps,
} from './board/SudokuCanvas';

// Number pads
export {
  SudokuControls,
  type SudokuControlsProps,
  type SudokuPadClassNames,
} from './controls/SudokuControls';
export {
  EntryControls,
  type EntryControlsProps,
} from './controls/EntryControls';

// Hint
export { HintPanel, type HintPanelProps } from './hint/HintPanel';

// Game
export {
  SudokuGame,
  sudokuGameGeometry,
  type SudokuGameProps,
  type SudokuGameGeometry,
} from './game/SudokuGame';
export { GameTimer, type GameTimerProps } from './game/GameTimer';
export {
  CompletionCelebration,
  type CompletionCelebrationProps,
} from './game/CompletionCelebration';

// Layout: measures the space a game or a board has
export { SudokuLayout, type SudokuLayoutProps } from './game/SudokuLayout';
export {
  SudokuLayoutContext,
  useSudokuLayout,
  type SudokuLayoutContextValue,
} from './game/SudokuLayoutContext';
