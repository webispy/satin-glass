/* a control the agent gave no name is reported to the app, once, when it has stood so for two seconds; no name is made
   up for it (#858) */
import { act } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { A2uiReport } from '../src';
import { a11y, components, create, data, mount, path, type V } from './helpers';

const go = { event: { name: 'go' } };
describe.each<V>(['1.0', '0.9'])('a control with no name (%s)', (v) => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });
  const wait = (ms: number) => act(() => { vi.advanceTimersByTime(ms); });
  function start() {
    const reports: A2uiReport[] = [], m = mount({ onReport: (r) => reports.push(r) });
    m.feed(create(v));
    return { ...m, unnamed: () => reports.flatMap((r) => (r.kind === 'diagnostic' && r.code === 'unnamed-control' ? [r.componentId] : [])) };
  }
  it('is reported once each, and gets no name', () => {
    const { feed, unnamed, container } = start();
    const list = [
      { id: 'b', component: 'Button', child: 'i', action: go }, { id: 'i', component: 'Icon', name: 'play' },
      { id: 's', component: 'Slider', label: '', min: 0, max: 10, value: 3 }, { id: 'c', component: 'CheckBox', label: '', value: false },
    ];
    feed(components(v, [{ id: 'root', component: 'Column', children: ['b', 's', 'c'] }, ...list]));
    wait(1900);
    expect(unnamed()).toEqual([]);
    wait(200);
    expect(unnamed().sort()).toEqual(['b', 'c', 's']);
    expect(container.querySelector('button')!.hasAttribute('aria-label')).toBe(false);
    feed(components(v, list)); wait(5000);
    expect(unnamed()).toHaveLength(3);
  });
  it('is not one named by its text, by the agent\'s label, or by what a labelled icon in it says', () => {
    const { feed, unnamed } = start();
    feed(components(v, [
      { id: 'root', component: 'Column', children: ['b1', 'b2', 'b3', 's', 'c'] },
      { id: 'b1', component: 'Button', child: 't', action: go }, { id: 't', component: 'Text', text: 'Play' },
      { id: 'b2', component: 'Button', child: 'i2', action: go, ...a11y(v, 'Play') }, { id: 'i2', component: 'Icon', name: 'play' },
      { id: 'b3', component: 'Button', child: 'i3', action: go }, { id: 'i3', component: 'Icon', name: 'play', ...a11y(v, 'Play') },
      { id: 's', component: 'Slider', label: '', min: 0, max: 10, value: 3, ...a11y(v, 'Position') }, { id: 'c', component: 'CheckBox', label: 'Done', value: false },
    ]));
    wait(5000);
    expect(unnamed()).toEqual([]);
  });
  it('is not one whose name comes in a later message', async () => {
    const { feed, unnamed } = start();
    feed(components(v, [{ id: 'root', component: 'Column', children: ['b', 'c'] }, { id: 'b', component: 'Button', child: 't', action: go }, { id: 'c', component: 'CheckBox', label: path(v, '/l'), value: false }]));
    wait(1000);
    feed(components(v, [{ id: 't', component: 'Text', text: 'Play' }]), data(v, { l: 'Done' }));
    await act(async () => {});   /* the button's text is read again as it changes */
    wait(5000);
    expect(unnamed()).toEqual([]);
  });
  it('is one whose name goes, from when it went', async () => {
    const { feed, unnamed } = start();
    const icon = (label: string) => ({ id: 'i', component: 'Icon', name: 'play', ...(label ? a11y(v, label) : {}) });
    feed(components(v, [{ id: 'root', component: 'Button', child: 'i', action: go }, icon('Play')]));
    wait(1900);
    feed(components(v, [icon('')])); await act(async () => {});
    wait(1900);
    expect(unnamed()).toEqual([]);
    wait(200);
    expect(unnamed()).toEqual(['root']);
  });
  it('is an icon alone whose drawing has a title of its own, which is hidden with it', () => {
    const reports: A2uiReport[] = [], m = mount({ icons: { play: <svg><title>Play</title></svg> }, onReport: (r) => reports.push(r) });
    m.feed(create(v), components(v, [{ id: 'root', component: 'Button', child: 'i', action: go }, { id: 'i', component: 'Icon', name: 'play' }]));
    wait(2100);
    expect(reports.filter((r) => r.kind === 'diagnostic' && r.code === 'unnamed-control')).toHaveLength(1);
  });
  it('takes the agent\'s label, whatever title the drawing of its icon has', () => {
    const m = mount({ icons: { play: <svg><title>Play</title></svg> }, onReport: () => {} });
    m.feed(create(v), components(v, [{ id: 'root', component: 'Button', child: 'i', action: go, ...a11y(v, 'Start') }, { id: 'i', component: 'Icon', name: 'play' }]));
    expect(m.container.querySelector('button')!.getAttribute('aria-label')).toBe('Start');
  });
  it('is one whose label changes between blanks', () => {
    const { feed, unnamed } = start();
    const slider = (label: string) => components(v, [{ id: 'root', component: 'Slider', label, min: 0, max: 10, value: 3 }]);
    for (const l of ['', ' ', '', ' ']) { feed(slider(l)); wait(700); }
    expect(unnamed()).toEqual(['root']);
  });
  it('is a field with no label and no placeholder, and a choice with no label', () => {
    const { feed, unnamed } = start();
    feed(components(v, [
      { id: 'root', component: 'Column', children: ['f1', 'f2', 'p', 'none', 'd'] },
      { id: 'f1', component: 'TextField', label: '', value: '' }, { id: 'f2', component: 'TextField', label: '', value: path(v, '/x'), ...a11y(v, 'City') },
      { id: 'p', component: 'ChoicePicker', options: [{ label: 'A', value: 'a' }], value: ['a'] }, { id: 'none', component: 'ChoicePicker', options: [], value: [] },
      { id: 'd', component: 'DateTimeInput', value: '', enableDate: true },   /* its button is named by what it shows with no date chosen */
    ]));
    wait(5000);
    expect(unnamed().sort()).toEqual(['f1', 'p']);
  });
});
