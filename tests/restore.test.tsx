// What each platform kept when the web and React Native libraries became
// one: the web sides and the shared logic are checked here; the React
// Native sides run in sudojo_app_rn's Jest.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import {
  convertSolverHintStep,
  getColorPalette,
  presentBoard,
} from '@sudobility/sudojo_lib';
import { EntryControls, HintPanel, SudokuCanvas, SudokuControls } from '../src';
import {
  drawSudokuBoard,
  type SudokuBoardScene,
} from '../src/board/SudokuCanvas';
import {
  SYSTEM_FAMILY,
  systemBoardFonts,
  useBoardFonts,
  type BoardFonts,
} from '../src/board/boardFonts';
import {
  boardImageKey,
  clearBoardImages,
  peekBoardImage,
  resolveBoardImage,
} from '../src/board/boardImageCache';
import { CompletionCelebration } from '../src/game/CompletionCelebration';
import { SudokuFrame } from '../src/game/SudokuFrame';
import { CHAIN_HINT, playedCells } from './fixtures';
import { mockMeasuredSize } from './layout';
import { mockCanvas, recordingContext } from './recording';
import { renderWithHost } from './render';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  clearBoardImages();
});

const palette = getColorPalette(false);

function scene(extra: Partial<SudokuBoardScene> = {}): SudokuBoardScene {
  const displayHint = convertSolverHintStep(CHAIN_HINT);
  return {
    states: presentBoard({
      cells: playedCells(),
      selectedIndex: null,
      showErrors: true,
      hintStep: displayHint,
      selectedDigitCells: null,
    }),
    palette,
    hinting: true,
    conflict: false,
    areas: [],
    groups: displayHint?.groups ?? [],
    links: displayHint?.links ?? [],
    digitDisplay: 'numeric',
    size: 450,
    ...extra,
  };
}

describe('the board per platform', () => {
  it("writes with the fonts it is given (React Native's font files)", () => {
    const fonts: BoardFonts = {
      digit: (size, given) =>
        `${size}px "${given ? 'Sudojo Roboto Bold' : 'Sudojo Roboto'}"`,
      pencil: size => `${size}px "Sudojo Roboto"`,
      label: size => `${size}px "Sudojo Roboto Bold"`,
      digitScale: 0.55,
      ready: true,
    };
    const recording = recordingContext();
    drawSudokuBoard(recording.ctx, scene({ fonts }));
    const used = new Set(
      recording.drawn('fillText').map(call => String(call.state.font))
    );
    // A 50pt cell: 55% for a digit, 25% for a pencilmark.
    expect(used.has('27.500000000000004px "Sudojo Roboto Bold"')).toBe(true);
    expect(used.has('12.5px "Sudojo Roboto"')).toBe(true);
    expect([...used].every(font => font.includes('Sudojo Roboto'))).toBe(true);
  });

  it('writes with the device fonts by default, a digit 60% of its cell', () => {
    const fonts = systemBoardFonts('numeric');
    expect(fonts.digit(30, true)).toBe(`bold 30px ${SYSTEM_FAMILY.numeric}`);
    expect(fonts.digit(30, false)).toBe(`30px ${SYSTEM_FAMILY.numeric}`);
    expect(systemBoardFonts('kanji').pencil(10)).toBe(
      `10px ${SYSTEM_FAMILY.kanji}`
    );
    expect(fonts.digitScale).toBe(0.6);
    expect(fonts.ready).toBe(true);
  });

  it('the web writes with the device fonts, whatever files the host has', () => {
    let fonts: BoardFonts | null = null;
    function Probe() {
      fonts = useBoardFonts('emojis');
      return null;
    }
    renderWithHost(<Probe />, {
      boardFonts: { regular: 1, bold: 2, cjk: '/noto.ttf' },
    });
    expect(fonts!.digit(20, false)).toBe(`20px ${SYSTEM_FAMILY.emojis}`);
    expect(fonts!.ready).toBe(true);
  });

  it('draws a conflict link purple on the web, red and dashed 4/3 on React Native', () => {
    const base = scene();
    const links = [{ ...base.links[0], type: 'conflict' as const }];
    const web = recordingContext();
    drawSudokuBoard(web.ctx, { ...base, links });
    const native = recordingContext();
    drawSudokuBoard(native.ctx, { ...base, links, conflictLinks: 'red' });
    const linkStroke = (recording: ReturnType<typeof recordingContext>) =>
      recording.drawn('stroke').find(call => call.state.lineWidth === 2)!;
    expect(linkStroke(web).state.strokeStyle).toBe(palette.systemPurple);
    expect(web.of('setLineDash')).not.toContainEqual([[4, 3]]);
    expect(linkStroke(native).state.strokeStyle).toBe(palette.systemRed);
    expect(native.of('setLineDash')).toContainEqual([[4, 3]]);
  });

  it('staticRender is for phones: the web keeps its live, pressable canvas', () => {
    mockCanvas(vi.spyOn);
    const onCellSelect = vi.fn();
    renderWithHost(
      <SudokuCanvas
        board={playedCells()}
        selectedIndex={null}
        onCellSelect={onCellSelect}
        size={450}
        staticRender
        testID='board'
      />
    );
    const board = screen.getByTestId('board');
    expect(board.querySelectorAll('canvas')).toHaveLength(4);
    // No margin on the web: the canvas is the board's size.
    expect(board.style.width).toBe('450px');
    fireEvent.click(board, { clientX: 100, clientY: 10 });
    expect(onCellSelect).toHaveBeenCalledWith(2);
  });
});

describe('boardImageCache', () => {
  it('keys a board by everything that changes its picture', () => {
    const a = boardImageKey({ board: [1], size: 300, dark: false });
    expect(boardImageKey({ board: [1], size: 300, dark: false })).toBe(a);
    expect(boardImageKey({ board: [1], size: 300, dark: true })).not.toBe(a);
    expect(boardImageKey({ board: [2], size: 300, dark: false })).not.toBe(a);
  });

  it('renders a key once, shares a render in flight, and remembers it', async () => {
    const picture = {
      dataUrl: 'data:image/png;base64,AAAA',
      width: 900,
      height: 900,
    };
    const render = vi.fn(async () => picture);
    expect(peekBoardImage('k')).toBeNull();
    const [first, second] = await Promise.all([
      resolveBoardImage('k', render),
      resolveBoardImage('k', render),
    ]);
    expect(first).toBe(picture);
    expect(second).toBe(first);
    expect(render).toHaveBeenCalledTimes(1);
    expect(peekBoardImage('k')).toBe(first);
    await resolveBoardImage('k', render);
    expect(render).toHaveBeenCalledTimes(1);
  });

  it('answers null when the picture cannot be made, and keeps nothing', async () => {
    expect(await resolveBoardImage('none', async () => null)).toBeNull();
    expect(
      await resolveBoardImage('bad', async () => {
        throw new Error('no surface');
      })
    ).toBeNull();
    expect(peekBoardImage('none')).toBeNull();
    expect(peekBoardImage('bad')).toBeNull();
  });
});

describe('what the pairs did, in shared code (web)', () => {
  it('SudokuFrame reports its height, and again when it changes', () => {
    const resize = mockMeasuredSize(300, 120);
    const onHeight = vi.fn();
    render(
      <SudokuFrame onHeight={onHeight}>
        <span>message</span>
      </SudokuFrame>
    );
    expect(onHeight).toHaveBeenLastCalledWith(120);
    resize(300, 90);
    expect(onHeight).toHaveBeenLastCalledWith(90);
  });

  it('the hint panel adds no direction box on the web: the document has it', () => {
    const view = renderWithHost(
      <HintPanel
        title='عنوان'
        text='نص'
        actionSummary='x'
        totalSteps={1}
        hasNextStep={false}
        hasPreviousStep={false}
        canApply
        onNextStep={() => {}}
        onPreviousStep={() => {}}
        onApply={() => {}}
        onDismiss={() => {}}
        isRTL
      />
    );
    expect(view.container.querySelector('[dir]')).toBeNull();
  });

  it('the confetti is fixed over the window and follows its size', () => {
    vi.useFakeTimers();
    try {
      mockCanvas(vi.spyOn);
      const resize = mockMeasuredSize(1024, 768);
      // The size given is React Native's: the web measures the window.
      const view = render(
        <CompletionCelebration show width={10} height={10} />
      );
      act(() => {
        vi.advanceTimersByTime(20);
      });
      const area = view.container.firstElementChild as HTMLElement;
      expect(area.className).toContain('fixed inset-0');
      expect(area.className).toContain('pointer-events-none');
      expect(area.getAttribute('aria-hidden')).toBe('true');
      const confetti = screen.getByTestId('sudoku-confetti');
      expect(confetti.style.width).toBe('1024px');
      expect(confetti.style.height).toBe('768px');
      resize(640, 480);
      expect(screen.getByTestId('sudoku-confetti').style.width).toBe('640px');
      expect(screen.getByTestId('sudoku-confetti').style.height).toBe('480px');
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('the chrome per platform (web values)', () => {
  it('the web pad keeps its icon while a hint loads, and does not select', () => {
    renderWithHost(
      <SudokuControls
        onNumberInput={() => {}}
        onErase={() => {}}
        onUndo={() => {}}
        onTogglePencil={() => {}}
        onHint={() => {}}
        isPencilMode={false}
        canUndo
        isHintLoading
      />
    );
    const hint = screen.getByTestId('sudoku-action-hint');
    expect(hint.textContent).toContain('💡');
    expect(hint.className).toContain('select-none');
    expect(hint.className).toContain('disabled:cursor-not-allowed');
    const row = screen.getByTestId('sudoku-digit-1').parentElement!;
    expect(row.className).toContain('gap-2');
  });

  it('the hint panel takes isRTL (React Native only) and does not select', () => {
    const view = renderWithHost(
      <HintPanel
        title='Naked Single'
        text='Only 7 fits here.'
        actionSummary='Set R3C5 = 7'
        totalSteps={1}
        hasNextStep={false}
        hasPreviousStep={false}
        canApply
        onNextStep={() => {}}
        onPreviousStep={() => {}}
        onApply={() => {}}
        onDismiss={() => {}}
        isRTL
      />
    );
    expect(screen.getByText('Only 7 fits here.')).toBeTruthy();
    expect(
      (view.container.firstElementChild as HTMLElement).className
    ).toContain('select-none');
  });

  it('the entry pad shows the pencil icon on its pencil button', () => {
    renderWithHost(
      <EntryControls
        onNumberInput={() => {}}
        isValidating={false}
        onTogglePencilMode={() => {}}
      />,
      {
        icons: {
          pencil: ({ className }) => (
            <svg data-testid='pencil-icon' className={className} />
          ),
        },
      }
    );
    const icon = screen.getByTestId('pencil-icon');
    expect(icon.getAttribute('class')).toBe('h-4 w-4');
    expect(icon.closest('button')!.textContent).toContain('Pencil');
  });
});
