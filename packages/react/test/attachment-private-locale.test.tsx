/* R-091: an AttachmentCard and the Composer's attachment limit in a locale Intl does not take (a private-use tag, from
   the option or the theme) format their numbers as en-US instead of throwing, as MessageList does */
import { describe, it, expect, afterEach } from 'vitest';
import { render, cleanup } from '@testing-library/react';
import { AttachmentCard, Composer, ThemeProvider, createTheme } from '../src';

afterEach(cleanup);

describe('a locale Intl refuses', () => {
  it('AttachmentCard: its size is written in en-US', () => {
    const { container } = render(<AttachmentCard locale="x-company" name="report.pdf" bytes={482_000} />);
    expect(container.querySelector('.sg-attachment__meta')!.textContent).toContain('482 kB');
  });
  it('AttachmentCard: its upload percent is written in en-US', () => {
    const { container } = render(<AttachmentCard locale="x-company" name="report.pdf" bytes={482_000} status="uploading" progress={0.4} />);
    expect(container.querySelector('.sg-attachment__meta')!.textContent).toContain('40%');
  });
  it('AttachmentCard: from the theme too', () => {
    const { container } = render(<ThemeProvider theme={createTheme({ locale: 'x-company' })}><AttachmentCard name="report.pdf" bytes={999} /></ThemeProvider>);
    expect(container.querySelector('.sg-attachment__meta')!.textContent).toContain('999 bytes');
  });
  it.each([
    ['files', { used: 2, max: 5, unit: 'files' as const }],
    ['bytes', { used: 1_200_000, max: 5_000_000, unit: 'bytes' as const }],
  ])('Composer: its limit in %s is drawn', (_, attachmentsLimit) => {
    expect(() => render(<Composer locale="x-company" aria-label="Message" onSend={() => {}} attachmentsLimit={attachmentsLimit} />)).not.toThrow();
  });
});
