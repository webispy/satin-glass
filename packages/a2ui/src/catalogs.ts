/* The two basic catalogs (A2UI v1.0 and v0.9.1) drawn with Satin controls: one render function per component,
   registered against each version's own schema, with that version's own functions. */
import { createComponentImplementation, type ReactComponentImplementation } from '@a2ui/react';
import { Catalog } from '@a2ui/web_core';
import * as v1 from '@a2ui/web_core/catalogs/basic/v1';
import * as v09 from '@a2ui/web_core/v0_9/basic_catalog';
import { A2uiCard, A2uiDivider, A2uiList, A2uiModal, A2uiTabs, A2uiText, a2uiFlow } from './components/layout';
import { A2uiButton, A2uiCheckBox, A2uiChoicePicker, A2uiDateTimeInput, A2uiSlider, A2uiTextField } from './components/inputs';
import { A2uiAudioPlayer, A2uiIcon, A2uiImage, A2uiVideo } from './components/media';
import { catalogFunctions, type Version } from './functions';
import { defaultAllowUrl, type AllowUrl } from './urls';

/** the catalog IDs this package registers, by protocol version */
export const BASIC_CATALOG_IDS: Record<Version, string> = { '1.0': v1.basicCatalog.id, '0.9': v09.basicCatalog.id };

type Apis = typeof v1 | typeof v09;
const Row = a2uiFlow('row'), Column = a2uiFlow('column');
const components = (api: Apis) => [
  createComponentImplementation(api.TextApi, A2uiText),
  createComponentImplementation(api.ImageApi, A2uiImage),
  createComponentImplementation(api.IconApi, A2uiIcon),
  createComponentImplementation(api.VideoApi, A2uiVideo),
  createComponentImplementation(api.AudioPlayerApi, A2uiAudioPlayer),
  createComponentImplementation(api.RowApi, Row),
  createComponentImplementation(api.ColumnApi, Column),
  createComponentImplementation(api.ListApi, A2uiList),
  createComponentImplementation(api.CardApi, A2uiCard),
  createComponentImplementation(api.TabsApi, A2uiTabs),
  createComponentImplementation(api.ModalApi, A2uiModal),
  createComponentImplementation(api.DividerApi, A2uiDivider),
  createComponentImplementation(api.ButtonApi, A2uiButton),
  createComponentImplementation(api.TextFieldApi, A2uiTextField),
  createComponentImplementation(api.CheckBoxApi, A2uiCheckBox),
  createComponentImplementation(api.ChoicePickerApi, A2uiChoicePicker),
  createComponentImplementation(api.SliderApi, A2uiSlider),
  createComponentImplementation(api.DateTimeInputApi, A2uiDateTimeInput),
];
/* component implementations are made once per page: @a2ui/react registers a custom element for each, for good */
let made: Partial<Record<Version, ReturnType<typeof components>>> = {};
const componentsOf = (version: Version) => (made[version] ??= components(version === '1.0' ? v1 : v09));

/** A catalog added to the basic one, such as `satinCatalogV1` from `@satin-glass/a2ui/satin`. It is registered, and
    listed in `capabilities()`, only while its protocol version is enabled. */
export type AdditionalCatalog = {
  /** the catalog's ID, the URL its document is served at */
  readonly id: string;
  /** the protocol version it is written for */
  readonly version: Version;
  /** the catalog document (JSON Schema), as served at its ID; for agent tooling, or for an app to send in
      `inlineCatalogs` when the agent accepts them. The renderer never sends or fetches it. */
  readonly document: Readonly<Record<string, unknown>>;
  /** @internal makes the catalog a processor registers */
  readonly create: () => Catalog<ReactComponentImplementation>;
};

/** the additional catalogs registered for these versions: each ID once, after the basic catalogs (which stay the
    default for a surface that names no catalog) */
export function enabledCatalogs(list: readonly AdditionalCatalog[] | undefined, versions: readonly Version[]): AdditionalCatalog[] {
  const seen = new Set<string>(Object.values(BASIC_CATALOG_IDS));
  return (list ?? []).filter((c) => versions.includes(c.version) && !seen.has(c.id) && !!seen.add(c.id));
}

/** one catalog a processor holds: its protocol version and its ID */
export type Registration = { version: Version; id: string };
/* the protocolVersion a catalog made for each version may carry */
const PROTOCOL: Record<Version, string[]> = { '1.0': ['1.0'], '0.9': ['0.9', '0.9.1', 'v0.9', 'v0.9.1'] };

export type SatinCatalogOptions = {
  /** the protocol versions to register; default both */
  versions?: readonly Version[];
  /** catalogs to register besides the basic ones, such as `satinCatalogV1` from `@satin-glass/a2ui/satin`; each only
      while its protocol version is in `versions`. Default none. */
  additionalCatalogs?: readonly AdditionalCatalog[];
  /** read each time a formatting function runs; default 'en' */
  locale?: () => string;
  /** the app's URL policy for `openUrl`; default https and same-origin only (plus mailto: and tel:) */
  allowUrl?: () => AllowUrl;
  /** told of an agent's `regex` pattern that is not run (see patterns.ts) */
  onRefusedPattern?: (pattern: string) => void;
  /** told of an additional catalog that is left out because its `create()` failed, or made a catalog of another ID
      or protocol version than the one it declares; default `console.warn` */
  onRefusedCatalog?: (id: string, why: string) => void;
};

/** The basic catalogs drawn with Satin controls, for an app that owns its own `MessageProcessor`. It draws
    its surfaces with `@a2ui/react`'s `A2uiSurface` inside `<A2uiProvider>`, which gives the components their words and
    icons (this package's `<A2uiSurfaces>` and `<A2uiSurface>` take a session of `useA2ui`). */
export function satinCatalogs(options: SatinCatalogOptions = {}) {
  return buildCatalogs(options).catalogs;
}

/** the catalogs for a processor, and what each is (its version and ID, in the same order): the basic ones, then each
    additional catalog whose `create()` made the catalog it declares */
export function buildCatalogs({ versions = ['1.0', '0.9'], additionalCatalogs, locale = () => 'en', allowUrl = () => defaultAllowUrl, onRefusedPattern, onRefusedCatalog }: SatinCatalogOptions = {}) {
  const vs = [...new Set(versions)];
  const refused = onRefusedCatalog ?? ((id: string, why: string) => console.warn('[@satin-glass/a2ui]', `The catalog ${id} was left out: ${why}.`));
  const catalogs: Catalog<ReactComponentImplementation>[] = vs.map((v) => new Catalog(BASIC_CATALOG_IDS[v], v, componentsOf(v), catalogFunctions(v, { locale, allowUrl, refused: onRefusedPattern })));
  const registered: Registration[] = vs.map((v) => ({ version: v, id: BASIC_CATALOG_IDS[v] }));
  for (const c of enabledCatalogs(additionalCatalogs, vs)) {
    let made: Catalog<ReactComponentImplementation> | undefined;
    try { made = c.create(); } catch (e) { refused(c.id, `its create() threw (${e instanceof Error ? e.message : String(e)})`); continue; }
    if (!made || made.id !== c.id || !PROTOCOL[c.version].includes(String(made.protocolVersion))) {
      refused(c.id, `its create() made ${made ? `the catalog ${made.id} for protocol ${String(made.protocolVersion)}` : 'nothing'}, not the one it declares (for protocol ${c.version})`);
      continue;
    }
    catalogs.push(made);
    registered.push({ version: c.version, id: c.id });
  }
  return { catalogs, registered };
}

/** for tests: forget the component implementations made so far */
export const resetForTests = () => { made = {}; };
