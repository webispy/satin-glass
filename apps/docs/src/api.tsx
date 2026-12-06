/* The reference's content from the types (scripts/docs-props.mjs writes generated/props.json): a component's options, a
   type's fields or definition, a hook's or a function's signatures, parameters and return value. The descriptions are
   the JSDoc, in English in both languages for now (marked lang="en" in the Korean pages). Type names written in a
   type, a signature or a definition link to their entries. */
import { Fragment, type ReactNode } from 'react';
import { Text } from '@satin-glass/react';
import PROPS from './generated/props.json';
import { useLang, useT } from './i18n';

export type Prop = { name: string; type: string; required: boolean; default: string | null; description: string; common?: boolean };
/** One signature of a hook or a function, as written, with its parameters and what it returns. */
export type Signature = { code: string; params: Prop[]; returns: { type: string; description: string } };
export type Entry =
  | { kind: 'component'; category: string; description: string; props: Prop[]; inherits: string[]; childOf?: string }
  | { kind: 'type'; category: string; description: string; generics?: string; props: Prop[]; inherits: string[] }
  | { kind: 'alias'; category: string; description: string; definition: string }
  | { kind: 'hook' | 'function'; category: string; description: string; signatures: Signature[] }
  | { kind: 'props'; category: string; of: string };
/* without a prototype, so that an export named like one of Object's members (toString) is found as itself */
export const ALL: Record<string, Entry> = Object.assign(Object.create(null), PROPS);

/** The entry a type name leads to: its own, or for a component's props type (ButtonProps) the component's; none for a
    name the reference does not document (ReactNode). */
export function entryOf(name: string): string | null {
  const e = ALL[name];
  return !e ? null : e.kind === 'props' ? e.of : name;
}

/** A type as written, its type names that have an entry linked to it (not the entry it is shown in). Text in quotes is
    left alone (a string literal is a value, not a name), and so is a name after a dot (another namespace's). */
export function TypeText({ text, self }: { text: string; self?: string }) {
  const out: ReactNode[] = [];
  let at = 0;
  for (const m of text.matchAll(/'(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*"|`[^`]*`|\b[A-Z][A-Za-z0-9]*\b/g)) {
    /* not a member of a namespace (Intl.NumberFormatOptions is not ours) */
    const to = /^['"`]/.test(m[0]) || text[m.index - 1] === '.' ? null : entryOf(m[0]);
    if (!to || to === self) continue;
    out.push(text.slice(at, m.index), <a key={m.index} className="api__ref" href={`#/${to}`}>{m[0]}</a>);
    at = m.index + m[0].length;
  }
  out.push(text.slice(at));
  return <>{out}</>;
}

type Head = 'options' | 'fields' | 'params';
const HEADS = {
  options: { col: { en: 'Option', ko: '옵션' }, of: { en: 'options', ko: '옵션' } },
  fields: { col: { en: 'Field', ko: '필드' }, of: { en: 'fields', ko: '필드' } },
  params: { col: { en: 'Parameter', ko: '매개변수' }, of: { en: 'parameters', ko: '매개변수' } },
} as const;

/** Rows of options, fields or parameters: a table, or where the table would be wider than its place (a phone), each
    row a block of its own instead: its name, then its type and default, then what it does. */
function Rows({ name, rows, head, which = '' }: { name: string; rows: Prop[]; head: Head; which?: string }) {
  const t = useT(), lang = useLang();
  const en = lang === 'ko' ? 'en' : undefined, h = HEADS[head];
  const label = t({ en: `${name} ${h.of.en}${which}`, ko: `${name} ${h.of.ko}${which}` });
  return (
    <>
      <div className="api__scroll" tabIndex={0} role="region" aria-label={label}>
        <table className="api__table">
          <thead><tr>
            <th scope="col">{t(h.col)}</th>
            <th scope="col">{t({ en: 'Type', ko: '타입' })}</th>
            <th scope="col">{t({ en: 'Default', ko: '기본값' })}</th>
            <th scope="col">{t({ en: 'Description', ko: '설명' })}</th>
          </tr></thead>
          <tbody>
            {rows.map((p) => (
              <tr key={p.name}>
                <th scope="row"><code>{p.name}</code>{p.required && <span className="api__req" title={t({ en: 'required', ko: '필수' })}>{t({ en: 'required', ko: '필수' })}</span>}</th>
                <td><code className="api__type"><TypeText text={p.type} self={name} /></code></td>
                <td>{p.default ? <code>{p.default}</code> : <span className="api__none">–</span>}</td>
                <td lang={en}>{p.description}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {/* narrow: the same rows as a list (the stylesheet shows one or the other), so the description is not off to the
          side of a table that scrolls */}
      <ul className="api__list" role="list" aria-label={label}>
        {rows.map((p) => (
          <li key={p.name}>
            <p className="api__name"><code>{p.name}</code>{p.required && <span className="api__req">{t({ en: 'required', ko: '필수' })}</span>}</p>
            <p className="api__meta">
              <span>{t({ en: 'Type', ko: '타입' })} <code className="api__type"><TypeText text={p.type} self={name} /></code></span>
              <span>{t({ en: 'Default', ko: '기본값' })} {p.default ? <code>{p.default}</code> : <span className="api__none">–</span>}</span>
            </p>
            {p.description && <p className="api__about" lang={en}>{p.description}</p>}
          </li>
        ))}
      </ul>
    </>
  );
}

/** One component's options or one type's fields; `heading={false}` leaves out its name and its description, for a
    page that already shows them (a reference entry's head). */
export function ApiTable({ name, heading = true }: { name: string; heading?: boolean }) {
  const t = useT(), lang = useLang();
  const e = ALL[name];
  if (!e || (e.kind !== 'component' && e.kind !== 'type')) return <Text tone="secondary">{name}: {t({ en: 'no type information', ko: '타입 정보 없음' })}</Text>;
  const en = lang === 'ko' ? 'en' : undefined;
  return (
    <div className="api" data-api={name}>
      {heading && <Text variant="headline" as="h3" id={`api-${name}`}>
        <code>{name}</code>
        <span className="api__kind">{e.kind === 'type' ? t({ en: 'type', ko: '타입' }) : `@satin-glass/react/${e.category}`}</span>
      </Text>}
      {heading && e.description && <p className="api__desc" lang={en}>{e.description}</p>}
      {e.props.length === 0
        ? <p className="api__desc">{t({ en: 'No options of its own.', ko: '자체 옵션은 없습니다.' })}</p>
        : <Rows name={name} rows={e.props} head={e.kind === 'type' ? 'fields' : 'options'} />}
      {e.inherits.length > 0 && (
        <p className="api__inherits">{t({ en: 'Also takes the attributes of its root element', ko: '루트 요소의 속성도 받습니다' })}: {/* a space between the names: without one the line cannot wrap, and a phone pans sideways */}
          {e.inherits.map((i) => <Fragment key={i}>{' '}<code>{i}</code></Fragment>)}</p>
      )}
    </div>
  );
}

/** Code with its type names linked: a signature or a definition. Long lines wrap inside the block, so the page never
    scrolls sideways. */
export function CodeLines({ code, self }: { code: string; self: string }) {
  return <pre className="api__code"><code><TypeText text={code} self={self} /></code></pre>;
}

/** One signature's parameters, a row each (a destructured one as `options`, then a row per field), or a line that
    says it takes none; `which` tells apart the tables of several signatures (" (2)"). */
export function Params({ name, sig, which }: { name: string; sig: Signature; which?: string }) {
  const t = useT();
  return (
    <div className="api" data-api={name}>
      {sig.params.length ? <Rows name={name} rows={sig.params} head="params" which={which} /> : <p className="api__desc">{t({ en: 'Takes no parameters.', ko: '매개변수가 없습니다.' })}</p>}
    </div>
  );
}

/** What one signature returns: its type, then what it is (when its JSDoc says). */
export function Returns({ name, sig }: { name: string; sig: Signature }) {
  const lang = useLang();
  return (
    <div className="api__returns">
      <p><code className="api__type"><TypeText text={sig.returns.type} self={name} /></code></p>
      {sig.returns.description && <p className="api__desc" lang={lang === 'ko' ? 'en' : undefined}>{sig.returns.description}</p>}
    </div>
  );
}
