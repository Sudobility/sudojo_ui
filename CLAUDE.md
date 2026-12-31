# sudojo_ui

> **Git policy — never auto-commit or auto-push.** Run `git commit`, `git push`,
> or publish only when the user explicitly asks in that turn.

Sudojo's presentational UI for its web and React Native apps, from one
source: the Sudoku board, the number pads, the hint panel, the timer, the
confetti and the game layout. The apps keep routing, data fetching, auth,
game state (`@sudobility/sudojo_lib` hooks) and platform glue, and render
these components with props. Conventions shared by every product `_ui`
library: `~/projects/ui/docs/product-ui-conventions.md`
(`node ~/projects/ui/scripts/check-product-ui.mjs .` checks them).

- **Import UI only from `@sudobility/ui` subpaths.** No `react-dom`,
  `react-native`, platform packages, DOM elements, `window`/`navigator`,
  routers, i18n, auth, Firebase or DI; lint enforces it. The contract types
  (`~/projects/ui/src/<subpath>/contract.ts`) are what both platforms accept,
  so a typecheck here is the check for both. Need something the contract
  lacks? Add it to `@sudobility/components` and `@sudobility/components-rn`
  and regenerate the contract in `ui`. **This library is fully shared: it
  has no `src/platform`, `src/native` or `src/web`, and no file with a
  platform suffix.** Where the platforms differ, branch on `UI_PLATFORM` in
  the same file; what only an app can give (font files, the window's size)
  comes through the provider.
- **Host services come through `SudojoUiProvider`** (`src/host.tsx`):
  `texts` (English defaults in `src/texts.ts`, the app maps its i18n onto
  them), `icons` (names in `src/icons.tsx`; the contract has no pencil,
  backspace, undo, light bulb or reload icon, so those defaults are glyphs
  and the apps pass their own), `href`/`navigate`, `notify`, and one that
  only a React Native app passes: `boardFonts` (the board's font files, as
  its bundler gives them). Domain actions are ordinary props (`onInput`,
  `onHint`).
- Components read `useTexts()`, `useIcon()`/`<Icon>`; never hard-code a
  user-facing string. Hint titles and step text are the solver's, localised
  by the app and passed as props.
- Colours are the theme's semantic classes. Two deliberate exceptions, both
  drawn on a canvas, which does not see the theme: the board uses
  sudojo_lib's palette (`getColorPalette(isDarkMode)` — pass `isDarkMode`),
  and the confetti its own literal colours. The pad's key colours can be
  replaced by the app (`padClassNames`).
- Source lives in `src/<area>/` folders, re-exported from `src/index.ts`.
  Tests live in `tests/<area>.test.tsx` and render through
  `tests/render.tsx`'s `renderWithHost`.
- Build is plain `tsc`; styling is Tailwind class names the host compiles
  (web apps scan `dist`, React Native apps scan `src` through the
  `react-native` export condition).
- Before a release, test against sibling working trees with
  `~/projects/ui/scripts/dev-sync.sh . ../<app>`. Never copy a dev-sync
  script into this repo.

    bun run test:unit   # vitest (never `bun test`)
    bun run verify

## The board is one file, four layers

`src/board/SudokuCanvas.tsx` draws the board through `@sudobility/ui/canvas`
(`<LayeredCanvas layers>`): the same calls reach the browser's canvas, Skia
(iOS, Android, macOS) and Direct2D (Windows). There is no `.web` / `.native`
/ `.windows` board.

Draw order: background → cell fills (20% while a hint shows) → cell borders
(30% while a hint shows) → house outlines (conflict hints only) → group fills
(20%) and 3px outer outlines → tint under a wrong emoji digit → digits and
pencilmarks → group labels (rounded tag, clipped, stacked when two groups
start in one cell) → links (purple; weak dashed 5/5; none in a conflict hint)
→ 1px grid and outer border. The hint is converted once by sudojo_lib's
`convertSolverHintStep`; no conversion logic lives here.

That order is cut into four layers (`BOARD_LAYERS`, bottom first), each a
function of its own (`BOARD_LAYER_DRAW`) and a declarative `draw` of the
layered canvas:

| Layer | Holds | Painted again when |
|---|---|---|
| `under` | background, cell fills and borders (selection, same-digit highlight, hint cells), house outlines, group fills and outlines, wrong-emoji tint | the selection, the hint, a cell's colours, the theme or the size changes |
| `digits` | digits and pencilmarks, on a see-through surface | a digit, a pencilmark, a text colour, the digit style, the fonts, the theme or the size changes |
| `over` | group labels and links | the hint changes (and, with links, which cells hold a digit) |
| `grid` | the 1px grid and outer border | the theme or the size changes |

The cut follows the order exactly (the links lie over the digits and under
the grid, so digits and grid cannot share a layer), so the picture is what
one pass draws: `drawSudokuBoard(ctx, scene)` is the four functions in order
on one surface, and `tests/board.test.tsx` checks they are the same calls.
A layer is painted when its `draw` function is new. `states` is a new array
on every selection change, so each layer's scene is kept (`useKept`) while a
signature of what that layer shows is unchanged: moving the selection paints
`under` alone. Add an input to a layer → add it to that layer's signature.

`ref.snapshot()` and `onCaptureTarget(target)` → `target.snapshot()` give a
PNG data URL of all layers composited (`null` on Windows, which cannot read
pixels back). That is the one way to take the board's picture on every
platform; nothing hands out an element or a view.

What the board keeps per platform, as `UI_PLATFORM` branches
(`tests/restore.test.tsx` for the web, `tests/native.test.tsx` for the React
Native branches, and `sudojo_app_rn/src/config/__tests__/sudojoUi.test.tsx`
on the real React Native components):

- **Fonts** (`src/board/boardFonts.ts` `useBoardFonts`, `scene.fonts`): the
  web writes with the device's fonts, a digit 60% of its cell. React Native
  loads the host's `boardFonts` files with `useCanvasFont` (Roboto regular
  and bold for digits, Noto Sans JP for kanji digits and, in kanji and emoji
  mode, group labels; the 9.5 MB CJK file loads only then), a digit 55% of
  its cell; until a file has loaded, without files from the host, and on
  Windows always, the device's fonts. Emoji digits are the system's colour
  emoji everywhere. The font files are the app's (`sudojo_app_rn/assets/fonts`):
  a `require` of a font in shared code would reach the web bundle.
- **React Native only**: a 1pt margin around the grid (the canvas is the
  board's size + 2, so a thick stroke on the edge is not cut; every layer is
  moved in by it and presses are mapped past it), the board centred in its
  parent, and a `conflict` link outside a conflict hint drawn red, dashed 4/3
  (`scene.conflictLinks`; purple and solid on the web).
- **`staticRender`** (iOS and Android; ignored elsewhere): the board is
  drawn once by the live canvas, its `ref.snapshot()` kept in
  `src/board/boardImageCache.ts` (in memory, 200 boards, keyed by cells,
  hint, selection, theme, digit style and size) and shown with the contract's
  `Image`, with no presses. A board already drawn this session shows its
  picture on the first render. If no picture can be made the live canvas
  stays. Bump `RENDER_VERSION` there when the drawing changes.

Translucent colours: never append an alpha suffix to a palette colour (they
are 8-digit hex already); use `globalAlpha` inside `save()` / `restore()`.

## What replaced the platform pairs

The library had seven pairs under `src/platform/`; each is now shared code.

| Was | Now |
|---|---|
| `SudokuLayout` | `src/game/SudokuLayout.tsx`: `Box onResize`. Branches: the web renders its content before the first measurement (space 0) and is landscape from 1.5; React Native renders once measured and is landscape from 1.2. macOS and Windows do not tell a view its new size when the window is resized: there, when the window's size changes (`useWindowSize`), the box is asked for its size 32 ms later (`Box handle` → `measure()`). The host passes nothing for it. |
| `SudokuFrame` | `src/game/SudokuFrame.tsx`: `Box dynamicStyle` (width, height, maxWidth) and `onResize` for `onHeight`. |
| `BoardCapture` | `target.snapshot()` (above). The box around the board stays for its layout. |
| `BoardFonts` | `useBoardFonts` with `useCanvasFont` and the host's `boardFonts`. |
| `BoardImage` | the contract's `Image`. |
| `TextDirection` | in `HintPanel`: `Box dir` on React Native, nothing on the web (the document has the direction). |
| `ConfettiArea` | in `CompletionCelebration`: `Box fixed`; the web measures it (`onResize`: the window), React Native is given the size. |

Other `UI_PLATFORM` branches (same file, values only): the pad (`SudokuControls`:
6pt gaps, 28pt landscape digits, medium 12pt labels, a spinner in the hint
key while loading, keys dim while pressed on React Native; `select-none`,
`transition-colors`, `disabled:cursor-not-allowed` on the web), the entry
pad's digit keys, the timer (16pt and the true time on the first render on
React Native; 14px and `0:00` first on the web), the hint panel (80pt
buttons, muted `✕` on React Native; `select-none` on the web), the progress
badge's tint, `sudokuGameGeometry`'s numbers and where `SudokuGame` puts the
completion message (with the header on the web; under the board in
portrait and over the board row in landscape on React Native).

Known gaps in the contract (worked around or accepted here, to fix in
`@sudobility/components` / `-rn` and `ui`):

- None at the moment. (Round 3 of the contract closed the two this list
  held: `useWindowSize` and `Box handle` replaced the host's `windowSize`
  and the remounted probe; `Image fadeDuration={0}` stops a `staticRender`
  picture fading in on Android, and a React Native image with an `alt` now
  has the image role.)

## Gotchas

- `SudokuGame` wraps itself in `SudokuLayout`: with `layout='fixed'` (the
  default) its parent needs a definite height; use `layout='auto'` in a
  scrolling parent. Nothing renders until the space is measured.
- `SudokuCanvas` takes `size`, or without it the enclosing `SudokuLayout`'s
  measurement. Outside a layout and without a size it renders nothing.
- `onCaptureTarget` / `onBoardCaptureTarget` are effect dependencies: pass a
  stable function. The target is handed out once the board has a size, and
  is the same object while the board is shown.
- `SudokuControls` leaves an empty cell when `onAutoPencil` / `onNewGame` /
  `onHint` is omitted, so the grid keeps its shape.
- `CompletionCelebration` covers the window on the web; on React Native it
  fills its nearest `relative` ancestor and needs that box's `width` /
  `height` as numbers (the web ignores them).
- In landscape the board keeps its size when the completion message is
  shown, on both platforms (owner's decision, 2026-12-30; the web always
  did). `sudokuGameGeometry`'s `aboveBoardHeight` is not used by
  `SudokuGame`.
- The hint panel's close button is the host's `close` icon, by default the
  glyph `✕`. The web hosts pass a bare `✕` (the glyph is a `Text`); the
  React Native host passes none.
- The library ships no font files. A React Native app requires its own and
  passes them as `boardFonts`; its Jest needs font files treated as assets
  (`sudojo_app_rn/jest.config.js`).
- A layer is painted when its `draw` changes identity: keep scene inputs
  memoised, and keep the layer signatures in `SudokuCanvas` complete.
- The web lays each layer's `<canvas>` in a `div` with the board's label and
  `role='img'`; presses and `testID` are on that `div`.
- `tests/native.test.tsx` and `tests/desktop.test.tsx` mock `UI_PLATFORM`
  (a phone, macOS) over the web components: they check this library's
  branches, not React Native's rendering.
- `@sudobility/sudojo_lib` is a `>=` peer. `sudojo_extension` also consumes
  this package (the web build), with its own `SudojoUiHost`.
