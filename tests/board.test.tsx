import { afterEach, describe, expect, it, vi } from 'vitest';
import { createRef } from 'react';
import { fireEvent, screen } from '@testing-library/react';
import {
  convertSolverHintStep,
  getColorPalette,
  isConflictHintStep,
  presentBoard,
  sudokuColorToTheme,
  themeColorToCSS,
  type DigitDisplay,
  type SudokuCell,
} from '@sudobility/sudojo_lib';
import type { SolverHintStep } from '@sudobility/sudojo_types';
import { SudokuCanvas, SudokuLayoutContext } from '../src';
import type { SudokuCanvasHandle } from '../src';
import {
  BOARD_LAYER_DRAW,
  BOARD_LAYERS,
  drawBoardDigits,
  drawBoardGrid,
  drawBoardOver,
  drawBoardUnder,
  drawSudokuBoard,
  type SudokuBoardScene,
} from '../src/board/SudokuCanvas';
import { CHAIN_HINT, CONFLICT_HINT, cells, playedCells } from './fixtures';
import { mockCanvas, recordingContext } from './recording';
import { renderWithHost } from './render';

const SIZE = 450; // 50 a cell
const palette = getColorPalette(false);

function scene(
  board: SudokuCell[],
  options: {
    hint?: SolverHintStep | null;
    digitDisplay?: DigitDisplay;
    selectedIndex?: number | null;
  } = {}
): SudokuBoardScene {
  const hint = options.hint ?? null;
  const displayHint = convertSolverHintStep(hint);
  return {
    states: presentBoard({
      cells: board,
      selectedIndex: options.selectedIndex ?? null,
      showErrors: true,
      hintStep: displayHint,
      selectedDigitCells: null,
    }),
    palette,
    hinting: hint !== null,
    conflict: isConflictHintStep(displayHint),
    areas: displayHint?.areas ?? [],
    groups: displayHint?.groups ?? [],
    links: displayHint?.links ?? [],
    digitDisplay: options.digitDisplay ?? 'numeric',
    size: SIZE,
  };
}

function draw(...args: Parameters<typeof scene>) {
  const recording = recordingContext();
  drawSudokuBoard(recording.ctx, scene(...args));
  return recording;
}

describe('drawSudokuBoard', () => {
  it('fills the background first and draws the 1px grid last', () => {
    const { calls, drawn } = draw(cells());
    expect(calls[0]).toEqual(['fillStyle=', palette.systemBackground]);
    expect(calls[1]).toEqual(['fillRect', 0, 0, SIZE, SIZE]);
    expect(calls[calls.length - 1]).toEqual([
      'strokeRect',
      0.5,
      0.5,
      SIZE - 1,
      SIZE - 1,
    ]);

    // 6 thin lines each way, then 2 box dividers each way: 16 strokes.
    const strokes = drawn('stroke');
    expect(strokes).toHaveLength(16);
    expect(strokes.every(s => s.state.lineWidth === 1)).toBe(true);
    expect(
      strokes.filter(s => s.state.strokeStyle === palette.secondaryLabel)
    ).toHaveLength(12);
    expect(
      strokes.filter(s => s.state.strokeStyle === palette.label)
    ).toHaveLength(4);
    expect(drawn('strokeRect').slice(-1)[0].state.strokeStyle).toBe(
      palette.label
    );
  });

  it('draws nothing without the 81 cells or a size', () => {
    const recording = recordingContext();
    drawSudokuBoard(recording.ctx, { ...scene(cells()), states: [] });
    drawSudokuBoard(recording.ctx, { ...scene(cells()), size: 0 });
    expect(recording.calls).toEqual([]);
  });

  it('draws givens bold, inputs regular and pencilmarks small, centred', () => {
    const texts = draw(playedCells()).drawn('fillText');
    // 30 givens + 2 inputs + 3 pencilmarks.
    expect(texts).toHaveLength(35);
    expect(texts.every(t => t.state.textAlign === 'center')).toBe(true);
    expect(texts.every(t => t.state.textBaseline === 'middle')).toBe(true);

    const at = (x: number, y: number) =>
      texts.find(t => t.args[1] === x && t.args[2] === y)!;
    const given = at(25, 25);
    expect(given.args[0]).toBe('5');
    expect(given.state.font).toBe('bold 30px system-ui, sans-serif');
    expect(given.state.fillStyle).toBe(palette.label);

    const input = at(125, 25);
    expect(input.args[0]).toBe('4');
    expect(input.state.font).toBe('30px system-ui, sans-serif');

    // The wrong input is not drawn in the colour of a right one.
    const wrong = at(175, 25);
    expect(wrong.args[0]).toBe('9');
    expect(wrong.state.fillStyle).not.toBe(input.state.fillStyle);

    // Cell 5 (x 250..300): 1 top left, 2 top middle, 9 bottom right.
    const marks = texts.filter(
      t => t.state.font === '12.5px system-ui, sans-serif'
    );
    expect(marks.map(m => m.args[0])).toEqual(['1', '2', '9']);
    const third = 50 / 3;
    expect(marks[0].args[1]).toBeCloseTo(250 + third / 2);
    expect(marks[0].args[2]).toBeCloseTo(third / 2);
    expect(marks[1].args[1]).toBeCloseTo(250 + third * 1.5);
    expect(marks[2].args[1]).toBeCloseTo(250 + third * 2.5);
    expect(marks[2].args[2]).toBeCloseTo(third * 2.5);
    expect(marks[0].state.fillStyle).toBe(palette.secondaryLabel);
  });

  it('fills the selected cell at full strength without a hint', () => {
    const { drawn } = draw(cells(), { selectedIndex: 2 });
    const fills = drawn('fillRect').filter(
      f => f.args[0] === 100 && f.args[1] === 0
    );
    expect(fills).toHaveLength(1);
    expect(fills[0].args).toEqual([100, 0, 50, 50]);
    expect(fills[0].state.globalAlpha).toBeUndefined();
  });

  it('draws the digit display modes with a face that has the glyphs', () => {
    const kanji = draw(cells(), { digitDisplay: 'kanji' }).drawn('fillText');
    expect(kanji[0].args[0]).toBe('五');
    expect(String(kanji[0].state.font)).toMatch(/^bold 30px "Hiragino Sans", /);

    const emoji = draw(cells(), { digitDisplay: 'emojis' }).drawn('fillText');
    expect(emoji[0].args[0]).not.toBe('5');
    expect(String(emoji[0].state.font)).toContain('"Apple Color Emoji"');
  });

  it('tints and fades a wrong emoji digit, which cannot change colour', () => {
    const { drawn, of } = draw(playedCells(), { digitDisplay: 'emojis' });
    expect(of('roundRect')).toEqual([[150, 0, 50, 50, 2]]);
    const tint = drawn('fill')[0];
    expect(tint.state.fillStyle).toBe(palette.systemRed);
    expect(tint.state.globalAlpha).toBe(0.15);
    const texts = drawn('fillText');
    const wrong = texts.find(t => t.args[1] === 175 && t.args[2] === 25)!;
    expect(wrong.state.globalAlpha).toBe(0.4);
    const right = texts.find(t => t.args[1] === 125 && t.args[2] === 25)!;
    expect(right.state.globalAlpha).toBeUndefined();
  });

  it('dials hint cell fills down to 20%', () => {
    const { drawn } = draw(playedCells(), { hint: CHAIN_HINT });
    // Row 0 is a hint area: its cells are filled, translucent.
    const rowFills = drawn('fillRect').filter(
      f => f.args[1] === 0 && f.args[2] === 50 && f.state.globalAlpha === 0.2
    );
    expect(rowFills.length).toBeGreaterThanOrEqual(9);
  });

  it('draws group fills, outer outlines and stacked rounded labels', () => {
    const { drawn, of, calls } = draw(playedCells(), { hint: CHAIN_HINT });
    // The colours are sudojo_lib's: a solver colour maps to a theme colour.
    const [blue, green] = convertSolverHintStep(CHAIN_HINT)!.groups!.map(
      group => themeColorToCSS(palette, group.color)
    );
    expect(blue).not.toBe(green);

    // Group A: cells 5 and 6, side by side: 6 outer edges of 3px (the shared
    // edge is not drawn). Group B: cells 5 and 15, apart: 8 edges.
    const outline = drawn('stroke').filter(s => s.state.lineWidth === 3);
    expect(outline.filter(s => s.state.strokeStyle === blue)).toHaveLength(6);
    expect(outline.filter(s => s.state.strokeStyle === green)).toHaveLength(8);

    // Each label: a translucent rounded tag, then the name clipped to it.
    const tagHeight = 50 * 0.15 + 4;
    expect(of('roundRect')).toEqual([
      [252, 2, 5 * 6 + 6, tagHeight, 3],
      // The second group starts at the same cell: stacked under the first.
      [252, 2 + tagHeight + 1, 5 * 6 + 6, tagHeight, 3],
    ]);
    const tagFills = drawn('fill');
    expect(tagFills).toHaveLength(2);
    expect(tagFills[0].state.globalAlpha).toBe(0.85);
    expect(tagFills[0].state.fillStyle).toBe(palette.systemBackground);
    expect(of('clip')).toHaveLength(2);
    expect(of('rect')[0]).toEqual([252, 2, 36, tagHeight]);

    const labels = drawn('fillText').filter(
      t => t.state.textBaseline === 'top'
    );
    expect(labels.map(l => l.args)).toEqual([
      ['ALS A', 255, 4],
      ['ALS B', 255, 4 + tagHeight + 1],
    ]);
    expect(labels[0].state.font).toBe('bold 7.5px system-ui, sans-serif');
    expect(labels[0].state.fillStyle).toBe(blue);
    expect(labels[1].state.fillStyle).toBe(green);
    expect(labels[0].state.textAlign).toBe('left');

    // Labels come after the digits and before the links.
    const names = calls.map(c => (c[0] === 'fillText' ? String(c[1]) : c[0]));
    const lastDigit = names.reduce(
      (last, name, index) => (/^\d$/.test(name) ? index : last),
      -1
    );
    expect(lastDigit).toBeLessThan(names.indexOf('ALS A'));
    expect(names.indexOf('ALS B')).toBeLessThan(names.indexOf('setLineDash'));
  });

  it('draws strong links solid and weak links dashed, to digit or mark', () => {
    const { drawn, calls } = draw(playedCells(), { hint: CHAIN_HINT });
    const links = drawn('stroke').filter(s => s.state.lineWidth === 2);
    expect(links).toHaveLength(2);
    expect(links.every(l => l.state.strokeStyle === palette.systemPurple)).toBe(
      true
    );
    expect(links[0].state.lineDash).toEqual([]);
    expect(links[1].state.lineDash).toEqual([5, 5]);

    // The strong link: from the digit at cell 0 (its centre) to pencilmark 9
    // of cell 5.
    const after = calls.slice(calls.findIndex(c => c[0] === 'setLineDash'));
    const start = after.find(c => c[0] === 'moveTo')!;
    const end = after.find(c => c[0] === 'lineTo')!;
    const third = 50 / 3;
    expect(start.slice(1)).toEqual([25, 25]);
    expect(end[1]).toBeCloseTo(250 + third * 2.5);
    expect(end[2]).toBeCloseTo(third * 2.5);
  });

  it('outlines the houses of a conflict hint and leaves its links out', () => {
    const { drawn, of } = draw(playedCells(), { hint: CONFLICT_HINT });
    const houses = drawn('strokeRect').filter(s => s.state.lineWidth === 2);
    // The gray row has no hint colour: no outline.
    expect(houses.map(h => h.args)).toEqual([
      [0, 0, 50, 450],
      [150, 150, 150, 150],
    ]);
    const areas = convertSolverHintStep(CONFLICT_HINT)!.areas!;
    expect(houses.map(h => h.state.strokeStyle)).toEqual(
      areas
        .slice(0, 2)
        .map(area => themeColorToCSS(palette, sudokuColorToTheme(area.color)))
    );
    // No link line: only the 16 grid strokes.
    expect(drawn('stroke')).toHaveLength(16);
    expect(of('setLineDash')).toEqual([]);
  });
});

describe('the board as layers', () => {
  const record = (
    draw: typeof drawSudokuBoard,
    ...args: Parameters<typeof scene>
  ) => {
    const recording = recordingContext();
    draw(recording.ctx, scene(...args));
    return recording;
  };

  it('the four layers, bottom first, are the whole drawing call for call', () => {
    for (const args of [
      [playedCells(), { selectedIndex: 2 }],
      [playedCells(), { hint: CHAIN_HINT }],
      [playedCells(), { hint: CONFLICT_HINT }],
      [playedCells(), { digitDisplay: 'emojis' }],
    ] as Parameters<typeof scene>[]) {
      const whole = record(drawSudokuBoard, ...args).calls;
      const parts = [
        drawBoardUnder,
        drawBoardDigits,
        drawBoardOver,
        drawBoardGrid,
      ].flatMap(draw => record(draw, ...args).calls);
      expect(parts).toEqual(whole);
    }
    expect([...BOARD_LAYERS]).toEqual(['under', 'digits', 'over', 'grid']);
  });

  it('keeps the order: fills under the digits, labels and links over them, the grid on top', () => {
    const under = record(drawBoardUnder, playedCells(), { hint: CHAIN_HINT });
    // The background, cell fills, group fills and outlines; no text.
    expect(under.calls[1]).toEqual(['fillRect', 0, 0, SIZE, SIZE]);
    expect(under.of('fillText')).toEqual([]);
    expect(
      under.drawn('stroke').every(stroke => stroke.state.lineWidth === 3)
    ).toBe(true);

    const digits = record(drawBoardDigits, playedCells(), { hint: CHAIN_HINT });
    expect(digits.of('fillText')).toHaveLength(35);
    // Nothing but text: the layer is see-through over the fills.
    expect(digits.of('fillRect')).toEqual([]);
    expect(digits.of('stroke')).toEqual([]);

    const over = record(drawBoardOver, playedCells(), { hint: CHAIN_HINT });
    expect(over.of('fillText').map(call => call[0])).toEqual([
      'ALS A',
      'ALS B',
    ]);
    expect(over.drawn('stroke')).toHaveLength(2);
    expect(
      over.drawn('stroke').every(stroke => stroke.state.lineWidth === 2)
    ).toBe(true);

    const grid = record(drawBoardGrid, playedCells(), { hint: CHAIN_HINT });
    expect(grid.drawn('stroke')).toHaveLength(16);
    expect(grid.of('fillRect')).toEqual([]);
    expect(grid.of('fillText')).toEqual([]);
  });

  it('a board without a hint has nothing between the digits and the grid', () => {
    expect(record(drawBoardOver, playedCells()).calls).toEqual([]);
  });
});

describe('SudokuCanvas', () => {
  afterEach(() => vi.restoreAllMocks());
  const noop = () => {};

  /** Counts the paints of each layer from here on. */
  const spyOnLayers = () => ({
    under: vi.spyOn(BOARD_LAYER_DRAW, 'under'),
    digits: vi.spyOn(BOARD_LAYER_DRAW, 'digits'),
    over: vi.spyOn(BOARD_LAYER_DRAW, 'over'),
    grid: vi.spyOn(BOARD_LAYER_DRAW, 'grid'),
  });
  const paints = (spies: ReturnType<typeof spyOnLayers>) => ({
    under: spies.under.mock.calls.length,
    digits: spies.digits.mock.calls.length,
    over: spies.over.mock.calls.length,
    grid: spies.grid.mock.calls.length,
  });

  it('paints each layer once, on a canvas of its own, bottom first', () => {
    mockCanvas(vi.spyOn);
    const spies = spyOnLayers();
    const order: string[] = [];
    for (const name of BOARD_LAYERS) {
      spies[name].mockImplementation(() => void order.push(name));
    }
    renderWithHost(
      <SudokuCanvas
        board={playedCells()}
        selectedIndex={null}
        onCellSelect={noop}
        size={SIZE}
      />
    );
    expect(order).toEqual(['under', 'digits', 'over', 'grid']);
    const board = screen.getByLabelText('Sudoku puzzle');
    expect(
      Array.from(board.querySelectorAll('[data-layer]')).map(layer =>
        layer.getAttribute('data-layer')
      )
    ).toEqual(['under', 'digits', 'over', 'grid']);
    expect(board.querySelectorAll('canvas')).toHaveLength(4);
  });

  it('moving the selection paints the layer under the digits, and no other', () => {
    const recording = mockCanvas(vi.spyOn);
    const cellsNow = playedCells();
    const board = (selectedIndex: number | null) => (
      <SudokuCanvas
        board={cellsNow}
        selectedIndex={selectedIndex}
        onCellSelect={noop}
        size={SIZE}
      />
    );
    const view = renderWithHost(board(null));
    const spies = spyOnLayers();
    recording.calls.length = 0;

    view.rerender(board(40));
    expect(paints(spies)).toEqual({ under: 1, digits: 0, over: 0, grid: 0 });
    // One surface was cleared and drawn: no digit, no grid line.
    expect(recording.of('clearRect')).toHaveLength(1);
    expect(recording.of('fillText')).toEqual([]);
    expect(recording.of('stroke')).toEqual([]);
    // The selected cell's fill is in it.
    expect(recording.of('fillRect')).toContainEqual([200, 200, 50, 50]);

    // The same selection again paints nothing at all.
    view.rerender(board(40));
    expect(paints(spies)).toEqual({ under: 1, digits: 0, over: 0, grid: 0 });
  });

  it('a hint paints the hint layers and leaves the digits and the grid', () => {
    mockCanvas(vi.spyOn);
    const cellsNow = playedCells();
    const board = (hint: SolverHintStep | null) => (
      <SudokuCanvas
        board={cellsNow}
        selectedIndex={null}
        onCellSelect={noop}
        size={SIZE}
        hint={hint}
      />
    );
    const view = renderWithHost(board(null));
    const spies = spyOnLayers();
    view.rerender(board(CHAIN_HINT));
    const after = paints(spies);
    expect(after.under).toBe(1);
    expect(after.over).toBe(1);
    expect(after.grid).toBe(0);
  });

  it('a new digit paints the digits and never the grid', () => {
    mockCanvas(vi.spyOn);
    const board = (cellsNow: SudokuCell[]) => (
      <SudokuCanvas
        board={cellsNow}
        selectedIndex={null}
        onCellSelect={noop}
        size={SIZE}
      />
    );
    const view = renderWithHost(board(cells()));
    const spies = spyOnLayers();
    view.rerender(board(playedCells()));
    const after = paints(spies);
    expect(after.digits).toBe(1);
    expect(after.over).toBe(0);
    expect(after.grid).toBe(0);
  });

  it('draws the board through the shared canvas, at the given size', () => {
    const recording = mockCanvas(vi.spyOn);
    renderWithHost(
      <SudokuCanvas
        board={playedCells()}
        selectedIndex={null}
        onCellSelect={noop}
        size={SIZE}
      />
    );
    const canvas = screen.getByLabelText('Sudoku puzzle');
    expect(canvas.getAttribute('role')).toBe('img');
    expect(canvas.style.width).toBe('450px');
    expect(canvas.style.height).toBe('450px');
    expect(recording.of('fillText')).toHaveLength(35);
    expect(recording.of('fillRect')[0]).toEqual([0, 0, SIZE, SIZE]);
    expect(recording.calls[recording.calls.length - 2]).toEqual([
      'strokeRect',
      0.5,
      0.5,
      SIZE - 1,
      SIZE - 1,
    ]);
  });

  it('gives a picture of the board, every layer in it, through its ref', async () => {
    const recording = mockCanvas(vi.spyOn);
    vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockReturnValue(
      'data:image/png;base64,AAAA'
    );
    const board = createRef<SudokuCanvasHandle>();
    renderWithHost(
      <SudokuCanvas
        ref={board}
        board={playedCells()}
        selectedIndex={null}
        onCellSelect={noop}
        size={SIZE}
      />
    );
    const picture = await board.current!.snapshot();
    expect(picture?.dataUrl).toBe('data:image/png;base64,AAAA');
    expect(picture?.width).toBeGreaterThanOrEqual(SIZE);
    // The four layers drawn onto one picture, bottom first.
    const layers = Array.from(
      screen.getByLabelText('Sudoku puzzle').querySelectorAll('canvas')
    );
    expect(recording.of('drawImage').map(call => call[0])).toEqual(layers);
  });

  it('takes its size from the layout when none is given', () => {
    mockCanvas(vi.spyOn);
    renderWithHost(
      <SudokuLayoutContext.Provider
        value={{ isLandscape: true, availableWidth: 640, availableHeight: 361 }}
      >
        <SudokuCanvas
          board={cells()}
          selectedIndex={null}
          onCellSelect={noop}
        />
      </SudokuLayoutContext.Provider>
    );
    const canvas = screen.getByLabelText('Sudoku puzzle');
    expect(canvas.style.width).toBe('361px');
  });

  it('uses the dark palette and redraws when the board changes', () => {
    const recording = mockCanvas(vi.spyOn);
    const board = (cellsNow: SudokuCell[]) => (
      <SudokuCanvas
        board={cellsNow}
        selectedIndex={null}
        onCellSelect={noop}
        size={SIZE}
        isDarkMode
        boardAriaLabel='Board'
      />
    );
    const view = renderWithHost(board(cells()));
    expect(recording.calls).toContainEqual([
      'fillStyle=',
      getColorPalette(true).systemBackground,
    ]);
    expect(recording.of('fillText')).toHaveLength(30);
    recording.calls.length = 0;
    view.rerender(board(playedCells()));
    expect(recording.of('fillText')).toHaveLength(35);
    expect(screen.getByLabelText('Board')).toBeTruthy();
  });

  it('reports the cell that was pressed', () => {
    mockCanvas(vi.spyOn);
    const onCellSelect = vi.fn();
    renderWithHost(
      <SudokuCanvas
        board={cells()}
        selectedIndex={null}
        onCellSelect={onCellSelect}
        size={SIZE}
      />
    );
    const canvas = screen.getByLabelText('Sudoku puzzle');
    vi.spyOn(canvas, 'getBoundingClientRect').mockReturnValue({
      left: 10,
      top: 20,
      width: SIZE,
      height: SIZE,
    } as DOMRect);
    // Column 3, row 2.
    fireEvent.click(canvas, { clientX: 10 + 175, clientY: 20 + 125 });
    expect(onCellSelect).toHaveBeenCalledWith(2 * 9 + 3);
  });

  it('hands out what takes its picture, and null when it goes', async () => {
    mockCanvas(vi.spyOn);
    vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockReturnValue(
      'data:image/png;base64,BBBB'
    );
    const onCaptureTarget = vi.fn();
    const view = renderWithHost(
      <SudokuCanvas
        board={cells()}
        selectedIndex={null}
        onCellSelect={noop}
        size={SIZE}
        onCaptureTarget={onCaptureTarget}
      />
    );
    expect(onCaptureTarget).toHaveBeenCalledTimes(1);
    const target = onCaptureTarget.mock.calls[0][0];
    expect((await target.snapshot())?.dataUrl).toBe(
      'data:image/png;base64,BBBB'
    );
    // The same target as long as the board is shown.
    view.rerender(
      <SudokuCanvas
        board={playedCells()}
        selectedIndex={3}
        onCellSelect={noop}
        size={SIZE}
        onCaptureTarget={onCaptureTarget}
      />
    );
    expect(onCaptureTarget).toHaveBeenCalledTimes(1);
    view.unmount();
    expect(onCaptureTarget).toHaveBeenLastCalledWith(null);
  });

  it('renders nothing without a size, and hands out no capture target', () => {
    const onCaptureTarget = vi.fn();
    const view = renderWithHost(
      <SudokuCanvas
        board={cells()}
        selectedIndex={null}
        onCellSelect={noop}
        onCaptureTarget={onCaptureTarget}
      />
    );
    expect(view.container.querySelector('canvas')).toBeNull();
    expect(onCaptureTarget).not.toHaveBeenCalled();
  });
});
