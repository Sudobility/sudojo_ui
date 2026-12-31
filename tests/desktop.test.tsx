// The macOS / Windows branch of the shared layout, with `UI_PLATFORM` set to
// macOS: a view there is not told its new size when the window is resized,
// so the layout asks its box for its size when the window's size changes.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import { SudokuLayout, useSudokuLayout } from '../src';

vi.mock('@sudobility/ui', () => ({ UI_PLATFORM: 'macos' }));

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

function Space() {
  const { availableWidth, availableHeight } = useSudokuLayout();
  return (
    <span data-testid='space'>{`${availableWidth}x${availableHeight}`}</span>
  );
}

/** The window gets a new size, as `useWindowSize` sees it. */
function resizeWindow(width: number, height: number) {
  act(() => {
    Object.defineProperty(window, 'innerWidth', {
      configurable: true,
      value: width,
    });
    Object.defineProperty(window, 'innerHeight', {
      configurable: true,
      value: height,
    });
    window.dispatchEvent(new Event('resize'));
  });
}

describe('SudokuLayout on a desktop window', () => {
  it('measures again a moment after the window was resized', async () => {
    vi.useFakeTimers();
    // No ResizeObserver here: a box reports its size when it mounts, and
    // never again, as a view on macOS does.
    let size = { width: 800, height: 600 };
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(
      () => ({ left: 0, top: 0, ...size }) as DOMRect
    );
    const view = render(
      <SudokuLayout>
        <Space />
      </SudokuLayout>
    );
    expect(screen.getByTestId('space').textContent).toBe('800x600');

    size = { width: 1000, height: 700 };
    resizeWindow(1200, 900);
    // Not at once: the resized window has not been laid out yet.
    expect(screen.getByTestId('space').textContent).toBe('800x600');
    await act(async () => {
      await vi.advanceTimersByTimeAsync(40);
    });
    expect(screen.getByTestId('space').textContent).toBe('1000x700');
    // The game inside was not remounted for it, and nothing was added.
    expect(
      view.container.querySelectorAll('[data-testid="space"]')
    ).toHaveLength(1);
    expect(view.container.querySelectorAll('div')).toHaveLength(1);
  });

  it('a second resize within the delay measures once, at the end', async () => {
    vi.useFakeTimers();
    let size = { width: 800, height: 600 };
    const rect = vi
      .spyOn(HTMLElement.prototype, 'getBoundingClientRect')
      .mockImplementation(() => ({ left: 0, top: 0, ...size }) as DOMRect);
    render(
      <SudokuLayout>
        <Space />
      </SudokuLayout>
    );
    await act(async () => {
      await vi.advanceTimersByTimeAsync(40);
    });
    rect.mockClear();
    size = { width: 900, height: 650 };
    resizeWindow(1100, 800);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(20);
    });
    size = { width: 1000, height: 700 };
    resizeWindow(1200, 900);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(20);
    });
    expect(rect).not.toHaveBeenCalled();
    expect(screen.getByTestId('space').textContent).toBe('800x600');
    await act(async () => {
      await vi.advanceTimersByTimeAsync(20);
    });
    expect(rect).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('space').textContent).toBe('1000x700');
  });
});
