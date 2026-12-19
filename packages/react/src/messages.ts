/* The words components write themselves, by the locale in effect: the built-in tables are in words.ts (no React, so
   plain functions such as describeWeekdays can read them on a server), and a theme's `messages` go over them
   (ThemeProvider, MessagesCtx). Every component reads its words through useMessages, so the theme's words reach it
   (test/messages-source.test.ts checks that no component reads the tables directly). Internal: not exported from the
   package. */
import { useContext } from 'react';
import { createContext } from './context';
import { useLocale } from './foundation';
import { MessagesCtx } from './utils';
import { wordsLocale } from './elapsed';
import { isSupplied, languageOf, messagesFor, wordsScope, type Messages } from './words';
export { isSupplied, type Messages };

/** the locale in effect for a component: its own `locale` prop, else the theme's (else 'en-US') */
export function useLocaleOf(own?: string): string {
  const theme = useLocale();
  return own ?? theme;
}

/** the words for a component: the theme's (its `messages` over the built-in words) when the component's language
    and script are the theme's; the built-in words of its own language when its own `locale` prop names another */
export function useMessages(own?: string): Messages {
  const ctx = useContext(MessagesCtx), locale = useLocaleOf(own);
  return wordsScope(locale) === ctx.scope ? ctx.table : messagesFor(locale);
}

/** the `lang` for a built-in word in a field that takes the language around it (a picker's placeholder, its buttons):
    English under 'ja-JP', where the built-in words fall back to English; none for the app's word (`own`, true when
    it is), or when the built-in words are in the locale's language already */
export const fallbackLang = (locale: string, own: boolean) => {
  const built = wordsLocale(locale);
  return own || languageOf(built) === languageOf(locale) ? undefined : built;
};

/** the `lang` for a word a component with a `locale` of its own writes among the page's: the language the built-in word
    is written in where it is not the theme's; none for the app's word (`own`, given as an option, or the theme's), which
    is in the page's */
export function useWordLang(locale?: string) {
  const theme = useLocale(), built = wordsLocale(useLocaleOf(locale));
  const lang = languageOf(built) === languageOf(theme) ? undefined : built;
  return (own: unknown, section: object, key: string): string | undefined => (own !== undefined || isSupplied(section, key) ? undefined : lang);
}

/** the new-tab notice a Link inside a component draws in that component's words (Citation's card, SourceList): the
    text in the component's locale and the language it is written in (none for an app's word, which is in the page's) */
export const NoticeCtx = /* @__PURE__ */ createContext<{ text: string; lang?: string } | null>(null);
