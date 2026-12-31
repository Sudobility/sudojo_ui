import { describe, expect, it } from 'vitest';
import { screen } from '@testing-library/react';
import {
  DEFAULT_SUDOJO_ICONS,
  DEFAULT_SUDOJO_TEXTS,
  Icon,
  fill,
  mergeTexts,
  plural,
  useNavigation,
  useNotify,
  useTexts,
} from '../src';
import { renderWithHost } from './render';

describe('texts', () => {
  it('fills placeholders, picks plurals and merges overrides', () => {
    expect(fill('Step {current} of {total}', { current: 2, total: 5 })).toBe(
      'Step 2 of 5'
    );
    expect(fill('{percent}%', {})).toBe('{percent}%');
    expect(plural(1, '{count} clue', '{count} clues')).toBe('1 clue');
    expect(plural(17, '{count} clue', '{count} clues')).toBe('17 clues');
    const texts = mergeTexts({ controls: { erase: 'Löschen' } });
    expect(texts.controls.erase).toBe('Löschen');
    expect(texts.controls.undo).toBe('Undo');
    expect(texts.hint).toBe(DEFAULT_SUDOJO_TEXTS.hint);
    expect(mergeTexts(undefined)).toBe(DEFAULT_SUDOJO_TEXTS);
  });

  it('reaches components through the provider', () => {
    function Probe() {
      return <span>{useTexts().hint.apply}</span>;
    }
    renderWithHost(<Probe />, { texts: { hint: { apply: 'Anwenden' } } });
    expect(screen.getByText('Anwenden')).toBeTruthy();
  });
});

describe('icons', () => {
  it('has a default for every name: a glyph where the contract has none', () => {
    expect(Object.keys(DEFAULT_SUDOJO_ICONS).sort()).toEqual([
      'autoPencil',
      'close',
      'erase',
      'hint',
      'newGame',
      'pencil',
      'undo',
    ]);
    renderWithHost(<Icon name='close' aria-label='close it' />);
    expect(screen.getByLabelText('close it').textContent).toBe('✕');
  });

  it("draws the host's icons", () => {
    renderWithHost(<Icon name='undo' className='h-5' />, {
      icons: {
        undo: ({ className }) => (
          <span data-testid='undo' className={className} />
        ),
      },
    });
    expect(screen.getByTestId('undo').className).toBe('h-5');
  });
});

describe('services', () => {
  it('passes navigation and toasts through (no component uses them yet)', () => {
    const went: string[] = [];
    const shown: string[] = [];
    function Probe() {
      const { href, go, canNavigate } = useNavigation();
      const notify = useNotify();
      go('/daily');
      notify('Saved', 'ok', 'success' as never);
      return <span>{`${href('/daily')} ${canNavigate}`}</span>;
    }
    renderWithHost(<Probe />, {
      href: path => `/en${path}`,
      navigate: path => went.push(path),
      notify: title => shown.push(title),
    });
    expect(screen.getByText('/en/daily true')).toBeTruthy();
    expect(went).toContain('/daily');
    expect(shown).toContain('Saved');
  });
});
