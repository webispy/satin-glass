/* The words the A2UI components draw themselves, in English and Korean. An app can give its own through
   `useA2ui({ words })`; they win over these. The language follows the session's locale. */
export type A2uiWords = {
  /** the name of the region each surface sits in */
  surface: string;
  /** a dialog's close action */
  close: string;
  /** a dialog's title when the agent gave its modal no label */
  dialog: string;
  /** a filterable choice's search field */
  filter: string;
  /** under a button its checks disable, when the check gave no message */
  fix: string;
  /** said after a press on a button its checks disable, with how many of the fields its checks read still need attention */
  fieldsToFix: (n: number) => string;
  /** a choice list that the filter emptied */
  noMatches: string;
  /** a date and time field's two halves */
  date: string;
  time: string;
  /** a v0.9.1 text field whose `validationRegexp` the text does not match */
  format: string;
  /** a date or time outside the agent's `min` and `max` */
  range: string;
  /** a cropped image's button, which opens it whole (followed by the image's description) */
  wholeImage: string;
  /** the name of a table that scrolls sideways (Rows of weighted cells wider than their Column) */
  scrollTable: string;
  /** the name of a horizontal List that scrolls sideways (its items wider than its box), when the agent gave it no
      label */
  scrollList: string;
  /** what a Satin catalog component says while the data it is bound to has not arrived */
  loading: string;
  /** under a Satin Table cut to its first rows: how many are shown, of how many (both written in the session's
      locale) */
  rowsShown: (shown: string, total: string) => string;
  /** a Satin Stat's change, read before it: a rise, a fall, none */
  up: string;
  down: string;
  noChange: string;
  /** check messages, for a check the agent gave no message of its own: web_core's English words, in the session's language */
  invalid: string;
  required: string;
  number: string;
  email: string;
  tooLong: string;
  unchecked: string;
  minLength: (n: string) => string;
  maxLength: (n: string) => string;
  minValue: (n: string) => string;
  maxValue: (n: string) => string;
};

const en: A2uiWords = {
  surface: 'Agent content', close: 'Close', dialog: 'Details', filter: 'Filter options', fix: 'Check the fields above.',
  fieldsToFix: (n) => (n === 1 ? '1 field needs attention.' : `${n} fields need attention.`),
  noMatches: 'No matching options', date: 'Date', time: 'Time', format: 'Check the format.', range: 'Choose a value within the allowed range.', wholeImage: 'View the whole image', scrollTable: 'Table, scrolls sideways', scrollList: 'List, scrolls sideways',
  loading: 'Loading', rowsShown: (shown, total) => `Showing ${shown} of ${total} rows`, up: 'Up', down: 'Down', noChange: 'No change',
  invalid: 'Check this value.', required: 'Fill this in.', number: 'Enter a number.', email: 'Enter an email address, such as user@example.com.',
  tooLong: 'This is too long to check.', unchecked: 'This value cannot be checked.',
  minLength: (n) => `Use at least ${n} characters.`, maxLength: (n) => `Use at most ${n} characters.`,
  minValue: (n) => `Enter ${n} or more.`, maxValue: (n) => `Enter ${n} or less.`,
};
const ko: A2uiWords = {
  surface: '에이전트 콘텐츠', close: '닫기', dialog: '상세 정보', filter: '항목 필터', fix: '위 항목을 확인하세요.',
  fieldsToFix: (n) => `확인할 항목이 ${n}개 있습니다.`,
  noMatches: '일치하는 항목 없음', date: '날짜', time: '시간', format: '형식을 확인하세요.', range: '허용 범위 안의 값을 선택하세요.', wholeImage: '사진 전체 보기', scrollTable: '가로로 스크롤되는 표', scrollList: '가로로 스크롤되는 목록',
  loading: '불러오는 중', rowsShown: (shown, total) => `행 ${total}개 중 ${shown}개 표시`, up: '증가', down: '감소', noChange: '변화 없음',
  invalid: '값을 확인하세요.', required: '입력하세요.', number: '숫자를 입력하세요.', email: '이메일 주소를 입력하세요(예: user@example.com).',
  tooLong: '확인하기에는 너무 깁니다.', unchecked: '이 값은 확인할 수 없습니다.',
  minLength: (n) => `${n}자 이상 입력하세요.`, maxLength: (n) => `${n}자 이하로 입력하세요.`,
  minValue: (n) => `${n} 이상을 입력하세요.`, maxValue: (n) => `${n} 이하를 입력하세요.`,
};

const subtag = (locale: string) => locale.split(/[-_]/)[0].toLowerCase();
/** a session's words, the app's own over the built-in ones, and the language each is in: the session's for a word the
    app gave, and for a built-in one in the session's language; else the language it falls back to (English for a
    session in neither English nor Korean) (#451). A word of the app's is an own, enumerable property (what a spread
    copies) that is not undefined (`{ close: cond ? 'Dismiss' : undefined }` keeps the built-in word); each is read
    once, so the word and its language are of the same reading */
export const sessionWords = (locale: string, own?: Partial<A2uiWords>): { words: A2uiWords; wordLang: (key: keyof A2uiWords) => string } => {
  const built = subtag(locale) === 'ko' ? 'ko' : 'en', words: Record<string, unknown> = { ...(built === 'ko' ? ko : en) }, given = new Set<string>();
  if (own) for (const key of Object.keys(en)) {
    if (!Object.prototype.propertyIsEnumerable.call(own, key)) continue;
    const word = (own as Record<string, unknown>)[key];
    if (word !== undefined) { words[key] = word; given.add(key); }
  }
  return { words: words as A2uiWords, wordLang: (key) => (given.has(key) || subtag(locale) === built ? locale : built) };
};

/* web_core's own check messages (and this package's), used when the agent's check has none: shown in the session's
   language. A message the agent wrote is shown as it is. */
const FIXED: [string, keyof A2uiWords][] = [
  ['Validation failed', 'invalid'], ['This field is required.', 'required'], ['Value must be a valid number.', 'number'],
  ['Please enter a valid email address (e.g. user@example.com).', 'email'], ['Value does not match required pattern.', 'format'],
  ['Value exceeds the maximum length for pattern matching.', 'tooLong'], ['The pattern is not one this renderer runs.', 'unchecked'],
];
const COUNTED: [RegExp, 'minLength' | 'maxLength' | 'minValue' | 'maxValue'][] = [
  [/^Minimum length is (.+)\.$/, 'minLength'], [/^Maximum length is (.+)\.$/, 'maxLength'],
  [/^Minimum value is (.+)\.$/, 'minValue'], [/^Maximum value is (.+)\.$/, 'maxValue'],
];
/** a part of a message: one of the session's words (`word` names it, so its language is known) or the agent's text */
export type MessagePart = { text: string; word?: keyof A2uiWords };
export function checkPart(message: string, words: A2uiWords): MessagePart {
  for (const [en, key] of FIXED) if (message === en) return { text: words[key] as string, word: key };
  for (const [re, key] of COUNTED) { const m = re.exec(message); if (m) return { text: words[key](m[1]), word: key }; }
  return { text: message };
}
export const checkText = (message: string, words: A2uiWords): string => checkPart(message, words).text;

/** a value the agent bound to a text, as text: a string, a number, a boolean, or a list of them (a ChoicePicker's value),
    joined with commas; undefined for anything else. An object is no text, and converting one can throw (its `toString`
    may be data) and take the page's tree down */
export function asText(v: unknown): string | undefined {
  if (typeof v === 'string') return v;
  if (typeof v === 'number' || typeof v === 'boolean' || typeof v === 'bigint') return String(v);
  if (!Array.isArray(v)) return undefined;
  const items: string[] = [];
  for (const x of v) { const s = x == null ? '' : Array.isArray(x) ? undefined : asText(x); if (s === undefined) return undefined; items.push(s); }
  return items.join(',');
}

/** what was thrown, for a report: an error's message, else a primitive's text; cut short, and never thrown from */
export const thrownSaid = (e: unknown): string => {
  try {
    const text = e instanceof Error ? e.message : e === null || typeof e !== 'object' && typeof e !== 'function' && typeof e !== 'symbol' ? `${e as string}` : undefined;
    return typeof text === 'string' && text ? text.slice(0, 200) : 'an error with no message';
  } catch { return 'an error with no message'; }
};
