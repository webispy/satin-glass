/* Options renamed in one go (#827): the old name still works, deprecated, and the new one wins where both are given;
   a callback given under both names is called once. This file goes with the old names. */
import { describe, it, expect, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { Accordion, ActionSheet, Banner, Breadcrumbs, PageControl, Pagination, RangeCalendar, SearchField, VariantPager, type PaginationProps, type VariantPagerProps } from '../src';

const items = [{ value: 'a', title: 'A', content: 'aa' }, { value: 'b', title: 'B', content: 'bb' }];
const open = () => ['A', 'B'].filter((name) => screen.getByRole('button', { name }).getAttribute('aria-expanded') === 'true');
const press = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));

describe('renamed options', () => {
  it('Accordion: value, defaultValue, onChange → expanded, defaultExpanded, onExpandedChange', () => {
    const was = vi.fn(), now = vi.fn();
    const first = render(<Accordion items={items} defaultValue={['a']} onChange={was} />);
    expect(open()).toEqual(['A']);
    press('B'); expect(was.mock.calls).toEqual([[['a', 'b']]]); expect(open()).toEqual(['A', 'B']);
    first.unmount();
    const second = render(<Accordion items={items} defaultExpanded={[]} defaultValue={['a']} onExpandedChange={now} onChange={was} />);
    expect(open()).toEqual([]);
    press('B'); expect([was.mock.calls.length, now.mock.calls]).toEqual([1, [[['b']]]]);
    second.unmount();
    const { rerender } = render(<Accordion items={items} value={['a']} />);
    expect(open()).toEqual(['A']);
    rerender(<Accordion items={items} expanded={['b']} value={['a']} />);
    expect(open()).toEqual(['B']);
  });

  it('PageControl: onChange, onMedia → onPageChange, overMedia', () => {
    const was = vi.fn(), now = vi.fn(), dots = () => screen.getAllByRole('button'), media = () => !!document.querySelector('.sg-pagecontrol--on-media');
    const { rerender } = render(<PageControl count={3} page={0} onChange={was} onMedia />);
    fireEvent.click(dots()[1]); expect(was.mock.calls).toEqual([[1]]); expect(media()).toBe(true);
    rerender(<PageControl count={3} page={0} onChange={was} onPageChange={now} onMedia overMedia={false} />);
    fireEvent.click(dots()[2]); expect([was.mock.calls.length, now.mock.calls]).toEqual([1, [[2]]]); expect(media()).toBe(false);
  });

  it('Pagination: onChange → onPageChange', () => {
    const was = vi.fn(), now = vi.fn();
    const { rerender } = render(<Pagination page={1} pageCount={3} onChange={was} />);
    press(/next/i); expect(was.mock.calls).toEqual([[2]]);
    rerender(<Pagination page={1} pageCount={3} onChange={was} onPageChange={now} />);
    press(/next/i); expect([was.mock.calls.length, now.mock.calls]).toEqual([1, [[2]]]);
  });

  it('VariantPager: onChange → onVersionChange', () => {
    const was = vi.fn(), now = vi.fn();
    const { rerender } = render(<VariantPager version={1} versionCount={3} onChange={was} />);
    press(/next/i); expect(was.mock.calls).toEqual([[2]]);
    rerender(<VariantPager version={1} versionCount={3} onChange={was} onVersionChange={now} />);
    press(/next/i); expect([was.mock.calls.length, now.mock.calls]).toEqual([1, [[2]]]);
  });

  it('RangeCalendar: status → showStatus', () => {
    const line = () => document.querySelector('.sg-calendar__status') !== null;
    const { rerender } = render(<RangeCalendar aria-label="r" />);
    expect(line()).toBe(true);
    rerender(<RangeCalendar aria-label="r" status={false} />); expect(line()).toBe(false);
    rerender(<RangeCalendar aria-label="r" status={false} showStatus />); expect(line()).toBe(true);
  });

  it('cancelLabel, dismissLabel, moreLabel → labels; none reaches the page as an attribute', () => {
    const ui = (labels?: string) => <>
      <SearchField onCancel={() => {}} cancelLabel="old search" labels={{ cancel: labels && `${labels} search` }} />
      <Banner title="t" onDismiss={() => {}} dismissLabel="old banner" labels={{ dismiss: labels && `${labels} banner` }} />
      <Breadcrumbs maxItems={3} items={['a', 'b', 'c', 'd', 'e'].map((label) => ({ label, href: '#' }))} moreLabel="old trail" labels={{ more: labels && `${labels} trail` }} />
      <ActionSheet open onClose={() => {}} title="s" actions={[]} cancelLabel="old sheet" labels={{ cancel: labels && `${labels} sheet` }} />
    </>;
    const names = () => ['search', 'banner', 'trail', 'sheet'].map((k) => [...document.querySelectorAll('button')].map((b) => b.getAttribute('aria-label') ?? b.textContent!).find((t) => t.endsWith(` ${k}`)));
    const { rerender } = render(ui());
    expect(names()).toEqual(['old search', 'old banner', 'old trail', 'old sheet']);
    rerender(ui('new'));
    expect(names()).toEqual(['new search', 'new banner', 'new trail', 'new sheet']);
    /* null is content too: it is the new name's, not a reason to read the old one */
    rerender(<ActionSheet open onClose={() => {}} title="s" actions={[]} cancelLabel="old sheet" labels={{ cancel: null }} />);
    expect(screen.queryByRole('button', { name: 'old sheet' })).toBeNull();
    rerender(ui('new'));
    expect(document.querySelectorAll('[labels], [cancellabel], [dismisslabel], [morelabel]').length).toBe(0);
  });

  it('types: an app gives one of the two callbacks; a wrapper written for the old name still compiles', () => {
    interface Mine extends PaginationProps { extra?: boolean }
    const next = (p: Mine) => p.onChange(p.page + 1), Wrapped = ({ extra: _, ...p }: Mine) => <Pagination {...p} />;
    const go = vi.fn(); next({ page: 1, pageCount: 3, onChange: go }); expect(go).toHaveBeenCalledWith(2);
    const Versions = (p: Omit<VariantPagerProps, 'locale'>) => <VariantPager {...p} />;
    render(<><Wrapped page={1} pageCount={3} onChange={go} /><Versions version={1} versionCount={2} onChange={go} /></>);
    /* checked by `pnpm typecheck` */
    const wrong = () => [
      // @ts-expect-error neither callback
      <Pagination page={1} pageCount={3} />,
      // @ts-expect-error neither callback
      <VariantPager version={1} versionCount={3} />,
    ];
    expect(wrong).toBeTypeOf('function');
  });
});
