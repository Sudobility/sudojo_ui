import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from 'react';
import { UI_PLATFORM } from '@sudobility/ui';
import {
  Box,
  useWindowSize,
  type ElementHandle,
  type ElementSize,
} from '@sudobility/ui/components';
import {
  SudokuLayoutContext,
  type SudokuLayoutContextValue,
} from './SudokuLayoutContext';

export interface SudokuLayoutProps {
  children: ReactNode;
  /**
   * `'box'` (default): fills its parent, which must have a definite height,
   * and measures width and height. `'width'`: as wide as its parent and as
   * tall as its content; measures the width only (the height reads 0 and the
   * layout is never landscape), for a scrolling parent.
   */
  fit?: 'box' | 'width';
}

const WEB = UI_PLATFORM === 'web';

/**
 * Landscape (the side column) from this width-to-height ratio up. Lower on
 * React Native than the web's 1.5: an app has less chrome around the game,
 * and an iPad on its side is about 4:3.
 */
const LANDSCAPE_RATIO = WEB ? 1.5 : 1.2;

/**
 * On macOS and Windows a view is not told its new size when the window is
 * resized, so the box is measured again when the window's size changes.
 */
const REMEASURES = UI_PLATFORM === 'macos' || UI_PLATFORM === 'windows';

/** Two frames: at once, the resized window has not been laid out yet. */
const REMEASURE_DELAY_MS = 32;

/**
 * macOS and Windows: asks the box for its size a moment after the window's
 * size changed. Draws nothing.
 */
function RemeasureOnWindowResize({
  box,
  onResize,
}: {
  box: RefObject<ElementHandle | null>;
  onResize: (size: ElementSize) => void;
}) {
  const { width, height } = useWindowSize();
  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(() => {
      void box.current?.measure().then(measured => {
        if (!cancelled && measured) onResize(measured);
      });
    }, REMEASURE_DELAY_MS);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [width, height, box, onResize]);
  return null;
}

const UNMEASURED: SudokuLayoutContextValue = {
  isLandscape: false,
  availableWidth: 0,
  availableHeight: 0,
};

/**
 * Measures the space a game or a board has, and hands it to what is inside
 * (`useSudokuLayout`). On the web the content renders before the first
 * measurement, with a space of 0; on React Native only once measured.
 */
export function SudokuLayout({ children, fit = 'box' }: SudokuLayoutProps) {
  const [size, setSize] = useState<ElementSize | null>(null);
  const onResize = useCallback(
    ({ width, height }: ElementSize) => {
      // A box without a size yet is not a measurement. The web's `'width'`
      // box is as tall as its content, which may be nothing yet.
      if (width <= 0 || (height <= 0 && !(WEB && fit === 'width'))) return;
      setSize(previous =>
        previous && previous.width === width && previous.height === height
          ? previous
          : { width, height }
      );
    },
    [fit]
  );

  const space = useMemo<SudokuLayoutContextValue | null>(
    () =>
      size &&
      (fit === 'width'
        ? {
            isLandscape: false,
            availableWidth: size.width,
            availableHeight: 0,
          }
        : {
            isLandscape: size.width >= LANDSCAPE_RATIO * size.height,
            availableWidth: size.width,
            availableHeight: size.height,
          }),
    [size, fit]
  );

  const box = useRef<ElementHandle | null>(null);

  if (WEB) {
    return (
      <SudokuLayoutContext.Provider value={space ?? UNMEASURED}>
        <Box
          className={
            fit === 'width' ? 'w-full' : 'w-full flex-1 min-h-0 overflow-hidden'
          }
          onResize={onResize}
        >
          {children}
        </Box>
      </SudokuLayoutContext.Provider>
    );
  }

  return (
    <Box
      className={fit === 'width' ? 'relative self-stretch' : 'relative flex-1'}
      // A height, so the size is reported before there is any content.
      dynamicStyle={fit === 'width' ? { minHeight: 1 } : undefined}
      onResize={onResize}
      handle={box}
    >
      {space ? (
        <SudokuLayoutContext.Provider value={space}>
          {children}
        </SudokuLayoutContext.Provider>
      ) : null}
      {REMEASURES ? (
        <RemeasureOnWindowResize box={box} onResize={onResize} />
      ) : null}
    </Box>
  );
}
