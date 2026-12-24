/* AttachmentCard (#17): the call with nothing set, the size in decimal units in the locale (promoted when it rounds to
   1000), the type word from the MIME type or the extension, the name split into a stem and its extension, the buttons
   each status shows (queued included), their names in each language and the card's own words, what is said when an upload ends (once,
   and nothing on mounting), the progress bar's amount (clamped, or none), a link or a button as the primary action,
   the thumbnail and its fallback, and server rendering. Layout, right-to-left fills and the themes are measured in the
   browser in tests/e2e/spec/attachment.spec.mjs. */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { createRef, StrictMode, Suspense, startTransition, useState, type ComponentProps } from 'react';
import { renderToString } from 'react-dom/server';
import { hydrateRoot } from 'react-dom/client';
import { AttachmentCard, ThemeProvider, createTheme } from '../src';
import { easing, motions, reducedMotion, Spring, timing } from '@satin-glass/core';

const status = () => document.querySelector('[role=status]')!;
const meta = () => document.querySelector('.sg-attachment__meta')!.textContent;
const names = () => screen.queryAllByRole('button').filter((b) => !b.classList.contains('sg-attachment__main')).map((b) => b.getAttribute('aria-label'));
const ko = createTheme({ locale: 'ko-KR' });
type P = ComponentProps<typeof AttachmentCard>;

describe('AttachmentCard: the call with nothing set', () => {
  it('a group named by the file name, static (no tab stop), "PDF" below it, a document glyph, no buttons and nothing said', () => {
    const ref = createRef<HTMLDivElement>();
    const { container } = render(<AttachmentCard ref={ref} name="report.pdf" />);
    const root = container.firstElementChild as HTMLElement;
    expect(ref.current).toBe(root);
    expect([root.className, root.getAttribute('data-status'), root.style.getPropertyValue('--_actions')]).toEqual(['sg-attachment', 'done', '0']);
    expect(screen.getByRole('group', { name: 'report.pdf' })).toBe(root);
    expect(container.querySelectorAll('a, button, [tabindex]')).toHaveLength(0);
    const main = root.querySelector('.sg-attachment__main')!;
    expect([main.tagName, main.getAttribute('title')]).toEqual(['DIV', 'report.pdf']);
    expect(meta()).toBe('PDF');
    expect(root.querySelector('.sg-attachment__tile')!.getAttribute('aria-hidden')).toBe('true');
    expect([root.querySelector('.sg-attachment__tile svg'), root.querySelector('img')]).toEqual([expect.anything(), null]);
    expect([screen.queryByRole('progressbar'), status().textContent]).toEqual([null, '']);
  });
  it('the app’s names: a nonblank aria-labelledby, else a nonblank aria-label, else the file name', () => {
    const { rerender, container } = render(<><span id="lab">Contract</span><AttachmentCard name="a.pdf" aria-labelledby="lab" aria-label="Ignored" /></>);
    expect(screen.getByRole('group', { name: 'Contract' })).toBeTruthy();
    rerender(<><span id="lab">Contract</span><AttachmentCard name="a.pdf" aria-labelledby={undefined} /></>);
    expect(screen.getByRole('group', { name: 'a.pdf' })).toBeTruthy();
    rerender(<><span id="lab">Contract</span><AttachmentCard name="a.pdf" aria-label="   " /></>);
    expect(screen.getByRole('group', { name: 'a.pdf' })).toBeTruthy();
    rerender(<><span id="lab">Contract</span><AttachmentCard name="a.pdf" aria-labelledby="  " aria-label="Signed copy" /></>);
    const g = screen.getByRole('group', { name: 'Signed copy' });
    expect([g.hasAttribute('aria-labelledby'), container.querySelectorAll('[role=group]').length]).toEqual([false, 1]);
  });
  it('its own options reach the root; the file options do not', () => {
    const { container } = render(<AttachmentCard name="a.png" bytes={10} mimeType="image/png" thumbnailSrc="t.png" id="x" className="mine" style={{ color: 'red' }} data-k="v" aria-describedby="d" />);
    const root = container.firstElementChild as HTMLElement;
    expect([root.id, root.className, root.style.color, root.getAttribute('data-k'), root.getAttribute('aria-describedby')]).toEqual(['x', 'sg-attachment mine', 'red', 'v', 'd']);
    for (const a of ['name', 'bytes', 'mimetype', 'mimeType', 'thumbnailsrc', 'src']) expect(root.hasAttribute(a)).toBe(false);
  });
  it('an aria-label of the app’s names the group in place of the file name', () => {
    render(<AttachmentCard name="a.pdf" aria-label="Contract" />);
    const g = screen.getByRole('group', { name: 'Contract' });
    expect(g.hasAttribute('aria-labelledby')).toBe(false);
  });
});

describe('AttachmentCard: the size', () => {
  const sizeOf = (bytes: number, locale?: string) => { const { unmount } = render(<AttachmentCard name="r.pdf" bytes={bytes} locale={locale} />); const m = meta(); unmount(); return m; };
  it('decimal units, three significant digits, in en-US', () => {
    expect([482_133, 1_500_000, 2_000_000_000, 7_340_032, 1_000, 999_999_999_999].map((b) => sizeOf(b))).toEqual(
      ['PDF · 482 kB', 'PDF · 1.5 MB', 'PDF · 2 GB', 'PDF · 7.34 MB', 'PDF · 1 kB', 'PDF · 1 TB']);
  });
  it('promoted when the rounding reaches 1000: 999,500 bytes is 1 MB', () => {
    expect([sizeOf(999_500), sizeOf(999_499), sizeOf(999_950_000)]).toEqual(['PDF · 1 MB', 'PDF · 999 kB', 'PDF · 1 GB']);
  });
  it('whole bytes below 1000, zero shown', () => {
    const byte = (n: number) => new Intl.NumberFormat('en-US', { style: 'unit', unit: 'byte', unitDisplay: 'long' }).format(n);
    expect([sizeOf(0), sizeOf(999), sizeOf(1)]).toEqual([`PDF · ${byte(0)}`, `PDF · ${byte(999)}`, `PDF · ${byte(1)}`]);
  });
  it('-0 bytes is 0', () => {
    const zero = new Intl.NumberFormat('en-US', { style: 'unit', unit: 'byte', unitDisplay: 'long' }).format(0);
    expect(sizeOf(-0)).toBe(`PDF · ${zero}`);
    expect(sizeOf(-0)).not.toContain('-');
  });
  it('missing, negative, fractional or not finite: no size', () => {
    for (const b of [undefined, -1, 1.5, NaN, Infinity]) {
      const { unmount } = render(<AttachmentCard name="r.pdf" bytes={b} />);
      expect(meta()).toBe('PDF');
      unmount();
    }
  });
  it('in the full locale: Korean from the theme, German by its own locale', () => {
    const kb = (l: string, v: number) => new Intl.NumberFormat(l, { style: 'unit', unit: 'kilobyte', unitDisplay: 'short', maximumSignificantDigits: 3 }).format(v);
    const { rerender } = render(<ThemeProvider theme={ko}><AttachmentCard name="r.pdf" bytes={482_133} /></ThemeProvider>);
    expect(meta()).toBe(`PDF · ${kb('ko-KR', 482.133)}`);
    rerender(<ThemeProvider theme={ko}><AttachmentCard name="r.zip" bytes={1_234} locale="de-DE" /></ThemeProvider>);
    expect(meta()).toBe(`Archive · ${kb('de-DE', 1.234)}`);
    expect(meta()).toContain('1,23');
  });
});

describe('AttachmentCard: the type word', () => {
  const typeOf = (name: string, mimeType?: string, locale?: string) => { const { unmount } = render(<AttachmentCard name={name} mimeType={mimeType} locale={locale} />); const m = meta(); unmount(); return m; };
  it('a MIME type it knows wins, case and parameters aside', () => {
    expect([
      typeOf('x', 'image/png'), typeOf('x', 'IMAGE/HEIC'), typeOf('x', 'video/mp4'), typeOf('x', 'audio/mpeg'), typeOf('x.png', 'application/pdf'),
      typeOf('x', 'text/plain; charset=utf-8'), typeOf('x', 'text/csv'), typeOf('x', 'application/zip'), typeOf('x', 'application/json'),
      typeOf('x', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'),
    ]).toEqual(['Image', 'Image', 'Video', 'Audio', 'PDF', 'Text', 'Spreadsheet', 'Archive', 'Text', 'Spreadsheet']);
  });
  it('absent, generic or unknown MIME: the final extension, whatever its case; else "File"', () => {
    expect([
      typeOf('photo.JPG'), typeOf('backup.tar.gz', 'application/octet-stream'), typeOf('sheet.csv', 'application/x-unknown'), typeOf('notes.md'),
      typeOf('clip.mov'), typeOf('song.flac'), typeOf('deck.key'), typeOf('.env'), typeOf('README'), typeOf('report.'), typeOf('x', 'application/octet-stream'),
    ]).toEqual(['Image', 'Archive', 'Spreadsheet', 'Text', 'Video', 'Audio', 'File', 'File', 'File', 'File', 'File']);
  });
  it('an extension that names an object property is no type', () => {
    expect(['report.constructor', 'x.__proto__', 'a.toString', 'b.hasOwnProperty', 'c.valueOf'].map((n) => typeOf(n))).toEqual(['File', 'File', 'File', 'File', 'File']);
  });
  it('the words in Korean, and the card’s own', () => {
    expect(['a.pdf', 'a.png', 'a.mp4', 'a.mp3', 'a.txt', 'a.zip', 'a.xlsx', 'a.key'].map((n) => typeOf(n, undefined, 'ko-KR'))).toEqual(
      ['PDF', '이미지', '동영상', '오디오', '텍스트', '압축 파일', '스프레드시트', '파일']);
    render(<AttachmentCard name="a.png" labels={{ types: { image: 'Picture' } }} />);
    expect(meta()).toBe('Picture');
  });
});

describe('AttachmentCard: the name', () => {
  const parts = (name: string) => {
    const { container, unmount } = render(<AttachmentCard name={name} />);
    const n = container.querySelector('.sg-attachment__name')!;
    const out = [n.querySelector('bdi')!.textContent, n.querySelector('.sg-attachment__stem')!.textContent, n.querySelector('.sg-attachment__ext')?.textContent ?? null];
    unmount();
    return out;
  };
  it('the whole name once for screen readers; the stem and the final extension shown apart', () => {
    expect(parts('annual-2026.pdf')).toEqual(['annual-2026.pdf', 'annual-2026', '.pdf']);
    expect(parts('backup.tar.gz')).toEqual(['backup.tar.gz', 'backup.tar', '.gz']);
    expect(parts('회의록 최종본.hwp')).toEqual(['회의록 최종본.hwp', '회의록 최종본', '.hwp']);
  });
  it('a long name keeps the last letters of its stem beside the extension (#609 R-248)', () => {
    const split = (name: string) => {
      const { container, unmount } = render(<AttachmentCard name={name} />);
      const out = ['stem', 'tail', 'ext'].map((k) => container.querySelector(`.sg-attachment__${k}`)?.textContent ?? null);
      unmount(); return out;
    };
    expect(split('제주 성산일출봉 해돋이, 2026년 여름 여행.jpg')).toEqual(['제주 성산일출봉 해돋이, 2026년 여름 ', '여행', '.jpg']);
    expect(split('quarterly-report.xlsx')).toEqual(['quarterly-rep', 'ort', '.xlsx']);
    /* short, without an extension or with a long one, letters that join or combine: one piece */
    for (const n of ['notes 2026.md', 'a name with no extension', 'quarterly-report.sketchfile', 'تقرير الميزانية السنوية النهائي.xlsx', 'वार्षिक रिपोर्ट २०२६ अंतिम.pdf', 'holiday pictures 👩‍👩‍👧.jpg', 're\u0301sume\u0301 for the board.pdf', '123456789012.pdf']) expect(split(n)[1], n).toBeNull();
  });
  it('no extension: ".env", "README", "report.", and a last dot before a space', () => {
    expect(['.env', 'README', 'report.', 'v2. final notes'].map(parts)).toEqual([
      ['.env', '.env', null], ['README', 'README', null], ['report.', 'report.', null], ['v2. final notes', 'v2. final notes', null]]);
  });
  it('the whole name is in a bdi of its own direction, the shown parts hidden from screen readers', () => {
    const { container } = render(<AttachmentCard name="تقرير.pdf" />);
    const bdi = container.querySelector('bdi')!, shown = container.querySelector('.sg-attachment__shown')!;
    expect([bdi.getAttribute('dir'), shown.getAttribute('dir'), shown.getAttribute('aria-hidden')]).toEqual(['auto', 'auto', 'true']);
    expect(screen.getByRole('group', { name: 'تقرير.pdf' })).toBeTruthy();
  });
  it('the extension has a direction of its own, so ".xlsx" reads as it is after a right-to-left stem', () => {
    const { container } = render(<AttachmentCard name="تقرير.xlsx" />);
    expect([container.querySelector('.sg-attachment__ext')!.getAttribute('dir'), container.querySelector('.sg-attachment__ext')!.textContent]).toEqual(['auto', '.xlsx']);
  });
  it('a blank name: the type word names the card and its buttons', () => {
    render(<AttachmentCard name="  " mimeType="image/png" onRemove={() => {}} />);
    expect([screen.getByRole('group').getAttribute('aria-labelledby') && document.getElementById(screen.getByRole('group').getAttribute('aria-labelledby')!)!.querySelector('bdi')!.textContent, names()]).toEqual(['Image', ['Remove Image']]);
  });
});

describe('AttachmentCard: status and buttons', () => {
  const all = { onCancel: vi.fn(), onRetry: vi.fn(), onRemove: vi.fn() };
  it('each status shows its buttons, only those with a callback, after the primary action', () => {
    const { rerender, container } = render(<AttachmentCard name="r.pdf" {...all} onOpen={() => {}} />);
    expect(names()).toEqual(['Remove r.pdf']);
    rerender(<AttachmentCard name="r.pdf" status="uploading" {...all} onOpen={() => {}} />);
    expect(names()).toEqual(['Cancel upload of r.pdf']);
    rerender(<AttachmentCard name="r.pdf" status="error" {...all} onOpen={() => {}} />);
    expect(names()).toEqual(['Retry upload of r.pdf', 'Remove r.pdf']);
    /* tab order: the primary action first, then the card's buttons */
    expect([...container.querySelectorAll('button')].map((b) => (b.classList.contains('sg-attachment__main') ? 'main' : b.getAttribute('aria-label')))).toEqual(['main', 'Retry upload of r.pdf', 'Remove r.pdf']);
    expect((container.firstElementChild as HTMLElement).style.getPropertyValue('--_actions')).toBe('2');
    rerender(<AttachmentCard name="r.pdf" status="error" onRemove={all.onRemove} />);
    expect(names()).toEqual(['Remove r.pdf']);
    rerender(<AttachmentCard name="r.pdf" status="uploading" onRemove={all.onRemove} onRetry={all.onRetry} />);
    expect(names()).toEqual([]);
    rerender(<AttachmentCard name="r.pdf" onCancel={all.onCancel} onRetry={all.onRetry} />);
    expect(names()).toEqual([]);
    /* queued: Remove alone (nothing is being sent, nothing has failed), and only with its callback */
    rerender(<AttachmentCard name="r.pdf" status="queued" {...all} />);
    expect(names()).toEqual(['Remove r.pdf']);
    rerender(<AttachmentCard name="r.pdf" status="queued" onCancel={all.onCancel} onRetry={all.onRetry} />);
    expect(names()).toEqual([]);
  });
  it('each button calls its own callback', () => {
    const { rerender } = render(<AttachmentCard name="r.pdf" status="uploading" {...all} />);
    fireEvent.click(screen.getByRole('button', { name: 'Cancel upload of r.pdf' }));
    rerender(<AttachmentCard name="r.pdf" status="error" {...all} />);
    fireEvent.click(screen.getByRole('button', { name: 'Retry upload of r.pdf' }));
    fireEvent.click(screen.getByRole('button', { name: 'Remove r.pdf' }));
    expect([all.onCancel.mock.calls.length, all.onRetry.mock.calls.length, all.onRemove.mock.calls.length]).toEqual([1, 1, 1]);
  });
  it('a focused button that goes with its status hands the focus on: to the card’s first button, else the primary action', () => {
    const { rerender } = render(<AttachmentCard name="r.pdf" status="error" {...all} onOpen={() => {}} />);
    screen.getByRole('button', { name: 'Retry upload of r.pdf' }).focus();
    rerender(<AttachmentCard name="r.pdf" status="uploading" {...all} onOpen={() => {}} />);
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Cancel upload of r.pdf' }));
    rerender(<AttachmentCard name="r.pdf" status="done" {...all} onOpen={() => {}} />);
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Remove r.pdf' }));
    /* no button in the new status: the primary action */
    rerender(<AttachmentCard name="r.pdf" status="uploading" onRemove={all.onRemove} onOpen={() => {}} />);
    expect(document.activeElement).toBe(screen.getByRole('button', { name: /^r\.pdf / }));
  });
  it('queued → uploading → queued: a focused Remove hands the focus to Cancel, and Cancel back to Remove', () => {
    const { rerender } = render(<AttachmentCard name="r.pdf" status="queued" {...all} />);
    screen.getByRole('button', { name: 'Remove r.pdf' }).focus();
    rerender(<AttachmentCard name="r.pdf" status="uploading" {...all} />);
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Cancel upload of r.pdf' }));
    rerender(<AttachmentCard name="r.pdf" status="queued" {...all} />);
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Remove r.pdf' }));
  });
  it('a button the focus had left is not focused again when its status goes', async () => {
    const { rerender } = render(<><button>elsewhere</button><AttachmentCard name="r.pdf" status="error" {...all} /></>);
    screen.getByRole('button', { name: 'Retry upload of r.pdf' }).focus();
    screen.getByRole('button', { name: 'elsewhere' }).focus();
    (document.activeElement as HTMLElement).blur();
    await act(async () => { await Promise.resolve(); });
    rerender(<><button>elsewhere</button><AttachmentCard name="r.pdf" status="uploading" {...all} /></>);
    expect(document.activeElement).toBe(document.body);
  });
  it('focus moved away (blur) and the status changed in the same task: the focus is not taken back', () => {
    const { rerender } = render(<><button>elsewhere</button><AttachmentCard name="r.pdf" status="error" {...all} /></>);
    screen.getByRole('button', { name: 'Retry upload of r.pdf' }).focus();
    (document.activeElement as HTMLElement).blur();
    rerender(<><button>elsewhere</button><AttachmentCard name="r.pdf" status="uploading" {...all} /></>);
    expect(document.activeElement).toBe(document.body);
    /* moved to another control: left there */
    rerender(<><button>elsewhere</button><AttachmentCard name="r.pdf" status="error" {...all} /></>);
    screen.getByRole('button', { name: 'Retry upload of r.pdf' }).focus();
    screen.getByRole('button', { name: 'elsewhere' }).focus();
    rerender(<><button>elsewhere</button><AttachmentCard name="r.pdf" status="uploading" {...all} /></>);
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'elsewhere' }));
  });
  it('Retry, away and back to Retry in one task, then the status changes: the focus is handed on', async () => {
    const { rerender } = render(<><button>elsewhere</button><AttachmentCard name="r.pdf" status="error" {...all} /></>);
    const retry = screen.getByRole('button', { name: 'Retry upload of r.pdf' });
    retry.focus();
    screen.getByRole('button', { name: 'elsewhere' }).focus();
    retry.focus();
    /* any queued work settles first */
    await act(async () => { await Promise.resolve(); });
    rerender(<><button>elsewhere</button><AttachmentCard name="r.pdf" status="uploading" {...all} /></>);
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Cancel upload of r.pdf' }));
  });
  it('a render that keeps the focused button changes nothing', () => {
    const { rerender } = render(<AttachmentCard name="r.pdf" status="error" {...all} />);
    const remove = screen.getByRole('button', { name: 'Remove r.pdf' });
    remove.focus();
    rerender(<AttachmentCard name="r.pdf" status="error" error="Again" {...all} />);
    expect(document.activeElement).toBe(remove);
  });
  it('an unknown status is treated as done', () => {
    const { container } = render(<AttachmentCard name="r.pdf" status={'pending' as P['status']} bytes={2000} />);
    expect([container.firstElementChild!.getAttribute('data-status'), meta()]).toEqual(['done', 'PDF · 2 kB']);
  });
  it('the second line: uploading (with the percent, or without), the failure (its own message, or the default) with a danger icon', () => {
    const { rerender, container } = render(<AttachmentCard name="r.pdf" bytes={482_133} status="uploading" progress={0.42} />);
    expect(meta()).toBe('Uploading 42%');
    rerender(<AttachmentCard name="r.pdf" status="uploading" />);
    expect(meta()).toBe('Uploading');
    rerender(<AttachmentCard name="r.pdf" status="error" progress={0.4} />);
    expect([meta(), container.querySelector('.sg-attachment__meta svg')?.getAttribute('aria-hidden'), screen.queryByRole('progressbar')]).toEqual(['Upload failed', 'true', null]);
    rerender(<AttachmentCard name="r.pdf" status="error" error="The file is larger than 25 MB." />);
    expect(meta()).toBe('The file is larger than 25 MB.');
    /* queued: the words, then the size; the words alone with no size; no bar, no icon, progress and error ignored */
    rerender(<AttachmentCard name="r.pdf" bytes={482_133} status="queued" progress={0.4} error="ignored" />);
    expect([meta(), container.firstElementChild!.getAttribute('data-status'), screen.queryByRole('progressbar'), container.querySelector('.sg-attachment__meta svg')])
      .toEqual(['Uploads when sent · 482 kB', 'queued', null, null]);
    rerender(<AttachmentCard name="r.pdf" status="queued" />);
    expect(meta()).toBe('Uploads when sent');
    /* error is for a failure only */
    rerender(<AttachmentCard name="r.pdf" error="ignored" bytes={2000} />);
    expect([meta(), container.querySelector('.sg-attachment__meta svg')]).toEqual(['PDF · 2 kB', null]);
  });
  it('the words in Korean from the theme, the card’s own locale, then its own words', () => {
    const { rerender } = render(<ThemeProvider theme={ko}><AttachmentCard name="r.pdf" status="error" onRetry={() => {}} onRemove={() => {}} /></ThemeProvider>);
    expect([names(), meta()]).toEqual([['r.pdf 업로드 다시 시도', 'r.pdf 제거'], '업로드 실패']);
    rerender(<ThemeProvider theme={ko}><AttachmentCard name="r.pdf" status="uploading" progress={0.5} onCancel={() => {}} /></ThemeProvider>);
    expect([names(), meta(), screen.getByRole('progressbar').getAttribute('aria-label')]).toEqual([['r.pdf 업로드 취소'], '업로드 중 50%', 'r.pdf 업로드 중']);
    rerender(<ThemeProvider theme={ko}><AttachmentCard name="r.pdf" status="uploading" locale="en-GB" onCancel={() => {}} /></ThemeProvider>);
    expect([names(), meta()]).toEqual([['Cancel upload of r.pdf'], 'Uploading']);
    rerender(<ThemeProvider theme={ko}><AttachmentCard name="r.pdf" status="uploading" progress={0.5} onCancel={() => {}}
      labels={{ cancel: (n) => `Stop ${n}`, uploadingPercent: (p) => `Sending ${p}`, progressName: (n) => `Sending ${n}` }} /></ThemeProvider>);
    expect([names(), meta(), screen.getByRole('progressbar').getAttribute('aria-label')]).toEqual([['Stop r.pdf'], 'Sending 50%', 'Sending r.pdf']);
    rerender(<ThemeProvider theme={ko}><AttachmentCard name="r.pdf" status="error" onRetry={() => {}} onRemove={() => {}} labels={{ retry: (n) => `Again ${n}`, remove: (n) => `Drop ${n}`, failed: 'Did not send' }} /></ThemeProvider>);
    expect([names(), meta()]).toEqual([['Again r.pdf', 'Drop r.pdf'], 'Did not send']);
    rerender(<ThemeProvider theme={ko}><AttachmentCard name="r.pdf" status="uploading" labels={{ uploading: 'Sending' }} /></ThemeProvider>);
    expect(meta()).toBe('Sending');
    rerender(<ThemeProvider theme={ko}><AttachmentCard name="r.pdf" status="queued" bytes={482_133} onRemove={() => {}} /></ThemeProvider>);
    expect([names(), meta()]).toEqual([['r.pdf 제거'], '보낼 때 업로드 · 482kB']);
    rerender(<ThemeProvider theme={ko}><AttachmentCard name="r.pdf" status="queued" bytes={482_133} labels={{ queued: 'Sent with the message' }} /></ThemeProvider>);
    expect(meta()).toBe('Sent with the message · 482kB');
  });
  it('queued: an actionable card’s name has the file name and the queued words (all it shows)', () => {
    render(<AttachmentCard name="r.pdf" bytes={2000} status="queued" onOpen={() => {}} />);
    expect(screen.getByRole('button', { name: 'r.pdf Uploads when sent · 2 kB' })).toBeTruthy();
  });
});

describe('AttachmentCard: the progress bar', () => {
  const bar = () => screen.getByRole('progressbar');
  const fill = () => bar().querySelector<HTMLElement>('.sg-attachment__fill')!;
  /* the amount drawn (the spring's, as the fill's --_p); a new card's first amount is drawn at once */
  const drawn = () => fill().style.getPropertyValue('--_p');
  it('named "Uploading {name}", 0–100, the fill’s amount in its style', () => {
    render(<AttachmentCard name="r.pdf" status="uploading" progress={0.42} />);
    expect([bar().getAttribute('aria-label'), bar().getAttribute('aria-valuemin'), bar().getAttribute('aria-valuemax'), bar().getAttribute('aria-valuenow'), bar().hasAttribute('data-indeterminate'), drawn()])
      .toEqual(['Uploading r.pdf', '0', '100', '42', false, '0.4200']);
  });
  it('clamped to 0..1; missing or not finite, no amount', () => {
    let r = render(<AttachmentCard name="r.pdf" status="uploading" progress={1.7} />);
    expect([bar().getAttribute('aria-valuenow'), drawn(), meta()]).toEqual(['100', '1.0000', 'Uploading 100%']);
    r.unmount();
    r = render(<AttachmentCard name="r.pdf" status="uploading" progress={-0.2} />);
    expect([bar().getAttribute('aria-valuenow'), drawn(), meta()]).toEqual(['0', '0.0000', 'Uploading 0%']);
    r.unmount();
    for (const p of [undefined, NaN, Infinity]) {
      const { unmount } = render(<AttachmentCard name="r.pdf" status="uploading" progress={p} />);
      expect([bar().hasAttribute('aria-valuenow'), bar().hasAttribute('data-indeterminate'), drawn(), meta()]).toEqual([false, true, '', 'Uploading']);
      unmount();
    }
  });
  it('one rounding for the words and the value', () => {
    const { rerender } = render(<AttachmentCard name="r.pdf" status="uploading" progress={0.145} />);
    const pair = () => [meta(), bar().getAttribute('aria-valuenow')];
    expect(pair()).toEqual([`Uploading ${Math.round(0.145 * 100)}%`, String(Math.round(0.145 * 100))]);
    for (const p of [0.005, 0.125, 0.995, 0.335, 0.285]) {
      rerender(<AttachmentCard name="r.pdf" status="uploading" progress={p} />);
      const [m, v] = pair();
      expect(m).toBe(`Uploading ${v}%`);
    }
  });
  it('only while uploading', () => {
    const { rerender } = render(<AttachmentCard name="r.pdf" progress={0.5} />);
    expect(screen.queryByRole('progressbar')).toBeNull();
    rerender(<AttachmentCard name="r.pdf" status="error" progress={0.5} />);
    expect(screen.queryByRole('progressbar')).toBeNull();
  });
});

/* the bar on the JS spring (design language §7, rule 1): frames are stepped by hand (requestAnimationFrame and the
   clock held), and the amount drawn is read from the fill each frame */
describe('AttachmentCard: the bar’s motion', () => {
  afterEach(() => { vi.restoreAllMocks(); });
  const clock = () => {
    let now = 1000;
    const queue: FrameRequestCallback[] = [];
    vi.spyOn(performance, 'now').mockImplementation(() => now);
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => { queue.push(cb); return queue.length; });
    vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {});
    return { step: (ms = 16) => { now += ms; const run = queue.splice(0); act(() => { for (const cb of run) cb(now); }); }, waiting: () => queue.length };
  };
  /* every fade asked for, with the amount drawn at that moment; each finishes when the test says */
  const fades = () => {
    const calls: { el: Element; keyframes: Keyframe[]; options: KeyframeAnimationOptions; drawn: number; finish: () => void; cancel: () => void }[] = [];
    vi.spyOn(Element.prototype, 'animate').mockImplementation(function (this: Element, keyframes, options) {
      let finish = () => {}, cancel = () => {};
      const finished = new Promise<void>((r, j) => { finish = r; cancel = () => j(new DOMException('cancelled', 'AbortError')); });
      calls.push({ el: this, keyframes: keyframes as Keyframe[], options: options as KeyframeAnimationOptions, drawn: amountIn(this), finish, cancel });
      return { finished, cancel } as unknown as Animation;
    });
    return calls;
  };
  const amountIn = (el: Element | Document = document) => parseFloat(el.querySelector<HTMLElement>('.sg-attachment__fill')?.style.getPropertyValue('--_p') ?? 'NaN');
  const track = () => document.querySelector<HTMLElement>('.sg-attachment__track');

  it('keeps its speed when the next amount arrives mid-flight (no restart from rest)', () => {
    const { step } = clock();
    const { rerender } = render(<AttachmentCard name="r.pdf" status="uploading" progress={0} />);
    /* an amount every 96 ms (six frames), 0.1 further each time, as a steady upload ticks */
    const xs: number[] = [amountIn()], ticks: number[] = [];
    for (let k = 1; k <= 6; k++) {
      rerender(<AttachmentCard name="r.pdf" status="uploading" progress={k / 10} />);
      ticks.push(xs.length - 1);   /* speed[i] is the frame from xs[i] to xs[i + 1]: this one is the first after the new amount */
      for (let f = 0; f < 6; f++) { step(); xs.push(amountIn()); }
    }
    const speed = xs.slice(1).map((x, i) => (x - xs[i]) / 0.016);
    /* from the second amount on, the frame just after each new amount is as fast as the frame before it or faster
       (kept: 1.1–1.25 times); a spring that started again from rest drops to under half (0.35–0.47) */
    for (const t of ticks.slice(1)) expect(speed[t] / speed[t - 1]).toBeGreaterThan(0.8);
    /* and no frame from the second amount to the end of the last comes near a stop while the target moves on (kept:
       the slowest 0.7 of the fastest; from rest: 0.29) */
    const steady = speed.slice(ticks[1], ticks[5] + 6), peak = Math.max(...steady);
    expect(Math.min(...steady) / peak).toBeGreaterThan(0.5);
  });

  it('done: the bar is no longer a progressbar, runs on to the end on the spring, and only then fades out (timing.leave, easing.exit) and goes', async () => {
    const { step } = clock();
    const calls = fades();
    const { rerender } = render(<AttachmentCard name="r.pdf" status="uploading" progress={0.5} />);
    rerender(<AttachmentCard name="r.pdf" status="done" />);
    expect([screen.queryByRole('progressbar'), track()?.getAttribute('aria-hidden'), track()?.getAttribute('data-leaving')]).toEqual([null, 'true', 'done']);
    expect(calls).toHaveLength(0);
    const xs = [amountIn()];
    for (let f = 0; f < 60 && calls.length === 0; f++) { step(); xs.push(amountIn()); }
    /* it moved on from where it was, never backwards, and was full when the fade began */
    expect(xs.every((x, i) => i === 0 || x >= xs[i - 1])).toBe(true);
    expect(calls).toHaveLength(1);
    expect(calls[0].el).toBe(track());
    expect(calls[0].drawn).toBeGreaterThanOrEqual(0.998);
    expect([calls[0].keyframes, calls[0].options.duration, calls[0].options.easing]).toEqual([[{ opacity: 1 }, { opacity: 0 }], timing.leave, easing.exit]);
    /* within the time the spring takes to come close (smooth, lively: 172 ms to 90 %), well before it settles */
    expect(xs.length - 1).toBeLessThan(30);
    expect(track()).not.toBeNull();
    await act(async () => { calls[0].finish(); await Promise.resolve(); });
    expect(track()).toBeNull();
  });

  it('done when already full, or with no amount: fades at once', async () => {
    clock();
    const calls = fades();
    const { rerender } = render(<AttachmentCard name="r.pdf" status="uploading" progress={1} />);
    rerender(<AttachmentCard name="r.pdf" status="done" />);
    expect(calls.map((c) => c.drawn)).toEqual([1]);
    await act(async () => { calls[0].finish(); await Promise.resolve(); });
    expect(track()).toBeNull();
    rerender(<AttachmentCard name="r.pdf" status="uploading" />);
    rerender(<AttachmentCard name="r.pdf" status="done" />);
    /* the travelling part keeps travelling as it fades */
    expect([calls.length, track()?.hasAttribute('data-indeterminate')]).toEqual([2, true]);
    await act(async () => { calls[1].finish(); await Promise.resolve(); });
    expect(track()).toBeNull();
  });

  it('error: fades at once from where it stopped, not to the end', async () => {
    const { step } = clock();
    const calls = fades();
    const { rerender } = render(<AttachmentCard name="r.pdf" status="uploading" progress={0.3} />);
    rerender(<AttachmentCard name="r.pdf" status="error" />);
    expect([screen.queryByRole('progressbar'), track()?.getAttribute('data-leaving'), calls.length, calls[0]?.drawn]).toEqual([null, 'error', 1, 0.3]);
    for (let f = 0; f < 10; f++) step();
    expect(amountIn()).toBe(0.3);
    await act(async () => { calls[0].finish(); await Promise.resolve(); });
    expect(track()).toBeNull();
  });

  it('a new upload while the bar leaves: the old bar goes at once, the new one starts from its own amount', () => {
    clock();
    const calls = fades();
    const { rerender } = render(<AttachmentCard name="r.pdf" status="uploading" progress={0.5} />);
    const old = track();
    rerender(<AttachmentCard name="r.pdf" status="done" />);
    rerender(<AttachmentCard name="r.pdf" status="uploading" progress={0.2} />);
    expect([old!.isConnected, document.querySelectorAll('.sg-attachment__track').length, screen.getByRole('progressbar').getAttribute('aria-valuenow'), amountIn(), calls.length]).toEqual([false, 1, '20', 0.2, 0]);
  });

  it('error mid-flight: the bar stops where it was drawn and fades there, not filling on', async () => {
    const { step } = clock();
    const calls = fades();
    const { rerender } = render(<AttachmentCard name="r.pdf" status="uploading" progress={0.2} />);
    rerender(<AttachmentCard name="r.pdf" status="uploading" progress={0.8} />);
    for (let f = 0; f < 4; f++) step();
    const at = amountIn();
    expect(at).toBeGreaterThan(0.2);
    expect(at).toBeLessThan(0.75);
    rerender(<AttachmentCard name="r.pdf" status="error" />);
    const xs: number[] = [];
    for (let f = 0; f < 10; f++) { step(); xs.push(amountIn()); }
    expect([calls.length, calls[0].drawn, new Set(xs).size, xs[0]]).toEqual([1, at, 1, at]);
    await act(async () => { calls[0].finish(); await Promise.resolve(); });
    expect(track()).toBeNull();
  });

  it('put back in the queue mid-flight: the bar stops where it was drawn and fades there, as after a failure', async () => {
    const { step } = clock();
    const calls = fades();
    const { rerender } = render(<AttachmentCard name="r.pdf" status="uploading" progress={0.2} />);
    rerender(<AttachmentCard name="r.pdf" status="uploading" progress={0.8} />);
    for (let f = 0; f < 4; f++) step();
    const at = amountIn();
    expect(at).toBeGreaterThan(0.2);
    expect(at).toBeLessThan(0.75);
    rerender(<AttachmentCard name="r.pdf" status="queued" />);
    expect([screen.queryByRole('progressbar'), track()?.getAttribute('data-leaving'), track()?.getAttribute('aria-hidden')]).toEqual([null, 'queued', 'true']);
    const xs: number[] = [];
    for (let f = 0; f < 10; f++) { step(); xs.push(amountIn()); }
    expect([calls.length, calls[0].drawn, new Set(xs).size, xs[0]]).toEqual([1, at, 1, at]);
    await act(async () => { calls[0].finish(); await Promise.resolve(); });
    expect(track()).toBeNull();
    /* queued again while it fades, then uploading: the old fade ending leaves the new bar alone */
    rerender(<AttachmentCard name="r.pdf" status="uploading" progress={0.5} />);
    rerender(<AttachmentCard name="r.pdf" status="queued" />);
    rerender(<AttachmentCard name="r.pdf" status="uploading" progress={0.1} />);
    await act(async () => { calls[1].finish(); await Promise.resolve(); });
    expect([screen.getByRole('progressbar').getAttribute('aria-valuenow'), amountIn()]).toEqual(['10', 0.1]);
  });

  it('queued: no bar; a queued file that starts uploading gets one from its first amount; one that is done or fails at once, none', () => {
    clock();
    const calls = fades();
    const { rerender } = render(<AttachmentCard name="r.pdf" status="queued" progress={0.5} />);
    expect(track()).toBeNull();
    rerender(<AttachmentCard name="r.pdf" status="uploading" progress={0.1} />);
    expect([screen.getByRole('progressbar').getAttribute('aria-valuenow'), amountIn()]).toEqual(['10', 0.1]);
    const other = render(<AttachmentCard name="s.pdf" status="queued" />);
    other.rerender(<AttachmentCard name="s.pdf" status="done" />);
    other.rerender(<AttachmentCard name="s.pdf" status="queued" />);
    other.rerender(<AttachmentCard name="s.pdf" status="error" />);
    expect([other.container.querySelector('.sg-attachment__track'), calls.length]).toEqual([null, 0]);
  });

  it('how the upload ended is fixed as it leaves: error, then done during the fade, does not fill', () => {
    const { step } = clock();
    const calls = fades();
    const { rerender } = render(<AttachmentCard name="r.pdf" status="uploading" progress={0.3} />);
    rerender(<AttachmentCard name="r.pdf" status="error" />);
    rerender(<AttachmentCard name="r.pdf" status="done" />);
    for (let f = 0; f < 10; f++) step();
    expect([track()?.getAttribute('data-leaving'), amountIn(), calls.length]).toEqual(['error', 0.3, 1]);
  });

  it('a cancelled fade still takes the bar away', async () => {
    clock();
    const calls = fades();
    const { rerender } = render(<AttachmentCard name="r.pdf" status="uploading" progress={1} />);
    rerender(<AttachmentCard name="r.pdf" status="done" />);
    expect(calls).toHaveLength(1);
    await act(async () => { calls[0].cancel(); await Promise.resolve(); await Promise.resolve(); });
    expect(track()).toBeNull();
  });

  it('a retry after the fade began: the old fade ending (or being cancelled) leaves the new bar alone', async () => {
    clock();
    const calls = fades();
    const { rerender } = render(<AttachmentCard name="r.pdf" status="uploading" progress={1} />);
    rerender(<AttachmentCard name="r.pdf" status="error" />);
    rerender(<AttachmentCard name="r.pdf" status="uploading" progress={0.1} />);
    await act(async () => { calls[0].finish(); await Promise.resolve(); });
    expect([screen.getByRole('progressbar').getAttribute('aria-valuenow'), amountIn()]).toEqual(['10', 0.1]);
    rerender(<AttachmentCard name="r.pdf" status="error" />);
    rerender(<AttachmentCard name="r.pdf" status="uploading" progress={0.2} />);
    await act(async () => { calls[1].cancel(); await Promise.resolve(); await Promise.resolve(); });
    expect([screen.getByRole('progressbar').getAttribute('aria-valuenow'), amountIn()]).toEqual(['20', 0.2]);
  });

  it('a change to done that suspends: the bar does not leave until it is committed', async () => {
    const { step } = clock();
    const calls = fades();
    let release = () => {};
    const pending = new Promise<void>((r) => { release = r; });
    let ready = false;
    pending.then(() => { ready = true; });
    const Wait = ({ on }: { on: boolean }) => { if (on && !ready) throw pending; return null; };
    type S = { status: 'uploading' | 'done'; progress?: number };
    let set: (s: S) => void = () => {};
    const Host = () => {
      const [s, setS] = useState<S>({ status: 'uploading', progress: 0.5 });
      set = setS;
      return <Suspense fallback={null}><AttachmentCard name="r.pdf" {...s} /><Wait on={s.status === 'done'} /></Suspense>;
    };
    render(<Host />);
    /* the upload reaches 100 % (committed): the fill sets off for the end; then done, in a render that suspends */
    act(() => set({ status: 'uploading', progress: 1 }));
    step();
    act(() => { startTransition(() => set({ status: 'done' })); });
    for (let f = 0; f < 40; f++) step();
    /* the fill reached the end as the committed card is still uploading, and the bar stays: no fade yet */
    expect([amountIn(), calls.length, screen.getByRole('progressbar').getAttribute('aria-valuenow'), track()?.hasAttribute('data-leaving')]).toEqual([1, 0, '100', false]);
    await act(async () => { release(); await pending; });
    /* committed: full already, so it fades at once */
    expect([calls.length, track()?.getAttribute('data-leaving')]).toEqual([1, 'done']);
  });

  it('the progress bar’s name is asked for only while uploading', () => {
    clock(); fades();
    const progressName = vi.fn((n: string) => `Sending ${n}`);
    const { rerender } = render(<AttachmentCard name="r.pdf" status="uploading" progress={0.5} labels={{ progressName }} />);
    const before = progressName.mock.calls.length;
    expect(before).toBeGreaterThan(0);
    rerender(<AttachmentCard name="r.pdf" status="done" labels={{ progressName }} />);
    rerender(<AttachmentCard name="r.pdf" status="error" labels={{ progressName }} />);
    expect(progressName.mock.calls.length).toBe(before);
  });

  it('in strict mode (effects run twice): the bar still moves, fills and goes', async () => {
    const { step } = clock();
    const calls = fades();
    const { rerender } = render(<StrictMode><AttachmentCard name="r.pdf" status="uploading" progress={0.1} /></StrictMode>);
    rerender(<StrictMode><AttachmentCard name="r.pdf" status="uploading" progress={0.6} /></StrictMode>);
    for (let f = 0; f < 4; f++) step();
    expect(amountIn()).toBeGreaterThan(0.15);
    rerender(<StrictMode><AttachmentCard name="r.pdf" status="done" /></StrictMode>);
    for (let f = 0; f < 60 && calls.length === 0; f++) step();
    expect(calls.map((c) => c.drawn >= 0.998)).toEqual([true]);
    await act(async () => { calls[0].finish(); await Promise.resolve(); });
    expect(track()).toBeNull();
  });

  it('the spring: the personality’s smooth one, and the reduced-motion one where motion is reduced', () => {
    for (const [theme, params] of [[createTheme({ reduceMotion: false }), motions.lively.smooth], [createTheme({ reduceMotion: true }), reducedMotion.smooth]] as const) {
      const { step } = clock();
      const { rerender, unmount } = render(<ThemeProvider theme={theme}><AttachmentCard name="r.pdf" status="uploading" progress={0} /></ThemeProvider>);
      rerender(<ThemeProvider theme={theme}><AttachmentCard name="r.pdf" status="uploading" progress={0.6} /></ThemeProvider>);
      const model = new Spring(0, params); model.target = 0.6;
      const drawn: string[] = [], expected: string[] = [];
      for (let f = 0; f < 8; f++) { step(); model.step(0.016); drawn.push(amountIn().toFixed(4)); expected.push(Math.min(1, Math.max(0, model.value)).toFixed(4)); }
      expect(drawn).toEqual(expected);
      unmount();
      vi.restoreAllMocks();
    }
    expect(motions.lively.smooth).not.toEqual(reducedMotion.smooth);
  });

  it('nothing runs once the card is gone', () => {
    const { step, waiting } = clock();
    const { rerender, unmount } = render(<AttachmentCard name="r.pdf" status="uploading" progress={0.1} />);
    rerender(<AttachmentCard name="r.pdf" status="uploading" progress={0.6} />);
    expect(waiting()).toBe(1);
    unmount();
    step();
    expect(waiting()).toBe(0);
  });
});

describe('AttachmentCard: what is said', () => {
  const said = () => status().textContent;
  it('mounting in any state is silent', () => {
    for (const s of ['done', 'queued', 'uploading', 'error'] as const) {
      const { unmount } = render(<AttachmentCard name="r.pdf" status={s} />);
      expect(said()).toBe('');
      unmount();
    }
  });
  it('uploading → done and uploading → error, once each; progress ticks say nothing; a retry that ends is said again', () => {
    const { rerender } = render(<AttachmentCard name="r.pdf" status="uploading" progress={0.1} />);
    rerender(<AttachmentCard name="r.pdf" status="uploading" progress={0.6} />);
    expect(said()).toBe('');
    rerender(<AttachmentCard name="r.pdf" status="error" />);
    expect(said()).toBe('Upload failed for r.pdf');
    const first = status().firstElementChild;
    rerender(<AttachmentCard name="r.pdf" status="error" error="Network" />);
    expect([said(), status().firstElementChild]).toEqual(['Upload failed for r.pdf', first]);
    /* the retry: the old words go, and the end of the new upload is said in a new node */
    rerender(<AttachmentCard name="r.pdf" status="uploading" />);
    expect(said()).toBe('');
    rerender(<AttachmentCard name="r.pdf" status="done" />);
    expect(said()).toBe('Uploaded r.pdf');
    rerender(<AttachmentCard name="r.pdf" status="done" bytes={10} />);
    expect(said()).toBe('Uploaded r.pdf');
  });
  it('queued → done and queued → error (the upload ended without an uploading state) are said once', () => {
    const { rerender } = render(<AttachmentCard name="r.pdf" status="queued" />);
    rerender(<AttachmentCard name="r.pdf" status="done" />);
    expect(said()).toBe('Uploaded r.pdf');
    rerender(<AttachmentCard name="r.pdf" status="queued" />);
    expect(said()).toBe('');
    rerender(<AttachmentCard name="r.pdf" status="error" />);
    expect(said()).toBe('Upload failed for r.pdf');
  });
  it('a file queued (again) says nothing: from uploading, after a failure, after done; nor does it starting to upload', () => {
    const { rerender } = render(<AttachmentCard name="r.pdf" status="uploading" />);
    for (const s of ['queued', 'error', 'queued', 'done', 'queued', 'uploading'] as const) {
      rerender(<AttachmentCard name="r.pdf" status={s} />);
      if (s !== 'error' && s !== 'done') expect([s, said()]).toEqual([s, '']);
    }
  });
  it('done → error or error → done (no upload in between) says nothing', () => {
    const { rerender } = render(<AttachmentCard name="r.pdf" />);
    rerender(<AttachmentCard name="r.pdf" status="error" />);
    rerender(<AttachmentCard name="r.pdf" />);
    expect(said()).toBe('');
  });
  it('the words said are those of the moment the upload ended: a new name, locale or labels do not rewrite them', () => {
    const { rerender } = render(<AttachmentCard name="a.pdf" status="uploading" />);
    rerender(<AttachmentCard name="a.pdf" />);
    expect(said()).toBe('Uploaded a.pdf');
    const node = status().firstElementChild;
    rerender(<AttachmentCard name="b.pdf" />);
    rerender(<AttachmentCard name="b.pdf" locale="ko-KR" />);
    rerender(<AttachmentCard name="b.pdf" labels={{ announceDone: (n) => `Sent ${n}` }} />);
    expect([said(), status().firstElementChild]).toEqual(['Uploaded a.pdf', node]);
  });
  it('in Korean, and the card’s own words', () => {
    const { rerender } = render(<ThemeProvider theme={ko}><AttachmentCard name="r.pdf" status="uploading" /></ThemeProvider>);
    rerender(<ThemeProvider theme={ko}><AttachmentCard name="r.pdf" /></ThemeProvider>);
    expect(said()).toBe('r.pdf 업로드를 완료했습니다');
    rerender(<ThemeProvider theme={ko}><AttachmentCard name="r.pdf" status="uploading" /></ThemeProvider>);
    rerender(<ThemeProvider theme={ko}><AttachmentCard name="r.pdf" status="error" /></ThemeProvider>);
    expect(said()).toBe('r.pdf 업로드에 실패했습니다');
    rerender(<AttachmentCard name="r.pdf" status="uploading" labels={{ announceDone: (n) => `Sent ${n}` }} />);
    rerender(<AttachmentCard name="r.pdf" labels={{ announceDone: (n) => `Sent ${n}` }} />);
    expect(said()).toBe('Sent r.pdf');
    rerender(<AttachmentCard name="r.pdf" status="uploading" labels={{ announceFailed: (n) => `Lost ${n}` }} />);
    rerender(<AttachmentCard name="r.pdf" status="error" labels={{ announceFailed: (n) => `Lost ${n}` }} />);
    expect(said()).toBe('Lost r.pdf');
  });
});

describe('AttachmentCard: the primary action', () => {
  it('expanded with onOpen: a disclosure (aria-expanded false/true, aria-controls, a chevron); without it, none', () => {
    const { container, rerender } = render(<AttachmentCard name="r.md" onOpen={() => {}} expanded={false} controls="pv" />);
    const b = screen.getByRole('button', { name: /^r\.md / });
    expect([b.getAttribute('aria-expanded'), b.getAttribute('aria-controls'), b.querySelector('.sg-attachment__chevron') !== null]).toEqual(['false', 'pv', true]);
    rerender(<AttachmentCard name="r.md" onOpen={() => {}} expanded controls="pv" />);
    expect(screen.getByRole('button', { name: /^r\.md / }).getAttribute('aria-expanded')).toBe('true');
    rerender(<AttachmentCard name="r.md" onOpen={() => {}} />);
    expect([screen.getByRole('button', { name: /^r\.md / }).hasAttribute('aria-expanded'), container.querySelector('.sg-attachment__chevron')]).toEqual([false, null]);
  });
  it('href: a link named by the file name and the second line (all it shows), with its tooltip', () => {
    render(<AttachmentCard name="r.pdf" bytes={482_133} href="/files/r.pdf" />);
    const a = screen.getByRole('link', { name: 'r.pdf PDF · 482 kB' });
    expect([a.getAttribute('href'), a.hasAttribute('download'), a.getAttribute('title'), a.hasAttribute('aria-describedby')])
      .toEqual(['/files/r.pdf', false, 'r.pdf', false]);
    expect(a.querySelector('.sg-attachment__tile')).toBeTruthy();
  });
  it('download: true is the attribute alone; a string is the name to save under', () => {
    const { rerender } = render(<AttachmentCard name="r.pdf" href="/f" download />);
    expect(screen.getByRole('link').getAttribute('download')).toBe('');
    rerender(<AttachmentCard name="r.pdf" href="/f" download="Report.pdf" />);
    expect(screen.getByRole('link').getAttribute('download')).toBe('Report.pdf');
    rerender(<AttachmentCard name="r.pdf" href="/f" download="" />);
    expect(screen.getByRole('link').getAttribute('download')).toBe('');
    rerender(<AttachmentCard name="r.pdf" href="/f" download={false} />);
    expect(screen.getByRole('link').hasAttribute('download')).toBe(false);
    rerender(<AttachmentCard name="r.pdf" href="/f" />);
    expect(screen.getByRole('link').hasAttribute('download')).toBe(false);
  });
  it('onOpen: a button named by the file name and the second line', () => {
    const onOpen = vi.fn();
    render(<AttachmentCard name="photo.jpg" status="uploading" progress={0.3} onOpen={onOpen} />);
    const b = screen.getByRole('button', { name: 'photo.jpg Uploading 30%' });
    expect(b.getAttribute('type')).toBe('button');
    fireEvent.click(b);
    expect(onOpen).toHaveBeenCalledTimes(1);
    expect([onOpen.mock.calls[0][0].type, onOpen.mock.calls[0][0].target]).toEqual(['click', b]);
  });
  it('both passed (outside TypeScript): the link wins', () => {
    const onOpen = vi.fn();
    const props = { name: 'r.pdf', href: '/f', onOpen } as unknown as P;
    /* the link is not followed (jsdom cannot navigate) */
    render(<div onClick={(e) => e.preventDefault()}><AttachmentCard {...props} /></div>);
    fireEvent.click(screen.getByRole('link', { name: /^r\.pdf / }));
    expect([screen.queryAllByRole('button'), onOpen.mock.calls.length]).toEqual([[], 0]);
  });
});

describe('AttachmentCard: the thumbnail', () => {
  it('fills the tile, decorative; the tile is thumbnailRef', () => {
    const tile = createRef<HTMLElement>();
    const { container } = render(<AttachmentCard name="p.jpg" thumbnailSrc="/t.jpg" thumbnailRef={tile} onOpen={() => {}} />);
    const img = container.querySelector('img')!;
    expect([img.getAttribute('src'), img.getAttribute('alt'), tile.current, img.parentElement]).toEqual(['/t.jpg', '', container.querySelector('.sg-attachment__tile'), tile.current]);
    expect(tile.current!.getAttribute('aria-hidden')).toBe('true');
    expect(screen.getByRole('button', { name: /^p\.jpg / })).toBeTruthy();
  });
  it('fails to load: the glyph in the same box; a new picture is tried again', () => {
    const { container, rerender } = render(<AttachmentCard name="p.jpg" thumbnailSrc="/bad.jpg" />);
    fireEvent.error(container.querySelector('img')!);
    expect([container.querySelector('img'), container.querySelector('.sg-attachment__tile > svg')]).toEqual([null, expect.anything()]);
    rerender(<AttachmentCard name="p.jpg" thumbnailSrc="/good.jpg" />);
    expect(container.querySelector('img')!.getAttribute('src')).toBe('/good.jpg');
    /* the failed source, back again: tried afresh */
    rerender(<AttachmentCard name="p.jpg" thumbnailSrc="/bad.jpg" />);
    expect(container.querySelector('img')!.getAttribute('src')).toBe('/bad.jpg');
  });
  /* images already loaded (complete), each decode() answered by the test */
  const withDecode = async (run: (answers: Map<string, { resolve: () => void; reject: () => void }>) => Promise<void>) => {
    const answers = new Map<string, { resolve: () => void; reject: () => void }>();
    const complete = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'complete');
    const decode = (HTMLImageElement.prototype as { decode?: unknown }).decode;
    Object.defineProperty(HTMLImageElement.prototype, 'complete', { configurable: true, get: () => true });
    (HTMLImageElement.prototype as { decode?: unknown }).decode = function (this: HTMLImageElement) {
      return new Promise<void>((resolve, reject) => { answers.set(this.getAttribute('src')!, { resolve, reject: () => reject(new Error('EncodingError')) }); });
    };
    try { await run(answers); } finally {
      if (complete) Object.defineProperty(HTMLImageElement.prototype, 'complete', complete); else delete (HTMLImageElement.prototype as { complete?: unknown }).complete;
      (HTMLImageElement.prototype as { decode?: unknown }).decode = decode;
    }
  };
  it('a late failure of a source no longer shown changes nothing', () => withDecode(async (answers) => {
    const { container, rerender } = render(<AttachmentCard name="p.jpg" thumbnailSrc="/a.jpg" />);
    rerender(<AttachmentCard name="p.jpg" thumbnailSrc="/b.jpg" />);
    await act(async () => { answers.get('/a.jpg')!.reject(); await Promise.resolve(); });
    expect(container.querySelector('img')!.getAttribute('src')).toBe('/b.jpg');
    await act(async () => { answers.get('/b.jpg')!.reject(); await Promise.resolve(); });
    expect([container.querySelector('img'), container.querySelector('.sg-attachment__tile > svg')]).toEqual([null, expect.anything()]);
  }));
  it('a server-rendered image that failed before hydration: the glyph once it is found', () => withDecode(async (answers) => {
    const el = <AttachmentCard name="p.jpg" thumbnailSrc="/gone.jpg" />;
    const host = document.createElement('div'); host.innerHTML = renderToString(el); document.body.append(host);
    expect(host.querySelector('img')).not.toBeNull();
    const errors: unknown[] = [];
    let root: ReturnType<typeof hydrateRoot> | undefined;
    await act(async () => { root = hydrateRoot(host, el, { onRecoverableError: (e) => errors.push(e) }); });
    await act(async () => { answers.get('/gone.jpg')!.reject(); await Promise.resolve(); });
    expect([errors, host.querySelector('img'), host.querySelector('.sg-attachment__tile > svg')]).toEqual([[], null, expect.anything()]);
    await act(async () => root!.unmount());
    host.remove();
  }));
});

describe('AttachmentCard: server rendering', () => {
  it('the markup has the names, the second line and the fill’s amount; it hydrates without a mismatch, saying nothing', async () => {
    const el = <AttachmentCard name="photo.jpg" bytes={2_400_000} status="uploading" progress={0.42} onCancel={() => {}} onOpen={() => {}} />;
    const html = renderToString(el);
    expect(html).toContain('--_p:0.4200');
    expect(html).toContain('aria-valuenow="42"');
    expect(html).toContain('aria-label="Cancel upload of photo.jpg"');
    expect(html).toContain('Uploading 42%');
    const host = document.createElement('div'); host.innerHTML = html; document.body.append(host);
    const errors: unknown[] = [];
    let root: ReturnType<typeof hydrateRoot> | undefined;
    await act(async () => { root = hydrateRoot(host, el, { onRecoverableError: (e) => errors.push(e) }); });
    expect([errors, host.querySelector('[role=status]')!.textContent, host.querySelector<HTMLElement>('.sg-attachment__fill')!.style.getPropertyValue('--_p')]).toEqual([[], '', '0.4200']);
    await act(async () => root!.unmount());
    host.remove();
  });
  it('queued: the words and the size in the markup, no bar; it hydrates without a mismatch, saying nothing', async () => {
    const el = <AttachmentCard name="photo.jpg" bytes={2_400_000} status="queued" onRemove={() => {}} />;
    const html = renderToString(el);
    expect(html).toContain('data-status="queued"');
    expect(html).not.toContain('sg-attachment__track');
    const host = document.createElement('div'); host.innerHTML = html; document.body.append(host);
    expect(host.querySelector('.sg-attachment__meta')!.textContent).toBe('Uploads when sent · 2.4 MB');
    const errors: unknown[] = [];
    let root: ReturnType<typeof hydrateRoot> | undefined;
    await act(async () => { root = hydrateRoot(host, el, { onRecoverableError: (e) => errors.push(e) }); });
    expect([errors, host.querySelector('[role=status]')!.textContent]).toEqual([[], '']);
    await act(async () => root!.unmount());
    host.remove();
  });
});
