import { useEffect, useState, type RefObject } from 'react';
import { formatTime } from '@sudobility/sudojo_lib';
import { UI_PLATFORM } from '@sudobility/ui';
import { Box, Text, cn } from '@sudobility/ui/components';

const WEB = UI_PLATFORM === 'web';

export interface GameTimerProps {
  /** A ref holding the elapsed seconds. */
  elapsedRef: RefObject<number>;
  /** Whether the timer is running. */
  isRunning?: boolean;
}

/**
 * The elapsed time, read from a ref once a second: the re-render stays in
 * this component instead of going through the whole game.
 */
export function GameTimer({ elapsedRef, isRunning = true }: GameTimerProps) {
  // The web starts at 0:00 (what a prerendered page shows) and syncs in
  // the effect; React Native shows the time at once, as a resumed game's
  // timer always has there.
  const [displayTime, setDisplayTime] = useState(() =>
    WEB ? '0:00' : formatTime(elapsedRef.current ?? 0)
  );

  useEffect(() => {
    // Sync on mount and when the running state changes.
    setDisplayTime(formatTime(elapsedRef.current ?? 0));
    if (!isRunning) return;
    const interval = setInterval(() => {
      setDisplayTime(formatTime(elapsedRef.current ?? 0));
    }, 1000);
    return () => clearInterval(interval);
  }, [isRunning, elapsedRef]);

  return (
    <Box className='rounded-md bg-muted px-3 py-1.5'>
      <Text
        role='timer'
        className={cn(
          WEB ? 'text-sm' : 'text-base',
          'font-semibold tabular-nums'
        )}
      >
        {displayTime}
      </Text>
    </Box>
  );
}
