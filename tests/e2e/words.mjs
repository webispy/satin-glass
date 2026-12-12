// The words components write themselves (packages/react/src/words.ts), for a locale (by default the one the suites run
// in: en-US with E2E_LANG=en, else ko-KR), so a check of a built-in word follows the table instead of a copy of it:
// words().pagination.next, words('en-US').table.copied(2). Only for a component's own default: a docs demo that passes
// `labels` or a prop such as `dismissLabel` writes its own.
import { LANG } from './pw.mjs';
import { messagesFor } from '../../packages/react/src/words.ts';

export const words = (locale = LANG === 'en' ? 'en-US' : 'ko-KR') => messagesFor(locale);
