/* A2UI (#62): a recorded agent turn in the A2UI protocol, drawn by @satin-glass/a2ui, with what would go back to the
   agent. The package is experimental: it is published with the others, and its options may still change (#62). */
import { useEffect, useId, useRef, useState } from 'react';
import { Bell } from 'lucide-react';
import { A2uiSurfaces, useA2ui, type OutboundEnvelope } from '@satin-glass/a2ui';
import { SATIN_CATALOG_V1_ID } from '@satin-glass/a2ui/satin';
import { Button, Code, Link, SegmentedControl, Stack, Text } from '@satin-glass/react';
import { Demo, Page, PageSource, Section, Snippet } from '../shared';
import { L, useT } from '../i18n';
import { alertTurn, deleteSurface, type Copy, type Version } from '../a2ui/fixtures';
import { Gallery } from '../a2ui/gallery';
import { logFocus, RefusedDemo, SatinDemo } from '../a2ui/satin';
import { AgentDemo } from '../a2ui/agent';

type T = ReturnType<typeof useT>;
const copy = (t: T): Copy => ({
  title: t({ en: 'New alert', ko: '새 알림' }),
  intro: t({ en: 'I filled in what I could from the incident. Give the alert a name of at least 3 characters, check the rest, then save.', ko: '장애 기록에서 알 수 있는 내용은 채워 두었습니다. 알림 이름을 3자 이상 입력하고, 나머지를 확인한 뒤 저장하세요.' }),
  name: t({ en: 'Alert name', ko: '알림 이름' }),
  namePlaceholder: t({ en: 'e.g. Checkout errors', ko: '예: 결제 오류' }),
  nameRequired: t({ en: 'Give the alert a name.', ko: '알림 이름을 입력하세요.' }),
  nameShort: t({ en: 'Use at least 3 characters.', ko: '3자 이상 입력하세요.' }),
  severity: t({ en: 'Severity', ko: '심각도' }),
  low: t({ en: 'Low', ko: '낮음' }), high: t({ en: 'High', ko: '높음' }), critical: t({ en: 'Critical', ko: '긴급' }),
  volume: t({ en: 'Sound volume', ko: '알림음 크기' }),
  email: t({ en: 'Also send an email', ko: '이메일로도 보내기' }),
  pause: t({ en: 'Pause until', ko: '일시 중지 기한' }),
  rulesButton: t({ en: 'What counts as an incident?', ko: '어떤 경우가 장애인가요?' }),
  rulesTitle: t({ en: 'What counts as an incident', ko: '장애로 보는 경우' }),
  rules: t({ en: 'An error rate above 2% for five minutes, or any failed payment.', ko: '5분 동안 오류율이 2%를 넘거나, 결제가 한 건이라도 실패한 경우입니다.' }),
  save: t({ en: 'Save alert', ko: '알림 저장' }),
  fix: t({ en: 'Fix the name before saving.', ko: '저장하기 전에 이름을 고치세요.' }),
  scope: t({ en: 'Covers 12 services in production.', ko: '운영 환경의 서비스 12개에 적용됩니다.' }),
});

/* the app gives the icons (the library draws only a minimal set of glyphs of its own) */
const ICONS = { notifications: <Bell size={22} strokeWidth={1.8} /> };

/* the recording is made when a replay starts, in the page's language (the docs mount each page again when the
   language changes, so a change of language starts a new replay) */
function Replay({ version, copy: c, run, del }: { version: Version; copy: Copy; run: number; del: number }) {
  const t = useT();
  const words = useRef(c); words.current = c;
  const [sent, setSent] = useState<OutboundEnvelope[]>([]);
  const a2ui = useA2ui({ onOutbound: (m) => setSent((l) => [...l, m]), icons: ICONS });
  const [model, setModel] = useState('');
  const pendingDelete = useRef<ReturnType<typeof setTimeout>>(undefined);
  /* busy until the turn's last message has arrived (the surface is still being built) */
  const [replaying, setReplaying] = useState(true);
  useEffect(() => {
    clearTimeout(pendingDelete.current);   // a deletion asked for in the replay before does not reach this one
    a2ui.reset();
    setSent([]);
    setReplaying(true);
    const turn = alertTurn(version, words.current), last = Math.max(...turn.map((s) => s.at));
    const timers = turn.map((s) => setTimeout(() => { a2ui.process(s.message); if (s.at === last) setReplaying(false); }, s.at));
    return () => timers.forEach(clearTimeout);
  }, [version, run, a2ui]);
  /* the deletion is asked for once per press, and a new replay (or another version) cancels it */
  useEffect(() => {
    if (!del) return;
    clearTimeout(pendingDelete.current);
    pendingDelete.current = setTimeout(() => a2ui.process(deleteSurface(version)), 3000);
  }, [del]);   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => clearTimeout(pendingDelete.current), []);
  useEffect(() => {
    const poll = setInterval(() => setModel(JSON.stringify((a2ui.dataModel(version) as { surfaces?: unknown } | undefined)?.surfaces ?? {}, null, 1)), 250);
    return () => clearInterval(poll);
  });
  const ids = useId();
  return (
    <div className="a2ui-replay" aria-busy={replaying || undefined}>
      <A2uiSurfaces a2ui={a2ui} className="a2ui-replay__surface" />
      <div className="a2ui-replay__side">
        {/* each log scrolls: a region in the Tab order, named by its heading, so a keyboard can scroll it too */}
        <Text variant="subhead" as="h3" id={`${ids}-sent`}>{t({ en: 'Sent to the agent', ko: '에이전트로 보낸 메시지' })}</Text>
        <pre className="a2ui-log" data-a2ui-log="" tabIndex={0} onFocus={logFocus} role="region" aria-labelledby={`${ids}-sent`}>{sent.length ? sent.map((m) => JSON.stringify(m)).join('\n') : '—'}</pre>
        <Text variant="subhead" as="h3" id={`${ids}-model`}>{t({ en: 'Data model', ko: '데이터 모델' })}</Text>
        <pre className="a2ui-log" data-a2ui-model="" tabIndex={0} onFocus={logFocus} role="region" aria-labelledby={`${ids}-model`}>{model || '—'}</pre>
      </div>
    </div>
  );
}

export function A2ui() {
  const t = useT();
  const [version, setVersion] = useState<Version>('1.0');
  const [run, setRun] = useState(0);
  const [del, setDel] = useState(0);
  const c = copy(t);
  return (
    <Page title="A2UI" intro={<L
      en="Agents describe a user interface in the A2UI protocol; @satin-glass/a2ui draws it with Satin Glass controls, in the app's theme and language. It is experimental: it is published with the other packages, but its options may still change in a minor release. Write new agents for protocol v1.0; many agents still send v0.9.1, so a session accepts it too by default, unless the app passes versions: ['1.0']. Below, a recorded agent turn is replayed."
      ko="에이전트가 A2UI 프로토콜로 사용자 인터페이스를 기술하면, @satin-glass/a2ui가 앱의 테마와 언어에 맞춰 Satin Glass 컨트롤로 그립니다. 실험 단계입니다. 다른 패키지와 함께 배포하지만, 옵션은 마이너 릴리스에서 바뀔 수 있습니다. 새 에이전트는 프로토콜 v1.0으로 작성하세요. 아직 v0.9.1을 보내는 에이전트가 많아서 세션은 기본으로 v0.9.1도 받습니다. versions: ['1.0']을 넘기면 v1.0만 받습니다. 아래에서는 기록해 둔 에이전트 응답을 재생합니다." />}>
      <Section title={t({ en: 'An agent turn', ko: '에이전트 응답' })} intro={<L
        en="The name field is bound to the data model and checked. Until the name passes, the save button is unavailable; press it and it says why. To check that focus and scrolling come back, press ‘Delete surface in 3 s’, then open the dialog before the 3 seconds are up."
        ko="이름 필드는 데이터 모델에 바인딩되어 검사를 거칩니다. 통과할 때까지 저장 버튼은 비활성 상태이지만, 누르면 그 이유를 보여 줍니다. 포커스와 스크롤이 돌아오는지 확인하려면 ‘3초 뒤 서피스 삭제’를 누른 뒤 3초가 지나기 전에 대화상자를 여세요." />}>
        <Demo col data-demo="a2ui">
          <Stack direction="row" gap={2} align="center" wrap>
            <SegmentedControl size="sm" aria-label={t({ en: 'Protocol version', ko: '프로토콜 버전' })} value={version} onChange={(v) => setVersion(v as Version)}
              options={[{ value: '1.0', label: 'v1.0' }, { value: '0.9', label: 'v0.9.1' }]} />
            <Button size="sm" onClick={() => setRun((n) => n + 1)}>{t({ en: 'Replay', ko: '다시 재생' })}</Button>
            {/* in 3 s, so a dialog can be opened first (it makes the rest of the page inert) */}
            <Button size="sm" tone="danger" onClick={() => setDel((n) => n + 1)}>{t({ en: 'Delete surface in 3 s', ko: '3초 뒤 서피스 삭제' })}</Button>
          </Stack>
          <Replay version={version} copy={c} run={run} del={del} />
        </Demo>
      </Section>
      <Section title={t({ en: 'The Satin catalog', ko: 'Satin 카탈로그' })} intro={<L
        en={<>The Satin catalog v1 adds seven components that A2UI's basic catalog lacks. <Code>Table</Code>, <Code>Facts</Code> and <Code>Stat</Code> show data; <Code>Plan</Code>, <Code>Sources</Code>, <Code>CitedText</Code> and <Code>Log</Code> show the agent's work. It needs protocol v1.0, and agents are offered it only when the app adds it.</>}
        ko={<>Satin 카탈로그 v1은 A2UI 기본 카탈로그에 없는 컴포넌트 일곱 개를 추가합니다. <Code>Table</Code>, <Code>Facts</Code>, <Code>Stat</Code>은 데이터를, <Code>Plan</Code>, <Code>Sources</Code>, <Code>CitedText</Code>, <Code>Log</Code>는 에이전트의 작업을 보여 줍니다. 프로토콜 v1.0에서만 쓸 수 있고, 앱이 직접 추가해야 에이전트에 제공됩니다.</>} />}>
        <div className="guide">
          <p><L en={<>Pass <Code>satinCatalogV1</Code> from <Code>@satin-glass/a2ui/satin</Code> in the <Code>additionalCatalogs</Code> option. The session registers it and lists its ID under 1.0 in <Code>capabilities()</Code>, which the app passes on to the agent. A component the agent sends names the catalog with <Code>"@catalogId"</Code>; the rest of the surface stays on the basic catalog.</>}
            ko={<><Code>@satin-glass/a2ui/satin</Code>의 <Code>satinCatalogV1</Code>을 <Code>additionalCatalogs</Code> 옵션에 넘깁니다. 세션은 이 카탈로그를 등록하고, <Code>capabilities()</Code>의 1.0 항목에 ID를 넣습니다. 앱은 이 값을 에이전트에 전달합니다. 에이전트는 이 카탈로그의 컴포넌트에 <Code>"@catalogId"</Code>로 카탈로그를 지정하고, 서피스의 나머지는 기본 카탈로그를 그대로 씁니다.</>} /></p>
          <Snippet lang="tsx">{`import {
  A2uiSurfaces,
  useA2ui,
  type OutboundEnvelope,
} from '@satin-glass/a2ui';
import { satinCatalogV1 } from '@satin-glass/a2ui/satin';

const catalogs = [satinCatalogV1];

type Props = { send: (message: OutboundEnvelope) => void };

export function AgentScreen({ send }: Props) {
  const a2ui = useA2ui({
    additionalCatalogs: catalogs,
    onOutbound: send,
  });
  // tell the agent a2ui.capabilities();
  // pass what it sends to a2ui.process()
  return <A2uiSurfaces a2ui={a2ui} />;
}`}</Snippet>
          <p><L en={<>The catalog's ID is the URL its catalog document is served at, <Link className="a2ui-url" href={SATIN_CATALOG_V1_ID} external target="_blank" rel="noreferrer">{SATIN_CATALOG_V1_ID}</Link>; the package ships the same file as <Code>@satin-glass/a2ui/satin/v1/catalog.json</Code>, for an agent that reads it without React. Once released, v1 does not change: a change to what goes over the wire takes a new ID.</>}
            ko={<>카탈로그 ID는 카탈로그 문서가 있는 URL인 <Link className="a2ui-url" href={SATIN_CATALOG_V1_ID} external target="_blank" rel="noreferrer">{SATIN_CATALOG_V1_ID}</Link>입니다. React 없이 이 문서를 읽는 에이전트를 위해 패키지에도 같은 파일이 <Code>@satin-glass/a2ui/satin/v1/catalog.json</Code>으로 들어 있습니다. v1은 릴리스된 뒤에는 바뀌지 않습니다. 주고받는 메시지의 형식이 바뀌면 새 ID를 씁니다.</>} /></p>
          <p><L en={<>Below, an agent reports a week of orders (the data is invented): two figures, the late orders in a table bound to the data model, and one order's facts. A header sorts the table, with the pointer or with Enter or Space; the sort writes nothing back to the agent. Times are written in the session's time zone, which the <Code>timeZone</Code> option sets (left out, the device's): choose one and the order times move with it. The delivery slot stays in Lisbon time, because its format names its own zone, and that comes first.</>}
            ko={<>아래에서는 에이전트가 한 주의 주문을 보고합니다(가상 데이터입니다). 지표 두 개, 데이터 모델에 바인딩한 지연 주문 표, 주문 하나의 정보 목록입니다. 표는 헤더를 포인터로 누르거나 Enter 또는 Space 키를 눌러 정렬합니다. 정렬해도 에이전트에는 아무것도 보내지 않습니다. 시각은 세션의 시간대로 표시하며, 세션 시간대는 <Code>timeZone</Code> 옵션으로 정합니다(정하지 않으면 기기의 시간대). 시간대를 고르면 주문 시각이 함께 바뀝니다. 배송 시작 시각은 형식에 시간대를 따로 지정해 두었으므로, 그 시간대가 우선해 리스본 시각으로 남습니다.</>} /></p>
          <p><L en={<>‘Send a row of the wrong shape’ sends the orders again with one total written as text. Nothing is thrown: the table keeps its last good drawing, and the app is told once, through <Code>onReport</Code>.</>}
            ko={<>‘형식이 틀린 행 보내기’를 누르면 합계 하나를 텍스트로 적은 주문 목록을 다시 보냅니다. 예외는 던지지 않습니다. 표는 마지막으로 올바르게 그린 모습을 유지하고, 앱은 <Code>onReport</Code>로 한 번 보고를 받습니다.</>} /></p>
        </div>
        <Demo col data-demo="a2ui-satin">
          <SatinDemo />
        </Demo>
        <div className="guide">
          <p><L en={<>A catalog the session cannot use is left out, and the app is told with the code <Code>refused-catalog</Code>: one whose <Code>create()</Code> throws, or makes a different ID or protocol version from the one it declares. Below, the Satin catalog is declared for v0.9.1 though it is made for v1.0. The session leaves it out and lists only the basic catalog under v0.9.1, so the agent never sends a component the screen cannot draw.</>}
            ko={<>세션이 쓸 수 없는 카탈로그는 빼고, <Code>refused-catalog</Code> 코드로 앱에 알립니다. <Code>create()</Code>가 예외를 던지거나, 선언한 것과 다른 ID나 프로토콜 버전의 카탈로그를 만드는 경우입니다. 아래에서는 v1.0용으로 만든 Satin 카탈로그를 v0.9.1용으로 선언했습니다. 세션은 이 카탈로그를 빼고 v0.9.1 항목에는 기본 카탈로그만 넣으므로, 에이전트는 화면이 그릴 수 없는 컴포넌트를 보내지 않습니다.</>} /></p>
        </div>
        <Demo col data-demo="a2ui-satin-refused">
          <RefusedDemo />
        </Demo>
        <div className="guide">
          <p><L en={<>The catalog also draws the agent's own work. <Code>Plan</Code> (drawn with TaskList) is its plan, step by step. Each step has an <Code>id</Code>, and a change of status writes that step's <Code>status</Code> at its place in the list, so its row stays and its elapsed time keeps counting. <Code>Sources</Code> (SourceList) lists the sources of an answer, and <Code>CitedText</Code> writes the answer with a numbered citation wherever it names a source by its <Code>id</Code>; bound to the same path, the two agree on the numbers. <Code>Log</Code> (LogView) is long output, such as a build's or a tool's: the agent appends a line at the next index, and trims from the start by replacing the whole frame at once.</>}
            ko={<>이 카탈로그는 에이전트가 하는 일도 보여 줍니다. <Code>Plan</Code>(TaskList로 표시)은 에이전트의 계획을 단계별로 보여 줍니다. 단계마다 <Code>id</Code>가 있고, 상태가 바뀌면 목록에서 해당 단계 위치의 <Code>status</Code>만 다시 씁니다. 그래서 행은 그대로 남고 경과 시간도 이어서 셉니다. <Code>Sources</Code>(SourceList)는 답변의 출처 목록이고, <Code>CitedText</Code>는 답변 문장에서 출처를 <Code>id</Code>로 가리킨 자리마다 번호 붙은 인용을 표시합니다. 두 컴포넌트를 같은 경로에 바인딩하면 번호가 서로 맞습니다. <Code>Log</Code>(LogView)는 빌드나 도구에서 나오는 긴 출력을 보여 줍니다. 에이전트는 다음 인덱스에 줄을 덧붙이고, 앞쪽 줄을 잘라 낼 때는 프레임 전체를 한 번에 바꿉니다.</>} /></p>
          <p><L en={<>Below is an agent's turn on a question it has researched (the data is invented). Press ‘Replay’ to watch the plan and request log stream in, then the answer arrive with citations and a list of sources. A source's link must pass the app's <Code>allowUrl</Code> policy, as an <Code>openUrl</Code> action does, and opens in a new tab. Choose ‘All refused’ and every link becomes text, in an open card too; the app is told once about each source, with the code <Code>refused-url</Code>. ‘Reorder the sources’ renumbers the citations, and a focused link moves with its source. A citation of an ID the sources do not hold is drawn as [?], and reported once with <Code>unknown-ref</Code>.</>}
            ko={<>아래는 에이전트가 질문을 조사한 결과입니다(가상 데이터입니다). ‘다시 재생’을 누르면 계획과 요청 로그가 차례로 들어온 뒤, 인용이 붙은 답변과 출처 목록이 나오는 과정을 볼 수 있습니다. 출처의 링크는 <Code>openUrl</Code> 액션과 마찬가지로 앱의 <Code>allowUrl</Code> 정책을 통과해야 하며, 새 탭에서 열립니다. ‘모두 거부’를 고르면 열려 있는 카드 안의 링크까지 모두 텍스트로 바뀌고, 앱은 출처마다 한 번씩 <Code>refused-url</Code> 코드로 보고를 받습니다. ‘출처 순서 바꾸기’를 누르면 인용 번호가 바뀌고, 포커스가 있는 링크는 해당 출처를 따라 이동합니다. 출처 목록에 없는 ID를 가리키는 인용은 [?]로 표시하고, <Code>unknown-ref</Code> 코드로 한 번 보고합니다.</>} /></p>
          <p><L en={<>A log takes at most 10,000 lines. ‘Send 10,000 log lines’ sends a full frame, and ‘Add a line’ then writes the 10,001st, which is refused: the log keeps its last good frame, and the app is told once. ‘Trim the first half’ drops the oldest lines in one replacement, with <Code>firstLine</Code> raised by as many, so the remaining lines keep their numbers and a reader scrolled up stays on the same line. When the agent's times come from another clock, the app sets <Code>clockOffset</Code> (the agent's clock minus the device's, in milliseconds), and a running step's elapsed time counts from the start time the agent sent.</>}
            ko={<>로그는 최대 10,000줄까지 받습니다. ‘로그 10,000줄 보내기’로 꽉 찬 프레임을 보낸 뒤 ‘한 줄 추가’를 누르면 10,001번째 줄을 쓰게 되는데, 이 줄은 거부됩니다. 로그는 마지막으로 올바르게 받은 프레임을 유지하고, 앱은 한 번 보고를 받습니다. ‘앞쪽 절반 잘라 내기’는 프레임을 한 번에 교체해 오래된 줄을 버리면서 <Code>firstLine</Code>을 버린 줄 수만큼 올립니다. 그래서 남은 줄은 번호가 그대로이고, 위로 스크롤해 읽던 위치도 같은 줄에 머뭅니다. 에이전트가 다른 시계로 시각을 적는다면 앱이 <Code>clockOffset</Code>(에이전트 시계에서 기기 시계를 뺀 값, 밀리초)을 설정합니다. 그러면 실행 중인 단계의 경과 시간을 에이전트가 기록한 시작 시각부터 셉니다.</>} /></p>
        </div>
        <Demo col data-demo="a2ui-agent">
          <AgentDemo />
        </Demo>
      </Section>
      <Section title={t({ en: 'Examples from the A2UI project', ko: 'A2UI 프로젝트의 예제' })} intro={<L
        en={<>This package renders the A2UI project's basic catalog examples for both protocol versions. Where the catalog leaves the appearance unspecified, the examples follow the Satin Glass design language. Press a cropped image at the edge of a card to see it in full. The examples retain the project's original English text. Source: <Link href="https://github.com/a2ui-project/a2ui/tree/a23b19c4f2102695c506adb7d1ded1f5f81a7688/catalogs/basic" external target="_blank" rel="noreferrer">a2ui-project/a2ui</Link>, Apache License 2.0.</>}
        ko={<>이 패키지로 A2UI 프로젝트가 공개한 두 프로토콜 버전의 기본 카탈로그 예제를 렌더링합니다. 카탈로그에서 모양을 정하지 않은 부분은 Satin Glass의 디자인을 따릅니다. 카드 가장자리에서 잘린 이미지를 누르면 전체를 볼 수 있습니다. 문구는 프로젝트의 영어 원문을 그대로 사용했습니다. 출처: <Link href="https://github.com/a2ui-project/a2ui/tree/a23b19c4f2102695c506adb7d1ded1f5f81a7688/catalogs/basic" external target="_blank" rel="noreferrer">a2ui-project/a2ui</Link>, Apache License 2.0.</>} />}>
        <Demo col data-demo="a2ui-gallery">
          <Gallery />
        </Demo>
      </Section>
      <PageSource file="pages/a2ui.tsx" />
    </Page>
  );
}
