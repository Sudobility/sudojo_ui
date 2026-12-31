import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen } from '@testing-library/react';
import {
  EntryControls,
  SudokuControls,
  type SudokuControlsProps,
} from '../src';
import { renderWithHost } from './render';

function pad(props: Partial<SudokuControlsProps> = {}) {
  const handlers = {
    onNumberInput: vi.fn(),
    onErase: vi.fn(),
    onUndo: vi.fn(),
    onTogglePencil: vi.fn(),
    onAutoPencil: vi.fn(),
    onHint: vi.fn(),
    onNewGame: vi.fn(),
  };
  const view = renderWithHost(
    <SudokuControls {...handlers} isPencilMode={false} canUndo {...props} />
  );
  return { ...handlers, view };
}

const key = (name: string) => screen.getByTestId(`sudoku-action-${name}`);

describe('SudokuControls', () => {
  it('reports digits and actions', () => {
    const handlers = pad();
    for (let digit = 1; digit <= 9; digit++) {
      fireEvent.click(screen.getByTestId(`sudoku-digit-${digit}`));
    }
    expect(handlers.onNumberInput.mock.calls.map(c => c[0])).toEqual([
      1, 2, 3, 4, 5, 6, 7, 8, 9,
    ]);
    fireEvent.click(key('pencil'));
    fireEvent.click(key('erase'));
    fireEvent.click(key('undo'));
    fireEvent.click(key('autoPencil'));
    fireEvent.click(key('newGame'));
    fireEvent.click(key('hint'));
    expect(handlers.onTogglePencil).toHaveBeenCalledTimes(1);
    expect(handlers.onErase).toHaveBeenCalledTimes(1);
    expect(handlers.onUndo).toHaveBeenCalledTimes(1);
    expect(handlers.onAutoPencil).toHaveBeenCalledTimes(1);
    expect(handlers.onNewGame).toHaveBeenCalledTimes(1);
    expect(handlers.onHint).toHaveBeenCalledTimes(1);
  });

  it('shows the English labels, the host texts, and a pad of its own', () => {
    pad();
    for (const label of [
      'Notes',
      'Erase',
      'Undo',
      'Auto Notes',
      'New',
      'Hint',
    ]) {
      expect(screen.getByText(label)).toBeTruthy();
    }
    pad({ labels: { hint: 'Validate', newGame: 'Clear' } });
    expect(screen.getByText('Validate')).toBeTruthy();
    expect(screen.getByText('Clear')).toBeTruthy();
  });

  it("uses the host's texts and icons", () => {
    renderWithHost(
      <SudokuControls
        onNumberInput={() => {}}
        onErase={() => {}}
        onUndo={() => {}}
        onTogglePencil={() => {}}
        isPencilMode={false}
        canUndo={false}
      />,
      {
        texts: { controls: { erase: 'Löschen' } },
        icons: {
          erase: ({ className }) => (
            <span data-testid='erase-icon' className={className} />
          ),
        },
      }
    );
    expect(screen.getByText('Löschen')).toBeTruthy();
    expect(screen.getByTestId('erase-icon').className).toContain('h-5 w-5');
  });

  it('leaves an empty cell for an action without a handler', () => {
    pad({ onAutoPencil: undefined, onNewGame: undefined, onHint: undefined });
    expect(screen.queryByTestId('sudoku-action-autoPencil')).toBeNull();
    expect(screen.queryByTestId('sudoku-action-newGame')).toBeNull();
    expect(screen.queryByTestId('sudoku-action-hint')).toBeNull();
    expect(screen.getByTestId('sudoku-action-undo')).toBeTruthy();
  });

  it('disables undo without history, the hint while loading, and all when disabled', () => {
    const handlers = pad({ canUndo: false, isHintLoading: true });
    expect(key('undo')).toHaveProperty('disabled', true);
    expect(key('hint')).toHaveProperty('disabled', true);
    expect(screen.getByText('Loading...')).toBeTruthy();
    fireEvent.click(key('undo'));
    expect(handlers.onUndo).not.toHaveBeenCalled();
    handlers.view.unmount();

    const all = pad({ disabled: true });
    expect(screen.getByTestId('sudoku-digit-5')).toHaveProperty(
      'disabled',
      true
    );
    fireEvent.click(screen.getByTestId('sudoku-digit-5'));
    expect(all.onNumberInput).not.toHaveBeenCalled();
  });

  it('marks pencil mode and auto notes as on, with the theme or the host colours', () => {
    pad({ isPencilMode: true, isAutoPencilmarks: true });
    expect(key('pencil').className).toContain('bg-warning');
    expect(key('autoPencil').className).toContain('bg-warning');
    expect(key('erase').className).toContain('bg-warning/15');
    expect(screen.getByTestId('sudoku-digit-1').className).toContain(
      'bg-primary/10'
    );
    expect(screen.getByText('1').className).toContain('italic');
  });

  it("takes the host's pad colours", () => {
    pad({
      isPencilMode: true,
      padClassNames: {
        digit: 'bg-blue-100',
        digitText: 'text-blue-900',
        action: 'bg-amber-100',
        actionActive: 'bg-amber-300',
      },
    });
    expect(screen.getByTestId('sudoku-digit-1').className).toContain(
      'bg-blue-100'
    );
    expect(screen.getByText('1').className).toContain('text-blue-900');
    expect(key('erase').className).toContain('bg-amber-100');
    expect(key('pencil').className).toContain('bg-amber-300');
  });

  it('shows the digits in the chosen display, larger in landscape', () => {
    pad({ digitDisplay: 'kanji', landscape: true });
    const five = screen.getByText('五');
    expect(five.className).toContain('text-3xl');
  });
});

describe('EntryControls', () => {
  it('reports digits and actions, and counts the clues', () => {
    const onNumberInput = vi.fn();
    const onErase = vi.fn();
    const onClearBoard = vi.fn();
    const onValidate = vi.fn();
    const onTogglePencilMode = vi.fn();
    renderWithHost(
      <EntryControls
        onNumberInput={onNumberInput}
        onErase={onErase}
        onClearBoard={onClearBoard}
        onValidate={onValidate}
        onTogglePencilMode={onTogglePencilMode}
        isValidating={false}
        clueCount={20}
        canEraseCell
      />
    );
    fireEvent.click(screen.getByTestId('sudoku-entry-digit-7'));
    expect(onNumberInput).toHaveBeenCalledWith(7);
    expect(screen.getByText('20 clues entered')).toBeTruthy();
    fireEvent.click(screen.getByText('Pencil'));
    fireEvent.click(screen.getByText('Erase Cell'));
    fireEvent.click(screen.getByText('Clear Puzzle'));
    fireEvent.click(screen.getByText('Validate & Play'));
    expect(onTogglePencilMode).toHaveBeenCalledTimes(1);
    expect(onErase).toHaveBeenCalledTimes(1);
    expect(onClearBoard).toHaveBeenCalledTimes(1);
    expect(onValidate).toHaveBeenCalledTimes(1);
  });

  it('asks for more clues and keeps Validate off until there are enough', () => {
    const onValidate = vi.fn();
    const view = renderWithHost(
      <EntryControls
        onNumberInput={() => {}}
        onValidate={onValidate}
        onErase={() => {}}
        onClearBoard={() => {}}
        isValidating={false}
        clueCount={1}
      />
    );
    expect(screen.getByText('1 clue entered (minimum 17)')).toBeTruthy();
    fireEvent.click(screen.getByText('Validate & Play'));
    expect(onValidate).not.toHaveBeenCalled();
    // No cell to erase.
    expect(screen.getByText('Erase Cell').closest('button')).toHaveProperty(
      'disabled',
      true
    );

    // The caller's decision wins over the count; never while validating.
    view.rerender(
      <EntryControls
        onNumberInput={() => {}}
        onValidate={onValidate}
        isValidating={false}
        clueCount={1}
        canValidate
        minClues={3}
      />
    );
    expect(screen.getByText('1 clue entered (minimum 3)')).toBeTruthy();
    fireEvent.click(screen.getByText('Validate & Play'));
    expect(onValidate).toHaveBeenCalledTimes(1);
    view.rerender(
      <EntryControls
        onNumberInput={() => {}}
        onValidate={onValidate}
        isValidating
        clueCount={30}
      />
    );
    fireEvent.click(screen.getByText('Validating...'));
    expect(onValidate).toHaveBeenCalledTimes(1);
  });
});
