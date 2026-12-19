/* R-086: a source's or an attachment's address that is not a web, mail or file address (`javascript:`, as a model or a
   tool may write) is not made a link: React 18 renders such an href, which runs in the app's page when pressed */
import { describe, it, expect, afterEach } from 'vitest';
import { render, cleanup, fireEvent, screen, within } from '@testing-library/react';
import { AttachmentCard, Citation, SourceList, type SourceLinkProps } from '../src';

afterEach(cleanup);
const hrefs = (c: HTMLElement) => Array.from(c.querySelectorAll('a')).map((a) => a.getAttribute('href'));
const bad = ['javascript:alert(1)', ' JavaScript:alert(1)', 'java\tscript:alert(1)', '\u0001javascript:alert(1)', 'vbscript:msgbox(1)'];

describe('SourceList', () => {
  it.each(bad)('shows a source at %j as text, with no link', (url) => {
    const { container } = render(<SourceList sources={[{ title: 'Report', url }]} />);
    expect(hrefs(container)).toEqual([]);
    expect(container.textContent).toContain('Report');
  });
  it.each(['https://example.com/a', 'http://example.com/', '/docs/a', 'notes.html', '//example.com/x', 'mailto:ada@example.com'])('links a source at %j, as before', (url) => {
    const { container } = render(<SourceList sources={[{ title: 'Report', url }]} />);
    expect(hrefs(container)).toEqual([url]);
  });
});

/* an `href` in linkProps, which the type refuses, as an object made elsewhere could carry it */
const sneaky = { target: '_blank', href: 'javascript:alert(1)' } as SourceLinkProps;

describe('SourceList and Citation, given linkProps with an href', () => {
  it('link to the address of the source', () => {
    const { container } = render(<SourceList linkProps={sneaky} sources={[{ title: 'Report', url: 'https://example.com/a' }]} />);
    expect(hrefs(container)).toEqual(['https://example.com/a']);
    cleanup();
    render(<Citation index={1} linkProps={sneaky} source={{ title: 'Report', url: 'https://example.com/a' }} />);
    fireEvent.click(screen.getByRole('button'));
    expect(hrefs(screen.getByRole('dialog'))).toEqual(['https://example.com/a']);
  });
});

describe('Citation', () => {
  it('opens a card whose source at a javascript: address is text, with no link', () => {
    render(<Citation index={1} source={{ title: 'Report', url: 'javascript:alert(1)' }} />);
    fireEvent.click(screen.getByRole('button'));
    const card = screen.getByRole('dialog');
    expect(within(card).getByText('Report')).toBeTruthy();
    expect(hrefs(card)).toEqual([]);
  });
});

describe('AttachmentCard', () => {
  it.each(bad)('with an href of %j: no link (the card is as without one)', (href) => {
    const { container } = render(<AttachmentCard name="report.pdf" href={href} />);
    expect(hrefs(container)).toEqual([]);
    expect(container.querySelector('.sg-attachment__main')!.tagName).toBe('DIV');
  });
  it.each(['https://example.com/report.pdf', '/files/report.pdf', 'blob:https://example.com/0b7c', 'data:application/pdf;base64,JVBERi0='])('with an href of %j: a link, as before', (href) => {
    const { container } = render(<AttachmentCard name="report.pdf" href={href} />);
    expect(hrefs(container)).toEqual([href]);
  });
});

/* the address comes from outside: a long run of spaces in it must not hold the page (it took seconds, growing with the
   square of the run) */
describe('an address with a very long run of spaces inside', () => {
  const url = `/files/a${' '.repeat(100_000)}b`;
  it('is read at once, as a source and as a file', () => {
    expect(hrefs(render(<SourceList sources={[{ title: 'Report', url }]} />).container)).toEqual([url]);
    cleanup();
    expect(hrefs(render(<AttachmentCard name="report.pdf" href={url} />).container)).toEqual([url]);
  });
});
