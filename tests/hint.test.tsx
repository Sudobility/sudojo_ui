import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen } from '@testing-library/react';
import { HintPanel, type HintPanelProps } from '../src';
import { renderWithHost } from './render';

function panel(props: Partial<HintPanelProps> = {}, host = {}) {
  const handlers = {
    onNextStep: vi.fn(),
    onPreviousStep: vi.fn(),
    onApply: vi.fn(),
    onDismiss: vi.fn(),
  };
  renderWithHost(
    <HintPanel
      title='Naked Single'
      text='Only 7 fits here.'
      actionSummary='Set R3C5 = 7'
      totalSteps={3}
      stepIndex={1}
      hasNextStep
      hasPreviousStep
      canApply={false}
      {...handlers}
      {...props}
    />,
    host
  );
  return handlers;
}

describe('HintPanel', () => {
  it('shows the hint and steps through it', () => {
    const handlers = panel({ heading: 'Check row 3' });
    expect(screen.getByText('Naked Single')).toBeTruthy();
    expect(screen.getByText('Step 2 of 3')).toBeTruthy();
    expect(screen.getByText('Check row 3')).toBeTruthy();
    expect(screen.getByText('Only 7 fits here.')).toBeTruthy();
    expect(screen.getByText('Set R3C5 = 7')).toBeTruthy();
    fireEvent.click(screen.getByText('Previous'));
    fireEvent.click(screen.getByText('Next'));
    fireEvent.click(screen.getByLabelText('Dismiss'));
    expect(handlers.onPreviousStep).toHaveBeenCalledTimes(1);
    expect(handlers.onNextStep).toHaveBeenCalledTimes(1);
    expect(handlers.onDismiss).toHaveBeenCalledTimes(1);
    expect(screen.queryByText('Apply')).toBeNull();
  });

  it('offers Apply on the last step, and no step count for a single step', () => {
    const handlers = panel({
      totalSteps: 1,
      stepIndex: 0,
      hasNextStep: false,
      hasPreviousStep: false,
      canApply: true,
      landscape: true,
    });
    expect(screen.queryByText(/^Step /)).toBeNull();
    expect(screen.queryByText('Previous')).toBeNull();
    expect(screen.queryByText('Next')).toBeNull();
    fireEvent.click(screen.getByText('Apply'));
    expect(handlers.onApply).toHaveBeenCalledTimes(1);
  });

  it('keeps Apply and Previous off when they cannot be used', () => {
    const handlers = panel({
      hasNextStep: false,
      hasPreviousStep: false,
      canApply: false,
    });
    fireEvent.click(screen.getByText('Apply'));
    fireEvent.click(screen.getByText('Previous'));
    expect(handlers.onApply).not.toHaveBeenCalled();
    expect(handlers.onPreviousStep).not.toHaveBeenCalled();
  });

  it("uses the host's texts", () => {
    panel(
      {},
      {
        texts: {
          hint: { next: 'Weiter', step: 'Schritt {current} von {total}' },
        },
      }
    );
    expect(screen.getByText('Weiter')).toBeTruthy();
    expect(screen.getByText('Schritt 2 von 3')).toBeTruthy();
    expect(screen.getByText('Previous')).toBeTruthy();
  });
});
