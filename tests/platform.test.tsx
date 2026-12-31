// The shared layout pieces as the web runs them. Their React Native
// branches are in `tests/native.test.tsx` (here, with `UI_PLATFORM` set to a
// phone) and, on the real components, in sudojo_app_rn's Jest.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { SudokuLayout, useSudokuLayout } from '../src';
import { SudokuFrame } from '../src/game/SudokuFrame';
import { mockMeasuredSize } from './layout';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function Space() {
  const { isLandscape, availableWidth, availableHeight } = useSudokuLayout();
  return (
    <span data-testid='space'>
      {`${availableWidth}x${availableHeight} ${isLandscape ? 'landscape' : 'portrait'}`}
    </span>
  );
}
const space = () => screen.getByTestId('space').textContent;

describe('SudokuLayout (web)', () => {
  it('measures its box, and is landscape from 1.5 times as wide as tall', () => {
    const resize = mockMeasuredSize(400, 800);
    render(
      <SudokuLayout>
        <Space />
      </SudokuLayout>
    );
    expect(space()).toBe('400x800 portrait');
    resize(899, 600);
    expect(space()).toBe('899x600 portrait');
    resize(900, 600);
    expect(space()).toBe('900x600 landscape');
    // A box without a size yet is not a measurement.
    resize(0, 0);
    expect(space()).toBe('900x600 landscape');
  });

  it("fit='width': the width only, never landscape", () => {
    const resize = mockMeasuredSize(900, 300);
    const view = render(
      <SudokuLayout fit='width'>
        <Space />
      </SudokuLayout>
    );
    expect(space()).toBe('900x0 portrait');
    expect((view.container.firstChild as HTMLElement).className).toBe('w-full');
    resize(320, 300);
    expect(space()).toBe('320x0 portrait');
  });

  it('outside a layout there is no space', () => {
    render(<Space />);
    expect(space()).toBe('0x0 portrait');
  });
});

describe('SudokuFrame (web)', () => {
  it('sizes a column to the numbers, fixed or growing', () => {
    const view = render(
      <>
        <SudokuFrame width={300}>
          <span>a</span>
        </SudokuFrame>
        <SudokuFrame height={200} maxWidth={120} grow>
          <span>b</span>
        </SudokuFrame>
      </>
    );
    const [fixed, growing] = Array.from(
      view.container.children
    ) as HTMLElement[];
    expect(fixed.style.width).toBe('300px');
    expect(fixed.className).toContain('shrink-0');
    expect(growing.style.height).toBe('200px');
    expect(growing.style.maxWidth).toBe('120px');
    expect(growing.className).toContain('flex-1');
    expect(growing.className).toContain('overflow-hidden');
  });
});
