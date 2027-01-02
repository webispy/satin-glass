/* A component in each of its states side by side, drawn by the component itself (#940). Disabled, loading and invalid are
   its options; hover, pressed and focus come from its own rules, a copy of which answers an attribute here as well as the
   pointer and the keyboard. Each cell shows a state at rest: what moves (a spring, a drag, the light that
   follows the pointer) is in the live example. Only components for which a comparison helps have one. */
import { useLayoutEffect, useRef, type MouseEvent, type ReactNode } from 'react';
import { Button, Switch, TextField, ThemeProvider } from '@satin-glass/react';
import { Section } from '../shared';
import { L, useT, type Pair } from '../i18n';

type State = 'rest' | 'hover' | 'pressed' | 'focus' | 'on' | 'invalid' | 'disabled' | 'loading';
const NAMES: Record<State, Pair> = {
  rest: { en: 'Rest', ko: '기본' }, hover: { en: 'Hover', ko: '호버' }, pressed: { en: 'Pressed', ko: '눌림' }, focus: { en: 'Focus', ko: '포커스' },
  on: { en: 'On', ko: '켜짐' }, invalid: { en: 'Invalid', ko: '오류' }, disabled: { en: 'Disabled', ko: '비활성' }, loading: { en: 'Loading', ko: '불러오는 중' },
};
type T = (p: Pair) => string;
type Specimen = { states: State[]; rows: { name: Pair; draw: (s: State, t: T) => ReactNode }[] };
const same = (s: string): Pair => ({ en: s, ko: s });
const SPECIMENS: Record<string, Specimen> = {
  Button: {
    states: ['rest', 'hover', 'pressed', 'focus', 'disabled', 'loading'],
    rows: (['filled', 'tinted', 'neutral', 'plain', 'glass'] as const).map((variant) => ({
      name: same(variant), draw: (s, t) => <Button variant={variant} disabled={s === 'disabled'} loading={s === 'loading'}>{t({ en: 'Save', ko: '저장' })}</Button>,
    })),
  },
  /* hover draws nothing on it, and a press moves the knob: the live example has that */
  Switch: {
    states: ['rest', 'focus', 'disabled'],
    rows: [false, true].map((on) => ({
      name: on ? NAMES.on : { en: 'Off', ko: '꺼짐' }, draw: (s, t) => <Switch aria-label={t({ en: 'Notifications', ko: '알림' })} defaultChecked={on} disabled={s === 'disabled'} />,
    })),
  },
  TextField: {
    states: ['rest', 'hover', 'focus', 'invalid', 'disabled'],
    rows: [{ name: { en: 'Empty', ko: '비어 있음' }, value: same('') }, { name: { en: 'Filled', ko: '입력됨' }, value: { en: 'Meeting', ko: '회의' } }].map(({ name, value }) => ({
      name, draw: (s, t) => <TextField aria-label={t({ en: 'Title', ko: '제목' })} placeholder={t({ en: 'Title', ko: '제목' })} defaultValue={t(value)} error={s === 'invalid'} disabled={s === 'disabled'} />,
    })),
  },
};

/** Whether an entry has the section. */
export const hasStates = (name: string) => Object.hasOwn(SPECIMENS, name);

/* the page's rules once more, for what is in the grid alone, with an attribute beside each pseudo-class of the pointer and
   the keyboard. In their order, under their own conditions and of their own weight (an attribute weighs what a
   pseudo-class does, :where nothing), so the same rule wins as outside; the library's own sheets are left as they are.
   Hover is drawn on a touch screen too. Of those that name a library class, only the ones for a class in the grid */
const AS: [RegExp, string][] = [
  [/:hover/g, ':is(:hover, [data-as~="hover"])'], [/:active(?![-\w])/g, ':is(:active, [data-as~="active"])'], [/:focus-visible/g, ':is(:focus-visible, [data-as~="focus"])'],
  [/:focus-within/g, ':is(:focus-within, [data-as~="within"])'], [/:focus(?![-\w])/g, ':is(:focus, [data-as~="focus"])'],
];
/* each selector of a list, its last element held to the grid: before its pseudo-element, where it has one */
function inGrid(list: string) {
  const out: string[] = [];
  let depth = 0, from = 0, pseudo = -1;
  for (let i = 0; i <= list.length; i++) {
    const c = list[i];
    if (c === '(' || c === '[') depth++;
    else if (c === ')' || c === ']') depth--;
    else if (!depth && pseudo < 0 && c === ':' && list[i + 1] === ':') pseudo = i;
    else if (!depth && (c === ',' || c === undefined)) {
      const end = pseudo < 0 ? i : pseudo;
      out.push(`${list.slice(from, end)}:where(.spec__states *)${list.slice(end, i)}`);
      from = i + 1; pseudo = -1;
    }
  }
  return out.join(',');
}
let copy: HTMLStyleElement | undefined;
function answer(grid: HTMLElement) {
  const classes = new Set([...grid.querySelectorAll('[class]')].flatMap((e) => [...e.classList]));
  const walk = (rules: CSSRuleList): string => [...rules].map((r) => {
    if (r instanceof CSSStyleRule) {
      const named = r.selectorText.match(/\.sg-[\w-]+/g);
      if (named && !named.some((c) => classes.has(c.slice(1)))) return '';
      return `${AS.reduce((s, [as, to]) => s.replace(as, to), inGrid(r.selectorText))} { ${r.style.cssText} }`;
    }
    if (!('cssRules' in r) || /^@(page|keyframes|-)/.test(r.cssText)) return '';
    const inner = walk((r as CSSGroupingRule).cssRules);
    return inner.trim() && `${r.cssText.slice(0, r.cssText.indexOf('{')).replace('(hover: hover)', '(min-width: 0px)')} {\n${inner}\n}`;
  }).filter(Boolean).join('\n');
  copy ??= document.createElement('style');
  const sheets = [...document.styleSheets].filter((s) => s.ownerNode !== copy);
  copy.textContent = sheets.map((s) => { try { return walk(s.cssRules); } catch { return ''; /* another origin's: not the library's */ } }).join('\n');
  document.head.append(copy);   /* last, also after a sheet that came since */
}
/* the attribute where the browser would have the state: under the pointer all the way up, the focus on the control */
function pose(cell: HTMLElement, s: State) {
  const all = [...cell.querySelectorAll<HTMLElement>('*')], control = cell.querySelector<HTMLElement>('button, input');
  if (s === 'hover') for (const e of all) e.dataset.as = 'hover';
  if (s === 'pressed') for (const e of all) e.dataset.as = 'hover active';
  if (s === 'focus') for (const e of all) if (e.contains(control)) e.dataset.as = e === control ? 'focus within' : 'within';
}

/* for the eye: the words of it are the sentence above, and the values are in the table it links to */
export function States({ name, onValues }: { name: string; onValues: (e: MouseEvent) => void }) {
  const t = useT(), grid = useRef<HTMLTableElement>(null), { states, rows } = SPECIMENS[name];
  useLayoutEffect(() => { answer(grid.current!); }, [name]);
  useLayoutEffect(() => {
    for (const c of grid.current!.querySelectorAll<HTMLElement>('[data-state]')) pose(c, c.dataset.state as State);
  });
  return (
    <Section id="comparison" title={t({ en: 'States', ko: '상태' })}>
      <p className="api__desc"><L
        en={<>The component in each state. The values that change are in <a className="sg-link" href={`#/${name}/states`} onClick={onValues}>State styles</a>.</>}
        ko={<>각 상태의 컴포넌트 모습입니다. 바뀌는 값은 <a className="sg-link" href={`#/${name}/states`} onClick={onValues}>상태별 스타일</a>에 있습니다.</>}
      /></p>
      <div className="usage__preview specs__example" aria-hidden="true">
        {/* no light from a pointer passing by; the preview's surface behind it, not a theme's own background */}
        <ThemeProvider theme={{ light: false }} style={{ background: 'transparent' }}>
          <table ref={grid} className="spec__states">
            <thead><tr><td />{states.map((s) => <th key={s}>{t(NAMES[s])}</th>)}</tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.name.en}>
                  <th>{t(r.name)}</th>
                  {/* named again in its cell where the columns do not fit (a phone); a picture, not a control */}
                  {states.map((s) => <td key={s}><span className="spec__state">{t(NAMES[s])}</span><div data-state={s} inert>{r.draw(s, t)}</div></td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </ThemeProvider>
      </div>
    </Section>
  );
}
