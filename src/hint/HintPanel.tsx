import type { ReactNode } from 'react';
import { UI_PLATFORM } from '@sudobility/ui';
import { Box, Button, ScrollArea, Text, cn } from '@sudobility/ui/components';
import { Icon, useTexts } from '../host';
import { fill } from '../texts';

export interface HintPanelProps {
  /** The hint's title, already in the reader's language (as is all its text). */
  title: string;
  /** The explanation. */
  text: string;
  /** A heading for this step, e.g. "Check row 3 for a Full House". */
  heading?: string;
  /** What applying does, e.g. "Set R3C5 = 7". */
  actionSummary: string;
  /** The step shown, from 0. With more than one step, "Step 2 of 5" shows. */
  stepIndex?: number;
  totalSteps: number;
  hasNextStep: boolean;
  hasPreviousStep: boolean;
  canApply: boolean;
  onNextStep: () => void;
  onPreviousStep: () => void;
  onApply: () => void;
  onDismiss: () => void;
  /** In the landscape side column: larger title, no accent border. */
  landscape?: boolean;
  /**
   * Right-to-left text: the title, heading, explanation and action summary
   * start at the right edge. React Native only (a web page takes its
   * direction from the document); the host computes it. Default false.
   */
  isRTL?: boolean;
}

const WEB = UI_PLATFORM === 'web';

/**
 * Text that reads right to left when the host says so. A web page gets its
 * direction from the document, so nothing is added there; a React Native
 * app has to be told, with a box whose layout direction the text inside
 * takes its alignment and writing direction from.
 */
function TextDirection({
  isRTL,
  children,
}: {
  isRTL: boolean;
  children: ReactNode;
}) {
  if (WEB) return <>{children}</>;
  return <Box dir={isRTL ? 'rtl' : 'ltr'}>{children}</Box>;
}
/** The React Native panel's buttons are at least 80pt wide. */
const BUTTON = WEB ? undefined : 'min-w-[80px]';

/**
 * A hint step: title, step count, heading, explanation and what applying
 * does, with Previous / Next (or Apply on the last step) and a close button.
 */
export function HintPanel({
  title,
  text,
  heading,
  actionSummary,
  stepIndex,
  totalSteps,
  hasNextStep,
  hasPreviousStep,
  canApply,
  onNextStep,
  onPreviousStep,
  onApply,
  onDismiss,
  landscape = false,
  isRTL = false,
}: HintPanelProps) {
  const texts = useTexts().hint;
  const stepLabel =
    totalSteps > 1 && stepIndex !== undefined
      ? fill(texts.step, { current: stepIndex + 1, total: totalSteps })
      : null;

  return (
    <Box
      className={cn(
        'flex h-full flex-col',
        // The web panel's text does not select while its buttons are used.
        WEB && 'select-none',
        landscape ? 'p-1' : 'border-l-4 border-l-primary py-1 pl-3'
      )}
    >
      <Box
        className={cn(
          'flex shrink-0 flex-row items-start justify-between',
          !WEB && 'gap-2'
        )}
      >
        <Box className='flex-1'>
          <TextDirection isRTL={isRTL}>
            <Text
              size={landscape ? 'base' : 'sm'}
              weight='semibold'
              className='text-primary'
            >
              {title}
            </Text>
          </TextDirection>
        </Box>
        <Button
          variant='ghost'
          size='sm'
          onClick={onDismiss}
          aria-label={texts.dismiss}
        >
          <Icon
            name='close'
            className={WEB ? undefined : 'text-lg text-muted-foreground'}
          />
        </Button>
      </Box>
      <ScrollArea className='min-h-0 flex-1'>
        <Box
          className={cn(
            'flex flex-col',
            landscape ? 'gap-2 py-2' : 'gap-1 py-1'
          )}
        >
          {stepLabel ? (
            <Text size='xs' color='muted'>
              {stepLabel}
            </Text>
          ) : null}
          {heading ? (
            <TextDirection isRTL={isRTL}>
              <Text size='sm' weight='medium'>
                {heading}
              </Text>
            </TextDirection>
          ) : null}
          <TextDirection isRTL={isRTL}>
            <Text size='sm' color='muted'>
              {text}
            </Text>
          </TextDirection>
          <TextDirection isRTL={isRTL}>
            <Text size='xs' weight='medium' className='text-success'>
              {actionSummary}
            </Text>
          </TextDirection>
        </Box>
      </ScrollArea>
      <Box
        className={cn(
          'flex shrink-0 flex-row justify-end gap-2',
          landscape ? 'pt-2' : 'pt-1'
        )}
      >
        {totalSteps > 1 ? (
          <Button
            variant='outline'
            size='sm'
            className={BUTTON}
            onClick={onPreviousStep}
            disabled={!hasPreviousStep}
          >
            {texts.previous}
          </Button>
        ) : null}
        {hasNextStep ? (
          <Button
            variant='outline'
            size='sm'
            className={BUTTON}
            onClick={onNextStep}
          >
            {texts.next}
          </Button>
        ) : (
          <Button
            variant='default'
            size='sm'
            className={BUTTON}
            onClick={onApply}
            disabled={!canApply}
          >
            {texts.apply}
          </Button>
        )}
      </Box>
    </Box>
  );
}
