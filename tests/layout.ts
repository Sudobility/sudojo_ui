import { act } from '@testing-library/react';
import { vi } from 'vitest';

/**
 * jsdom lays nothing out and has no ResizeObserver: gives every element the
 * same size, and returns a function that changes it and tells the observers.
 */
export function mockMeasuredSize(
  width: number,
  height: number,
  /** A size of its own for some elements (e.g. a measured message). */
  sizeOf?: (element: HTMLElement) => { width: number; height: number } | null
) {
  let size = { width, height };
  const observers = new Set<() => void>();
  vi.stubGlobal(
    'ResizeObserver',
    class {
      private notify: () => void;
      constructor(callback: () => void) {
        this.notify = callback;
      }
      observe() {
        observers.add(this.notify);
      }
      disconnect() {
        observers.delete(this.notify);
      }
    }
  );
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(
    function (this: HTMLElement) {
      return { left: 0, top: 0, ...(sizeOf?.(this) ?? size) } as DOMRect;
    }
  );
  return (nextWidth: number, nextHeight: number) => {
    size = { width: nextWidth, height: nextHeight };
    act(() => observers.forEach(notify => notify()));
  };
}
