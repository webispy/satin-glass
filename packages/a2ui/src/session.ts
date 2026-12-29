/* useA2ui: one A2UI session (a web_core MessageProcessor with the Satin catalogs) that a component owns.
   The session object and its methods keep their identity across renders and read the options of the last committed
   render, so a transport subscribed to `process` once stays subscribed. Its surfaces are a snapshot that components
   subscribe to, so a memoised consumer of the session still sees them change. */
import { useInsertionEffect, useLayoutEffect, useMemo, useRef, useSyncExternalStore } from 'react';
import { MessageProcessor, type A2uiErrorPayload, type A2uiWarningPayload, type OutboundMessageListener, type SurfaceModel } from '@a2ui/web_core';
import { useLocale } from '@satin-glass/react';
import { buildCatalogs, enabledCatalogs, type AdditionalCatalog, type Registration } from './catalogs';
import { limitDrawn, MAX_DRAWN } from './instances';
import { oversize } from './size';
import { defaultAllowUrl, type AllowUrl } from './urls';
import { sessionWords, thrownSaid, type A2uiWords } from './words';
import { offsetOf, type Diagnostic, type Env } from './components/shared';
import type { Version } from './functions';

/** a message the renderer sends to the agent, as A2UI's wire format has it (an action, an error, a function call or
    its result), versioned; hand it to the transport */
export type OutboundEnvelope = Parameters<OutboundMessageListener>[0];
/** a local report: the processor's (a payload that failed validation, a binding to missing data) or this package's
    (a label that would hide the visible text, a missing icon, a refused URL or pattern, a refused message) */
export type A2uiReport = { kind: 'error'; error: A2uiErrorPayload } | { kind: 'warning'; warning: A2uiWarningPayload }
  | ({ kind: 'diagnostic' } & Diagnostic) | { kind: 'input'; message: string };

export type A2uiOptions = {
  /** each message for the agent, versioned. Left out, they are dropped (and reported once). */
  onOutbound?: (envelope: OutboundEnvelope) => void;
  /** local reports. Left out, they go to `console.warn`, once each. */
  onReport?: (report: A2uiReport) => void;
  /** the language for formatting and for the built-in words; default the nearest ThemeProvider's */
  locale?: string;
  /** the IANA time zone an instant (a `datetime` value of the Satin catalog) is shown in when its format names none,
      such as `'Europe/Lisbon'`; default the device's. (On a server, render the session empty and feed its surfaces on
      the client: `@a2ui/react` 0.17 cannot render surfaces on the server.) */
  timeZone?: string;
  /** the agent's clock minus this device's, in milliseconds: a Satin Plan step's live clock counts from the agent's
      `startedAt` by it, so a step started on the agent reads the same on a device whose clock is off. Default 0 (also
      for a value that is not a finite number). A change applies to the surfaces drawn, without starting them again. */
  clockOffset?: number;
  /** overrides for any of the built-in words */
  words?: Partial<A2uiWords>;
  /** what to draw for each A2UI icon name (`accountCircle`, `send` …); a name left out draws a neutral glyph */
  icons?: Record<string, React.ReactNode>;
  /** return false to refuse a URL an agent asked for, as throwing does (see `AllowUrl`, and `defaultAllowUrl` for what
      is allowed without it) */
  allowUrl?: AllowUrl;
  /** the protocol versions to accept and advertise: `'1.0'`, and `'0.9'` for v0.9.1 (whose messages say `v0.9` or
      `v0.9.1`). Default `['1.0', '0.9']`, since many agents still send v0.9.1. Pass `['1.0']` when every agent the
      app talks to sends v1.0. */
  versions?: readonly Version[];
  /** catalogs to accept besides the basic ones, such as `satinCatalogV1` from `@satin-glass/a2ui/satin`. Each is
      registered, and advertised, only while its protocol version is in `versions`. Changing the list (by the
      catalogs' versions and IDs) starts a new session on commit, as changing `versions` does: the processor and
      what `capabilities()` says change together. A catalog whose `create()` makes another ID or version than it
      declares is left out, and reported. Default none. */
  additionalCatalogs?: readonly AdditionalCatalog[];
};

export type A2uiSession = {
  /** feed messages that arrived from the agent, each once and in order: one envelope, an array, or JSONL text
      (complete lines; a line that does not parse is reported and skipped). Each envelope is checked, copied and
      processed on its own, so one the agent got wrong is reported and the others still apply; a `reset()` from a
      report callback ends the feed. An envelope of more than 100,000 values, or of more than 20,000 besides the text,
      numbers and nulls in a list's records (a Table's cells), is refused. A surface that would draw more than about
      50,000 components, or as much in text, options and cells, is removed and reported. Nothing is thrown. Once the component that
      owns the session has unmounted, what is fed is discarded with the session (and counted in one report). */
  process: (input: unknown) => void;
  /** the surfaces, in the order they were created (components subscribe with `subscribe`) */
  readonly surfaces: SurfaceModel[];
  /** what to tell the agent the renderer supports: per enabled protocol version, that version's basic catalog, then
      the additional catalogs of that version. When enabled, v0.9.1 is listed under both `v0.9.1` (its key in the
      protocol) and `v0.9` (read by agents that know only that key). It says what the processor of the moment holds,
      never more. */
  capabilities: () => Record<string, { supportedCatalogIds: string[] }>;
  /** the data model of the surfaces that asked for it (`sendDataModel`), for the given protocol version */
  dataModel: (version: Version) => unknown;
  /** forget every surface and start a new session; the old one sends nothing more. Works while the component that
      owns the session is mounted, hidden by Suspense or Activity included; from its unmount on, it does nothing and is
      reported. */
  reset: () => void;
  /** the web_core processor of the moment, for what this API does not cover */
  readonly processor: MessageProcessor;
  /** subscribe to changes of the surfaces; returns the unsubscribe function */
  subscribe: (listener: () => void) => () => void;
  /** the current surfaces */
  getSnapshot: () => SurfaceModel[];
  /** @internal what the components read: the environment of the last committed render */
  readonly env: Env;
};

const WIRE: Record<Version, string> = { '1.0': '1.0', '0.9': 'v0.9' };
/* the keys each enabled version is advertised under in the renderer's capabilities */
const ADVERTISED: Record<Version, string[]> = { '1.0': ['1.0'], '0.9': ['v0.9.1', 'v0.9'] };
/* the wire names each enabled version accepts, and the message kinds each version has */
const ACCEPTS: Record<Version, string[]> = { '1.0': ['1.0'], '0.9': ['v0.9', 'v0.9.1', '0.9', '0.9.1'] };
const KINDS: Record<Version, string[]> = {
  '1.0': ['createSurface', 'updateComponents', 'updateDataModel', 'deleteSurface', 'callRendererFunction', 'agentFunctionResponse'],
  '0.9': ['createSurface', 'updateComponents', 'updateDataModel', 'deleteSurface'],
};
const versionOf = (wire: string): Version | undefined => (Object.keys(ACCEPTS) as Version[]).find((v) => ACCEPTS[v].includes(wire));
/* how a refusal names the version an envelope gave: text as written, a number or a boolean by its value, and anything
   else by what it is. Nothing but a primitive is converted: an object's `toString` may be missing, or throw */
const versionSaid = (version: unknown): string => {
  if (version === undefined) return 'version 0.8 (no version)';
  if (typeof version === 'string') return `version ${version}`;
  if (version === null) return 'version null (not text)';
  if (typeof version === 'number' || typeof version === 'boolean') return `version ${version} (a ${typeof version}, not text)`;
  return `version that is ${Array.isArray(version) ? 'an array' : typeof version === 'object' ? 'an object' : `a ${typeof version}`}, not text,`;
};
/** @internal whether a key is new to a memory of what was said, which is bounded: past 500 it is let go of whole */
export const isNew = (told: Set<string>, key: string): boolean => {
  if (told.has(key)) return false;
  if (told.size > 500) told.clear();
  told.add(key);
  return true;
};
/** @internal reports without an onReport go to the console once each per session (or A2uiProvider) */
export const teller = () => {
  const told = new Set<string>();
  return (key: string, text: string) => { if (isNew(told, key)) console.warn('[@satin-glass/a2ui]', text); };
};
const textOf = (r: A2uiReport) => (r.kind === 'error' ? `${r.error.code}: ${r.error.message}` : r.kind === 'warning' ? `${r.warning.code}: ${r.warning.message}` : r.message);

/* a processor, with what it was made with: its session key, its versions and the catalogs it holds, from which
   check() and capabilities() read, so neither gets ahead of it */
type Live = {
  proc: MessageProcessor;
  /* the surfaces past the limit on what one may draw, and what removes them */
  overdrawn: Set<SurfaceModel>; drop: () => void;
  retired: boolean; stop: () => void; key: string; versions: readonly Version[]; registered: Registration[];
  /* the catalogs left out when it was made, told once it is the session's processor and committed (never during a
     render, and once under StrictMode) */
  refused: { id: string; why: string }[]; told: boolean;
};
type Committed = { options: A2uiOptions; locale: string; versions: readonly Version[] };
/* what makes a session: its versions (in any order) and the additional catalogs registered for them, each as its
   version and ID */
const sessionKey = (versions: readonly Version[], extra: readonly AdditionalCatalog[] | undefined) =>
  JSON.stringify([[...new Set(versions)].sort(), enabledCatalogs(extra, versions).map((c) => [c.version, c.id])]);

export function useA2ui(options: A2uiOptions = {}): A2uiSession {
  const themeLocale = useLocale();
  const locale = options.locale ?? themeLocale;
  const versions = options.versions ?? ['1.0', '0.9'];
  /* the same versions in another order, with the same catalogs, are the same session */
  const vkey = sessionKey(versions, options.additionalCatalogs);
  /* what the last committed render asked for: a render that is never committed changes nothing */
  const committed = useRef<Committed>({ options, locale, versions });

  const api = useMemo(() => {
    let once = teller();
    const report = (r: A2uiReport, by = r.kind === 'diagnostic' ? r.componentId : '') => {
      const own = committed.current.options.onReport;
      if (own) own(r); else once(`${r.kind}:${by}:${textOf(r)}`, textOf(r));
    };
    const state = {} as { live: Live; ended: boolean; deleted: boolean; late: number; snapshot: SurfaceModel[]; icons: Set<string>; env?: Env };
    const listeners = new Set<() => void>();
    const publish = (list: SurfaceModel[]) => { state.snapshot = list; listeners.forEach((l) => l()); };
    /* the environment of the last committed render; the components read it through the store */
    const publishEnv = (env: Env) => { if (state.env === env) return; state.env = env; listeners.forEach((l) => l()); };
    /* each processor is watched from the moment it is made, so messages processed before any effect still report */
    const make = (): Live => {
      const { versions: vs, options: o } = committed.current;
      const refused: { id: string; why: string }[] = [];
      const { catalogs, registered } = buildCatalogs({
        versions: vs, additionalCatalogs: o.additionalCatalogs, locale: () => committed.current.locale,
        allowUrl: () => committed.current.options.allowUrl ?? defaultAllowUrl,
        onRefusedPattern: (pattern) => report({ kind: 'diagnostic', code: 'refused-pattern', componentId: '', message: `A regex check was not run: its work is not bounded (${pattern.slice(0, 80)}).` }),
        onRefusedCatalog: (id, why) => refused.push({ id, why }),
      });
      const live: Live = { proc: undefined as never, overdrawn: new Set(), drop: () => {}, retired: false, stop: () => {}, key: sessionKey(vs, o.additionalCatalogs), versions: [...new Set(vs)], registered, refused, told: false };
      const proc = new MessageProcessor(
        catalogs,
        undefined,
        {
          unifiedOutbound: true,
          /* a retired processor, or a session whose component has unmounted, sends nothing */
          outboundListener: (m) => {
            if (live.retired || state.ended || state.deleted) return;
            const send = committed.current.options.onOutbound;
            if (send) send(m); else once('no-outbound', 'A message for the agent was dropped: pass onOutbound to useA2ui.');
          },
          /* a payload the agent got wrong is reported (and sent back to it as an error message), never thrown */
          reportErrorsOnly: true,
        },
      );
      live.proc = proc;
      const watched = new Map<string, { unsubscribe: () => void }[]>();
      const sync = () => { if (!live.retired && state.live === live) publish([...proc.model.surfacesMap.values()] as SurfaceModel[]); };
      const watch = (s: SurfaceModel) => {
        if (watched.has(s.id)) return;
        /* removed once web_core has let go of it, as it is building the surface when this is called: right after the
           message, before React draws what was built of it (process(), below), else in a microtask */
        limitDrawn(s, () => {
          if (live.overdrawn.has(s)) return;
          live.overdrawn.add(s);
          queueMicrotask(() => live.drop());
        });
        watched.set(s.id, [
          s.onError.subscribe((error) => { if (!live.retired) report({ kind: 'error', error }); }),
          s.onWarning.subscribe((warning) => { if (!live.retired) report({ kind: 'warning', warning }); }),
        ]);
      };
      live.drop = () => {
        const gone = [...live.overdrawn].filter((s) => !live.retired && proc.model.getSurface(s.id) === s);
        live.overdrawn.clear();
        for (const s of gone) proc.model.deleteSurface(s.id);
        for (const s of gone) report({ kind: 'diagnostic', code: 'surface-removed', surfaceId: s.id, componentId: '', message: `The surface '${s.id}' was removed: it would draw too much. A component or a list item counts 10, a Table's cell or a character of a text 1, each repeat again, up to ${MAX_DRAWN.toLocaleString('en')}.` });
      };
      const subs = [
        proc.onSurfaceCreated((s) => { watch(s as SurfaceModel); sync(); }),
        proc.onSurfaceDeleted((id) => { watched.get(id)?.forEach((x) => x.unsubscribe()); watched.delete(id); sync(); }),
        /* errors without a surface (an update for one that does not exist) come from the group */
        proc.model.onError.subscribe((error) => { if (!live.retired && (!error.surfaceId || !watched.has(error.surfaceId))) report({ kind: 'error', error }); }),
      ];
      live.stop = () => { subs.forEach((s) => s.unsubscribe()); watched.forEach((l) => l.forEach((x) => x.unsubscribe())); };
      return live;
    };
    const retire = (live: Live) => { if (live.retired) return; live.retired = true; live.stop(); live.proc.dispose(); };
    /* the refusals of the session's processor, told once: after it is installed, so that a message an app feeds from
       its report goes to it */
    const tell = (live: Live) => {
      if (live.told || live.retired || state.live !== live) return;
      live.told = true;
      for (const { id, why } of live.refused) report({ kind: 'diagnostic', code: 'refused-catalog', componentId: '', message: `The catalog ${id} was left out: ${why}.` });
    };
    /* a new session (a reset, or other versions or catalogs), which remembers nothing of what the old one said */
    const swap = () => {
      const old = state.live;
      state.live = make(); retire(old);
      once = teller(); state.icons = new Set();
      publish([]); tell(state.live);
    };
    state.live = make();
    state.deleted = false; state.ended = false; state.snapshot = []; state.icons = new Set(); state.late = 0;

    /* one wire envelope: an object with the version and exactly one message of that version's kinds */
    const check = (m: unknown): string | undefined => {
      if (!m || typeof m !== 'object' || Array.isArray(m)) return 'A message that is not an object was refused.';
      const { version, ...rest } = m as Record<string, unknown>;
      const accepted = state.live.versions.flatMap((v) => ACCEPTS[v]);
      if (typeof version !== 'string' || !accepted.includes(version)) return `A message of protocol ${versionSaid(version)} was refused: this session accepts ${accepted.join(', ')}.`;
      const keys = Object.keys(rest), v = versionOf(version)!;
      if (keys.length !== 1 || !KINDS[v].includes(keys[0])) return `A message with ${keys.join(', ') || 'nothing'} was refused: a ${version} message has exactly one of ${KINDS[v].join(', ')}.`;
      return undefined;
    };
    const process = (input: unknown) => {
      if (state.ended) { report({ kind: 'input', message: 'A message arrived after the session ended; it was dropped.' }); return; }
      /* the processor this feed is for: a reset while it runs (from a report callback, say) ends it, the rest having
         been meant for the old session. JSONL is parsed and applied line by line, in order */
      const live = state.live;
      const lines = typeof input === 'string' ? input.split(/\r?\n/) : undefined;
      /* a feed that cannot be told from one envelope, or counted (a revoked proxy, a `length` that throws or is no
         count), is refused whole: there is nothing in it to go on with */
      let list: unknown[], count: number;
      try { list = lines ?? (Array.isArray(input) ? input : [input]); count = list.length; if (!Number.isSafeInteger(count) || count < 0) throw new Error('its length is not a count'); } catch (e) { report({ kind: 'input', message: `Input that could not be read (${thrownSaid(e)}) was refused.` }); return; }
      for (let i = 0; i < count; i++) {
        if (state.live !== live || live.retired) return;
        /* reading the envelope out of the feed can throw too (a getter in its place): it is refused with the rest */
        let m: unknown, unread: string | undefined;
        try { m = list[i]; } catch (e) { unread = `A message that could not be read (${thrownSaid(e)}) was refused.`; }
        if (unread) { report({ kind: 'input', message: unread }); continue; }
        if (lines) {
          if (!lines[i].trim()) continue;
          try { m = JSON.parse(lines[i]); } catch { report({ kind: 'input', message: `Line ${i + 1} of the JSONL input is not JSON; it was skipped.` }); continue; }
        }
        /* the component that owns the session has unmounted, and the session ends at the next tick: the envelope is
           applied as usual, in order, sends nothing, and is counted in what is reported then */
        if (state.deleted) state.late++;
        /* whatever the envelope holds, it alone is refused: reading it can throw (a getter, a proxy), which is told
           as a refusal after the read, so a report callback that throws is not called twice for it */
        let why: string | undefined, copy: unknown;
        try {
          why = check(m);
          if (!why) try { copy = structuredClone(m); } catch { why = 'A message that cannot be copied (it holds a function or similar) was refused.'; }
          /* counted before web_core validates it: its errors would cost far more than the copy */
          const over = why ? undefined : oversize(copy);
          if (over) why = `A message that holds ${over} was refused; the agent should send less in one message.`;
        } catch (e) { why = `A message that could not be read (${thrownSaid(e)}) was refused.`; }
        if (why) { report({ kind: 'input', message: why }); continue; }
        /* one at a time: web_core prepares a whole batch before applying any of it. It reports what the agent got
           wrong; should it throw instead, that is reported here and the feed goes on */
        let failed: string | undefined;
        try { live.proc.processMessages(copy as never); } catch (e) { failed = `A message could not be processed (${thrownSaid(e)}).`; }
        live.drop();
        if (failed) report({ kind: 'input', message: failed });
      }
    };
    const session: A2uiSession = {
      process,
      get surfaces() { return state.snapshot; },
      /* web_core (0.16.1, 0.17.0) lists every registered catalog under every version; each version gets its own here,
         from what the live processor was made with */
      capabilities: () => {
        const { versions: vs, registered } = state.live;
        return Object.fromEntries(vs.flatMap((v) => ADVERTISED[v].map((key) => [key, { supportedCatalogIds: registered.filter((c) => c.version === v).map((c) => c.id) }])));
      },
      dataModel: (version) => (state.live.retired ? undefined : state.live.proc.getClientDataModel(WIRE[version])),
      reset: () => {
        if (state.ended || state.deleted) { report({ kind: 'input', message: 'reset() was called after the session\'s component unmounted; nothing was done.' }); return; }
        swap();
      },
      get processor() { return state.live.proc; },
      subscribe: (l) => { listeners.add(l); return () => { listeners.delete(l); }; },
      getSnapshot: () => state.snapshot,
      get env() { return state.env!; },
    };
    /* the surfaces, cleared once the session has ended (its listeners have left with its component) */
    const clear = () => { state.snapshot = []; listeners.forEach((l) => l()); };
    return { state, swap, retire, report, session, publishEnv, tell, clear };
  }, []);   // eslint-disable-line react-hooks/exhaustive-deps

  /* The session lives as long as the component that owns it, and only a real unmount ends it: an insertion effect's
     cleanup runs then and when Fast Refresh replaces the session, but at no other time (React 19: not when Suspense
     or Activity hides the tree, which runs layout cleanups, and passive ones for Activity, nor in StrictMode's
     replay, which leaves insertion effects alone). Fast Refresh recomputes the useMemo above, so the owner gets a new
     session and this cleanup ends the old one as it is replaced. From then on the session sends nothing and reset()
     does nothing; what is fed in the same tick is applied, in order, and counted; and a tick later the session ends:
     the surfaces are cleared and the processor let go first, then the app is told how many envelopes arrived
     meanwhile, so a callback that throws cannot keep the processor alive. */
  useInsertionEffect(() => {
    const s = api.state;
    return () => {
      s.deleted = true;
      setTimeout(() => {
        s.ended = true;
        const late = s.late; s.late = 0;
        api.retire(s.live);
        api.clear();
        if (late) api.report({ kind: 'input', message: `${late === 1 ? 'An envelope' : `${late} envelopes`} arrived after the session's component unmounted; ${late === 1 ? 'it was' : 'they were'} discarded with the session.` });
      }, 0);
    };
  }, [api]);

  /* the committed render's options; and a different set of versions or catalogs is a different session, whose
     processor, and with it what check() takes and capabilities() says, changes here in the same step. A layout effect
     of a child (run before this one) still sees the old processor and what it holds; one of the app's after this
     hook, and every passive effect, sees the new ones */
  useLayoutEffect(() => {
    committed.current = { options, locale, versions };
    if (api.state.live.key !== vkey && !api.state.ended) api.swap();
    /* the first processor's refusals, once it is committed */
    api.tell(api.state.live);
  });


  /* re-render the owner when the surfaces change */
  useSyncExternalStore(api.session.subscribe, api.session.getSnapshot, api.session.getSnapshot);
  const { words, wordLang } = useMemo(() => sessionWords(locale, options.words), [locale, options.words]);
  const icons = options.icons;
  const allowUrl = options.allowUrl;
  const timeZone = options.timeZone;
  const clockOffset = offsetOf(options.clockOffset);
  const env = useMemo<Env>(() => ({
    locale, words, wordLang, timeZone, clockOffset, icons: icons ?? {}, allowUrl: allowUrl ?? defaultAllowUrl,
    warn: (d, by) => {
      /* a missing icon is reported once per name for the whole session */
      if (d.code === 'missing-icon') { if (api.state.icons.has(d.message)) return; api.state.icons.add(d.message); }
      api.report({ kind: 'diagnostic', ...d }, by);
    },
  }), [locale, words, wordLang, timeZone, clockOffset, icons, allowUrl, api]);
  /* the first render's environment is the session's until a render commits; a render that never commits (an abandoned
     transition) leaves the committed one in place */
  if (!api.state.env) api.state.env = env;
  useLayoutEffect(() => { api.publishEnv(env); }, [api, env]);
  return api.session;
}
