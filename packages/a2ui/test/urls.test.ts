/* openUrl's trust, on its own: which click's action may open a URL, and for how long; and the default policy */
import { defaultAllowUrl, inPress, openUrl } from '../src/urls';

const allow = () => true;
const press = () => ({ isTrusted: true });
const byScript = () => ({ isTrusted: false });
let open: ReturnType<typeof vi.spyOn>;
beforeEach(() => { open = vi.spyOn(window, 'open').mockImplementation(() => null); });
afterEach(() => { open.mockRestore(); delete (navigator as { userActivation?: unknown }).userActivation; });

it('opens one URL a press, while its action runs', () => {
  expect(inPress(press(), () => [openUrl('https://a.example', allow), openUrl('https://b.example', allow)])).toEqual([true, false]);
  expect(open).toHaveBeenCalledTimes(1);
});

it('opens nothing from a script\'s click, nor after the press, even one that opened nothing', async () => {
  expect(inPress(byScript(), () => openUrl('https://a.example', allow))).toBe(false);
  inPress(press(), () => {});
  expect(openUrl('https://a.example', allow)).toBe(false);
  let later: Promise<boolean> | undefined;
  inPress(press(), () => { later = Promise.resolve().then(() => openUrl('https://a.example', allow)); });
  expect(await later).toBe(false);
  expect(open).not.toHaveBeenCalled();
});

it('gives a script\'s click made during a press none of its trust, and keeps the press\'s own', () => {
  const r = inPress(press(), () => [inPress(byScript(), () => openUrl('https://a.example', allow)), openUrl('https://b.example', allow)]);
  expect(r).toEqual([false, true]);
  expect(open).toHaveBeenCalledWith('https://b.example/', '_blank', 'noopener,noreferrer');
});

it('runs one button\'s action for a click that reaches two', () => {
  const click = press();
  expect(inPress(click, () => openUrl('https://a.example', allow))).toBe(true);
  const outer = vi.fn();
  expect(inPress(click, outer)).toBeUndefined();
  expect(outer).not.toHaveBeenCalled();
  /* a script's click too: its event is one object as it goes up */
  const scripted = { isTrusted: false };
  inPress(scripted, () => {}); inPress(scripted, outer);
  expect(outer).not.toHaveBeenCalled();
});

it('ends the trust when the action throws', () => {
  expect(() => inPress(press(), () => { throw new Error('x'); })).toThrow('x');
  expect(openUrl('https://a.example', allow)).toBe(false);
});

it('opens nothing when the browser says no gesture is live, even inside a press', () => {
  Object.defineProperty(navigator, 'userActivation', { value: { isActive: false }, configurable: true });
  expect(inPress(press(), () => openUrl('https://a.example', allow))).toBe(false);
  expect(open).not.toHaveBeenCalled();
});

it('the default policy: media from the page or data:, opening also https, mailto: and tel: (#460)', () => {
  const ok = (u: string, use: Parameters<typeof defaultAllowUrl>[1]) => defaultAllowUrl(new URL(u, location.href), use);
  expect(['image', 'video', 'audio', 'poster'].map((use) => ok('https://cdn.example/a', use as 'image'))).toEqual([false, false, false, false]);
  expect(ok('/a.png', 'image')).toBe(true);
  expect(ok('data:video/mp4;base64,AAAA', 'video')).toBe(true);
  expect(ok('data:text/html,x', 'image')).toBe(false);
  expect(['https://a.example', 'mailto:a@b.example', 'tel:123', '/here'].map((u) => ok(u, 'open'))).toEqual([true, true, true, true]);
  expect(ok('http://a.example', 'open')).toBe(false);
  expect(ok('data:image/png;base64,AAAA', 'open')).toBe(false);
});

it('the default policy takes no media from the page itself when its origin is opaque (a sandboxed frame)', () => {
  const was = Object.getOwnPropertyDescriptor(window, 'origin');
  Object.defineProperty(window, 'origin', { configurable: true, get: () => 'null' });
  try {
    expect(defaultAllowUrl(new URL('/a.png', location.href), 'image')).toBe(false);
    expect(defaultAllowUrl(new URL('data:image/png;base64,AAAA'), 'image')).toBe(true);
  } finally { if (was) Object.defineProperty(window, 'origin', was); else delete (window as { origin?: string }).origin; }
});
