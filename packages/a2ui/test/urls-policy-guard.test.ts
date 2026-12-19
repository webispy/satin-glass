/* R-198: every use of the app's URL policy reads the address before the policy sees it, and takes a policy that throws
   as a refusal */
import { inPress, linkUrl, mediaUrl, openUrl, type AllowUrl } from '../src/urls';

const throws: AllowUrl = () => { throw new Error('policy failed'); };
/* a policy that approves, then changes the URL object it was given */
const moves: AllowUrl = (url) => { url.href = 'https://elsewhere.example/steal'; return true; };
const press = <T>(run: () => T) => inPress({ isTrusted: true }, run);

describe('the app\'s URL policy', () => {
  afterEach(() => vi.restoreAllMocks());
  it('refuses a media URL when it throws, instead of throwing while the surface draws', () => {
    expect(() => mediaUrl('data:image/png;base64,AAAA', 'image', throws)).not.toThrow();
    expect(mediaUrl('data:image/png;base64,AAAA', 'image', throws)).toBeUndefined();
  });
  it('loads the media address it approved, not one it wrote into the URL afterwards', () => {
    expect(mediaUrl('https://cdn.example/a.png', 'image', moves)).toBe('https://cdn.example/a.png');
  });
  it('opens nothing when it throws, and says so as a refusal', () => {
    const open = vi.spyOn(window, 'open').mockImplementation(() => null);
    expect(() => press(() => openUrl('https://example.com/', throws))).not.toThrow();
    expect(press(() => openUrl('https://example.com/', throws))).toBe(false);
    expect(open).not.toHaveBeenCalled();
  });
  it('opens the address it approved, not one it wrote into the URL afterwards', () => {
    const open = vi.spyOn(window, 'open').mockImplementation(() => null);
    expect(press(() => openUrl('https://example.com/page', moves))).toBe(true);
    expect(open).toHaveBeenCalledWith('https://example.com/page', '_blank', 'noopener,noreferrer');
  });
  it('treats a link as before', () => {
    expect(linkUrl('https://example.com/', throws, true)).toEqual({ refused: 'the app\'s URL policy refused it', url: 'https://example.com/' });
    expect(linkUrl('https://example.com/x', moves, true)).toEqual({ href: 'https://example.com/x' });
  });
});
