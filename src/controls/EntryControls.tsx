import { MIN_CLUES } from '@sudobility/sudojo_lib';
import { UI_PLATFORM } from '@sudobility/ui';
import { Box, Button, Pressable, Text, cn } from '@sudobility/ui/components';
import { Icon, useTexts } from '../host';
import { fill, plural } from '../texts';

export interface EntryControlsProps {
  onNumberInput: (value: number) => void;
  onErase?: () => void;
  onClearBoard?: () => void;
  onValidate?: () => void;
  isValidating: boolean;
  disabled?: boolean;
  clueCount?: number;
  canEraseCell?: boolean;
  isPencilMode?: boolean;
  onTogglePencilMode?: () => void;
  /**
   * Fewest clues a board needs before it can be validated. Drives the
   * minimum-clues text and the default `canValidate`. Defaults to
   * `MIN_CLUES` (17) from sudojo_lib.
   */
  minClues?: number;
  /**
   * Whether Validate is enabled, as decided by the caller (e.g.
   * `useBoardEntry`). Left out: `clueCount >= minClues`. Validate is always
   * disabled while `isValidating` or `disabled`.
   */
  canValidate?: boolean;
}

const NUMBERS = [1, 2, 3, 4, 5, 6, 7, 8, 9];
const WEB = UI_PLATFORM === 'web';

/**
 * A digit key, as each platform's pad has always looked: the web's uses the
 * app's surface variables, darkens under the pointer and grows from the
 * `sm` breakpoint; React Native's is the theme's muted surface with 20pt
 * digits, and dims while pressed.
 */
const DIGIT_KEY = WEB
  ? 'bg-[var(--color-bg-secondary)] transition-colors hover:bg-[var(--color-bg-tertiary)] active:bg-[var(--color-bg-tertiary)] disabled:cursor-not-allowed'
  : 'bg-muted active:opacity-70';
const DIGIT_TEXT = WEB
  ? 'text-lg text-[var(--color-text-primary)] sm:text-xl'
  : 'text-xl text-foreground';

/**
 * The puzzle-entry pad: a row of digits 1 to 9 (always numeric), the clue
 * count, and pencil, erase, clear and validate.
 */
export function EntryControls({
  onNumberInput,
  onErase,
  onClearBoard,
  onValidate,
  isValidating,
  disabled = false,
  clueCount = 0,
  canEraseCell = false,
  isPencilMode = false,
  onTogglePencilMode,
  minClues = MIN_CLUES,
  canValidate,
}: EntryControlsProps) {
  const texts = useTexts().entry;
  const hasEnoughClues = clueCount >= minClues;
  const validateEnabled = (canValidate ?? hasEnoughClues) && !isValidating;
  const count = plural(clueCount, texts.clueCountOne, texts.clueCountOther);

  return (
    <Box className='flex w-full flex-col gap-4'>
      <Box className={cn('flex flex-row gap-1', WEB && 'sm:gap-2')}>
        {NUMBERS.map(num => (
          <Pressable
            key={num}
            onClick={() => onNumberInput(num)}
            disabled={disabled}
            testID={`sudoku-entry-digit-${num}`}
            className={cn(
              'flex min-h-[44px] flex-1 aspect-square flex-col items-center justify-center rounded-lg',
              DIGIT_KEY,
              disabled && 'opacity-50'
            )}
          >
            <Text className={cn(DIGIT_TEXT, 'font-semibold')}>
              {String(num)}
            </Text>
          </Pressable>
        ))}
      </Box>

      <Text
        size='sm'
        color='muted'
        align='center'
        className={WEB ? 'text-[var(--color-text-secondary)]' : undefined}
      >
        {hasEnoughClues
          ? count
          : `${count} ${fill(texts.minClues, { min: minClues })}`}
      </Text>

      <Box className='flex flex-row flex-wrap justify-center gap-2'>
        {onTogglePencilMode ? (
          <Button
            variant={isPencilMode ? 'primary' : 'outline'}
            size='sm'
            onClick={onTogglePencilMode}
            disabled={disabled}
            className='flex flex-row items-center gap-1'
          >
            <Icon
              name='pencil'
              className={cn(
                'h-4 w-4',
                // An SVG takes the button's colour on the web by itself.
                !WEB &&
                  (isPencilMode ? 'text-primary-foreground' : 'text-foreground')
              )}
            />
            {texts.pencilMode}
          </Button>
        ) : null}

        {onErase ? (
          <Button
            variant='outline'
            size='sm'
            onClick={onErase}
            disabled={disabled || !canEraseCell}
          >
            {texts.eraseCell}
          </Button>
        ) : null}

        {onClearBoard ? (
          <Button
            variant='outline'
            size='sm'
            onClick={onClearBoard}
            disabled={disabled || clueCount === 0}
          >
            {texts.clearBoard}
          </Button>
        ) : null}

        {onValidate ? (
          <Button
            variant='primary'
            size='sm'
            onClick={onValidate}
            disabled={disabled || !validateEnabled}
          >
            {isValidating ? texts.validating : texts.validate}
          </Button>
        ) : null}
      </Box>
    </Box>
  );
}
