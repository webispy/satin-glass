/* R-201: text copied from Excel, PowerPoint or OneNote carries a picture of itself (plain text, HTML and a PNG); pasting
   it into the Composer pastes the text and attaches nothing */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { Composer } from '../src';

afterEach(cleanup);
const file = (name: string, type = 'image/png') => new File(['x'], name, { type });
const clip = (files: File[], types: string[]) => ({ files, types: [...(files.length ? ['Files'] : []), ...types], getData: (t: string) => (t === 'text/plain' ? 'Q3 total' : t === 'text/html' ? '<table><td>Q3 total</td></table>' : '') });
const field = () => screen.getByRole('textbox');

describe('a paste into the Composer', () => {
  it('of plain text and HTML with a picture of them (Office): the text goes in, nothing is attached', () => {
    const onFiles = vi.fn();
    render(<Composer aria-label="Message" onSend={() => {}} onFiles={onFiles} />);
    /* not prevented: the browser pastes the text */
    expect(fireEvent.paste(field(), { clipboardData: clip([file('image.png')], ['text/plain', 'text/html']) })).toBe(true);
    expect(onFiles).not.toHaveBeenCalled();
  });
  it('of an image copied from a browser (HTML, no plain text): the image is attached, as before', () => {
    const onFiles = vi.fn();
    render(<Composer aria-label="Message" onSend={() => {}} onFiles={onFiles} />);
    const img = file('image.png');
    fireEvent.paste(field(), { clipboardData: clip([img], ['text/html']) });
    expect(onFiles.mock.calls).toEqual([[[img], 'paste']]);
  });
  it('of an image with HTML and plain text that is empty: the image is attached', () => {
    const onFiles = vi.fn();
    render(<Composer aria-label="Message" onSend={() => {}} onFiles={onFiles} />);
    const img = file('image.png');
    fireEvent.paste(field(), { clipboardData: { ...clip([img], ['text/plain', 'text/html']), getData: () => '' } });
    expect(onFiles.mock.calls).toEqual([[[img], 'paste']]);
  });
  it('of a file with text beside it but no HTML (a file manager): the file is attached, as before', () => {
    const onFiles = vi.fn();
    render(<Composer aria-label="Message" onSend={() => {}} onFiles={onFiles} />);
    const photo = file('photo.jpg', 'image/jpeg');
    fireEvent.paste(field(), { clipboardData: clip([photo], ['text/plain']) });
    expect(onFiles.mock.calls).toEqual([[[photo], 'paste']]);
  });
  it('of text and HTML with a file that is not an image: the file is attached, as before', () => {
    const onFiles = vi.fn();
    render(<Composer aria-label="Message" onSend={() => {}} onFiles={onFiles} />);
    const pdf = file('report.pdf', 'application/pdf');
    fireEvent.paste(field(), { clipboardData: clip([pdf], ['text/plain', 'text/html']) });
    expect(onFiles.mock.calls).toEqual([[[pdf], 'paste']]);
  });
});
