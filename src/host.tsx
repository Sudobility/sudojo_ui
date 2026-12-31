/**
 * The one place a host app plugs into this library: texts, icons,
 * navigation and toasts. Mount `SudojoUiProvider` once near the app root
 * (web and React Native alike); every part is optional. Domain actions
 * (`onDelete`, `onSave`, ...) stay ordinary component props.
 */
import { createContext, useContext, useMemo, type ReactNode } from 'react';
import type { InfoType } from '@sudobility/types';
import type { UiPointerEvent } from '@sudobility/ui/components';
import {
  DEFAULT_SUDOJO_ICONS,
  type IconComponent,
  type SudojoIconName,
} from './icons';
import {
  mergeTexts,
  type SudojoTexts,
  type SudojoTextsOverride,
} from './texts';

/** Same shape as `getInfoService().show` from `@sudobility/di`. */
export type NotifyFn = (
  title: string,
  message: string,
  type: InfoType,
  durationMs?: number
) => void;

export interface SudojoUiHost {
  /** Overrides for any of the English texts, usually from the app's i18n. */
  texts?: SudojoTextsOverride;
  /** The app's own icons; names left out use the library's defaults. */
  icons?: Partial<Record<SudojoIconName, IconComponent>>;
  /** The `href` for an app path (e.g. with a language prefix). Default: the path. */
  href?: (path: string) => string;
  /** Goes to an app path (React Router on the web, React Navigation on RN). */
  navigate?: (path: string) => void;
  /** Shows a toast. Default: nothing. */
  notify?: NotifyFn;
  /**
   * React Native: the font files the board writes with, as the app's bundler
   * gives them (`require('./assets/fonts/Roboto-Regular.ttf')`). A font left
   * out, and every font on the web and on Windows, is the device's. The files
   * are the app's, so the web bundle never holds them.
   */
  boardFonts?: SudojoBoardFontSources;
}

/** A font file: a URL, or what a bundler gives for a required file. */
export type SudojoFontSource = string | number | { uri: string };

/** The board's font files (`SudojoUiHost boardFonts`). */
export interface SudojoBoardFontSources {
  /** Digits the player entered and pencilmarks (Roboto regular). */
  regular?: SudojoFontSource;
  /** Clues and group labels (Roboto bold). */
  bold?: SudojoFontSource;
  /**
   * Kanji digits, and group labels in kanji and emoji mode (Noto Sans JP).
   * Loaded only when a board in one of those modes is shown.
   */
  cjk?: SudojoFontSource;
}

interface HostValue {
  texts: SudojoTexts;
  icons: Record<SudojoIconName, IconComponent>;
  href: (path: string) => string;
  navigate?: (path: string) => void;
  notify: NotifyFn;
  boardFonts?: SudojoBoardFontSources;
}

const noop: NotifyFn = () => {};
const identity = (path: string) => path;

const HostContext = createContext<HostValue>({
  texts: mergeTexts(undefined),
  icons: DEFAULT_SUDOJO_ICONS,
  href: identity,
  notify: noop,
});

export function SudojoUiProvider({
  children,
  texts,
  icons,
  href,
  navigate,
  notify,
  boardFonts,
}: SudojoUiHost & { children: ReactNode }) {
  const value = useMemo<HostValue>(
    () => ({
      texts: mergeTexts(texts),
      icons: { ...DEFAULT_SUDOJO_ICONS, ...icons },
      href: href ?? identity,
      navigate,
      notify: notify ?? noop,
      boardFonts,
    }),
    [texts, icons, href, navigate, notify, boardFonts]
  );
  return <HostContext.Provider value={value}>{children}</HostContext.Provider>;
}

/** All texts, defaults merged with the host's overrides. */
export function useTexts(): SudojoTexts {
  return useContext(HostContext).texts;
}

/** The icon component for a name. */
export function useIcon(name: SudojoIconName): IconComponent {
  return useContext(HostContext).icons[name];
}

/** Draws a named icon. */
export function Icon({
  name,
  ...props
}: { name: SudojoIconName } & React.ComponentProps<IconComponent>) {
  const Component = useIcon(name);
  return <Component {...props} />;
}

/** The host's toast function (a no-op without one). */
export function useNotify(): NotifyFn {
  return useContext(HostContext).notify;
}

/** The board's font files, if the host gave any. */
export function useBoardFontSources(): SudojoBoardFontSources | undefined {
  return useContext(HostContext).boardFonts;
}

/**
 * Links without a router: `href(path)` for a link's `href`, `go(path, e)` for
 * its press. A modified click (new tab or window) is left to the link itself.
 */
export function useNavigation() {
  const { href, navigate } = useContext(HostContext);
  return useMemo(
    () => ({
      href,
      canNavigate: Boolean(navigate),
      go: (path: string, e?: UiPointerEvent) => {
        if (!navigate) return;
        if (
          e &&
          (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button > 0)
        ) {
          return;
        }
        e?.preventDefault();
        navigate(path);
      },
    }),
    [href, navigate]
  );
}
