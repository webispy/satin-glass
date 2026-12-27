/* Text, Row, Column, List, Card, Divider, Tabs and Modal of the A2UI basic catalog, drawn with Satin controls. */
import { createContext, Fragment, useContext, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from 'react';
import { Button, Card, CardBody, Dialog, Divider, Stack, Tabs, Text } from '@satin-glass/react';
import { agentA11y, AgentLangContext, atStart, CardDepthContext, CONTENT, langAt, EdgeContext, FlowContext, grow, InButtonContext, InTriggerContext, MEDIA_TEXT_MIN, PANEL_MIN, RowContext, SideRoomContext, TriggerStartContext, useEnv, useHostSink, useSaid, useSlot, type Child, type Edge, type Rendered } from './shared';

/* ---- Text: the catalog's basic Markdown — headings, bold, italics, inline code, lists and paragraphs. No HTML, and
   links and images are their text only, as the catalog allows. v0.9.1 names headings with `variant` h1–h5. */
const HEADING = ['body', 'title-1', 'title-2', 'title-3', 'headline', 'headline', 'headline'] as const;
/* a number with group separators ("$850,000,000,000.00", "-0.5%") is one word: browsers may break after its commas */
const NUMBER = /[-+−]?[$€£¥₩]?\d{1,3}(?:[,.\u00a0\u202f]\d{3})+(?:[.,]\d+)?%?/g;
function numbers(s: string, key: string): ReactNode[] {
  const out: ReactNode[] = [];
  let last = 0, m: RegExpExecArray | null, k = 0;
  NUMBER.lastIndex = 0;
  while ((m = NUMBER.exec(s))) {
    if (m.index > last) out.push(s.slice(last, m.index));
    out.push(<span key={`${key}-${k++}`} style={{ whiteSpace: 'nowrap' }}>{m[0]}</span>);
    last = NUMBER.lastIndex;
  }
  if (!out.length) return [s];
  if (last < s.length) out.push(s.slice(last));
  return out;
}
/* a token too long for a word (#100): more than 20 Unicode code points in a row (decided from the text alone, so the
   server and the browser split alike) with no whitespace and no Chinese, Japanese or Korean character or punctuation
   among them — a URL, an email address, an ID, a path. CJK characters break between themselves: their prose is left to
   the browser, while a long ID inside it is still found. Such a token may also break anywhere, as a last resort
   (overflow-wrap: anywhere takes the token out of the Text's min-content width, which break-word does not, leaving
   ordinary words as the floor — or one character if there are none), so beside an icon or an avatar it wraps inside
   the card instead of running out of it, while a short label beside a long sentence keeps its words whole. Grouped
   numbers are found first and stay whole, even inside a longer token. Skipped in a table's cells (KeepWords) and
   inside a button (InButtonContext). */
const TOKEN = /[^\s\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\u3000-\u303f]{21,}/gu;
function tokens(s: string, key: string, keep: boolean): ReactNode[] {
  if (keep) return numbers(s, key);
  /* the text between grouped numbers (each number is one piece, kept whole by numbers()) */
  const out: ReactNode[] = [];
  let k = 0;
  for (const piece of numbers(s, key)) {
    if (typeof piece !== 'string') { out.push(piece); continue; }
    let last = 0, m: RegExpExecArray | null;
    TOKEN.lastIndex = 0;
    while ((m = TOKEN.exec(piece))) {
      if (m.index > last) out.push(piece.slice(last, m.index));
      out.push(<span key={`${key}-t${k++}`} style={{ overflowWrap: 'anywhere' }}>{m[0]}</span>);
      last = TOKEN.lastIndex;
    }
    out.push(last ? piece.slice(last) : piece);
  }
  return out.filter((n) => n !== '');
}
/* keep: a table's cell or a button's label, whose words stay whole */
function inline(s: string, keep = false): ReactNode[] {
  const raw: ReactNode[] = [];
  const text = (t: string) => tokens(t, `n${raw.length}`, keep);
  const out = { push: (n: ReactNode) => { if (typeof n === 'string') for (const t of text(n)) raw.push(t); else raw.push(n); } };   /* (one by one: a long paragraph has more pieces than a call takes arguments) */
  /* ![alt](url) and [text](url) keep their text; **bold**, *italic* / _italic_, `code`. Emphasis keeps to one line, and
     its delimiters touch the words they enclose, as CommonMark's flanking rules have it: `2 * 3 * 4` stays as it is. A
     single asterisk next to another is not one (a glob, `**` then `/*.ts`, keeps its stars), and an underscore marks
     emphasis only at a word's edge, so `user_id`, `_user_id_` and `file_name_v2.txt` keep theirs. A link keeps to one
     line, its text holds no bracket and its URL one level of parentheses, so text full of unmatched brackets is read
     in one pass */
  const re = /!?\[([^[\]\n]*)\]\((?:[^()\n]|\([^()\n]*\))*\)|\*\*(?!\s)([^*\n]+)(?<!\s)\*\*|(?<!\*)\*(?![\s*])([^*\n]+)(?<!\s)\*(?!\*)|(?<![\p{L}\p{M}\p{N}_])_(?![\s_])([^_\n]+)(?<!\s)_(?![\p{L}\p{M}\p{N}_])|`([^`]+)`/gu;
  let last = 0, m: RegExpExecArray | null, k = 0;
  while ((m = re.exec(s))) {
    if (m.index > last) out.push(s.slice(last, m.index));
    if (m[1] !== undefined) out.push(m[1]);
    else if (m[2] !== undefined) out.push(<strong key={k++}>{text(m[2])}</strong>);
    else if (m[3] !== undefined || m[4] !== undefined) out.push(<em key={k++}>{text(m[3] ?? m[4])}</em>);
    else if (m[5] !== undefined) out.push(<code key={k++} style={{ fontFamily: 'var(--sg-font-mono)', fontSize: '0.92em' }}>{text(m[5])}</code>);
    last = re.lastIndex;
  }
  if (last < s.length) out.push(s.slice(last));
  return raw;
}
type Block = { kind: 'h'; level: number; text: string } | { kind: 'p'; text: string } | { kind: 'ul'; items: string[] } | { kind: 'ol'; start: number; items: string[] };
const OL = /^\s*(\d{1,9})[.)]\s+/;
/* a numbered list keeps its first number. Lines that start with numbers are a list when there are two or more and the
   numbers count up from the first (or are all 1, Markdown's lazy numbering), so the list shows the numbers as written.
   One line alone stays text: a date ("2025. 12. 17."), a year ("2024. A good year.") or a step an agent gives as a
   Text of its own ("2. Ship", beside "1. Pack" in a Column) reads as written, the steps in line with one another */
function numbered(lines: string[]): Block | null {
  if (lines.length < 2) return null;
  const n: number[] = [];
  for (const l of lines) { const m = OL.exec(l); if (!m) return null; n.push(Number(m[1])); }
  if (!n.every((x, i) => x === n[0] + i) && !n.every((x) => x === 1)) return null;
  return { kind: 'ol', start: n[0], items: lines.map((l) => l.replace(OL, '')) };
}
/* a heading line: #s, white space, then the rest of the line. The white space is taken whole (nothing after it starts
   with more), so a line that is no heading after all — one with a line separator in its text (U+2028, U+2029: white
   space that "." does not match) — is given up in one pass, not once for every split of the spaces before it */
const HEADING_LINE = /^(#{1,6})\s+(?!\s)(.*)$/;
function blocks(md: string): Block[] {
  const out: Block[] = [];
  for (const chunk of md.replace(/\r\n?/g, '\n').split(/\n{2,}/)) {
    const lines = chunk.split('\n').filter((l) => l.trim());
    if (!lines.length) continue;
    const h = HEADING_LINE.exec(lines[0]);
    if (h && lines.length === 1) { out.push({ kind: 'h', level: h[1].length, text: h[2] }); continue; }
    if (lines.every((l) => /^\s*[-*+]\s+/.test(l))) { out.push({ kind: 'ul', items: lines.map((l) => l.replace(/^\s*[-*+]\s+/, '')) }); continue; }
    const ol = numbered(lines);
    if (ol) { out.push(ol); continue; }
    if (h) { out.push({ kind: 'h', level: h[1].length, text: h[2] }); lines.shift(); }
    out.push({ kind: 'p', text: lines.join('\n') });
  }
  return out;
}
/* a Text as parsed: one run of inline nodes (a heading by its variant, a paragraph, a label), or its blocks */
type Parsed = { one: ReactNode[]; many?: undefined } | { one?: undefined; many: ({ kind: 'h'; level: number; nodes: ReactNode[] } | { kind: 'p'; nodes: ReactNode[] } | { kind: 'ul'; items: ReactNode[][] } | { kind: 'ol'; start: number; items: ReactNode[][] })[] };
function parse(raw: string, heading: boolean, keep: boolean): Parsed {
  if (heading) return { one: inline(raw, keep) };
  const list = blocks(raw);
  if (list.length <= 1 && (!list[0] || list[0].kind === 'p')) return { one: inline(list[0]?.kind === 'p' ? list[0].text : raw, keep) };
  return { many: list.map((b) => (b.kind === 'h' ? { kind: b.kind, level: b.level, nodes: inline(b.text, keep) } : b.kind === 'p' ? { kind: b.kind, nodes: inline(b.text, keep) }
    : b.kind === 'ul' ? { kind: b.kind, items: b.items.map((it) => inline(it, keep)) } : { kind: b.kind, start: b.start, items: b.items.map((it) => inline(it, keep)) })) };
}
export function A2uiText(r: Rendered<{ text?: unknown; variant?: string }>) {
  const { props } = r;
  const inButton = useContext(InButtonContext);
  /* a table's cell (measured at its narrowest width without breaking a word) and a button's label keep words whole */
  const keep = useContext(KeepWords) || inButton;
  const slot = useSlot(r);
  const raw = useSaid(r)('text', props.text) ?? '';
  const caption = props.variant === 'caption';
  const vh = /^h([1-5])$/.exec(props.variant ?? '');
  /* parsed once for a text, not each time it is drawn again (a weight, a sibling, a context changes): an agent's
     text can be long, and is parsed again only when it changes (as a streamed one does each time it grows) or when
     how it is read does (as a heading, with its words kept whole) */
  const parsed = useMemo(() => parse(raw, !!vh, keep), [raw, !!vh, keep]);   // eslint-disable-line react-hooks/exhaustive-deps
  /* a word longer than its line breaks, others do not: in a Row, text gives way to its siblings down to its longest
     word, wrapping between words (a table's cells keep theirs whole: see TableContext) */
  const style: CSSProperties = {
    ...grow(props.weight), overflowWrap: 'break-word',
    /* a cell of a Row (the agent's weights keep its columns in line from row to row): figures of one width, so
       amounts line up digit by digit */
    ...(slot.inRow && props.weight ? { fontVariantNumeric: 'tabular-nums' } : {}),
  };
  if (vh) {
    const level = Number(vh[1]);
    return <Text variant={HEADING[level]} as={`h${Math.min(level + 1, 6)}` as 'h2'} style={style}>{parsed.one}</Text>;
  }
  /* a plain label in a button: no paragraph and no text style of its own, so it takes the button's type and colour.
     Its line breaks and wrapping stay as the paragraph had them (the button keeps its own label on one line) */
  if (inButton && !caption && parsed.one) return <span style={{ ...style, whiteSpace: 'pre-line' }}>{parsed.one}</span>;
  const para = (nodes: ReactNode[], key?: number) => (
    <Text key={key} variant={caption ? 'footnote' : 'body'} tone={caption ? 'secondary' : 'neutral'} style={{ whiteSpace: 'pre-line', ...(key === undefined ? style : {}) }}>{nodes}</Text>
  );
  if (parsed.one) return para(parsed.one);
  return (
    <Stack gap={2} style={style}>
      {parsed.many.map((b, i) => b.kind === 'h'
        ? <Text key={i} variant={HEADING[b.level] ?? 'headline'} as={`h${Math.min(b.level + 1, 6)}` as 'h2'}>{b.nodes}</Text>
        : b.kind === 'p' ? para(b.nodes, i)
          : <Text key={i} as={b.kind} {...(b.kind === 'ol' && b.start !== 1 ? { start: b.start } : {})} variant={caption ? 'footnote' : 'body'} style={{ margin: 0, paddingInlineStart: '1.4em' }}>{b.items.map((it, j) => <li key={j}>{it}</li>)}</Text>)}
    </Stack>
  );
}

/* ---- Row, Column: Stack with the spacing scale's 8 and 12 px */
const JUSTIFY: Record<string, CSSProperties['justifyContent']> = {
  start: 'flex-start', center: 'center', end: 'flex-end', spaceBetween: 'space-between', spaceAround: 'space-around', spaceEvenly: 'space-evenly', stretch: 'stretch',
};
const ALIGN: Record<string, CSSProperties['alignItems']> = { start: 'flex-start', center: 'center', end: 'flex-end', stretch: 'stretch' };
export const a2uiFlow = (direction: 'row' | 'column') => function A2uiFlow({ props, buildChild, context }: Rendered<{ children?: Child[]; justify?: string; align?: string }>) {
  /* a stretched, unweighted Column that is a Card's child: its first and last children sit at the card's edges */
  const edge = useContext(EdgeContext);
  const atEdge = direction === 'column' && edge?.id === context.componentModel.id && edge.edge === 'all' && (props.align ?? 'stretch') === 'stretch' && !props.weight;
  const list = props.children ?? [];
  /* the children's IDs as the agent wrote them, in the same order (a template is not a list of IDs: no edges) */
  const raw = context.componentModel.properties.children;
  const ids = Array.isArray(raw) && raw.length === list.length ? raw.map(String) : null;
  const edgeOf = (i: number): Edge | null => (i === 0 && i === list.length - 1 ? 'all' : i === 0 ? 'top' : i === list.length - 1 ? 'bottom' : null);
  /* the children's IDs as the agent wrote them (the binder hands its own node IDs), a template's instances by the
     template's component ID, for the slots below */
  const members = ids ?? (raw && typeof raw === 'object' && 'componentId' in raw ? [String((raw as { componentId: unknown }).componentId)] : []);
  const slot = useSlot({ props, buildChild, context } as Rendered<unknown>);
  /* a weighted Column that is a Row's own child is a panel: it keeps a minimum width, so a narrow Row stacks it */
  const panel = direction === 'column' && !!props.weight && props.weight > 0 && slot.inRow;
  const align = props.align ?? 'stretch';   /* the catalog's default, for both */
  /* a Row stays on one line, its text giving way, as the catalog draws it; it wraps only to stack its panels (which
     keep their minimum) or to move whole buttons of an action row to another line */
  /* a template's instances count one by one (six Buttons from one template are a Row of Buttons) */
  const given = useChildKinds(context, members);
  /* asked by each child whether it is one of them */
  const memberKey = JSON.stringify(members), memberIds = useMemo(() => new Set(members), [memberKey]);   // eslint-disable-line react-hooks/exhaustive-deps
  const kinds = ids || !given.length ? given : list.map(() => given[0]);
  /* a feature image beside other content: the content goes below it when there is no room beside it */
  /* (a missing variant is the catalog's default, mediumFeature; an unweighted Column beside it is its text) */
  const media = direction === 'row' && kinds.some((k) => k.type === 'Image' && k.feature) && kinds.some((k) => k.type === 'Column' && !k.weight);
  /* a Row with no `align` and no panels lines its children up by their first baselines: a caption beside a button's
     label, a small price beside a large one. The catalog's stretch would put them at the top; with panels (or a
     Column or Card beside them) it stays, so the boxes keep one height */
  const rowAlign = direction === 'row' && props.align === undefined && !kinds.some((k) => k.type === 'Column' || k.type === 'Card' || k.type === 'List') ? 'baseline' : undefined;
  /* a Column of texts only (a name and its caption) reads as one block: a tight gap */
  const textOnly = direction === 'column' && kinds.length >= 2 && kinds.every((k) => k.type === 'Text');
  const wrap = direction === 'row' && (media || kinds.some((k) => (k.type === 'Column' || k.type === 'Card') && k.weight > 0) || (kinds.length >= 2 && kinds.every((k) => k.type === 'Button')));
  /* a Row that spreads its children takes its Column's width whatever its alignment (a nested Column keeps its own
     width, so a centred block of rows stays centred) */
  const spread = direction === 'row' && ['spaceBetween', 'spaceAround', 'spaceEvenly'].includes(props.justify ?? '');
  const style: CSSProperties = {
    ...grow(props.weight), ...(panel ? { minWidth: PANEL_MIN } : {}),
    ...(slot.inColumn && spread ? { alignSelf: 'stretch' } : {}),
    /* the text beside a feature image takes the rest of the line, and goes below the image under 9rem: a large picture
       sends it below on a phone, a thumbnail keeps it beside (#98 review: 15rem sent a 50 px cover's title below) */
    ...(slot.mediaRow && !props.weight && direction === 'column' ? { flex: `1 1 ${MEDIA_TEXT_MIN}`, minWidth: 0 } : {}),
    /* unweighted in a Row, it may give way below its content, its text wrapping inside it rather than running over
       its neighbours when the Row is too narrow for all of them */
    ...(slot.inRow && !props.weight ? { minWidth: 0 } : {}),
    /* spread in a centred (or start or end) Column: around or evenly, each item has a slot of up to 6rem, so a few
       numbers do not drift to the card's edges; between, the ends meet the Column's (a track's) ends */
    ...(slot.inColumn && (props.justify === 'spaceAround' || props.justify === 'spaceEvenly') && slot.align !== 'stretch'
      ? { width: `min(100%, ${Math.max(1, list.length) * 6}rem)`, alignSelf: undefined } : {}),
  };
  /* a table: a Row of two or more weighted cells (and no panels) is one row of it. It works out the width at which
     each cell gets its share by weight without breaking its longest word or number, and the nearest Column gives
     every such row the largest of these, scrolling sideways when that is wider than itself: columns stay in line
     from row to row and with a header row, and an amount is never split */
  const gridRow = direction === 'row' && !wrap && kinds.filter((k) => k.weight > 0).length >= 2;
  const table = useContext(TableContext);
  const box = useRef<HTMLDivElement>(null);
  useTableRow(gridRow ? table : null, box);
  const [need, setNeed] = useState(0);
  const host = useTableHost(direction === 'column', setNeed);
  if (gridRow) Object.assign(style, { minWidth: 'var(--a2ui-table-min, 0px)' });
  /* a Column holding table rows gives them its shared minimum and scrolls when it is narrower. Only while it is (more
     of the table waits beyond an edge) is it a named region in the Tab order that takes the arrow keys */
  const scrolls = direction === 'column' && need > 0;
  const [overflows, setOverflows] = useState(false);
  /* the edges where more of the table waits fade out (24 px), as Satin's strips of tabs do. Written straight to the
     table's own style as it scrolls: a render (and the rows' measuring) mid-scroll would stop a trackpad's momentum.
     Whether it overflows at all changes only with a size, never with the scroll, so that render does not come
     mid-scroll */
  useLayoutEffect(() => {
    const el = box.current;
    if (!scrolls || !el) { setOverflows(false); return; }
    let s = '', e = '', o: boolean | null = null;
    const update = () => {
      const rtl = getComputedStyle(el).direction === 'rtl', max = el.scrollWidth - el.clientWidth, at = Math.abs(el.scrollLeft);
      const before = at > 1, after = at < max - 1;
      const ns = (rtl ? after : before) ? '24px' : '0px', ne = (rtl ? before : after) ? '24px' : '0px';
      if (ns !== s) { s = ns; el.style.setProperty('--a2ui-fade-s', ns); }
      if (ne !== e) { e = ne; el.style.setProperty('--a2ui-fade-e', ne); }
      if (max > 1 !== o) { o = max > 1; setOverflows(o); }
    };
    update();
    el.addEventListener('scroll', update, { passive: true });
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(update);
    ro?.observe(el);
    return () => { el.removeEventListener('scroll', update); ro?.disconnect(); };
  }, [scrolls, need]);
  const env = useEnv();
  if (scrolls) {
    const mask = 'linear-gradient(to right, transparent, #000 var(--a2ui-fade-s, 0px), #000 calc(100% - var(--a2ui-fade-e, 0px)), transparent)';
    /* its focus ring inside its box: the mask hides anything painted outside it. A flick past its end stops there
       (as Satin's DataTable): it does not carry on into the sheet or page around it */
    Object.assign(style, { '--a2ui-table-min': `${need}px`, overflowX: 'auto', overflowY: 'hidden', overscrollBehaviorX: 'contain', maskImage: mask, WebkitMaskImage: mask, outlineOffset: -2 });
  }
  const stack = (
    <Stack ref={box} direction={direction} gap={direction === 'row' ? 2 : textOnly ? 1 : 3} justify={JUSTIFY[props.justify ?? 'start']} data-a2ui-panel={panel ? '' : undefined}
      data-a2ui-table={scrolls ? '' : undefined} align={rowAlign ?? ALIGN[align]} wrap={wrap} style={style}
      /* a table that scrolls takes the keyboard and says what it is: ← and → move it 40 px, Home and End to its ends
         (WebKit does not scroll a focused box with the arrow keys itself); only when the table itself has the focus */
      {...(scrolls && overflows ? { tabIndex: 0, role: 'region', 'aria-label': env.words.scrollTable, onKeyDown: scrollKeys } : {})}>
      {/* every child in the same keyed wrapper whether or not the Column is at a card's edge: a change of `align` or
          `weight` moves the edge, and must not remount the children (their focus and own state) */}
      {list.map((c, i) => {
        const e = atEdge && ids && typeof c === 'string' ? edgeOf(i) : null;   /* a templated child is one of many: no edge */
        const key = typeof c === 'string' ? c : `${c.id}@${c.basePath}`;
        return <EdgeContext.Provider key={key} value={e && ids ? { id: ids[i], edge: e } : null}>{typeof c === 'string' ? buildChild(c) : buildChild(c.id, c.basePath)}</EdgeContext.Provider>;
      })}
    </Stack>
  );
  const room = useContext(SideRoomContext);
  const inner = (
    <FlowContext.Provider value={{ direction, ids: memberIds, align, aligned: props.align !== undefined, media }}>
      <SideRoomContext.Provider value={room && direction === 'column' && !scrolls}>{stack}</SideRoomContext.Provider>
    </FlowContext.Provider>
  );
  /* a table's row (one that reports to its Column): its cells keep their words whole, long ones too (#100) */
  const inherited = useContext(KeepWords);
  /* always there, its value changing: a Row that becomes a table's row (a second weight arrives) does not remount
     its children */
  const kept = <KeepWords.Provider value={inherited || Boolean(gridRow && table)}>{inner}</KeepWords.Provider>;
  const flow = host ? <TableContext.Provider value={host}>{kept}</TableContext.Provider> : kept;
  return direction === 'row' ? <RowContext.Provider value={memberIds}>{flow}</RowContext.Provider> : flow;
};

/* the keys of a box that scrolls sideways (a table, a horizontal List) while it has the focus itself: ← and → move it
   40 px, Home and End to its ends, in either writing direction (WebKit does not scroll a focused box with the arrow
   keys itself). A key pressed in something inside it is that thing's */
function scrollKeys(ev: ReactKeyboardEvent<HTMLElement>) {
  const el = ev.currentTarget;
  if (ev.target !== el || ev.altKey || ev.ctrlKey || ev.metaKey) return;
  const rtl = getComputedStyle(el).direction === 'rtl', max = el.scrollWidth - el.clientWidth;
  const to = ev.key === 'ArrowRight' ? el.scrollLeft + 40 : ev.key === 'ArrowLeft' ? el.scrollLeft - 40
    : ev.key === 'Home' ? 0 : ev.key === 'End' ? (rtl ? -max : max) : null;
  if (to === null) return;
  ev.preventDefault();
  el.scrollLeft = to;
}

/* the component types and weights of a flow's children, read from the surface's model, and read again when a child
   arrives, changes or goes (they stream in after their parent) */
function useChildKinds(context: Rendered<unknown>['context'], ids: string[]) {
  const [, bump] = useState(0);
  const key = ids.join('\u0000');
  useEffect(() => {
    const model = context.surfaceComponents;
    if (!model) return;
    const mine = new Set(ids);
    /* each child's updates, followed from when it exists: also a child that arrives (or comes back) later */
    const follow = new Map<string, { unsubscribe(): void }>();
    const watch = (id: string) => {
      follow.get(id)?.unsubscribe();
      const sub = model.get(id)?.onUpdated?.subscribe(() => bump((n) => n + 1));
      if (sub) follow.set(id, sub); else follow.delete(id);
    };
    ids.forEach(watch);
    const subs = [
      model.onCreated?.subscribe((c) => { if (mine.has(c.id)) { watch(c.id); bump((n) => n + 1); } }),
      model.onDeleted?.subscribe((id) => { if (mine.has(id)) { follow.get(id)?.unsubscribe(); follow.delete(id); bump((n) => n + 1); } }),
    ].filter((x): x is { unsubscribe(): void } => !!x);
    return () => { subs.forEach((x) => x.unsubscribe()); follow.forEach((x) => x.unsubscribe()); };
  }, [context.surfaceComponents, key]);   // eslint-disable-line react-hooks/exhaustive-deps
  return ids.map((id) => {
    const c = context.surfaceComponents?.get(id);
    const w = Number(c?.properties?.weight);
    const variant = c?.properties?.variant;
    return { type: c?.type ?? '', weight: Number.isFinite(w) ? w : 0, feature: variant === undefined || variant === 'mediumFeature' || variant === 'largeFeature' };
  });
}

/* a table's rows are measured by their Column, which gives every row the widest need. A row that may need another
   width (it is new, or its text, a cell's style, its size or the fonts changed) asks for a measure; the Column
   measures every row that asked in one pass, before the browser paints: first it reads what needs no change, then it
   sets every weighted cell of them to its narrowest width, then reads them all, then puts them all back. Two layouts
   for the lot, not one for each cell. It keeps the widest need as it goes, and works it out again at most once a pass,
   when a row that had it narrowed or went */
type TableRow = { row: HTMLElement; settle: () => void };
type TableHost = { dirty: (r: TableRow) => void; drop: (r: TableRow) => void };
const TableContext = createContext<TableHost | null>(null);
/* words are kept whole here, long tokens too: in a table's row, whose cells are measured at their narrowest width
   without breaking a word (#100); everything inside a cell, a nested Column's text too, is part of that width */
const KeepWords = createContext(false);
function useTableHost(on: boolean, setNeed: (n: number) => void): TableHost | null {
  const [, again] = useState(0);
  const host = useMemo(() => {
    if (!on) return null;
    const needs = new Map<TableRow, number>(), pending = new Set<TableRow>();
    let max = 0, queued = false, lost = false;   /* lost: a row that had the widest need narrowed or went */
    const flush = () => {
      queued = false;
      if (typeof getComputedStyle !== 'function') pending.clear();
      if (!pending.size && !lost) return;
      const rows = [...pending].filter((r) => r.row.isConnected);
      pending.clear();
      /* reads, before any write: what each row's gaps, padding and unweighted cells take, and its weighted cells */
      const plans = rows.map((r) => {
        const cs = getComputedStyle(r.row), list = cells(r.row);
        let fixed = (parseFloat(cs.columnGap) || 0) * Math.max(0, list.length - 1) + parseFloat(cs.paddingLeft || '0') + parseFloat(cs.paddingRight || '0');
        let total = 0;
        const weighted: { el: HTMLElement; w: number; over: number; was: string; mc: number }[] = [];
        for (const el of list) {
          const w = parseFloat(getComputedStyle(el).flexGrow) || 0;
          /* at least what a cell shows now when its content runs over it (an unbreakable number wider than its share) */
          if (w > 0) { weighted.push({ el, w, over: el.scrollWidth > el.clientWidth ? el.scrollWidth : 0, was: el.style.cssText, mc: 0 }); total += w; } else fixed += el.offsetWidth;
        }
        return { r, fixed, total, weighted };
      });
      /* each weighted cell at its narrowest width that breaks no word, all of them; read; put back. All in layout
         pixels (offsetWidth, scrollWidth), never the screen's: under a scale (a preview drawn smaller) the two differ,
         and mixing them would resize the table on every measure */
      for (const p of plans) for (const c of p.weighted) { c.el.style.flex = 'none'; c.el.style.width = 'min-content'; c.el.style.minWidth = '0'; }
      for (const p of plans) for (const c of p.weighted) c.mc = Math.max(c.el.offsetWidth, c.over);
      for (const p of plans) for (const c of p.weighted) c.el.style.cssText = c.was;
      let changed = false;
      for (const p of plans) {
        /* the styles written and put back are not a change to measure again for */
        p.r.settle();
        if (!needs.has(p.r)) continue;   /* dropped while it waited */
        let need = 0;
        for (const c of p.weighted) need = Math.max(need, (c.mc * p.total) / c.w);
        /* + 1: offsetWidth rounds, and a cell a hair too narrow would let its number run over */
        const width = need + p.fixed + 1, had = needs.get(p.r)!;
        if (width === had) continue;
        needs.set(p.r, width);
        if (width >= max) max = width; else if (had === max) lost = true;
        changed = true;
      }
      if (lost) { lost = false; changed = true; max = 0; for (const w of needs.values()) if (w > max) max = w; }
      if (changed) setNeed(Math.ceil(max));
    };
    return {
      flush,
      /* hidden, or no longer a table: nothing is measured, the rows ask again when they are back */
      end: () => { pending.clear(); flush(); },
      dirty: (r: TableRow) => {
        if (!needs.has(r)) needs.set(r, 0);
        pending.add(r);
        /* measured with the rest: in the Column's layout effect when it renders too, else just after this task's
           other work, still before the browser paints */
        if (!queued) { queued = true; queueMicrotask(() => { if (queued) flush(); }); }
      },
      drop: (r: TableRow) => {
        pending.delete(r);
        const had = needs.get(r);
        if (had === undefined) return;
        needs.delete(r);
        /* one look at those left, once every row that goes with it has gone: in the Column's layout effect of the render
           this asks for, before the paint */
        if (had === max && had > 0) { lost = true; again((n) => n + 1); }
      },
    };
  }, [on]);   // eslint-disable-line react-hooks/exhaustive-deps
  /* the Column's layout effects run after its rows': rows drawn with it are measured at once, before the paint */
  useLayoutEffect(() => { host?.flush(); });
  /* no longer a table: its rows have gone by now, and its last word (no width) comes before a later table's */
  useLayoutEffect(() => () => { host?.end(); }, [host]);
  return host;
}
/* the cells of a row, through the binder's display: contents wrappers; not what is out of its flow (hidden words) */
function cells(row: HTMLElement): HTMLElement[] {
  const out: HTMLElement[] = [];
  for (const c of Array.from(row.children) as HTMLElement[]) {
    const { display, position } = getComputedStyle(c);
    if (display === 'contents') out.push(...cells(c)); else if (display !== 'none' && position !== 'absolute' && position !== 'fixed') out.push(c);
  }
  return out;
}
function useTableRow(table: TableHost | null, box: { current: HTMLDivElement | null }) {
  useLayoutEffect(() => {
    const row = box.current;
    if (!table || !row || typeof getComputedStyle !== 'function') return;
    /* again when a cell's text changes (data arrives), when a cell's style changes (the agent gives it another
       weight: its share changes, not its size), when a web font finishes loading, and when the row's size changes (a
       font's glyphs arriving late change it): the measure does not depend on the row's width, so it settles. A style
       deeper inside a cell does not change its share */
    const mo = typeof MutationObserver === 'undefined' ? null : new MutationObserver((records) => {
      const mine = new Set<Node>(cells(row));
      if (records.some((r) => r.type !== 'attributes' || mine.has(r.target))) ask();
    });
    const me: TableRow = { row, settle: () => { mo?.takeRecords(); } };
    const ask = () => table.dirty(me);
    ask();
    mo?.observe(row, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['style'] });
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(ask);
    ro?.observe(row);
    const fonts = typeof document !== 'undefined' ? document.fonts : undefined;
    fonts?.addEventListener?.('loadingdone', ask);
    /* only while this row is still in this table: the node outlives its place in a table (its cells lose their
       weights, or it moves), and a late report would bring a dropped width back */
    let live = true;
    void fonts?.ready?.then(() => { if (live && box.current === row) ask(); });
    return () => { live = false; mo?.disconnect(); ro?.disconnect(); fonts?.removeEventListener?.('loadingdone', ask); table.drop(me); };
  }, [table]);   // eslint-disable-line react-hooks/exhaustive-deps
}


/* ---- List: a list (its items are list items), vertical or horizontal; it scrolls along its direction when its
   container constrains it, and a horizontal one that overflows takes the keyboard (arrow keys scroll it) */
export function A2uiList(r: Rendered<{ children?: Child[]; direction?: string; align?: string; listStyle?: string }>) {
  const { props, buildChild } = r;
  const across = props.direction === 'horizontal';
  const ordered = props.listStyle === 'ordered', marked = ordered || props.listStyle === 'unordered';
  const el = useRef<HTMLUListElement>(null);
  const [overflows, setOverflows] = useState(false);
  useLayoutEffect(() => {
    const e = el.current;
    if (!e || !across) return;
    const check = () => setOverflows(e.scrollWidth > e.clientWidth + 1);
    check();
    /* the box's size, its items' (an image that grows, with no text changed), and its content: a late or wider child
       can make it overflow without the box changing size */
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(check);
    for (const box of [e, ...Array.from(e.children)]) ro?.observe(box);
    const mo = typeof MutationObserver === 'undefined' ? null : new MutationObserver((records) => {
      for (const m of records) {
        if (m.type !== 'childList' || m.target !== e) continue;
        m.removedNodes.forEach((n) => { if (n.nodeType === 1 && n.parentNode !== e) ro?.unobserve(n as Element); });
        m.addedNodes.forEach((n) => { if (n.nodeType === 1 && n.parentNode === e) ro?.observe(n as Element); });
      }
      check();
    });
    mo?.observe(e, { childList: true, subtree: true, characterData: true });
    return () => { ro?.disconnect(); mo?.disconnect(); };
    /* a change of listStyle draws another element (ol for ul): follow the new one */
  }, [across, ordered]);
  const Tag = ordered ? 'ol' : 'ul';
  const sent = props.children ?? [];
  /* in the Tab order only while it overflows, and then named: by the agent's label (set here, the host's binding
     pointed away, its description with it), else by a built-in word, read in its own language */
  const focusable = across && overflows;
  const env = useEnv();
  const { label, description } = agentA11y(r), nameId = useId(), descId = useId();
  const sink = useMemo(() => (typeof document !== 'undefined' ? document.createElement('span') : null), []);
  const point = r.accessibilityRef;
  useLayoutEffect(() => { point?.(focusable ? sink : null); }, [point, sink, focusable]);
  return (<>
    <Tag ref={el as never} role="list" tabIndex={focusable ? 0 : undefined} aria-label={focusable ? label : undefined}
      aria-labelledby={focusable && !label ? nameId : undefined} aria-describedby={focusable && description ? descId : undefined}
      onKeyDown={focusable ? scrollKeys : undefined}
      style={{
        /* room for a card's shadow inside the scrolling box, given back outside it, so nothing moves */
        margin: -4, padding: 4, ...(marked && !across ? { paddingInlineStart: 'calc(1.4em + 4px)' } : {}), listStyle: marked && !across ? (ordered ? 'decimal' : 'disc') : 'none',
        display: 'flex', flexDirection: across ? 'row' : 'column', gap: across ? 'var(--sg-space-2, 8px)' : 'var(--sg-space-3, 12px)', alignItems: ALIGN[props.align ?? 'stretch'],
        overflow: 'auto', minHeight: 0, minWidth: across ? 0 : 'calc(var(--a2ui-table-min, 0px) + 8px)', scrollbarWidth: across ? 'none' : undefined, ...grow(props.weight),
      }}>
      {sent.map((c) => {
        const key = typeof c === 'string' ? c : `${c.id}@${c.basePath}`;
        return <Item key={key} across={across}><SideRoomContext.Provider value={false}>{typeof c === 'string' ? buildChild(c) : buildChild(c.id, c.basePath)}</SideRoomContext.Provider></Item>;
      })}
    </Tag>
    {focusable && !label && <span id={nameId} lang={env.wordLang('scrollList')} hidden>{env.words.scrollList}</span>}
    {focusable && description && <span id={descId} hidden>{description}</span>}
  </>);
}

/* a list item that stays hidden while its child has not been sent (an unsent child draws nothing): no gap, no marker,
   nothing announced; it shows when the child arrives */
function Item({ across, children }: { across: boolean; children: ReactNode }) {
  const el = useRef<HTMLLIElement>(null);
  const [empty, setEmpty] = useState(false);
  useLayoutEffect(() => {
    const li = el.current;
    if (!li) return;
    const check = () => setEmpty(li.childNodes.length === 0);
    check();
    if (typeof MutationObserver === 'undefined') return;
    const mo = new MutationObserver(check); mo.observe(li, { childList: true });
    return () => mo.disconnect();
  }, []);
  return <li ref={el} hidden={empty} style={across ? { flex: '0 0 auto', maxWidth: '85%' } : undefined}>{children}</li>;
}

/* the outermost Card is Satin's surface card; one inside it keeps to the same level with a hairline */
export function A2uiCard({ props, buildChild, context }: Rendered<{ child?: string }>) {
  const depth = useContext(CardDepthContext);
  /* the child's ID as the agent wrote it (the binder hands `child` over as its own node ID) */
  const childId = context.componentModel.properties.child;
  const row = useContext(RowContext);
  const panel = !!props.weight && props.weight > 0 && !!row?.has(context.componentModel.id);
  return (
    <Card variant={depth ? 'outlined' : undefined} data-a2ui-panel={panel ? '' : undefined} style={panel ? { ...grow(props.weight), minWidth: PANEL_MIN } : grow(props.weight)}>
      <CardBody>
        <CardDepthContext.Provider value={depth + 1}><SideRoomContext.Provider value={true}>
          <EdgeContext.Provider value={typeof childId === 'string' ? { id: childId, edge: 'all' } : null}>{props.child ? buildChild(props.child) : null}</EdgeContext.Provider>
        </SideRoomContext.Provider></CardDepthContext.Provider>
      </CardBody>
    </Card>
  );
}

export function A2uiDivider({ props }: Rendered<{ axis?: string }>) {
  return <Divider vertical={props.axis === 'vertical'} style={props.axis === 'vertical' ? { alignSelf: 'stretch', height: 'auto' } : undefined} />;
}

/* the focused element, inside the shadow roots it is in: document.activeElement is the outermost host */
const deepActive = () => {
  let a = typeof document === 'undefined' ? null : document.activeElement;
  while (a?.shadowRoot?.activeElement) a = a.shadowRoot.activeElement;
  return a;
};

/* ---- Tabs: Satin's underline tabs; each tab's child is its panel. A tab is known by its child's ID as the agent
   wrote it (the binder hands `child` over as a node ID of its own), with how many tabs before it show the same child;
   one with no child, by its place. So the selection stays with its tab when the agent adds, removes or reorders tabs
   (its panel's content is still drawn again when the tab changes place: @a2ui/react 0.17 makes a new node for the
   child then). When the selected tab itself goes, the tab now in its place is selected, else the last, and takes the
   focus if the tab that went had it. Tabs that show the same child are told apart only by their order: adding one
   before them moves the selection among them. */
export function A2uiTabs(r: Rendered<{ tabs?: { title?: unknown; child?: string }[] }>) {
  const { props, buildChild, context } = r, say = useSaid(r);
  const tabs = Array.isArray(props.tabs) ? props.tabs : [];
  const raw = context.componentModel.properties.tabs, written = Array.isArray(raw) && raw.length === tabs.length ? raw : null;
  const times = new Map<string, number>();
  const values = tabs.map((tab, i) => {
    const own = (written?.[i] as { child?: unknown } | null | undefined)?.child;
    const id = typeof own === 'string' ? own : typeof tab?.child === 'string' ? tab.child : null;
    if (id === null) return `#${i}`;
    const n = times.get(id) ?? 0;
    times.set(id, n + 1);
    /* the count first, then the ID whole: no two tabs share a value, whatever the agent's IDs hold */
    return `${n}:${id}`;
  });
  /* the selected tab's value, and where it stood when last drawn: the first tab until another is chosen */
  const [chosen, setChosen] = useState<{ value?: string; index: number }>({ index: 0 });
  const at = chosen.value === undefined ? -1 : values.indexOf(chosen.value);
  const index = at >= 0 ? at : Math.max(0, Math.min(chosen.index, values.length - 1));
  const value = values[index];
  /* followed as the tabs change, so a tab that goes is replaced by the one in the place it last had; kept while the
     agent has sent no tabs */
  if (values.length && (chosen.value !== value || chosen.index !== index)) setChosen({ value, index });
  /* the tab that holds the focus as this is drawn, if it is one of these: should the agent's change take it away, the
     focus goes to the selected tab instead of being left on the page */
  const own = useId(), box = useRef<HTMLDivElement>(null);
  const active = deepActive();
  const held = active?.getAttribute('role') === 'tab' && active.closest('[data-sg-a2ui-tabs]')?.getAttribute('data-sg-a2ui-tabs') === own ? active : null;
  useLayoutEffect(() => {
    if (!held || held.isConnected) return;
    /* only a focus that was lost with the tab: one that has gone somewhere since stays there */
    const now = deepActive();
    if (!now || now === now.ownerDocument.body) box.current?.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]')?.focus();
  });
  return (
    <div ref={box} data-sg-a2ui-tabs={own} style={{ minWidth: 0, ...grow(props.weight) }}>
      <Tabs value={value ?? ''} onChange={(next) => setChosen({ value: next, index: Math.max(0, values.indexOf(next)) })} items={tabs.map((tab, i) => ({
        value: values[i], label: say('tabs', tab?.title) ?? '', content: tab?.child ? <FlowContext.Provider value={null}>{buildChild(tab.child)}</FlowContext.Provider> : null,
      }))} />
    </div>
  );
}

/* ---- Modal: its trigger opens a Satin Dialog (focus trap, layer stack, Escape, focus back). The trigger keeps its own
   action. A2UI gives a modal no title; Satin's dialog needs one, so it takes the modal's label, else a built-in word
   (with a diagnostic). */
/* what a trigger shows besides text, with a name a button around it takes: an image with a description, and an Icon
   with the agent's label (a span with role="img" and the label). Not the words left for a screen reader where an
   image failed to load: nothing is shown there to press */
const SHOWN = 'img[alt]:not([alt=""]), svg[role=img], [role=img][aria-label]:not([aria-label=""]):not(.sg-visually-hidden)';
const CONTROL = 'button, a[href], input, select, textarea, [tabindex]:not([tabindex="-1"]), [role=button]';
/* the control in `root` a press on `at` was on, a label's of a checkbox or a field included */
const controlOf = (at: Element, root: Element) => { const c = at.closest(`${CONTROL}, label`); return !!c && c !== root && root.contains(c); };
export function A2uiModal(r: Rendered<{ trigger?: string; content?: string }>) {
  const { props, buildChild, context } = r;
  const env = useEnv();
  useHostSink(r);
  const rawTrigger = context.componentModel.properties.trigger, start = atStart(useSlot(r));
  const [open, setOpen] = useState(false);
  const { label } = agentA11y(r);
  const agentLang = useContext(AgentLangContext);
  /* a trigger with nothing that takes the keyboard (text, an image, a labelled icon) becomes a button itself: the
     same element, so the trigger can be streamed in and replaced without moving, and gets role="button", a tab stop
     and Enter and Space. A trigger that holds a control (a Button, or a Row with one) is left as it is, and one that
     shows nothing a button could be named by is not made a blank button. Judged again whenever the trigger's content
     changes, the names of what it shows included. */
  const slot = useRef<HTMLSpanElement>(null);
  const [inert, setInert] = useState(false);
  useLayoutEffect(() => {
    const el = slot.current;
    if (!el) return;
    const check = () => {
      const control = el.querySelector(CONTROL);
      const visible = !!el.textContent?.trim() || !!el.querySelector(SHOWN);
      setInert(!control && visible);
    };
    check();
    if (typeof MutationObserver === 'undefined') return;
    const mo = new MutationObserver(check); mo.observe(el, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['alt', 'tabindex', 'role', 'aria-label', 'class'] });
    return () => mo.disconnect();
  }, []);
  /* the dialog is portalled out of the surface: its own words (the session's) are read in their language, and what
     the agent wrote is read in the language it has in the surface: the agent's, or else the page's, read from the
     trigger when the dialog opens and again after each render while open, in case either changes (#451) */
  const [pageLang, setPageLang] = useState<string>();
  const show = () => { setPageLang(langAt(slot.current)); setOpen(true); };
  useLayoutEffect(() => { if (open) setPageLang(langAt(slot.current)); });
  const shell = env.wordLang('close'), own = agentLang ?? pageLang, ownLang = own !== shell ? own : undefined;
  const titleLang = env.wordLang('dialog');
  const openKey = (e: { key: string; preventDefault: () => void }) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); show(); } };
  const warned = useRef(false);
  useLayoutEffect(() => {
    if (label || warned.current) return;
    warned.current = true;
    env.warn({ code: 'untitled-modal', componentId: context.componentModel.id, message: 'A modal without an accessibility label: its dialog is titled with a generic word.' });
  });
  return (
    <Fragment>
      {/* the trigger is whatever the agent made it (usually a Button): a click, or Enter and Space on it, opens the dialog. Where
          it holds a control, a press on the control: not on the words under a blocked Button that say why it is blocked */}
      <span ref={slot} onClick={(e) => { if (!e.currentTarget.querySelector(CONTROL) || controlOf(e.target as Element, e.currentTarget)) show(); }} {...(inert
        ? { role: 'button', tabIndex: 0, onKeyDown: openKey, className: 'sg-a2ui-trigger', style: { display: 'inline-flex', cursor: 'pointer', borderRadius: 'var(--sg-radius-sm)', maxWidth: '100%' } }
        : { style: { display: 'contents' } })}>
        <InTriggerContext.Provider value={true}><TriggerStartContext.Provider value={start && typeof rawTrigger === 'string' ? rawTrigger : null}>{props.trigger ? buildChild(props.trigger) : null}</TriggerStartContext.Provider></InTriggerContext.Provider>
      </span>
      {/* the agent's language on what the agent wrote (its label and content), not on the dialog's own words (#62), which
          carry their own language (#451). The content's wrapper is always there (display: contents), so a language set
          or cleared while open does not remount it; built-in words inside the content take the agent's language, as
          they do in the surface's region */}
      <Dialog lang={shell} open={open} onClose={() => setOpen(false)} title={label ? (ownLang !== undefined ? <span lang={ownLang}>{label}</span> : label) : titleLang !== shell ? <span lang={titleLang}>{env.words.dialog}</span> : env.words.dialog} role="dialog" dismissible
        actions={<Button variant="tinted" onClick={() => setOpen(false)}>{env.words.close}</Button>}>
        {/* an overlay: its first Card is the outermost again */}
        <CardDepthContext.Provider value={0}><SideRoomContext.Provider value={false}><div {...{ [CONTENT]: '' }} lang={ownLang} style={{ display: 'contents' }}>{props.content ? buildChild(props.content) : null}</div></SideRoomContext.Provider></CardDepthContext.Provider>
      </Dialog>
    </Fragment>
  );
}
