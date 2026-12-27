import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { Activity, useEffect, useLayoutEffect, useRef, useState, memo, type ReactElement } from 'react';
import { topLayerCount } from '@satin-glass/core';
import { Button, Dialog, Drawer, LogView, Menu, MenuItem, Popover, Tooltip } from '../src';

/* #104 part 2: an overlay that stays open while an Activity hides it and shows it again resumes where it was, rather
   than opening again */
const esc = () => act(() => { fireEvent.keyDown(document, { key: 'Escape' }); });
const flush = () => act(async () => {});
const wait = (ms: number) => act(async () => { await new Promise((r) => setTimeout(r, ms)); });
/* laid out, so controls count as focusable (jsdom lays nothing out) */
const laidOut = () => vi.spyOn(HTMLElement.prototype, 'offsetParent', 'get').mockImplementation(function (this: HTMLElement) { return this.isConnected ? document.body : null; });
afterEach(() => vi.restoreAllMocks());

describe('an open overlay shown again by Activity resumes (#104)', () => {
  it('does not play its entrance again', async () => {
    const view = (mode: 'visible' | 'hidden') => <Activity mode={mode}><Dialog open onClose={() => {}} title="Kept" actions={<Button>OK</Button>} /></Activity>;
    const { rerender } = render(view('visible')); await flush();
    const anim = vi.spyOn(Element.prototype, 'animate');
    rerender(view('hidden')); await flush();
    rerender(view('visible')); await flush();
    expect(anim).not.toHaveBeenCalled();
  });

  it('gives the focus back to the control that had it, not the first one', async () => {
    laidOut();
    const view = (mode: 'visible' | 'hidden') => <Activity mode={mode}><Dialog open onClose={() => {}} title="Two" actions={<><Button>first</Button><Button>second</Button></>} /></Activity>;
    const { rerender } = render(view('visible')); await flush();
    act(() => screen.getByRole('button', { name: 'second' }).focus());
    rerender(view('hidden')); await flush();
    act(() => (document.activeElement as HTMLElement).blur());
    rerender(view('visible')); await flush();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'second' }));
  });

  it('gives the focus back to a control out of the Tab order that had it', async () => {
    laidOut();
    const view = (mode: 'visible' | 'hidden') => <Activity mode={mode}><Dialog open onClose={() => {}} title="Roving" actions={<><Button>first</Button><Button tabIndex={-1}>roving</Button></>} /></Activity>;
    const { rerender } = render(view('visible')); await flush();
    act(() => screen.getByRole('button', { name: 'roving' }).focus());
    rerender(view('hidden')); await flush();
    act(() => (document.activeElement as HTMLElement).blur());
    rerender(view('visible')); await flush();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'roving' }));
  });

  for (const kind of ['Dialog', 'Menu'] as const) {
    it(`a hidden ${kind} removed while hidden lets its layer go, without moving the focus`, async () => {
      const panel = kind === 'Dialog'
        ? <Dialog open onClose={() => {}} title="Gone" actions={<Button>in</Button>} />
        : <Menu open anchor={new DOMRect(10, 10, 10, 10)} onClose={() => {}} aria-label="m"><MenuItem onSelect={() => {}}>one</MenuItem></Menu>;
      function App({ mode, shown }: { mode: 'visible' | 'hidden'; shown: boolean }) {
        return <><button>page</button><Activity mode={mode}>{shown && panel}</Activity></>;
      }
      const before = topLayerCount();
      const { rerender } = render(<App mode="visible" shown />); await flush();
      expect(topLayerCount()).toBe(before + 1);
      rerender(<App mode="hidden" shown />); await flush();
      act(() => screen.getByRole('button', { name: 'page' }).focus());
      rerender(<App mode="hidden" shown={false} />); await flush();
      expect(topLayerCount()).toBe(before);
      expect(document.activeElement).toBe(screen.getByRole('button', { name: 'page' }));
    });
  }

  it('a Menu shown again keeps the focus on its item, not on <body>', async () => {
    const view = (mode: 'visible' | 'hidden') => <Activity mode={mode}>
      <Menu open anchor={new DOMRect(10, 10, 10, 10)} onClose={() => {}} aria-label="m">
        <MenuItem onSelect={() => {}}>one</MenuItem><MenuItem onSelect={() => {}}>two</MenuItem>
      </Menu></Activity>;
    const { rerender } = render(view('visible')); await flush();
    act(() => screen.getByRole('menuitem', { name: 'two' }).focus());
    rerender(view('hidden')); await flush();
    act(() => (document.activeElement as HTMLElement).blur());   /* as a browser does, the item hidden */
    rerender(view('visible')); await flush(); await flush();
    expect(document.activeElement).toBe(screen.getByRole('menuitem', { name: 'two' }));
  });

  it('closed while hidden, it does not enter, take the focus or Escape when shown again', async () => {
    const onClose = vi.fn();
    function App({ mode, open }: { mode: 'visible' | 'hidden'; open: boolean }) {
      return <><button>page</button><Activity mode={mode}><Dialog open={open} onClose={onClose} title="Gone" actions={<Button>in</Button>} /></Activity></>;
    }
    const { rerender } = render(<App mode="visible" open />); await flush();
    rerender(<App mode="hidden" open />); await flush();
    rerender(<App mode="hidden" open={false} />); await flush();
    act(() => screen.getByRole('button', { name: 'page' }).focus());
    const anim = vi.spyOn(Element.prototype, 'animate');
    rerender(<App mode="visible" open={false} />); await flush();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'page' }));
    expect(anim.mock.calls.some(([k]) => Array.isArray(k) && (k as Keyframe[])[0]?.opacity === 0)).toBe(false);   /* no entrance */
    esc();
    expect(onClose).not.toHaveBeenCalled();
    expect(anim).not.toHaveBeenCalled();   /* no exit either: the close was no action of the reader's just now */
    await wait(50);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('open from the start under a hidden Activity and closed before it shows, it never appears', async () => {
    function App({ mode, open }: { mode: 'visible' | 'hidden'; open: boolean }) {
      return <><button>page</button><Activity mode={mode}><Dialog open={open} onClose={() => {}} title="Never" actions={<Button>in</Button>} /></Activity></>;
    }
    const before = topLayerCount();
    const { rerender } = render(<App mode="hidden" open />); await flush();
    rerender(<App mode="hidden" open={false} />); await flush();
    act(() => screen.getByRole('button', { name: 'page' }).focus());
    const anim = vi.spyOn(Element.prototype, 'animate');
    rerender(<App mode="visible" open={false} />); await flush(); await wait(50);
    expect(anim).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'page' }));
    expect(topLayerCount()).toBe(before);
  });

  it('closed and opened again while hidden, it goes back to what opened it the second time', async () => {
    function App({ mode, open }: { mode: 'visible' | 'hidden'; open: boolean }) {
      return <><button>a</button><button>b</button><Activity mode={mode}><Dialog open={open} onClose={() => {}} title="Again" actions={<Button>in</Button>} /></Activity></>;
    }
    const { rerender } = render(<App mode="visible" open={false} />);
    act(() => screen.getByRole('button', { name: 'a' }).focus());
    rerender(<App mode="visible" open />); await flush();
    rerender(<App mode="hidden" open />); await flush();
    rerender(<App mode="hidden" open={false} />); await flush();
    act(() => screen.getByRole('button', { name: 'b' }).focus());
    rerender(<App mode="hidden" open />); await flush();
    act(() => (document.activeElement as HTMLElement).blur());   /* and the focus gone nowhere before it shows */
    rerender(<App mode="visible" open />); await flush();
    expect(screen.getByRole('dialog').contains(document.activeElement)).toBe(true);
    rerender(<App mode="visible" open={false} />); await flush(); await wait(50);
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'b' }));
  });

  /* Safari leaves a clicked button unfocused: the press that opened it again while hidden is read then, not when it
     is shown (#439) */
  describe('opened again while hidden from a press that leaves the focus nowhere (Safari, #439)', () => {
    const later = (ms: number) => { const real = performance.now.bind(performance); vi.spyOn(performance, 'now').mockImplementation(() => real() + ms); };
    afterEach(() => vi.restoreAllMocks());
    const press = (name: string) => act(() => {
      (document.activeElement as HTMLElement | null)?.blur();
      fireEvent.pointerDown(screen.getByRole('button', { name }));
    });
    function App({ mode, open }: { mode: 'visible' | 'hidden'; open: boolean }) {
      return <><button>a</button><button>b</button><button>c</button><Activity mode={mode}><Dialog open={open} onClose={() => {}} title="Again" actions={<Button>in</Button>} /></Activity></>;
    }
    const reopenFromB = async (rerender: (ui: ReactElement) => void) => {
      act(() => screen.getByRole('button', { name: 'a' }).focus());
      rerender(<App mode="visible" open />); await flush();
      rerender(<App mode="hidden" open />); await flush();
      rerender(<App mode="hidden" open={false} />); await flush();
      press('b');
      rerender(<App mode="hidden" open />); await flush();
    };
    it('shown more than 3 s later: back to that button', async () => {
      const { rerender } = render(<App mode="visible" open={false} />);
      await reopenFromB(rerender);
      later(3500);
      rerender(<App mode="visible" open />); await flush();
      expect(screen.getByRole('dialog').contains(document.activeElement)).toBe(true);
      rerender(<App mode="visible" open={false} />); await flush(); await wait(50);
      expect(document.activeElement).toBe(screen.getByRole('button', { name: 'b' }));
    });
    it('another control pressed while it stays hidden, shown at once with a field a layout effect focuses: still back to the one that opened it', async () => {
      /* a field its own layout effect focuses, which runs again each time the Activity shows it */
      function Input() { const r = useRef<HTMLInputElement>(null); useLayoutEffect(() => { r.current?.focus(); }, []); return <input ref={r} aria-label="name" />; }
      function Field({ mode, open }: { mode: 'visible' | 'hidden'; open: boolean }) {
        return <><button>a</button><button>b</button><button>c</button><Activity mode={mode}><Dialog open={open} onClose={() => {}} title="Again"><Input /></Dialog></Activity></>;
      }
      const { rerender } = render(<Field mode="visible" open={false} />);
      act(() => screen.getByRole('button', { name: 'a' }).focus());
      rerender(<Field mode="visible" open />); await flush();
      rerender(<Field mode="hidden" open />); await flush();
      rerender(<Field mode="hidden" open={false} />); await flush();
      press('b');
      rerender(<Field mode="hidden" open />); await flush();
      press('c');
      rerender(<Field mode="hidden" open />); await flush();   /* a hidden commit after it */
      rerender(<Field mode="visible" open />); await flush();
      rerender(<Field mode="visible" open={false} />); await flush(); await wait(50);
      expect(document.activeElement).toBe(screen.getByRole('button', { name: 'b' }));
    });
    it('pressed inside a focused container (Safari focuses that), shown more than 3 s later: back to the button', async () => {
      function Panel({ mode, open }: { mode: 'visible' | 'hidden'; open: boolean }) {
        return <><button>a</button><div tabIndex={0} data-testid="panel"><button>b</button></div><Activity mode={mode}><Dialog open={open} onClose={() => {}} title="Again" actions={<Button>in</Button>} /></Activity></>;
      }
      const { rerender } = render(<Panel mode="visible" open={false} />);
      act(() => screen.getByRole('button', { name: 'a' }).focus());
      rerender(<Panel mode="visible" open />); await flush();
      rerender(<Panel mode="hidden" open />); await flush();
      rerender(<Panel mode="hidden" open={false} />); await flush();
      act(() => { screen.getByTestId('panel').focus(); fireEvent.pointerDown(screen.getByRole('button', { name: 'b' })); });
      rerender(<Panel mode="hidden" open />); await flush();
      later(3500);
      rerender(<Panel mode="visible" open />); await flush();   /* the container still focused as it shows */
      rerender(<Panel mode="visible" open={false} />); await flush(); await wait(50);
      expect(document.activeElement).toBe(screen.getByRole('button', { name: 'b' }));
    });
  });
  it('opened again from a press while hidden during its exit, shown more than 3 s later: back to that button (#439 review)', async () => {
    const view = (mode: 'visible' | 'hidden', open: boolean) => <><button>a</button><button>b</button>
      <Activity mode={mode}><Dialog open={open} onClose={() => {}} title="Back" actions={<Button>x</Button>} /></Activity></>;
    const { rerender } = render(view('visible', false));
    act(() => screen.getByRole('button', { name: 'a' }).focus());
    rerender(view('visible', true)); await flush();
    let end = () => {};
    const held = vi.spyOn(Element.prototype, 'animate').mockImplementation(() => {
      const finished = new Promise<void>((r) => { end = r; });
      return { finished, cancel() {}, playState: 'running', effect: null, addEventListener() {}, removeEventListener() {} } as unknown as Animation;
    });
    rerender(view('visible', false)); await flush();   /* its exit starts */
    rerender(view('hidden', false)); await flush();
    act(() => { (document.activeElement as HTMLElement | null)?.blur(); fireEvent.pointerDown(screen.getByRole('button', { name: 'b' })); });
    rerender(view('hidden', true)); await flush();     /* opened again before that exit ends */
    held.mockRestore();
    await act(async () => { end(); });
    const real = performance.now.bind(performance);
    vi.spyOn(performance, 'now').mockImplementation(() => real() + 3500);
    rerender(view('visible', true)); await flush();
    expect(screen.getByRole('dialog').contains(document.activeElement)).toBe(true);
    rerender(view('visible', false)); await flush(); await wait(50);
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'b' }));
  });
  it('opened again from a press while hidden during its exit, another pressed after that exit ended: back to the first (#439 review)', async () => {
    const view = (mode: 'visible' | 'hidden', open: boolean) => <><button>a</button><button>b</button><button>c</button>
      <Activity mode={mode}><Dialog open={open} onClose={() => {}} title="Back" actions={<Button>x</Button>} /></Activity></>;
    const { rerender } = render(view('visible', false));
    act(() => screen.getByRole('button', { name: 'a' }).focus());
    rerender(view('visible', true)); await flush();
    let end = () => {};
    const held = vi.spyOn(Element.prototype, 'animate').mockImplementation(() => {
      const finished = new Promise<void>((r) => { end = r; });
      return { finished, cancel() {}, playState: 'running', effect: null, addEventListener() {}, removeEventListener() {} } as unknown as Animation;
    });
    rerender(view('visible', false)); await flush();
    rerender(view('hidden', false)); await flush();
    act(() => { (document.activeElement as HTMLElement | null)?.blur(); fireEvent.pointerDown(screen.getByRole('button', { name: 'b' })); });
    rerender(view('hidden', true)); await flush();
    held.mockRestore();
    await act(async () => { end(); });
    act(() => { fireEvent.pointerDown(screen.getByRole('button', { name: 'c' })); });
    rerender(view('hidden', true)); await flush();     /* a hidden commit after that press */
    const real = performance.now.bind(performance);
    vi.spyOn(performance, 'now').mockImplementation(() => real() + 3500);
    rerender(view('visible', true)); await flush();
    rerender(view('visible', false)); await flush(); await wait(50);
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'b' }));
  });
  it('a Menu at a point, opened again while hidden from a button in a container Safari focuses: back to the button (#439 review)', async () => {
    const at = new DOMRect(10, 10, 0, 0);
    const view = (mode: 'visible' | 'hidden', open: boolean) => <><button>a</button><div tabIndex={0} data-testid="panel"><button>b</button></div>
      <Activity mode={mode}><Menu open={open} anchor={at} onClose={() => {}} aria-label="actions"><MenuItem>copy</MenuItem></Menu></Activity></>;
    const { rerender } = render(view('visible', false));
    act(() => screen.getByRole('button', { name: 'a' }).focus());
    rerender(view('visible', true)); await flush();
    rerender(view('hidden', true)); await flush();
    rerender(view('hidden', false)); await flush();
    act(() => { screen.getByTestId('panel').focus(); fireEvent.pointerDown(screen.getByRole('button', { name: 'b' })); });
    rerender(view('hidden', true)); await flush();
    const real = performance.now.bind(performance);
    vi.spyOn(performance, 'now').mockImplementation(() => real() + 3500);
    rerender(view('visible', true)); await flush();
    expect(screen.getByRole('menu').contains(document.activeElement)).toBe(true);
    rerender(view('visible', false)); await flush(); await wait(50);
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'b' }));
  });
  describe('the press read while hidden stands for that opening only (#439 review)', () => {
    const later = (ms: number) => { const real = performance.now.bind(performance); vi.spyOn(performance, 'now').mockImplementation(() => real() + ms); };
    function Input() { const r = useRef<HTMLInputElement>(null); useLayoutEffect(() => { r.current?.focus(); }, []); return <input ref={r} aria-label="name" />; }
    const exitHeld = () => {
      let end = () => {};
      const held = vi.spyOn(Element.prototype, 'animate').mockImplementation(() => {
        const finished = new Promise<void>((r) => { end = r; });
        return { finished, cancel() {}, playState: 'running', effect: null, addEventListener() {}, removeEventListener() {} } as unknown as Animation;
      });
      return async () => { held.mockRestore(); await act(async () => { end(); }); };
    };
    it('a second Dialog opened from the keyboard right after: back to what had the focus, not that press', async () => {
      const view = (mode: 'visible' | 'hidden', one: boolean, two: boolean) => <><button>a</button><div tabIndex={0} data-testid="panel"><button>b</button></div>
        <Activity mode={mode}><Dialog open={one} onClose={() => {}} title="One" actions={<Button>x</Button>} /></Activity>
        <Dialog open={two} onClose={() => {}} title="Two" actions={<Button>y</Button>} /></>;
      const { rerender } = render(view('visible', false, false));
      act(() => screen.getByRole('button', { name: 'a' }).focus());
      rerender(view('visible', true, false)); await flush();
      rerender(view('hidden', true, false)); await flush();
      rerender(view('hidden', false, false)); await flush();
      act(() => { screen.getByTestId('panel').focus(); fireEvent.pointerDown(screen.getByRole('button', { name: 'b' })); });
      rerender(view('hidden', true, false)); await flush();
      later(3500);
      rerender(view('visible', true, false)); await flush();
      rerender(view('visible', false, false)); await flush(); await wait(50);
      expect(document.activeElement).toBe(screen.getByRole('button', { name: 'b' }));
      /* then the keyboard: the container focused, a second Dialog opened from it */
      act(() => screen.getByTestId('panel').focus());
      rerender(view('visible', false, true)); await flush();
      rerender(view('visible', false, false)); await flush(); await wait(50);
      expect(document.activeElement).toBe(screen.getByTestId('panel'));
    });
    it('opened again during its exit from a button in a container Safari focuses, shown 3 s later: back to the button', async () => {
      const view = (mode: 'visible' | 'hidden', open: boolean) => <><button>a</button><div tabIndex={0} data-testid="panel"><button>b</button></div>
        <Activity mode={mode}><Dialog open={open} onClose={() => {}} title="Back" actions={<Button>x</Button>} /></Activity></>;
      const { rerender } = render(view('visible', false));
      act(() => screen.getByRole('button', { name: 'a' }).focus());
      rerender(view('visible', true)); await flush();
      const release = exitHeld();
      rerender(view('visible', false)); await flush();
      rerender(view('hidden', false)); await flush();
      act(() => { screen.getByTestId('panel').focus(); fireEvent.pointerDown(screen.getByRole('button', { name: 'b' })); });
      rerender(view('hidden', true)); await flush();
      await release();
      rerender(view('hidden', true)); await flush();   /* a commit after that exit ended, the container still focused */
      later(3500);
      act(() => (document.activeElement as HTMLElement).blur());
      rerender(view('visible', true)); await flush();
      rerender(view('visible', false)); await flush(); await wait(50);
      expect(document.activeElement).toBe(screen.getByRole('button', { name: 'b' }));
    });
    it('a Popover at a point, a child focusing itself as it shows: back to the button pressed to open it again', async () => {
      const at = new DOMRect(10, 10, 0, 0);
      const view = (mode: 'visible' | 'hidden', open: boolean) => <><button>a</button><button>b</button>
        <Activity mode={mode}><Popover open={open} anchor={at} onClose={() => {}} aria-label="filters"><Input /></Popover></Activity></>;
      const { rerender } = render(view('visible', false));
      act(() => screen.getByRole('button', { name: 'a' }).focus());
      rerender(view('visible', true)); await flush();
      rerender(view('hidden', true)); await flush();
      rerender(view('hidden', false)); await flush();
      act(() => { (document.activeElement as HTMLElement | null)?.blur(); fireEvent.pointerDown(screen.getByRole('button', { name: 'b' })); });
      rerender(view('hidden', true)); await flush();
      later(3500);
      rerender(view('visible', true)); await flush();
      expect(document.activeElement).toBe(screen.getByLabelText('name'));
      rerender(view('visible', false)); await flush(); await wait(50);
      expect(document.activeElement).toBe(screen.getByRole('button', { name: 'b' }));
    });
    it('an SVG link in a container Safari focuses, shown 3 s later: back to the link', async () => {
      const view = (mode: 'visible' | 'hidden', open: boolean) => <><button>a</button><div tabIndex={0} data-testid="panel"><svg><a href="#x" data-testid="link"><text>b</text></a></svg></div>
        <Activity mode={mode}><Dialog open={open} onClose={() => {}} title="Back" actions={<Button>x</Button>} /></Activity></>;
      const { rerender } = render(view('visible', false));
      act(() => screen.getByRole('button', { name: 'a' }).focus());
      rerender(view('visible', true)); await flush();
      rerender(view('hidden', true)); await flush();
      rerender(view('hidden', false)); await flush();
      act(() => { screen.getByTestId('panel').focus(); fireEvent.pointerDown(screen.getByTestId('link')); });
      rerender(view('hidden', true)); await flush();
      later(3500);
      rerender(view('visible', true)); await flush();
      rerender(view('visible', false)); await flush(); await wait(50);
      expect(document.activeElement).toBe(screen.getByTestId('link'));
    });
    it('from the keyboard, the focus moved to a container before it shows: back to that container', async () => {
      const view = (mode: 'visible' | 'hidden', open: boolean) => <><button>a</button><div tabIndex={0} data-testid="panel"><button>b</button></div>
        <Activity mode={mode}><Dialog open={open} onClose={() => {}} title="Back"><Input /></Dialog></Activity></>;
      const { rerender } = render(view('visible', false));
      act(() => screen.getByRole('button', { name: 'a' }).focus());
      rerender(view('visible', true)); await flush();
      rerender(view('hidden', true)); await flush();
      rerender(view('hidden', false)); await flush();
      act(() => screen.getByRole('button', { name: 'b' }).focus());
      rerender(view('hidden', true)); await flush();
      act(() => screen.getByTestId('panel').focus());
      rerender(view('hidden', true)); await flush();
      rerender(view('visible', true)); await flush();
      rerender(view('visible', false)); await flush(); await wait(50);
      expect(document.activeElement).toBe(screen.getByTestId('panel'));
    });
  });
  it('a Menu mounted open, nothing focused, a button elsewhere pressed a moment ago: back to its own anchor (#439 review)', async () => {
    function App({ open }: { open: boolean }) {
      const [anchor, setAnchor] = useState<HTMLButtonElement | null>(null);
      return <><button>a</button><button ref={setAnchor}>sort</button>
        {open && anchor && <Menu open anchor={anchor} onClose={() => {}} aria-label="sort by"><MenuItem>name</MenuItem></Menu>}</>;
    }
    const { rerender } = render(<App open={false} />);
    await flush();
    act(() => { (document.activeElement as HTMLElement | null)?.blur(); fireEvent.pointerDown(screen.getByRole('button', { name: 'a' })); });
    rerender(<App open />); await flush();
    expect(screen.getByRole('menu').contains(document.activeElement)).toBe(true);
    rerender(<App open={false} />); await flush(); await wait(50);
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'sort' }));
  });

  it('keeps its way back: closed after being shown again, the focus goes to the control that opened it', async () => {
    function App({ mode }: { mode: 'visible' | 'hidden' }) {
      const [open, setOpen] = useState(false);
      return <><button onClick={() => setOpen(true)}>opener</button>
        <Activity mode={mode}><Dialog open={open} onClose={() => setOpen(false)} title="Back" actions={<Button onClick={() => setOpen(false)}>done</Button>} /></Activity></>;
    }
    const { rerender } = render(<App mode="visible" />);
    const opener = screen.getByRole('button', { name: 'opener' });
    act(() => opener.focus()); fireEvent.click(opener); await flush();
    rerender(<App mode="hidden" />); await flush();
    rerender(<App mode="visible" />); await flush();
    fireEvent.click(screen.getByRole('button', { name: 'done' })); await flush();
    await act(async () => { await new Promise((r) => setTimeout(r, 50)); });
    expect(document.activeElement).toBe(opener);
  });
});

describe('resumed among other overlays (#104)', () => {
  it('closed and opened again while hidden, it ranks above a dialog opened meanwhile', async () => {
    const a = vi.fn(), b = vi.fn();
    function App({ mode, openA, openB }: { mode: 'visible' | 'hidden'; openA: boolean; openB: boolean }) {
      return <><Activity mode={mode}><Dialog open={openA} onClose={a} title="A" actions={<Button>a</Button>} /></Activity>
        <Dialog open={openB} onClose={b} title="B" actions={<Button>b</Button>} /></>;
    }
    const { rerender } = render(<App mode="visible" openA openB={false} />); await flush();
    rerender(<App mode="hidden" openA openB={false} />); await flush();
    rerender(<App mode="hidden" openA={false} openB={false} />); await flush();
    rerender(<App mode="hidden" openA={false} openB />); await flush();
    rerender(<App mode="hidden" openA openB />); await flush();
    rerender(<App mode="visible" openA openB />); await flush();
    esc();
    expect(a).toHaveBeenCalled(); expect(b).not.toHaveBeenCalled();
  });

  it('keeps the control it focused as it opened, though another comes before it meanwhile', async () => {
    laidOut();
    /* marked to take the focus as it opens, and no longer marked once it has */
    const view = (mode: 'visible' | 'hidden', extra: boolean) => <Activity mode={mode}><Dialog open onClose={() => {}} title="Grow"
      actions={<>{extra && <Button>new</Button>}<Button data-autofocus={extra ? undefined : true}>start</Button></>} /></Activity>;
    const { rerender } = render(view('visible', false)); await flush();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'start' }));
    rerender(view('hidden', false)); await flush();
    rerender(view('hidden', true)); await flush();
    act(() => (document.activeElement as HTMLElement).blur());
    rerender(view('visible', true)); await flush();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'start' }));
  });

  it('a Menu shown again lets a focus handler on its item send the focus on', async () => {
    function App({ mode }: { mode: 'visible' | 'hidden' }) {
      return <><button>elsewhere</button><Activity mode={mode}>
        <Menu open anchor={new DOMRect(10, 10, 10, 10)} onClose={() => {}} aria-label="m">
          <MenuItem onSelect={() => {}}>one</MenuItem>
          <MenuItem onSelect={() => {}} onFocus={() => { if (mode === 'visible') document.querySelector<HTMLElement>('button')!.focus(); }}>two</MenuItem>
        </Menu></Activity></>;
    }
    const { rerender } = render(<App mode="hidden" />); await flush();
    rerender(<App mode="visible" />); await flush(); await flush();
    act(() => screen.getByRole('menuitem', { name: 'two' }).focus());
    rerender(<App mode="hidden" />); await flush();
    act(() => (document.activeElement as HTMLElement).blur());
    rerender(<App mode="visible" />); await flush(); await flush();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'elsewhere' }));
  });

  it('a Menu open in a Dialog keeps the focus on its item when both are shown again', async () => {
    laidOut();
    const view = (mode: 'visible' | 'hidden') => <Activity mode={mode}><Dialog open onClose={() => {}} title="D" actions={<Button>dialog button</Button>}>
      <Menu open anchor={new DOMRect(10, 10, 10, 10)} onClose={() => {}} aria-label="m">
        <MenuItem onSelect={() => {}}>one</MenuItem><MenuItem onSelect={() => {}}>two</MenuItem></Menu></Dialog></Activity>;
    const { rerender } = render(view('visible')); await flush(); await flush();
    act(() => screen.getByRole('menuitem', { name: 'two' }).focus());
    rerender(view('hidden')); await flush();
    act(() => (document.activeElement as HTMLElement).blur());
    rerender(view('visible')); await flush(); await flush();
    expect(document.activeElement).toBe(screen.getByRole('menuitem', { name: 'two' }));
  });

  it('closed during its exit and opened again while hidden, it is open when shown', async () => {
    const view = (mode: 'visible' | 'hidden', open: boolean) => <Activity mode={mode}><Dialog open={open} onClose={() => {}} title="Back" actions={<Button>x</Button>} /></Activity>;
    const { rerender } = render(view('visible', true)); await flush();
    let end = () => {};
    const held = vi.spyOn(Element.prototype, 'animate').mockImplementation(() => {
      const finished = new Promise<void>((r) => { end = r; });
      return { finished, cancel() {}, playState: 'running', effect: null, addEventListener() {}, removeEventListener() {} } as unknown as Animation;
    });
    rerender(view('visible', false)); await flush();
    rerender(view('hidden', false)); await flush();
    await act(async () => { end(); });
    held.mockRestore();
    const before = topLayerCount();
    rerender(view('hidden', true)); await flush();
    rerender(view('visible', true)); await flush(); await wait(50);
    expect(screen.getByRole('dialog')).toBeTruthy();
    expect(topLayerCount()).toBe(before + 1);
  });

  it('a Dialog with a tooltip open in it gives the focus back to its control', async () => {
    laidOut();
    const view = (mode: 'visible' | 'hidden') => <Activity mode={mode}><Dialog open onClose={() => {}} title="Tip"
      actions={<><Button>first</Button><Tooltip content="hint" delay={0}><Button>second</Button></Tooltip></>} /></Activity>;
    const { rerender } = render(view('visible')); await flush();
    const second = screen.getByRole('button', { name: 'second' });
    act(() => second.focus()); fireEvent.pointerEnter(second); fireEvent.mouseEnter(second); fireEvent.focus(second); await wait(20);
    expect(screen.getByRole('tooltip')).toBeTruthy();
    rerender(view('hidden')); await flush();
    act(() => (document.activeElement as HTMLElement).blur());
    rerender(view('visible')); await flush(); await flush();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'second' }));
  });

  it('a Menu open in a Popover keeps the focus on its item when both are shown again', async () => {
    laidOut();
    /* the menu's anchor in the layout, so shown again it is placed rather than closed */
    vi.spyOn(Element.prototype, 'getClientRects').mockImplementation(() => [new DOMRect(0, 0, 10, 10)] as unknown as DOMRectList);
    function App({ mode }: { mode: 'visible' | 'hidden' }) {
      /* a ref, not state: Activity lets refs go as it hides, and the menu must stay mounted */
      const btn = useRef<HTMLButtonElement>(null), [ready, setReady] = useState(false);
      useEffect(() => setReady(true), []);
      return <Activity mode={mode}><Popover open onClose={() => {}} anchor={new DOMRect(10, 10, 10, 10)} aria-label="pop">
        <button ref={btn}>pop button</button>
        {ready && <Menu open anchor={btn.current} onClose={() => {}} aria-label="m"><MenuItem onSelect={() => {}}>one</MenuItem><MenuItem onSelect={() => {}}>two</MenuItem></Menu>}
      </Popover></Activity>;
    }
    const { rerender } = render(<App mode="visible" />); await flush(); await flush();
    act(() => screen.getByRole('menuitem', { name: 'two' }).focus());
    rerender(<App mode="hidden" />); await flush();
    act(() => (document.activeElement as HTMLElement).blur());
    rerender(<App mode="visible" />); await flush(); await flush();
    expect(document.activeElement).toBe(screen.getByRole('menuitem', { name: 'two' }));
  });

  it('a Menu at a point, closed and opened again while hidden, goes back to what opened it the second time', async () => {
    function App({ mode, open }: { mode: 'visible' | 'hidden'; open: boolean }) {
      return <><button>a</button><button>b</button><Activity mode={mode}>
        <Menu open={open} anchor={new DOMRect(10, 10, 10, 10)} onClose={() => {}} aria-label="m"><MenuItem onSelect={() => {}}>one</MenuItem></Menu></Activity></>;
    }
    const { rerender } = render(<App mode="visible" open={false} />);
    act(() => screen.getByRole('button', { name: 'a' }).focus());
    rerender(<App mode="visible" open />); await flush();
    rerender(<App mode="hidden" open />); await flush();
    rerender(<App mode="hidden" open={false} />); await flush();
    act(() => screen.getByRole('button', { name: 'b' }).focus());
    rerender(<App mode="hidden" open />); await flush();
    act(() => (document.activeElement as HTMLElement).blur());
    rerender(<App mode="visible" open />); await flush(); await flush();
    rerender(<App mode="visible" open={false} />); await flush(); await wait(250);
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'b' }));
  });

  it('a tooltip still open when shown again does not appear again', async () => {
    const view = (mode: 'visible' | 'hidden') => <Activity mode={mode}><Tooltip content="hint" delay={0}><button>tip</button></Tooltip></Activity>;
    const { rerender } = render(view('visible'));
    const b = screen.getByRole('button', { name: 'tip' });
    act(() => b.focus()); fireEvent.pointerEnter(b); fireEvent.mouseEnter(b); fireEvent.focus(b); await wait(20);
    expect(screen.getByRole('tooltip')).toBeTruthy();
    rerender(view('hidden')); await flush();
    const anim = vi.spyOn(Element.prototype, 'animate');
    rerender(view('visible')); await flush();
    expect(screen.getByRole('tooltip')).toBeTruthy();
    expect(anim).not.toHaveBeenCalled();
  });

  it('a Menu hidden alone does not take the focus back from its Dialog, put elsewhere meanwhile', async () => {
    laidOut();
    const view = (mode: 'visible' | 'hidden') => <Dialog open onClose={() => {}} title="D" actions={<><Button>first</Button><Button>other</Button></>}>
      <Activity mode={mode}><Menu open anchor={new DOMRect(10, 10, 10, 10)} onClose={() => {}} aria-label="m">
        <MenuItem onSelect={() => {}}>one</MenuItem><MenuItem onSelect={() => {}}>two</MenuItem></Menu></Activity></Dialog>;
    const { rerender } = render(view('visible')); await flush(); await flush();
    act(() => screen.getByRole('menuitem', { name: 'two' }).focus());
    rerender(view('hidden')); await flush();
    act(() => screen.getByRole('button', { name: 'other' }).focus());
    rerender(view('visible')); await flush(); await flush();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'other' }));
  });

  it('a Menu in a Popover in a Dialog keeps the focus on its item when all are shown again', async () => {
    laidOut();
    const view = (mode: 'visible' | 'hidden') => <Activity mode={mode}><Dialog open onClose={() => {}} title="D" actions={<Button>dialog button</Button>}>
      <Popover open onClose={() => {}} anchor={new DOMRect(10, 10, 10, 10)} aria-label="pop"><button>pop button</button>
        <Menu open anchor={new DOMRect(20, 20, 10, 10)} onClose={() => {}} aria-label="m">
          <MenuItem onSelect={() => {}}>one</MenuItem><MenuItem onSelect={() => {}}>two</MenuItem></Menu></Popover></Dialog></Activity>;
    const { rerender } = render(view('visible')); await flush(); await flush();
    act(() => screen.getByRole('menuitem', { name: 'two' }).focus());
    rerender(view('hidden')); await flush();
    act(() => (document.activeElement as HTMLElement).blur());
    rerender(view('visible')); await flush(); await flush();
    expect(document.activeElement).toBe(screen.getByRole('menuitem', { name: 'two' }));
  });

  it('a Menu whose item was disabled while hidden gives the focus to its first, not to the Dialog', async () => {
    laidOut();
    const view = (mode: 'visible' | 'hidden', off: boolean) => <Activity mode={mode}><Dialog open onClose={() => {}} title="D" actions={<Button>dialog button</Button>}>
      <Menu open anchor={new DOMRect(10, 10, 10, 10)} onClose={() => {}} aria-label="m">
        <MenuItem onSelect={() => {}}>one</MenuItem><MenuItem onSelect={() => {}} disabled={off}>two</MenuItem></Menu></Dialog></Activity>;
    const { rerender } = render(view('visible', false)); await flush(); await flush();
    act(() => screen.getByRole('menuitem', { name: 'two' }).focus());
    rerender(view('hidden', false)); await flush();
    rerender(view('hidden', true)); await flush();
    act(() => (document.activeElement as HTMLElement).blur());
    rerender(view('visible', true)); await flush(); await flush();
    expect(document.activeElement).toBe(screen.getByRole('menuitem', { name: 'one' }));
  });

  for (const kind of ['Dialog', 'Menu'] as const) {
    it(`a ${kind} first opened while hidden goes back to what had the focus then`, async () => {
      function App({ mode, open }: { mode: 'visible' | 'hidden'; open: boolean }) {
        return <><button>b</button><Activity mode={mode}>{kind === 'Dialog'
          ? <Dialog open={open} onClose={() => {}} title="Late" actions={<Button>in</Button>} />
          : <Menu open={open} anchor={new DOMRect(10, 10, 10, 10)} onClose={() => {}} aria-label="m"><MenuItem onSelect={() => {}}>one</MenuItem></Menu>}</Activity></>;
      }
      const { rerender } = render(<App mode="hidden" open={false} />); await flush();
      act(() => screen.getByRole('button', { name: 'b' }).focus());
      rerender(<App mode="hidden" open />); await flush();
      act(() => (document.activeElement as HTMLElement).blur());
      rerender(<App mode="visible" open />); await flush(); await flush();
      rerender(<App mode="visible" open={false} />); await flush(); await wait(250);
      expect(document.activeElement).toBe(screen.getByRole('button', { name: 'b' }));
    });
  }

  it('a Menu shown again does not take the focus from a Menu opened in the same commit', async () => {
    const b = vi.fn();
    const view = (mode: 'visible' | 'hidden', other: boolean) => <><Activity mode={mode}>
      <Menu open anchor={new DOMRect(10, 10, 10, 10)} onClose={() => {}} aria-label="a"><MenuItem onSelect={() => {}}>a1</MenuItem><MenuItem onSelect={() => {}}>a2</MenuItem></Menu></Activity>
      <Menu open={other} anchor={new DOMRect(50, 50, 10, 10)} onClose={b} aria-label="b"><MenuItem onSelect={() => {}}>b1</MenuItem></Menu></>;
    const { rerender } = render(view('visible', false)); await flush();
    act(() => screen.getByRole('menuitem', { name: 'a2' }).focus());
    rerender(view('hidden', false)); await flush();
    act(() => (document.activeElement as HTMLElement).blur());
    rerender(view('visible', true)); await flush(); await flush();
    expect(document.activeElement).toBe(screen.getByRole('menuitem', { name: 'b1' }));
    esc();
    expect(b).toHaveBeenCalled();
  });

  it('a Menu item whose focus handler sends the focus to the Dialog keeps it there', async () => {
    laidOut();
    let redirect = false;   /* only as it is shown again */
    function App({ mode }: { mode: 'visible' | 'hidden' }) {
      return <Activity mode={mode}><Dialog open onClose={() => {}} title="D" actions={<Button>dialog button</Button>}>
        <Menu open anchor={new DOMRect(10, 10, 10, 10)} onClose={() => {}} aria-label="m">
          <MenuItem onSelect={() => {}}>one</MenuItem>
          <MenuItem onSelect={() => {}} onFocus={() => { if (redirect) screen.getByRole('button', { name: 'dialog button' }).focus(); }}>two</MenuItem></Menu></Dialog></Activity>;
    }
    const { rerender } = render(<App mode="visible" />); await flush(); await flush();
    act(() => screen.getByRole('menuitem', { name: 'two' }).focus());
    rerender(<App mode="hidden" />); await flush();
    act(() => (document.activeElement as HTMLElement).blur());
    redirect = true;
    rerender(<App mode="visible" />); await flush(); await flush();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'dialog button' }));
  });

  it('opened while hidden, a control focused in a later hidden render and let go does not become its way back', async () => {
    function App({ mode, open, title }: { mode: 'visible' | 'hidden'; open: boolean; title: string }) {
      return <><button>a</button><button>b</button><Activity mode={mode}><Dialog open={open} onClose={() => {}} title={title} actions={<Button>in</Button>} /></Activity></>;
    }
    const { rerender } = render(<App mode="hidden" open={false} title="t" />); await flush();
    act(() => screen.getByRole('button', { name: 'a' }).focus());
    rerender(<App mode="hidden" open title="t" />); await flush();
    act(() => screen.getByRole('button', { name: 'b' }).focus());
    rerender(<App mode="hidden" open title="t2" />); await flush();
    act(() => (document.activeElement as HTMLElement).blur());
    rerender(<App mode="visible" open title="t2" />); await flush(); await flush();
    rerender(<App mode="visible" open={false} title="t2" />); await flush(); await wait(250);
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'a' }));
  });

  it('a Menu whose item is focused again as it is shown keeps the focus there', async () => {
    let refocus = false;
    function Parent({ mode }: { mode: 'visible' | 'hidden' }) {
      useLayoutEffect(() => { if (refocus && mode === 'visible') document.querySelectorAll<HTMLElement>('[role="menuitem"]')[1]?.focus(); }, [mode]);
      return <Activity mode={mode}><Menu open anchor={new DOMRect(10, 10, 10, 10)} onClose={() => {}} aria-label="m">
        <MenuItem onSelect={() => {}}>one</MenuItem><MenuItem onSelect={() => {}}>two</MenuItem></Menu></Activity>;
    }
    const { rerender } = render(<Parent mode="visible" />); await flush();
    act(() => screen.getByRole('menuitem', { name: 'two' }).focus());
    rerender(<Parent mode="hidden" />); await flush();
    act(() => (document.activeElement as HTMLElement).blur());
    refocus = true;
    rerender(<Parent mode="visible" />); await flush(); await flush();
    expect(document.activeElement).toBe(screen.getByRole('menuitem', { name: 'two' }));
  });

  it('opened while hidden and shown again without rendering, a control let go before then is not its way back', async () => {
    /* memoised: shown again with the same options, it is not rendered, and its effects read nothing new */
    const Wrap = memo(({ open, title }: { open: boolean; title: string }) => <Dialog open={open} onClose={() => {}} title={title} actions={<Button>in</Button>} />);
    function App({ mode, open, title, shown = true }: { mode: 'visible' | 'hidden'; open: boolean; title: string; shown?: boolean }) {
      return <><button>a</button><button>b</button><Activity mode={mode}>{shown && <Wrap open={open} title={title} />}</Activity></>;
    }
    const { rerender } = render(<App mode="hidden" open title="t" shown={false} />); await flush();
    act(() => screen.getByRole('button', { name: 'a' }).focus());
    rerender(<App mode="hidden" open title="t" />); await flush();   /* mounted open, hidden */
    act(() => screen.getByRole('button', { name: 'b' }).focus());
    rerender(<App mode="hidden" open title="t2" />); await flush();
    act(() => (document.activeElement as HTMLElement).blur());
    rerender(<App mode="visible" open title="t2" />); await flush(); await flush();
    rerender(<App mode="visible" open={false} title="t2" />); await flush(); await wait(250);
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'a' }));
  });

  it('a tooltip closed while hidden goes without a fade, and its next opening appears', async () => {
    const view = (mode: 'visible' | 'hidden') => <Activity mode={mode}><Tooltip content="hint" delay={0}><button>tip</button></Tooltip></Activity>;
    const { rerender } = render(view('visible'));
    const b = screen.getByRole('button', { name: 'tip' });
    act(() => b.focus()); fireEvent.focus(b); await wait(20);
    expect(screen.getByRole('tooltip')).toBeTruthy();
    rerender(view('hidden')); await flush();
    act(() => b.blur()); fireEvent.blur(b); await flush();
    const anim = vi.spyOn(Element.prototype, 'animate');
    rerender(view('visible')); await flush(); await wait(250);
    expect(screen.queryByRole('tooltip')).toBeNull();
    expect(anim).not.toHaveBeenCalled();
    act(() => b.focus()); fireEvent.focus(b); await wait(20);
    expect(screen.getByRole('tooltip')).toBeTruthy();
    expect(anim).toHaveBeenCalled();
  });

  it('closed while hidden during its exit, it is not played again when shown', async () => {
    const view = (mode: 'visible' | 'hidden', open: boolean) => <Activity mode={mode}><Dialog open={open} onClose={() => {}} title="Out" actions={<Button>x</Button>} /></Activity>;
    const { rerender } = render(view('visible', true)); await flush();
    /* the exit runs until it is let end (jsdom's ends at once) */
    let end = () => {};
    const held = vi.spyOn(Element.prototype, 'animate').mockImplementation(() => {
      const finished = new Promise<void>((r) => { end = r; });
      return { finished, cancel() {}, playState: 'running', effect: null, addEventListener() {}, removeEventListener() {} } as unknown as Animation;
    });
    rerender(view('visible', false)); await flush();   /* the exit starts */
    expect(held).toHaveBeenCalled();
    rerender(view('hidden', false)); await flush();
    await act(async () => { end(); });   /* and ends while hidden */
    held.mockRestore();
    const anim = vi.spyOn(Element.prototype, 'animate');
    rerender(view('visible', false)); await flush(); await wait(50);
    expect(anim).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

describe('overlays opened together (#104)', () => {
  it('a Dialog open inside a Drawer from the start keeps the focus and Escape', async () => {
    laidOut();   /* so the Drawer's body has a first control to pull the focus to */
    const dlg = vi.fn(), drw = vi.fn();
    render(<Drawer open onClose={drw} title="Filters"><button>drawer button</button>
      <Dialog open onClose={dlg} title="Confirm" actions={<Button>yes</Button>} /></Drawer>);
    await flush(); await flush();
    expect(screen.getByRole('dialog', { name: 'Confirm' }).contains(document.activeElement)).toBe(true);
    esc();
    expect(dlg).toHaveBeenCalled(); expect(drw).not.toHaveBeenCalled();
  });

  it('a Dialog open inside a Popover from the start gives the focus back into the Popover when it closes', async () => {
    function App() {
      const [pop, setPop] = useState(false), [dlg, setDlg] = useState(false);
      return <><button onClick={() => { setPop(true); setDlg(true); }}>page</button>
        <Popover open={pop} onClose={() => setPop(false)} anchor={new DOMRect(10, 10, 10, 10)} aria-label="pop"><button>pop button</button>
          <Dialog open={dlg} onClose={() => setDlg(false)} title="Sure" actions={<Button onClick={() => setDlg(false)}>ok</Button>} /></Popover></>;
    }
    render(<App />);
    const page = screen.getByRole('button', { name: 'page' });
    act(() => page.focus()); fireEvent.click(page); await flush(); await flush();
    fireEvent.click(screen.getByRole('button', { name: 'ok' })); await flush();
    await wait(50);
    expect(screen.getByRole('dialog', { name: 'pop' }).contains(document.activeElement)).toBe(true);
    /* and the Popover, closed in turn, gives it back to the page's button, not to the Dialog's gone one */
    esc(); await flush(); await wait(250);
    expect(document.activeElement).toBe(page);
  });

  it('a Popover open with two Dialogs nested inside it goes back to the page, closed last', async () => {
    function App() {
      const [pop, setPop] = useState(false), [d1, setD1] = useState(false), [d2, setD2] = useState(false);
      return <><button onClick={() => { setPop(true); setD1(true); setD2(true); }}>page</button>
        <Popover open={pop} onClose={() => setPop(false)} anchor={new DOMRect(10, 10, 10, 10)} aria-label="pop"><button>pop button</button>
          <Dialog open={d1} onClose={() => setD1(false)} title="One" actions={<Button onClick={() => setD1(false)}>close one</Button>}>
            <Dialog open={d2} onClose={() => setD2(false)} title="Two" actions={<Button onClick={() => setD2(false)}>close two</Button>} />
          </Dialog></Popover></>;
    }
    render(<App />);
    const page = screen.getByRole('button', { name: 'page' });
    act(() => page.focus()); fireEvent.click(page); await flush(); await flush();
    fireEvent.click(screen.getByRole('button', { name: 'close two' })); await flush(); await wait(50);
    fireEvent.click(screen.getByRole('button', { name: 'close one' })); await flush(); await wait(50);
    esc(); await flush(); await wait(250);
    expect(document.activeElement).toBe(page);
  });

  it('a Dialog removed from inside an open Popover gives the focus back into the Popover', async () => {
    function App({ dlg }: { dlg: boolean }) {
      return <><button>page</button>
        <Popover open onClose={() => {}} anchor={new DOMRect(10, 10, 10, 10)} aria-label="pop"><button>pop button</button>
          {dlg && <Dialog open onClose={() => {}} title="Sure" actions={<Button>ok</Button>} />}</Popover></>;
    }
    const { rerender } = render(<App dlg={false} />);
    act(() => screen.getByRole('button', { name: 'page' }).focus());
    rerender(<App dlg />); await flush(); await flush();
    expect(screen.getByRole('dialog').contains(document.activeElement)).toBe(true);
    rerender(<App dlg={false} />); await flush();
    expect(screen.getByRole('dialog', { name: 'pop' }).contains(document.activeElement)).toBe(true);
  });
});

/* #733 R-348: the release of a pointer is not heard while the log is hidden */
it('a LogView hidden with the pointer down follows its end again once shown', async () => {
  const at = (cls: string, n: (el: HTMLElement) => number) => function (this: HTMLElement) { return this.classList.contains(cls) ? n(this) : 0; };
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockImplementation(at('sg-logview__scroll', () => 100));
  vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockImplementation(at('sg-logview__scroll', (el) => el.querySelectorAll('.sg-logview__line').length * 20));
  const lines = (n: number) => Array.from({ length: n }, (_, i) => `line ${i}`);
  const view = (mode: 'visible' | 'hidden', n: number) => <Activity mode={mode}><LogView lines={lines(n)} /></Activity>;
  const { rerender, container } = render(view('visible', 20)); await flush();
  const el = container.querySelector<HTMLElement>('.sg-logview__scroll')!;
  expect(el.scrollTop).toBeGreaterThanOrEqual(300);
  fireEvent.pointerDown(el);
  rerender(view('hidden', 20)); await flush();
  act(() => { fireEvent.pointerUp(window); });
  rerender(view('visible', 20)); await flush();
  rerender(view('visible', 40)); await wait(60);
  expect(el.scrollTop).toBeGreaterThanOrEqual(700);
});
