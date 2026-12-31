import { memo, type ReactNode, type RefObject } from 'react';
import type { DigitDisplay, SudokuCell } from '@sudobility/sudojo_lib';
import type { SolverHintStep } from '@sudobility/sudojo_types';
import { UI_PLATFORM, type UiPlatform } from '@sudobility/ui';
import { Box, Text } from '@sudobility/ui/components';
import { SudokuCanvas, type SudokuBoardCapture } from '../board/SudokuCanvas';
import {
  SudokuControls,
  type SudokuPadClassNames,
} from '../controls/SudokuControls';
import { HintPanel } from '../hint/HintPanel';
import { useTexts } from '../host';
import { fill, type SudojoTexts } from '../texts';
import { CompletionCelebration } from './CompletionCelebration';
import { GameTimer } from './GameTimer';
import { SudokuFrame as Frame } from './SudokuFrame';
import { SudokuLayout } from './SudokuLayout';
import { useSudokuLayout } from './SudokuLayoutContext';

/** The sizes a game lays itself out with, in CSS pixels / points. */
export interface SudokuGameGeometry {
  /** The board's side. 0 until the space has been measured. */
  board: number;
  /** The width of the header (and of everything stacked in portrait). */
  headerWidth: number;
  /** Landscape, `'width'` sizing: the side column's width. */
  sideWidth?: number;
  /** Landscape, `'fill'` sizing: the most the side column may grow to. */
  sideMaxWidth?: number;
}

/** Room for the header row above the board. */
const HEADER_ROOM = 48;

/** The gap between the header and the board row. */
const GAP = 8;

/**
 * The game's sizes for a measured space: the numbers the web layout used to
 * get from container units (`cqw` / `cqh`), which React Native does not have.
 *
 * - `'auto'`: the board is as wide as the space; heights are the content's.
 * - Portrait: `min(width, 62% of the height − 36)`, so the header and a
 *   three-row pad fit under the board.
 * - Landscape: the board takes the height left under the header, up to 60%
 *   of the width (55% with `'width'` sizing); the side column gets what is
 *   left, capped.
 *
 * `belowBoardHeight` is taken off the height first, and in landscape
 * `aboveBoardHeight` (the completion message over the board) off the board.
 *
 * The React Native game keeps its own numbers where they differed: 62.5% in
 * portrait; in landscape the gap under the header is counted and the side
 * column is 60% of the board at most.
 */
export function sudokuGameGeometry(options: {
  availableWidth: number;
  availableHeight: number;
  isLandscape: boolean;
  layout?: 'fixed' | 'auto';
  boardSizing?: 'width' | 'fill';
  belowBoardHeight?: number;
  aboveBoardHeight?: number;
  /** Default: the platform running. */
  platform?: UiPlatform;
}): SudokuGameGeometry {
  const {
    availableWidth: width,
    isLandscape,
    layout = 'fixed',
    boardSizing = 'width',
    belowBoardHeight = 0,
    aboveBoardHeight = 0,
    platform = UI_PLATFORM,
  } = options;
  const native = platform !== 'web';
  const size = (value: number) => Math.max(0, Math.floor(value));
  if (layout === 'auto') {
    return { board: size(width), headerWidth: size(width) };
  }
  const height = options.availableHeight - belowBoardHeight;
  if (!isLandscape) {
    const board = size(Math.min(width, (native ? 0.625 : 0.62) * height - 36));
    return { board, headerWidth: board };
  }
  const room = HEADER_ROOM + (native ? GAP : 0);
  const headerWidth = size(Math.min(height - room, 0.6 * width));
  if (boardSizing === 'fill') {
    const board = size(Math.min(height - room - aboveBoardHeight, 0.6 * width));
    return {
      board,
      // The header keeps its width when the board gives way to a message.
      headerWidth: native ? board : headerWidth,
      sideMaxWidth: native
        ? size(0.6 * board)
        : size(0.6 * options.availableHeight - 32),
    };
  }
  return {
    board: size(Math.min(height - 56 - aboveBoardHeight, 0.55 * width)),
    headerWidth,
    sideWidth: size(Math.min(0.6 * options.availableHeight - 56, 0.33 * width)),
  };
}

export interface SudokuGameProps {
  // Board state
  cells: SudokuCell[];
  selectedIndex: number | null;
  isPencilMode?: boolean;
  isCompleted: boolean;
  /** Percent shown in the default header's progress badge. */
  progress?: number;
  canUndo?: boolean;
  autoPencilmarksEnabled?: boolean;

  // Board actions. Optional only for `readOnly` boards; a playable board
  // (`readOnly` false, controls shown) needs all of them.
  onCellSelect?: (index: number) => void;
  onInput?: (value: number) => void;
  onErase?: () => void;
  onUndo?: () => void;
  onTogglePencilMode?: () => void;
  onAutoPencilmarks?: () => void;

  /**
   * Read-only board: cell presses are ignored and the play controls are never
   * shown (the hint panel still is). Default false.
   */
  readOnly?: boolean;

  // Hint state, already in the reader's language
  hint?: SolverHintStep | null;
  hintTitle?: string;
  hintText?: string;
  hintHeading?: string;
  hintActionSummary?: string;
  hintTotalSteps?: number;
  /** The step shown, from 0. */
  hintStepIndex?: number;
  hintHasNext?: boolean;
  hintHasPrevious?: boolean;
  hintCanApply?: boolean;
  isHintLoading?: boolean;

  // Hint actions
  onHint?: () => void;
  onHintNext?: () => void;
  onHintPrevious?: () => void;
  onHintApply?: () => void;
  onHintDismiss?: () => void;

  /** Shown under the hint panel: the host's own panel for a gated hint. */
  hintAccessPanel?: ReactNode;

  /**
   * Draws the hint panel itself (e.g. an app wrapper around `HintPanel`).
   * Called with `landscape` true for the landscape side column. When set, a
   * hint shows whenever `hint` is non-null, and `hintTitle` and the
   * `onHint{Next,Previous,Apply,Dismiss}` props are not needed.
   */
  renderHintPanel?: (landscape: boolean) => ReactNode;

  // Display settings
  showErrors?: boolean;
  showTimer?: boolean;
  isDarkMode?: boolean;
  digitDisplay?: DigitDisplay;

  // Timer
  elapsedRef?: RefObject<number>;
  isTimerRunning?: boolean;

  /** Shows the pad's new-game key (not once the game is completed). */
  onNewGame?: () => void;
  /** Content between the timer and the progress badge in the default header. */
  headerCenter?: ReactNode;
  /**
   * Replaces the whole default header row (timer, `headerCenter`, progress).
   * Pass `null` for no header at all. Left out: the default header.
   */
  header?: ReactNode;
  /** Show the progress badge in the default header. Default true. */
  showProgress?: boolean;
  /** Content right under the board (e.g. a level / source line). */
  belowBoard?: ReactNode;
  /**
   * The height `belowBoard` takes, so the board leaves room for it: the
   * library cannot measure it. Default 0.
   */
  belowBoardHeight?: number;

  // Celebration
  showCelebration?: boolean;
  onCelebrationComplete?: () => void;

  /**
   * Shown once the game is solved. On the web it sits with the header, over
   * the board. On React Native it sits under the board (and what is below
   * it) in portrait, and between the header and the board row, across the
   * whole width, in landscape. In landscape the board gives it room.
   */
  completionMessage?: ReactNode;

  /** Show the number pad. Default true. */
  showControls?: boolean;
  /**
   * Once `isCompleted`, drop the controls / hint column so the completion
   * message stands alone. Default false (controls stay, disabled).
   */
  hideControlsWhenCompleted?: boolean;

  /**
   * `'fixed'` (default): fills its parent, which must have a definite
   * height, and switches to the landscape side column when it is wide
   * enough. `'auto'`: always the portrait stack at full width with natural
   * height, for scrolling panels. Either way the game measures itself (it
   * wraps itself in `SudokuLayout`).
   */
  layout?: 'fixed' | 'auto';
  /**
   * Landscape sizing within the `'fixed'` layout. `'width'` (default): the
   * board is 55% of the width at most, the side column a third. `'fill'`:
   * the board is 60% at most and the side column takes the rest, capped.
   */
  boardSizing?: 'width' | 'fill';

  /**
   * Receives what takes a picture of the board (`SudokuCanvas
   * onCaptureTarget`): `target.snapshot()`. Pass a stable function.
   */
  onBoardCaptureTarget?: (target: SudokuBoardCapture | null) => void;

  /** Other labels for the pad than the host's `controls` texts. */
  controlsLabels?: Partial<SudojoTexts['controls']>;
  /** The pad's colours (`SudokuControls padClassNames`). */
  padClassNames?: SudokuPadClassNames;
  /** The board's accessible name. Default: the `game.boardLabel` text. */
  boardAriaLabel?: string;
}

const noop = () => {};
const WEB = UI_PLATFORM === 'web';

/** The progress badge: each platform's own tint. */
const PROGRESS_BADGE = WEB
  ? 'rounded-md bg-primary-50 px-3 py-1.5 dark:bg-primary-900/30'
  : 'rounded-md bg-secondary px-3 py-1.5';
const PROGRESS_TEXT = WEB
  ? 'text-sm font-semibold text-primary-700 dark:text-primary-300'
  : 'text-sm font-semibold text-primary';

function SudokuGameInner({
  cells,
  selectedIndex,
  isPencilMode = false,
  isCompleted,
  progress = 0,
  canUndo = false,
  autoPencilmarksEnabled = false,
  onCellSelect,
  onInput,
  onErase,
  onUndo,
  onTogglePencilMode,
  onAutoPencilmarks,
  readOnly = false,
  hint,
  hintTitle,
  hintText,
  hintHeading,
  hintActionSummary,
  hintTotalSteps = 0,
  hintStepIndex,
  hintHasNext = false,
  hintHasPrevious = false,
  hintCanApply = false,
  isHintLoading = false,
  onHint,
  onHintNext,
  onHintPrevious,
  onHintApply,
  onHintDismiss,
  hintAccessPanel,
  renderHintPanel,
  showErrors = true,
  showTimer = true,
  isDarkMode = false,
  digitDisplay = 'numeric',
  elapsedRef,
  isTimerRunning = true,
  onNewGame,
  headerCenter,
  header: headerOverride,
  showProgress = true,
  belowBoard,
  belowBoardHeight = 0,
  showCelebration = false,
  onCelebrationComplete,
  completionMessage,
  showControls = true,
  hideControlsWhenCompleted = false,
  layout = 'fixed',
  boardSizing = 'width',
  onBoardCaptureTarget,
  controlsLabels,
  padClassNames,
  boardAriaLabel,
}: SudokuGameProps) {
  const texts = useTexts().game;
  const space = useSudokuLayout();
  const isAuto = layout === 'auto';
  const isLandscape = !isAuto && space.isLandscape;
  const geometry = sudokuGameGeometry({
    availableWidth: space.availableWidth,
    availableHeight: space.availableHeight,
    isLandscape,
    layout,
    boardSizing,
    belowBoardHeight: belowBoard ? belowBoardHeight : 0,
  });

  // Nothing can be laid out before the space has been measured.
  if (geometry.board <= 0) return null;

  const canRenderBuiltInHintPanel =
    !!hintTitle &&
    !!onHintNext &&
    !!onHintPrevious &&
    !!onHintApply &&
    !!onHintDismiss;
  const hasHint = !!hint && (renderHintPanel ? true : !!hintTitle);

  const defaultHeader = (
    <Box className='flex w-full flex-row items-center justify-between'>
      {showTimer && elapsedRef ? (
        <GameTimer
          elapsedRef={elapsedRef}
          isRunning={isTimerRunning && !isCompleted}
        />
      ) : null}
      {headerCenter}
      {showProgress ? (
        <Box className={PROGRESS_BADGE}>
          <Text className={PROGRESS_TEXT}>
            {fill(texts.progress, { percent: progress })}
          </Text>
        </Box>
      ) : null}
    </Box>
  );
  const header = headerOverride !== undefined ? headerOverride : defaultHeader;

  const board = (
    <SudokuCanvas
      board={cells}
      selectedIndex={selectedIndex}
      onCellSelect={readOnly || !onCellSelect ? noop : onCellSelect}
      size={geometry.board}
      showErrors={showErrors}
      hint={hint}
      isDarkMode={isDarkMode}
      digitDisplay={digitDisplay}
      boardAriaLabel={boardAriaLabel}
      onCaptureTarget={onBoardCaptureTarget}
      testID='sudoku-board'
    />
  );

  const renderPanel = (landscape: boolean) => {
    if (!hasHint) return null;
    if (renderHintPanel) return renderHintPanel(landscape);
    if (!canRenderBuiltInHintPanel) return null;
    return (
      <HintPanel
        title={hintTitle!}
        text={hintText ?? ''}
        heading={hintHeading}
        actionSummary={hintActionSummary ?? ''}
        stepIndex={hintStepIndex}
        totalSteps={hintTotalSteps}
        hasNextStep={hintHasNext}
        hasPreviousStep={hintHasPrevious}
        canApply={hintCanApply}
        onNextStep={onHintNext!}
        onPreviousStep={onHintPrevious!}
        onApply={onHintApply!}
        onDismiss={onHintDismiss!}
        landscape={landscape}
      />
    );
  };

  const canShowControls = showControls && !readOnly;
  const renderSideContent = (landscape: boolean) =>
    hasHint ? (
      <>
        {renderPanel(landscape)}
        {hintAccessPanel}
      </>
    ) : canShowControls ? (
      <SudokuControls
        onNumberInput={onInput ?? noop}
        onErase={onErase ?? noop}
        onUndo={onUndo ?? noop}
        onTogglePencil={onTogglePencilMode ?? noop}
        onAutoPencil={onAutoPencilmarks}
        isAutoPencilmarks={autoPencilmarksEnabled}
        onHint={onHint}
        onNewGame={onNewGame && !isCompleted ? onNewGame : undefined}
        isPencilMode={isPencilMode}
        canUndo={canUndo}
        isHintLoading={isHintLoading}
        disabled={isCompleted}
        digitDisplay={digitDisplay}
        landscape={landscape}
        labels={controlsLabels}
        padClassNames={padClassNames}
      />
    ) : null;

  const showSideColumn = !(hideControlsWhenCompleted && isCompleted);
  const celebration = (
    <CompletionCelebration
      show={showCelebration}
      onComplete={onCelebrationComplete}
      width={space.availableWidth}
      height={isAuto ? geometry.board : space.availableHeight}
    />
  );

  if (isAuto) {
    // A normal-flow stack for a scrolling parent.
    return (
      <Box className='relative flex w-full flex-col gap-2'>
        {header || completionMessage ? (
          <Box className='flex w-full flex-col'>
            {header}
            {completionMessage}
          </Box>
        ) : null}
        {board}
        {belowBoard}
        {showSideColumn ? (
          <Box className='flex w-full flex-col'>{renderSideContent(false)}</Box>
        ) : null}
        {celebration}
      </Box>
    );
  }

  if (isLandscape) {
    // The board keeps its size when a completion message is shown, as it
    // always did on the web (owner's decision, 2026-12-30).
    const message = completionMessage ? (
      <Frame>{completionMessage}</Frame>
    ) : null;
    const side = renderSideContent(true);
    return (
      <Box className='relative flex h-full flex-col gap-2'>
        <Frame width={geometry.headerWidth}>
          {header}
          {WEB ? message : null}
        </Frame>
        {WEB ? null : message}
        <Box className='flex min-h-0 flex-1 flex-row gap-4'>
          <Box className='flex shrink-0 flex-col'>
            {board}
            {belowBoard ? (
              <Frame width={geometry.board}>{belowBoard}</Frame>
            ) : null}
          </Box>
          {showSideColumn ? (
            geometry.sideWidth !== undefined ? (
              <Frame width={geometry.sideWidth} height={geometry.board}>
                {side}
              </Frame>
            ) : (
              <Frame
                height={geometry.board}
                maxWidth={geometry.sideMaxWidth}
                grow
              >
                {side}
              </Frame>
            )
          ) : null}
        </Box>
        {celebration}
      </Box>
    );
  }

  return (
    <Box className='relative flex h-full flex-col items-center gap-2'>
      <Frame width={geometry.board}>
        {header}
        {WEB ? completionMessage : null}
      </Frame>
      {board}
      {belowBoard ? <Frame width={geometry.board}>{belowBoard}</Frame> : null}
      {!WEB && completionMessage ? (
        <Box className='flex w-full flex-col'>{completionMessage}</Box>
      ) : null}
      {showSideColumn ? (
        <Frame width={geometry.board} grow>
          {renderSideContent(false)}
        </Frame>
      ) : null}
      {celebration}
    </Box>
  );
}

/**
 * The game screen: header (timer, progress), board, and under it (portrait)
 * or beside it (landscape) the number pad, or the hint panel while a hint
 * shows. Presentational: the host owns the game state and passes it in.
 */
export const SudokuGame = memo(function SudokuGame(props: SudokuGameProps) {
  return (
    <SudokuLayout fit={props.layout === 'auto' ? 'width' : 'box'}>
      <SudokuGameInner {...props} />
    </SudokuLayout>
  );
});
