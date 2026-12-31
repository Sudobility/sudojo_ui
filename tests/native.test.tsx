// The React Native branches of the shared code, run here with `UI_PLATFORM`
// set to a phone (the components underneath are still the web's, so what is
// checked is this library's own logic: sizes, fonts, the kept picture, the
// layout's rules). The real React Native components run the same code in
// sudojo_app_rn's Jest.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import {
  HintPanel,
  SudokuCanvas,
  SudokuLayout,
  useSudokuLayout,
  type SudojoBoardFontSources,
} from '../src';
import { BOARD_LAYER_DRAW } from '../src/board/SudokuCanvas';
import {
  SYSTEM_FAMILY,
  useBoardFonts,
  type BoardFonts,
} from '../src/board/boardFonts';
import { clearBoardImages } from '../src/board/boardImageCache';
import { CompletionCelebration } from '../src/game/CompletionCelebration';
import { CHAIN_HINT, playedCells } from './fixtures';
import { mockMeasuredSize } from './layout';
import { mockCanvas } from './recording';
import { renderWithHost } from './render';

const platform = vi.hoisted(() => ({ loaded: new Set<string>() }));

vi.mock('@sudobility/ui', () => ({ UI_PLATFORM: 'ios' }));
vi.mock('@sudobility/ui/canvas', async importOriginal => ({
  ...(await importOriginal<typeof import('@sudobility/ui/canvas')>()),
  // A font is loaded once the test says so, if a file was given for it.
  useCanvasFont: (family: string, source: unknown) =>
    source != null && platform.loaded.has(family),
}));

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  clearBoardImages();
  platform.loaded.clear();
});

const FILES: SudojoBoardFontSources = { regular: 11, bold: 12, cjk: 13 };
const noop = () => {};

function Space() {
  const { isLandscape, availableWidth, availableHeight } = useSudokuLayout();
  return (
    <span data-testid='space'>
      {`${availableWidth}x${availableHeight} ${isLandscape ? 'landscape' : 'portrait'}`}
    </span>
  );
}

describe('SudokuLayout (React Native rules)', () => {
  it('renders nothing until measured, and is landscape from 1.2', () => {
    const resize = mockMeasuredSize(0, 0);
    render(
      <SudokuLayout>
        <Space />
      </SudokuLayout>
    );
    expect(screen.queryByTestId('space')).toBeNull();
    resize(599, 500);
    expect(screen.getByTestId('space').textContent).toBe('599x500 portrait');
    resize(600, 500);
    expect(screen.getByTestId('space').textContent).toBe('600x500 landscape');
  });

  it("fit='width' keeps a height of its own, so it is measured while empty", () => {
    mockMeasuredSize(320, 1);
    const view = render(
      <SudokuLayout fit='width'>
        <Space />
      </SudokuLayout>
    );
    expect(screen.getByTestId('space').textContent).toBe('320x0 portrait');
    const box = view.container.firstElementChild as HTMLElement;
    expect(box.className).toContain('self-stretch');
    expect(box.style.minHeight).toBe('1px');
  });
});

describe('the board (React Native rules)', () => {
  function fontsFor(
    digitDisplay: Parameters<typeof useBoardFonts>[0],
    boardFonts?: SudojoBoardFontSources
  ) {
    let fonts: BoardFonts | null = null;
    function Probe() {
      fonts = useBoardFonts(digitDisplay);
      return null;
    }
    renderWithHost(<Probe />, { boardFonts });
    return fonts as unknown as BoardFonts;
  }

  it("writes with the host's font files once loaded, the device's until then", () => {
    const loading = fontsFor('numeric', FILES);
    expect(loading.ready).toBe(false);
    expect(loading.digitScale).toBe(0.55);
    expect(loading.digit(20, true)).toBe(`bold 20px ${SYSTEM_FAMILY.numeric}`);

    platform.loaded.add('Sudojo Roboto').add('Sudojo Roboto Bold');
    const loaded = fontsFor('numeric', FILES);
    expect(loaded.ready).toBe(true);
    expect(loaded.digit(20, true)).toBe(
      `20px "Sudojo Roboto Bold", ${SYSTEM_FAMILY.numeric}`
    );
    expect(loaded.digit(20, false)).toBe(
      `20px "Sudojo Roboto", ${SYSTEM_FAMILY.numeric}`
    );
    expect(loaded.pencil(8)).toBe(
      `8px "Sudojo Roboto", ${SYSTEM_FAMILY.numeric}`
    );
    expect(loaded.label(6)).toBe(
      `6px "Sudojo Roboto Bold", ${SYSTEM_FAMILY.numeric}`
    );
  });

  it('kanji waits for the CJK file only, and has one weight', () => {
    platform.loaded.add('Sudojo Roboto').add('Sudojo Roboto Bold');
    expect(fontsFor('kanji', FILES).ready).toBe(false);
    platform.loaded.add('Sudojo Noto Sans JP');
    const kanji = fontsFor('kanji', FILES);
    expect(kanji.ready).toBe(true);
    expect(kanji.digit(20, true)).toBe(
      `20px "Sudojo Noto Sans JP", ${SYSTEM_FAMILY.kanji}`
    );
    // Emoji digits are the system's; the labels use the CJK file.
    const emojis = fontsFor('emojis', FILES);
    expect(emojis.digit(20, false)).toBe(`20px ${SYSTEM_FAMILY.emojis}`);
    expect(emojis.label(6)).toBe(
      `6px "Sudojo Noto Sans JP", ${SYSTEM_FAMILY.kanji}`
    );
  });

  it('without font files from the host it writes with the device fonts at once', () => {
    const fonts = fontsFor('numeric');
    expect(fonts.ready).toBe(true);
    expect(fonts.digitScale).toBe(0.55);
    expect(fonts.digit(20, false)).toBe(`20px ${SYSTEM_FAMILY.numeric}`);
  });

  it('has a 1pt margin: every layer is moved in, and presses are mapped past it', () => {
    const recording = mockCanvas(vi.spyOn);
    const onCellSelect = vi.fn();
    renderWithHost(
      <SudokuCanvas
        board={playedCells()}
        selectedIndex={null}
        onCellSelect={onCellSelect}
        size={450}
        hint={{ ...CHAIN_HINT }}
        testID='board'
      />
    );
    const board = screen.getByTestId('board');
    expect(board.style.width).toBe('452px');
    expect(board.parentElement!.className).toBe('shrink-0 self-center');
    expect(recording.of('translate')).toEqual([
      [1, 1],
      [1, 1],
      [1, 1],
      [1, 1],
    ]);
    vi.spyOn(board, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      top: 0,
      width: 452,
      height: 452,
    } as DOMRect);
    fireEvent.click(board, { clientX: 50.5, clientY: 0.5 });
    expect(onCellSelect).not.toHaveBeenCalled();
    fireEvent.click(board, { clientX: 51.5, clientY: 1.5 });
    expect(onCellSelect).toHaveBeenCalledWith(1);
  });

  it('staticRender: draws once, keeps the picture of all layers and shows it, with no presses', async () => {
    mockCanvas(vi.spyOn);
    vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockReturnValue(
      'data:image/png;base64,KEPT'
    );
    const onCellSelect = vi.fn();
    const onCaptureTarget = vi.fn();
    const board = (
      <SudokuCanvas
        board={playedCells()}
        selectedIndex={null}
        onCellSelect={onCellSelect}
        size={300}
        staticRender
        onCaptureTarget={onCaptureTarget}
        testID='board'
      />
    );
    const view = renderWithHost(board);
    // First the live canvas, which takes no presses.
    const live = screen.getByTestId('board');
    expect(live.querySelectorAll('canvas')).toHaveLength(4);
    fireEvent.click(live, { clientX: 10, clientY: 10 });
    expect(onCellSelect).not.toHaveBeenCalled();

    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    const picture = screen.getByTestId('board');
    expect(picture.querySelector('canvas')).toBeNull();
    const image = picture.querySelector('img')!;
    expect(image.getAttribute('src')).toBe('data:image/png;base64,KEPT');
    expect(image.getAttribute('alt')).toBe('Sudoku puzzle');
    expect(picture.style.width).toBe('302px');
    // The capture target gives the kept picture.
    const target = onCaptureTarget.mock.lastCall![0];
    expect((await target.snapshot())?.dataUrl).toBe(
      'data:image/png;base64,KEPT'
    );

    // The same board again: the picture at once, nothing drawn.
    view.unmount();
    const draws = vi.spyOn(BOARD_LAYER_DRAW, 'digits');
    renderWithHost(board);
    expect(screen.getByTestId('board').querySelector('img')).toBeTruthy();
    expect(draws).not.toHaveBeenCalled();
  });

  it('staticRender waits for the fonts before it keeps a picture', async () => {
    mockCanvas(vi.spyOn);
    const toDataURL = vi
      .spyOn(HTMLCanvasElement.prototype, 'toDataURL')
      .mockReturnValue('data:image/png;base64,KEPT');
    renderWithHost(
      <SudokuCanvas
        board={playedCells()}
        selectedIndex={null}
        onCellSelect={noop}
        size={300}
        staticRender
        testID='board'
      />,
      { boardFonts: FILES }
    );
    await act(async () => {
      await Promise.resolve();
    });
    expect(toDataURL).not.toHaveBeenCalled();
    expect(screen.getByTestId('board').querySelector('img')).toBeNull();
  });
});

describe('the chrome (React Native rules)', () => {
  it('the hint panel gives its texts a direction', () => {
    const view = renderWithHost(
      <HintPanel
        title='عنوان'
        text='نص'
        actionSummary='x'
        totalSteps={1}
        hasNextStep={false}
        hasPreviousStep={false}
        canApply
        onNextStep={noop}
        onPreviousStep={noop}
        onApply={noop}
        onDismiss={noop}
        isRTL
      />
    );
    const boxes = view.container.querySelectorAll('[dir="rtl"]');
    expect(boxes).toHaveLength(3);
    expect(boxes[0].textContent).toBe('عنوان');
  });

  it('the confetti fills its parent, at the size it is given', () => {
    vi.useFakeTimers();
    try {
      mockCanvas(vi.spyOn);
      const view = render(
        <CompletionCelebration show width={300} height={500} />
      );
      const confetti = screen.getByTestId('sudoku-confetti');
      expect(confetti.style.width).toBe('300px');
      expect(confetti.style.height).toBe('500px');
      const area = view.container.firstElementChild as HTMLElement;
      expect(area.className).toContain('pointer-events-none');
      expect(area.getAttribute('aria-hidden')).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });
});
