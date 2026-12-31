# @sudobility/sudojo_ui

Sudojo's UI components for web and React Native, built on
[`@sudobility/ui`](https://github.com/Sudobility/ui).

## Exports

- Host: `SudojoUiProvider`, `SudojoUiHost` (`texts`, `icons`, `href`,
  `navigate`, `notify`, `boardFonts`), `useTexts`, `useIcon`, `Icon`,
  `useNotify`, `useNavigation`; `SudojoTexts`, `DEFAULT_SUDOJO_TEXTS`, `fill`,
  `plural`, `mergeTexts`; `SudojoIconName`, `DEFAULT_SUDOJO_ICONS`.
- Board: `SudokuCanvas` — the 9×9 board drawn on `@sudobility/ui/canvas`:
  digits (numeric, kanji, emoji), pencilmarks, selection, and a solver hint's
  areas, cells, groups with labels, and links, in four layers so a
  selection change paints one. `ref.snapshot()` / `onCaptureTarget` give a
  PNG of the board (`SudokuBoardCapture`).
- Pads: `SudokuControls` (play: 1–9, notes, erase, undo, auto notes, new,
  hint; `SudokuPadClassNames`), `EntryControls` (puzzle entry: 1–9, clue
  count, erase, clear, validate).
- Hint: `HintPanel`.
- Game: `SudokuGame` (header, board, pad or hint panel; portrait and
  landscape), `sudokuGameGeometry`, `GameTimer`, `CompletionCelebration`.
- Layout: `SudokuLayout` (measures the space), `SudokuLayoutContext`,
  `useSudokuLayout`.

All components are presentational: game state comes from the app (for
example `@sudobility/sudojo_lib`'s `useSudoku` / `useHint`).

## Wiring

Mount the provider once near the root, then render components with props.

### Web

```tsx
import { SudojoUiProvider } from '@sudobility/sudojo_ui';

<SudojoUiProvider
  texts={texts}          // built from the app's i18n
  icons={icons}          // the app's heroicons
  href={path => `/${lang}${path}`}
  navigate={navigate}    // React Router
  notify={(...a) => getInfoService().show(...a)}
>
  <App />
</SudojoUiProvider>
```

Tailwind `content`: `./node_modules/@sudobility/sudojo_ui/dist/**/*.js`.

### React Native

The same provider, with `navigate` wired to React Navigation. Metro reads
`src` through the `react-native` export condition; Tailwind `content`:
`./node_modules/@sudobility/sudojo_ui/src/**/*.{ts,tsx}`. The board needs
`@sudobility/ui/canvas`'s native peers (`@shopify/react-native-skia`,
`@sudobility/windows_canvas_rn`). Pass the board's font files as
`boardFonts={{ regular: require('…/Roboto-Regular.ttf'), bold: …, cjk: … }}`
(without them the board writes with the device's fonts). On macOS and
Windows the layout follows a window resize by itself.

### A game

```tsx
<SudokuGame
  cells={board.cells}
  selectedIndex={selectedIndex}
  isCompleted={isCompleted}
  progress={progress}
  elapsedRef={elapsedRef}
  onCellSelect={selectCell}
  onInput={input}
  onErase={erase}
  onUndo={undo}
  onTogglePencilMode={togglePencilMode}
  isDarkMode={isDark}
/>
```

`SudokuGame` measures itself; its parent needs a definite height, or pass
`layout='auto'`. A lone board: `<SudokuLayout fit='width'><SudokuCanvas … />
</SudokuLayout>`, or `<SudokuCanvas size={320} … />`.

## Development

    bun install
    bun run verify
    ~/projects/ui/scripts/dev-sync.sh . ../<app>   # try it in an app before a release
