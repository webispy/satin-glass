/* Button, TextField, CheckBox, Slider, ChoicePicker and DateTimeInput of the A2UI basic catalog, drawn with Satin
   controls. Values are two-way bound through the binder's setters. A field's check messages show once the user has
   left it, or has pressed a button whose checks read it; a button blocked by its checks says why when pressed (to a
   screen reader, from the start). */
import { useContext, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Button, Checkbox, Chip, ChipGroup, ChoiceList, DatePicker, SegmentedControl, Radio, RadioGroup, SearchField, Slider, Stack, Text, TextField, TimePicker, VisuallyHidden } from '@satin-glass/react';
import { AgentLangContext, fieldBox, Parts, uniqueParts, grow, ids, InButtonContext, atStart, pathsIn, resolvePaths, revealFields, SideRoomContext, TriggerStartContext, useAgentName, useEnv, useFieldErrors, useFieldScope, useSaid, useSlot, type Rendered } from './shared';
import { checkPart, asText, type MessagePart } from '../words';
import { inPress } from '../urls';
import { MAX_TEXT, safePattern } from '../patterns';

/* ---- Button: primary → filled, default → tinted, borderless → plain */
const BUTTON = { primary: 'filled', default: 'tinted', borderless: 'plain' } as const;
export function A2uiButton(r: Rendered<{ child?: string; variant?: keyof typeof BUTTON; action?: () => Promise<void> }>) {
  const { props, buildChild } = r;
  const env = useEnv(), why = useId();
  const { ref, aria, described, describe } = useAgentName<HTMLButtonElement>(r, undefined, 'Button');
  const blocked = props.isValid === false;
  const checks = blocked ? uniqueParts((props.validationErrors ?? []).filter(Boolean).map((m) => checkPart(asText(m) ?? '', env.words))) : [];
  const reasonParts: MessagePart[] | undefined = !blocked ? undefined : checks.length ? checks : env.words.fix ? [{ text: env.words.fix, word: 'fix' }] : undefined;
  const reason = reasonParts && <Parts parts={reasonParts} />;
  /* a button is as wide as its label (the catalog's own renderer does the same), placed by its Column's alignment
     (at the start when the Column stretches); weighted in a Row, it takes its share. It is made prominent by its
     variant's fill, not by its width (design language §8) */
  const slot = useSlot(r);
  const share = slot.inRow && !!props.weight;
  /* borderless at the start of a Column in a Card, on its own or as a Modal's trigger: its label starts where the
     fields and texts above it do, not 16 px in. Its padding is 8 px there and reaches past the content, so the hover
     and the focus ring keep clear of the card's edge */
  const trigger = useContext(TriggerStartContext) === r.context.componentModel.id, room = useContext(SideRoomContext);
  const flush = props.variant === 'borderless' && room && (trigger || atStart(slot));
  /* blocked by its checks, it is unavailable (aria-disabled: dimmed, still reached with Tab) and says why to a screen
     reader from the start. A press sends nothing: it shows why below it, shows the errors of the fields its checks
     read and moves the focus to the first of them still wrong (or keeps it). Once its checks pass, the reason goes;
     failing again, it starts quiet */
  const scope = useFieldScope();
  const [tried, setTried] = useState(false), [attempt, setAttempt] = useState(0), [toFix, setToFix] = useState(0);
  const targets = useRef<HTMLElement[]>([]), self = useRef<HTMLButtonElement | null>(null);
  /* once the checks pass, the press is forgotten: if they fail again, nothing is said until the next press */
  useEffect(() => { if (!blocked) { setTried(false); setAttempt(0); setToFix(0); } }, [blocked]);
  /* the focus goes to the first field still wrong that takes it (a disabled one does not), or stays on the button */
  useEffect(() => {
    if (!attempt) return;
    const list = targets.current;
    targets.current = [];
    /* asked of its own root: inside a shadow root, document.activeElement is the host */
    for (const t of list) { t.focus(); if ((t.getRootNode() as Document | ShadowRoot).activeElement === t) return; }
    self.current?.focus();
  }, [attempt]);
  const refuse = () => {
    const raw = r.context.componentModel.properties;
    const hits = revealFields(scope, resolvePaths(r, pathsIn(raw['@checks'] ?? raw.checks)));
    targets.current = hits.map((h) => (h.matches(FOCUSABLE) ? h : h.querySelector<HTMLElement>(FOCUSABLE))).filter((x): x is HTMLElement => !!x);
    setToFix(hits.length);
    setTried(true);
    setAttempt((n) => n + 1);
  };
  /* each refused press is said, as a new node so that it is said again: the reason, which was already the button's
     description, and how many fields need attention (the focus may move to one of them, or not move at all) */
  const saying: MessagePart[] = blocked && attempt ? [...(reasonParts ?? []), ...(toFix ? [{ text: env.words.fieldsToFix(toFix), word: 'fieldsToFix' as const }] : [])].filter((p) => p.text) : [];
  const said = saying.length ? <Parts parts={saying} /> : null;
  return (
    <span style={{ display: 'inline-flex', flexDirection: 'column', alignItems: share ? 'stretch' : 'flex-start', gap: 4, maxWidth: '100%', ...(share ? grow(props.weight) : { width: 'fit-content' }) }}>
      <Button ref={(el: HTMLButtonElement | null) => { self.current = el; ref(el); }} variant={BUTTON[props.variant ?? 'default'] ?? 'tinted'} aria-disabled={blocked || undefined} aria-describedby={ids(described, reason ? why : undefined)} {...aria}
        style={flush ? { paddingInline: 8, marginInlineStart: -8, maxWidth: 'calc(100% + 8px)', justifyContent: 'flex-start' } : undefined}
        onClick={(e) => {
          if (blocked) { e.preventDefault(); e.stopPropagation(); }
          inPress(e.nativeEvent, () => { if (blocked) refuse(); else void props.action?.(); });
        }}>
        <InButtonContext.Provider value={true}>{props.child ? buildChild(props.child) : null}</InButtonContext.Provider>
      </Button>
      {reason && (tried ? <Text id={why} variant="footnote" tone="secondary">{reason}</Text> : <VisuallyHidden id={why}>{reason}</VisuallyHidden>)}
      {blocked && <VisuallyHidden aria-live="polite">{said && <span key={attempt}>{said}</span>}</VisuallyHidden>}
      {describe}
    </span>
  );
}
const FOCUSABLE = 'input:not([type="hidden"]), textarea, select, button, [tabindex]:not([tabindex="-1"])';

/* ---- TextField: shortText, longText (multi-line), number and obscured. v0.9.1's `validationRegexp` is checked here,
   as the catalog asks of the renderer: only a pattern whose work is bounded (patterns.ts), on text of a bounded
   length (longer text fails the check), so an agent's pattern cannot stall the page. */
export function A2uiTextField(r: Rendered<{ label?: unknown; value?: unknown; setValue?: (v: string) => void; placeholder?: unknown; variant?: string; validationRegexp?: string }>) {
  const { props } = r;
  const env = useEnv(), say = useSaid(r);
  const label = say('label', props.label), placeholder = say('placeholder', props.placeholder);
  /* with no label at all, the browser names a field by its placeholder */
  const { ref, aria, described, describe } = useAgentName<HTMLInputElement & HTMLTextAreaElement>(r, label ?? '', placeholder?.trim() ? undefined : 'TextField');
  const value = say('value', props.value) ?? '';
  const source = props.validationRegexp;
  const safe = useMemo(() => (source ? safePattern(source) : undefined), [source]);
  const told = useRef('');
  useEffect(() => {
    if (safe !== null || !source || told.current === source) return;
    told.current = source;
    env.warn({ code: 'refused-pattern', componentId: r.context.componentModel.id, message: `A validationRegexp was not used: its work is not bounded (${source.slice(0, 80)}).` });
  });
  const mismatch = safe && value && (value.length > MAX_TEXT || !safe.test(value)) ? ['format' as const] : [];
  const fe = useFieldErrors(r, mismatch);
  /* Satin's field writes its error with the id `<id>-help`; the agent's description is added to it, not put over it */
  const fieldId = useId();
  const common = {
    id: fieldId, label, value, error: fe.error, placeholder, ...aria,
    onFocus: fe.onFocus, onBlur: fe.onBlur, 'aria-describedby': ids(described, fe.error ? `${fieldId}-help` : undefined),
  };
  /* the field's weight and width go on one box around it and its description (Satin's TextField puts `style` on the
     input itself, inside the field's own box) */
  const box = fieldBox(r, useSlot(r));
  return (
    <div ref={fe.host} style={{ display: 'flex', flexDirection: 'column', ...box }}>
      {props.variant === 'longText'
        ? <TextField {...common} multiline ref={ref} onChange={(e) => props.setValue?.(e.target.value)} />
        : <TextField {...common} ref={ref} type={props.variant === 'obscured' ? 'password' : 'text'}
          inputMode={props.variant === 'number' ? 'decimal' : undefined} onChange={(e) => props.setValue?.(e.target.value)} />}
      {describe}
    </div>
  );
}

export function A2uiCheckBox(r: Rendered<{ label?: unknown; value?: unknown; setValue?: (v: boolean) => void }>) {
  const { props } = r;
  const label = useSaid(r)('label', props.label) ?? '';
  const { ref, aria, described, describe } = useAgentName<HTMLInputElement>(r, label, 'CheckBox');
  const fe = useFieldErrors(r);
  return (
    <Stack ref={fe.host} gap={1} style={grow(props.weight)} onFocus={fe.onFocus} onBlur={fe.onBlur}>
      <Checkbox ref={ref} label={label} checked={!!props.value} onChange={(v) => props.setValue?.(v)} {...aria}
        aria-invalid={fe.invalid} aria-describedby={ids(described, fe.describedBy)} />
      {fe.message}{describe}
    </Stack>
  );
}

/* ---- Slider: the track moves in whole positions (v1.0 `steps` divisions of the range, otherwise 100), each mapped to
   a model value; so a range of any size, however small, moves, and the value written is exact at each position.
   v1.0's 4 steps over 0–100 move in 25s. With no `steps` (v0.9.1 has none), a scale of whole numbers gives whole
   values (the reference renderer's range input moves by 1): one position for each whole number when the bounds are
   100 or less apart (a rating of 1 to 5 moves 1, 2 … 5, not 1.04), and beyond that 100 positions, each at its nearest
   whole number (not every whole number can be reached there). A scale is one of whole numbers when both bounds are
   whole and more than 1 apart (0 to 1 is a share, and moves in hundredths), until a value with a fraction arrives (a
   temperature of 0.7 between 0 and 2): from then on, while its bounds stay, it keeps the 100 exact positions. A range
   of no width is shown disabled. What the agent sends is not trusted to be a number: a bound that is not a finite
   number is 0 or 100, `steps` that do not round to 1 or more are no steps, and a value that is neither a number nor
   a number written as text sits at the minimum. */
/* to 10 significant digits; the largest numbers round past what a number holds, and are shown as they are */
const shown = (v: number) => { const r = Number(v.toPrecision(10)); return String(Number.isFinite(r) ? r : v); };
const finite = (v: unknown, otherwise: number) => (typeof v === 'number' && Number.isFinite(v) ? v : otherwise);
/* a number, or text that reads as one; never converted otherwise (an object may refuse the conversion, and throw) */
const numeric = (v: unknown) => (typeof v === 'number' ? v : typeof v === 'string' && v.trim() ? Number(v) : NaN);
export function A2uiSlider(r: Rendered<{ label?: unknown; min?: number; max?: number; value?: unknown; setValue?: (v: number) => void; steps?: number }>) {
  const { props } = r;
  const id = useId(), min = finite(props.min, 0), max = finite(props.max, 100);
  const label = useSaid(r)('label', props.label) ?? '';
  const { ref, aria, described, describe } = useAgentName<HTMLDivElement>(r, label, 'Slider');
  const fe = useFieldErrors(r);
  /* bounds too far apart to subtract (their difference overflows) are a range of no width: it has no positions */
  const apart = max - min, width = Number.isFinite(apart) ? apart : 0;
  const steps = Math.round(finite(props.steps, 0));
  const given = numeric(props.value), value = Number.isFinite(given) ? given : min;
  /* only the agent's value (or the model's) has a fraction on a scale of whole numbers: this slider writes none there,
     so the positions never change under the hand */
  const [seen, setSeen] = useState({ min, max, fractions: false });
  const fraction = Number.isFinite(given) && !Number.isInteger(given);
  /* for the scale it arrived on: other bounds are another scale, and start again from the value they come with */
  const fractions = seen.min === min && seen.max === max ? seen.fractions || fraction : fraction;
  if (seen.min !== min || seen.max !== max || seen.fractions !== fractions) setSeen({ min, max, fractions });
  const whole = !(steps >= 1) && !fractions && Number.isInteger(min) && Number.isInteger(max) && width >= 2;
  const n = steps >= 1 ? steps : whole && width <= 100 ? width : 100;
  /* exact at each position; where the product is too large to hold (bounds near the largest number), the same share
     of the width taken the other way round */
  const toValue = (p: number) => {
    const across = (width * p) / n, v = p >= n ? max : min + (Number.isFinite(across) ? across : width * (p / n));
    return whole ? Math.round(v) : v;
  };
  const pos = width > 0 ? Math.round(((Math.min(max, Math.max(min, value)) - min) / width) * n) : 0;
  const slot = useSlot(r);
  return (
    <Stack ref={fe.host} gap={1} style={fieldBox(r, slot)} onFocus={fe.onFocus} onBlur={fe.onBlur}>
      {label && <span id={id} className="sg-field__label">{label}</span>}
      <Slider ref={ref} aria-labelledby={label && !aria['aria-label'] ? id : undefined} {...aria} min={0} max={n} step={1} disabled={!(width > 0)}
        aria-invalid={fe.invalid} aria-describedby={ids(described, fe.describedBy)}
        value={pos} format={(p) => shown(toValue(p))} onChange={(p) => props.setValue?.(toValue(p))} />
      {fe.message}{describe}
    </Stack>
  );
}

/* ---- ChoicePicker: the value is a list of strings in both modes ([value] when only one may be chosen).
   checkbox style → radio buttons (one) or a choice list (many); chips → chips, with the radio pattern when only one
   may be chosen (one tab stop, arrow keys choose). `filterable` adds a field that filters by label, case-insensitive;
   a chosen option the filter hides stays chosen. */
type Option = { label?: unknown; value: string };
/** whether a segment rail fits: measured (without layout it is 0), no wider than the room, and no name cut short */
export function fitsRail({ rail, available, cut }: { rail: number; available: number; cut: boolean }): boolean {
  return rail > 0 && available > 0 && !cut && rail <= available;
}
export function A2uiChoicePicker(r: Rendered<{ label?: unknown; variant?: string; options?: Option[]; value?: unknown; setValue?: (v: string[]) => void; displayStyle?: string; filterable?: boolean }>) {
  const { props } = r;
  const env = useEnv(), labelId = useId(), say = useSaid(r);
  const label = say('label', props.label) ?? '';
  const { aria, described, describe } = useAgentName<HTMLElement>(r, label, props.options?.length ? 'ChoicePicker' : undefined);
  const fe = useFieldErrors(r);
  const one = props.variant !== 'multipleSelection';
  const chosen = (Array.isArray(props.value) ? props.value : props.value === '' ? [] : [props.value]).map((v) => say('value', v)).filter((v) => v !== undefined);
  const [query, setQuery] = useState('');
  const all = (props.options ?? []).map((o) => { const own = asText(o.value) ?? ''; return { value: own, label: say('options', o.label) ?? own }; });
  const q = props.filterable ? query.trim().toLocaleLowerCase() : '';
  const shown = q ? all.filter((o) => o.label.toLocaleLowerCase().includes(q)) : all;
  const visible = new Set(shown.map((o) => o.value));
  const hidden = chosen.filter((c) => !visible.has(c));
  /* the value this picker wrote itself, until the binder hands it back */
  const mine = useRef<string | null>(null);
  const set = (v: string[]) => { mine.current = JSON.stringify(v); props.setValue?.(v); };
  /* a short choice of one (2–4 options, no filter) is drawn as Satin's segmented control when its rail fits the
     room and the agent's value is one of the options (a segment rail always shows one chosen). Decided when the agent
     sends the options or a value, and when the room changes; never by the user's own pick, so the controls do not
     change under the hand. Measured with a hidden rail in the real styles; unmeasured (the server, no layout), chips. */
  const candidate = one && props.displayStyle === 'chips' && !props.filterable && all.length >= 2 && all.length <= 4;
  const host = useRef<HTMLDivElement>(null), probe = useRef<HTMLDivElement>(null), refocus = useRef(false), agentMatch = useRef(false);
  const [segment, setSegment] = useState(false);
  const valKey = JSON.stringify(chosen), optKey = JSON.stringify(all);
  /* the room the rail has: in a Column the picker takes the Column's width, and weighted in a Row it has its own
     share (which it does not share again with its siblings), so its own box; elsewhere its nearest box */
  const slot = useSlot(r);
  const room = () => { if (slot.inColumn || props.weight) return host.current; let b = host.current?.parentElement ?? null; while (b && getComputedStyle(b).display === 'contents') b = b.parentElement; return b; };
  const decide = () => {
    const p = probe.current;
    const cut = !!p && [...p.querySelectorAll<HTMLElement>('.sg-segmented__label')].some((e) => e.scrollWidth > e.clientWidth + 1);
    const next = candidate && agentMatch.current && !!p && fitsRail({ rail: p.offsetWidth, available: room()?.clientWidth ?? 0, cut });
    setSegment((was) => { const h = host.current; if (was !== next && h && h.contains((h.getRootNode() as Document | ShadowRoot).activeElement)) refocus.current = true; return next; });
  };
  /* the agent's match is read again when the value is not the one this picker wrote, and whenever the options change
     (a press on the chosen option writes the same value, so nothing comes back to clear `mine`) */
  const seenOpt = useRef(optKey);
  useLayoutEffect(() => {
    if (mine.current !== valKey || seenOpt.current !== optKey) agentMatch.current = all.some((o) => o.value === chosen[0]);
    seenOpt.current = optKey;
    mine.current = null;
    decide();
  }, [valKey, optKey, candidate]);   // eslint-disable-line react-hooks/exhaustive-deps
  useLayoutEffect(() => {
    const b = room();
    if (!candidate || !b || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => decide());
    ro.observe(b);
    return () => ro.disconnect();
  }, [candidate]);   // eslint-disable-line react-hooks/exhaustive-deps
  /* switched while the focus was in it: the focus goes to the chosen one in the new controls */
  useLayoutEffect(() => {
    if (!refocus.current) return;
    refocus.current = false;
    (host.current?.querySelector<HTMLElement>('[role="radio"][aria-checked="true"]') ?? host.current?.querySelector<HTMLElement>('[role="radio"]'))?.focus();
  }, [segment]);
  const filter = props.filterable && (
    <div lang={env.wordLang('filter')}><SearchField label={env.words.filter} value={query} onChange={(e) => setQuery(e.target.value)} clearable onClear={() => setQuery('')} /></div>
  );
  /* a filter that empties the list says so where the focus stays (the search field): in a polite status, mounted with
     the filter so that a change of its text is announced (WCAG 4.1.3). The note that shows the same words is then
     hidden from screen readers, so they meet it once */
  const none = q !== '' && shown.length === 0, noneLang = env.wordLang('noMatches');
  /* the agent takes the filter away: what was typed in it goes too, so a filter given again starts empty, and its
     status with it */
  useEffect(() => { if (!props.filterable) setQuery(''); }, [props.filterable]);
  const status = props.filterable && <VisuallyHidden role="status" lang={noneLang}>{none ? env.words.noMatches : ''}</VisuallyHidden>;
  const empty = shown.length === 0 && <Text variant="footnote" tone="secondary" lang={noneLang} aria-hidden={none || undefined}>{env.words.noMatches}</Text>;
  const named = { 'aria-labelledby': label && !aria['aria-label'] ? labelId : undefined, ...aria, 'aria-invalid': fe.invalid, 'aria-describedby': ids(described, fe.describedBy) };
  let body;
  if (segment) {
    body = <SegmentedControl {...named} options={all.map((o) => ({ value: o.value, label: o.label }))} value={chosen[0]} onChange={(x) => set([x])} />;
  } else if (props.displayStyle === 'chips') {
    body = one ? <ChipGroup options={shown} value={chosen[0] ?? null} onChange={(v) => set([v])} {...named} /> : (
      <div role="group" {...named} style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
        {shown.map((o) => <Chip key={o.value} selected={chosen.includes(o.value)} onSelectedChange={(on) => set(on ? [...chosen, o.value] : chosen.filter((v) => v !== o.value))}>{o.label}</Chip>)}
      </div>
    );
  } else if (one) {
    body = (
      /* (none chosen is '', which may be an option's own value: each option's is marked) */
      <RadioGroup value={chosen.length ? `=${chosen[0]}` : ''} onChange={(v) => set([v.slice(1)])} aria-label={aria['aria-label'] ?? (label || undefined)}>
        {shown.map((o) => <Radio key={o.value} value={`=${o.value}`} label={o.label} />)}
      </RadioGroup>
    );
  } else {
    /* the list sees only what it shows; the choices the filter hides are added back once */
    body = <ChoiceList multiple aria-label={aria['aria-label'] ?? label} options={shown.map((o) => ({ value: o.value, label: o.label }))}
      value={chosen.filter((c) => visible.has(c))} onChange={(v: string[]) => set([...hidden, ...v])} />;
  }
  /* radio buttons and the choice list name themselves; the error and the description reach them through a group
     around them, which takes no name of its own (one name, announced once) */
  if (props.displayStyle !== 'chips' && !segment) body = <div role="group" aria-invalid={fe.invalid} aria-describedby={ids(described, fe.describedBy)}>{body}</div>;
  return (
    <Stack ref={(el: HTMLDivElement | null) => { host.current = el; fe.host(el); }} gap={2} style={{ position: 'relative', ...fieldBox(r, slot) }} onFocus={fe.onFocus} onBlur={fe.onBlur}>
      {label && <span id={labelId} className="sg-field__label">{label}</span>}
      {filter}{status}{shown.length ? body : empty}
      {candidate && (
        /* the rail is drawn at its own width inside an empty box, so a rail wider than the picker adds nothing to the
           scrolling area around it */
        <div data-a2ui-probe="" aria-hidden="true" inert
          style={{ position: 'absolute', insetInlineStart: 0, top: 0, width: 0, height: 0, overflow: 'hidden', visibility: 'hidden', pointerEvents: 'none' }}>
          <div ref={probe} className="sg-segmented" style={{ width: 'max-content' }}>
            {all.map((o) => <span key={o.value} className="sg-segmented__item"><span className="sg-segmented__label" data-label={o.label}>{o.label}</span></span>)}
          </div>
        </div>
      )}
      {fe.message}{describe}
    </Stack>
  );
}

/* ---- DateTimeInput: date → DatePicker, time → TimePicker, both → the two side by side writing one ISO 8601 value.
   With neither flag the field is date-only, as the reference renderer has it. What the user did not touch (seconds,
   an offset) is kept as it came. A value is compared with `min` and `max` as an instant when both carry an offset,
   and otherwise as text with the time filled to seconds (so 09:30 meets a 09:30:00 minimum). The calendar's limits
   are the bounds' days in the value's terms (see boundDay), not the device's. A half of a combined value is kept
   until the other half is chosen, for the value it was chosen against: another value, once the field is drawn with
   it, drops it for good. A whole value outside the bounds is not written, and says so. */
const pad = (n: number) => String(n).padStart(2, '0');
const isoDate = (d: Date) => `${String(d.getFullYear()).padStart(4, '0')}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
/* a local day; the year set as it is (given to the Date constructor, a year below 100 is taken as one of the 1900s) */
const dayOf = (y: number, m: number, d: number) => { const day = new Date(0); day.setFullYear(y, m, d); day.setHours(0, 0, 0, 0); return day; };
function split(v: string) {
  const m = /^(\d{4}-\d{2}-\d{2})?(?:T?(\d{2}:\d{2}))?(.*)$/.exec(v.trim()) ?? [];
  return { date: m[1] ?? '', time: m[2] ?? '', rest: m[3] ?? '' };
}
const asDate = (s: string) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s); return m ? dayOf(+m[1], +m[2] - 1, +m[3]) : undefined; };
/* a time (T and its hours and minutes) with an offset at the very end. Looked for apart, the end first: in one pattern
   a long text of times with no offset is read again from each of them */
const zoned = (s: string) => { const end = /(?:Z|[+-]\d{2}:?\d{2})$/.exec(s.slice(-6)); return !!end && /T\d{2}:\d{2}/.test(s.slice(0, s.length - end[0].length)); };
/* a time written to the minute gets its seconds, so times of either precision compare as text */
const seconds = (s: string) => s.replace(/(^|T)(\d{2}:\d{2})(?!:\d)/, '$1$2:00');
/* the offset a time ends with, in minutes east of UTC; undefined when it ends with none */
const offsetIn = (s: string) => { const m = /(?:(Z)|([+-])(\d{2}):?(\d{2}))$/.exec(s); return !m ? undefined : m[1] ? 0 : (m[2] === '-' ? -1 : 1) * (Number(m[3]) * 60 + Number(m[4])); };
/** the calendar day a bound falls on for the value being edited, whose date is read and written as its own text. When
    both carry an offset they are compared as instants, so it is the day of the bound's instant in the value's offset
    (`offset`, in minutes east of UTC); otherwise they are compared as text, so it is the bound's date as written.
    Never the device's day: a day the value may fall on can be picked wherever the device is. */
export function boundDay(b: string, offset: number | undefined): Date | undefined {
  const at = offset !== undefined && zoned(b) ? new Date(Date.parse(b) + offset * 60_000) : undefined;
  return at && Number.isFinite(at.getTime()) ? dayOf(at.getUTCFullYear(), at.getUTCMonth(), at.getUTCDate()) : asDate(b);
}
/* a time to the second, with what comes before it, and its fraction */
const TIMED = /^((?:\d{4}-\d{2}-\d{2}T)?\d{2}:\d{2}:\d{2})(?:\.(\d+))?/;
/* which of two times has the larger fraction of a second, digit by digit (a Date holds three): below 0, 0 or above 0 */
const finer = (x: string, y: string) => { const of = (s: string) => TIMED.exec(seconds(s))?.[2] ?? '', a = of(x), b = of(y), n = Math.max(a.length, b.length), p = a.padEnd(n, '0'), q = b.padEnd(n, '0'); return p < q ? -1 : p > q ? 1 : 0; };
/** whether `value` is below (`below`) or above the bound */
export function against(value: string, bound: string, below: boolean): boolean {
  if (!bound) return false;
  /* as instants when both are one; with an offset no clock has (+99:00) either is text like any other */
  if (zoned(value) && zoned(bound)) { const a = Date.parse(value), b = Date.parse(bound); if (Number.isFinite(a) && Number.isFinite(b) && (a !== b || !finer(value, bound))) return below ? a < b : a > b;
    if (a === b) return below ? finer(value, bound) < 0 : finer(value, bound) > 0; }
  const b = seconds(bound), v = seconds(value), bt = TIMED.exec(b), vt = TIMED.exec(v);
  /* both to the second: then by the fraction of it, however many digits each is written with */
  if (bt && vt) {
    const n = Math.max(bt[2]?.length ?? 0, vt[2]?.length ?? 0), of = (m: RegExpExecArray) => `${m[1]}.${(m[2] ?? '').padEnd(n, '0')}`;
    return below ? of(vt) < of(bt) : of(vt) > of(bt);
  }
  const cut = v.slice(0, b.length);
  return below ? cut < b : cut > b;
}
export function A2uiDateTimeInput(r: Rendered<{ value?: unknown; setValue?: (v: string) => void; enableDate?: boolean; enableTime?: boolean; min?: unknown; max?: unknown; label?: unknown }>) {
  const { props } = r;
  const slot = useSlot(r);
  const env = useEnv(), say = useSaid(r);
  const label = say('label', props.label);
  const { aria, described, describe } = useAgentName<HTMLElement>(r, label ?? '');
  const time = !!props.enableTime, date = !!props.enableDate || !time;
  const both = date && time;
  const value = say('value', props.value) ?? '';
  const parts = split(value);
  const min = say('min', props.min) ?? '', max = say('max', props.max) ?? '';
  /* the half chosen so far, and a refused whole, for the value they were chosen against. Another value drops them for
     good, in the render that brings it: matched by text alone, they would come back when the value returns to what
     it was (an empty field the agent filled and then cleared again) */
  const [draft, setDraft] = useState<{ against: string; date?: string; time?: string; refused?: string }>({ against: value });
  /* a refusal holds for the range, and the halves, it was refused by: once they change the field shows the model's value
     again (what was refused is not written after all) */
  const range = `${min}|${max}|${date}|${time}`, over = draft.against !== value || (draft.refused !== undefined && draft.refused !== range);
  if (over) setDraft({ against: value });
  const own: typeof draft = over ? { against: value } : draft;
  const fe = useFieldErrors(r, own.refused ? ['range'] : []);
  const d = own.date ?? parts.date, t = own.time ?? parts.time;
  const write = (next: { date?: string; time?: string }) => {
    const nd = next.date ?? d, nt = next.time ?? t;
    if (both && (!nd || !nt)) { setDraft({ against: value, date: nd || undefined, time: nt || undefined }); return; }
    const out = both ? `${nd}T${nt}${parts.rest}` : date ? nd : `${nt}${parts.rest}`;
    if (against(out, min, true) || against(out, max, false)) { setDraft({ against: value, date: nd, time: nt, refused: range }); return; }
    setDraft({ against: out });
    props.setValue?.(out);
  };
  /* the offset the written value will carry: a date and time keeps the value's own, when the value is an instant (an
     offset no clock has, +99:00, is compared as text, like none); a date alone has none */
  const carried = both && zoned(value) && Number.isFinite(Date.parse(value)) ? offsetIn(parts.rest) : undefined;
  /* a date alone is refused on the day of a minimum that has a time (as text it comes before it), so the calendar
     starts a day later there: no day is offered that the field then refuses */
  const edge = (bound: string, below: boolean) => {
    const day = boundDay(bound, carried);
    if (!day || both || !against(isoDate(day), bound, below)) return day;
    const next = new Date(day); next.setDate(day.getDate() + (below ? 1 : -1));
    return next;
  };
  const dateLabel = both ? (label ?? env.words.date) : label;
  const timeLabel = both ? env.words.time : label;
  /* the agent's words in the agent's language, in the field and in its portalled panel (#425): a single picker's label
     and name are the agent's; of the two, only the date picker's label can be (the agent's name is the group's) */
  const agentLang = useContext(AgentLangContext);
  const dateLang = both ? (label ? agentLang : undefined) : agentLang, timeLang = both ? undefined : agentLang;
  /* a single picker carries the name, description and error itself (Satin's `error` links the message) */
  const single = { ...aria, error: fe.error, 'aria-describedby': described };
  /* the two share the line evenly, and each fills it where they stand one above the other (#610 R-126) */
  const half = both ? { flex: '1 1 140px', minWidth: 0 } : undefined;
  return (
    <Stack ref={fe.host} gap={1} style={fieldBox(r, slot)} onFocus={fe.onFocus} onBlur={fe.onBlur}>
      <Stack direction="row" gap={2} wrap role={both ? 'group' : undefined} aria-label={both ? aria['aria-label'] ?? label : undefined}
        aria-describedby={both ? ids(described, fe.describedBy) : undefined} aria-invalid={both ? fe.invalid : undefined}>
        {date && <DatePicker style={half} label={dateLabel} labelLang={dateLang} locale={env.locale} value={asDate(d) ?? null} min={edge(min, true)} max={edge(max, false)}
          onChange={(x) => write({ date: isoDate(x) })} {...(both ? {} : single)} />}
        {time && <TimePicker style={half} label={timeLabel} labelLang={timeLang} locale={env.locale} value={t || null} onChange={(x) => write({ time: x })} {...(date ? {} : single)} />}
      </Stack>
      {both && fe.message}{describe}
    </Stack>
  );
}
