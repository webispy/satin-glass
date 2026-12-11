/* The words components write themselves, by the locale in effect: the tables are in words.ts (no React, so
   plain functions such as describeWeekdays can read them on a server). Internal: not exported from the package. */
import { useLocale } from './foundation';
import { messagesFor, type Messages } from './words';
export { messagesFor, type Messages };

/** the locale in effect for a component: its own `locale` prop, else the theme's (else 'en-US') */
export function useLocaleOf(own?: string): string {
  const theme = useLocale();
  return own ?? theme;
}

/** the words for a component: by its own `locale` prop when it has one, else by the theme's locale */
export const useMessages = (own?: string): Messages => messagesFor(useLocaleOf(own));
