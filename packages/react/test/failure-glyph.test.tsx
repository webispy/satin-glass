/* #252: what failed is drawn with ErrorIcon (a circle with an exclamation), not the caution triangle (AlertIcon). The
   marks are compared with the exported glyphs, not by their path data. */
import { act, render, screen } from '@testing-library/react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { ReactElement } from 'react';
import { describe, expect, it } from 'vitest';
import { AlertIcon, AttachmentCard, Banner, ErrorIcon, InfoIcon, Message, MessageList } from '../src';

const inner = (el: Element | null | undefined) => el?.innerHTML;
const glyph = (icon: ReactElement) => { const d = document.createElement('div'); d.innerHTML = renderToStaticMarkup(icon); return inner(d.firstElementChild); };

describe('the failure glyph', () => {
  it('ErrorIcon is the chosen mark: the status circle with an exclamation mark, neither the triangle nor the "i"', () => {
    expect(glyph(<ErrorIcon />)).not.toBe(glyph(<AlertIcon />));
    expect(glyph(<ErrorIcon />)).not.toBe(glyph(<InfoIcon />));
    const { container } = render(<ErrorIcon />);
    const svg = container.querySelector('svg')!, circle = svg.querySelector('circle')!, paths = svg.querySelectorAll('path');
    expect([svg.getAttribute('aria-hidden'), svg.getAttribute('focusable'), svg.getAttribute('stroke'), svg.getAttribute('stroke-width')]).toEqual(['true', 'false', 'currentColor', '2']);
    expect([circle.getAttribute('cx'), circle.getAttribute('cy'), circle.getAttribute('r'), paths.length, paths[0].getAttribute('d')]).toEqual(['12', '12', '8.5', 1, 'M12 7.5v5.5M12 16.5h.01']);
  });
  it('an attachment that failed to upload', () => {
    const { container } = render(<AttachmentCard name="a.pdf" status="error" error="offline" />);
    expect(inner(container.querySelector('.sg-attachment__meta svg'))).toBe(glyph(<ErrorIcon />));
  });
  it('a message that failed to send', () => {
    const { container } = render(<Message speaker="user" status="failed" onRetry={() => {}}>hi</Message>);
    expect(inner(container.querySelector('.sg-message__alert'))).toBe(glyph(<ErrorIcon />));
  });
  it('earlier messages that failed to load', async () => {
    const { container } = render(
      <MessageList items={[{ id: 1 }]} itemKey={(m) => m.id} renderItem={() => <p>m</p>} hasOlder onLoadOlder={() => Promise.reject(new Error('offline'))} />,
    );
    await act(async () => { screen.getByRole('button', { name: /earlier/i }).click(); });
    await act(() => Promise.resolve());
    expect(inner(container.querySelector('.sg-messagelist__alert'))).toBe(glyph(<ErrorIcon />));
  });
});

describe('Banner', () => {
  it('danger draws the failure glyph, warning keeps the caution triangle', () => {
    const icon = (tone: 'danger' | 'warning') => inner(render(<Banner tone={tone} title="T" />).container.querySelector('.sg-banner__icon svg'));
    expect(icon('danger')).toBe(glyph(<ErrorIcon />));
    expect(icon('warning')).toBe(glyph(<AlertIcon />));
  });
  it('an icon given still replaces the tone\'s', () => {
    const { container } = render(<Banner tone="danger" title="T" icon={<AlertIcon />} />);
    expect(inner(container.querySelector('.sg-banner__icon svg'))).toBe(glyph(<AlertIcon />));
  });
});
