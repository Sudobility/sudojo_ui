/**
 * Pictures of boards drawn earlier in this session, for
 * `SudokuCanvas staticRender`.
 *
 * A walkthrough page stacks ten or more read-only boards in one scroll view.
 * A live canvas per board makes scrolling stutter on a phone, so such a
 * board is drawn once, kept here as a PNG data URI and shown as a plain
 * image (with its size in pixels, as the canvas gave it); a board already
 * drawn resolves at once.
 *
 * Entries are keyed by everything that changes the pixels (`boardImageKey`).
 * Bump `RENDER_VERSION` whenever `drawSudokuBoard` draws differently.
 */
import { UI_PLATFORM } from '@sudobility/ui';
import type { CanvasSnapshot } from '@sudobility/ui/canvas';

const RENDER_VERSION = 2;
const MEMORY_LIMIT = 200;

/** Only the phone platforms need it (and Windows cannot read pixels back). */
export const BOARD_IMAGE_CACHE_SUPPORTED =
  UI_PLATFORM === 'ios' || UI_PLATFORM === 'android';

const memory = new Map<string, CanvasSnapshot>();
const inFlight = new Map<string, Promise<CanvasSnapshot | null>>();

function fnv1a(input: string, seed: number): string {
  let hash = (0x811c9dc5 ^ seed) >>> 0;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

/**
 * The cache key for a board. `parts` must hold every input that changes the
 * picture: cells, hint, theme, size, digit style.
 */
export function boardImageKey(parts: unknown): string {
  const serialized = JSON.stringify(parts);
  return `v${RENDER_VERSION}-${fnv1a(serialized, 0)}${fnv1a(
    serialized,
    0x9e3779b9
  )}-${serialized.length}`;
}

function remember(key: string, picture: CanvasSnapshot): CanvasSnapshot {
  memory.delete(key);
  memory.set(key, picture);
  if (memory.size > MEMORY_LIMIT) {
    const oldest = memory.keys().next().value;
    if (oldest !== undefined) memory.delete(oldest);
  }
  return picture;
}

/** The picture for `key` if this session already has it. */
export function peekBoardImage(key: string): CanvasSnapshot | null {
  return memory.get(key) ?? null;
}

/**
 * The picture for `key`: the kept one, else what `render` gives (the
 * canvas's snapshot). Calls for the same key at the same time share one render. `null`
 * when rendering fails: show a live canvas then.
 */
export function resolveBoardImage(
  key: string,
  render: () => Promise<CanvasSnapshot | null>
): Promise<CanvasSnapshot | null> {
  const cached = memory.get(key);
  if (cached) return Promise.resolve(cached);
  const running = inFlight.get(key);
  if (running) return running;
  const task = render()
    .then(picture => (picture?.dataUrl ? remember(key, picture) : null))
    .catch(() => null)
    .finally(() => {
      inFlight.delete(key);
    });
  inFlight.set(key, task);
  return task;
}

/** Forgets every picture (tests). */
export function clearBoardImages(): void {
  memory.clear();
  inFlight.clear();
}
