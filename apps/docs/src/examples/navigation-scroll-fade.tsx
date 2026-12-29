import { List, ListItem, ScrollFade } from '@satin-glass/react';

const places = ['Hangang Park', 'Seoul Forest', 'Naksan Park', 'Haneul Park', 'Seokchon Lake', 'Olympic Park', 'Yeouido Park'];

export default function Example() {
  return (
    /* a box that scrolls takes the focus and has a name, so the keyboard can reach and scroll it. The fades take the
       page's background colour, so the box has it too. They are its direct children: the first for the top edge, the
       last for the bottom; each is 28 px tall, and the list's padding keeps its ends clear of them */
    <div tabIndex={0} role="region" aria-label="Places" style={{ height: 240, overflow: 'auto', background: 'var(--sg-bg)' }}>
      <ScrollFade edge="top" />
      <div style={{ padding: '28px 16px' }}>
        <List>{places.map((p) => <ListItem key={p} title={p} />)}</List>
      </div>
      <ScrollFade edge="bottom" />
    </div>
  );
}
