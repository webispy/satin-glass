/* R-177: a NavigationStack taken away while a page slides (a sheet holding it dismissed mid-push) does not report a
   depth afterwards; one hidden meanwhile (Suspense, Activity) reports it once shown again */
import { Suspense } from 'react';
import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest';
import { render, screen, cleanup, act } from '@testing-library/react';
import { NavigationPage, NavigationStack, useNavigation } from '../src';

/* animations that run until they are finished or cancelled, as a browser's would */
class Run {
  finished: Promise<Run>;
  private end!: (a: Run) => void;
  private fail!: (e: unknown) => void;
  constructor(public el: Element) { this.finished = new Promise((res, rej) => { this.end = res; this.fail = rej; }); }
  finish() { runs.delete(this); this.end(this); }
  cancel() { if (runs.delete(this)) this.fail(new DOMException('cancelled', 'AbortError')); }
}
const runs = new Set<Run>();
beforeEach(() => {
  vi.spyOn(Element.prototype, 'animate').mockImplementation(function (this: Element) { const r = new Run(this); runs.add(r); return r as unknown as Animation; });
  Element.prototype.getAnimations ??= () => [];
  vi.spyOn(Element.prototype, 'getAnimations').mockImplementation(function (this: Element) { return [...runs].filter((r) => r.el === this) as unknown as Animation[]; });
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); runs.clear(); });
const finishAll = () => act(async () => { for (const r of [...runs]) r.finish(); });

function Root() {
  const nav = useNavigation();
  return <NavigationPage title="Settings"><button type="button" onClick={() => nav.push(<NavigationPage title="Profile">p</NavigationPage>)}>Profile</button></NavigationPage>;
}

describe('NavigationStack taken away mid-move', () => {
  it('removed while a page slides in: no depth reported after', async () => {
    const depth = vi.fn();
    const r = render(<NavigationStack onDepthChange={depth}><Root /></NavigationStack>);
    await act(async () => { screen.getByRole('button', { name: 'Profile' }).click(); });
    expect(runs.size).toBeGreaterThan(0);
    r.unmount();
    await finishAll();
    await act(async () => { await new Promise((res) => setTimeout(res, 0)); });
    expect(depth).not.toHaveBeenCalled();
  });
  it('hidden while a page slides in: reports the depth once shown again, and can move again', async () => {
    const depth = vi.fn();
    let wait: Promise<void> | null = null, shown!: () => void;
    const Gate = () => { if (wait) throw wait; return null; };
    const ui = () => <Suspense fallback={<p>wait</p>}><NavigationStack onDepthChange={depth}><Root /></NavigationStack><Gate /></Suspense>;
    const r = render(ui());
    await act(async () => { screen.getByRole('button', { name: 'Profile' }).click(); });
    wait = new Promise((res) => { shown = res; });
    await act(async () => { r.rerender(ui()); });
    expect(screen.getByText('wait')).toBeTruthy();
    await finishAll();
    expect(depth).not.toHaveBeenCalled();
    wait = null;
    await act(async () => { shown(); r.rerender(ui()); });
    expect(depth.mock.calls).toEqual([[1]]);
    await act(async () => { screen.getByRole('button', { name: /Settings|Back/ }).click(); });
    await finishAll();
    expect(depth.mock.calls).toEqual([[1], [0]]);
  });
  it('left in place: reports the depth once the slide ends, as before', async () => {
    const depth = vi.fn();
    render(<NavigationStack onDepthChange={depth}><Root /></NavigationStack>);
    await act(async () => { screen.getByRole('button', { name: 'Profile' }).click(); });
    await finishAll();
    expect(depth.mock.calls).toEqual([[1]]);
  });
});
