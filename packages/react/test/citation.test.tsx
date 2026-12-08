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
});
