/* A slot that takes a node shows a 0 as content, in its own styled part (#600): a count or a value of 0 is data, not
   "nothing". null, undefined, booleans and '' leave the slot out, as React draws nothing for them. */
import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import { Accordion, ListSection, List, ListItem, Meter, Stat, Timeline, TimelineItem, Citation } from '../src';
import { shownSlot } from '../src/badge-slot';

describe('shownSlot', () => {
  it('counts 0 and text as content; null, undefined, booleans and the empty string as nothing', () => {
    expect([0, 'a', <b key="b" />, Number.NaN].map(shownSlot)).toEqual([true, true, true, true]);
    expect([null, undefined, true, false, ''].map(shownSlot)).toEqual([false, false, false, false, false]);
  });
});

describe('a 0 in a slot', () => {
  it('Accordion: a meta of 0 sits in its span, not as bare text in the button', () => {
    const { container } = render(<Accordion items={[{ value: 'a', title: 'Errors', meta: 0, content: 'x' }, { value: 'b', title: 'Warnings', meta: '', content: 'y' }]} />);
    const [a, b] = Array.from(container.querySelectorAll('.sg-accordion__trigger'));
    expect(a.querySelector('.sg-accordion__meta')?.textContent).toBe('0');
    expect(Array.from(a.childNodes).some((n) => n.nodeType === Node.TEXT_NODE)).toBe(false);
    expect(b.querySelector('.sg-accordion__meta')).toBeNull();
  });

  it('ListItem: a trailing 0 is shown in the trailing part', () => {
    const { container } = render(<List><ListItem title="Unread" trailing={0} /></List>);
    expect(container.querySelector('.sg-list-item__trailing')?.textContent).toBe('0');
  });

  it('ListItem: a subtitle and a leading 0 sit in their parts, and the row says it has a leading part', () => {
    const { container } = render(<List><ListItem title="Queue" subtitle={0} leading={0} /><ListItem title="Link" leading={0} href="#" /></List>);
    const [plain, link] = Array.from(container.querySelectorAll('li'));
    expect(plain.querySelector('.sg-list-item__subtitle')?.textContent).toBe('0');
    expect(plain.querySelector('.sg-list-item__leading')?.textContent).toBe('0');
    expect(Array.from(plain.querySelector('.sg-list-item__text')!.childNodes).some((n) => n.nodeType === Node.TEXT_NODE)).toBe(false);
    expect(plain.hasAttribute('data-has-leading')).toBe(true);
    expect([link.hasAttribute('data-has-leading'), link.querySelector('a')!.hasAttribute('data-has-leading')]).toEqual([true, true]);
  });

  it('ListItem: empty slots are left out as before', () => {
    const { container } = render(<List><ListItem title="Plain" trailing="" subtitle={false} leading={null} /></List>);
    const li = container.querySelector('li')!;
    expect([li.querySelector('.sg-list-item__trailing'), li.querySelector('.sg-list-item__subtitle'), li.querySelector('.sg-list-item__leading')]).toEqual([null, null, null]);
    expect(li.hasAttribute('data-has-leading')).toBe(false);
  });

  it('ListSection: a footer of 0 is in its paragraph', () => {
    const { container } = render(<ListSection header="Devices" footer={0}><List><ListItem title="a" /></List></ListSection>);
    const section = container.querySelector('section')!;
    expect(section.querySelector('.sg-list-section__footer')?.textContent).toBe('0');
    expect(Array.from(section.childNodes).some((n) => n.nodeType === Node.TEXT_NODE)).toBe(false);
  });

  it('Meter: a status of 0 is in its line and describes the meter', () => {
    const { container } = render(<Meter label="Queued" value={0} status={0} />);
    const status = container.querySelector('.sg-meter__status');
    expect(status?.textContent).toBe('0');
    expect(container.querySelector('[role="meter"]')!.getAttribute('aria-describedby')).toBe(status!.id);
  });

  it('Stat: a hint of 0 is in its span, in the foot, loading or not', () => {
    const { container, rerender } = render(<Stat label="Incidents" value={3} hint={0} />);
    const card = () => container.querySelector('.sg-stat')!;
    expect(card().querySelector('.sg-stat__foot > .sg-stat__hint')?.textContent).toBe('0');
    expect(Array.from(card().childNodes).some((n) => n.nodeType === Node.TEXT_NODE)).toBe(false);
    rerender(<Stat label="Incidents" value={3} hint={0} loading />);
    expect(card().querySelector('.sg-stat__foot--loading > .sg-stat__hint')?.textContent).toBe('0');
    expect(Array.from(card().childNodes).some((n) => n.nodeType === Node.TEXT_NODE)).toBe(false);
    rerender(<Stat label="Incidents" value={3} hint="" />);
    expect(card().querySelector('.sg-stat__foot')).toBeNull();
  });

  it('TimelineItem: a time of 0 is in its span', () => {
    const { container } = render(<Timeline><TimelineItem title="Started" time={0} /></Timeline>);
    const head = container.querySelector('.sg-timeline__head')!;
    expect(head.querySelector('.sg-timeline__time')?.textContent).toBe('0');
    expect(Array.from(head.childNodes).some((n) => n.nodeType === Node.TEXT_NODE)).toBe(false);
  });

  it('Citation: a date of 0 is in its span in the card', () => {
    const { baseElement } = render(<Citation index={1} source={{ title: 'Notes', date: 0 }} defaultOpen />);
    const site = baseElement.querySelector('.sg-source-card__site');
    expect(site?.querySelector('.sg-source-card__date')?.textContent).toBe('0');
  });
});
