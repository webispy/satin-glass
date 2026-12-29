/* R-205: Pagination, Meter, Stat and Timeline take a `locale` for their built-in words, as DataTable, KeyValueList
   and the charts do: their own option, then the nearest ThemeProvider's, then en-US */
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { Meter, Pagination, Stat, ThemeProvider, Timeline, TimelineItem, createTheme } from '../src';

afterEach(cleanup);
const noop = () => {};

describe('a locale of its own', () => {
  it('Pagination: its landmark and buttons in Korean', () => {
    render(<Pagination locale="ko-KR" page={2} pageCount={5} onPageChange={noop} />);
    expect(screen.getByRole('navigation', { name: '페이지 이동' })).toBeTruthy();
    expect(screen.getByRole('button', { name: '이전 페이지' })).toBeTruthy();
  });
  it('Meter: the word for no value in Korean', () => {
    const { container } = render(<Meter locale="ko-KR" label="Disk" value={Number.NaN} />);
    expect(container.textContent).toContain('알 수 없음');
  });
  it('Stat: the direction read in Korean', () => {
    const { container } = render(<Stat locale="ko-KR" label="Users" value="1,204" delta="+4%" />);
    expect(container.textContent).toContain('증가');
  });
  it('Timeline: each status read in Korean', () => {
    const { container } = render(<Timeline locale="ko-KR" aria-label="Steps"><TimelineItem title="Build" status="done" /></Timeline>);
    expect(container.textContent).toContain('완료');
  });
});

describe('a word in another language than the page\'s', () => {
  const ko = (ui: React.ReactElement) => render(<ThemeProvider theme={createTheme({ locale: 'ko-KR' })}>{ui}</ThemeProvider>);
  it('Pagination marks its own, and leaves the app\'s in the page\'s', () => {
    ko(<Pagination locale="en-US" page={2} pageCount={5} onPageChange={noop} labels={{ next: '다음' }} />);
    expect(screen.getByRole('navigation', { name: 'Pagination' }).lang).toBe('en-US');
    expect(screen.getByRole('button', { name: 'Previous page' }).closest('[lang]')!.getAttribute('lang')).toBe('en-US');
    expect(screen.getByRole('button', { name: '다음' }).lang).toBe('ko-KR');
  });
  it('Meter, Stat and Timeline mark theirs', () => {
    const { container } = ko(<>
      <Meter locale="en-US" label="Disk" value={Number.NaN} /><Stat locale="en-US" label="Users" value="1" delta="-2%" />
      <Timeline locale="en-US" aria-label="Steps"><TimelineItem title="Build" status="done" /></Timeline>
    </>);
    expect(Array.from(container.querySelectorAll('[lang="en-US"]')).map((e) => e.textContent!.replace(/^, /, '').trim())).toEqual(['Unavailable', 'Down', 'Completed']);
  });
  it('is not marked when the languages are the same, nor for an app\'s word', () => {
    const { container } = ko(<><Stat locale="ko" label="Users" value="1" delta="-2%" /><Stat locale="en-US" label="Users" value="1" delta="-2%" labels={{ down: '내림' }} /></>);
    expect(container.querySelectorAll('.sg-stat [lang]')).toHaveLength(0);
  });
});

describe('a locale Intl refuses', () => {
  it('Meter writes its percentage as in English, from its option or the theme', () => {
    const { container } = render(<><Meter locale="x-company" label="Disk" value={50} /><ThemeProvider theme={createTheme({ locale: 'x-company' })}><Meter label="Disk" value={25} /></ThemeProvider></>);
    expect(Array.from(container.querySelectorAll('.sg-meter__value')).map((e) => e.textContent)).toEqual(['50%', '25%']);
  });
});

describe('over the theme\'s, which still applies without one', () => {
  it('a component\'s own locale wins over the ThemeProvider\'s', () => {
    render(<ThemeProvider theme={createTheme({ locale: 'ko-KR' })}><Pagination locale="en-US" page={1} pageCount={3} onPageChange={noop} /></ThemeProvider>);
    expect(screen.getByRole('navigation', { name: 'Pagination' })).toBeTruthy();
  });
  it('left out, the ThemeProvider\'s, as before', () => {
    const { container } = render(<ThemeProvider theme={createTheme({ locale: 'ko-KR' })}><Stat label="Users" value="1" delta="-2%" /></ThemeProvider>);
    expect(container.textContent).toContain('감소');
  });
  it('with neither, English', () => {
    const { container } = render(<Timeline aria-label="Steps"><TimelineItem title="Build" status="current" /></Timeline>);
    expect(container.textContent).toContain('Current');
  });
});
