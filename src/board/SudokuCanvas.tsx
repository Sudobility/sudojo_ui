/**
 * The Sudoku board: one drawing, made with canvas 2D calls through
 * `@sudobility/ui/canvas`, for every platform (the HTML canvas on the web,
 * Skia on iOS, Android and macOS, Direct2D on Windows).
 *
 * Draw order: background → cell fills (20% while a hint shows) → cell
 * borders (30%) → house outlines (conflict hints) → group fills (20%) and
 * 3px outlines → digits and pencilmarks → group labels → links (purple;
 * weak ones dashed) → the 1px grid.
 *
 * The board is a `LayeredCanvas` of four layers, cut where that order lets
 * it be cut, so that what changes often is painted alone:
 * `under` (background to group outlines: selection, highlights, hint cells),
 * `digits` (digits and pencilmarks), `over` (group labels, links) and
 * `grid`. Selecting a cell paints `under` only.
 *
 * What differs by platform, as each board always was: the fonts (the
 * device's on the web, the host's font files on React Native) and, on React
 * Native, a 1pt margin so strokes on the edge are not cut, a conflict link
 * drawn red and dashed, and `staticRender`.
 */
import {
  forwardRef,
  memo,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  computeSelectedDigitCells,
  convertSolverHintStep,
  displayDigit,
  getColorPalette,
  isConflictHintStep,
  presentBoard,
  sudokuColorToTheme,
  themeColorToCSS,
  ThemeColor,
  type CellDisplayState,
  type DigitDisplay,
  type DisplayCellGroup,
  type DisplayLink,
  type HintArea,
  type SudokuCell,
  type UIColorPalette,
} from '@sudobility/sudojo_lib';
import type { SolverHintStep } from '@sudobility/sudojo_types';
import { UI_PLATFORM } from '@sudobility/ui';
import { Box, Image } from '@sudobility/ui/components';
import {
  LayeredCanvas,
  type CanvasContext2D,
  type CanvasLayerDraw,
  type CanvasLayerSpec,
  type CanvasPointerEvent,
  type CanvasSnapshot,
  type LayeredCanvasHandle,
} from '@sudobility/ui/canvas';
import { useSudokuLayout } from '../game/SudokuLayoutContext';
import { useTexts } from '../host';
import {
  BOARD_IMAGE_CACHE_SUPPORTED,
  boardImageKey,
  peekBoardImage,
  resolveBoardImage,
} from './boardImageCache';
import { systemBoardFonts, useBoardFonts, type BoardFonts } from './boardFonts';

const NATIVE = UI_PLATFORM !== 'web';

/**
 * React Native: a margin around the grid, so a thick stroke on the board's
 * edge (a group's outline, a house's) is not cut by the canvas.
 */
const GRID_PADDING = NATIVE ? 1 : 0;

/** What the board draws from, in board coordinates (one unit is a point). */
export interface SudokuBoardScene {
  /** The 81 cells, from sudojo_lib's `presentBoard`. Fewer draws nothing. */
  states: readonly CellDisplayState[];
  palette: UIColorPalette;
  /** A hint is showing: cell fills and borders are dialled down. */
  hinting: boolean;
  /** Conflict hint: houses outlined, conflict links left out. */
  conflict: boolean;
  areas: readonly HintArea[];
  groups: readonly DisplayCellGroup[];
  links: readonly DisplayLink[];
  digitDisplay: DigitDisplay;
  /** The board's side. */
  size: number;
  /** The fonts. Left out: the device's (`systemBoardFonts`). */
  fonts?: BoardFonts;
  /**
   * How a conflict link is drawn outside a conflict hint: `'red'` is red
   * and dashed 4/3 (React Native), left out it is drawn as a strong link
   * (the web).
   */
  conflictLinks?: 'red';
}

const PENCIL_SCALE = 0.25;
const LABEL_SCALE = 0.15;

/**
 * A colour that paints nothing. sudojo_lib writes "no colour" as
 * `#00000000`, so a cell without a fill would otherwise cost a call each.
 */
function invisible(color: string): boolean {
  return (
    color === 'transparent' ||
    (color.length === 9 && color.startsWith('#') && color.endsWith('00'))
  );
}

function colorOf(
  palette: UIColorPalette,
  themeColor: ThemeColor | null,
  fallback: string
): string {
  return themeColorToCSS(palette, themeColor) ?? fallback;
}

/** A wrong digit, which an emoji cannot show by its colour. */
function fadedEmoji(state: CellDisplayState, display: DigitDisplay): boolean {
  return display === 'emojis' && state.textColor === ThemeColor.ERROR;
}

/** Nothing can be drawn without the 81 cells and a size. */
function drawable(scene: SudokuBoardScene): boolean {
  return scene.states.length === 81 && scene.size > 0;
}

/** The measures and helpers every part of the drawing uses. */
function tools(ctx: CanvasContext2D, scene: SudokuBoardScene) {
  const cellSize = scene.size / 9;
  return {
    cellSize,
    boxSize: scene.size / 3,
    third: cellSize / 3,
    fonts: scene.fonts ?? systemBoardFonts(scene.digitDisplay),
    cellX: (index: number) => (index % 9) * cellSize,
    cellY: (index: number) => Math.floor(index / 9) * cellSize,
    line: (x1: number, y1: number, x2: number, y2: number) => {
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    },
  };
}

/**
 * The names of the board's layers, bottom first. Each is one part of the
 * drawing (`BOARD_LAYER_DRAW`); drawn in this order on one surface they are
 * `drawSudokuBoard`.
 */
export const BOARD_LAYERS = ['under', 'digits', 'over', 'grid'] as const;
export type BoardLayerName = (typeof BOARD_LAYERS)[number];

/**
 * The `under` layer, everything below the digits: the background, cell
 * fills and borders (selection, same-digit highlight, hint cells), a
 * conflict hint's house outlines, group fills and outlines, and the tint
 * under a wrong emoji digit.
 */
export function drawBoardUnder(
  ctx: CanvasContext2D,
  scene: SudokuBoardScene
): void {
  if (!drawable(scene)) return;
  const { states, palette, size, digitDisplay } = scene;
  const { cellSize, cellX, cellY, line } = tools(ctx, scene);

  // Background.
  ctx.fillStyle = palette.systemBackground;
  ctx.fillRect(0, 0, size, size);

  // Cell backgrounds and borders, dialled down while a hint shows.
  for (const state of states) {
    const x = cellX(state.index);
    const y = cellY(state.index);
    const background = colorOf(
      palette,
      state.backgroundColor,
      palette.systemBackground
    );
    if (background !== palette.systemBackground && !invisible(background)) {
      ctx.save();
      if (scene.hinting) ctx.globalAlpha = 0.2;
      ctx.fillStyle = background;
      ctx.fillRect(x, y, cellSize, cellSize);
      ctx.restore();
    }
    // A border colour the palette has no entry for draws nothing.
    const border = state.borderColor
      ? colorOf(palette, state.borderColor, '')
      : '';
    if (border) {
      ctx.save();
      if (scene.hinting) ctx.globalAlpha = 0.3;
      ctx.strokeStyle = border;
      ctx.lineWidth = 3;
      ctx.strokeRect(x + 1.5, y + 1.5, cellSize - 3, cellSize - 3);
      ctx.restore();
    }
  }

  // House outlines for a conflict hint. An area whose solver colour is not
  // a hint colour has none.
  if (scene.conflict) {
    for (const area of scene.areas) {
      const color = themeColorToCSS(palette, sudokuColorToTheme(area.color));
      if (!color) continue;
      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      if (area.type === 'row') {
        ctx.strokeRect(0, area.index * cellSize, 9 * cellSize, cellSize);
      } else if (area.type === 'column') {
        ctx.strokeRect(area.index * cellSize, 0, cellSize, 9 * cellSize);
      } else {
        ctx.strokeRect(
          (area.index % 3) * 3 * cellSize,
          Math.floor(area.index / 3) * 3 * cellSize,
          3 * cellSize,
          3 * cellSize
        );
      }
      ctx.restore();
    }
  }

  // Cell groups, behind the cell content so a fill does not cover the
  // pencilmarks: a translucent fill, and an outline along the edges no other
  // member shares. `globalAlpha`, not an alpha suffix: palette colours may
  // already carry one, and a canvas ignores an invalid colour.
  for (const group of scene.groups) {
    const color = colorOf(palette, group.color, palette.systemPurple);
    const members = new Set(group.cellIndices);
    ctx.save();
    ctx.globalAlpha = 0.2;
    ctx.fillStyle = color;
    for (const index of group.cellIndices) {
      ctx.fillRect(cellX(index), cellY(index), cellSize, cellSize);
    }
    ctx.restore();
    ctx.strokeStyle = color;
    ctx.lineWidth = 3;
    for (const index of group.cellIndices) {
      const row = Math.floor(index / 9);
      const col = index % 9;
      const x = col * cellSize;
      const y = row * cellSize;
      if (row === 0 || !members.has(index - 9)) line(x, y, x + cellSize, y);
      if (row === 8 || !members.has(index + 9)) {
        line(x, y + cellSize, x + cellSize, y + cellSize);
      }
      if (col === 0 || !members.has(index - 1)) line(x, y, x, y + cellSize);
      if (col === 8 || !members.has(index + 1)) {
        line(x + cellSize, y, x + cellSize, y + cellSize);
      }
    }
  }

  // A wrong emoji digit cannot turn red: it gets a red tint instead (and is
  // drawn faded).
  if (digitDisplay === 'emojis') {
    for (const state of states) {
      if (state.digit === null || !fadedEmoji(state, digitDisplay)) continue;
      ctx.save();
      ctx.globalAlpha = 0.15;
      ctx.fillStyle = palette.systemRed;
      ctx.beginPath();
      ctx.roundRect(
        cellX(state.index),
        cellY(state.index),
        cellSize,
        cellSize,
        2
      );
      ctx.fill();
      ctx.restore();
    }
  }
}

/** The `digits` layer: digits and pencilmarks, on top of the group fills. */
export function drawBoardDigits(
  ctx: CanvasContext2D,
  scene: SudokuBoardScene
): void {
  if (!drawable(scene)) return;
  const { states, palette, digitDisplay } = scene;
  const { cellSize, third, fonts, cellX, cellY } = tools(ctx, scene);
  {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const state of states) {
      const x = cellX(state.index);
      const y = cellY(state.index);
      if (state.digit !== null) {
        const faded = fadedEmoji(state, digitDisplay);
        if (faded) {
          ctx.save();
          ctx.globalAlpha = 0.4;
        }
        ctx.fillStyle = colorOf(palette, state.textColor, palette.label);
        ctx.font = fonts.digit(cellSize * fonts.digitScale, state.isGiven);
        ctx.fillText(
          displayDigit(state.digit, digitDisplay),
          x + cellSize / 2,
          y + cellSize / 2
        );
        if (faded) ctx.restore();
      } else if (state.pencilmarks.length > 0) {
        ctx.font = fonts.pencil(cellSize * PENCIL_SCALE);
        for (const mark of state.pencilmarks) {
          ctx.fillStyle = colorOf(palette, mark.color, palette.secondaryLabel);
          ctx.fillText(
            displayDigit(mark.digit, digitDisplay),
            x + (((mark.digit - 1) % 3) + 0.5) * third,
            y + (Math.floor((mark.digit - 1) / 3) + 0.5) * third
          );
        }
      }
    }
  }
}

/**
 * The `over` layer, between the digits and the grid: group labels and chain
 * links.
 */
export function drawBoardOver(
  ctx: CanvasContext2D,
  scene: SudokuBoardScene
): void {
  if (!drawable(scene)) return;
  const { states, palette } = scene;
  const { cellSize, third, fonts, cellX, cellY, line } = tools(ctx, scene);

  // Group labels, over the cell content so they stay readable: a translucent
  // rounded tag at each group's first cell, stacked when several groups
  // start there, the name clipped to the tag.
  if (scene.groups.length > 0) {
    const fontSize = cellSize * LABEL_SCALE;
    const padX = 3;
    const padY = 2;
    const tagHeight = fontSize + padY * 2;
    const maxTextWidth = cellSize * 0.6;
    const stacked: Record<number, number> = {};
    for (const group of scene.groups) {
      if (!group.name || group.cellIndices.length === 0) continue;
      const first = Math.min(...group.cellIndices);
      const stack = stacked[first] ?? 0;
      stacked[first] = stack + 1;
      ctx.font = fonts.label(fontSize);
      const textWidth = Math.min(
        ctx.measureText(group.name).width,
        maxTextWidth
      );
      const tagX = cellX(first) + 2;
      const tagY = cellY(first) + 2 + stack * (tagHeight + 1);
      const tagWidth = textWidth + padX * 2;
      ctx.save();
      ctx.globalAlpha = 0.85;
      ctx.fillStyle = palette.systemBackground;
      ctx.beginPath();
      ctx.roundRect(tagX, tagY, tagWidth, tagHeight, 3);
      ctx.fill();
      ctx.restore();
      ctx.save();
      ctx.beginPath();
      ctx.rect(tagX, tagY, tagWidth, tagHeight);
      ctx.clip();
      ctx.fillStyle = colorOf(palette, group.color, palette.systemPurple);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText(group.name, tagX + padX, tagY + padY);
      ctx.restore();
    }
  }

  // Chain links, over the cells and under the grid: solid for a strong link,
  // dashed for a weak one, from a digit's centre or from the pencilmark the
  // link is about. A conflict hint's own links are not drawn: its coloured
  // digits and house outlines carry the meaning.
  for (const link of scene.links) {
    if (scene.conflict && link.type === 'conflict') continue;
    const markRow = Math.floor((link.digit - 1) / 3);
    const markCol = (link.digit - 1) % 3;
    const point = (index: number) =>
      states[index]?.digit !== null
        ? { x: cellX(index) + cellSize / 2, y: cellY(index) + cellSize / 2 }
        : {
            x: cellX(index) + (markCol + 0.5) * third,
            y: cellY(index) + (markRow + 0.5) * third,
          };
    const from = point(link.fromIndex);
    const to = point(link.toIndex);
    const red = link.type === 'conflict' && scene.conflictLinks === 'red';
    ctx.strokeStyle = red ? palette.systemRed : palette.systemPurple;
    ctx.lineWidth = 2;
    ctx.setLineDash(red ? [4, 3] : link.type === 'weak' ? [5, 5] : []);
    line(from.x, from.y, to.x, to.y);
    ctx.setLineDash([]);
  }
}

/**
 * The `grid` layer, over everything: thin lines between cells, then the box
 * dividers and the outer border, all 1px.
 */
export function drawBoardGrid(
  ctx: CanvasContext2D,
  scene: SudokuBoardScene
): void {
  if (!drawable(scene)) return;
  const { palette, size } = scene;
  const { cellSize, boxSize, line } = tools(ctx, scene);
  ctx.lineWidth = 1;
  ctx.strokeStyle = palette.secondaryLabel;
  for (const i of [1, 2, 4, 5, 7, 8]) {
    line(i * cellSize, 0, i * cellSize, size);
    line(0, i * cellSize, size, i * cellSize);
  }
  ctx.strokeStyle = palette.label;
  for (const i of [1, 2]) {
    line(i * boxSize, 0, i * boxSize, size);
    line(0, i * boxSize, size, i * boxSize);
  }
  ctx.strokeRect(0.5, 0.5, size - 1, size - 1);
}

/** What draws each layer. */
export const BOARD_LAYER_DRAW: Record<
  BoardLayerName,
  (ctx: CanvasContext2D, scene: SudokuBoardScene) => void
> = {
  under: drawBoardUnder,
  digits: drawBoardDigits,
  over: drawBoardOver,
  grid: drawBoardGrid,
};

/** The whole board on one surface: the layers, bottom first. */
export function drawSudokuBoard(
  ctx: CanvasContext2D,
  scene: SudokuBoardScene
): void {
  for (const layer of BOARD_LAYERS) BOARD_LAYER_DRAW[layer](ctx, scene);
}

/**
 * `value`, or the value kept from an earlier render while `signature` holds
 * the same items: what a layer is drawn from keeps its identity (and the
 * layer its picture) when a render changed nothing the layer shows.
 */
function useKept<T>(value: T, signature: readonly unknown[]): T {
  const kept = useRef<{ value: T; signature: readonly unknown[] } | null>(null);
  const last = kept.current;
  if (
    !last ||
    last.signature.length !== signature.length ||
    signature.some((item, index) => item !== last.signature[index])
  ) {
    kept.current = { value, signature };
  }
  return kept.current!.value;
}

const NO_AREAS: readonly HintArea[] = [];
const NO_GROUPS: readonly DisplayCellGroup[] = [];
const NO_LINKS: readonly DisplayLink[] = [];

/** What takes a picture of the board (`onCaptureTarget`, and a `ref`). */
export interface SudokuBoardCapture {
  /**
   * The board as a PNG, at the screen's density, every layer in it. `null`
   * where the canvas cannot read its pixels back (Windows).
   */
  snapshot(): Promise<CanvasSnapshot | null>;
}

export interface SudokuCanvasProps {
  board: SudokuCell[];
  selectedIndex: number | null;
  onCellSelect: (index: number) => void;
  /**
   * The board's side, in CSS pixels / points. Left out: what the enclosing
   * `SudokuLayout` measured (its width, or the smaller of width and height).
   * Nothing is drawn at 0.
   */
  size?: number;
  showErrors?: boolean;
  hint?: SolverHintStep | null;
  /** Draw with sudojo_lib's dark palette. The canvas does not see the theme. */
  isDarkMode?: boolean;
  digitDisplay?: DigitDisplay;
  /** The board's accessible name. Default: the `game.boardLabel` text. */
  boardAriaLabel?: string;
  /**
   * Receives what takes a picture of the board (`target.snapshot()`, the
   * same on every platform) once the board is shown, and `null` when it
   * goes away. Pass a stable function.
   */
  onCaptureTarget?: (target: SudokuBoardCapture | null) => void;
  /**
   * Draw the board once, keep the picture and show that instead of a live
   * canvas: for read-only boards stacked in a scroll view (a walkthrough),
   * where a live canvas each makes scrolling stutter. Presses are not
   * handled in this mode. iOS and Android only; elsewhere, and if the
   * picture cannot be made, the live canvas is used.
   */
  staticRender?: boolean;
  testID?: string;
}

/** What a `ref` on the board gives. */
export type SudokuCanvasHandle = SudokuBoardCapture;

const SudokuCanvasInner = forwardRef<SudokuCanvasHandle, SudokuCanvasProps>(
  function SudokuCanvas(
    {
      board,
      selectedIndex,
      onCellSelect,
      size: sizeProp,
      showErrors = true,
      hint = null,
      isDarkMode = false,
      digitDisplay = 'numeric',
      boardAriaLabel,
      onCaptureTarget,
      staticRender = false,
      testID,
    },
    ref
  ) {
    const texts = useTexts().game;
    const canvas = useRef<LayeredCanvasHandle>(null);
    // The picture shown in place of the canvas (`staticRender`), if any.
    const shownPicture = useRef<CanvasSnapshot | null>(null);
    const capture = useMemo<SudokuBoardCapture>(
      () => ({
        snapshot: async () =>
          shownPicture.current ?? (await canvas.current?.snapshot()) ?? null,
      }),
      []
    );
    useImperativeHandle(ref, () => capture, [capture]);
    const space = useSudokuLayout();
    const size =
      sizeProp ??
      Math.floor(
        space.availableHeight > 0
          ? Math.min(space.availableWidth, space.availableHeight)
          : space.availableWidth
      );
    const palette = useMemo(() => getColorPalette(isDarkMode), [isDarkMode]);
    const fonts = useBoardFonts(digitDisplay);

    // The solver hint (actions, areas, cells, links, groups) in display form.
    // Unknown solver colours become null and fall back to presenter defaults.
    const displayHint = useMemo(() => convertSolverHintStep(hint), [hint]);

    // Cells holding the selected cell's digit (a given or a correct input).
    const selectedDigitCells = useMemo(
      () =>
        board.length === 81
          ? computeSelectedDigitCells(board, selectedIndex)
          : null,
      [board, selectedIndex]
    );

    const states = useMemo(
      () =>
        board.length === 81
          ? presentBoard({
              cells: board,
              selectedIndex,
              showErrors,
              hintStep: displayHint,
              selectedDigitCells,
            })
          : [],
      [board, selectedIndex, showErrors, displayHint, selectedDigitCells]
    );

    const scene = useMemo<SudokuBoardScene>(
      () => ({
        states,
        palette,
        hinting: hint !== null,
        conflict: isConflictHintStep(displayHint),
        areas: displayHint?.areas ?? NO_AREAS,
        groups: displayHint?.groups ?? NO_GROUPS,
        links: displayHint?.links ?? NO_LINKS,
        digitDisplay,
        size,
        fonts,
        conflictLinks: NATIVE ? 'red' : undefined,
      }),
      [states, palette, hint, displayHint, digitDisplay, size, fonts]
    );

    // A scene per layer, each kept until something that layer shows changes
    // (`states` is new whenever the selection moves, though the digits are
    // the same): a layer whose scene is the same object is not painted.
    const emojis = digitDisplay === 'emojis';
    const underKey = useMemo(
      () =>
        states
          .map(
            state =>
              `${state.backgroundColor ?? ''},${state.borderColor ?? ''}${
                state.digit !== null && fadedEmoji(state, digitDisplay)
                  ? '!'
                  : ''
              }`
          )
          .join('|'),
      [states, digitDisplay]
    );
    const digitsKey = useMemo(
      () =>
        states
          .map(state =>
            state.digit !== null
              ? `${state.digit}${state.isGiven ? 'g' : ''},${
                  state.textColor ?? ''
                }`
              : state.pencilmarks
                  .map(mark => `${mark.digit},${mark.color ?? ''}`)
                  .join(';')
          )
          .join('|'),
      [states]
    );
    // A link starts at a digit's centre or at a pencilmark: which cells
    // hold a digit matters to the links, and to nothing else up there.
    const filledKey = useMemo(
      () =>
        scene.links.length > 0
          ? states.map(state => (state.digit !== null ? 1 : 0)).join('')
          : '',
      [states, scene.links]
    );
    const underScene = useKept(scene, [
      underKey,
      states.length,
      palette,
      size,
      scene.hinting,
      scene.conflict,
      scene.areas,
      scene.groups,
      emojis,
    ]);
    const digitsScene = useKept(scene, [
      digitsKey,
      states.length,
      palette,
      size,
      digitDisplay,
      fonts,
    ]);
    const overScene = useKept(scene, [
      filledKey,
      states.length,
      palette,
      size,
      scene.conflict,
      scene.groups,
      scene.links,
      fonts,
    ]);
    const gridScene = useKept(scene, [states.length, palette, size]);

    // A layer is painted again when its function changes.
    const drawUnder = useLayerDraw('under', underScene);
    const drawDigits = useLayerDraw('digits', digitsScene);
    const drawOver = useLayerDraw('over', overScene);
    const drawGrid = useLayerDraw('grid', gridScene);
    const layers = useMemo<CanvasLayerSpec[]>(
      () => [
        { name: 'under', draw: drawUnder },
        { name: 'digits', draw: drawDigits },
        { name: 'over', draw: drawOver },
        { name: 'grid', draw: drawGrid },
      ],
      [drawUnder, drawDigits, drawOver, drawGrid]
    );

    const onClick = useCallback(
      (event: CanvasPointerEvent) => {
        const cellSize = size / 9;
        const col = Math.floor((event.x - GRID_PADDING) / cellSize);
        const row = Math.floor((event.y - GRID_PADDING) / cellSize);
        if (row >= 0 && row < 9 && col >= 0 && col < 9) {
          onCellSelect(row * 9 + col);
        }
      },
      [size, onCellSelect]
    );

    // Static mode: the board as a picture, drawn once per look.
    const [staticFailed, setStaticFailed] = useState(false);
    const useStaticImage =
      staticRender && BOARD_IMAGE_CACHE_SUPPORTED && !staticFailed && size > 0;
    const imageKey = useMemo(
      () =>
        useStaticImage
          ? boardImageKey({
              board,
              hint,
              selectedIndex,
              showErrors,
              digitDisplay,
              dark: isDarkMode,
              size,
            })
          : null,
      [
        useStaticImage,
        board,
        hint,
        selectedIndex,
        showErrors,
        digitDisplay,
        isDarkMode,
        size,
      ]
    );
    const [staticImage, setStaticImage] = useState<{
      key: string;
      picture: CanvasSnapshot;
    } | null>(null);
    // A picture made earlier in this session is there on the first render.
    const staticPicture =
      imageKey === null
        ? null
        : staticImage?.key === imageKey
          ? staticImage.picture
          : peekBoardImage(imageKey);
    const fontsReady = fonts.ready;
    const hasPicture = staticPicture !== null;
    shownPicture.current = useStaticImage ? staticPicture : null;

    // No picture yet: the live canvas below has just drawn this board (with
    // its final fonts), so take its picture and keep it.
    useEffect(() => {
      if (imageKey === null || !fontsReady || hasPicture) {
        return undefined;
      }
      let cancelled = false;
      void resolveBoardImage(
        imageKey,
        async () => (await canvas.current?.snapshot()) ?? null
      ).then(picture => {
        if (cancelled) return;
        if (picture) setStaticImage({ key: imageKey, picture });
        else setStaticFailed(true);
      });
      return () => {
        cancelled = true;
      };
    }, [imageKey, fontsReady, hasPicture]);

    // Hands out what takes the board's picture while the board is shown.
    const shown = size > 0;
    useEffect(() => {
      if (!onCaptureTarget || !shown) return undefined;
      onCaptureTarget(capture);
      return () => onCaptureTarget(null);
    }, [onCaptureTarget, shown, capture]);

    if (size <= 0) return null;

    const label = boardAriaLabel ?? texts.boardLabel;
    const canvasSize = size + GRID_PADDING * 2;

    return (
      // The board keeps its size in a row or column; on React Native it is
      // centred in its parent.
      <Box className={NATIVE ? 'shrink-0 self-center' : BOARD_BOX}>
        {useStaticImage && staticPicture !== null ? (
          <Image
            src={staticPicture.dataUrl}
            alt={label}
            width={canvasSize}
            height={canvasSize}
            objectFit='fill'
            loading='eager'
            showLoader={false}
            // React Native on Android: the picture replaces the canvas at
            // once, it does not fade in.
            fadeDuration={0}
            testID={testID}
          />
        ) : (
          <LayeredCanvas
            ref={canvas}
            width={canvasSize}
            height={canvasSize}
            layers={layers}
            // A board kept as a picture takes no presses, before the picture
            // is there either.
            onClick={useStaticImage ? undefined : onClick}
            className='cursor-pointer touch-none'
            aria-label={label}
            testID={testID}
          />
        )}
      </Box>
    );
  }
);

const BOARD_BOX = 'relative flex shrink-0 flex-col';

/**
 * The function a layer is drawn with, new only when the layer's scene is.
 * React Native: moved in by the board's margin.
 */
function useLayerDraw(
  layer: BoardLayerName,
  scene: SudokuBoardScene
): CanvasLayerDraw {
  return useCallback(
    (ctx: CanvasContext2D) => {
      const draw = BOARD_LAYER_DRAW[layer];
      if (GRID_PADDING === 0) {
        draw(ctx, scene);
        return;
      }
      ctx.save();
      ctx.translate(GRID_PADDING, GRID_PADDING);
      draw(ctx, scene);
      ctx.restore();
    },
    [layer, scene]
  );
}

export const SudokuCanvas = memo(SudokuCanvasInner);
