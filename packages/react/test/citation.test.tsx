/* Citation, SourceList and HoverCard (#22): a chip named "Source n: title" (Korean by locale, the app's words); only the
   trigger on the server; a press pins the card and moves the focus into it, Escape gives it back; a link trigger keeps
   its press; the card is named by its trigger unless told otherwise; controlled `open` and `disabled`; the list's
   heading, its name, its numbers from `start`, the site from an absolute address only, nothing for no sources. */
import { describe, it, expect, afterEach, vi } from 'vitest';
import { act, useState } from 'react';
import { renderToString } from 'react-dom/server';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import { Button, Citation, HoverCard, SourceList, ThemeProvider, createTheme, type Source } from '../src';

afterEach(() => { cleanup(); });

const spring: Source = { title: 'Spring physics', url: 'https://www.example.com/springs', snippet: 'Settles without overshoot.' };
const file: Source = { title: 'notes.pdf' };

describe('Citation', () => {
  it('is a button named by its number and title, with no card until opened', () => {
    render(<p>Claim<Citation index={1} source={spring} /></p>);
    const chip = screen.getByRole('button', { name: 'Source 1: Spring physics' });
    expect(chip.textContent).toBe('1');
    expect(chip.getAttribute('type')).toBe('button');
    expect(chip.getAttribute('aria-haspopup')).toBe('dialog');
    expect(chip.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('Korean by the theme, and the app\'s words over them', () => {
    const { rerender } = render(<ThemeProvider theme={createTheme({ locale: 'ko-KR' })}><Citation index={2} source={spring} /></ThemeProvider>);
    screen.getByRole('button', { name: '출처 2: Spring physics' });
    rerender(<ThemeProvider theme={createTheme({ locale: 'ko-KR' })}><Citation index={2} source={spring} labels={{ source: (n, t) => `근거 ${n.toFixed(0)}: ${t}` }} /></ThemeProvider>);
    screen.getByRole('button', { name: '근거 2: Spring physics' });
  });

  it('an id in linkProps stays the link\'s, and the card keeps its name', async () => {
    render(<Citation index={1} source={spring} linkProps={{ id: 'mine' }} />);
    await act(async () => { fireEvent.click(screen.getByRole('button')); });
    await screen.findByRole('dialog', { name: 'Spring physics' });
    expect(document.getElementById('mine')!.tagName).toBe('A');
  });

  it('renders only the chip on the server, even open', () => {
    const html = renderToString(<Citation index={1} source={spring} defaultOpen />);
    expect(html).toContain('sg-citation');
    expect(html).not.toContain('role="dialog"');
  });

  it('a press pins the card, named by the title, and moves the focus to its link; Escape gives it back', async () => {
    render(<Citation index={1} source={spring} />);
    const chip = screen.getByRole('button', { name: 'Source 1: Spring physics' });
    chip.focus();
    await act(async () => { fireEvent.click(chip); });
    const card = await screen.findByRole('dialog', { name: 'Spring physics' });
    expect(chip.getAttribute('aria-expanded')).toBe('true');
    expect(chip.getAttribute('aria-controls')).toBe(card.id);
    const link = screen.getByRole('link', { name: /Spring physics/ });
    expect(link.getAttribute('href')).toBe('https://www.example.com/springs');
    /* into the card (jsdom has no layout, so the focus lands on the card rather than its link; e2e checks the link) */
    expect(card.contains(document.activeElement)).toBe(true);
    expect(card.textContent).toContain('example.com');
    expect(card.textContent).toContain('Settles without overshoot.');
    await act(async () => { fireEvent.keyDown(document.activeElement!, { key: 'Escape' }); });
    expect(chip.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(chip);
  });

  it('with a locale, the card is in its language, the source\'s own words in `source.lang` (linked or not), the date and the new-tab notice in the locale\'s', async () => {
    const own: Source = { title: 'Le climat', url: 'https://example.com/x', site: 'Météo', snippet: 'Août est chaud.', date: <time dateTime="2026-12-01">2026. 12. 1.</time>, lang: 'fr' };
    const langOf = (el: Element | null) => el?.closest('[lang]')?.getAttribute('lang');
    const { rerender } = render(<ThemeProvider theme={createTheme({ locale: 'en' })}><p>Claim<Citation index={1} source={own} locale="ko" linkProps={{ target: '_blank' }} /></p></ThemeProvider>);
    await act(async () => { fireEvent.click(screen.getByRole('button')); });
    const card = await screen.findByRole('dialog', { name: 'Le climat' });
    const link = card.querySelector('a')!;
    const notice = document.getElementById(link.getAttribute('aria-describedby')!)!;
    const read = () => ({
      title: langOf(card.querySelector('.sg-source__title span')), site: langOf(card.querySelector('.sg-source-card__site-name')),
      snippet: langOf(card.querySelector('.sg-source-card__snippet')), date: langOf(card.querySelector('time')),
    });
    expect({ ...read(), link: langOf(link), notice: [langOf(notice), notice.textContent] }).toEqual({
      title: 'fr', site: 'fr', snippet: 'fr', date: 'ko', link: 'ko', notice: ['ko', '새 탭 또는 창에서 열림'],
    });
    /* its link taken away: the title, now text, keeps its language */
    rerender(<ThemeProvider theme={createTheme({ locale: 'en' })}><p>Claim<Citation index={1} source={{ ...own, url: undefined }} locale="ko" linkProps={{ target: '_blank' }} /></p></ThemeProvider>);
    expect(card.querySelector('a')).toBeNull();
    expect(read()).toEqual({ title: 'fr', site: 'fr', snippet: 'fr', date: 'ko' });
  });

  it('under a locale without built-in words (fr-FR), English theme: the card is fr-FR for the date, the notice, in English, is marked en-US; an app\'s translation is not marked', async () => {
    const own: Source = { title: 'Le climat', url: 'https://example.com/x', date: <time dateTime="2026-12-01">1 déc. 2026</time>, lang: 'fr' };
    const langOf = (el: Element | null) => el?.closest('[lang]')?.getAttribute('lang');
    render(<ThemeProvider theme={createTheme({ locale: 'en' })}><p>Claim<Citation index={1} source={own} locale="fr-FR" linkProps={{ target: '_blank' }} /></p></ThemeProvider>);
    await act(async () => { fireEvent.click(screen.getByRole('button')); });
    const card = await screen.findByRole('dialog', { name: 'Le climat' });
    const notice = document.getElementById(card.querySelector('a')!.getAttribute('aria-describedby')!)!;
    expect([notice.textContent, langOf(notice)]).toEqual(['opens in a new tab or window', 'en-US']);
    expect(langOf(card.querySelector('time'))).toBe('fr-FR');
    cleanup();
    render(<ThemeProvider theme={createTheme({ locale: 'fr-FR', messages: { opensInNewTab: 's\'ouvre dans un nouvel onglet' } })}><p>Claim<Citation index={1} source={own} locale="fr-FR" linkProps={{ target: '_blank' }} /></p></ThemeProvider>);
    await act(async () => { fireEvent.click(screen.getByRole('button')); });
    const card2 = await screen.findByRole('dialog', { name: 'Le climat' });
    const notice2 = document.getElementById(card2.querySelector('a')!.getAttribute('aria-describedby')!)!;
    /* a word from the theme's messages is marked with the theme's locale */
    expect([notice2.textContent, notice2.getAttribute('lang'), langOf(notice2)]).toEqual(["s'ouvre dans un nouvel onglet", 'fr-FR', 'fr-FR']);
  });

  it('in text of another language: its built-in heading and notice marked with the language they are in, the titles with theirs', () => {
    render(<div lang="fr"><SourceList locale="ko" sources={[{ title: 'Le climat', url: 'https://example.com/a', lang: 'fr' }]} linkProps={{ target: '_blank' }} /></div>);
    const langOf = (el: Element | null) => el?.closest('[lang]')?.getAttribute('lang');
    const link = screen.getByRole('link'), notice = document.getElementById(link.getAttribute('aria-describedby')!)!;
    expect([screen.getByRole('heading').textContent, langOf(screen.getByRole('heading'))]).toEqual(['출처', 'ko']);
    expect([notice.textContent, langOf(notice)]).toEqual(['새 탭 또는 창에서 열림', 'ko']);
    expect(langOf(link.querySelector('span'))).toBe('fr');
    /* the app's heading is in the page's language: not marked */
    cleanup();
    render(<SourceList sources={[{ title: 'A' }]} title="Read more" />);
    expect(screen.getByRole('heading').getAttribute('lang')).toBeNull();
    /* title={null} draws the built-in heading: marked as the built-in one is */
    cleanup();
    render(<div lang="fr"><SourceList locale="ko" sources={[{ title: 'A' }]} title={null} /></div>);
    expect([screen.getByRole('heading').textContent, langOf(screen.getByRole('heading'))]).toEqual(['출처', 'ko']);
  });

  it('in text of another language, words from the theme\'s messages are marked with the theme\'s locale', () => {
    const theme = createTheme({ locale: 'ko-KR', messages: { opensInNewTab: '새 창에서 열립니다', citation: { sources: '참고한 자료' } } });
    render(<ThemeProvider theme={theme}><div lang="fr"><SourceList sources={[{ title: 'Le climat', url: 'https://example.com/a', lang: 'fr' }]} linkProps={{ target: '_blank' }} /></div></ThemeProvider>);
    const langOf = (el: Element | null) => el?.closest('[lang]')?.getAttribute('lang');
    const link = screen.getByRole('link'), notice = document.getElementById(link.getAttribute('aria-describedby')!)!;
    expect([screen.getByRole('heading').textContent, langOf(screen.getByRole('heading'))]).toEqual(['참고한 자료', 'ko-KR']);
    expect([notice.textContent, langOf(notice)]).toEqual(['새 창에서 열립니다', 'ko-KR']);
    expect(langOf(link.querySelector('span'))).toBe('fr');
  });

  it('a site read from the address is not marked with the source\'s language; one it gives is', () => {
    render(<SourceList sources={[{ title: 'A', url: 'https://example.com/a', lang: 'fr' }, { title: 'B', url: 'https://example.com/b', site: 'Exemple', lang: 'fr' }]} />);
    const sites = [...document.querySelectorAll('.sg-sources__site')];
    expect(sites.map((x) => [x.textContent, x.getAttribute('lang')])).toEqual([['example.com', null], ['Exemple', 'fr']]);
    expect([...document.querySelectorAll('.sg-source__title span[lang]')].map((x) => x.getAttribute('lang'))).toEqual(['fr', 'fr']);
  });

  it('a source without a url has a plain title and a page glyph', async () => {
    render(<Citation index={3} source={file} />);
    await act(async () => { fireEvent.click(screen.getByRole('button')); });
    const card = await screen.findByRole('dialog', { name: 'notes.pdf' });
    expect(card.querySelector('a')).toBeNull();
    expect(document.activeElement).toBe(card);
  });
});

describe('HoverCard', () => {
  it('names the card by its trigger, unless given a name', async () => {
    const { rerender } = render(<HoverCard content={<p>Maintainer</p>} defaultOpen><button type="button">Ana</button></HoverCard>);
    await screen.findByRole('dialog', { name: 'Ana' });
    rerender(<HoverCard content={<p>Maintainer</p>} defaultOpen aria-label="Profile"><button type="button">Ana</button></HoverCard>);
    await screen.findByRole('dialog', { name: 'Profile' });
  });

  it('opened from the start, it takes no focus and asks nothing', async () => {
    const onOpenChange = vi.fn();
    render(<HoverCard content="About" defaultOpen onOpenChange={onOpenChange}><button type="button">Trigger</button></HoverCard>);
    await screen.findByRole('dialog');
    expect(document.activeElement).toBe(document.body);
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it('a link trigger keeps its press', async () => {
    render(<HoverCard content="About"><a href="#ana">Ana</a></HoverCard>);
    const link = screen.getByRole('link', { name: 'Ana' });
    expect(link.hasAttribute('aria-haspopup')).toBe(false);
    await act(async () => { fireEvent.click(link); });
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('controlled: shown by `open`, a press asks to close it, `disabled` shows none', async () => {
    const onOpenChange = vi.fn();
    const { rerender } = render(<HoverCard content="About" open onOpenChange={onOpenChange}><button type="button">T</button></HoverCard>);
    await screen.findByRole('dialog');
    rerender(<HoverCard content="About" open disabled onOpenChange={onOpenChange}><button type="button">T</button></HoverCard>);
    expect(screen.getByRole('button', { name: 'T' }).getAttribute('aria-expanded')).toBe('false');
    rerender(<HoverCard content="About" open={false} onOpenChange={onOpenChange}><button type="button">T</button></HoverCard>);
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'T' })); });
    expect(onOpenChange).toHaveBeenLastCalledWith(true);
  });
});

describe('HoverCard state', () => {
  it('a component that renders a button says it opens a dialog, and whether it is open', async () => {
    render(<HoverCard content="About"><Button>Ana</Button></HoverCard>);
    const b = screen.getByRole('button', { name: 'Ana' });
    expect(b.getAttribute('aria-haspopup')).toBe('dialog');
    expect(b.getAttribute('aria-expanded')).toBe('false');
    await act(async () => { fireEvent.click(b); });
    await screen.findByRole('dialog', { name: 'Ana' });
    expect(b.getAttribute('aria-expanded')).toBe('true');
  });

  it('disabled drops an uncontrolled card: enabled again, it stays closed', async () => {
    const card = (disabled: boolean) => <HoverCard content="About" disabled={disabled}><button type="button">T</button></HoverCard>;
    const { rerender } = render(card(false));
    await act(async () => { fireEvent.click(screen.getByRole('button')); });
    await screen.findByRole('dialog');
    rerender(card(true));
    rerender(card(false));
    expect(screen.getByRole('button').getAttribute('aria-expanded')).toBe('false');
  });

  it('a close the parent keeps open leaves the card as it was: pinned, the focus inside', async () => {
    const onOpenChange = vi.fn();
    render(<HoverCard content={<a href="#x">Link</a>} open onOpenChange={onOpenChange}><button type="button">T</button></HoverCard>);
    const card = await screen.findByRole('dialog');
    card.focus();
    await act(async () => { fireEvent.keyDown(card, { key: 'Escape' }); });
    expect(onOpenChange).toHaveBeenLastCalledWith(false);
    expect(screen.getByRole('dialog')).toBe(card);
    expect(document.activeElement).toBe(card);
  });

  it('a pinned card that unmounts does not hold off another card\'s hover', async () => {
    const { unmount } = render(<HoverCard content="One"><button type="button">One</button></HoverCard>);
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'One' })); });
    await screen.findByRole('dialog', { name: 'One' });
    unmount();
    render(<HoverCard content="Two" delay={0}><button type="button">Two</button></HoverCard>);
    await act(async () => { fireEvent.pointerOver(screen.getByRole('button', { name: 'Two' }), { pointerType: 'mouse' }); });
    await screen.findByRole('dialog', { name: 'Two' });
  });

  it('a hover held off by a pinned card opens once that card goes', async () => {
    const both = (one: boolean) => (
      <>
        {one && <HoverCard content="One"><button type="button">One</button></HoverCard>}
        <HoverCard content="Two" delay={0}><button type="button">Two</button></HoverCard>
      </>
    );
    const { rerender } = render(both(true));
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'One' })); });
    await screen.findByRole('dialog', { name: 'One' });
    await act(async () => { fireEvent.pointerOver(screen.getByRole('button', { name: 'Two' }), { pointerType: 'mouse' }); });
    await act(async () => { await new Promise((r) => setTimeout(r, 20)); });
    expect(screen.queryByRole('dialog', { name: 'Two' })).toBeNull();
    rerender(both(false));
    await screen.findByRole('dialog', { name: 'Two' });
  });

  it('a pinned press a parent declines takes no focus when the parent opens it later', async () => {
    const card = (open: boolean) => <HoverCard content={<a href="#x">Link</a>} open={open} onOpenChange={() => {}}><button type="button">T</button></HoverCard>;
    const { rerender } = render(card(false));
    const t = screen.getByRole('button', { name: 'T' });
    t.focus();
    await act(async () => { fireEvent.click(t); });
    expect(screen.queryByRole('dialog')).toBeNull();
    /* the press is over once the focus leaves the trigger */
    await act(async () => { t.blur(); });
    rerender(card(true));
    await screen.findByRole('dialog');
    expect(document.activeElement).toBe(document.body);
  });
});

describe('HoverCard handover', () => {
  it('a press held off by a controlled card pins once that card closes', async () => {
    function Pair() {
      const [one, setOne] = useState(true);
      return (
        <>
          <HoverCard content={<a href="#one">One link</a>} open={one} onOpenChange={(v) => { if (!v) setTimeout(() => setOne(false), 5); }}><button type="button">One</button></HoverCard>
          <HoverCard content={<a href="#two">Two link</a>}><button type="button">Two</button></HoverCard>
        </>
      );
    }
    render(<Pair />);
    await screen.findByRole('dialog', { name: 'One' });
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Two' })); });
    const two = await screen.findByRole('dialog', { name: 'Two' });
    expect(two.contains(document.activeElement)).toBe(true);
  });
});

describe('SourceList', () => {
  it('an ordered list named by its heading, numbered from start, the site from an absolute address only', () => {
    const { container } = render(<SourceList sources={[spring, { title: 'Local', url: '/docs/local' }, file]} start={4} />);
    const list = screen.getByRole('list', { name: 'Sources' });
    expect(list.getAttribute('role')).toBe('list');
    expect(list.getAttribute('start')).toBe('4');
    expect(screen.getByRole('heading', { level: 3, name: 'Sources' })).toBeTruthy();
    expect([...container.querySelectorAll('.sg-sources__number')].map((n) => n.textContent)).toEqual(['4', '5', '6']);
    expect([...container.querySelectorAll('.sg-sources__site')].map((n) => n.textContent)).toEqual(['example.com']);
    expect(screen.getAllByRole('link').length).toBe(2);
  });

  it('no heading: named by aria-label; Korean heading by the theme; nothing for no sources', () => {
    const { rerender, container } = render(<SourceList sources={[spring]} title={false} aria-label="References" headingLevel={4} />);
    expect(screen.queryByRole('heading')).toBeNull();
    screen.getByRole('list', { name: 'References' });
    rerender(<ThemeProvider theme={createTheme({ locale: 'ko-KR' })}><SourceList sources={[spring]} headingLevel={4} /></ThemeProvider>);
    screen.getByRole('heading', { level: 4, name: '출처' });
    rerender(<SourceList sources={[]} />);
    expect(container.querySelector('.sg-sources')).toBeNull();
  });

  it('a source with an id keeps its row across a reorder: the same link node, the focus on it, its new number', () => {
    const a: Source = { id: 'a', title: 'Alpha', url: 'https://example.com/a' };
    const b: Source = { id: 'b', title: 'Beta', url: 'https://example.com/b' };
    const c: Source = { id: 'c', title: 'Gamma', url: 'https://example.com/c' };
    const { rerender, container } = render(<SourceList sources={[a, b, c]} />);
    const beta = screen.getByRole('link', { name: /Beta/ });
    act(() => { beta.focus(); });
    rerender(<SourceList sources={[c, a, b]} />);
    expect(screen.getByRole('link', { name: /Beta/ })).toBe(beta);
    expect(document.activeElement).toBe(beta);
    expect(beta.closest('li')!.querySelector('.sg-sources__number')!.textContent).toBe('3');
    expect([...container.querySelectorAll('.sg-sources__number')].map((n) => n.textContent)).toEqual(['1', '2', '3']);
  });

  it('without ids, rows are keyed by place as before; ids and places mixed, or an id used twice, never share a key', () => {
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const { rerender } = render(<SourceList sources={[spring, file]} />);
      const first = screen.getByRole('link', { name: /Spring physics/ }).closest('li');
      /* by place: the first row is the same element, now holding the other source */
      rerender(<SourceList sources={[{ ...spring, title: 'Other' }, file]} />);
      expect(screen.getByRole('link', { name: /Other/ }).closest('li')).toBe(first);
      /* an id that reads like a place, beside a source without one; and one id twice */
      rerender(<SourceList sources={[{ id: '1', title: 'One' }, { title: 'Two' }, { id: 'x', title: 'Three' }, { id: 'x', title: 'Four' }]} />);
      expect(screen.getAllByRole('listitem').map((li) => li.textContent)).toEqual(['1One', '2Two', '3Three', '4Four']);
      expect(errors).not.toHaveBeenCalled();
    } finally { errors.mockRestore(); }
  });
});
