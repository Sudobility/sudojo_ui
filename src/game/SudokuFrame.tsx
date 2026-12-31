import { useCallback, type ReactNode } from 'react';
import { Box, type ElementSize } from '@sudobility/ui/components';

export interface SudokuFrameProps {
  width?: number;
  height?: number;
  maxWidth?: number;
  /** Takes the space left in its parent (and clips what does not fit). */
  grow?: boolean;
  /**
   * Called with the frame's height when it is laid out and when it changes.
   */
  onHeight?: (height: number) => void;
  children?: ReactNode;
}

/**
 * A column of a given size, in CSS pixels / points. A dimension left out is
 * the content's.
 */
export function SudokuFrame({
  width,
  height,
  maxWidth,
  grow = false,
  onHeight,
  children,
}: SudokuFrameProps) {
  const onResize = useCallback(
    (size: ElementSize) => onHeight?.(size.height),
    [onHeight]
  );
  return (
    <Box
      className={
        grow
          ? 'flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden'
          : 'flex shrink-0 flex-col'
      }
      dynamicStyle={{ width, height, maxWidth }}
      onResize={onHeight ? onResize : undefined}
    >
      {children}
    </Box>
  );
}
