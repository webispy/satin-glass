/* The type of a complete translation (#826), as an app uses it. `pnpm typecheck` is what checks the types here: it fails
   when a line marked as an expected error compiles. */
import { describe, expect, it } from 'vitest';
import { createTheme, type Messages, type MessagesOverride } from '../src/index';
import { messagesFor } from '../src/words';

const full: Messages = messagesFor('en-US');
const { cancel: _cancel, ...noCancel } = full;
const { hour: _hour, ...noHour } = full.time;

describe('Messages', () => {
  it('takes a whole translation, which a theme takes as its messages', () => {
    const ja = { ...full, cancel: 'キャンセル', time: { ...full.time, hour: '時' }, remove: (name) => (name ? `${name}を削除` : '削除'), numberClamped: (value, bound) => `${bound === 'max' ? '最大' : '最小'}${value}` } satisfies Messages;
    const over: MessagesOverride = ja;
    expect(createTheme({ locale: 'ja-JP', messages: ja }).messages).toBe(over);
  });
  it('refuses a word left out, at the top and in a section, one of the wrong kind and a key it does not have', () => {
    // @ts-expect-error cancel is missing
    const top = { ...noCancel } satisfies Messages;
    // @ts-expect-error time.hour is missing
    const section = { ...full, time: { ...noHour } } satisfies Messages;
    // @ts-expect-error cancel is a string
    const kind = { ...full, cancel: () => 'キャンセル' } satisfies Messages;
    // @ts-expect-error resizePane is built from a name
    const built = { ...full, resizePane: 'サイズ変更' } satisfies Messages;
    // @ts-expect-error there is no such word
    const gone = { ...full, cancelled: 'キャンセル' } satisfies Messages;
    expect([top, section, kind, built, gone]).toHaveLength(5);
  });
  it('checks some sections alone', () => {
    const some = { cancel: 'キャンセル', weekdays: { never: 'なし', every: '毎日', weekdays: '平日', weekends: '週末' } } satisfies Pick<Messages, 'cancel' | 'weekdays'>;
    // @ts-expect-error weekends is missing
    const part = { weekdays: { never: 'なし', every: '毎日', weekdays: '平日' } } satisfies Pick<Messages, 'weekdays'>;
    expect(createTheme({ messages: some }).messages).toBe(some); expect(part.weekdays.never).toBe('なし');
  });
});
