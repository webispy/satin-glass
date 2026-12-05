/* A component's options, from the types (scripts/docs-props.mjs writes generated/props.json). The descriptions are
   the JSDoc on each prop, in English in both languages for now (marked lang="en" in the Korean pages). */
import { Fragment } from 'react';
import { Text } from '@satin-glass/react';
import PROPS from './generated/props.json';
import { useLang, useT } from './i18n';

type Prop = { name: string; type: string; required: boolean; default: string | null; description: string; common?: boolean };
type Entry = { kind: 'component' | 'type'; category: string; description: string; props: Prop[]; inherits: string[] };
const ALL = PROPS as Record<string, Entry>;

/** One component's or type's option table; `heading={false}` leaves out its name and its description, for a page
    that already shows them (a reference entry's head). Where the table would be wider than its place (a phone), each
    option is a row of its own instead: its name, then its type and default, then what it does. */
export function ApiTable({ name, heading = true }: { name: string; heading?: boolean }) {
  const t = useT(), lang = useLang();
  const e = ALL[name];
  if (!e) return <Text tone="secondary">{name}: {t({ en: 'no type information', ko: '타입 정보 없음' })}</Text>;
  const en = lang === 'ko' ? 'en' : undefined;
  return (
    <div className="api" data-api={name}>
      {heading && <Text variant="headline" as="h3" id={`api-${name}`}>
        <code>{name}</code>
        <span className="api__kind">{e.kind === 'type' ? t({ en: 'type', ko: '타입' }) : `@satin-glass/react/${e.category}`}</span>
      </Text>}
      {heading && e.description && <p className="api__desc" lang={en}>{e.description}</p>}
      {e.props.length === 0 ? <p className="api__desc">{t({ en: 'No options of its own.', ko: '자체 옵션은 없습니다.' })}</p> : (
      <div className="api__scroll" tabIndex={0} role="region" aria-label={t({ en: `${name} options`, ko: `${name} 옵션` })}>
        <table className="api__table">
          <thead><tr>
            <th scope="col">{t({ en: 'Option', ko: '옵션' })}</th>
            <th scope="col">{t({ en: 'Type', ko: '타입' })}</th>
            <th scope="col">{t({ en: 'Default', ko: '기본값' })}</th>
            <th scope="col">{t({ en: 'Description', ko: '설명' })}</th>
          </tr></thead>
          <tbody>
            {e.props.map((p) => (
              <tr key={p.name}>
                <th scope="row"><code>{p.name}</code>{p.required && <span className="api__req" title={t({ en: 'required', ko: '필수' })}>{t({ en: 'required', ko: '필수' })}</span>}</th>
                <td><code className="api__type">{p.type}</code></td>
                <td>{p.default ? <code>{p.default}</code> : <span className="api__none">–</span>}</td>
                <td lang={en}>{p.description}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      )}
      {/* narrow: the same options as a list (the stylesheet shows one or the other), so the description is not off to
          the side of a table that scrolls */}
      {e.props.length > 0 && (
        <ul className="api__list" role="list" aria-label={t({ en: `${name} options`, ko: `${name} 옵션` })}>
          {e.props.map((p) => (
            <li key={p.name}>
              <p className="api__name"><code>{p.name}</code>{p.required && <span className="api__req">{t({ en: 'required', ko: '필수' })}</span>}</p>
              <p className="api__meta">
                <span>{t({ en: 'Type', ko: '타입' })} <code className="api__type">{p.type}</code></span>
                <span>{t({ en: 'Default', ko: '기본값' })} {p.default ? <code>{p.default}</code> : <span className="api__none">–</span>}</span>
              </p>
              {p.description && <p className="api__about" lang={en}>{p.description}</p>}
            </li>
          ))}
        </ul>
      )}
      {e.inherits.length > 0 && (
        <p className="api__inherits">{t({ en: 'Also takes the attributes of its root element', ko: '루트 요소의 속성도 받습니다' })}: {/* a space between the names: without one the line cannot wrap, and a phone pans sideways */}
          {e.inherits.map((i) => <Fragment key={i}>{' '}<code>{i}</code></Fragment>)}</p>
      )}
    </div>
  );
}
