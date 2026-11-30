/* Conversation parts (0.8): messages, and (later) the list that holds them and the composer. */
import { useState } from 'react';
import { Avatar, Code, IconButton, Message, MessageCopyButton, Prose, Stack } from '@satin-glass/react';
import { ListTree, Pencil, ThumbsDown, ThumbsUp } from 'lucide-react';
import type { MouseEvent } from 'react';
import { Demo, Page, Section, Usage } from '../shared';
import { L, useT } from '../i18n';
import ConversationMessage from '../examples/conversation-message';
import conversationMessageSrc from '../examples/conversation-message?raw';

function Messages() {
  const t = useT();
  const [vote, setVote] = useState<'up' | 'down' | null>(null);
  const [shown, setShown] = useState(false);
  /* the whole turn opens its calls on a plain click in its text or space (not on a control, nor when text was being
     selected); the keyboard uses the Show calls button */
  const turnClick = (e: MouseEvent<HTMLElement>) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    if ((e.target as Element).closest('a, button, input, textarea, select, [contenteditable], [tabindex]')) return;
    if (String(getSelection() ?? '').length > 0) return;
    setShown(true);
  };
  const [sent, setSent] = useState<'failed' | 'sending' | 'sent'>('failed');
  const retry = () => { setSent('sending'); setTimeout(() => setSent('sent'), 1200); };
  const markdown = t({ en: 'Use **`Prose`** for rich text. A wide table scrolls inside its own wrapper, so the page does not.', ko: '리치 텍스트에는 **`Prose`**를 쓰세요. 넓은 표는 래퍼 안에서 스크롤되어 페이지가 넓어지지 않습니다.' });
  const time = (iso: string, text: string) => <time dateTime={iso}>{text}</time>;
  return (
    <Section title={t({ en: 'Message', ko: '메시지' })} intro={<L
      en={<>One turn in a conversation. The person's own message (<Code>speaker="user"</Code>) is a bubble at the end of the line; an answer (<Code>"assistant"</Code>) is open text across the column, since answers hold tables, code and long paragraphs; a notice (<Code>"system"</Code>) is a centred line. Each is an article named by who spoke and when, so a screen reader can move from message to message. The app's buttons go in <Code>actions</Code>, shown after the content and reached with Tab (never only on hover). <Code>MessageCopyButton</Code> copies the text you give it, such as the answer's Markdown. A message the person sent can be <Code>"sending"</Code> or <Code>"failed"</Code>, with a Retry button. <Code>meta</Code> adds the app's line under an answer (model calls, time, a stop reason), and <Code>selected</Code> marks the turn the app shows in detail, such as its calls in a side panel. For a request and its answer, put <Code>selected</Code> on the answer, or on the request until the answer arrives. A click anywhere on the turn can also select it, using the app's own handler as below; from the keyboard, use the button in <Code>actions</Code>.</>}
      ko={<>대화의 한 턴입니다. 사용자가 보낸 메시지(<Code>speaker="user"</Code>)는 줄 끝의 말풍선, 답변(<Code>"assistant"</Code>)은 표·코드·긴 문단이 들어가므로 열 전체에 펼친 텍스트, 알림(<Code>"system"</Code>)은 가운데 한 줄입니다. 메시지마다 누가 언제 말했는지로 이름 붙은 article이라 스크린 리더로 메시지 사이를 오갈 수 있습니다. 앱의 버튼은 <Code>actions</Code>에 넣으며, 내용 뒤에 늘 보이고 Tab으로 이동할 수 있습니다(호버할 때만 드러나는 방식이 아닙니다). <Code>MessageCopyButton</Code>은 넘긴 텍스트(답변의 마크다운 등)를 복사합니다. 사용자가 보낸 메시지는 <Code>"sending"</Code>이나 <Code>"failed"</Code>가 될 수 있고, 실패하면 다시 시도할 수 있습니다. <Code>meta</Code>는 답변 아래에 앱이 넣는 한 줄(모델 호출 수, 걸린 시간, 중단 이유)을 붙이고, <Code>selected</Code>는 앱이 자세히 보여 주는 턴(사이드 패널의 호출 목록 등)을 표시합니다. 요청과 답변 한 쌍에서는 <Code>selected</Code>를 답변에 주고, 답변이 오기 전까지는 요청에 줍니다. 아래 예제처럼 앱의 핸들러로 턴 아무 곳이나 클릭하면 선택되게 할 수도 있고, 키보드로는 <Code>actions</Code>의 버튼으로 선택합니다.</>} />}>
      <Demo col data-demo="messages" caption={<L en="Retry sends the failed message again. Show calls (or a click on the answer) marks the answer as the turn shown in detail." ko="다시 시도를 누르면 실패한 메시지를 다시 보냅니다. 호출 보기를 누르거나 답변을 클릭하면 그 답변이 자세히 보는 턴으로 표시됩니다." />}>
        <Stack gap={4} style={{ width: '100%' }}>
          <Message speaker="system" time={time('2026-11-30T10:40', t({ en: '10:40', ko: '오전 10:40' }))}>{t({ en: 'Conversation started', ko: '대화를 시작했습니다' })}</Message>
          <Message speaker="user" time={time('2026-11-30T10:41', t({ en: '10:41', ko: '오전 10:41' }))}>{t({ en: 'How do I show an answer that has a table in it?\nIt is wider than a phone.', ko: '표가 들어 있는 답변은 어떻게 보여 주나요?\n휴대폰보다 넓어요.' })}</Message>
          <Message speaker="assistant" author={t({ en: 'Assistant', ko: '어시스턴트' })} avatar={<Avatar size={24} />} time={time('2026-11-30T10:42', t({ en: '10:42', ko: '오전 10:42' }))}
            selected={shown} onClick={turnClick} meta={t({ en: '3 model calls · 12 s', ko: '모델 호출 3회 · 12초' })}
            actions={<>
              <IconButton size="sm" label={t({ en: 'Show calls', ko: '호출 보기' })} icon={<ListTree />} onClick={() => setShown(true)} />
              <MessageCopyButton copyText={markdown} />
              <IconButton size="sm" label={t({ en: 'Good answer', ko: '좋은 답변' })} icon={<ThumbsUp />} aria-pressed={vote === 'up'} onClick={() => setVote(vote === 'up' ? null : 'up')} />
              <IconButton size="sm" label={t({ en: 'Bad answer', ko: '아쉬운 답변' })} icon={<ThumbsDown />} aria-pressed={vote === 'down'} onClick={() => setVote(vote === 'down' ? null : 'down')} />
            </>}>
            <Prose size="sm">
              <p>{t({ en: 'Use ', ko: '리치 텍스트에는 ' })}<strong><code>Prose</code></strong>{t({ en: ' for rich text. A wide table scrolls inside its own wrapper, so the page does not.', ko: '를 쓰세요. 넓은 표는 래퍼 안에서 스크롤되어 페이지가 넓어지지 않습니다.' })}</p>
            </Prose>
          </Message>
          <Message speaker="user" status={sent} onRetry={retry} time={time('2026-11-30T10:43', t({ en: '10:43', ko: '오전 10:43' }))}
            actions={<IconButton size="sm" label={t({ en: 'Edit', ko: '수정' })} icon={<Pencil />} />}>
            {t({ en: 'Thanks! One more: https://example.com/a/very/long/link/that/has/to/break/somewhere/0123456789', ko: '고마워요! 하나 더요: https://example.com/a/very/long/link/that/has/to/break/somewhere/0123456789' })}
          </Message>
        </Stack>
      </Demo>
      <Usage example={ConversationMessage} code={conversationMessageSrc} />
    </Section>
  );
}

export function Conversation() {
  const t = useT();
  return (
    <Page title={t({ en: 'Conversation', ko: '대화' })} api={['Message', 'MessageCopyButton']} intro={<L
      en="Components for a conversation with a person or an assistant, starting with messages (the list and the composer come later). The text inside an answer is the app's, styled with Prose."
      ko="사람이나 어시스턴트와 나누는 대화를 위한 컴포넌트입니다. 지금은 메시지를 다루며, 목록과 입력란은 추후 추가됩니다. 답변 안의 텍스트는 앱이 렌더링하고 Prose로 스타일을 입힙니다." />}>
      <Messages />
    </Page>
  );
}
