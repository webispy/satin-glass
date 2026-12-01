/* Conversation parts: messages, the list that holds them, and the composer they are written in. */
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type MouseEvent } from 'react';
import { AttachmentCard, Avatar, Button, Chip, Code, Composer, IconButton, Link, Menu, MenuItem, Message, MessageCopyButton, MessageList, Popover, Prose, Stack, Switch, Text, TextField } from '@satin-glass/react';
import { Cpu, ListChecks, ListTree, Pencil, ThumbsDown, ThumbsUp, Wrench } from 'lucide-react';
import { Demo, Page, Section, Usage } from '../shared';
import { L, useLocale, useT } from '../i18n';
import ConversationMessage from '../examples/conversation-message';
import conversationMessageSrc from '../examples/conversation-message?raw';
import ConversationComposer from '../examples/conversation-composer';
import conversationComposerSrc from '../examples/conversation-composer?raw';
import ConversationMessageList from '../examples/conversation-message-list';
import conversationMessageListSrc from '../examples/conversation-message-list?raw';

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

type Upload = { id: number; name: string; bytes: number; mimeType: string; progress: number };
type ComposerTurn = { id: number; speaker: 'user' | 'assistant'; text: string; files?: string[]; stopped?: boolean };
type Model = 'standard' | 'fast' | 'thorough';
/* files the Attach button adds in turn (the demo has no picker): an upload is simulated for each */
const SAMPLES = [
  { name: 'interview-notes.pdf', bytes: 482_000, mimeType: 'application/pdf' },
  { name: 'survey-results.csv', bytes: 31_400, mimeType: 'text/csv' },
  { name: 'whiteboard.png', bytes: 1_250_000, mimeType: 'image/png' },
];

function Composers() {
  const t = useT();
  const models: Record<Model, string> = { standard: t({ en: 'Standard', ko: '표준' }), fast: t({ en: 'Fast', ko: '빠름' }), thorough: t({ en: 'Thorough', ko: '꼼꼼함' }) };
  /* Fast by default: turn on Plan first to see a blocked send (the Fast model cannot plan), then choose another model
     or turn Plan first off */
  const [model, setModel] = useState<Model>('fast');
  const [plan, setPlan] = useState(false);
  const [modelOpen, setModelOpen] = useState(false), [modelChip, setModelChip] = useState<HTMLElement | null>(null);
  const [toolsOpen, setToolsOpen] = useState(false), [toolsChip, setToolsChip] = useState<HTMLElement | null>(null);
  const [web, setWeb] = useState(true), [code, setCode] = useState(false);
  const [uploads, setUploads] = useState<Upload[]>([]);
  const [turns, setTurns] = useState<ComposerTurn[]>([]);
  const [status, setStatus] = useState<'idle' | 'sending' | 'streaming' | 'stopping'>('idle');
  const next = useRef(0), sample = useRef(0);
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>());
  const later = (fn: () => void, ms: number) => { const id = setTimeout(() => { timers.current.delete(id); fn(); }, ms); timers.current.add(id); };
  useEffect(() => () => { for (const id of timers.current) clearTimeout(id); }, []);

  /* a simulated upload: four steps to done, unless it is cancelled */
  const gone = useRef(new Set<number>());
  const step = (id: number, p: number) => later(() => {
    if (gone.current.has(id)) return;
    setUploads((now) => now.map((u) => (u.id === id ? { ...u, progress: p } : u)));
    if (p < 1) step(id, Math.min(1, p + 0.25));
  }, 350);
  const add = (files: { name: string; bytes: number; mimeType: string }[]) => {
    const added = files.map((f) => ({ ...f, id: next.current++, progress: 0 }));
    setUploads((now) => [...now, ...added]);
    for (const u of added) step(u.id, 0.25);
  };
  const drop = (id: number) => { gone.current.add(id); setUploads((now) => now.filter((x) => x.id !== id)); };
  const uploading = uploads.some((u) => u.progress < 1);

  /* a fake answer, a word at a time; Stop ends it where it is, and the made-up request settles a moment later */
  const streaming = useRef<number | null>(null);
  const answer = t({
    en: 'Here is a plan. First I read the files you attached and list the questions they leave open. Then I check each against the survey results and mark the ones the data cannot answer. Last, I draft a one-page summary with the open questions at the end.',
    ko: '이렇게 진행하겠습니다. 먼저 첨부한 파일을 읽고 남은 질문을 정리합니다. 그다음 각 질문을 설문 결과와 대조해 보고, 데이터로 답할 수 없는 질문을 표시합니다. 마지막으로 남은 질문을 끝에 정리한 한 페이지짜리 요약을 작성합니다.',
  });
  const stream = (id: number, words: string[], i: number) => later(() => {
    if (streaming.current !== id) return;
    setTurns((now) => now.map((x) => (x.id === id ? { ...x, text: words.slice(0, i + 1).join(' ') } : x)));
    if (i + 1 < words.length) stream(id, words, i + 1);
    else { streaming.current = null; setStatus('idle'); }
  }, 110);
  const send = (text: string) => {
    const files = uploads.map((u) => u.name);
    setTurns((now) => [...now, { id: next.current++, speaker: 'user', text, files }]);
    setUploads([]);
    setStatus('sending');
    later(() => {
      const id = next.current++;
      streaming.current = id;
      setTurns((now) => [...now, { id, speaker: 'assistant', text: '' }]);
      setStatus('streaming');
      stream(id, answer.split(' '), 0);
    }, 600);
  };
  const stop = () => {
    const id = streaming.current;
    streaming.current = null;
    setStatus('stopping');
    later(() => {
      setTurns((now) => now.map((x) => (x.id === id ? { ...x, stopped: true } : x)));
      setStatus('idle');
    }, 500);
  };

  const reason = plan && model === 'fast'
    ? t({ en: 'The Fast model cannot plan first. Choose another model or turn off Plan first.', ko: '빠름 모델로는 먼저 계획할 수 없습니다. 다른 모델을 고르거나 먼저 계획을 꺼 주세요.' })
    : uploading ? t({ en: 'Wait for the files to finish uploading.', ko: '파일 업로드가 끝날 때까지 기다려 주세요.' }) : undefined;
  const [last, setLast] = useState<string | null>(null), [sent, setSent] = useState(0);
  return (
    <Section title={t({ en: 'Composer', ko: '입력란' })} intro={<L
      en={<>The message input. The field grows with its text, one row to eight by default (<Code>minRows</Code>, <Code>maxRows</Code>), then scrolls. Enter sends and Shift+Enter adds a line; with <Code>sendKey="mod+enter"</Code>, Ctrl+Enter or Command+Enter sends and Enter adds a line. Nothing is sent while an IME is composing: the Enter that commits a Korean syllable only commits it. <Code>onSend</Code> gets the draft exactly as typed, and an uncontrolled draft is emptied once <Code>onSend</Code> returns. One button sends, shows <Code>status="sending"</Code>, and becomes Stop while an answer streams (<Code>"streaming"</Code> with <Code>onStop</Code>); it keeps its place and the focus. Once Stop is pressed, set <Code>"stopping"</Code> until the request settles: the button shows it is stopping and ignores presses. When the app cannot send, <Code>blockedReason</Code> is shown under the controls and read with the button, which stays reachable by keyboard. To lock the draft while a turn runs but keep Stop, set <Code>readOnly</Code> with <Code>"streaming"</Code> and <Code>onStop</Code> (<Code>disabled</Code> disables Stop as well), and explain why in <Code>blockedReason</Code>, since a placeholder shows only while the draft is empty. The app's controls go in <Code>leading</Code> and <Code>trailing</Code>, its attachment cards in <Code>attachments</Code>; <Code>onAttach</Code> adds an Attach files button, and <Code>onFiles</Code> takes pasted and dropped files. A drop also passes its <Code>DataTransfer</Code>, so a dropped folder can be read with <Code>webkitGetAsEntry()</Code> before the first <Code>await</Code>. For an Attach menu (Choose files, Choose folder), leave <Code>onAttach</Code> out and put your own <Code>IconButton</Code> in <Code>trailing</Code> to anchor the menu, as the model chip below anchors its own. On a chat screen, put the list and the composer in a flex column as tall as the visible part of the window, the list with <Code>flex: 1</Code> and <Code>min-block-size: 0</Code>: the composer grows upwards, and the list gives up the room and stays at the latest message. The <Link href="#/conversation-example">Conversation example</Link> shows this in full screen. The composer announces nothing: the conversation does.</>}
      ko={<>메시지를 입력하는 곳입니다. 필드는 글에 맞춰 늘어나며, 기본으로 한 줄에서 여덟 줄까지 늘어난 뒤 스크롤됩니다(<Code>minRows</Code>, <Code>maxRows</Code>). Enter로 보내고 Shift+Enter로 줄을 바꿉니다. <Code>sendKey="mod+enter"</Code>를 주면 Ctrl+Enter나 Command+Enter로 보내고 Enter로 줄을 바꿉니다. IME로 조합하는 동안에는 보내지 않습니다. 한글 음절을 확정하는 Enter는 확정만 합니다. <Code>onSend</Code>는 입력한 그대로의 글을 받고, 비제어 입력란은 보낸 뒤 비워집니다. 버튼 하나가 보내기를 맡고, <Code>status="sending"</Code>일 때는 보내는 중임을 보여 주며, 답변이 스트리밍되는 동안(<Code>onStop</Code>을 준 <Code>"streaming"</Code>)에는 중지 버튼이 됩니다. 버튼의 자리와 포커스는 그대로입니다. 중지를 누른 뒤에는 요청이 끝날 때까지 <Code>"stopping"</Code>을 주세요. 버튼이 중지 중임을 보여 주며 눌러도 동작하지 않습니다. 앱이 보낼 수 없을 때는 <Code>blockedReason</Code>이 컨트롤 아래에 보이고 버튼의 설명으로 읽히며, 버튼은 계속 키보드로 포커스할 수 있습니다. 턴이 진행되는 동안 수정은 막고 중지 버튼은 남겨 두려면 <Code>"streaming"</Code>과 <Code>onStop</Code>에 <Code>readOnly</Code>를 함께 주세요(<Code>disabled</Code>는 중지 버튼까지 막습니다). 플레이스홀더는 입력한 글이 없을 때만 보이므로 그 이유는 <Code>blockedReason</Code>으로 알립니다. 앱의 컨트롤은 <Code>leading</Code>과 <Code>trailing</Code>에, 첨부 파일 카드는 <Code>attachments</Code>에 넣습니다. <Code>onAttach</Code>를 주면 파일 첨부 버튼이 생기고, <Code>onFiles</Code>는 붙여 넣거나 끌어 놓은 파일을 받습니다. 끌어 놓을 때는 <Code>DataTransfer</Code>도 함께 넘어오므로, 첫 <Code>await</Code> 전에 <Code>webkitGetAsEntry()</Code>로 폴더를 읽을 수 있습니다. 첨부 메뉴(파일 선택, 폴더 선택)가 필요하면 <Code>onAttach</Code>를 빼고 직접 <Code>IconButton</Code>을 <Code>trailing</Code>에 넣어 메뉴의 앵커로 쓰세요. 아래 모델 칩과 같은 방식입니다. 대화 화면에서는 목록과 입력란을 창에서 보이는 영역 높이의 세로 flex 컨테이너에 넣고, 목록에 <Code>flex: 1</Code>과 <Code>min-block-size: 0</Code>을 주세요. 입력란은 위로 늘어나고, 목록은 그만큼 자리를 내주면서 최신 메시지에 머뭅니다. <Link href="#/conversation-example">대화 예제</Link>의 전체 화면에서 이렇게 동작하는 모습을 볼 수 있습니다. 입력란은 스크린 리더에 아무것도 알리지 않으며, 알림은 대화가 맡습니다.</>} />}>
      <Demo col data-demo="composer" caption={<L
        en="Ctrl+Enter or Command+Enter sends. Attach files adds a file with a simulated upload (pasting or dropping files works too); sending waits until the uploads finish. Plan first cannot run on the Fast model: turn it on to see the reason, then choose another model or turn it off. The answer is made up. Stop ends it where it is and shows Stopping until the request settles."
        ko="Ctrl+Enter나 Command+Enter로 보냅니다. 파일 첨부 버튼을 누르면 파일이 추가되며 업로드가 시뮬레이션됩니다(파일을 붙여 넣거나 끌어 놓아도 됩니다). 업로드가 끝날 때까지는 보낼 수 없습니다. 빠름 모델로는 먼저 계획을 실행할 수 없습니다. 먼저 계획을 켜면 보낼 수 없는 이유가 보이고, 다른 모델을 고르거나 먼저 계획을 끄면 다시 보낼 수 있습니다. 답변은 예시 문구이며, 중지를 누르면 그 자리에서 멈추고 요청이 끝날 때까지 버튼이 중지 중으로 표시됩니다." />}>
        <Stack gap={4} style={{ width: '100%' }}>
          {turns.length > 0 && (
            <Stack gap={4} data-turns="">
              {turns.map((x) => (x.speaker === 'user'
                ? <Message key={x.id} speaker="user">{[x.text, x.files?.length ? x.files.join(', ') : ''].filter(Boolean).join('\n')}</Message>
                : <Message key={x.id} speaker="assistant" author={t({ en: 'Assistant', ko: '어시스턴트' })} meta={x.stopped ? t({ en: 'Stopped', ko: '중지됨' }) : undefined}>{x.text}</Message>))}
            </Stack>
          )}
          <Composer
            minRows={2}
            sendKey="mod+enter"
            placeholder={t({ en: 'Ask about your files', ko: '파일에 대해 물어보세요' })}
            status={status}
            onStop={stop}
            onSend={send}
            blockedReason={reason}
            onAttach={() => { add([SAMPLES[sample.current % SAMPLES.length]]); sample.current++; }}
            onFiles={(files) => add(files.map((f) => ({ name: f.name, bytes: f.size, mimeType: f.type })))}
            hasSendableAttachments={uploads.length > 0 && !uploading}
            attachments={uploads.length > 0 && uploads.map((u) => (
              <AttachmentCard key={u.id} name={u.name} bytes={u.bytes} mimeType={u.mimeType}
                status={u.progress < 1 ? 'uploading' : 'done'} progress={u.progress}
                onCancel={() => drop(u.id)} onRemove={() => drop(u.id)} />
            ))}
            leading={<>
              <Chip icon={<ListChecks />} selected={plan} onSelectedChange={setPlan}>{t({ en: 'Plan first', ko: '먼저 계획' })}</Chip>
              <Chip ref={setModelChip} icon={<Cpu />} aria-haspopup="menu" aria-expanded={modelOpen} onClick={() => setModelOpen((v) => !v)}>{models[model]}</Chip>
              <Chip ref={setToolsChip} icon={<Wrench />} aria-haspopup="dialog" aria-expanded={toolsOpen} onClick={() => setToolsOpen((v) => !v)}>{t({ en: 'Tools', ko: '도구' })}</Chip>
            </>}
          />
        </Stack>
        <Menu open={modelOpen} onClose={() => setModelOpen(false)} anchor={modelChip} aria-label={t({ en: 'Model', ko: '모델' })}>
          {(Object.keys(models) as Model[]).map((m) => <MenuItem key={m} checked={model === m} onSelect={() => setModel(m)}>{models[m]}</MenuItem>)}
        </Menu>
        <Popover open={toolsOpen} onClose={() => setToolsOpen(false)} anchor={toolsChip} aria-labelledby="composer-tools-title">
          <Stack gap={2} style={{ minWidth: 220 }}>
            <Text id="composer-tools-title" variant="headline">{t({ en: 'Tools', ko: '도구' })}</Text>
            <div className="label-row"><Text>{t({ en: 'Web search', ko: '웹 검색' })}</Text><Switch checked={web} onChange={setWeb} aria-label={t({ en: 'Web search', ko: '웹 검색' })} /></div>
            <div className="label-row"><Text>{t({ en: 'Run code', ko: '코드 실행' })}</Text><Switch checked={code} onChange={setCode} aria-label={t({ en: 'Run code', ko: '코드 실행' })} /></div>
          </Stack>
        </Popover>
      </Demo>
      <Demo col data-demo="composer-minimal" caption={<L
        en={<>The least to set: <Code>{'<Composer onSend={send} />'}</Code>. Enter sends, Shift+Enter adds a line.</>}
        ko={<>최소 설정: <Code>{'<Composer onSend={send} />'}</Code>. Enter로 보내고 Shift+Enter로 줄을 바꿉니다.</>} />}>
        <Stack gap={2} style={{ width: '100%' }}>
          <Composer onSend={(text) => { setLast(text); setSent((n) => n + 1); }} />
          <Text variant="footnote" tone="secondary" data-last="" data-sent={sent}>{last === null ? t({ en: 'Nothing sent yet.', ko: '아직 보낸 메시지가 없습니다.' }) : t({ en: `Sent: ${last}`, ko: `보낸 메시지: ${last}` })}</Text>
        </Stack>
      </Demo>
      <Usage example={ConversationComposer} code={conversationComposerSrc} />
    </Section>
  );
}

/* ---- MessageList: a live conversation, and a long history */
type Turn = { id: string; speaker: 'user' | 'assistant' | 'system'; text: string; at: number };
const MIN = 60_000;
/* the reader's own zone: the docs run in the browser only, so the days are the reader's */
const zone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

function useClock(locale: string) {
  return useMemo(() => new Intl.DateTimeFormat(locale, { hour: 'numeric', minute: '2-digit', timeZone: zone() }), [locale]);
}

function LiveList() {
  const t = useT(), locale = useLocale();
  const clock = useClock(locale);
  /* the times, by the reader's calendar (a day is not always 24 hours): two earlier pages to load (two and three days
     ago), yesterday evening, and a few minutes ago, never later than now */
  const now0 = useMemo(() => Date.now(), []);
  const on = useCallback((daysAgo: number, hour: number, minute = 0) => { const d = new Date(now0); return new Date(d.getFullYear(), d.getMonth(), d.getDate() - daysAgo, hour, minute).getTime(); }, [now0]);
  const day0 = useMemo(() => on(0, 0), [on]);
  const words = useMemo(() => ({
    q: [t({ en: 'Can the list keep my place while an answer streams in?', ko: '답변이 들어오는 동안 읽던 자리를 지켜 주나요?' }),
      t({ en: 'And earlier messages?', ko: '이전 메시지는요?' }),
      t({ en: 'What about a very long history?', ko: '아주 긴 대화는 어떤가요?' })],
    a: [t({ en: 'Yes. While you are at the end it follows; scroll up and it stays where you are.', ko: '네. 끝에 있으면 따라가고, 위로 스크롤하면 그 자리에 머뭅니다.' }),
      t({ en: 'They load as you come near the top, without the view moving.', ko: '맨 위에 가까워지면 불러오고, 보던 화면은 움직이지 않습니다.' }),
      t({ en: 'Only the messages around the view are mounted.', ko: '화면 근처의 메시지만 마운트합니다.' })],
  }), [t]);
  const page = useCallback((p: number): Turn[] => Array.from({ length: 6 }, (_, i) => ({
    id: `old${p}-${i}`, speaker: i % 2 ? 'assistant' : 'user', text: i % 2 ? words.a[(p + i) % 3] : words.q[(p + i) % 3], at: on(p + 2, 10 + i),
  })), [on, words]);
  const [items, setItems] = useState<Turn[]>(() => [
    { id: 'y0', speaker: 'system', text: t({ en: 'Conversation started', ko: '대화를 시작했습니다' }), at: on(1, 20) },
    { id: 'y1', speaker: 'user', text: words.q[0], at: on(1, 20, 1) },
    { id: 'y2', speaker: 'assistant', text: words.a[0], at: on(1, 20, 2) },
    { id: 't1', speaker: 'user', text: words.q[1], at: Math.min(now0, Math.max(day0, now0 - 6 * MIN)) },
    { id: 't2', speaker: 'assistant', text: words.a[1], at: Math.min(now0, Math.max(day0, now0 - 5 * MIN)) },
  ]);
  /* two pages of older history; the first try fails, so Retry shows */
  const pages = useRef(0), failedOnce = useRef(false);
  const [hasOlder, setHasOlder] = useState(true);
  const loadOlder = useCallback(() => new Promise<void>((done, fail) => setTimeout(() => {
    if (!failedOnce.current) { failedOnce.current = true; fail(new Error('offline')); return; }
    const p = pages.current++;
    setItems((xs) => [...page(p), ...xs]);
    if (pages.current >= 2) setHasOlder(false);
    done();
  }, 900)), [page]);
  /* sending: the person's message, then an answer streaming in, a few words at a time */
  const [draft, setDraft] = useState('');
  const n = useRef(0), timer = useRef<ReturnType<typeof setInterval>>(undefined);
  useEffect(() => () => clearInterval(timer.current), []);
  const answer = t({
    en: 'Here is a longer answer, so you can try it. While it streams, the list stays at the end as the text grows. Scroll up a little and it stops following: the answer goes on below, and Jump to latest appears (with a count if more messages arrive). Scroll back to the end, or press the button, and it follows again. Earlier messages load as you come near the top, and the message you were reading stays where it was. Each day starts with its date; today and yesterday are shown as "Today" and "Yesterday".',
    ko: "직접 해 볼 수 있도록 조금 긴 답변입니다. 답변이 들어오는 동안 글이 늘어나도 목록은 끝에 머뭅니다. 위로 조금 스크롤하면 따라가기를 멈춥니다. 답변은 아래에서 계속 이어지고, 최신 메시지로 이동 버튼이 나타납니다(그사이 새 메시지가 오면 개수도 함께 표시합니다). 끝으로 다시 스크롤하거나 버튼을 누르면 다시 따라갑니다. 맨 위에 가까워지면 이전 메시지를 불러오고, 읽던 메시지는 그 자리에 그대로 있습니다. 날마다 첫 메시지 위에 날짜가 표시되고, 오늘과 어제는 '오늘'과 '어제'로 표시합니다.",
  });
  const send = (e: FormEvent) => {
    e.preventDefault();
    const k = n.current++, text = draft.trim() || t({ en: 'Show me how it follows.', ko: '어떻게 따라가는지 보여 주세요.' });
    setDraft('');
    clearInterval(timer.current);
    setItems((xs) => [...xs, { id: `u${k}`, speaker: 'user', text, at: Date.now() }, { id: `a${k}`, speaker: 'assistant', text: '', at: Date.now() }]);
    const parts = answer.split(/(?<= )/u);
    let i = 0;
    timer.current = setInterval(() => {
      i += 1;
      setItems((xs) => xs.map((x) => (x.id === `a${k}` ? { ...x, text: parts.slice(0, i).join('') } : x)));
      if (i >= parts.length) clearInterval(timer.current);
    }, 60);
  };
  const renderItem = useCallback((m: Turn) => {
    const time = <time dateTime={new Date(m.at).toISOString()}>{clock.format(m.at)}</time>;
    if (m.speaker === 'system') return <Message speaker="system" time={time}>{m.text}</Message>;
    return (
      <Message speaker={m.speaker} time={time} author={m.speaker === 'assistant' ? t({ en: 'Assistant', ko: '어시스턴트' }) : undefined}
        actions={m.speaker === 'assistant' ? <MessageCopyButton copyText={m.text} /> : undefined}>
        {m.text || '…'}
      </Message>
    );
  }, [clock, t]);
  /* a "Follow latest" switch: off, the list stays where it is as messages arrive (Jump to latest still goes to the end
     once); on, it follows again from the end */
  const [paused, setPaused] = useState(false), [follow, setFollow] = useState(true);
  return (
    <div className="docs-chat" data-demo="messagelist">
      <label className="docs-chat__follow">
        <Switch size="sm" checked={!paused} onChange={(v) => { setPaused(!v); setFollow(v); }} />
        <span>{t({ en: 'Follow latest', ko: '최신 메시지 따라가기' })}</span>
      </label>
      <MessageList items={items} itemKey={(m) => m.id} renderItem={renderItem} dateOf={(m) => m.at} timeZone={zone()}
        follow={paused ? false : follow} onFollowChange={(v) => { if (!paused) setFollow(v); }}
        hasOlder={hasOlder} onLoadOlder={loadOlder} className="docs-chat__list" />
      <form className="docs-chat__composer" onSubmit={send}>
        <TextField aria-label={t({ en: 'Message', ko: '메시지' })} placeholder={t({ en: 'Message', ko: '메시지' })} value={draft} onChange={(e) => setDraft(e.target.value)} fieldClassName="docs-chat__field" />
        <Button type="submit" variant="filled">{t({ en: 'Send', ko: '보내기' })}</Button>
      </form>
    </div>
  );
}

/* the long history the checks read: 12,000 messages of mixed lengths, 13 minutes apart; the latest 10,000 open, and
   the earlier 2,000 load in two pages. Every seventh message has an action, except a run of 60 without one (Tab
   crosses it), and an answer can stream into the last one 20 times a second */
const LOREM = 'the list keeps the reader in place while earlier messages arrive and the latest answer grows below with tables code and long paragraphs'.split(' ');
type Long = Turn & { act: boolean };
function history(count: number, end: number): Long[] {
  let seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  return Array.from({ length: count }, (_, i) => {
    const len = 4 + Math.floor(rnd() ** 2 * 90);
    const text = Array.from({ length: len }, () => LOREM[Math.floor(rnd() * LOREM.length)]).join(' ');
    return { id: `h${i}`, speaker: i % 2 ? 'assistant' : 'user', text: `${i + 1}. ${text}`, at: end - (count - i) * 13 * MIN, act: i % 7 === 0 && !(i >= 11900 && i < 11960) };
  });
}
const EARLIER = 2000, PAGE = 1000;
function LongList({ fixture }: { fixture: Long[] }) {
  const t = useT(), locale = useLocale();
  const clock = useClock(locale);
  const [items, setItems] = useState(() => fixture.slice(EARLIER));
  const [streaming, setStreaming] = useState(false);
  useEffect(() => {
    if (!streaming) return;
    let i = 0;
    const id = setInterval(() => {
      i++;
      setItems((xs) => { const last = xs[xs.length - 1]; return [...xs.slice(0, -1), { ...last, text: `${last.text} ${LOREM[i % LOREM.length]}` }]; });
    }, 50);
    return () => clearInterval(id);
  }, [streaming]);
  const left = useRef(EARLIER), [hasOlder, setHasOlder] = useState(true);
  const loadOlder = useCallback(() => new Promise<void>((done) => setTimeout(() => {
    const n = left.current;
    left.current = n - PAGE;
    setItems((xs) => [...fixture.slice(n - PAGE, n), ...xs]);
    if (left.current <= 0) setHasOlder(false);
    done();
  }, 600)), [fixture]);
  const renderItem = useCallback((m: Long) => (
    <Message speaker={m.speaker === 'system' ? 'assistant' : m.speaker} time={<time dateTime={new Date(m.at).toISOString()}>{clock.format(m.at)}</time>}
      actions={m.act ? <MessageCopyButton copyText={m.text} /> : undefined}>{m.text}</Message>
  ), [clock]);
  return (
    <>
      <div className="docs-chat" data-demo="messagelist-long">
        <MessageList items={items} itemKey={(m) => m.id} renderItem={renderItem} dateOf={(m) => m.at} timeZone={zone()} className="docs-chat__list"
          hasOlder={hasOlder} onLoadOlder={loadOlder} aria-label={t({ en: 'A long conversation', ko: '긴 대화' })} />
      </div>
      <Button variant="tinted" size="sm" aria-pressed={streaming} onClick={() => setStreaming(!streaming)} data-demo-stream="">
        {t({ en: 'Stream into the last message', ko: '마지막 메시지에 글 이어 쓰기' })}
      </Button>
    </>
  );
}

/* opened on request, and only then is the history made (a mark tells the check when the list itself starts) */
function LongDemo() {
  const t = useT();
  const [fixture, setFixture] = useState<Long[] | null>(null);
  return fixture ? <LongList fixture={fixture} /> : (
    <Button variant="tinted" data-demo-open="" onClick={() => {
      const f = history(EARLIER + 10_000, Date.now());
      performance.mark('messagelist-fixture');
      setFixture(f);
    }}>{t({ en: 'Open 10,000 messages', ko: '메시지 10,000개 열기' })}</Button>
  );
}

function MessageLists() {
  const t = useT();
  return (
    <Section title={t({ en: 'Message list', ko: '메시지 목록' })} intro={<L
      en={<>A conversation's messages in a scroller that follows new ones. While you are at the end it stays there as messages arrive and answers grow; scroll up, even a little, and it leaves you where you are, with <strong>Jump to latest</strong> and a count of new messages. With <Code>hasOlder</Code> and <Code>onLoadOlder</Code>, earlier messages load as you come near the top (or from the button), and the message you were reading does not move. <Code>dateOf</Code> puts each day's date above its first message, in the <Code>timeZone</Code> you give (UTC by default, so the server and the browser agree). A long history mounts only the messages around the view; <strong>Show all loaded messages</strong> renders every one, for a screen reader's browse mode, find in page and printing. The list announces nothing as messages arrive: that belongs to the conversation. Give it a bounded height, and a <Code>key</Code> per conversation. An app that offers a "Follow latest" switch passes <Code>follow</Code> and <Code>onFollowChange</Code>.</>}
      ko={<>대화의 메시지를 담고 새 메시지를 따라가는 스크롤 영역입니다. 끝에 있으면 새 메시지가 오거나 답변이 늘어나도 계속 끝에 머물고, 위로 조금이라도 스크롤하면 화면을 그 자리에 둔 채 <strong>최신 메시지로 이동</strong> 버튼과 새 메시지 수를 보여 줍니다. <Code>hasOlder</Code>와 <Code>onLoadOlder</Code>를 주면 맨 위에 가까워질 때(또는 버튼으로) 이전 메시지를 불러오고, 읽던 메시지는 움직이지 않습니다. <Code>dateOf</Code>를 주면 날마다 첫 메시지 위에 날짜를 표시하며, 날짜는 넘긴 <Code>timeZone</Code>을 기준으로 합니다(기본값은 UTC라 서버와 브라우저가 같은 날짜를 씁니다). 긴 대화는 화면 근처의 메시지만 마운트하고, <strong>불러온 메시지 모두 보기</strong>를 누르면 모든 메시지를 렌더링합니다(스크린 리더의 탐색 모드, 페이지 내 검색, 인쇄용). 메시지가 와도 목록은 아무것도 알리지 않습니다. 알림은 대화가 맡습니다. 높이가 정해진 곳에 두고, 대화마다 <Code>key</Code>를 다르게 주세요. "최신 메시지 따라가기" 스위치를 두는 앱은 <Code>follow</Code>와 <Code>onFollowChange</Code>를 넘깁니다.</>} />}>
      <Demo col caption={<L en="Send a message and scroll up while the answer streams in. The first load of earlier messages fails; press the button to retry." ko="메시지를 보내고 답변이 들어오는 동안 위로 스크롤해 보세요. 이전 메시지 불러오기는 처음 한 번 실패하니 버튼을 눌러 다시 시도해 보세요." />}>
        <LiveList />
      </Demo>
      <Demo col caption={<L en="10,000 messages over 90 days: only those around the view are mounted. Stream into the last one to see the list follow it." ko="90일 동안의 메시지 10,000개: 화면 근처의 메시지만 마운트합니다. 마지막 메시지에 글을 이어 쓰면 목록이 따라갑니다." />}>
        <LongDemo />
      </Demo>
      <Usage example={ConversationMessageList} code={conversationMessageListSrc} />
    </Section>
  );
}

export function Conversation() {
  const t = useT();
  return (
    <Page title={t({ en: 'Conversation', ko: '대화' })} api={['Message', 'MessageCopyButton', 'MessageList', 'Composer']} intro={<L
      en={<>Components for a conversation with a person or an assistant: messages, the list that holds them, and the composer they are written in. The text inside an answer is the app's, styled with Prose. The <Link href="#/conversation-example">Conversation example</Link> puts them together on one screen.</>}
      ko={<>사람이나 어시스턴트와 나누는 대화를 위한 컴포넌트입니다. 메시지와 메시지를 담는 목록, 메시지를 쓰는 입력란을 다룹니다. 답변 안의 텍스트는 앱이 렌더링하고 Prose로 스타일을 입힙니다. <Link href="#/conversation-example">대화 예제</Link>에서 이 컴포넌트들을 한 화면에 조합한 모습을 볼 수 있습니다.</>} />}>
      <Messages />
      <MessageLists />
      <Composers />
    </Page>
  );
}
