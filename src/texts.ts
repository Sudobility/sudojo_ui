/**
 * Every string the components show, in English. A host app overrides any of
 * them through `SudojoUiProvider texts` (usually built from its i18n);
 * the components never import an i18n library.
 *
 * Grouped by area. A text that takes values uses `{name}` placeholders and is
 * filled with `fill()`.
 */
export interface SudojoTexts {
  /** The board and the game's header. */
  game: {
    /** The board's accessible name. */
    boardLabel: string;
    /** The progress badge: `{percent}`. */
    progress: string;
  };
  /** The play number pad (`SudokuControls`). */
  controls: {
    pencil: string;
    erase: string;
    undo: string;
    autoPencil: string;
    hint: string;
    hintLoading: string;
    newGame: string;
  };
  /** The puzzle-entry pad (`EntryControls`). */
  entry: {
    /** `{count}`. */
    clueCountOne: string;
    /** `{count}`. */
    clueCountOther: string;
    /** Shown beside the count until there are enough clues: `{min}`. */
    minClues: string;
    pencilMode: string;
    eraseCell: string;
    clearBoard: string;
    validate: string;
    validating: string;
  };
  /** The hint panel (`HintPanel`). */
  hint: {
    /** `{current}`, `{total}`. */
    step: string;
    previous: string;
    next: string;
    apply: string;
    /** The accessible name of the close button. */
    dismiss: string;
  };
}

export const DEFAULT_SUDOJO_TEXTS: SudojoTexts = {
  game: {
    boardLabel: 'Sudoku puzzle',
    progress: '{percent}%',
  },
  controls: {
    pencil: 'Notes',
    erase: 'Erase',
    undo: 'Undo',
    autoPencil: 'Auto Notes',
    hint: 'Hint',
    hintLoading: 'Loading...',
    newGame: 'New',
  },
  entry: {
    clueCountOne: '{count} clue entered',
    clueCountOther: '{count} clues entered',
    minClues: '(minimum {min})',
    pencilMode: 'Pencil',
    eraseCell: 'Erase Cell',
    clearBoard: 'Clear Puzzle',
    validate: 'Validate & Play',
    validating: 'Validating...',
  },
  hint: {
    step: 'Step {current} of {total}',
    previous: 'Previous',
    next: 'Next',
    apply: 'Apply',
    dismiss: 'Dismiss',
  },
};

/** Fill `{name}` placeholders in a text. */
export function fill(
  text: string,
  values: Record<string, string | number>
): string {
  return text.replace(/\{(\w+)\}/g, (match, key: string) =>
    key in values ? String(values[key]) : match
  );
}

/** Picks the `<key>One` or `<key>Other` text for a count, filling `{count}`. */
export function plural(
  count: number,
  one: string,
  other: string,
  values: Record<string, string | number> = {}
): string {
  return fill(count === 1 ? one : other, { ...values, count });
}

/** Deep partial, for overriding some texts of some groups. */
export type SudojoTextsOverride = {
  [G in keyof SudojoTexts]?: Partial<SudojoTexts[G]>;
};

export function mergeTexts(
  overrides: SudojoTextsOverride | undefined
): SudojoTexts {
  if (!overrides) return DEFAULT_SUDOJO_TEXTS;
  const merged = { ...DEFAULT_SUDOJO_TEXTS } as Record<string, object>;
  for (const [group, values] of Object.entries(overrides)) {
    merged[group] = {
      ...(DEFAULT_SUDOJO_TEXTS as unknown as Record<string, object>)[group],
      ...values,
    };
  }
  return merged as unknown as SudojoTexts;
}
