import { useMemo } from 'react';
import type { DigitDisplay } from '@sudobility/sudojo_lib';
import { UI_PLATFORM } from '@sudobility/ui';
import { useCanvasFont } from '@sudobility/ui/canvas';
import { useBoardFontSources } from '../host';

/**
 * The fonts the board writes with, as canvas font strings
 * (`'bold 20px Family, fallback'`). The web board writes with the platform's
 * interface font; the React Native board with the font files its app hands
 * the provider (`SudojoUiProvider boardFonts`), as it always has.
 */
export interface BoardFonts {
  /** A cell's digit; `given` is a clue, which is bold. */
  digit(size: number, given: boolean): string;
  /** A pencilmark. */
  pencil(size: number): string;
  /** A cell group's name tag. */
  label(size: number): string;
  /** A digit's font size, as a share of the cell. */
  digitScale: number;
  /**
   * False while a font file is still loading: the board draws with the
   * fallback faces meanwhile, and a board kept as a picture
   * (`staticRender`) waits.
   */
  ready: boolean;
}

/**
 * The font families found on the device. The numeric board uses the
 * platform's interface font. Every back end of the shared canvas finds a
 * face for a character the first family lacks (kanji, colour emoji): the
 * browser and DirectWrite by themselves, Skia by laying such text out as a
 * paragraph. The lists name the usual faces so the choice is the same
 * everywhere.
 */
export const SYSTEM_FAMILY: Record<DigitDisplay, string> = {
  numeric: 'system-ui, sans-serif',
  kanji:
    '"Hiragino Sans", "Yu Gothic UI", "Noto Sans JP", "Noto Sans CJK JP", Meiryo, system-ui, sans-serif',
  emojis:
    '"Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", system-ui, sans-serif',
};

/** The board's fonts from what the device has: no font file. */
export function systemBoardFonts(
  digitDisplay: DigitDisplay,
  digitScale = 0.6
): BoardFonts {
  const family = SYSTEM_FAMILY[digitDisplay];
  return {
    digit: (size, given) => `${given ? 'bold ' : ''}${size}px ${family}`,
    pencil: size => `${size}px ${family}`,
    label: size => `bold ${size}px ${SYSTEM_FAMILY.numeric}`,
    digitScale,
    ready: true,
  };
}

const REGULAR = 'Sudojo Roboto';
const BOLD = 'Sudojo Roboto Bold';
const CJK = 'Sudojo Noto Sans JP';

/** React Native: a digit is 55% of its cell (60% on the web). */
const NATIVE_DIGIT_SCALE = 0.55;

/** Which fonts are loaded, and which the host gave a file for. */
export interface LoadedBoardFonts {
  regular: boolean;
  bold: boolean;
  cjk: boolean;
  /** A file is still expected for the fonts this digit style uses. */
  waiting: boolean;
}

/**
 * The React Native board's fonts: the loaded files by the family names they
 * were registered under, the device's faces for what has not loaded. Roboto
 * for digits (a bold file for the clues), Noto Sans JP for kanji digits and,
 * in kanji and emoji mode, group labels.
 */
export function fileBoardFonts(
  digitDisplay: DigitDisplay,
  loaded: LoadedBoardFonts
): BoardFonts {
  const { regular, bold, cjk } = loaded;
  const cjkMode = digitDisplay === 'kanji' || digitDisplay === 'emojis';
  const system = systemBoardFonts(digitDisplay, NATIVE_DIGIT_SCALE);
  const fallback = SYSTEM_FAMILY[digitDisplay];
  // A loaded file is one face: the weight is in the family's name, and
  // the kanji file has one weight (clues are not bold in kanji).
  const plain = (size: number) =>
    digitDisplay === 'kanji'
      ? cjk
        ? `${size}px "${CJK}", ${fallback}`
        : system.pencil(size)
      : digitDisplay === 'numeric' && regular
        ? `${size}px "${REGULAR}", ${fallback}`
        : system.pencil(size);
  return {
    digit: (size, given) => {
      if (digitDisplay === 'kanji') {
        return cjk ? plain(size) : system.digit(size, given);
      }
      if (digitDisplay === 'numeric' && given) {
        return bold
          ? `${size}px "${BOLD}", ${fallback}`
          : system.digit(size, true);
      }
      // Emoji digits come from the system's colour emoji font.
      return digitDisplay === 'numeric'
        ? plain(size)
        : system.digit(size, given);
    },
    pencil: plain,
    label: size =>
      cjkMode
        ? cjk
          ? `${size}px "${CJK}", ${SYSTEM_FAMILY.kanji}`
          : system.label(size)
        : bold
          ? `${size}px "${BOLD}", ${SYSTEM_FAMILY.numeric}`
          : system.label(size),
    digitScale: NATIVE_DIGIT_SCALE,
    ready: !loaded.waiting,
  };
}

/**
 * The board's fonts for a digit style; stable between renders. The web
 * writes with the device's fonts. React Native loads the host's font files
 * into the canvas (the large CJK file only when a board needs it). Windows
 * draws with installed fonts only: `useCanvasFont` never loads there, so
 * nothing waits for it.
 */
export function useBoardFonts(digitDisplay: DigitDisplay): BoardFonts {
  const sources = useBoardFontSources();
  const files = UI_PLATFORM === 'web' ? undefined : sources;
  const cjkMode = digitDisplay === 'kanji' || digitDisplay === 'emojis';
  const regular = useCanvasFont(REGULAR, files?.regular ?? null);
  const bold = useCanvasFont(BOLD, files?.bold ?? null);
  const cjk = useCanvasFont(CJK, cjkMode ? (files?.cjk ?? null) : null);
  // What the board waits for (`staticRender`): the files this digit style
  // uses, where a file was given and the platform loads files.
  const loads = files !== undefined && UI_PLATFORM !== 'windows';
  const waiting =
    loads &&
    (cjkMode
      ? files.cjk !== undefined && !cjk
      : (files.regular !== undefined && !regular) ||
        (files.bold !== undefined && !bold));

  return useMemo<BoardFonts>(
    () =>
      UI_PLATFORM === 'web'
        ? systemBoardFonts(digitDisplay)
        : fileBoardFonts(digitDisplay, { regular, bold, cjk, waiting }),
    [digitDisplay, regular, bold, cjk, waiting]
  );
}
