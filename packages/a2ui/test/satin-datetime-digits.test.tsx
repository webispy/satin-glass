/* R-082: a datetime column's sizer groups its values by shape in any locale's digits, and writes the samples in them */
import { satinCatalogV1, SATIN_CATALOG_V1_ID } from '../src/satin';
import { components, create, data, mount } from './helpers';

const S = { '@catalogId': SATIN_CATALOG_V1_ID };
const body = () => Array.from(document.querySelectorAll('[data-a2ui-sizer] tbody tr')).map((r) => r.textContent ?? '').filter(Boolean);
/* 60 orders a minute apart, from 10:10 to 11:09: one shape of value in any digits */
const rows = Array.from({ length: 60 }, (_, i) => ({ id: `o${i}`, at: new Date(Date.UTC(2026, 11, 10, 10, 10 + i)).toISOString() }));

describe.each(['en-US', 'ar-EG', 'fa-IR', 'bn-IN', 'zh-CN-u-nu-hanidec'])('a datetime column in %s', (locale) => {
  it('holds one shape written with each of the locale\'s ten digits', () => {
    const m = mount({ additionalCatalogs: [satinCatalogV1], timeZone: 'UTC', locale });
    m.feed(create('1.0'), components('1.0', [{ id: 'root', component: 'Table', ...S, caption: 'Orders', rowKey: 'id',
      columns: [{ key: 'id', label: 'Order' }, { key: 'at', label: 'At', format: { kind: 'datetime' } }], rows }]));
    const texts = body();
    expect(texts).toHaveLength(10);
    /* the samples are in the digits the values are shown in */
    const shown = document.querySelector('[role="grid"] tbody td:last-child')!.textContent!;
    const digits = (s: string) => new Set(s.match(/[\p{Nd}〇一二三四五六七八九]/gu) ?? []);
    const seen = new Set(texts.flatMap((t) => [...digits(t)]));
    expect(seen.size).toBe(10);
    /* and in no other: no Latin digit beside Arabic-Indic ones */
    const latin = /[0-9]/.test(shown);
    for (const t of texts) expect(/[0-9]/.test(t)).toBe(latin);
    m.unmount();
  });
});

describe('a datetime column whose drawing is kept from before', () => {
  it('is sized in the digits it was written in, after the session\'s locale changes', () => {
    const opts = { additionalCatalogs: [satinCatalogV1], timeZone: 'UTC' };
    const m = mount({ ...opts, locale: 'en-US' });
    m.feed(create('1.0'), data('1.0', { rows }), components('1.0', [{ id: 'root', component: 'Table', ...S, caption: 'Orders', rowKey: 'id',
      columns: [{ key: 'id', label: 'Order' }, { key: 'at', label: 'At', format: { kind: 'datetime' } }], rows: { '@path': '/rows' } }]));
    expect(body()).toHaveLength(10);
    m.feed(data('1.0', 'not a list', 's', '/rows'));
    m.rerenderWith({ ...opts, locale: 'ar-EG' });
    expect(body()).toHaveLength(10);
    m.unmount();
  });
  it('with no date in it does not break the surface in a locale Intl refuses', () => {
    const m = mount({ additionalCatalogs: [satinCatalogV1], timeZone: 'UTC', locale: 'en_US' });
    expect(() => m.feed(create('1.0'), components('1.0', [{ id: 'root', component: 'Table', ...S, caption: 'Orders', rowKey: 'id',
      columns: [{ key: 'id', label: 'Order' }, { key: 'at', label: 'At', format: { kind: 'datetime' } }], rows: [{ id: 'a', at: null }] }]))).not.toThrow();
    m.unmount();
  });
  it('whose header is not text does not break the surface', () => {
    const m = mount({ additionalCatalogs: [satinCatalogV1], timeZone: 'UTC', locale: 'en-US' });
    expect(() => m.feed(create('1.0'), data('1.0', { rows, head: 1n }), components('1.0', [{ id: 'root', component: 'Table', ...S, caption: 'Orders', rowKey: 'id',
      columns: [{ key: 'id', label: { '@path': '/head' } }], rows: { '@path': '/rows' } }]))).not.toThrow();
    m.unmount();
  });
});
