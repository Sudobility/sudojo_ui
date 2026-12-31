import type { ReactNode } from 'react';
import { displayDigit, type DigitDisplay } from '@sudobility/sudojo_lib';
import { UI_PLATFORM } from '@sudobility/ui';
import { Box, Pressable, Spinner, Text, cn } from '@sudobility/ui/components';
import { Icon, useTexts } from '../host';
import type { SudojoIconName } from '../icons';
import type { SudojoTexts } from '../texts';

/**
 * The pad's colours, as class names: a host that wants its own accent
 * scheme (both apps keep a fixed blue and amber one) passes it; anything
 * left out is the theme's.
 */
export interface SudokuPadClassNames {
  /** A digit key's background. */
  digit?: string;
  /** A digit key's text. */
  digitText?: string;
  /** An action key's background. */
  action?: string;
  /** An action key's icon and label. */
  actionText?: string;
  /** The background of an action that is switched on (pencil, auto notes). */
  actionActive?: string;
  actionActiveText?: string;
}

const DEFAULT_PAD: Required<SudokuPadClassNames> = {
  digit: 'bg-primary/10',
  digitText: 'text-primary',
  action: 'bg-warning/15',
  actionText: 'text-warning',
  actionActive: 'bg-warning',
  actionActiveText: 'text-warning-foreground',
};

export interface SudokuControlsProps {
  onNumberInput: (value: number) => void;
  onErase: () => void;
  onUndo: () => void;
  onTogglePencil: () => void;
  /** Left out, its key is an empty cell. The same for the next two. */
  onAutoPencil?: () => void;
  isAutoPencilmarks?: boolean;
  onHint?: () => void;
  onNewGame?: () => void;
  isPencilMode: boolean;
  canUndo: boolean;
  isHintLoading?: boolean;
  disabled?: boolean;
  digitDisplay?: DigitDisplay;
  /** The side column: digits above, actions below, larger keys. */
  landscape?: boolean;
  /**
   * Other labels for this pad than the host's `controls` texts: the puzzle
   * entry pad calls its hint key "Validate" and its new-game key "Clear".
   */
  labels?: Partial<SudojoTexts['controls']>;
  padClassNames?: SudokuPadClassNames;
}

const WEB = UI_PLATFORM === 'web';

/**
 * A key. The web pad's keys do not select as text, ease between colours and
 * show a disabled key as not clickable; the React Native pad's dim while
 * pressed.
 */
const CELL = cn(
  'flex-1 aspect-square flex flex-col items-center justify-center',
  WEB
    ? 'select-none transition-colors disabled:cursor-not-allowed'
    : 'active:opacity-70'
);

/**
 * The sizes each platform's pad has always had: the React Native pad is a
 * little tighter (6pt gaps, 28pt landscape digits, 12pt landscape labels in
 * medium weight).
 */
const GAP = WEB ? 'gap-2' : 'gap-1.5';
const DIGIT_SIZE = WEB
  ? { portrait: 'text-xl', landscape: 'text-3xl' }
  : { portrait: 'text-xl', landscape: 'text-[28px]' };
const LABEL_SIZE = WEB
  ? { portrait: 'text-[10px]', landscape: 'text-sm' }
  : { portrait: 'text-[10px] font-medium', landscape: 'text-xs font-medium' };
/** A disabled key's text: dimmed with the key on the web, muted here too. */
const DISABLED_TEXT = WEB ? undefined : 'text-muted-foreground';

/**
 * The play number pad: digits 1 to 9 and pencil, erase, undo, auto notes,
 * new game and hint. Portrait is three rows of five (digits left, actions
 * right); landscape is the digits over the actions, three to a row.
 */
export function SudokuControls({
  onNumberInput,
  onErase,
  onUndo,
  onTogglePencil,
  onAutoPencil,
  isAutoPencilmarks = false,
  onHint,
  onNewGame,
  isPencilMode,
  canUndo,
  isHintLoading = false,
  disabled = false,
  digitDisplay = 'numeric',
  landscape = false,
  labels,
  padClassNames,
}: SudokuControlsProps) {
  const texts = { ...useTexts().controls, ...labels };
  const pad = { ...DEFAULT_PAD, ...padClassNames };

  const iconSize = landscape ? 'h-7 w-7' : 'h-5 w-5';
  const orientation = landscape ? 'landscape' : 'portrait';
  const labelSize = LABEL_SIZE[orientation];
  const digitSize = DIGIT_SIZE[orientation];

  const digit = (num: number) => (
    <Pressable
      key={num}
      onClick={() => onNumberInput(num)}
      disabled={disabled}
      testID={`sudoku-digit-${num}`}
      className={cn(CELL, pad.digit, disabled && 'opacity-50')}
    >
      <Text
        className={cn(
          digitSize,
          'font-semibold',
          pad.digitText,
          isPencilMode && 'italic',
          disabled && DISABLED_TEXT
        )}
      >
        {displayDigit(num, digitDisplay)}
      </Text>
    </Pressable>
  );

  const action = (
    name: SudojoIconName,
    label: string,
    onClick: (() => void) | undefined,
    active = false,
    off = false,
    busy = false
  ): ReactNode => {
    if (!onClick) {
      return (
        <Box key={name} className={CELL}>
          {null}
        </Box>
      );
    }
    const isDisabled = disabled || off;
    const color = cn(
      active ? pad.actionActiveText : pad.actionText,
      isDisabled && DISABLED_TEXT
    );
    return (
      <Pressable
        key={name}
        onClick={onClick}
        disabled={isDisabled}
        aria-label={label}
        testID={`sudoku-action-${name}`}
        className={cn(
          CELL,
          landscape && WEB ? 'gap-1' : 'gap-0.5',
          active ? pad.actionActive : pad.action,
          isDisabled && 'opacity-50'
        )}
      >
        {busy && !WEB ? (
          // The React Native pad shows a spinner in the icon's place.
          <Spinner size='small' />
        ) : (
          <Icon name={name} className={cn(iconSize, color)} />
        )}
        <Text className={cn(labelSize, 'text-center leading-tight', color)}>
          {label}
        </Text>
      </Pressable>
    );
  };

  const pencil = action('pencil', texts.pencil, onTogglePencil, isPencilMode);
  const erase = action('erase', texts.erase, onErase);
  const undo = action('undo', texts.undo, onUndo, false, !canUndo);
  const auto = action(
    'autoPencil',
    texts.autoPencil,
    onAutoPencil,
    isAutoPencilmarks
  );
  const fresh = action('newGame', texts.newGame, onNewGame);
  const hint = action(
    'hint',
    isHintLoading ? texts.hintLoading : texts.hint,
    onHint,
    false,
    isHintLoading,
    isHintLoading
  );

  const row = (cells: ReactNode[]) => (
    <Box className={cn('flex flex-row', GAP)}>{cells}</Box>
  );

  if (landscape) {
    return (
      <Box className='flex h-full flex-col justify-between'>
        <Box className={cn('flex flex-col', GAP)}>
          {row([1, 2, 3].map(digit))}
          {row([4, 5, 6].map(digit))}
          {row([7, 8, 9].map(digit))}
        </Box>
        <Box className={cn('flex flex-col', GAP)}>
          {row([pencil, erase, undo])}
          {row([auto, fresh, hint])}
        </Box>
      </Box>
    );
  }

  return (
    <Box className={cn('flex w-full flex-col', GAP)}>
      {row([...[1, 2, 3].map(digit), pencil, erase])}
      {row([...[4, 5, 6].map(digit), undo, auto])}
      {row([...[7, 8, 9].map(digit), fresh, hint])}
    </Box>
  );
}
