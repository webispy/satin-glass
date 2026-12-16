import { describe, it, expect } from 'vitest';
import { render, act } from '@testing-library/react';
import { hydrateRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { createRef, useState } from 'react';
import { Card, Container, Grid, GridItem } from '../src';

const style = (el: Element) => (el as HTMLElement).style;

describe('Grid', () => {
  it('with nothing set fits columns automatically and writes no inputs', () => {
    const { container } = render(<Grid><div>a</div></Grid>);
    const g = container.firstElementChild!;
    expect(g.className).toBe('sg-grid');
    expect(g.getAttribute('style')).toBeNull();
  });

  it('writes a minimum column width, gaps through the spacing steps, and align', () => {
    const { container } = render(<Grid minColumnWidth={180} gap={3} rowGap="2rem" align="start" />);
    const s = style(container.firstElementChild!);
    expect(s.getPropertyValue('--sg-grid-min')).toBe('180px');
    expect(s.getPropertyValue('--sg-grid-gap')).toBe('var(--sg-space-3, 12px)');
    expect(s.getPropertyValue('--sg-grid-row-gap')).toBe('2rem');
    expect(s.alignItems).toBe('start');
  });

  it('writes a column count, or one per width, and marks the explicit mode', () => {
    const { container } = render(<><Grid columns={3} /><Grid columns={{ sm: 2, lg: 4 }} /></>);
    const [a, b] = [...container.children];
    expect(a.className).toBe('sg-grid sg-grid--columns');
    expect(style(a).getPropertyValue('--sg-grid-columns')).toBe('3');
    expect(style(b).getPropertyValue('--sg-grid-columns')).toBe('');
    expect(style(b).getPropertyValue('--sg-grid-columns-sm')).toBe('2');
    expect(style(b).getPropertyValue('--sg-grid-columns-md')).toBe('');
    expect(style(b).getPropertyValue('--sg-grid-columns-lg')).toBe('4');
  });

  it('leaves out counts and lengths that are not valid', () => {
    // @ts-expect-error both modes at once: columns wins at runtime
    const { container } = render(<><Grid columns={{ base: 0, sm: 2.5, md: Number.NaN, lg: 1001 }} minColumnWidth={200} /><Grid minColumnWidth={-5} gap={Number.MAX_VALUE} rowGap="  " />
      {/* @ts-expect-error values a JavaScript caller could pass */}
      <Grid minColumnWidth={true} gap={{}} /></>);
    const [a, b, c] = [...container.children];
    expect(c.getAttribute('style')).toBeNull();
    expect(a.className).toBe('sg-grid sg-grid--columns');
    expect(a.getAttribute('style')).toBeNull();
    expect(b.getAttribute('style')).toBeNull();
  });

  it('renders the element it is given, with its attributes and ref, the app\'s style last', () => {
    const ref = createRef<HTMLUListElement>();
    const { container } = render(
      <Grid as="ul" role="list" ref={ref} className="cards" columns={2} style={{ ['--sg-grid-columns' as string]: '5' }} data-x="1">
        <GridItem as="li" value={3}>one</GridItem>
      </Grid>,
    );
    const ul = container.querySelector('ul')!;
    expect(ref.current).toBe(ul);
    expect(ul.className).toBe('sg-grid sg-grid--columns cards');
    expect(ul.getAttribute('role')).toBe('list');
    expect(ul.dataset.x).toBe('1');
    expect(style(ul).getPropertyValue('--sg-grid-columns')).toBe('5');
    expect(ul.querySelector('li')!.getAttribute('value')).toBe('3');
  });

  it('is the same on the server', () => {
    const el = <Grid columns={{ base: 1, md: 3 }} gap={2}><GridItem span={{ base: 'full', md: 2 }}>a</GridItem></Grid>;
    const { container } = render(el);
    /* the same attributes, whatever spacing each writer puts in a style */
    const norm = (html: string) => html.replace(/style="([^"]*)"/g, (_, css: string) => `style="${css.replace(/\s*([:;])\s*/g, '$1').replace(/;$/, '')}"`);
    expect(norm(renderToString(el))).toBe(norm(container.innerHTML));
  });
});

describe('GridItem', () => {
  it('writes its span per width, a full row as a span larger than any count', () => {
    const { container } = render(<><GridItem span={2} /><GridItem span={{ base: 'full', md: 2 }} /><GridItem span="full" /><GridItem span={0} /></>);
    const [a, b, c, d] = [...container.children];
    expect(style(a).getPropertyValue('--sg-grid-span')).toBe('2');
    expect(style(b).getPropertyValue('--sg-grid-span')).toBe('9999');
    expect(style(b).getPropertyValue('--sg-grid-span-md')).toBe('2');
    expect(c.className).toBe('sg-grid-item sg-grid-item--full');
    expect(c.getAttribute('style')).toBeNull();
    expect(d.getAttribute('style')).toBeNull();
  });

  it('can be the card itself', () => {
    const { container } = render(<GridItem as={Card} span={2}>a</GridItem>);
    expect(container.firstElementChild!.className).toMatch(/^sg-card.* sg-grid-item$/);
  });
});

describe('Container', () => {
  it('with nothing set is a measured, centred column with no inputs', () => {
    const { container } = render(<Container>a</Container>);
    const c = container.firstElementChild!;
    expect(c.className).toBe('sg-container');
    expect(c.getAttribute('style')).toBeNull();
  });

  it('writes its max width and padding; safe area and plain are classes', () => {
    const { container } = render(<><Container maxWidth="sm" padding={0} safeArea /><Container maxWidth={720} queryContainer={false} as="main" /><Container maxWidth="full" /><Container maxWidth="60rem" padding="5%" /><Container maxWidth={0} /><Container maxWidth="constructor" padding=" " /></>);
    const [a, b, c, d, e, f] = [...container.children];
    expect(style(f).getPropertyValue('--sg-container-max')).toBe('constructor');
    expect(style(f).getPropertyValue('--sg-container-pad')).toBe('');
    expect(style(a).getPropertyValue('--sg-container-max')).toBe('640px');
    expect(style(a).getPropertyValue('--sg-container-pad')).toBe('var(--sg-space-0, 0px)');
    expect(a.className).toBe('sg-container sg-container--safe');
    expect(b.tagName).toBe('MAIN');
    expect(b.className).toBe('sg-container sg-container--plain');
    expect(style(b).getPropertyValue('--sg-container-max')).toBe('720px');
    expect(style(c).getPropertyValue('--sg-container-max')).toBe('none');
    expect(style(d).getPropertyValue('--sg-container-max')).toBe('60rem');
    expect(style(d).getPropertyValue('--sg-container-pad')).toBe('5%');
    expect(e.getAttribute('style')).toBeNull();
  });
});

describe('server rendering', () => {
  it('hydrates without a mismatch, keeps the server\'s elements, and drops inputs that go', async () => {
    let set: (v: boolean) => void = () => {};
    function Page() {
      const [wide, setWide] = useState(true);
      set = setWide;
      return (
        <Container>
          <Grid>{'a'}</Grid>
          <Grid columns={wide ? { base: 1, sm: 2, lg: 4 } : 3}><GridItem span={wide ? { base: 'full', lg: 2 } : 'full'}>b</GridItem></Grid>
        </Container>
      );
    }
    const host = document.createElement('div');
    host.innerHTML = renderToString(<Page />);
    document.body.append(host);
    const before = [...host.querySelectorAll('*')];
    const errors: unknown[] = [];
    let root: ReturnType<typeof hydrateRoot> | undefined;
    await act(async () => { root = hydrateRoot(host, <Page />, { onRecoverableError: (e) => errors.push(e) }); });
    expect(errors).toEqual([]);
    expect([...host.querySelectorAll('*')]).toEqual(before);
    await act(async () => { set(false); });
    const [grid, item] = [host.querySelectorAll('.sg-grid')[1] as HTMLElement, host.querySelector('.sg-grid-item') as HTMLElement];
    expect([grid.style.getPropertyValue('--sg-grid-columns'), grid.style.getPropertyValue('--sg-grid-columns-lg')]).toEqual(['3', '']);
    expect([item.className, item.style.cssText]).toEqual(['sg-grid-item sg-grid-item--full', '']);
    await act(async () => { root?.unmount(); });
    host.remove();
  });
});
