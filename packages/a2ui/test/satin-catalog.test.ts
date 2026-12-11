// @vitest-environment node
/* The Satin catalog v1's document (#407, decision 3; #408 adds Plan, Sources, CitedText and Log before v1's release): what the models compute is the document shipped, the document
   shipped is the frozen copy of the released v1, it loads with Catalog.fromJson(), and it keeps to the A2UI catalog
   definition schema: validated as JSON Schema 2020-12 against web_core's own catalog_definition.json (with the common
   types it refers to), and checked with web_core's models of it. The copy the docs site serves at the ID is compared
   with the frozen one by scripts/a2ui-catalogs.mjs, after the docs build.
   After a change to the models that is meant to ship (only before v1 is released, or under a new ID), write the
   shipped document again with SATIN_CATALOG_WRITE=1 pnpm --filter @satin-glass/a2ui test satin-catalog; the frozen
   copy under test/fixtures is never written by a script. */
import { Catalog } from '@a2ui/web_core';
import { ComponentDefinitionSchema, LeafDefinitionSchema, V10_STANDARD_DEFS } from '@a2ui/web_core/v1_0';
import { satinCatalogV1, SATIN_CATALOG_V1_ID } from '../src/satin';
import { PlanApi, SourcesApi, TableApi } from '../src/satin/schema';
import shipped from '../src/satin/v1/catalog.json';
import frozen from './fixtures/satin/v1/catalog.json';

const NAMES = ['Table', 'Facts', 'Stat', 'Plan', 'Sources', 'CitedText', 'Log'];
const computed = () => satinCatalogV1.create().toJson();
/* this package's types are the browser's: node's fs and env are reached without them */
const env = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {};
const writeFile = async (url: URL, text: string) => ((await import(/* @vite-ignore */ `node:${'fs'}`)) as { writeFileSync: (u: URL, t: string) => void }).writeFileSync(url, text);
import { COMMON, schemaFile, validator } from './schemas';

it('ships the document its models compute', async () => {
  if (env.SATIN_CATALOG_WRITE) await writeFile(new URL('../src/satin/v1/catalog.json', import.meta.url), `${JSON.stringify(computed(), null, 2)}\n`);
  expect(computed()).toEqual(shipped);
  expect(satinCatalogV1.document).toEqual(shipped);
});

it('ships the frozen document of the released v1', () => {
  expect(shipped).toEqual(frozen);
});

it('is identified by its URL, for protocol v1.0', () => {
  expect(SATIN_CATALOG_V1_ID).toBe('https://webispy.github.io/satin-glass/a2ui/catalogs/satin/v1/catalog.json');
  expect(shipped.$id).toBe(SATIN_CATALOG_V1_ID);
  expect(shipped.catalogId).toBe(SATIN_CATALOG_V1_ID);
  expect(shipped.protocolVersion).toBe('1.0');
  expect(shipped.$schema).toBe('https://json-schema.org/draft/2020-12/schema');
  expect(satinCatalogV1).toMatchObject({ id: SATIN_CATALOG_V1_ID, version: '1.0' });
  expect(Object.keys(shipped.components)).toEqual(NAMES);
});

it('loads with Catalog.fromJson() and writes itself back unchanged', () => {
  const loaded = Catalog.fromJson(structuredClone(shipped));
  expect(loaded.id).toBe(SATIN_CATALOG_V1_ID);
  expect(loaded.protocolVersion).toBe('1.0');
  expect([...loaded.components.keys()]).toEqual(NAMES);
  expect(loaded.functions.size).toBe(0);
  expect(loaded.toJson()).toEqual(shipped);
});

it('keeps to the A2UI catalog definition schema (v1.0)', () => {
  const doc = structuredClone(shipped) as Record<string, any>;
  /* the document's keys: the definition schema allows these and no others, and requires catalogId */
  const allowed = ['$schema', '$id', 'protocolVersion', '$defs', 'title', 'description', 'catalogId', 'metadata', 'instructions', 'components', 'functions'];
  expect(Object.keys(doc).filter((k) => !allowed.includes(k))).toEqual([]);
  expect(typeof doc.catalogId).toBe('string');
  expect(doc.protocolVersion).toMatch(/^(0|[1-9]\d*)\.(0|[1-9]\d*)(?:\.(0|[1-9]\d*))?$/);
  /* $defs: the two unions, and leaf definitions that define no component */
  expect(doc.$defs).toHaveProperty('anyComponent');
  expect(doc.$defs).toHaveProperty('anyFunction');
  for (const [name, def] of Object.entries(doc.$defs)) {
    if (name === 'anyComponent' || name === 'anyFunction') continue;
    expect(LeafDefinitionSchema.safeParse(def).success, `$defs/${name}`).toBe(true);
  }
  expect(doc.$defs.anyComponent.oneOf).toEqual(NAMES.map((n) => ({ $ref: `#/components/${n}` })));
  /* components: each a component definition, named by its `component` const; none is called Surface */
  for (const [name, def] of Object.entries<Record<string, any>>(doc.components)) {
    expect(name).not.toBe('Surface');
    expect(ComponentDefinitionSchema.safeParse(def).success, name).toBe(true);
    expect(def.properties.component).toEqual({ const: name });
    /* no checks, no actions: none of them takes `@checks` or an Action */
    expect(JSON.stringify(def)).not.toMatch(/Checkable|CheckRule|\/Action"/);
  }
  /* every $ref is local to the document or names a definition of the v1.0 common types, so that it resolves from
     the published copy */
  const refs: string[] = [];
  const walk = (v: unknown) => { if (Array.isArray(v)) v.forEach(walk); else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) { if (k === '$ref') refs.push(x as string); else walk(x); } };
  walk(doc);
  expect(refs.length).toBeGreaterThan(0);
  const pointer = (path: string) => path.split('/').slice(1).reduce<any>((at, p) => at?.[p.replace(/~1/g, '/').replace(/~0/g, '~')], doc);
  for (const ref of refs) {
    if (ref.startsWith('#/')) expect(pointer(ref.slice(1)), ref).toBeDefined();
    else {
      expect(ref.startsWith(`${COMMON}#/$defs/`), ref).toBe(true);
      expect(Object.keys(V10_STANDARD_DEFS), ref).toContain(ref.slice(`${COMMON}#/$defs/`.length));
    }
  }
});

describe('JSON Schema 2020-12', () => {
  it('the document is valid against web_core\'s catalog_definition.json', async () => {
    const ajv = validator();
    const definition = schemaFile('catalog_definition.json');
    expect(definition.$id).toBe('https://a2ui.org/specification/v1_0/catalog_definition.json');
    const valid = ajv.compile(definition);
    expect(valid(structuredClone(shipped)), JSON.stringify(valid.errors)).toBe(true);
    /* and the definition is not one that takes anything: a document with a component named Surface, or a key it does
       not define, is refused */
    expect(valid({ ...structuredClone(shipped), components: { Surface: { type: 'object' } } })).toBe(false);
    expect(valid({ ...structuredClone(shipped), extra: true })).toBe(false);
    expect(valid({ ...structuredClone(shipped), catalogId: undefined })).toBe(false);
  });

  it('the document compiles as a schema, its references resolved, and takes what the processor takes', async () => {
    /* the surface's default catalog, the basic one, in use; Satin at its own ID */
    const ajv = validator(schemaFile('catalogs/basic/catalog.json'));
    ajv.addSchema(structuredClone(shipped));
    const component = (name: string) => ajv.getSchema(`${SATIN_CATALOG_V1_ID}#/components/${name}`)!;
    const any = ajv.getSchema(`${SATIN_CATALOG_V1_ID}#/$defs/anyComponent`)!;
    const table = { id: 't', component: 'Table', caption: 'Orders', rowKey: 'id', columns: [{ key: 'id', label: 'Order' }, { key: 'total', label: 'Total', format: { kind: 'currency', currency: 'EUR' } }], rows: [{ id: 'a', total: 3 }] };
    const facts = { id: 'f', component: 'Facts', items: { '@path': '/items' } };
    const stat = { id: 's', component: 'Stat', label: 'Revenue', value: { '@path': '/v' }, format: { kind: 'number' }, delta: 2, deltaMeaning: 'increase-is-good' };
    for (const c of [table, facts, stat]) {
      expect(component(c.component)(c), `${c.component}: ${JSON.stringify(component(c.component).errors)}`).toBe(true);
      expect(any(c)).toBe(true);
    }
    expect(component('Table')({ ...table, caption: undefined })).toBe(false);
    expect(component('Table')({ ...table, rows: [{ id: 'a', total: { n: 1 } }] })).toBe(false);
    expect(component('Table')({ ...table, columns: [{ key: 'id', label: 'A', format: { kind: 'currency', currency: 'eur' } }] })).toBe(false);
    expect(component('Facts')({ ...facts, items: [{ label: 'A' }] })).toBe(false);
    expect(component('Stat')({ ...stat, format: { kind: 'date' } })).toBe(false);
    expect(component('Stat')({ ...stat, deltaMeaning: 'up-is-good' })).toBe(false);
    /* a function call in a Satin component names the surface's default catalog's function */
    expect(component('Table')({ ...table, caption: { '@call': 'formatString', args: { value: 'Orders: ${/n}' } } }), JSON.stringify(component('Table').errors)).toBe(true);
    expect(component('Table')({ ...table, caption: { '@call': 'noSuchFunction', args: {} } })).toBe(false);
  });

  it('takes the agent components as the processor does (#408)', async () => {
    const ajv = validator(schemaFile('catalogs/basic/catalog.json'));
    ajv.addSchema(structuredClone(shipped));
    const component = (name: string) => ajv.getSchema(`${SATIN_CATALOG_V1_ID}#/components/${name}`)!;
    const any = ajv.getSchema(`${SATIN_CATALOG_V1_ID}#/$defs/anyComponent`)!;
    const plan = { id: 'p', component: 'Plan', label: 'Plan', steps: [{ id: 's1', title: 'Search flights', status: 'running', startedAt: 1765440000000 }, { id: 's2', title: 'Book', status: 'queued-later' }] };
    const sources = { id: 'src', component: 'Sources', sources: { '@path': '/answer/sources' } };
    const cited = { id: 'a', component: 'CitedText', sources: [{ id: 'web1', title: 'Climate', url: 'https://example.com', date: '2026-12-01' }], runs: ['Warm ', { sourceId: 'web1' }, '.'] };
    const log = { id: 'l', component: 'Log', label: 'Build output', log: { firstLine: 3, lines: ['a', 'b'] } };
    for (const c of [plan, sources, cited, log, { ...log, log: { '@path': '/run/log' }, label: undefined }]) {
      expect(component(c.component)(c), `${c.component}: ${JSON.stringify(component(c.component).errors)}`).toBe(true);
      expect(any(c)).toBe(true);
    }
    /* a status the catalog does not list is taken (drawn as unknown); one that is not a string is not */
    expect(component('Plan')({ ...plan, steps: [{ id: 's', title: 'A', status: 3 }] })).toBe(false);
    expect(component('Plan')({ ...plan, steps: [{ id: 's', title: 'A', change: 'added' }] })).toBe(false);
    expect(component('Plan')({ ...plan, label: undefined })).toBe(false);
    expect(component('CitedText')({ ...cited, runs: [{ sourceId: '' }] })).toBe(false);
    expect(component('CitedText')({ ...cited, runs: ['[1]', { source: 'web1' }] })).toBe(false);
    expect(component('CitedText')({ ...cited, sources: [{ id: 'web1', title: 'A', date: '1 Dec 2026' }] })).toBe(false);
    expect(component('Sources')({ ...sources, sources: [{ id: 'web1', title: 'A', icon: 'globe' }] })).toBe(false);
    expect(component('Log')({ ...log, log: { lines: ['a\nb'] } })).toBe(false);
    expect(component('Log')({ ...log, log: { firstLine: 0, lines: [] } })).toBe(false);
    expect(component('Log')({ ...log, log: { firstLine: 1.5, lines: [] } })).toBe(false);
    /* 10,000 lines are taken, 10,001 are not */
    expect(component('Log')({ ...log, log: { lines: Array.from({ length: 10000 }, () => '') } })).toBe(true);
    expect(component('Log')({ ...log, log: { lines: Array.from({ length: 10001 }, () => '') } })).toBe(false);
  });

  it('an ID used twice in a list is a rule of the processor only, as a column key is', async () => {
    const ajv = validator(schemaFile('catalogs/basic/catalog.json'));
    ajv.addSchema(structuredClone(shipped));
    const plan = ajv.getSchema(`${SATIN_CATALOG_V1_ID}#/components/Plan`)!;
    const steps = [{ id: 's', title: 'A' }, { id: 's', title: 'B' }];
    expect(plan({ id: 'p', component: 'Plan', label: 'Plan', steps })).toBe(true);
    expect(PlanApi.schema.safeParse({ label: 'Plan', steps }).success).toBe(false);
    expect(SourcesApi.schema.safeParse({ sources: [{ id: 'a', title: 'A' }, { id: 'a', title: 'B' }] }).success).toBe(false);
  });

  it('a column key used twice is a rule of the processor only: JSON Schema cannot say it, so the document takes it', async () => {
    /* uniqueItems compares whole columns, not their keys; the processor refuses it (satin.test.tsx, "checked on the
       wire") */
    const ajv = validator(schemaFile('catalogs/basic/catalog.json'));
    ajv.addSchema(structuredClone(shipped));
    const table = ajv.getSchema(`${SATIN_CATALOG_V1_ID}#/components/Table`)!;
    expect(table({ id: 't', component: 'Table', caption: 'Orders', rowKey: 'id', columns: [{ key: 'id', label: 'A' }, { key: 'id', label: 'B' }], rows: [] })).toBe(true);
    expect(TableApi.schema.safeParse({ caption: 'Orders', rowKey: 'id', columns: [{ key: 'id', label: 'A' }, { key: 'id', label: 'B' }], rows: [] }).success).toBe(false);
  });
});
