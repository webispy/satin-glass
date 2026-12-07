/* openUrl's trust, on its own: which click's action may open a URL, and for how long */
import { inPress, openUrl } from '../src/urls';

const allow = () => true;
const press = () => ({ isTrusted: true });
const script = { isTrusted: false };
let open: ReturnType<typeof vi.spyOn>;
beforeEach(() => { open = vi.spyOn(window, 'open').mockImplementation(() => null); });
afterEach(() => { open.mockRestore(); delete (navigator as { userActivation?: unknown }).userActivation; });

it('opens one URL a press, while its action runs', () => {
  expect(inPress(press(), () => [openUrl('https://a.example', allow), openUrl('https://b.example', allow)])).toEqual([true, false]);
  expect(open).toHaveBeenCalledTimes(1);
});

it('opens nothing from a script\'s click, nor after the press, even one that opened nothing', async () => {
  expect(inPress(script, () => openUrl('https://a.example', allow))).toBe(false);
  inPress(press(), () => {});
  expect(openUrl('https://a.example', allow)).toBe(false);
  let later: Promise<boolean> | undefined;
  inPress(press(), () => { later = Promise.resolve().then(() => openUrl('https://a.example', allow)); });
  expect(await later).toBe(false);
  expect(open).not.toHaveBeenCalled();
});

it('gives a script\'s click made during a press none of its trust, and keeps the press\'s own', () => {
  const r = inPress(press(), () => [inPress(script, () => openUrl('https://a.example', allow)), openUrl('https://b.example', allow)]);
  expect(r).toEqual([false, true]);
  expect(open).toHaveBeenCalledWith('https://b.example/', '_blank', 'noopener,noreferrer');
});

it('counts one click that reaches two buttons as one press', () => {
  const click = press();
  expect(inPress(click, () => openUrl('https://a.example', allow))).toBe(true);
  expect(inPress(click, () => openUrl('https://b.example', allow))).toBe(false);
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
