/* What every A2UI component here shares: the session's environment (words, icons, URL policy, diagnostics), the
   binder's props, child building, and the accessible-name policy. */
import { createContext, Fragment, useContext, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { useA2uiSurface } from '@a2ui/react';
import { Text, VisuallyHidden } from '@satin-glass/react';
import type { DataContext } from '@a2ui/web_core';
import { checkPart, asText, type A2uiWords, type MessagePart } from '../words';
import type { AllowUrl } from '../urls';

/** a local report about one component. `invalid-data`: data a component is bound to is not of the shape it
    takes (a Satin catalog component keeps its last good drawing; a basic one leaves out what is not text);
    `rows-cut`: a Satin Table drew only its first 5,000 rows;
    `refused-catalog`: an additional catalog was left out (its `create()` threw, or made a catalog of another ID or
    protocol version than it declares); `unknown-ref`: a Satin CitedText cites a source ID its sources do not hold (the
    marker is drawn as "[?]"); `unnamed-control`: a control has had neither visible text nor an accessibility
    label for two seconds, so it has no accessible name for a screen reader (none is invented); `surface-removed`: a surface that would draw too much, or whose drawing threw,
    was removed from the session */
export type Diagnostic = { code: 'label-conflict' | 'missing-icon' | 'untitled-modal' | 'refused-url' | 'refused-pattern' | 'invalid-data' | 'rows-cut' | 'refused-catalog' | 'unknown-ref' | 'unnamed-control' | 'surface-removed'; surfaceId?: string; componentId: string; message: string };
export type Env = {
  /** the session's language: the built-in words, and the pickers' formats */
  locale: string;
  words: A2uiWords;
  /** the language each word is in (a built-in word can fall back to English) */
  wordLang: (key: keyof A2uiWords) => string;
  /** the time zone an instant is shown in when its own format names none; undefined for the device's */
  timeZone?: string;
  /** the agent's clock minus this device's, in ms (0 when not given or not finite): a step's live clock counts from
      the agent's `startedAt` by it */
  clockOffset: number;
  icons: Record<string, ReactNode>;
  allowUrl: AllowUrl;
  /** reports a diagnostic. In the console, where it goes without the app's callback, a repeat is one of the same text by
      the same component, or, with `by`, by whichever component gives the same `by` (what a text cut short is about) */
  warn: (d: Diagnostic, by?: string) => void;
};
export const EnvContext = createContext<Env | null>(null);
/** a clock offset as given: a finite number of ms, else 0 */
export const offsetOf = (n: unknown) => (typeof n === 'number' && Number.isFinite(n) ? n : 0);
/** how many agent Cards enclose this point: the outermost is drawn as a surface card, any inside it with a hairline
    (design language §8: a surface on a surface does not lift again). A Modal's dialog starts again at 0. */
export const CardDepthContext = createContext(0);
/** the language of the agent's content when it differs from the page's (the surfaces' `lang`): a dialog the agent opens
    is portalled out of the surface's region, so its title and content take it from here (#62) */
export const AgentLangContext = createContext<string | undefined>(undefined);
/** marks where the agent's content is drawn, read in the agent's language or else the page's: the surfaces' region,
    and a Modal's content, portalled out of it */
export const CONTENT = 'data-a2ui-content';
const useIsoLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;
/** the language an element is read in where it stands: its nearest `lang`, else the document's ('' when none is
    given). An overlay portalled out of the surface reads that language from its opener when it opens: what the agent
    wrote keeps the language it had in the surface (#451) */
export function langAt(el: Element | null | undefined): string {
  /* up through shadow roots: a shadow host's language is inherited inside its shadow root */
  for (let at = el; at; ) {
    const tagged = at.closest('[lang]');
    if (tagged) return tagged.getAttribute('lang')!;
    const root = at.getRootNode();
    /* a shadow root by its shape, not its class: one made in another window (an iframe) is not an instance of this
       window's ShadowRoot */
    at = root.nodeType === 11 && 'host' in root ? (root as ShadowRoot).host : null;
  }
  return el?.ownerDocument.documentElement.lang ?? (typeof document !== 'undefined' ? document.documentElement.lang : '');
}
/** where the app draws the surfaces: on the page (the outermost agent Card lifts as a surface card) or already on a
    surface of the app's own (every agent Card keeps to it, with a hairline). Set by A2uiProvider, read by the
    surfaces; undefined: not said */
export type Ground = 'page' | 'surface';
/** a child drawn at an agent Card's edge: the Card names its child (`all`), and a stretched, unweighted Column that is
    that child names its first (`top`) and last (`bottom`) children. Matched by component ID, so only that child reads
    it, not what is inside it. An image there is drawn edge to edge (design language §9: a flush child is clipped by
    its parent). */
export type Edge = 'top' | 'bottom' | 'all';
export const EdgeContext = createContext<{ id: string; edge: Edge } | null>(null);
/** `.sg-card__body`'s padding (packages/core/styles/layout.css), which an edge image steps over */
export const BODY_PAD = { top: 14, inline: 16, bottom: 16 } as const;
/** a Row's children as the agent wrote their IDs: a weighted Column or Card among them is a panel, which keeps a
    minimum width so that a narrow Row stacks its panels instead of squeezing them (WCAG 1.4.10 reflow). Matched by
    ID, so only the Row's own children read it. */
export const RowContext = createContext<ReadonlySet<string> | null>(null);
/** a Row's or Column's children as the agent wrote their IDs (a template's instances share its ID), and its `align`:
    in a Column, a direct child that has no width of its own (a nested Column, a Row that spreads its children, a
    field) takes the Column's width whatever its alignment; an image keeps its own size and is not stretched. Matched
    by ID, as RowContext, so only the flow's own children read it. */
export const FlowContext = createContext<{ direction: 'row' | 'column'; ids: ReadonlySet<string>; align: string; aligned: boolean; media: boolean } | null>(null);
/** where a component sits: a direct child of a Column or of a Row, and that flow's alignment */
export function useSlot(r: Rendered<unknown>) {
  const flow = useContext(FlowContext), row = useContext(RowContext), id = r.context.componentModel.id;
  const mine = !!flow?.ids.has(id);
  return {
    inColumn: mine && flow?.direction === 'column', inRow: !!row?.has(id), align: mine ? flow?.align : undefined,
    /* the Row's agent gave no `align` (texts of different sizes then share a baseline), and the Row holds a feature
       image beside its content (the content wraps below it when there is no room) */
    unaligned: mine && flow?.direction === 'row' && !flow.aligned, mediaRow: mine && flow?.direction === 'row' && flow.media,
  };
}
/** a field's outer box: its weight, and in a Column the Column's whole width (a field has no width of its own) */
export function fieldBox(r: Rendered<unknown>, slot: ReturnType<typeof useSlot>): CSSProperties {
  return { ...grow(r.props.weight), ...(slot.inColumn ? { alignSelf: 'stretch' } : {}), ...(slot.inRow && !r.props.weight ? { minWidth: 0 } : {}) };
}
/** a panel's minimum width in a Row */
export const PANEL_MIN = 'min(15rem, 100%)';
/** the narrowest the text beside a feature image in a Row may get before it goes below the image */
export const MEDIA_TEXT_MIN = 'min(9rem, 100%)';
/** whether there is room beside the content for a borderless Button to reach 8 px past it: in a Card, whose padding is
    16 px, and not in a Row, where the 8 px gap belongs to the child before it, nor in a box that scrolls (a List, a
    table's Column), which would cut its hover and its focus ring */
export const SideRoomContext = createContext(false);
/** a Modal's trigger, by ID, when the Modal is a Column's child at its start: the trigger sits where the Modal does */
export const TriggerStartContext = createContext<string | null>(null);
/** whether the component starts at its Column's start edge (its `align` is start or stretch) */
export const atStart = (slot: ReturnType<typeof useSlot>) => slot.inColumn && (slot.align === 'start' || slot.align === 'stretch');
/** inside an agent Button: a plain Text there is the button's label, in the button's own type */
export const InButtonContext = createContext(false);
/** inside a Modal's trigger: the trigger is the press target, so nothing inside it becomes a button of its own */
export const InTriggerContext = createContext(false);
export const GroundContext = createContext<Ground | undefined>(undefined);
/** the ID of the surface a component is drawn in; carried by React context, so it reaches into portals (dialogs) */
export const SurfaceIdContext = createContext<string | undefined>(undefined);
export const useEnv = () => {
  const env = useContext(EnvContext);
  if (!env) throw new Error('@satin-glass/a2ui: render surfaces with <A2uiSurfaces> or <A2uiSurface>, or inside <A2uiProvider>');
  return env;
};

export type Child = string | { id: string; basePath: string };
export type Build = (id: string, basePath?: string) => ReactNode;
type A11y = { label?: string; description?: string };
/** what web_core's binder hands a render function: resolved values, setters, actions and check results */
type Subscribable<T> = { subscribe(listener: (data: T) => void): { unsubscribe(): void } };
export type Rendered<P> = {
  props: P & { weight?: number; isValid?: boolean; validationErrors?: string[]; accessibility?: A11y; '@accessibility'?: A11y };
  buildChild: Build;
  context: { componentModel: { id: string; properties: Record<string, unknown> }; surfaceComponents?: {
    get(id: string): { type: string; properties?: Record<string, unknown>; onUpdated?: Subscribable<unknown> } | undefined; has(id: string): boolean;
    onCreated?: Subscribable<{ id: string }>; onDeleted?: Subscribable<string>;
  }; dataContext?: Pick<DataContext, 'resolvePath' | 'dataModel'> };
  accessibilityRef?: (el: Element | null) => void;
};

export const kids = (list: Child[] | undefined, build: Build) =>
  (list ?? []).map((c) => (typeof c === 'string'
    ? <Fragment key={c}>{build(c)}</Fragment>
    : <Fragment key={`${c.id}@${c.basePath}`}>{build(c.id, c.basePath)}</Fragment>));

/** a component's share of its Row's or Column's main axis */
export const grow = (weight?: number): CSSProperties | undefined => (weight ? { flex: `${weight} 1 0`, minWidth: 0 } : undefined);

/** reads a component's texts with `asText`, and reports each property bound to something else once, until it is text */
export function useSaid(r: Rendered<unknown>) {
  const env = useEnv(), surfaceId = useContext(SurfaceIdContext), id = r.context.componentModel.id;
  const told = useRef(new Set<string>()), wrong = new Set<string>();
  useLayoutEffect(() => {
    for (const p of told.current) if (!wrong.has(p)) told.current.delete(p);
    for (const p of wrong) {
      if (told.current.has(p)) continue;
      told.current.add(p);
      env.warn({ code: 'invalid-data', surfaceId, componentId: id, message: `The \`${p}\` of component '${id}' is not text; it is left out.` });
    }
  });
  return (property: string, v: unknown) => { const s = asText(v); if (s === undefined && v != null) wrong.add(property); return s; };
}

const text = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : undefined);
/** the label and description an agent gave a component: `@accessibility` (v1.0) or `accessibility` (v0.9.1) */
export function agentA11y(r: Rendered<unknown>): A11y {
  const own = (r.props['@accessibility'] ?? r.props.accessibility ?? r.context.componentModel.properties['@accessibility'] ?? r.context.componentModel.properties.accessibility) as A11y | undefined;
  return { label: text(own?.label), description: text(own?.description) };
}

/* the text in `el`, without what is hidden from assistive technology inside it (an SVG's <title> in an icon left unnamed).
   `words`: with the words of an image or a labelled icon too, those of an image that failed to load included */
const textInside = (el: Element, words = false): string => [...el.childNodes].map((n) => {
  if (n.nodeType === 3) return n.textContent ?? '';
  const e = n as Element;
  if (n.nodeType !== 1 || e.getAttribute('aria-hidden') === 'true') return '';
  return (words && (e.getAttribute('aria-label')?.trim() || e.getAttribute('alt')?.trim())) || textInside(e, words);
}).join('');

/* words of a name, for the containment test: case-insensitive, split on spaces and punctuation */
const words = (s: string) => s.toLocaleLowerCase().split(/[\s\p{P}]+/u).filter(Boolean);
/** whether `label` contains `visible` as whole words, in order (WCAG 2.5.3: "3 페이지" holds "3", "3페이지" does not) */
export function holdsWords(label: string, visible: string) {
  const l = words(label), v = words(visible);
  if (!v.length) return true;
  /* Knuth-Morris-Pratt, each word read once: comparing from every start took minutes on the long repeats an agent can
     send. back[i]: how many of v's first words end the run v[0..i] too */
  const back = [0];
  for (let i = 1, k = 0; i < v.length; i++) { while (k && v[i] !== v[k]) k = back[k - 1]; if (v[i] === v[k]) k++; back.push(k); }
  for (let i = 0, k = 0; i < l.length; i++) { while (k && l[i] !== v[k]) k = back[k - 1]; if (l[i] === v[k] && ++k === v.length) return true; }
  return false;
}

/** points web_core's host binding (label, description, aria-invalid) at a detached element: this package decides them */
export function useHostSink(r: Rendered<unknown>) {
  const sink = useMemo(() => (typeof document !== 'undefined' ? document.createElement('span') : null), []);
  const point = r.accessibilityRef;
  useLayoutEffect(() => { point?.(sink); }, [point, sink]);
}


/**
 * The accessible-name policy. web_core's host would write the agent's label over the control's own name and set
 * `aria-invalid` before any error shows. So this decides:
 * - the agent's label names the control when the control shows no text, or when the label holds that text as whole
 *   words (the host's binding is then pointed at a detached element, and the label is set on the control here);
 * - otherwise the visible text stays the control's name, the label names the component's host as a group (the
 *   host's own binding, pointed back at itself), and a diagnostic names the surface and the component.
 * `visible` is the control's visible text when it is known while rendering; otherwise it is read from the element,
 * and read again whenever its text changes (a bound child Text updates on its own).
 * `control`: what the agent calls the control ("Slider"), for one that needs a name: left without any, it is reported.
 */
export function useAgentName<E extends HTMLElement>(r: Rendered<unknown>, visible?: string, control?: string) {
  const env = useEnv();
  const surfaceId = useContext(SurfaceIdContext);
  const { label, description } = agentA11y(r);
  const [el, setEl] = useState<E | null>(null);
  const [shown, setShown] = useState<string | undefined>(visible);
  useLayoutEffect(() => {
    if (visible !== undefined) { setShown(visible); return; }
    if (!el) return;
    const read = () => setShown(textInside(el).trim());
    read();
    if (typeof MutationObserver === 'undefined') return;
    const mo = new MutationObserver(read);
    mo.observe(el, { subtree: true, childList: true, characterData: true });
    return () => mo.disconnect();
  }, [el, visible]);
  const fits = !label || !shown || holdsWords(label, shown);
  const sink = useMemo(() => (typeof document !== 'undefined' ? document.createElement('span') : null), []);
  const point = r.accessibilityRef;
  useLayoutEffect(() => { point?.(fits ? sink : null); }, [point, sink, fits]);
  const id = r.context.componentModel.id;
  const warned = useRef('');
  useLayoutEffect(() => {
    if (fits || !label || warned.current === `${label}|${shown}`) return;
    warned.current = `${label}|${shown}`;
    env.warn({ code: 'label-conflict', surfaceId, componentId: id, message: `The agent's label "${label}" does not contain the visible text "${shown}" as words; the visible text stays the control's name and the label names its group.` });
  });
  /* reported once it has stood so for a while: a name bound to data, or a Button's child, may come in a later message,
     and one it had may go (a Button is named by its text, or by the words of an image or icon in it) */
  const told = useRef(false), warn = useRef(env.warn), inside = visible === undefined, blank = !visible?.trim();
  useLayoutEffect(() => { warn.current = env.warn; });
  useEffect(() => {
    if (!control || label || !blank || told.current) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const report = () => {
      told.current = true;
      warn.current({ code: 'unnamed-control', surfaceId, componentId: id, message: `The ${control} '${id}' has no accessible name: the agent gave it neither visible text nor an accessibility label.` });
    };
    const check = () => {
      if (inside && el && textInside(el, true).trim()) { clearTimeout(timer); timer = undefined; } else if (!told.current) timer ??= setTimeout(report, 2000);
    };
    check();
    const mo = inside && el && typeof MutationObserver !== 'undefined' ? new MutationObserver(check) : undefined;
    mo?.observe(el!, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['alt', 'aria-label', 'aria-hidden'] });
    return () => { clearTimeout(timer); mo?.disconnect(); };
  }, [control, label, blank, inside, el, surfaceId, id]);
  /* the agent's description, read with the control: a visually hidden element it points to (aria-describedby is read
     by every screen reader; aria-description is not) */
  const descId = useId();
  const aria: { 'aria-label'?: string } = {};
  if (label && fits) aria['aria-label'] = label;
  /* whoever is named by the label, the description is the control's */
  const described = description ? descId : undefined;
  const describe = described ? <VisuallyHidden id={descId}>{description}</VisuallyHidden> : null;
  return { ref: setEl as (node: E | null) => void, aria, described, describe };
}

/** the ids that describe a control, joined (the agent's description, an error, a reason) */
export const ids = (...list: (string | undefined)[]) => list.filter(Boolean).join(' ') || undefined;

/**
 * Check messages for a field: shown once the user has left it, linked to the control with `aria-describedby`, and
 * `aria-invalid` only while one shows, so what is announced matches what is seen. Leaving is judged through React's
 * focus events, which follow portals: opening a picker's panel is not leaving the field. A message the agent did not
 * write (web_core's own) is shown in the session's language.
 */
/* the data paths a value or a check reads (`@path` in v1.0, `path` in v0.9.1), resolved in the component's data context
   (a template's row) */
export function pathsIn(v: unknown, out: string[] = []): string[] {
  if (Array.isArray(v)) v.forEach((x) => pathsIn(x, out));
  else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) { if ((k === '@path' || k === 'path') && typeof x === 'string') out.push(x); else pathsIn(x, out); }
  return out;
}
export const resolvePaths = (r: Rendered<unknown>, paths: string[]) => paths.map((p) => { try { return r.context.dataContext?.resolvePath(p) ?? p; } catch { return p; } });
/* the fields of each drawn surface, so that a blocked button can show the errors of the fields its checks read. Per
   drawing, not per surface ID, where this package draws the surface (A2uiSurfaces, A2uiSurface): one surface may be
   drawn twice (a preview and its full view). A surface the app draws itself with @a2ui/react's A2uiSurface inside an
   A2uiProvider has no drawing of this package's around it: its fields are kept by the surface (its model), so a
   button there never reaches a field of another surface, whatever path the two are bound to. (Two such drawings of
   one model share their fields, there being nothing to tell them apart by; and one drawn inside a surface this
   package draws is part of that drawing) */
type FieldEntry = { paths: () => string[]; reveal: () => void; invalid: () => boolean; el: () => HTMLElement | null };
export const FieldScopeContext = createContext<Set<FieldEntry> | null>(null);
export const newFieldScope = () => new Set<FieldEntry>();
const surfaceScopes = new WeakMap<object, Set<FieldEntry>>();
/* outside any surface (@a2ui/react draws components only inside one) */
const NO_SURFACE = {};
/** the fields a blocked button may show: its drawing's, else its surface's */
export function useFieldScope(): Set<FieldEntry> {
  const drawing = useContext(FieldScopeContext), surface: object = useA2uiSurface() ?? NO_SURFACE;
  if (drawing) return drawing;
  let own = surfaceScopes.get(surface);
  if (!own) surfaceScopes.set(surface, own = newFieldScope());
  return own;
}
/** show the errors of the fields bound to these paths in this drawing; the invalid ones that take focus, in document
    order */
export function revealFields(scope: Set<FieldEntry>, paths: string[]): HTMLElement[] {
  const hits = [...scope].filter((f) => f.paths().some((p) => paths.includes(p)));
  hits.forEach((f) => f.reveal());
  return hits.filter((f) => f.invalid()).map((f) => f.el()).filter((e): e is HTMLElement => !!e?.isConnected && !e.closest('[inert]'))
    .sort((a, b) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));
}
/** a message of several parts, each read in its own language: one of the session's words in its own (env.wordLang),
    the agent's text in the language of the agent's content (#453). A message joins the agent's checks to the session's
    words; the agent's text takes the language of the nearest content marker (the surfaces' region or a Modal's
    content), or inherits where it is drawn when there is none */
export function Parts({ parts }: { parts: MessagePart[] }) {
  const env = useEnv(), box = useRef<HTMLSpanElement>(null);
  /* rendered again when the surfaces' language changes, so its text carries the new one */
  useContext(AgentLangContext);
  /* the agent's text carries the language of the content it belongs to, read from the nearest content marker after
     each render (a field's own wrapper can carry the session's, as a single picker's does for its formats). Not known
     on the server: it inherits */
  useIsoLayoutEffect(() => {
    const el = box.current, at = el?.closest(`[${CONTENT}]`);
    for (const s of Array.from(el?.querySelectorAll<HTMLElement>(':scope > [data-agent]') ?? [])) if (at) s.setAttribute('lang', langAt(at)); else s.removeAttribute('lang');
  });
  return <span ref={box} style={{ display: 'contents' }}>{parts.map((p, i) => <Fragment key={i}>{i ? ' ' : null}{p.word ? <span lang={env.wordLang(p.word)}>{p.text}</span> : <span data-agent="">{p.text}</span>}</Fragment>)}</span>;
}
export const uniqueParts = (parts: MessagePart[]) => { const seen = new Set<string>(); return parts.filter((p) => p.text && !seen.has(p.text) && !!seen.add(p.text)); };
/** a field's errors: the agent's checks, then the field's own (the session's words, by name) */
export function useFieldErrors(r: Rendered<unknown>, own: (keyof A2uiWords)[] = []) {
  const env = useEnv();
  const [left, setLeft] = useState(false);
  const id = useId();
  const inside = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const errors = [...(r.props.validationErrors ?? []).map((m) => checkPart(asText(m) ?? '', env.words)), ...own.map((w): MessagePart => ({ text: env.words[w] as string, word: w }))].filter((p) => p.text);
  const shown = left && errors.length ? <Parts parts={uniqueParts(errors)} /> : undefined;
  /* registered in its surface: a press on a blocked button whose checks read this field's value shows its errors */
  const scope = useFieldScope();
  const host = useRef<HTMLElement | null>(null), latest = useRef({ r, errors });
  latest.current = { r, errors };
  useEffect(() => {
    const entry: FieldEntry = {
      paths: () => resolvePaths(latest.current.r, pathsIn(latest.current.r.context.componentModel.properties.value)),
      reveal: () => setLeft(true), invalid: () => latest.current.errors.length > 0, el: () => host.current,
    };
    scope.add(entry);
    return () => { scope.delete(entry); };
  }, [scope]);
  return {
    /** on the field's outermost element: where a blocked button's press moves the focus to */
    host: (el: HTMLElement | null) => { host.current = el; },
    error: shown,
    /** on the field's outermost element (or the control itself): focus coming in */
    onFocus: () => { inside.current = true; },
    /** on the same element: focus going out, judged once focus has settled (it may move into the field's own panel) */
    onBlur: () => { inside.current = false; clearTimeout(timer.current); timer.current = setTimeout(() => { if (!inside.current) setLeft(true); }, 0); },
    describedBy: shown ? id : undefined,
    invalid: shown ? true : undefined,
    message: shown ? <Text id={id} variant="footnote" tone="danger">{shown}</Text> : null,
  };
}
