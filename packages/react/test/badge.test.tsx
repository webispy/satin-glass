/* Badge's entrance: still when it comes with the page, a pop when it arrives in a slot that was empty a moment
   before (or when `appear` says so), never while hydrating and never twice; a bump when the shown value changes.
   The frames themselves are measured in the browser (tests/e2e/spec/interact.spec.mjs and
   tests/e2e/spec/reduce-motion.spec.mjs). */
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { render, act, cleanup, fireEvent } from '@testing-library/react';
import { Activity, StrictMode, Suspense, createElement, lazy, startTransition, useEffect, useState, type ReactNode } from 'react';
import { renderToString } from 'react-dom/server';
import { hydrateRoot } from 'react-dom/client';
import { Badge, BadgeAnchor, ChoiceList, ListItem, List, SidebarItem, Tab, TabBar, Tabs, ThemeProvider, createTheme } from '../src';

let spy: { mock: { contexts: unknown[]; calls: unknown[][] }; mockRestore: () => void };
beforeEach(() => { spy = vi.spyOn(Element.prototype, 'animate'); });
afterEach(() => { cleanup(); spy.mockRestore(); });

/* the animations started on badges, as their first keyframe */
const badgeAnims = (): Keyframe[] => spy.mock.contexts.flatMap((el: unknown, i: number) => ((el as Element).classList?.contains('sg-badge') ? [(spy.mock.calls[i][0] as Keyframe[])[0]] : []));
const pops = () => badgeAnims().filter((k: Keyframe) => k.transform === 'scale(0.4)').length;
const bumps = () => badgeAnims().filter((k: Keyframe) => k.transform === 'scale(1.28)').length;

const Anchor = ({ n, appear }: { n: number; appear?: boolean }) => (
  <BadgeAnchor badge={n > 0 && <Badge appear={appear}>{n}</Badge>}><button type="button">Inbox</button></BadgeAnchor>
);

describe('Badge: the call with nothing set', () => {
  it('a standalone badge, and one that comes with a new host, start still', () => {
    render(<><Badge>{3}</Badge><Anchor n={5} /><BadgeAnchor badge={<Badge dot />}>x</BadgeAnchor></>);
    expect(badgeAnims()).toEqual([]);
  });
  it('one arriving in a BadgeAnchor that showed none pops once, and a new count bumps it once', () => {
    const r = render(<Anchor n={0} />);
    r.rerender(<Anchor n={1} />);
    expect([pops(), bumps()]).toEqual([1, 0]);
    r.rerender(<Anchor n={2} />);
    expect([pops(), bumps()]).toEqual([1, 1]);
    /* it leaves and comes back: the slot was empty again, so it arrives again */
    r.rerender(<Anchor n={0} />); r.rerender(<Anchor n={4} />);
    expect([pops(), bumps()]).toEqual([2, 1]);
  });
  it('a visible 0 and a dot occupy the slot: a badge replacing them is still', () => {
    const r = render(<BadgeAnchor badge={0}>x</BadgeAnchor>);
    r.rerender(<BadgeAnchor badge={<Badge>1</Badge>}>x</BadgeAnchor>);
    const d = render(<BadgeAnchor badge={<Badge key="dot" dot />}>x</BadgeAnchor>);
    d.rerender(<BadgeAnchor badge={<Badge key="n">{2}</Badge>}>x</BadgeAnchor>);
    expect(badgeAnims()).toEqual([]);
  });
  it('a value that shows the same does not bump (100 → 101 with max 99 both show "99+")', () => {
    const r = render(<Badge>{100}</Badge>);
    r.rerender(<Badge>{101}</Badge>);
    expect(r.container.textContent).toBe('99+');
    expect(badgeAnims()).toEqual([]);
    r.rerender(<Badge>{7}</Badge>);
    expect(bumps()).toBe(1);
  });
});

describe('Badge: the hosts keep their slot history', () => {
  const Bar = ({ n, extra }: { n: number; extra?: boolean }) => (
    <TabBar aria-label="Tabs">{[
      <Tab key="a" value="a" label="A" />,
      <Tab key="b" value="b" label="B" badge={n > 0 ? <Badge>{n}</Badge> : undefined} />,
      ...(extra ? [<Tab key="c" value="c" label="C" badge={<Badge>9</Badge>} />] : []),
    ]}</TabBar>
  );
  it('TabBar: a tab whose badge arrives pops it; a new tab that comes with one does not', () => {
    const r = render(<Bar n={0} />);
    r.rerender(<Bar n={1} />);
    expect(pops()).toBe(1);
    r.rerender(<Bar n={1} extra />);
    expect(pops()).toBe(1);
  });
  it('TabBar: a tab with a badge is named by its label first, then the count (as Tabs and Sidebar are)', () => {
    const r = render(<Bar n={3} />);
    const tab = r.getAllByRole('tab')[1];
    /* (jsdom lays nothing out, so the two spans run together: "B3"; a browser reads "B 3", see tests/e2e/spec/display.spec.mjs) */
    expect(r.getByRole('tab', { name: 'B3' })).toBe(tab);
    expect(tab.querySelector('.sg-tabbar__label')).toBe(tab.firstElementChild);
  });
  it('Tabs: a count arriving on an item pops; an item that starts with one is still', () => {
    const items = (n: number) => [{ value: 'a', label: 'A' }, { value: 'b', label: 'B', badge: n || undefined }, { value: 'c', label: 'C', badge: 12 }];
    const r = render(<Tabs aria-label="Views" items={items(0)} />);
    expect(badgeAnims()).toEqual([]);
    r.rerender(<Tabs aria-label="Views" items={items(3)} />);
    expect([pops(), bumps()]).toEqual([1, 0]);
    r.rerender(<Tabs aria-label="Views" items={items(4)} />);
    expect([pops(), bumps()]).toEqual([1, 1]);
  });
  it('ListItem: a badge arriving in the trailing slot pops, on a plain row and on an action row', () => {
    const Rows = ({ n }: { n: number }) => (
      <List>
        <ListItem title="Plain" trailing={n > 0 && <Badge>{n}</Badge>} />
        <ListItem title="Action" onClick={() => {}} chevron trailing={n > 0 ? <Badge>{n}</Badge> : null} />
      </List>
    );
    const r = render(<Rows n={0} />);
    r.rerender(<Rows n={1} />);
    expect(pops()).toBe(2);
  });
  it('ChoiceList: a badge arriving in an option\'s trailing slot pops, after nothing or \'\' but not after 0', () => {
    const Rows = ({ a, b, c }: { a?: ReactNode; b?: ReactNode; c?: ReactNode }) => (
      <ChoiceList aria-label="Route" options={[{ value: 'a', label: 'A', trailing: a }, { value: 'b', label: 'B', trailing: b }, { value: 'c', label: 'C', trailing: c }]} />
    );
    const r = render(<Rows b="" c={0} />);
    expect(pops()).toBe(0);
    r.rerender(<Rows a={<Badge>1</Badge>} b={<Badge>2</Badge>} c={<Badge>3</Badge>} />);
    const popped = spy.mock.contexts.filter((el: unknown, i: number) => (el as Element).classList?.contains('sg-badge') && (spy.mock.calls[i][0] as Keyframe[])[0].transform === 'scale(0.4)');
    expect(popped.map((el) => (el as Element).textContent)).toEqual(['1', '2']);
  });
  it('SidebarItem: a Badge arriving as the count pops; a plain number is left as it is', () => {
    const r = render(<SidebarItem>Inbox</SidebarItem>);
    r.rerender(<SidebarItem count={<Badge>{1}</Badge>}>Inbox</SidebarItem>);
    expect(pops()).toBe(1);
  });
  it('a badge in the host outside its slot does not read the slot', () => {
    const r = render(<ListItem title="Row" />);
    r.rerender(<ListItem title={<>Row <Badge>1</Badge></>} trailing={<Badge>2</Badge>} />);
    expect(pops()).toBe(1);
  });
});

describe('Badge: appear', () => {
  it('true pops a standalone badge once; false never pops, even in a slot that was empty', () => {
    render(<Badge appear>{3}</Badge>);
    expect(pops()).toBe(1);
    const r = render(<Anchor n={0} appear={false} />);
    r.rerender(<Anchor n={1} appear={false} />);
    expect(pops()).toBe(1);
    r.rerender(<Anchor n={2} appear={false} />);
    expect(bumps()).toBe(1);
  });
  it('is read on mount only', () => {
    const r = render(<Badge appear={false}>{3}</Badge>);
    r.rerender(<Badge appear>{3}</Badge>);
    expect(badgeAnims()).toEqual([]);
  });
});

describe('Badge: no entrance it was not asked for', () => {
  it('hydrating server HTML is still, even with appear, and inside a Suspense boundary', async () => {
    const el = createElement(() => (
      <><Badge appear>{3}</Badge><Anchor n={2} appear /><Suspense fallback={null}><Badge appear>{4}</Badge></Suspense></>
    ));
    const html = renderToString(el);
    const host = document.createElement('div'); host.innerHTML = html; document.body.append(host);
    const errors: unknown[] = [];
    let root: ReturnType<typeof hydrateRoot> | undefined;
    await act(async () => { root = hydrateRoot(host, el, { onRecoverableError: (e) => errors.push(e) }); });
    expect(errors).toEqual([]);
    expect(host.querySelectorAll('.sg-badge').length).toBe(3);
    expect(badgeAnims()).toEqual([]);
    await act(async () => root!.unmount());
    host.remove();
  });
  it('after hydration, a badge arriving in a hydrated empty slot pops', async () => {
    const App = ({ n }: { n: number }) => <Anchor n={n} />;
    const host = document.createElement('div'); host.innerHTML = renderToString(<App n={0} />); document.body.append(host);
    let root: ReturnType<typeof hydrateRoot> | undefined;
    await act(async () => { root = hydrateRoot(host, <App n={0} />); });
    await act(async () => root!.render(<App n={1} />));
    expect(pops()).toBe(1);
    await act(async () => root!.unmount());
    host.remove();
  });
  it('StrictMode does not double the entrance or the bump', () => {
    const r = render(<StrictMode><Anchor n={0} /><Badge appear>{1}</Badge></StrictMode>);
    expect(pops()).toBe(1);
    r.rerender(<StrictMode><Anchor n={1} /><Badge appear>{1}</Badge></StrictMode>);
    expect(pops()).toBe(2);
    r.rerender(<StrictMode><Anchor n={2} /><Badge appear>{1}</Badge></StrictMode>);
    expect(bumps()).toBe(1);
  });
  it('a Suspense boundary revealing it again does not replay it', async () => {
    let resolve!: () => void;
    const wait = new Promise<void>((r) => { resolve = r; });
    let suspend = false;
    const Gate = () => { if (suspend) throw wait; return null; };
    const App = ({ k }: { k: number }): ReactNode => <Suspense fallback={<span>…</span>}><Badge appear>{3}</Badge><Gate key={k} /></Suspense>;
    const r = render(<App k={0} />);
    expect(pops()).toBe(1);
    suspend = true;
    await act(async () => r.rerender(<App k={1} />));
    suspend = false;
    await act(async () => { resolve(); await wait; });
    expect(r.container.querySelector('.sg-badge')).not.toBeNull();
    expect(pops()).toBe(1);
  });
});

describe('Badge: reduced motion', () => {
  const Reduced = ({ n }: { n: number }) => <ThemeProvider theme={createTheme({ reduceMotion: true })}><Anchor n={n} /></ThemeProvider>;
  it('an arrival is a short fade with no scale, and a new count changes without a bump', () => {
    const r = render(<Reduced n={0} />);
    r.rerender(<Reduced n={1} />);
    const a = badgeAnims();
    expect(a.length).toBe(1);
    expect(a[0]).toEqual({ opacity: 0 });
    expect((spy.mock.calls.at(-1)![1] as KeyframeAnimationOptions).duration).toBe(140);
    r.rerender(<Reduced n={2} />);
    expect(badgeAnims().length).toBe(1);
  });
});

describe('Badge: a bump only when what shows changes', () => {
  it('1 → "1" does not bump', () => {
    const r = render(<Badge>{1}</Badge>);
    r.rerender(<Badge>1</Badge>);
    expect(badgeAnims()).toEqual([]);
  });
  it('a dot shows nothing, so a new count under it does not bump', () => {
    const r = render(<Badge dot label="New">{1}</Badge>);
    r.rerender(<Badge dot label="New">{2}</Badge>);
    expect(badgeAnims()).toEqual([]);
  });
  it('a new element with the same text does not bump; a different text does', () => {
    const r = render(<Badge><b>2</b></Badge>);
    r.rerender(<Badge><b>2</b></Badge>);
    expect(bumps()).toBe(0);
    r.rerender(<Badge><b>3</b></Badge>);
    expect(bumps()).toBe(1);
  });
  it('NaN, rerendered under StrictMode, does not bump', () => {
    const r = render(<StrictMode><Badge>{NaN}</Badge></StrictMode>);
    r.rerender(<StrictMode><Badge>{NaN}</Badge></StrictMode>);
    expect(badgeAnims()).toEqual([]);
  });
});

describe('Badge: hosts that move, change or wait', () => {
  it('reordering keyed tabs moves their badges without popping them (TabBar and Tabs)', () => {
    const tabs = (order: string[]) => order.map((v) => <Tab key={v} value={v} label={v} badge={v === 'b' ? <Badge>{1}</Badge> : undefined} />);
    const r = render(<TabBar aria-label="Tabs">{tabs(['a', 'b', 'c'])}</TabBar>);
    r.rerender(<TabBar aria-label="Tabs">{tabs(['c', 'b', 'a'])}</TabBar>);
    const items = (order: string[]) => order.map((v) => ({ value: v, label: v, badge: v === 'b' ? 2 : undefined }));
    const t = render(<Tabs aria-label="Views" items={items(['a', 'b', 'c'])} />);
    t.rerender(<Tabs aria-label="Views" items={items(['b', 'c', 'a'])} />);
    expect(badgeAnims()).toEqual([]);
  });
  it('a reordered tab whose badge then arrives still pops', () => {
    const tabs = (order: string[], n: number) => order.map((v) => <Tab key={v} value={v} label={v} badge={v === 'b' && n > 0 ? <Badge>{n}</Badge> : undefined} />);
    const r = render(<TabBar aria-label="Tabs">{tabs(['a', 'b'], 0)}</TabBar>);
    r.rerender(<TabBar aria-label="Tabs">{tabs(['b', 'a'], 0)}</TabBar>);
    r.rerender(<TabBar aria-label="Tabs">{tabs(['b', 'a'], 1)}</TabBar>);
    expect(pops()).toBe(1);
  });
  it('a replaced host is a new host: its badge is still', () => {
    const r = render(<BadgeAnchor key="one" badge={null}>x</BadgeAnchor>);
    r.rerender(<BadgeAnchor key="two" badge={<Badge>{1}</Badge>}>x</BadgeAnchor>);
    expect(badgeAnims()).toEqual([]);
  });
  it('an interrupted transition pops nothing; the commit that brings the badge pops it once', async () => {
    let resolve!: () => void;
    const data = new Promise<void>((r) => { resolve = r; });
    let ready = false;
    const Wait = () => { if (!ready) throw data; return null; };
    let set!: (n: number) => void, setOther!: (n: number) => void;
    const App = () => {
      const [n, setN] = useState(0), [o, setO] = useState(0);
      set = setN; setOther = setO;
      return <Suspense fallback="…"><span data-o={o} /><Anchor n={n} />{n > 0 && <Wait />}</Suspense>;
    };
    render(<App />);
    await act(async () => { startTransition(() => set(1)); });
    await act(async () => { setOther(1); });     /* an urgent update interrupts the waiting transition */
    expect(document.querySelector('.sg-badge')).toBeNull();
    expect(badgeAnims()).toEqual([]);
    ready = true;
    await act(async () => { resolve(); await data; });
    expect(document.querySelector('.sg-badge')).not.toBeNull();
    expect(pops()).toBe(1);
  });
  it('a boundary that suspends while hydrating, then hydrates after its host, is still even with appear', async () => {
    /* a client-only marker: the boundary's content has committed in the browser */
    const committed: string[] = [];
    const Inner = () => { useEffect(() => { committed.push('inner'); }, []); return <Badge appear>{4}</Badge>; };
    let load!: () => void;
    const loaded = new Promise<{ default: typeof Inner }>((r) => { load = () => r({ default: Inner }); });
    const Late = lazy(() => loaded);
    const page = (late: boolean) => <><Anchor n={2} appear /><Suspense fallback={null}>{late ? <Late /> : <Inner />}</Suspense></>;
    const host = document.createElement('div'); host.innerHTML = renderToString(page(false)); document.body.append(host);
    const errors: unknown[] = [];
    let root: ReturnType<typeof hydrateRoot> | undefined;
    await act(async () => { root = hydrateRoot(host, page(true), { onRecoverableError: (e) => errors.push(e) }); });
    expect(committed).toEqual([]);   /* still waiting for its module: the boundary has not hydrated */
    const serverBadge = host.querySelectorAll('.sg-badge')[1];
    await act(async () => { load(); await loaded; });
    await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
    expect(errors).toEqual([]);
    expect(committed).toEqual(['inner']);   /* it hydrated after its module resolved ... */
    expect(host.querySelectorAll('.sg-badge')[1]).toBe(serverBadge);   /* ... onto the server's element, not a new one */
    expect(badgeAnims()).toEqual([]);
    await act(async () => root!.unmount());
    host.remove();
  });
  it('a badge added inside a hidden Activity is still when it is shown, and a count changed while hidden does not bump', async () => {
    const App = ({ mode, n }: { mode: 'visible' | 'hidden'; n: number }) => <Activity mode={mode}><Anchor n={n} /></Activity>;
    const r = render(<App mode="visible" n={0} />);
    await act(async () => r.rerender(<App mode="hidden" n={0} />));
    await act(async () => r.rerender(<App mode="hidden" n={1} />));
    await act(async () => r.rerender(<App mode="visible" n={1} />));
    expect(document.querySelector('.sg-badge')?.textContent).toBe('1');
    expect(badgeAnims()).toEqual([]);
    await act(async () => r.rerender(<App mode="hidden" n={2} />));
    await act(async () => r.rerender(<App mode="visible" n={2} />));
    expect(badgeAnims()).toEqual([]);
    /* shown again, it answers as before */
    await act(async () => r.rerender(<App mode="visible" n={3} />));
    expect(bumps()).toBe(1);
    await act(async () => r.rerender(<App mode="visible" n={0} />));
    await act(async () => r.rerender(<App mode="visible" n={1} />));
    expect(pops()).toBe(1);
  });
  it("SidebarItem: '' shows nothing, so a Badge replacing it arrives", () => {
    const r = render(<SidebarItem count="">Inbox</SidebarItem>);
    r.rerender(<SidebarItem count={<Badge>{1}</Badge>}>Inbox</SidebarItem>);
    expect(pops()).toBe(1);
  });
});

describe('Badge: a bump follows what is visibly shown', () => {
  /* the observer answers after the commit, in a microtask */
  const settle = () => act(async () => { await Promise.resolve(); });
  it('a stateful child changing its count bumps once; a later unrelated rerender does not', async () => {
    let bump!: () => void;
    const LiveCount = () => { const [n, setN] = useState(1); bump = () => setN((v) => v + 1); return <>{n}</>; };
    const r = render(<Badge title="a"><LiveCount /></Badge>);
    await act(async () => bump());
    await settle();
    expect(r.container.textContent).toBe('2');
    expect(bumps()).toBe(1);
    r.rerender(<Badge title="b"><LiveCount /></Badge>);
    await settle();
    expect(bumps()).toBe(1);
  });
  it('hidden text does not count: a change inside a hidden element does not bump; revealing new text does', async () => {
    const B = ({ n, show }: { n: number; show?: boolean }) => <Badge>2<span hidden={!show}>{n}</span></Badge>;
    const r = render(<B n={1} />);
    r.rerender(<B n={5} />);
    await settle();
    r.rerender(<B n={6} />);
    await settle();
    expect(bumps()).toBe(0);
    r.rerender(<B n={6} show />);
    await settle();
    expect(bumps()).toBe(1);
  });
  it('display: none counts as hidden too', async () => {
    const r = render(<Badge>3<span style={{ display: 'none' }}>{1}</span></Badge>);
    r.rerender(<Badge>3<span style={{ display: 'none' }}>{2}</span></Badge>);
    await settle();
    expect(bumps()).toBe(0);
  });
  it('visibility: hidden counts as hidden; white space is read as shown', async () => {
    const r = render(<Badge>3<span style={{ visibility: 'hidden' }}>{1}</span></Badge>);
    r.rerender(<Badge>3<span style={{ visibility: 'hidden' }}>{2}</span></Badge>);
    await settle();
    expect(bumps()).toBe(0);
    const w = render(<Badge>{'New alerts'}</Badge>);
    w.rerender(<Badge>{'New  alerts '}</Badge>);
    await settle();
    expect(bumps()).toBe(0);
  });
  it('text a child shows through its own attribute and a CSS rule is seen when the attribute changes', async () => {
    const style = document.createElement('style'); style.textContent = '[data-state="off"] { display: none }'; document.head.append(style);
    function Reveal() {
      const [on, setOn] = useState(false);
      return <><span data-state={on ? 'on' : 'off'}>+</span><button type="button" onClick={() => setOn(true)}>show</button></>;
    }
    const r = render(<Badge>3<Reveal /></Badge>);
    await settle();
    fireEvent.click(r.getByText('show'));
    await settle();
    expect(bumps()).toBe(1);
    style.remove();
  });
});
