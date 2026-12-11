/* Plan, Sources, CitedText and Log of the Satin catalog v1 (#408): the agent's own work beside its answer, drawn with
   TaskList, SourceList, Citation and LogView. They read their data as Table, Facts and Stat do (components.tsx): a
   bound value through its path, checked by a check of its own that builds a detached projection of it; missing data
   shows the loading state, data of another shape keeps the last good drawing and is reported once per shape, valid
   data draws again. Nothing in them is sent back to the agent: following a log, searching, copying and opening a
   citation are local.
   A source's link is not kept with the data: the last good projection keeps the source's `url` as written, and the
   address drawn is worked out from it under the app's current URL policy at every render, so a policy that withdraws
   a link takes it out even while the latest data is of another shape. */
import { Component, Fragment, useContext, useId, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode, type RefObject } from 'react';
import { Citation, LogView, SourceList, TaskItem, TaskList, Text, type Source, type SourceLinkProps, type TaskStatus } from '@satin-glass/react';
import { AgentLangContext, grow, InButtonContext, InTriggerContext, SurfaceIdContext, useAgentName, useEnv, type Rendered } from '../components/shared';
import { linkUrl } from '../urls';
import { all, box, Placeholder, placeOf, useBound, useChecked, written } from './components';
import { describe, isRecord, MISSING, ok, parseDay, text, wrong, write, type Checked, type Place } from './format';
import { MAX_LOG_LINES, STEP_STATUSES } from './schema';

/* ---- the checks of resolved data: the wire's rules for each record, read from its own fields; a list dense (web_core
   leaves a hole where a write skips an index) */
/* a record as the wire has one: a plain object (the data model and the wire hold only those), with no field but `keys` */
const plain = (v: unknown): v is Record<string, unknown> => {
  if (!isRecord(v)) return false;
  const proto = Object.getPrototypeOf(v);
  return proto === Object.prototype || proto === null;
};
const only = (v: Record<string, unknown>, keys: ReadonlySet<string>) => Object.keys(v).every((k) => keys.has(k));
const has = (list: unknown[], i: number) => Object.prototype.hasOwnProperty.call(list, i);
const finite = (n: unknown) => typeof n === 'number' && Number.isFinite(n);
const count = (n: number) => new Intl.NumberFormat('en').format(n);

export type Step = { id: string; title: string; status: TaskStatus; description?: string; startedAt?: number; endedAt?: number };
const STEP_KEYS = new Set(['id', 'title', 'status', 'description', 'startedAt', 'endedAt']);
const KNOWN = new Set<string>(STEP_STATUSES);
/** a Plan's steps: each { id, title, status?, description?, startedAt?, endedAt? }, its id a string not empty and
    unique in the list. A status left out is pending; a string the catalog does not list is drawn as unknown */
export function checkSteps(v: unknown): Checked<Step[]> {
  if (v === undefined || v === null) return MISSING;
  if (!Array.isArray(v)) return wrong('steps', `its steps must be a list, not ${describe(v)}`);
  const out: Step[] = [], seen = new Set<string>();
  for (let i = 0; i < v.length; i++) {
    const n = i + 1;
    if (!has(v, i)) return wrong('step-hole', `step ${n} is missing: the list has a hole`);
    const s: unknown = v[i];
    if (!plain(s)) return wrong('step', `step ${n} is not a record`);
    if (!only(s, STEP_KEYS)) return wrong('step-field', `step ${n} has a field the catalog does not define (it takes id, title, status, description, startedAt and endedAt)`);
    const { id, title, status, description, startedAt, endedAt } = s;
    if (typeof id !== 'string' || !id) return wrong('step-id', `step ${n} has no id (a string, not empty)`);
    if (seen.has(id)) return wrong('step-id-twice', `two steps have the id ${describe(id)}`);
    seen.add(id);
    if (typeof title !== 'string' || !title) return wrong('step-title', `step ${n}'s title must be a string, not empty`);
    if (status !== undefined && typeof status !== 'string') return wrong('step-status', `step ${n}'s status must be a string, not ${describe(status)}`);
    if (description !== undefined && typeof description !== 'string') return wrong('step-description', `step ${n}'s description must be a string, not ${describe(description)}`);
    if (startedAt !== undefined && !finite(startedAt)) return wrong('step-startedAt', `step ${n}'s startedAt must be a finite number of milliseconds, not ${describe(startedAt)}`);
    if (endedAt !== undefined && !finite(endedAt)) return wrong('step-endedAt', `step ${n}'s endedAt must be a finite number of milliseconds, not ${describe(endedAt)}`);
    out.push({
      id, title, status: status === undefined ? 'pending' : KNOWN.has(status) ? status as TaskStatus : 'unknown',
      description: description as string | undefined, startedAt: startedAt as number | undefined, endedAt: endedAt as number | undefined,
    });
  }
  return ok(out);
}

export type SourceData = { id: string; title: string; url?: string; site?: string; snippet?: string; date?: string };
const SOURCE_KEYS = new Set(['id', 'title', 'url', 'site', 'snippet', 'date']);
/** the sources of an answer: each { id, title, url?, site?, snippet?, date? }, its id a string not empty and unique in
    the list, its date a calendar day that exists */
export function checkSources(v: unknown): Checked<SourceData[]> {
  if (v === undefined || v === null) return MISSING;
  if (!Array.isArray(v)) return wrong('sources', `its sources must be a list, not ${describe(v)}`);
  const out: SourceData[] = [], seen = new Set<string>();
  for (let i = 0; i < v.length; i++) {
    const n = i + 1;
    if (!has(v, i)) return wrong('source-hole', `source ${n} is missing: the list has a hole`);
    const s: unknown = v[i];
    if (!plain(s)) return wrong('source', `source ${n} is not a record`);
    if (!only(s, SOURCE_KEYS)) return wrong('source-field', `source ${n} has a field the catalog does not define (it takes id, title, url, site, snippet and date)`);
    const { id, title, url, site, snippet, date } = s;
    if (typeof id !== 'string' || !id) return wrong('source-id', `source ${n} has no id (a string, not empty)`);
    if (seen.has(id)) return wrong('source-id-twice', `two sources have the id ${describe(id)}`);
    seen.add(id);
    if (typeof title !== 'string' || !title) return wrong('source-title', `source ${n}'s title must be a string, not empty`);
    for (const [k, x] of [['url', url], ['site', site], ['snippet', snippet]] as const) {
      if (x !== undefined && typeof x !== 'string') return wrong(`source-${k}`, `source ${n}'s ${k} must be a string, not ${describe(x)}`);
    }
    if (date !== undefined && !Number.isFinite(parseDay(date))) return wrong('source-date', `source ${n}'s date must be a calendar day written YYYY-MM-DD, not ${describe(date)}`);
    out.push({ id, title, url: url as string | undefined, site: site as string | undefined, snippet: snippet as string | undefined, date: date as string | undefined });
  }
  return ok(out);
}

export type Frame = { firstLine: number; lines: string[] };
const FRAME_KEYS = new Set(['firstLine', 'lines']);
const BREAK = /[\r\n]/;
/** a Log's frame: { firstLine?, lines }, at most 10,000 lines, each a string without a line break; firstLine a
    positive safe integer (default 1), the last line's number a safe integer too. Its lines are copied */
export function checkLog(v: unknown): Checked<Frame> {
  if (v === undefined || v === null) return MISSING;
  if (!plain(v)) return wrong('log', `its log must be a record { firstLine?, lines }, not ${describe(v)}`);
  if (!only(v, FRAME_KEYS)) return wrong('log-field', 'its log has a field the catalog does not define (it takes firstLine and lines)');
  const { firstLine = 1, lines } = v;
  if (!Array.isArray(lines)) return wrong('log-lines', `its log's lines must be a list, not ${describe(lines)}`);
  if (lines.length > MAX_LOG_LINES) return wrong('log-cap', `its log holds ${count(lines.length)} lines, more than the ${count(MAX_LOG_LINES)} a Log takes`);
  if (typeof firstLine !== 'number' || !Number.isSafeInteger(firstLine) || firstLine < 1) return wrong('log-first', `its log's firstLine must be a positive whole number, not ${describe(firstLine)}`);
  if (lines.length - 1 > Number.MAX_SAFE_INTEGER - firstLine) return wrong('log-first', 'its log\'s last line number is past the largest safe integer');
  const out = new Array<string>(lines.length);
  for (let i = 0; i < lines.length; i++) {
    if (!has(lines, i)) return wrong('log-hole', `line ${i + 1} of its log is missing: the list has a hole`);
    const l: unknown = lines[i];
    if (typeof l !== 'string') return wrong('log-line', `line ${i + 1} of its log is not a string`);
    if (BREAK.test(l)) return wrong('log-break', `line ${i + 1} of its log holds a line break`);
    out[i] = l;
  }
  return ok({ firstLine, lines: out });
}

/* ---- names: the text a Satin control shows that this package does not hold (SourceList's heading, LogView's title
   when the agent gave none), read from the page after each render */
function useTextOf(box: RefObject<HTMLElement | null>, selector: string): string | undefined {
  const [shown, setShown] = useState<string | undefined>(undefined);
  useLayoutEffect(() => { setShown(box.current?.querySelector(selector)?.textContent?.trim() || undefined); });
  return shown;
}

/* ---- Plan → TaskList */
export function A2uiSatinPlan(r: Rendered<{ label?: unknown; steps?: unknown }>) {
  const { props } = r;
  const env = useEnv(), labelId = useId();
  const label = text(props.label, 'its label');
  const list = useBound(r, 'steps', props.steps);
  const steps = useMemo(() => checkSteps(list), [list]);
  const whole = all([label, steps]);
  const { value, loading } = useChecked(r, whole.state === 'ok' && label.state === 'ok' && steps.state === 'ok' ? ok({ label: label.value, steps: steps.value }) : whole as Checked<never>);
  const shownLabel = value?.label ?? (label.state === 'ok' ? label.value : undefined);
  const { aria, described, describe: description } = useAgentName<HTMLDivElement>(r, shownLabel ?? '');
  if (shownLabel === undefined) return <Placeholder />;
  return (
    <div style={box} aria-busy={loading || undefined}>
      <Text id={labelId} as="div" variant="headline">{shownLabel}</Text>
      {loading || !value ? <Placeholder /> : (
        <TaskList aria-labelledby={aria['aria-label'] ? undefined : labelId} aria-label={aria['aria-label']} aria-describedby={described} locale={env.locale}>
          {/* keyed by the step's id: a status change keeps the row, its motion and the focus around it */}
          {value.steps.map((s) => (
            <TaskItem key={s.id} title={s.title} status={s.status} description={s.description} startedAt={s.startedAt} endedAt={s.endedAt} clockOffset={env.clockOffset} />
          ))}
        </TaskList>
      )}
      {description}
    </div>
  );
}

/* ---- the links of the sources */
/* whether the document's base is known: not on the server, nor in the render that hydrates */
const never = () => () => {};
const useBased = () => useSyncExternalStore(never, () => true, () => false);

/* the refusals already told, per surface (its data model), by source id: each destination refused (the absolute URL
   it resolved to), and apart from those each input that is not a URL at all. Told once, by the first of the surface's
   Sources and CitedTexts to draw it, until that destination is approved again */
type Told = { at: Set<string>; unparsed: Set<string> };
const told = new WeakMap<object, Map<string, Told>>();
const NO_MODEL = {};
/** each source's approved address (by id), worked out under the app's current policy at every render (the policy
    may answer differently while its function stays the same); a refusal reported once, after the commit */
function useLinks(r: Rendered<unknown>, list: SourceData[] | undefined): Map<string, string | undefined> {
  const env = useEnv(), surfaceId = useContext(SurfaceIdContext), based = useBased();
  const id = r.context.componentModel.id, model = r.context.dataContext?.dataModel ?? NO_MODEL;
  const checked = (list ?? []).map((s) => ({ s, at: s.url === undefined ? undefined : linkUrl(s.url, env.allowUrl, based) }));
  useLayoutEffect(() => {
    let bySource = told.get(model);
    if (!bySource) told.set(model, (bySource = new Map()));
    for (const { s, at } of checked) {
      if (!at || 'later' in at) continue;
      let said = bySource.get(s.id);
      if (!said) bySource.set(s.id, (said = { at: new Set(), unparsed: new Set() }));
      if ('href' in at) { said.at.delete(at.href); continue; }
      const seen = at.url === undefined ? said.unparsed : said.at, key = at.url ?? s.url!;
      if (seen.has(key)) continue;
      seen.add(key);
      env.warn({ code: 'refused-url', surfaceId, componentId: id, message: `The URL of source '${s.id}' was refused: ${at.refused}. Its title is shown as text.` });
    }
  });
  return new Map(checked.map(({ s, at }) => [s.id, at && 'href' in at ? at.href : undefined]));
}

/* a source's link opens in a new tab, as the basic catalog's openUrl does */
const LINK: SourceLinkProps = { target: '_blank', rel: 'noopener noreferrer' };
/* a source as Satin draws it: its approved address only, its date written in the session's locale. What the agent
   wrote (the title, linked or not, the site's name and the snippet) is marked with the agent's language: in the list,
   whose built-in heading and new-tab notice say the session's language, and in a citation's card, portalled out of
   the surfaces and marked with the session's locale (Citation's `locale`) for its date */
function sourceOf(s: SourceData, href: string | undefined, place: Place, lang?: string): Source {
  const day = s.date === undefined ? undefined : write(s.date, { kind: 'date' }, place);
  return {
    id: s.id, title: s.title, url: href, site: s.site, snippet: s.snippet, lang,
    date: day?.ok && day.text ? <time dateTime={s.date}>{day.text}</time> : undefined,
  };
}

/* ---- Sources → SourceList */
export function A2uiSatinSources(r: Rendered<{ sources?: unknown }>) {
  const env = useEnv(), lang = useContext(AgentLangContext);
  const list = useBound(r, 'sources', r.props.sources);
  const checked = useMemo(() => checkSources(list), [list]);
  const { value, loading } = useChecked(r, checked);
  const links = useLinks(r, value);
  const place = useMemo(() => placeOf(env), [env]);
  const sources = useMemo(() => (value ?? []).map((s) => sourceOf(s, links.get(s.id), place, lang)), [value, links, place, lang]);
  const at = useRef<HTMLDivElement>(null);
  /* the heading SourceList writes in the session's language: the agent's label names the list when it holds it */
  const heading = useTextOf(at, '.sg-sources__title');
  const { aria, described, describe: description } = useAgentName<HTMLDivElement>(r, heading ?? '');
  if (loading) return <Placeholder lines={2} />;
  return (
    <div ref={at} role={described ? 'group' : undefined} aria-describedby={described} style={{ minWidth: 0 }}>
      <SourceList sources={sources} locale={env.locale} linkProps={LINK} aria-label={aria['aria-label']} />
      {description}
    </div>
  );
}

/* ---- CitedText → text with Citations */
/* When the app withdraws the link of a source whose card holds the focus on it, the link becomes text and the focus
   would fall to the page: it goes to the card instead. Read before the commit (a class component's snapshot, taken
   before the link is replaced), moved after it */
class KeepFocus extends Component<{ linked: boolean; chip: RefObject<HTMLButtonElement | null>; children: ReactNode }> {
  getSnapshotBeforeUpdate(before: { linked: boolean }): HTMLElement | null {
    if (!before.linked || this.props.linked) return null;
    const chip = this.props.chip.current, doc = chip?.ownerDocument;
    const card = (chip?.getAttribute('aria-controls') ?? '').split(/\s+/).map((id) => (id ? doc!.getElementById(id) : null)).find((e) => e?.getAttribute('role') === 'dialog');
    const at = doc?.activeElement;
    return card && at && at !== card && card.contains(at) ? card : null;
  }
  componentDidUpdate(_: unknown, __: unknown, card: HTMLElement | null) {
    if (card?.isConnected && !card.contains(card.ownerDocument.activeElement)) card.focus({ preventScroll: true });
  }
  render() { return this.props.children; }
}

function Cite({ n, source, locale }: { n: number; source: Source; locale: string }) {
  const chip = useRef<HTMLButtonElement>(null);
  return (
    <KeepFocus linked={source.url !== undefined} chip={chip}>
      <Citation ref={chip} index={n} source={source} locale={locale} linkProps={LINK} />
    </KeepFocus>
  );
}

type Run = string | { sourceId: string };
const runsOf = (v: unknown): Run[] => (Array.isArray(v) ? v.filter((x): x is Run => typeof x === 'string' || (isRecord(x) && typeof x.sourceId === 'string')) : []);

export function A2uiSatinCitedText(r: Rendered<{ sources?: unknown; runs?: unknown }>) {
  const { props } = r;
  const env = useEnv(), surfaceId = useContext(SurfaceIdContext), lang = useContext(AgentLangContext);
  const inButton = useContext(InButtonContext), inTrigger = useContext(InTriggerContext);
  const id = r.context.componentModel.id;
  const list = useBound(r, 'sources', props.sources);
  const checked = useMemo(() => checkSources(list), [list]);
  /* the text is drawn at once; only the markers wait for the sources */
  const { value } = useChecked(r, checked);
  const links = useLinks(r, value);
  const place = useMemo(() => placeOf(env), [env]);
  const byId = useMemo(() => new Map((value ?? []).map((s, i) => [s.id, { n: i + 1, source: sourceOf(s, links.get(s.id), place, lang) }])), [value, links, place, lang]);
  const runs = useMemo(() => runsOf(props.runs), [props.runs]);
  /* a citation of a source the sources do not hold, once they have arrived: told once per ID while this is mounted */
  const said = useRef(new Set<string>());
  useLayoutEffect(() => {
    if (!value) return;
    for (const run of runs) {
      if (typeof run === 'string' || byId.has(run.sourceId) || said.current.has(run.sourceId)) continue;
      said.current.add(run.sourceId);
      env.warn({ code: 'unknown-ref', surfaceId, componentId: id, message: `Component '${id}' cites the source '${run.sourceId}', which its sources do not hold; the citation is shown as "[?]".` });
    }
  });
  /* each marker keyed by its source and its occurrence: a reorder of the sources changes its number, not its node.
     Inside a button or a dialog's trigger, which is pressed as a whole, a marker is text: a button may not hold one */
  const asText = inButton || inTrigger;
  const seen = new Map<string, number>();
  const parts = runs.map((run, i) => {
    if (typeof run === 'string') return <Fragment key={`t${i}`}>{run}</Fragment>;
    const k = (seen.get(run.sourceId) ?? 0) + 1;
    seen.set(run.sourceId, k);
    const key = `c${k}:${run.sourceId}`, hit = byId.get(run.sourceId);
    if (!hit) return <Fragment key={key}>[?]</Fragment>;
    if (asText) return <Fragment key={key}>[{hit.n}]</Fragment>;
    return <Cite key={key} n={hit.n} source={hit.source} locale={env.locale} />;
  });
  const style = { ...grow((props as { weight?: number }).weight), whiteSpace: 'pre-line', overflowWrap: 'break-word' } as const;
  if (asText) return <span style={style}>{parts}</span>;
  return <Text variant="body" style={style}>{parts}</Text>;
}

/* ---- Log → LogView */
export function A2uiSatinLog(r: Rendered<{ label?: unknown; log?: unknown }>) {
  const { props } = r;
  const env = useEnv();
  const label = written(r, 'label') ? text(props.label, 'its label') : ok(undefined);
  const raw = useBound(r, 'log', props.log);
  const frame = useMemo(() => checkLog(raw), [raw]);
  const whole = all([label, frame]);
  const { value, loading } = useChecked(r, whole.state === 'ok' && label.state === 'ok' && frame.state === 'ok' ? ok({ label: label.value, frame: frame.value }) : whole as Checked<never>);
  const at = useRef<HTMLDivElement>(null);
  /* the title: the agent's label, else LogView's word in the session's language */
  const title = useTextOf(at, '.sg-logview__title');
  const { aria, described, describe: description } = useAgentName<HTMLDivElement>(r, value?.label ?? title ?? '');
  if (loading || !value) return <Placeholder />;
  return (
    <div ref={at} role={described ? 'group' : undefined} aria-describedby={described} style={{ minWidth: 0 }}>
      <LogView lines={value.frame.lines} firstLine={value.frame.firstLine} label={value.label} locale={env.locale} aria-label={aria['aria-label']} />
      {description}
    </div>
  );
}
