/* Conversation parts: messages, the list that holds them, and the composer they are written in. */
import { useCallback, useEffect, useMemo, useRef, useState, type MouseEvent } from 'react';
import { ApprovalRequest, AttachmentCard, Avatar, Banner, Button, Chip, Citation, Code, CodeBlock, Composer, ComposerDock, IconButton, Link, Menu, MenuItem, MenuRadioGroup, Message, MessageCopyButton, MessageList, VariantPager, Popover, Prose, QuestionRequest, SourceList, Stack, Switch, Tag, TaskItem, TaskList, Text, ToolCall, summarizeToolCallStatuses, type ApprovalDecision, type TaskChange, type TaskStatus, type ToolCallStatus, type QuestionResponse, type Source } from '@satin-glass/react';
import { Cpu, FileText, FolderOpen, ListChecks, ListTree, Pencil, RotateCcw, Search, SquareCheck, Terminal, ThumbsDown, ThumbsUp, Wrench } from 'lucide-react';
import { Demo, Page, Section, Usage } from '../shared';
import { L, useLocale, useT } from '../i18n';
import ConversationMessage from '../examples/conversation-message';
import conversationMessageSrc from '../examples/conversation-message?raw';
import ConversationVersions from '../examples/conversation-versions';
import conversationVersionsSrc from '../examples/conversation-versions?raw';
import ConversationComposer from '../examples/conversation-composer';
import conversationComposerSrc from '../examples/conversation-composer?raw';
import ConversationMessageList from '../examples/conversation-message-list';
import conversationMessageListSrc from '../examples/conversation-message-list?raw';
import ConversationComposerDock from '../examples/conversation-composer-dock';
import ConversationToolCall from '../examples/conversation-tool-call';
import conversationToolCallSrc from '../examples/conversation-tool-call?raw';
import ConversationTaskList from '../examples/conversation-task-list';
import conversationTaskListSrc from '../examples/conversation-task-list?raw';
import conversationComposerDockSrc from '../examples/conversation-composer-dock?raw';
import ConversationRequests from '../examples/conversation-requests';
import conversationRequestsSrc from '../examples/conversation-requests?raw';
import ConversationSources from '../examples/conversation-sources';
import conversationSourcesSrc from '../examples/conversation-sources?raw';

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
  const [draftSelected, setDraftSelected] = useState(true);
  const [sent, setSent] = useState<'failed' | 'sending' | 'sent'>('failed');
  const retry = () => { setSent('sending'); setTimeout(() => setSent('sent'), 1200); };
  const markdown = t({ en: 'Use **`Prose`** for rich text. A wide table scrolls inside its own wrapper, so the page does not.', ko: '리치 텍스트에는 **`Prose`**를 쓰세요. 넓은 표는 래퍼 안에서 스크롤되어 페이지가 넓어지지 않습니다.' });
  const time = (iso: string, text: string) => <time dateTime={iso}>{text}</time>;
  return (
    <Section id="message" refs={['Message', 'MessageCopyButton']} title={t({ en: 'Message', ko: '메시지' })} intro={<L
      en={<>One turn in a conversation: the person's message (<Code>speaker="user"</Code>) is a bubble at the end of the line, an answer (<Code>"assistant"</Code>) is open text across the column, and a notice (<Code>"system"</Code>) is a centred line. The app's buttons go in <Code>actions</Code>, always shown and reached with Tab. <Code>selected</Code> marks the turn the app shows in detail (the answer, or the request until the answer arrives); if the app lets a click on the turn select it, it also puts a button for that in <Code>actions</Code>, for the keyboard.</>}
      ko={<>대화의 한 턴입니다. 사용자가 보낸 메시지(<Code>speaker="user"</Code>)는 줄 끝의 말풍선, 답변(<Code>"assistant"</Code>)은 열 전체에 펼친 텍스트, 알림(<Code>"system"</Code>)은 가운데 한 줄입니다. 앱의 버튼은 <Code>actions</Code>에 넣으며, 늘 보이고 Tab으로 이동할 수 있습니다. <Code>selected</Code>는 앱이 자세히 보여 주는 턴(답변, 답변이 오기 전에는 요청)을 표시하고, 턴을 클릭해 선택하게 했다면 키보드로도 선택할 수 있게 <Code>actions</Code>에 버튼을 함께 두세요.</>} />}>
      <Demo col data-demo="messages" caption={<L en="Retry sends the failed message again. Show calls (or a click on the answer) marks the answer as the turn shown in detail; Show calls stays pressed while it is, and pressing it again turns it off." ko="다시 시도를 누르면 실패한 메시지를 다시 보냅니다. 호출 보기를 누르거나 답변을 클릭하면 그 답변이 자세히 보는 턴으로 표시됩니다. 그동안 호출 보기는 눌려 있고, 다시 누르면 꺼집니다." />}>
        <Stack gap={4} style={{ width: '100%' }}>
          <Message speaker="system" time={time('2026-11-30T10:40', t({ en: '10:40', ko: '오전 10:40' }))}>{t({ en: 'Conversation started', ko: '대화를 시작했습니다' })}</Message>
          <Message speaker="user" time={time('2026-11-30T10:41', t({ en: '10:41', ko: '오전 10:41' }))}>{t({ en: 'How do I show an answer that has a table in it?\nIt is wider than a phone.', ko: '표가 들어 있는 답변은 어떻게 보여 주나요?\n휴대폰보다 넓어요.' })}</Message>
          <Message speaker="assistant" author={t({ en: 'Assistant', ko: '어시스턴트' })} avatar={<Avatar size={24} />} time={time('2026-11-30T10:42', t({ en: '10:42', ko: '오전 10:42' }))}
            selected={shown} onClick={turnClick} meta={t({ en: '3 model calls · 12 s', ko: '모델 호출 3회 · 12초' })}
            actions={<>
              <MessageCopyButton copyText={markdown} />
              <IconButton size="sm" data-case="good" label={t({ en: 'Good answer', ko: '좋은 답변' })} icon={<ThumbsUp />} aria-pressed={vote === 'up'} onClick={() => setVote(vote === 'up' ? null : 'up')} />
              <IconButton size="sm" label={t({ en: 'Bad answer', ko: '아쉬운 답변' })} icon={<ThumbsDown />} aria-pressed={vote === 'down'} onClick={() => setVote(vote === 'down' ? null : 'down')} />
              <Button size="sm" variant="plain" data-case="show-calls" startIcon={<ListTree />} aria-pressed={shown} onClick={() => setShown(!shown)}>{t({ en: 'Show calls', ko: '호출 보기' })}</Button>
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
      <Demo col data-demo="message-selected" caption={<L en="An answer still being written, with no author, time or meta: the check of a selected turn sits at the end of its actions, not on a line of its own. Select answer turns selection on and off." ko="작성자·시간·meta가 없는, 아직 작성 중인 답변입니다. 선택한 턴의 체크는 따로 한 줄을 차지하지 않고 동작 버튼 끝에 붙습니다. 답변 선택으로 켜고 끌 수 있습니다." />}>
        <Stack gap={4} style={{ width: '100%' }}>
          <Message speaker="assistant" selected={draftSelected}
            actions={<IconButton size="sm" label={t({ en: 'Select answer', ko: '답변 선택' })} icon={<SquareCheck />} aria-pressed={draftSelected} onClick={() => setDraftSelected(!draftSelected)} />}>
            {t({ en: 'Looking through the three files you attached…', ko: '첨부한 파일 세 개를 살펴보는 중입니다…' })}
          </Message>
        </Stack>
      </Demo>
      <Usage example={ConversationMessage} code={conversationMessageSrc} />
    </Section>
  );
}

function Versions() {
  const t = useT();
  /* an answer retried twice and a question edited once; the app holds the versions and which one is shown */
  const answers = [
    t({ en: 'A wide table needs its own scroll: wrap it, and the page keeps its width.', ko: '넓은 표에는 자체 스크롤이 필요합니다. 래퍼로 감싸면 페이지 너비가 그대로 유지됩니다.' }),
    t({ en: 'Put the table in Prose: it scrolls inside its own wrapper, so the page does not.', ko: '표를 Prose 안에 넣으세요. 표가 자체 래퍼 안에서 스크롤되므로 페이지는 스크롤되지 않습니다.' }),
    t({ en: 'Use Prose. A table wider than the column scrolls sideways inside it, and on a phone the page stays still.', ko: 'Prose를 쓰세요. 열보다 넓은 표는 그 안에서 가로로 스크롤되고, 휴대폰에서도 페이지는 움직이지 않습니다.' }),
  ];
  const [count, setCount] = useState(3);
  const [shown, setShown] = useState(2);
  const [writing, setWriting] = useState(false);
  const retry = () => {
    if (writing) return;
    setWriting(true); setCount((c) => c + 1); setShown(count + 1);
    setTimeout(() => setWriting(false), 1200);
  };
  const answer = shown <= 3 ? answers[shown - 1] : writing ? '…' : t({ en: 'Prose, again: the table scrolls in its wrapper.', ko: '역시 Prose입니다. 표는 래퍼 안에서 스크롤됩니다.' });
  const questions = [
    t({ en: 'How do I show a table?', ko: '표는 어떻게 보여 주나요?' }),
    t({ en: 'How do I show an answer with a wide table on a phone?', ko: '넓은 표가 있는 답변을 휴대폰에서는 어떻게 보여 주나요?' }),
  ];
  const [asked, setAsked] = useState(2);
  return (
    <Section id="versions" refs={['VariantPager']} title={t({ en: 'Versions', ko: '버전' })} intro={<L
      en={<>A retried answer or an edited message keeps its earlier versions. <Code>VariantPager</Code> goes in the message's <Code>actions</Code> and moves between them: the app holds the versions and which one is shown, and the pager asks for another with <Code>onChange</Code>. At either end, that button stays focusable and says it is unavailable, and after a press it says the new position once. A version the app adds itself, such as a retry being written, is not announced by the pager.</>}
      ko={<>다시 생성한 답변이나 수정한 메시지는 이전 버전을 남겨 둡니다. <Code>VariantPager</Code>는 메시지의 <Code>actions</Code>에 넣어 버전 사이를 오갑니다. 각 버전과 지금 보이는 버전은 앱이 관리하고, 페이저는 <Code>onChange</Code>로 다른 버전을 요청합니다. 양 끝에서도 해당 버튼에 포커스할 수 있으며 사용할 수 없는 상태로 표시되고, 버튼을 누른 뒤에는 바뀐 위치를 한 번 알립니다. 앱이 직접 추가한 버전(다시 시도해 작성 중인 답변 등)은 페이저가 알리지 않습니다.</>} />}>
      <Demo col data-demo="versions" caption={<L en="Retry adds a version and shows it while it is being written (1.2 seconds); the pager is unavailable in the meantime." ko="다시 시도를 누르면 버전이 하나 늘고, 작성되는 동안(1.2초) 그 버전이 보입니다. 그동안 페이저는 사용할 수 없습니다." />}>
        <Stack gap={4} style={{ width: '100%' }}>
          <Message speaker="user"
            actions={<>
              <IconButton size="sm" label={t({ en: 'Edit', ko: '수정' })} icon={<Pencil />} />
              <VariantPager version={asked} versionCount={questions.length} onChange={setAsked} />
            </>}>
            {questions[asked - 1]}
          </Message>
          <Message speaker="assistant"
            actions={<>
              <VariantPager version={shown} versionCount={count} onChange={setShown} disabled={writing} />
              <MessageCopyButton copyText={writing && shown === count ? '' : answer} />
              <IconButton size="sm" data-case="retry" label={t({ en: 'Retry', ko: '다시 시도' })} icon={<RotateCcw />} aria-disabled={writing || undefined} onClick={retry} />
            </>}>
            {answer}
          </Message>
        </Stack>
      </Demo>
      <Usage example={ConversationVersions} code={conversationVersionsSrc} />
    </Section>
  );
}

/* a call that runs while the page is open (3 s, then done), so the clock and the change of state can be seen; Run again
   starts it over */
function ToolCalls() {
  const t = useT();
  const [wrap, setWrap] = useState(true);
  /* a group's runs: its status and failure count worked out from theirs */
  const searches: { q: string; status: ToolCallStatus }[] = [
    { q: t({ en: 'agent handoff patterns', ko: '에이전트 인계 패턴' }), status: 'done' },
    { q: t({ en: 'tool call grouping', ko: '도구 호출 묶기' }), status: 'failed' },
    { q: t({ en: 'status dot shapes', ko: '상태 표시 모양' }), status: 'running' },
  ];
  const group = summarizeToolCallStatuses(searches.map((x) => x.status))!;
  const [run, setRun] = useState(() => ({ at: Date.now(), n: 0 }));
  const [done, setDone] = useState(false);
  useEffect(() => { setDone(false); const id = setTimeout(() => setDone(true), 3_000); return () => clearTimeout(id); }, [run]);
  const json = (o: unknown) => <CodeBlock label="JSON" code={JSON.stringify(o, null, 2)} />;
  return (
    <Section id="tool-call" refs={['ToolCall', 'summarizeToolCallStatuses']} title={t({ en: 'Tool call', ko: '도구 호출' })} intro={<L
      en={<>A call an agent makes to a tool, as a row in its turn: its state, the tool's name, its main argument, and a clock while it runs or the time it took. With details (the arguments, the result, where it ran) the row opens; it starts closed, even while it runs, and finishing does not close what the reader opened. Repeated calls of one tool are one row with <Code>count</Code>, the calls inside it. The state and the times are the app's: <Code>status</Code> is required, so a call loaded from history is not shown running by default; when the record does not say how a call ended, give <Code>unknown</Code>. With a <Code>title</Code> in the reader's words, the row starts with it and the tool's own <Code>name</Code> follows; an <Code>icon</Code> can go before it. A call that ran but stopped before it finished is <Code>stopped</Code>; one whose record does not say how it ended is <Code>unknown</Code>.</>}
      ko={<>에이전트의 도구 호출 하나를 턴 안의 한 행으로 보여 줍니다. 상태, 도구 이름, 주요 인수, 실행 중에는 타이머, 끝나면 걸린 시간이 나옵니다. 상세(인수, 결과, 실행한 곳)가 있으면 행을 펼칠 수 있습니다. 실행 중에도 처음에는 닫혀 있고, 호출이 끝나도 사용자가 열어 둔 상세는 닫히지 않습니다. 같은 도구를 여러 번 호출했으면 <Code>count</Code>를 지정한 행 하나에 담고, 그 안에 각 호출을 넣습니다. 상태와 시간은 앱이 정합니다. <Code>status</Code>는 필수 옵션이므로, 기록에서 불러온 호출이 기본값 때문에 실행 중으로 보이는 일은 없습니다. 기록에 호출이 어떻게 끝났는지 없으면 <Code>unknown</Code>을 지정하세요. <Code>title</Code>을 지정하면 사람이 읽기 쉬운 제목이 행 맨 앞에 오고, 도구 이름(<Code>name</Code>)이 그 뒤에 붙습니다. <Code>icon</Code>을 지정하면 제목 앞에 아이콘이 들어갑니다. 실행했지만 끝나기 전에 멈춘 호출은 <Code>stopped</Code>, 어떻게 끝났는지 기록에 없는 호출은 <Code>unknown</Code>입니다.</>} />}>
      <Demo col data-demo="tool-call" caption={<L en="Run again restarts the test run: its clock counts up, and after 3 seconds it is done." ko="다시 실행을 누르면 테스트가 처음부터 다시 시작됩니다. 타이머가 올라가다가 3초 뒤에 완료됩니다." />}>
        <div style={{ width: '100%', maxWidth: 560 }}>
          <ToolCall name="read_file" status="done" summary="src/app.ts" startedAt={0} endedAt={380}
            input={{ content: json({ path: 'src/app.ts' }), durationMs: 12 }} output={{ content: json({ bytes: 2048, lines: 64 }), durationMs: 368 }} />
          <ToolCall name="search" status="done" count={2} summary={t({ en: 'tool call', ko: '도구 호출' })} startedAt={0} endedAt={1_240}>
            <ToolCall name="search" status="done" summary={t({ en: 'tool call', ko: '도구 호출' })} startedAt={0} endedAt={610} />
            <ToolCall name="search" status="done" summary={t({ en: 'status dot', ko: '상태 표시' })} startedAt={630} endedAt={1_240} />
          </ToolCall>
          <ToolCall key={run.n} name="run_tests" status={done ? 'done' : 'running'} summary="pnpm test" startedAt={run.at} endedAt={done ? run.at + 3_000 : undefined}
            output={{ content: <Text variant="subhead">{done ? t({ en: '128 passed', ko: '128개 통과' }) : t({ en: 'Running…', ko: '실행 중…' })}</Text> }} />
          <ToolCall name="git_push" status="failed" summary="origin main" startedAt={0} endedAt={2_400} error={t({ en: 'Rejected: the branch has moved on. Pull first.', ko: '거부됨: 브랜치가 앞서 있습니다. 먼저 pull 하세요.' })} />
          <ToolCall name="deploy" status="skipped" summary={t({ en: 'Stopped before it ran', ko: '실행 전에 중지됨' })} />
        </div>
        <Button size="sm" variant="neutral" data-case="run-again" style={{ alignSelf: 'flex-start' }} onClick={() => setRun((r) => ({ at: Date.now(), n: r.n + 1 }))}>{t({ en: 'Run again', ko: '다시 실행' })}</Button>
      </Demo>
      <Demo col data-demo="tool-call-record" caption={<L en="Calls loaded from a record, each with a title and the tool's icon. One was stopped while it was running; the record does not say how the last one ended." ko="기록에서 불러온 호출입니다. 행마다 제목과 도구 아이콘이 있습니다. 하나는 실행 중에 중지됐고, 마지막 호출은 어떻게 끝났는지 기록에 없습니다." />}>
        <div style={{ width: '100%', maxWidth: 560 }}>
          <ToolCall name="list_files" title={t({ en: 'List folder', ko: '폴더 목록 보기' })} icon={<FolderOpen />} status="done" summary="src/components" startedAt={0} endedAt={420} />
          <ToolCall name="read_file" title={t({ en: 'Read file', ko: '파일 읽기' })} icon={<FileText />} status="stopped" summary="logs/build.log" startedAt={0} endedAt={3_200}>
            <Text variant="subhead">{t({ en: 'Stopped by you', ko: '사용자가 중지함' })}</Text>
          </ToolCall>
          <ToolCall name="rg" title={t({ en: 'Search file contents', ko: '파일 내용 찾기' })} icon={<Search />} status="done" count={12} summary="useOverlayLifecycle" startedAt={0} endedAt={1_900} />
          <ToolCall name="run_tests" title={t({ en: 'Run tests', ko: '테스트 실행' })} icon={<Terminal />} status="unknown" summary="pnpm test" />
        </div>
      </Demo>
      <Demo col data-demo="tool-call-narrow" caption={<L
        en={<>A narrow panel. With <Code>wrap</Code> the whole text can be read; without it the parts that do not fit end in an ellipsis. "Set by code" is <Code>trailing</Code>: on a row with details it describes the call rather than naming it. The searches' status and failure count are worked out from their runs with <Code>summarizeToolCallStatuses</Code>.</>}
        ko={<>좁은 패널입니다. <Code>wrap</Code>을 켜면 글 전체를 읽을 수 있고, 끄면 넘치는 부분이 말줄임표로 줄어듭니다. "코드가 정함"은 <Code>trailing</Code>으로 넣은 것으로, 상세가 있는 행에서는 호출의 이름이 아니라 설명으로 읽힙니다. 검색 묶음의 상태와 실패 수는 <Code>summarizeToolCallStatuses</Code>로 각 실행의 상태에서 구합니다.</>} />}>
        <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}><Text>{t({ en: 'Wrap', ko: '줄바꿈' })}</Text><Switch checked={wrap} onChange={setWrap} /></label>
        <div style={{ width: '100%', maxWidth: 320 }}>
          <ToolCall wrap={wrap} name="transfer_to_research_agent" title={t({ en: '#1 triage_agent: Hand off to research_agent', ko: '#1 triage_agent: research_agent에게 인계' })} status="done" startedAt={0} endedAt={840}
            trailing={<Tag>{t({ en: 'Set by code', ko: '코드가 정함' })}</Tag>} input={{ content: json({ reason: 'needs sources' }) }} />
          <ToolCall wrap={wrap} name="web_search" status={group.status} count={searches.length} failedCount={group.failedCount} summary={t({ en: 'three queries about agent workspaces', ko: '에이전트 작업 공간에 관한 검색 세 건' })}>
            {searches.map((x) => <ToolCall key={x.q} wrap={wrap} name="web_search" status={x.status} summary={x.q} error={x.status === 'failed' ? t({ en: 'Timed out after 30 seconds.', ko: '30초 뒤 시간 초과.' }) : undefined} />)}
          </ToolCall>
          <ToolCall wrap={wrap} name="model_call" title={t({ en: 'Final answer, tools off', ko: '최종 답변, 도구 끔' })} status="done" startedAt={0} endedAt={5_200}
            trailing={<Tag>{t({ en: 'Set by code', ko: '코드가 정함' })}</Tag>} summary="gpt-mini" />
        </div>
      </Demo>
      <Usage example={ConversationToolCall} code={conversationToolCallSrc} />
    </Section>
  );
}

/* the versions of an agent's to-do list (#412, #413): each save is a version; a step says how it changed since the one
   before. The pager stays put; the list is keyed by the version, so a switch shows the other version at once */
function TaskVersions() {
  const t = useT();
  const [version, setVersion] = useState(3);
  const read = t({ en: 'Read the issue', ko: '이슈 읽기' }), search = t({ en: 'Find where the layout is decided', ko: '레이아웃을 정하는 곳 찾기' });
  const versions: { summary: string; steps: { key: string; title: string; status: TaskStatus; change?: TaskChange; was?: TaskStatus }[] }[] = [
    { summary: t({ en: 'First plan', ko: '처음 계획' }), steps: [
      { key: 'read', title: read, status: 'pending' }, { key: 'search', title: search, status: 'pending' },
      { key: 'fix', title: t({ en: 'Write the fix', ko: '수정 코드 작성' }), status: 'pending' }, { key: 'review', title: t({ en: 'Ask for a review', ko: '리뷰 요청' }), status: 'pending' }] },
    { summary: t({ en: 'Status only', ko: '상태만 바뀜' }), steps: [
      { key: 'read', title: read, status: 'done', was: 'pending' }, { key: 'search', title: search, status: 'running', was: 'pending' },
      { key: 'fix', title: t({ en: 'Write the fix', ko: '수정 코드 작성' }), status: 'pending' }, { key: 'review', title: t({ en: 'Ask for a review', ko: '리뷰 요청' }), status: 'pending' }] },
    { summary: t({ en: 'Plan changed', ko: '계획 바뀜' }), steps: [
      { key: 'read', title: read, status: 'done' }, { key: 'search', title: search, status: 'done', was: 'running' },
      { key: 'fix', title: t({ en: 'Write the fix and a test for the narrow panel', ko: '좁은 패널용 수정 코드와 테스트 작성' }), status: 'running', change: 'edited', was: 'pending' },
      { key: 'shot', title: t({ en: 'Compare screenshots at 320 px', ko: '320px에서 스크린샷 비교' }), status: 'pending', change: 'added' },
      { key: 'review', title: t({ en: 'Ask for a review', ko: '리뷰 요청' }), status: 'pending', change: 'removed' }] },
  ];
  const v = versions[version - 1];
  return (
    <Demo col data-demo="task-list-versions" caption={<L
      en={<>An agent saved its to-do list three times. A step that changed since the save before says how (<Code>change</Code>) and what its status was then (<Code>previousStatus</Code>); a removed step stays, struck through. A <Code>VariantPager</Code> and the app's summary sit above the list, which has the version as its <Code>key</Code>, so moving between versions shows the chosen one at once.</>}
      ko={<>에이전트가 할 일 목록을 세 번 저장했습니다. 직전 저장 이후 바뀐 단계에는 어떻게 바뀌었는지(<Code>change</Code>)와 그때의 상태(<Code>previousStatus</Code>)가 표시되고, 삭제된 단계는 취소선이 그어진 채로 남습니다. 목록 위에는 <Code>VariantPager</Code>와 앱의 요약을 두고, 목록에는 버전을 <Code>key</Code>로 주어 버전을 바꾸면 그 버전이 바로 보입니다.</>} />}>
      <div style={{ width: '100%', maxWidth: 420 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
          <Text id="task-versions-title" variant="headline" as="h3" style={{ flex: 1 }}>{t({ en: 'To-do list', ko: '할 일 목록' })}</Text>
          <Text variant="subhead" tone="secondary">{v.summary}</Text>
          <VariantPager version={version} versionCount={versions.length} onChange={setVersion} />
        </div>
        <TaskList key={version} aria-labelledby="task-versions-title">
          {v.steps.map((x) => <TaskItem key={x.key} title={x.title} status={x.status} change={x.change} previousStatus={x.was} />)}
        </TaskList>
      </div>
    </Demo>
  );
}

/* a plan that runs while the page is open: the second step finishes 3 s after Run again and the next one waits for
   the user; Add a step and Remove the step open and fold the last row, not one before another: such a row draws its
   joining line past its own end, WebKit counts that line in the row's scroll height, and the row opens past its
   resting height (#387) */
function Tasks() {
  const t = useT();
  const [run, setRun] = useState(() => ({ at: Date.now(), n: 0 }));
  const [jobSince] = useState(() => Date.now() - 64_000);
  const [done, setDone] = useState(false);
  const [extra, setExtra] = useState(false);
  const [selected, setSelected] = useState('fix');
  useEffect(() => { setDone(false); const id = setTimeout(() => setDone(true), 3_000); return () => clearTimeout(id); }, [run]);
  const step = (key: string) => ({ selected: selected === key, onClick: () => setSelected(key) });
  const titles: Record<string, string> = {
    read: t({ en: 'Read the repository', ko: '저장소 읽기' }), fix: t({ en: 'Write the fix', ko: '수정 코드 작성' }), ask: t({ en: 'Ask before pushing', ko: 'push 전에 묻기' }),
    test: t({ en: 'Run the tests', ko: '테스트 실행' }), deploy: t({ en: 'Deploy', ko: '배포' }), notes: t({ en: 'Write the release notes', ko: '릴리스 노트 작성' }),
  };
  return (
    <Section id="task-list" refs={['TaskList', 'TaskItem']} title={t({ en: 'Task list', ko: '작업 목록' })} intro={<L
      en={<>An agent's plan, step by step: each step's state, its title, and a clock while it runs or waits for the user, or the time it took. Several steps can run at once, so a neutral line joins them, with no current step. What a step did goes under it, each tool call opening and folding on its own. With <Code>onClick</Code> a step is a button for selecting it, independently of its state: the app shows that step's details. The state and the times are the app's: a step that ran but stopped before it finished is <Code>stopped</Code>, and one whose record does not say how it ended is <Code>unknown</Code>.</>}
      ko={<>에이전트의 계획을 단계별로 보여 줍니다. 단계마다 상태, 제목, 실행 중이거나 사용자의 응답을 기다리는 동안은 타이머, 끝나면 걸린 시간이 나옵니다. 여러 단계가 동시에 실행될 수 있으므로, 단계 사이는 중립색 선으로 잇고 현재 단계를 따로 두지 않습니다. 단계가 한 일은 그 아래에 놓이고, 도구 호출은 각자 접고 펼 수 있습니다. <Code>onClick</Code>을 지정하면 단계가 버튼이 되어, 상태와 상관없이 그 단계를 선택할 수 있습니다. 앱은 선택한 단계의 상세를 보여 줍니다. 상태와 시간은 앱이 정합니다. 실행했지만 끝나기 전에 멈춘 단계는 <Code>stopped</Code>, 어떻게 끝났는지 기록에 없는 단계는 <Code>unknown</Code>입니다.</>} />}>
      <Demo col data-demo="task-list" caption={<L en="Run again restarts the second step: its clock counts up, and after 3 seconds it is done and the next one waits for you. Add a step opens a row at the end." ko="다시 실행을 누르면 두 번째 단계가 처음부터 다시 시작됩니다. 타이머가 올라가다가 3초 뒤에 완료되고, 다음 단계가 응답을 기다립니다. 단계 추가를 누르면 맨 끝에 행이 펼쳐집니다." />}>
        <div style={{ width: '100%', maxWidth: 560 }}>
          <TaskList aria-label={t({ en: 'Plan', ko: '계획' })}>
            <TaskItem key="read" {...step('read')} title={titles.read} status="done" startedAt={0} endedAt={12_400}>
              <ToolCall name="read_file" status="done" count={2} summary="README.md" startedAt={0} endedAt={1_240}>
                <ToolCall name="read_file" status="done" summary="README.md" startedAt={0} endedAt={610} />
                <ToolCall name="read_file" status="done" summary="package.json" startedAt={630} endedAt={1_240} />
              </ToolCall>
              <ToolCall name="search" status="done" summary="TaskList" startedAt={0} endedAt={380} />
            </TaskItem>
            <TaskItem key="fix" {...step('fix')} title={titles.fix} status={done ? 'done' : 'running'} startedAt={run.at} endedAt={done ? run.at + 3_000 : undefined}
              description={done ? t({ en: '5 of 5 files', ko: '파일 5개 중 5개' }) : t({ en: '2 of 5 files', ko: '파일 5개 중 2개' })} />
            <TaskItem key="ask" {...step('ask')} title={titles.ask} status={done ? 'waiting' : 'pending'} startedAt={done ? run.at + 3_000 : undefined} />
            <TaskItem key="test" {...step('test')} title={titles.test} />
            <TaskItem key="deploy" {...step('deploy')} title={titles.deploy} status="skipped" description={t({ en: 'Not part of this change', ko: '이번 변경에는 포함되지 않음' })} />
            {extra && <TaskItem key="notes" {...step('notes')} title={titles.notes} />}
          </TaskList>
        </div>
        <Text variant="subhead" data-case="selected" style={{ color: 'var(--sg-label-secondary)' }}>{t({ en: 'Selected: ', ko: '선택한 단계: ' })}{titles[selected] ?? ''}</Text>
        <Stack direction="row" gap={2} wrap>
          <Button size="sm" variant="neutral" data-case="run-again" onClick={() => setRun((r) => ({ at: Date.now(), n: r.n + 1 }))}>{t({ en: 'Run again', ko: '다시 실행' })}</Button>
          <Button size="sm" variant="neutral" data-case={extra ? 'remove-step' : 'add-step'} onClick={() => setExtra((x) => !x)}>{extra ? t({ en: 'Remove the step', ko: '단계 빼기' }) : t({ en: 'Add a step', ko: '단계 추가' })}</Button>
        </Stack>
      </Demo>
      <Demo col data-demo="task-list-record" caption={<L en="A plan loaded from a record: you stopped the second step, and the third was still marked in progress when the turn ended, so the record does not say how that step ended." ko="기록에서 불러온 계획입니다. 두 번째 단계는 사용자가 중지했고, 세 번째 단계는 진행 중으로 표시된 채 턴이 끝나서 어떻게 끝났는지 기록에 없습니다." />}>
        <div style={{ width: '100%', maxWidth: 560 }}>
          <TaskList aria-label={t({ en: 'Plan loaded from a record', ko: '기록에서 불러온 계획' })}>
            <TaskItem key="read" title={titles.read} status="done" startedAt={0} endedAt={12_400} />
            <TaskItem key="fix" title={titles.fix} status="stopped" startedAt={0} endedAt={41_000} description={t({ en: 'Stopped by you', ko: '사용자가 중지함' })} />
            <TaskItem key="test" title={titles.test} status="unknown" description={t({ en: 'Still in progress when the turn ended', ko: '진행 중인 채로 턴이 끝남' })} />
            <TaskItem key="deploy" title={titles.deploy} />
          </TaskList>
        </div>
      </Demo>
      <Demo col data-demo="task-list-wrap" caption={<L en={<>Jobs handed to other agents, whose titles are the instructions they were given: a title wraps, and the status mark, the time and the check stay on its first line. The second list has <Code>wrap={'{false}'}</Code>, one line a step, for a narrow list whose full titles are shown elsewhere.</>} ko={<>다른 에이전트에 맡긴 작업입니다. 제목은 맡길 때 준 지시문입니다. 제목은 줄바꿈되고, 상태 표시·시간·체크는 첫 줄에 맞춰집니다. 두 번째 목록은 <Code>wrap={'{false}'}</Code>로 단계마다 한 줄이며, 전체 제목을 다른 곳에 보여 주는 좁은 목록에 씁니다.</>} />}>
        <div style={{ width: '100%', maxWidth: 360, display: 'grid', gap: 16 }}>
          {[true, false].map((wrap) => (
            <TaskList key={String(wrap)} wrap={wrap} aria-label={wrap ? t({ en: 'Delegated jobs', ko: '맡긴 작업' }) : t({ en: 'Delegated jobs, one line each', ko: '맡긴 작업, 한 줄씩' })}>
              <TaskItem key="survey" title={t({ en: 'Find three recent surveys of agent routing and summarise how each one splits the work', ko: '에이전트 라우팅에 관한 최근 조사 논문 세 편을 찾아 각각 일을 어떻게 나누는지 요약하기' })} status="done" startedAt={0} endedAt={48_200} selected={false} />
              <TaskItem key="sheet" title={t({ en: 'Compare the costs in reports/2026-q4/costs.xlsx with last quarter', ko: 'reports/2026-q4/costs.xlsx의 비용을 지난 분기와 비교하기' })} status="running" startedAt={jobSince} selected />
              <TaskItem key="draft" title={t({ en: 'Draft the summary', ko: '요약 초안 쓰기' })} selected={false} />
            </TaskList>
          ))}
        </div>
      </Demo>
      <Demo col data-demo="task-list-plan" caption={<L en={<>A plan whose progress nothing tracks yet, such as the steps a planner wrote or a workflow's fixed steps, is a plain ordered list (first), not a TaskList: its steps have no state to show. Once they run, they become TaskItems (second). The <Code>&lt;ol&gt;</Code> keeps its own numbers, in the TaskList's type and spacing.</>} ko={<>아직 진행 상태를 추적하지 않는 계획(플래너가 쓴 단계나 워크플로의 고정된 단계)은 TaskList가 아니라 일반 순서 목록(첫 번째)입니다. 보여 줄 상태가 없기 때문입니다. 실행되기 시작하면 TaskItem이 됩니다(두 번째). <Code>&lt;ol&gt;</Code>은 자체 번호를 그대로 쓰고, 글자와 간격만 TaskList에 맞췄습니다.</>} />}>
        <div style={{ width: '100%', maxWidth: 560, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 16, alignItems: 'start' }}>
          {/* the TaskList's title: callout size, semibold, 20 px lines 8 px apart; the numbers in its 20 px mark column */}
          <ol aria-label={t({ en: 'Plan', ko: '계획' })} style={{ margin: 0, padding: 0, paddingInlineStart: 28, fontSize: 'var(--sg-text-callout-size)', lineHeight: '20px', fontWeight: 600 }}>
            {[titles.read, titles.fix, titles.test, titles.deploy].map((x) => <li key={x} style={{ paddingBlock: '8px 12px', paddingInlineEnd: 8 }}>{x}</li>)}
          </ol>
          <TaskList aria-label={t({ en: 'Plan, running', ko: '실행 중인 계획' })}>
            <TaskItem key="read" title={titles.read} status="done" startedAt={0} endedAt={12_400} />
            <TaskItem key="fix" title={titles.fix} status="running" startedAt={jobSince} />
            <TaskItem key="test" title={titles.test} />
            <TaskItem key="deploy" title={titles.deploy} />
          </TaskList>
        </div>
      </Demo>
      <TaskVersions />
      <Usage example={ConversationTaskList} code={conversationTaskListSrc} />
    </Section>
  );
}

/* an agent stopping for the user: Ask again brings both requests back (new requests, said once by the page's
   announcer, as a conversation's would); each answer takes 0.8 s to send, and with "Fail the next send" on, it fails.
   A send belongs to the requests it was made for: asking again drops the ones still on their way */
function Requests() {
  const t = useT();
  const [ask, setAsk] = useState(() => ({ at: Date.now() - 12_000, n: 0 }));
  const [decision, setDecision] = useState<ApprovalDecision>();
  const [response, setResponse] = useState<QuestionResponse>();
  const [busy, setBusy] = useState<{ approval?: boolean; question?: boolean }>({});
  const [errors, setErrors] = useState<{ approval?: string; question?: string }>({});
  const [fail, setFail] = useState(false);
  const [said, setSaid] = useState('');
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  const failed = t({ en: 'Could not reach the agent. Try again.', ko: '에이전트에 연결하지 못했습니다. 다시 시도하세요.' });
  /* the app sends the answer; the card shows its record once the app has it */
  const send = <T,>(which: 'approval' | 'question', set: (v: T) => void) => (v: T) => {
    const fails = fail;
    if (fails) setFail(false);
    setBusy((b) => ({ ...b, [which]: true })); setErrors((e) => ({ ...e, [which]: undefined }));
    timers.current.push(setTimeout(() => {
      setBusy((b) => ({ ...b, [which]: false }));
      if (fails) setErrors((e) => ({ ...e, [which]: failed })); else set(v);
    }, 800));
  };
  const title = t({ en: 'Push to main', ko: 'main에 push' }), question = t({ en: 'Which branch should I push to?', ko: '어느 브랜치에 push할까요?' });
  const again = () => {
    timers.current.forEach(clearTimeout); timers.current = [];
    setAsk((a) => ({ at: Date.now(), n: a.n + 1 })); setDecision(undefined); setResponse(undefined); setErrors({}); setBusy({});
    /* new requests are said once, by the conversation's one announcer (not the cards): emptied first, so the same
       words asked again are said again */
    setSaid('');
    timers.current.push(setTimeout(() => setSaid(`${t({ en: 'Approval needed', ko: '승인 필요' })}: ${title}. ${t({ en: 'Answer needed', ko: '응답 필요' })}: ${question}`), 100));
  };
  return (
    <Section id="requests" refs={['ApprovalRequest', 'QuestionRequest']} title={t({ en: 'Approval and question requests', ko: '승인 요청과 질문' })} intro={<L
      en={<>Where an agent stops for the user: to ask before it acts, or to ask a question. While it waits, the request is a card with how long it has waited; once answered, it is a one-line record left in the conversation. What was decided is the app's: answering calls <Code>onDecide</Code> or <Code>onRespond</Code>, and the card shows the record once the app gives the answer back as <Code>decision</Code> or <Code>response</Code>, which is also how a reload shows it. A card does not take focus when it arrives and announces nothing: the conversation's one announcer says each new request once.</>}
      ko={<>에이전트가 사용자를 기다리는 지점입니다. 실행하기 전에 허락을 구하거나 질문합니다. 기다리는 동안에는 기다린 시간이 표시된 카드이고, 응답하면 대화에 한 줄짜리 기록으로 남습니다. 결정과 응답은 앱이 관리합니다. 사용자가 응답하면 <Code>onDecide</Code>나 <Code>onRespond</Code>가 호출되고, 앱이 그 값을 <Code>decision</Code>이나 <Code>response</Code>로 돌려주면 카드가 기록으로 바뀝니다. 새로고침한 뒤에도 같은 방법으로 기록이 보입니다. 카드는 나타날 때 포커스를 가져가지 않고 스스로 알리지 않습니다. 새 요청은 대화의 알림 영역 한 곳에서 한 번만 알립니다.</>} />}>
      <Demo col data-demo="requests" caption={<L en="Each answer takes 0.8 seconds to send. Ask again brings both requests back; with Fail the next send on, the next answer fails and the request stays for a retry." ko="응답을 보내는 데 0.8초가 걸립니다. 다시 묻기를 누르면 두 요청이 다시 나타나고, 다음 전송 실패를 켜면 다음 응답이 실패해 요청 카드가 그대로 남고 다시 시도할 수 있습니다." />}>
        <div style={{ width: '100%', maxWidth: 560, display: 'grid', gap: 12 }}>
          <ApprovalRequest key={`a${ask.n}`} title={title} description={t({ en: 'The agent wants to run this command.', ko: '에이전트가 이 명령을 실행하려고 합니다.' })}
            askedAt={ask.at} alwaysScope={t({ en: 'git push in this repository', ko: '이 저장소의 git push' })}
            decision={decision} pending={busy.approval} error={errors.approval} onDecide={send('approval', setDecision)}>
            <CodeBlock code="git push origin main" />
          </ApprovalRequest>
          <QuestionRequest key={`q${ask.n}`} question={question} suggestions={['main', 'release/1.2']} askedAt={ask.at}
            response={response} pending={busy.question} error={errors.question} onRespond={send('question', setResponse)} />
        </div>
        <Stack direction="row" gap={3} align="center" wrap>
          <Button size="sm" variant="neutral" data-case="ask-again" onClick={again}>{t({ en: 'Ask again', ko: '다시 묻기' })}</Button>
          <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}><Text>{t({ en: 'Fail the next send', ko: '다음 전송 실패' })}</Text><Switch checked={fail} onChange={setFail} /></label>
        </Stack>
        <div role="status" className="sg-visually-hidden" data-announcer>{said}</div>
      </Demo>
      <Usage example={ConversationRequests} code={conversationRequestsSrc} />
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
    <Section id="composer" refs={['Composer']} title={t({ en: 'Composer', ko: '입력란' })} intro={<L
      en={<>The message input: it grows with its text, then scrolls. Enter sends and Shift+Enter adds a line (with <Code>sendKey="mod+enter"</Code>, Ctrl+Enter or Command+Enter sends), and nothing is sent while an IME is composing. One button sends and becomes Stop while an answer streams (<Code>status="streaming"</Code> with <Code>onStop</Code>); after Stop, set <Code>"stopping"</Code> until the request settles. Above the card, a ledge is the composer's notice area: why the app cannot send (<Code>blockedReason</Code>), followed by the app's note on its attachments (<Code>attachmentsSummary</Code>) and how much of its limit on them is used (<Code>attachmentsLimit</Code>, once something is attached). Attach stays at the start of the row under the field and Send at its end; the app's controls (<Code>leading</Code>, <Code>trailing</Code>) sit between them in one line that scrolls sideways when they do not fit (<Code>controlsOverflow="wrap"</Code> wraps them instead; a theme sets it for the app with <Code>{"createTheme({ composerControlsOverflow: 'wrap' })"}</Code>). <Code>layout="inline"</Code> puts the controls and the field on one line. On a chat screen, put the list and the composer in a flex column as tall as the visible part of the window, the list with <Code>flex: 1</Code> and <Code>min-block-size: 0</Code>, so the composer grows upwards and the list stays at the latest message, as in the <Link href="#/conversation-example">Conversation example</Link>. The composer announces nothing: the conversation does.</>}
      ko={<>메시지를 입력하는 곳입니다. 글에 맞춰 늘어나다가 스크롤됩니다. Enter로 보내고 Shift+Enter로 줄을 바꾸며(<Code>sendKey="mod+enter"</Code>를 주면 Ctrl+Enter나 Command+Enter로 보냅니다), IME로 조합하는 동안에는 보내지 않습니다. 버튼 하나가 보내기를 맡고 답변이 스트리밍되는 동안(<Code>onStop</Code>을 준 <Code>status="streaming"</Code>)에는 중지 버튼이 됩니다. 중지를 누른 뒤에는 요청이 끝날 때까지 <Code>"stopping"</Code>을 주세요. 카드 위쪽 띠는 입력란의 알림 영역입니다. 보낼 수 없는 이유(<Code>blockedReason</Code>)를 맨 앞에 보여 주고, 그 뒤에 첨부 파일에 대한 앱의 메모(<Code>attachmentsSummary</Code>)와 첨부 파일 한도를 얼마나 썼는지(<Code>attachmentsLimit</Code>, 파일을 첨부했을 때)가 이어집니다. 파일 첨부 버튼은 필드 아래 줄의 시작에, 보내기 버튼은 끝에 고정되고, 앱의 컨트롤(<Code>leading</Code>, <Code>trailing</Code>)은 그 사이에 한 줄로 놓여 다 들어가지 않으면 가로로 스크롤됩니다(<Code>controlsOverflow="wrap"</Code>를 주면 다음 줄로 넘어가며, <Code>{"createTheme({ composerControlsOverflow: 'wrap' })"}</Code>로 앱 전체에 정할 수 있습니다). <Code>layout="inline"</Code>을 주면 컨트롤과 필드가 한 줄에 놓입니다. 대화 화면에서는 목록과 입력란을 창에서 보이는 영역 높이의 세로 flex 컨테이너에 넣고, 목록에 <Code>flex: 1</Code>과 <Code>min-block-size: 0</Code>을 주세요. 그러면 입력란은 위로 늘어나고 목록은 최신 메시지에 머뭅니다(<Link href="#/conversation-example">대화 예제</Link> 참고). 입력란은 스크린 리더에 아무것도 알리지 않으며, 알림은 대화가 맡습니다.</>} />}>
      <Demo col data-demo="composer" caption={<L
        en="Ctrl+Enter or Command+Enter sends. Attach files simulates an upload, and sending waits until it finishes. Turn on Plan first with the Fast model to see why sending is blocked; Stop ends the made-up answer where it is."
        ko="Ctrl+Enter나 Command+Enter로 보냅니다. 파일 첨부 버튼은 업로드를 시뮬레이션하며, 업로드가 끝나야 보낼 수 있습니다. 빠름 모델에서 먼저 계획을 켜면 보낼 수 없는 이유가 보이고, 중지를 누르면 예시 답변이 그 자리에서 멈춥니다." />}>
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
              <Chip data-case="plan" icon={<ListChecks />} selected={plan} onSelectedChange={setPlan}>{t({ en: 'Plan first', ko: '먼저 계획' })}</Chip>
              <Chip ref={setModelChip} data-case="model" icon={<Cpu />} aria-haspopup="menu" aria-expanded={modelOpen} onClick={() => setModelOpen((v) => !v)}>{models[model]}</Chip>
              <Chip ref={setToolsChip} data-case="tools" icon={<Wrench />} aria-haspopup="dialog" aria-expanded={toolsOpen} onClick={() => setToolsOpen((v) => !v)}>{t({ en: 'Tools', ko: '도구' })}</Chip>
            </>}
          />
        </Stack>
        <Menu open={modelOpen} onClose={() => setModelOpen(false)} anchor={modelChip} aria-label={t({ en: 'Model', ko: '모델' })}>
          <MenuRadioGroup value={model} onChange={(m) => setModel(m as Model)}>
            {(Object.keys(models) as Model[]).map((m) => <MenuItem key={m} value={m} data-case={m}>{models[m]}</MenuItem>)}
          </MenuRadioGroup>
        </Menu>
        <Popover data-case="tools-popover" open={toolsOpen} onClose={() => setToolsOpen(false)} anchor={toolsChip} aria-labelledby="composer-tools-title">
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
      <QueuedComposer />
      <InlineComposers />
      <Usage example={ConversationComposer} code={conversationComposerSrc} />
    </Section>
  );
}

/* files that upload only when the message is sent: attached files wait as queued cards; on the ledge, the summary says
   how much of the context they use and the limit how much of the app's 20 MB they take; Send uploads them (a quarter
   every 300 ms) before the message goes */
type Queued = (typeof SAMPLES)[number] & { id: number; status: 'queued' | 'uploading' | 'done'; progress: number };
function QueuedComposer() {
  const t = useT(), locale = useLocale();
  const next = useRef(2), sample = useRef(2);
  const [files, setFiles] = useState<Queued[]>(() => [SAMPLES[0], SAMPLES[2]].map((f, id) => ({ ...f, id, status: 'queued', progress: 0 })));
  const [sending, setSending] = useState<string | null>(null);
  /* what was sent last (the words are written in the render, in the page's language) */
  const [last, setLast] = useState<{ text: string; files: number } | null>(null);
  /* the upload, while sending: each file a quarter further every 300 ms; when all are done, the message goes */
  useEffect(() => {
    if (sending === null) return;
    const id = setTimeout(() => {
      if (files.every((f) => f.status === 'done')) {
        setLast({ text: sending, files: files.length });
        setFiles([]); setSending(null);
        return;
      }
      setFiles((now) => now.map((f) => {
        const p = Math.min(1, f.progress + 0.25);
        return { ...f, progress: p, status: p >= 1 ? 'done' : 'uploading' };
      }));
    }, 300);
    return () => clearTimeout(id);
  }, [sending, files]);
  /* the limit: what the files take of the 20 MB a message may carry (the composer writes the sizes) */
  const total = files.reduce((n, f) => n + f.bytes, 0);
  /* a fact only the app knows, for the summary: what the files take of the model's context (made up: a token for
     every 400 bytes, a 200,000-token context) */
  const share = new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 0 }).format(Math.max(0.01, total / 400 / 200_000));
  const summary = t({ en: `Uses ${share} of the context`, ko: `컨텍스트의 ${share} 사용` });
  return (
    <Demo col data-demo="composer-queued" caption={<L
      en={<>Files that upload when the message is sent: the cards show that with <Code>status="queued"</Code>. On the ledge above the composer, <Code>attachmentsSummary</Code> says something only the app knows (here, how much of the model's context they use) and <Code>attachmentsLimit</Code> how much of the app's limit the files take. Past the limit, the app blocks Send with <Code>blockedReason</Code>, which comes first on the ledge. Send uploads the files, then the message goes.</>}
      ko={<>메시지를 보낼 때 업로드되는 파일: 첨부 파일 카드는 <Code>status="queued"</Code>로 상태를 표시합니다. 입력란 위쪽 띠에는 <Code>attachmentsSummary</Code>가 앱만 아는 정보(여기서는 파일이 모델의 컨텍스트를 얼마나 쓰는지)를, <Code>attachmentsLimit</Code>가 파일이 앱의 한도 중 얼마나 차지하는지 보여 줍니다. 한도를 넘으면 앱이 <Code>blockedReason</Code>으로 보내기를 막고, 그 이유가 띠의 맨 앞에 옵니다. 보내기를 누르면 파일을 업로드한 뒤 메시지를 보냅니다.</>} />}>
      <Stack gap={2} style={{ width: '100%' }}>
        <Composer
          placeholder={t({ en: 'Ask about your files', ko: '파일에 대해 물어보세요' })}
          status={sending === null ? 'idle' : 'sending'}
          onSend={(text) => {
            setSending(text);
            setFiles((now) => now.map((f) => ({ ...f, status: 'uploading', progress: 0 })));
          }}
          /* the batch is fixed once sent: nothing is added while it uploads */
          onAttach={sending !== null ? undefined : () => { const f = SAMPLES[sample.current++ % SAMPLES.length]; setFiles((now) => [...now, { ...f, id: next.current++, status: 'queued', progress: 0 }]); }}
          hasSendableAttachments={files.length > 0}
          attachmentsLimit={{ used: total, max: 20_000_000 }}
          /* the limit is the app's to keep: over it, Send is blocked and says why */
          blockedReason={total > 20_000_000 ? t({ en: 'The files are over the 20 MB a message can carry. Remove one to send.', ko: '파일이 메시지 하나에 담을 수 있는 20MB를 넘었습니다. 하나를 빼야 보낼 수 있습니다.' }) : undefined}
          attachmentsSummary={files.length > 0 ? summary : undefined}
          attachments={files.length > 0 && files.map((f) => (
            <AttachmentCard key={f.id} data-card={f.status === 'queued' ? 'queued' : undefined} name={f.name} bytes={f.bytes} mimeType={f.mimeType}
              status={f.status} progress={f.progress}
              onRemove={sending !== null ? undefined : () => setFiles((now) => now.filter((x) => x.id !== f.id))} />
          ))}
        />
        <Text variant="footnote" tone="secondary" data-last="">{last === null ? t({ en: 'Nothing sent yet.', ko: '아직 보낸 메시지가 없습니다.' })
          : t({ en: `Sent with ${last.files} ${last.files === 1 ? 'file' : 'files'}: ${last.text}`, ko: `파일 ${last.files}개와 함께 보냄: ${last.text}` })}</Text>
      </Stack>
    </Demo>
  );
}

/* one line: the field between the start controls and the end ones, the buttons on its last line as it grows; and a
   composer that cannot send, its reason on the ledge above the card */
function InlineComposers() {
  const t = useT();
  const [last, setLast] = useState<string | null>(null);
  return (<>
    <Demo col data-demo="composer-inline" caption={<L
      en={<>One line, with <Code>layout="inline"</Code>: the buttons stay centred on the field’s last line as it grows. Where the field would be narrower than ten of its characters (on a narrow screen, or when the app’s controls take the room), the composer is stacked.</>}
      ko={<><Code>layout="inline"</Code>으로 한 줄에 놓습니다. 필드가 늘어나도 버튼은 마지막 줄의 가운데에 맞춰집니다. 화면이 좁거나 앱의 컨트롤이 자리를 차지해 필드가 글자 열 개보다 좁아지면 입력란은 위아래 배치로 돌아갑니다.</>} />}>
      <Stack gap={2} style={{ width: '100%' }}>
        <Composer layout="inline" placeholder={t({ en: 'Message', ko: '메시지' })} onAttach={() => {}} onSend={(text) => setLast(text)} />
        <Text variant="footnote" tone="secondary" data-last="">{last === null ? t({ en: 'Nothing sent yet.', ko: '아직 보낸 메시지가 없습니다.' }) : t({ en: `Sent: ${last}`, ko: `보낸 메시지: ${last}` })}</Text>
      </Stack>
    </Demo>
    <Demo col data-demo="composer-blocked" caption={<L
      en={<>Offline: <Code>blockedReason</Code> shows on a ledge above the card and is read with the field and the button, which stays focusable but does not send.</>}
      ko={<>오프라인: <Code>blockedReason</Code>은 카드 위쪽 띠에 보이고 필드와 버튼의 설명으로 읽힙니다. 버튼은 포커스할 수 있지만 보내지 않습니다.</>} />}>
      <Composer onSend={() => {}} onAttach={() => {}} placeholder={t({ en: 'Message', ko: '메시지' })}
        blockedReason={t({ en: 'You are offline. You can send once the connection is back.', ko: '오프라인 상태입니다. 다시 연결되면 보낼 수 있습니다.' })} />
    </Demo>
  </>);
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
  const send = (sent: string) => {
    const k = n.current++, text = sent.trim();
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
      <div className="docs-chat__composer">
        <Composer layout="inline" placeholder={t({ en: 'Message', ko: '메시지' })} value={draft} onChange={(e) => setDraft(e.currentTarget.value)} onSend={send} />
      </div>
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
      <div className="docs-chat docs-chat--fill" data-demo="messagelist-long">
        <MessageList items={items} itemKey={(m) => m.id} renderItem={renderItem} dateOf={(m) => m.at} timeZone={zone()} className="docs-chat__list"
          hasOlder={hasOlder} onLoadOlder={loadOlder} aria-label={t({ en: 'A long conversation', ko: '긴 대화' })} />
      </div>
      <Button variant="neutral" size="sm" aria-pressed={streaming} onClick={() => setStreaming(!streaming)} data-demo-stream="">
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
    <Section id="message-list" refs={['MessageList']} title={t({ en: 'Message list', ko: '메시지 목록' })} intro={<L
      en={<>A scroller that follows new messages while you are at the end; scroll up, even a little, and it leaves you where you are, with <strong>Jump to latest</strong> and a count of new messages. Earlier messages load near the top (<Code>hasOlder</Code>, <Code>onLoadOlder</Code>) without moving the one you are reading, and a long history mounts only the messages around the view; <strong>Show all loaded messages</strong> renders every one, for a screen reader's browse mode, find in page and printing. <Code>dateOf</Code> puts each day's date above its first message, counted in UTC unless you pass <Code>timeZone</Code>. Give it a bounded height and a <Code>key</Code> per conversation. In a frame with rounded corners that the list meets, set their radius as the CSS variable <Code>--sg-messagelist-frame-radius</Code> on the frame: the list keeps off the corners, so they never cut its scrollbar, and its messages stay where they were. It announces nothing as messages arrive: that belongs to the conversation.</>}
      ko={<>끝에 있으면 새 메시지를 따라가는 스크롤 영역입니다. 위로 조금이라도 스크롤하면 그 자리에 머물고 <strong>최신 메시지로 이동</strong> 버튼과 새 메시지 수를 보여 줍니다. 맨 위에 가까워지면 이전 메시지를 불러오되(<Code>hasOlder</Code>, <Code>onLoadOlder</Code>) 읽던 메시지는 움직이지 않고, 긴 대화는 화면 근처의 메시지만 마운트합니다. <strong>불러온 메시지 모두 보기</strong>를 누르면 모든 메시지를 렌더링합니다(스크린 리더의 탐색 모드, 페이지 내 검색, 인쇄용). <Code>dateOf</Code>를 주면 날마다 첫 메시지 위에 날짜를 표시하며, <Code>timeZone</Code>을 넘기지 않으면 UTC 기준입니다. 높이가 정해진 곳에 두고, 대화마다 <Code>key</Code>를 다르게 주세요. 모서리가 둥근 틀에 목록이 닿는다면 틀에 CSS 변수 <Code>--sg-messagelist-frame-radius</Code>로 모서리 반경을 주세요. 목록이 모서리에서 떨어져 스크롤바가 잘리지 않고, 메시지는 제자리에 있습니다. 메시지가 와도 목록은 아무것도 알리지 않습니다. 알림은 대화가 맡습니다.</>} />}>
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

/* ---- ComposerDock: the composer floating over the bottom of the messages */
type DockTurn = { id: number; speaker: 'user' | 'assistant'; text: string };
function ComposerDocks() {
  const t = useT();
  const seed = useMemo<DockTurn[]>(() => [
    t({ en: 'Which herbs grow well on a shaded balcony?', ko: '그늘진 베란다에서 잘 자라는 허브가 있나요?' }),
    t({ en: 'Mint, parsley and chives manage with three or four hours of light. Basil and rosemary want more sun.', ko: '민트, 파슬리, 차이브는 하루 서너 시간의 빛으로도 자랍니다. 바질과 로즈메리는 햇빛이 더 필요합니다.' }),
    t({ en: 'How often should I water them?', ko: '물은 얼마나 자주 줘야 하나요?' }),
    t({ en: 'When the top two centimetres of soil are dry: every two or three days in summer, less in winter.', ko: '겉흙 2cm가 말랐을 때 주세요. 여름에는 2~3일마다, 겨울에는 그보다 드물게 줍니다.' }),
    t({ en: 'And the mint keeps spreading.', ko: '민트가 자꾸 번져요.' }),
    t({ en: 'Give it a pot of its own: its roots run sideways and crowd out whatever shares the box.', ko: '화분을 따로 주세요. 뿌리가 옆으로 뻗어 같은 상자의 다른 작물을 밀어냅니다.' }),
    t({ en: 'Do the herbs need feeding?', ko: '허브에 비료를 줘야 하나요?' }),
    t({ en: 'A little, once a month from spring to late summer. Too much makes the leaves soft and the taste weak.', ko: '봄부터 늦여름까지 한 달에 한 번, 조금만 주세요. 너무 많이 주면 잎이 무르고 맛이 약해집니다.' }),
    t({ en: 'When should I pick the leaves?', ko: '잎은 언제 따야 하나요?' }),
    t({ en: 'In the morning, once the dew has dried. Take the tips first: the plant branches out and grows bushier.', ko: '이슬이 마른 아침에 따세요. 끝부분부터 따면 곁가지가 나와 더 풍성하게 자랍니다.' }),
    t({ en: 'Can they stay out over winter?', ko: '겨울에도 밖에 둬도 되나요?' }),
    t({ en: 'Chives and mint come back in spring. Bring parsley in, or sow it again in March.', ko: '차이브와 민트는 봄에 다시 올라옵니다. 파슬리는 안으로 들이거나 3월에 다시 씨를 뿌리세요.' }),
  ].map((text, i) => ({ id: i + 1, speaker: i % 2 ? 'assistant' : 'user', text })), [t]);
  const [turns, setTurns] = useState<DockTurn[] | null>(null);
  const items = turns ?? seed;
  const send = (text: string) => setTurns([...items, { id: items.length + 1, speaker: 'user', text },
    { id: items.length + 2, speaker: 'assistant', text: t({ en: 'A made-up answer: this demo has no assistant behind it.', ko: '지어낸 답변입니다. 이 데모 뒤에는 어시스턴트가 없습니다.' }) }]);
  /* an answer's copy button: something in the messages for Tab to reach, clear of the floating composer */
  const renderItem = useCallback((m: DockTurn) => (
    <Message speaker={m.speaker} actions={m.speaker === 'assistant' ? <MessageCopyButton copyText={m.text} /> : undefined}>{m.text}</Message>
  ), []);
  const follow = t({ en: 'What about tomatoes?', ko: '토마토는 어때요?' });
  /* a message that failed to send (made up here): its notice stays shown while the list is scrolled up (keepAbove) */
  const [failed, setFailed] = useState(false);
  /* Retry takes its Banner away: the focus goes on to the composer's field rather than being lost */
  const field = useRef<HTMLTextAreaElement>(null);
  return (
    <Section id="floating-composer" refs={['ComposerDock']} title={t({ en: 'Floating composer', ko: '떠 있는 입력란' })} intro={<L
      en={<><Code>ComposerDock</Code> lets the messages fill the conversation and floats the composer over their bottom: the composer's own card with a shadow, 12 px from the bottom and 12 px inside the list's view at the sides (clear of its scrollbar), and at most 768 px wide (<Code>bottomInset</Code> and <Code>maxWidth</Code>, or the CSS variables <Code>--sg-composer-dock-bottom-inset</Code> and <Code>--sg-composer-dock-max-width</Code> on the dock or around it). The app's content can go above the card (<Code>above</Code>, follow-up suggestions: hidden while the list is scrolled up, where Jump to latest takes their place; <Code>keepAbove</Code> keeps it shown for an alert the reader must see, such as a message that failed to send) and under it (<Code>below</Code>, a one-line notice). A note on the current state, such as why the app cannot send right now, goes on the ledge above the card (<Code>blockedReason</Code>); something that happened, such as a message that failed to send with its Retry button, goes in <Code>above</Code>. The list keeps room at its end for all of it, so its last message scrolls clear, and stays at its end as the composer grows. Give the dock a bounded height, as the list needs, and in a frame with rounded corners set <Code>--sg-messagelist-frame-radius</Code> on the frame, as for the list. Without <Code>ComposerDock</Code>, the composer sits under the list, as above: that stays the default.</>}
      ko={<><Code>ComposerDock</Code>을 쓰면 메시지가 대화 영역을 채우고, 입력란은 메시지 아래쪽에 겹쳐 떠 있습니다. 입력란은 제 카드에 그림자를 더한 모습이고, 아래에서 12px, 양옆은 목록이 보이는 영역에서 12px 안쪽에 놓여 스크롤바를 가리지 않으며 폭은 최대 768px입니다(<Code>bottomInset</Code>과 <Code>maxWidth</Code>, 또는 <Code>ComposerDock</Code>이나 그 바깥에 준 CSS 변수 <Code>--sg-composer-dock-bottom-inset</Code>, <Code>--sg-composer-dock-max-width</Code>). 카드 위에는 앱의 내용(<Code>above</Code>, 이어서 물어볼 질문)을 둘 수 있습니다. 목록을 위로 스크롤하면 이 내용이 숨고 그 자리에 최신 메시지로 이동 버튼이 뜹니다. 보내기 실패처럼 꼭 보여야 하는 알림은 <Code>keepAbove</Code>로 계속 보이게 합니다. 지금 보낼 수 없는 이유처럼 현재 상태를 알리는 내용은 카드 위쪽 띠(<Code>blockedReason</Code>)에, 보내기 실패와 '다시 시도' 버튼처럼 이미 일어난 일에 대한 내용은 <Code>above</Code>에 둡니다. 카드 아래에는 한 줄 안내(<Code>below</Code>)를 둘 수 있습니다. 목록은 이 모두의 높이만큼 끝에 자리를 두어 마지막 메시지가 가려지지 않고, 입력란이 커져도 끝을 따라갑니다. 목록처럼 <Code>ComposerDock</Code>도 높이가 정해진 곳에 두고, 모서리가 둥근 틀 안이라면 틀에 <Code>--sg-messagelist-frame-radius</Code>를 주세요. <Code>ComposerDock</Code>을 쓰지 않으면 입력란은 위처럼 목록 아래에 놓이며, 이것이 기본입니다.</>} />}>
      <Demo col data-demo="composer-dock" caption={<L
        en="The floating composer is at most 560 px wide (maxWidth), with a notice under the card and 16 px below it (bottomInset). Scroll up: the suggestion goes and Jump to latest takes its place. Write a few lines: the list stays at its end. Scroll up and press Simulate a failed send: the error stays shown (keepAbove), and Jump to latest moves above it."
        ko="떠 있는 입력란의 폭은 최대 560px(maxWidth)이고, 카드 아래에 안내 문구와 16px 간격(bottomInset)을 두었습니다. 위로 스크롤하면 이어서 물어볼 질문이 사라지고 그 자리에 최신 메시지로 이동 버튼이 뜹니다. 여러 줄을 쓰면 목록이 끝을 따라갑니다. 위로 스크롤한 채 보내기 실패 재현 버튼을 누르면, 오류는 사라지지 않고(keepAbove) 최신 메시지로 이동 버튼이 그 위로 올라갑니다." />}>
        <div className="docs-dock">
          <ComposerDock bottomInset={16} maxWidth={560} keepAbove={failed}
            above={failed
              ? <Banner tone="danger" live title={t({ en: 'The message was not sent', ko: '메시지를 보내지 못했습니다' })}
                  actions={<Button size="sm" variant="neutral" data-case="retry" onClick={() => { setFailed(false); field.current?.focus(); }}>{t({ en: 'Retry', ko: '다시 시도' })}</Button>}>
                  {t({ en: 'The connection dropped.', ko: '연결이 끊어졌습니다.' })}
                </Banner>
              : <div role="group" aria-label={t({ en: 'Follow-up suggestions', ko: '이어서 물어볼 질문' })}><Chip onClick={() => send(follow)}>{follow}</Chip></div>}
            composer={<Composer ref={field} onSend={send} placeholder={t({ en: 'Ask about your plants', ko: '작물에 대해 물어보세요' })} />}
            below={<Text variant="footnote" tone="secondary" className="docs-dock__note">{t({ en: 'Answers can be wrong. Check before you rely on them.', ko: '답변이 틀릴 수 있으니 확인하고 쓰세요.' })}</Text>}>
            <MessageList items={items} itemKey={(m) => m.id} renderItem={renderItem}
              aria-label={t({ en: 'Herb conversation', ko: '허브 대화' })} />
          </ComposerDock>
        </div>
        <Button size="sm" variant="neutral" data-case="fail" onClick={() => setFailed(true)}>{t({ en: 'Simulate a failed send', ko: '보내기 실패 재현' })}</Button>
      </Demo>
      <Usage example={ConversationComposerDock} code={conversationComposerDockSrc} />
    </Section>
  );
}

/* an answer with its sources: chips in the text, each with its card, and the list under it */
function Sources() {
  const t = useT();
  const sources: Source[] = [
    { title: t({ en: 'Damped harmonic oscillator', ko: '감쇠 조화 진동자' }), url: 'https://en.wikipedia.org/wiki/Harmonic_oscillator', date: <time dateTime="2026-10-02">{t({ en: '2 Oct 2026', ko: '2026. 10. 2.' })}</time>,
      snippet: t({ en: 'A critically damped oscillator returns to rest as quickly as possible without oscillating.', ko: '임계 감쇠 진동자는 진동하지 않고 가장 빠르게 정지 상태로 돌아온다.' }) },
    { title: t({ en: 'Design language, motion personalities', ko: '디자인 언어, 모션 성격' }), url: 'https://github.com/webispy/satin-glass/blob/main/docs/design-language.md', site: 'GitHub' },
    { title: 'motion-study.pdf', snippet: t({ en: 'Frame-by-frame traces of the snappy and smooth springs at 60 and 120 Hz.', ko: '60Hz와 120Hz에서 snappy와 smooth 스프링의 프레임별 기록.' }) },
  ];
  return (
    <Section id="sources" refs={['Citation', 'SourceList', 'HoverCard']} title={t({ en: 'Sources', ko: '출처' })} intro={<L
      en={<>The sources of an answer: a numbered chip after the claim it supports, and the list under the answer. A chip is a button named <Code>Source 1: title</Code>; its card shows the site, the title as a link and the passage, on hover, on keyboard focus and on a press, so it opens on touch too. Tab from a chip with its card open moves focus into the card. The card is a <Code>HoverCard</Code>, which any trigger can have.</>}
      ko={<>답변의 출처를 보여 줍니다. 근거가 되는 문장 뒤에 번호 칩을 두고, 답변 아래에 출처 목록을 둡니다. 칩은 <Code>출처 1: 제목</Code>이라는 이름의 버튼입니다. 마우스를 올리거나 키보드로 포커스하면 사이트, 링크로 된 제목, 인용한 구절을 담은 카드가 열리고, 눌러서도 열 수 있어 터치에서도 쓸 수 있습니다. 카드가 열린 칩에서 Tab을 누르면 포커스가 카드 안으로 이동합니다. 이 카드는 <Code>HoverCard</Code>이며, 다른 트리거에도 쓸 수 있습니다.</>} />}>
      <Demo col data-demo="sources" caption={<L en="Hover over a number, focus it with Tab, or press it." ko="번호에 마우스를 올리거나, Tab으로 포커스하거나, 눌러 보세요." />}>
        <div style={{ width: '100%', maxWidth: 560 }}>
          <Message speaker="assistant">
            <Prose>
              <p>{t({ en: 'A critically damped spring settles fastest without overshoot', ko: '임계 감쇠 스프링은 넘치지 않고 가장 빨리 멈춥니다' })}{'\u2060'}<Citation index={1} source={sources[0]} />{t({ en: ', which is why the snappy spring is tuned close to it', ko: '. 그래서 snappy 스프링도 이에 가깝게 맞췄습니다' })}{'\u2060'}<Citation index={2} source={sources[1]} /><Citation index={3} source={sources[2]} />.</p>
            </Prose>
            <SourceList sources={sources} />
          </Message>
        </div>
      </Demo>
      <Usage example={ConversationSources} code={conversationSourcesSrc} />
    </Section>
  );
}

export function Conversation() {
  const t = useT();
  return (
    <Page title={t({ en: 'Conversation', ko: '대화' })} intro={<L
      en={<>Components for a conversation with a person or an assistant: messages, the list that holds them, and the composer. The text inside an answer is the app's, styled with Prose; the <Link href="#/conversation-example">Conversation example</Link> puts them together on one screen.</>}
      ko={<>사람이나 어시스턴트와 나누는 대화를 위한 컴포넌트입니다. 메시지, 메시지를 담는 목록, 입력란이 있습니다. 답변 안의 텍스트는 앱이 렌더링하고 Prose로 스타일을 입히며, <Link href="#/conversation-example">대화 예제</Link>에서 한 화면에 조합한 모습을 볼 수 있습니다.</>} />}>
      <Messages />
      <Versions />
      <Sources />
      <ToolCalls />
      <Tasks />
      <Requests />
      <MessageLists />
      <Composers />
      <ComposerDocks />
    </Page>
  );
}
