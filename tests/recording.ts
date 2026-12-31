import type { CanvasContext2D } from '@sudobility/ui/canvas';

/** One canvas call (`['fillRect', 0, 0, 9, 9]`) or assignment (`['fillStyle=', '#fff']`). */
export type CanvasCall = [name: string, ...args: unknown[]];

export interface RecordingContext {
  ctx: CanvasContext2D;
  calls: CanvasCall[];
  /** The calls of one method, as argument lists. */
  of(name: string): unknown[][];
  /**
   * The calls of one method, each with the state it was made in: the
   * properties assigned before it (`save` / `restore` are honoured).
   */
  drawn(name: string): { args: unknown[]; state: Record<string, unknown> }[];
}

/**
 * A stand-in for the canvas 2D context that writes down what is asked of it.
 * `measureText` answers 6 units a character.
 */
export function recordingContext(): RecordingContext {
  const calls: CanvasCall[] = [];
  const values: Record<string, unknown> = {};
  const ctx = new Proxy(
    {},
    {
      get(_target, key) {
        if (typeof key !== 'string') return undefined;
        if (key in values) return values[key];
        if (key === 'measureText') {
          return (text: string) => {
            calls.push(['measureText', text]);
            return { width: text.length * 6 };
          };
        }
        return (...args: unknown[]) => {
          calls.push([key, ...args]);
        };
      },
      set(_target, key, value) {
        if (typeof key === 'string') {
          values[key] = value;
          calls.push([`${key}=`, value]);
        }
        return true;
      },
    }
  ) as CanvasContext2D;

  return {
    ctx,
    calls,
    of: name =>
      calls.filter(call => call[0] === name).map(call => call.slice(1)),
    drawn: name => {
      const out: { args: unknown[]; state: Record<string, unknown> }[] = [];
      const stack: Record<string, unknown>[] = [];
      let state: Record<string, unknown> = {};
      for (const [call, ...args] of calls) {
        if (call === 'save') stack.push({ ...state });
        else if (call === 'restore') state = stack.pop() ?? {};
        else if (call.endsWith('=')) state[call.slice(0, -1)] = args[0];
        else if (call === 'setLineDash') state.lineDash = args[0];
        if (call === name) out.push({ args, state: { ...state } });
      }
      return out;
    },
  };
}

/** Makes every `<canvas>` of the test draw into one recording context. */
export function mockCanvas(
  spy: (
    target: typeof HTMLCanvasElement.prototype,
    method: 'getContext'
  ) => { mockReturnValue(value: unknown): unknown }
): RecordingContext {
  const recording = recordingContext();
  spy(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(recording.ctx);
  return recording;
}
