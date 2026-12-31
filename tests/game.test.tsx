import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen } from '@testing-library/react';
import {
  CompletionCelebration,
  GameTimer,
  SudokuGame,
  sudokuGameGeometry,
  type SudokuGameProps,
} from '../src';
import { drawConfetti } from '../src/game/CompletionCelebration';
import { CHAIN_HINT, cells, playedCells } from './fixtures';
import { mockMeasuredSize } from './layout';
import { mockCanvas, recordingContext } from './recording';
import { renderWithHost } from './render';

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('sudokuGameGeometry', () => {
  const space = { availableWidth: 400, availableHeight: 800 };

  it('portrait: the width, or what leaves room for the header and the pad', () => {
    expect(sudokuGameGeometry({ ...space, isLandscape: false })).toEqual({
      board: 400,
      headerWidth: 400,
    });
    // 0.62 × 600 − 36
    expect(
      sudokuGameGeometry({
        availableWidth: 400,
        availableHeight: 600,
        isLandscape: false,
      }).board
    ).toBe(336);
    // Room for what is under the board: 0.62 × (600 − 28) − 36
    expect(
      sudokuGameGeometry({
        availableWidth: 400,
        availableHeight: 600,
        isLandscape: false,
        belowBoardHeight: 28,
      }).board
    ).toBe(318);
  });

  it('React Native keeps its own numbers', () => {
    // Portrait: 0.625 × (600 − 28) − 36.
    expect(
      sudokuGameGeometry({
        availableWidth: 400,
        availableHeight: 600,
        isLandscape: false,
        belowBoardHeight: 28,
        platform: 'ios',
      }).board
    ).toBe(321);
    // Landscape: the gap under the header counts (600 − 28 − 48 − 8); the
    // header is as wide as the board and the side column 60% of it at most.
    expect(
      sudokuGameGeometry({
        availableWidth: 1200,
        availableHeight: 600,
        isLandscape: true,
        boardSizing: 'fill',
        belowBoardHeight: 28,
        platform: 'android',
      })
    ).toEqual({ board: 516, headerWidth: 516, sideMaxWidth: 309 });
  });

  it('landscape: the board gives way to a message over it', () => {
    const wide = { availableWidth: 1200, availableHeight: 600 };
    expect(
      sudokuGameGeometry({
        ...wide,
        isLandscape: true,
        boardSizing: 'fill',
        aboveBoardHeight: 100,
      })
    ).toEqual({ board: 452, headerWidth: 552, sideMaxWidth: 328 });
    expect(
      sudokuGameGeometry({
        ...wide,
        isLandscape: true,
        boardSizing: 'width',
        aboveBoardHeight: 100,
      }).board
    ).toBe(444);
  });

  it('landscape: the height under the header, or a share of the width', () => {
    const wide = { availableWidth: 1200, availableHeight: 600 };
    expect(
      sudokuGameGeometry({ ...wide, isLandscape: true, boardSizing: 'fill' })
    ).toEqual({ board: 552, headerWidth: 552, sideMaxWidth: 328 });
    expect(
      sudokuGameGeometry({ ...wide, isLandscape: true, boardSizing: 'width' })
    ).toEqual({ board: 544, headerWidth: 552, sideWidth: 304 });
    // Narrow for its height: 60% (55%) of the width.
    const narrow = { availableWidth: 800, availableHeight: 600 };
    expect(
      sudokuGameGeometry({ ...narrow, isLandscape: true, boardSizing: 'fill' })
        .board
    ).toBe(480);
    expect(sudokuGameGeometry({ ...narrow, isLandscape: true }).board).toBe(
      440
    );
  });

  it('auto: the width; and nothing before there is a size', () => {
    expect(
      sudokuGameGeometry({
        availableWidth: 320.6,
        availableHeight: 0,
        isLandscape: true,
        layout: 'auto',
      })
    ).toEqual({ board: 320, headerWidth: 320 });
    expect(
      sudokuGameGeometry({
        availableWidth: 0,
        availableHeight: 0,
        isLandscape: false,
      }).board
    ).toBe(0);
  });
});

describe('GameTimer', () => {
  it('reads the elapsed seconds once a second while running', () => {
    vi.useFakeTimers();
    const elapsedRef = { current: 65 };
    const view = renderWithHost(<GameTimer elapsedRef={elapsedRef} />);
    expect(screen.getByRole('timer').textContent).toBe('1:05');
    elapsedRef.current = 66;
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(screen.getByRole('timer').textContent).toBe('1:06');

    view.rerender(<GameTimer elapsedRef={elapsedRef} isRunning={false} />);
    elapsedRef.current = 90;
    act(() => {
      vi.advanceTimersByTime(5000);
    });
    expect(screen.getByRole('timer').textContent).toBe('1:06');
  });
});

describe('CompletionCelebration', () => {
  it('draws each particle where it is, turned, round or square', () => {
    const { ctx, of, drawn } = recordingContext();
    const base = {
      vx: 0,
      vy: 0,
      rotationSpeed: 0,
      color: '#3b82f6',
      size: 10,
    };
    drawConfetti(
      ctx,
      [
        { ...base, id: 0, x: 50, y: 50, rotation: 90, isCircle: true },
        { ...base, id: 1, x: 10, y: 75, rotation: 0, isCircle: false },
        // Fallen out of sight: not drawn.
        { ...base, id: 2, x: 10, y: 150, rotation: 0, isCircle: false },
      ],
      400,
      200
    );
    expect(of('translate')).toEqual([
      [205, 105],
      [45, 155],
    ]);
    expect(of('rotate')[0][0]).toBeCloseTo(Math.PI / 2);
    expect(of('arc')).toEqual([[0, 0, 5, 0, Math.PI * 2]]);
    expect(of('roundRect')).toEqual([[-5, -5, 10, 10, 2]]);
    const fills = drawn('fill');
    expect(fills).toHaveLength(2);
    expect(fills[0].state.fillStyle).toBe('#3b82f6');
    expect(fills[0].state.globalAlpha).toBeCloseTo(1 - 50 / 150);
    expect(fills[1].state.globalAlpha).toBeCloseTo(0.5);
  });

  it('runs once for three seconds on a canvas, then reports', () => {
    vi.useFakeTimers();
    const recording = mockCanvas(vi.spyOn);
    // The fixed area over the window, as the browser lays it out.
    mockMeasuredSize(1024, 768);
    const onComplete = vi.fn();
    const view = renderWithHost(
      <CompletionCelebration
        show={false}
        onComplete={onComplete}
        width={300}
        height={500}
      />
    );
    expect(screen.queryByTestId('sudoku-confetti')).toBeNull();

    view.rerender(
      <CompletionCelebration
        show
        onComplete={onComplete}
        width={300}
        height={500}
      />
    );
    const canvas = screen.getByTestId('sudoku-confetti') as HTMLCanvasElement;
    // On the web the confetti flies across the window, not the given box.
    expect(canvas.style.width).toBe('1024px');
    expect(canvas.style.height).toBe('768px');
    const area = canvas.parentElement as HTMLElement;
    expect(area.className).toContain('fixed inset-0');
    expect(area.getAttribute('aria-hidden')).toBe('true');
    // 50 particles, all in sight at the start.
    expect(recording.of('fill')).toHaveLength(50);

    // It moves: a later frame translates elsewhere.
    const first = recording.of('translate')[0];
    recording.calls.length = 0;
    act(() => {
      vi.advanceTimersByTime(48);
    });
    expect(recording.of('translate')[0]).not.toEqual(first);

    act(() => {
      vi.advanceTimersByTime(3000);
    });
    expect(onComplete).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('sudoku-confetti')).toBeNull();
  });

  it('stops without reporting when show turns false early', () => {
    vi.useFakeTimers();
    mockCanvas(vi.spyOn);
    const onComplete = vi.fn();
    const view = renderWithHost(
      <CompletionCelebration
        show
        onComplete={onComplete}
        width={300}
        height={500}
      />
    );
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    view.rerender(
      <CompletionCelebration
        show={false}
        onComplete={onComplete}
        width={300}
        height={500}
      />
    );
    act(() => {
      vi.advanceTimersByTime(5000);
    });
    expect(onComplete).not.toHaveBeenCalled();
    expect(screen.queryByTestId('sudoku-confetti')).toBeNull();
  });
});

describe('SudokuGame', () => {
  let resize: (width: number, height: number) => void;
  beforeEach(() => {
    mockCanvas(vi.spyOn);
    // A completion message measures 100px high; everything else, the space.
    resize = mockMeasuredSize(400, 800, element =>
      element.textContent === 'Solved!' ? { width: 300, height: 100 } : null
    );
  });

  function game(props: Partial<SudokuGameProps> = {}, host = {}) {
    const handlers = {
      onCellSelect: vi.fn(),
      onInput: vi.fn(),
      onErase: vi.fn(),
      onUndo: vi.fn(),
      onTogglePencilMode: vi.fn(),
      onAutoPencilmarks: vi.fn(),
      onHint: vi.fn(),
    };
    const view = renderWithHost(
      <SudokuGame
        cells={playedCells()}
        selectedIndex={null}
        isCompleted={false}
        progress={42}
        elapsedRef={{ current: 61 }}
        {...handlers}
        {...props}
      />,
      host
    );
    return { ...handlers, view };
  }
  const board = () => screen.getByTestId('sudoku-board') as HTMLCanvasElement;

  it('measures itself and stacks header, board and pad in portrait', () => {
    const handlers = game();
    expect(board().style.width).toBe('400px');
    expect(board().getAttribute('aria-label')).toBe('Sudoku puzzle');
    expect(screen.getByRole('timer').textContent).toBe('1:01');
    expect(screen.getByText('42%')).toBeTruthy();
    // The header is as wide as the board; the pad takes what is left.
    const header = screen.getByRole('timer').closest('[style]') as HTMLElement;
    expect(header.style.width).toBe('400px');
    const padFrame = screen
      .getByTestId('sudoku-digit-1')
      .closest('[style]') as HTMLElement;
    expect(padFrame.style.width).toBe('400px');
    expect(padFrame.className).toContain('flex-1');

    fireEvent.click(screen.getByTestId('sudoku-digit-4'));
    fireEvent.click(screen.getByTestId('sudoku-action-hint'));
    fireEvent.click(board(), { clientX: 100, clientY: 10 });
    expect(handlers.onInput).toHaveBeenCalledWith(4);
    expect(handlers.onHint).toHaveBeenCalledTimes(1);
    expect(handlers.onCellSelect).toHaveBeenCalledWith(2);
  });

  it('puts the pad beside the board when the space turns wide', () => {
    game({ boardSizing: 'fill' });
    resize(1200, 600);
    expect(board().style.width).toBe('552px');
    const side = screen
      .getByTestId('sudoku-digit-1')
      .closest('[style]') as HTMLElement;
    expect(side.style.height).toBe('552px');
    expect(side.style.maxWidth).toBe('328px');
    // Landscape keys are larger.
    expect(screen.getByText('1').className).toContain('text-3xl');
  });

  it('auto layout: the width, natural height, never landscape', () => {
    game({ layout: 'auto' });
    resize(1200, 600);
    expect(board().style.width).toBe('1200px');
    expect(screen.getByText('1').className).toContain('text-xl');
  });

  it('shows the built-in hint panel in place of the pad', () => {
    const onHintNext = vi.fn();
    game({
      hint: CHAIN_HINT,
      hintTitle: 'X-Chain',
      hintText: 'Follow the chain.',
      hintActionSummary: 'Remove 2',
      hintTotalSteps: 2,
      hintStepIndex: 0,
      hintHasNext: true,
      onHintNext,
      onHintPrevious: () => {},
      onHintApply: () => {},
      onHintDismiss: () => {},
      hintAccessPanel: <span>Sign in for more</span>,
    });
    expect(screen.getByText('X-Chain')).toBeTruthy();
    expect(screen.getByText('Step 1 of 2')).toBeTruthy();
    expect(screen.getByText('Sign in for more')).toBeTruthy();
    expect(screen.queryByTestId('sudoku-digit-1')).toBeNull();
    fireEvent.click(screen.getByText('Next'));
    expect(onHintNext).toHaveBeenCalledTimes(1);
  });

  it('lets the host draw the hint panel, told the column it is in', () => {
    const renderHintPanel = vi.fn((landscape: boolean) => (
      <span>{landscape ? 'side hint' : 'stacked hint'}</span>
    ));
    game({ hint: CHAIN_HINT, renderHintPanel });
    expect(screen.getByText('stacked hint')).toBeTruthy();
    resize(1200, 600);
    expect(screen.getByText('side hint')).toBeTruthy();
  });

  it('read-only: no pad, and presses on the board are ignored', () => {
    const handlers = game({ readOnly: true });
    expect(screen.queryByTestId('sudoku-digit-1')).toBeNull();
    fireEvent.click(board(), { clientX: 100, clientY: 10 });
    expect(handlers.onCellSelect).not.toHaveBeenCalled();
  });

  it('completed: disabled pad, or none with the completion message alone', () => {
    const onNewGame = vi.fn();
    const first = game({
      isCompleted: true,
      onNewGame,
      completionMessage: <span>Solved!</span>,
    });
    expect(screen.getByText('Solved!')).toBeTruthy();
    expect(screen.getByTestId('sudoku-digit-1')).toHaveProperty(
      'disabled',
      true
    );
    // No new-game key once completed.
    expect(screen.queryByTestId('sudoku-action-newGame')).toBeNull();
    first.view.unmount();

    game({
      isCompleted: true,
      hideControlsWhenCompleted: true,
      completionMessage: <span>Solved!</span>,
      boardSizing: 'fill',
    });
    expect(screen.queryByTestId('sudoku-digit-1')).toBeNull();
    // Landscape: the message stays with the header (web), and the board
    // keeps its size: 600 − 48.
    resize(1200, 600);
    const message = screen.getByText('Solved!');
    const headerFrame = screen
      .getByText('42%')
      .closest('[style*="width"]') as HTMLElement;
    expect(headerFrame.contains(message)).toBe(true);
    expect(headerFrame.style.width).toBe('552px');
    expect(board().style.width).toBe('552px');
  });

  it('takes a header of its own, none, and content around the board', () => {
    const first = game({
      header: <span>My header</span>,
      belowBoard: <span>sudojo.com</span>,
      belowBoardHeight: 28,
      headerCenter: <span>never shown</span>,
    });
    expect(screen.getByText('My header')).toBeTruthy();
    expect(screen.queryByRole('timer')).toBeNull();
    expect(screen.queryByText('never shown')).toBeNull();
    expect(screen.getByText('sudojo.com')).toBeTruthy();
    first.view.unmount();

    game({
      header: null,
      showControls: false,
    });
    expect(screen.queryByRole('timer')).toBeNull();
    expect(screen.queryByTestId('sudoku-digit-1')).toBeNull();
  });

  it('default header: centre content, optional timer and progress', () => {
    game({
      headerCenter: <span>Level 3</span>,
      showTimer: false,
      showProgress: false,
    });
    expect(screen.getByText('Level 3')).toBeTruthy();
    expect(screen.queryByRole('timer')).toBeNull();
    expect(screen.queryByText('42%')).toBeNull();
  });

  it("uses the host's texts, pad labels of its own, and hands out the board's capture", async () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockReturnValue(
      'data:image/png;base64,AAAA'
    );
    const onBoardCaptureTarget = vi.fn();
    game(
      {
        controlsLabels: { hint: 'Validate' },
        onBoardCaptureTarget,
        cells: cells(),
      },
      {
        texts: {
          game: { boardLabel: 'Sudoku-Rätsel' },
          controls: { undo: 'Zurück' },
        },
      }
    );
    expect(board().getAttribute('aria-label')).toBe('Sudoku-Rätsel');
    expect(screen.getByText('Zurück')).toBeTruthy();
    expect(screen.getByText('Validate')).toBeTruthy();
    const target = onBoardCaptureTarget.mock.lastCall![0];
    expect((await target.snapshot())?.dataUrl).toBe(
      'data:image/png;base64,AAAA'
    );
  });

  it('celebrates across the window (web)', () => {
    vi.useFakeTimers();
    game({ showCelebration: true });
    const confetti = screen.getByTestId('sudoku-confetti') as HTMLCanvasElement;
    // The fixed area's measured size (every element measures 400×800 here),
    // not the game's own numbers.
    expect(confetti.style.width).toBe('400px');
    expect(confetti.style.height).toBe('800px');
    expect(confetti.parentElement!.className).toContain('fixed inset-0');
  });
});
