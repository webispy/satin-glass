/* Status and feedback inside the page: tags, banners, empty states, tooltips, and the states of an answer that is
   still being written. (Toasts and dialogs, which float above the page, are on the overlays page.) */
import { useEffect, useRef, useState } from 'react';
import { Banner, Button, Code, CodeBlock, EmptyState, IconButton, Message, Stack, StreamingCaret, StreamStatus, Tag, Text, Thinking, Tooltip, type StreamState } from '@satin-glass/react';
import { Bold, Check, Clock, Inbox, Italic, Link2, PackageSearch, Truck, Underline, WifiOff } from 'lucide-react';
import { Demo, Page, Section, Usage } from '../shared';
import { PixelFolder, PixelHeart, PixelKey, PixelLockBadge } from '../pixel-icons';
import { L, useT } from '../i18n';
import BannerExample from '../examples/feedback-banner';
import bannerSrc from '../examples/feedback-banner?raw';
import EmptyStateExample from '../examples/feedback-empty-state';
import emptyStateSrc from '../examples/feedback-empty-state?raw';
import StreamExample from '../examples/feedback-stream';
import streamSrc from '../examples/feedback-stream?raw';

function useTones() {
  const t = useT();
  return [
    ['neutral', t({ en: 'Archived', ko: '보관됨' })], ['accent', t({ en: 'New order', ko: '새 주문' })], ['info', t({ en: 'Shipping', ko: '배송 중' })],
    ['success', t({ en: 'Delivered', ko: '배송 완료' })], ['warning', t({ en: 'Low stock', ko: '재고 부족' })], ['danger', t({ en: 'Payment failed', ko: '결제 실패' })],
  ] as const;
}

/* a stand-in for a model: it thinks for three seconds, then writes the answer a word at a time; Stop ends it. Each
   word written is read from the answer in the page's language at that moment, so switching the language mid-way
   finishes the answer in the new one */
function StreamDemo() {
  const t = useT();
  const answer = t({
    en: 'For a team of five, the Team plan costs less than five Personal plans: £45 a month against £55. It is also the only plan with shared folders and an admin console.',
    ko: '다섯 명이 쓴다면 팀 요금제가 개인 요금제 다섯 개보다 저렴합니다. 한 달에 4만 5천 원으로 5만 5천 원보다 덜 들고, 공유 폴더와 관리자 콘솔도 팀 요금제에만 있습니다.',
  });
  const latest = useRef(answer);
  latest.current = answer;
  const [state, setState] = useState<StreamState>('idle');
  const [answerId, setAnswerId] = useState(0);
  const [thinking, setThinking] = useState<{ startedAt: number; endedAt?: number } | null>(null);
  const [shown, setShown] = useState('');
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const ask = () => {
    clearTimeout(timer.current);
    setAnswerId((n) => n + 1); setState('streaming'); setShown('');
    const startedAt = Date.now();
    setThinking({ startedAt });
    timer.current = setTimeout(() => {
      setThinking({ startedAt, endedAt: Date.now() });
      const write = (i: number) => {
        const words = latest.current.match(/\S+\s*/g)!;
        setShown(words.slice(0, i).join(''));
        if (i < words.length) timer.current = setTimeout(() => write(i + 1), 90);
        else setState('done');
      };
      write(0);
    }, 3000);
  };
  const stop = () => {
    clearTimeout(timer.current);
    setThinking((x) => (x && !x.endedAt ? { ...x, endedAt: Date.now() } : x));
    setState('stopped');
  };
  return (
    <Demo col data-demo="stream">
      <StreamStatus state={state} answerId={answerId} />
      <Stack direction="row" gap={2} wrap>
        <Button size="sm" data-case="ask" onClick={ask}>{answerId ? t({ en: 'Ask again', ko: '다시 질문하기' }) : t({ en: 'Ask', ko: '질문하기' })}</Button>
        <Button size="sm" variant="neutral" data-case="stop" onClick={stop} disabled={state !== 'streaming'}>{t({ en: 'Stop', ko: '중지' })}</Button>
      </Stack>
      <Text variant="subhead" tone="secondary">{t({ en: 'Which plan suits a team of five?', ko: '다섯 명이 쓰기에 맞는 요금제는 무엇인가요?' })}</Text>
      {thinking && (
        <Thinking key={answerId} active={!thinking.endedAt} startedAt={thinking.startedAt} endedAt={thinking.endedAt}>
          <Text variant="subhead" tone="secondary">{t({ en: 'Five Personal plans cost £55 a month and the Team plan £45. Only the Team plan has shared folders and an admin console.', ko: '개인 요금제 다섯 개는 한 달에 5만 5천 원, 팀 요금제는 4만 5천 원입니다. 공유 폴더와 관리자 콘솔은 팀 요금제에만 있습니다.' })}</Text>
        </Thinking>
      )}
      {thinking?.endedAt !== undefined && (
        <Text data-answer="" style={{ minHeight: '1lh' }}>{shown}{state === 'streaming' && <StreamingCaret />}</Text>
      )}
      {state === 'stopped' && <Text variant="footnote" tone="tertiary">{t({ en: 'Stopped.', ko: '중지했습니다.' })}</Text>}
    </Demo>
  );
}

/* a turn's status line (#193): an agent's current step and how long the turn has run, nothing to open (the details
   would be in a side panel). The running turn goes through its steps every four seconds, its clock from when the
   page opened; the finished one says how long it worked */
function StatusLineDemo({ startedAt }: { startedAt: number }) {
  const t = useT();
  const steps = [
    t({ en: 'Waiting for the model', ko: '모델 응답을 기다리는 중' }),
    t({ en: 'Running write_file', ko: 'write_file 실행 중' }),
    t({ en: 'Writing the answer', ko: '답변을 작성하는 중' }),
  ];
  const [step, setStep] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setStep((n) => (n + 1) % 3), 4000);
    return () => clearInterval(id);
  }, []);
  const author = t({ en: 'Assistant', ko: '어시스턴트' });
  return (
    <Demo col data-demo="thinking-plain">
      <Message speaker="assistant" author={author} data-case="running">
        <Thinking plain active startedAt={startedAt} labels={{ thinking: steps[step] }} />
      </Message>
      <Message speaker="assistant" author={author} data-case="done">
        <Thinking plain startedAt={0} endedAt={42_000} labels={{ thoughtFor: (d) => t({ en: `Worked for ${d}`, ko: `${d} 동안 작업함` }) }} />
        <Text>{t({ en: 'Saved the comparison of the two plans to plans/team.md.', ko: '두 요금제를 비교한 내용을 plans/team.md에 저장했습니다.' })}</Text>
      </Message>
    </Demo>
  );
}

export function FeedbackPage() {
  const t = useT(), TONES = useTones();
  const [shown, setShown] = useState(true);
  const [count, setCount] = useState(0);
  /* the thinking demo's clock counts from when the page opened */
  const [mountedAt] = useState(() => Date.now());
  return (
    <Page title={t({ en: 'Status and feedback', ko: '상태와 피드백' })} intro={<L
      en="Elements that report status within the page: tags, banners, empty states, tooltips, and streaming components for an answer still being written. Toasts are on the Overlays page."
      ko="페이지 안에서 상태를 알려 주는 태그, 배너, 빈 상태, 툴팁, 아직 작성 중인 답변을 위한 스트리밍 컴포넌트입니다. 토스트는 오버레이 페이지에 있습니다." />}>
      <Section id="tag" refs={['Tag']} title={t({ en: 'Tag', ko: '태그' })} intro={<L
        en="A short status on a table cell or a card. A tag says something, and may link to its subject; a chip does something (an action or a choice). Colour only reinforces the meaning, so the words alone must convey the status. The icon is 12 px; the CSS variable --sg-tag-icon-size, set on the tag or any element around it, changes that. Up to 16 px is advised, which leaves 3 px above and below the icon in the 22 px tag."
        ko="표의 셀이나 카드에 붙는 짧은 상태입니다. 태그는 무언가를 알려 주고, 가리키는 대상으로 가는 링크가 될 수 있습니다. 동작을 하거나 무언가를 고르는 요소에는 칩을 씁니다. 색은 의미를 거들 뿐이므로 글자만으로도 상태를 알 수 있어야 합니다. 아이콘은 12px이고, 태그나 그 바깥 요소에 CSS 변수 --sg-tag-icon-size를 주면 크기가 바뀝니다. 22px 높이의 태그에서 아이콘 위아래에 3px씩 여백이 남도록 16px 이하를 권장합니다." />}>
        <Demo col data-demo="tags">
          <Stack direction="row" gap={2} wrap>{TONES.map(([tone, l]) => <Tag key={tone} tone={tone}>{l}</Tag>)}</Stack>
          <Stack direction="row" gap={2} wrap>{TONES.map(([tone, l]) => <Tag key={tone} tone={tone} variant="outline">{l}</Tag>)}</Stack>
          <Stack direction="row" gap={2} wrap>
            <Tag tone="info" icon={<Truck />}>{t({ en: 'Arrives tomorrow', ko: '내일 도착' })}</Tag><Tag tone="success" icon={<Check />}>{t({ en: 'Inspected', ko: '검수 완료' })}</Tag><Tag icon={<Clock />}>{t({ en: 'Pre-order', ko: '예약 판매' })}</Tag>
          </Stack>
        </Demo>
        <Demo col data-demo="tags-link">
          <Text variant="subhead" tone="secondary">{t({ en: 'With href (or a router’s link in the component option), a tag links to its subject, such as the project a conversation belongs to in a chat header. Its accessible name is the whole label. The target is at least 24 × 24 px, while the tag is still drawn 22 px high. target="_blank" adds an arrow and tells screen readers that it opens in a new tab or window, as a link does.', ko: 'href를 주면(라우터의 링크는 component 옵션으로) 태그가 가리키는 대상으로 가는 링크가 됩니다. 채팅 헤더에서 대화가 속한 프로젝트로 가는 태그가 그 예입니다. 접근성 이름은 라벨 전체입니다. 누르는 영역은 24 × 24px 이상이고, 태그는 그대로 22px 높이로 그립니다. target="_blank"를 주면 링크처럼 화살표가 붙고, 새 탭이나 창에서 열린다는 것을 스크린 리더에 알립니다.' })}</Text>
          <Stack direction="row" gap={2} align="center" wrap data-demo-part="header">
            <Text variant="headline" as="h3">{t({ en: 'Retry the failed export', ko: '실패한 내보내기 다시 하기' })}</Text>
            <Tag href="#tag" tone="accent">{t({ en: 'Billing', ko: '결제' })}</Tag>
          </Stack>
          <Stack direction="row" gap={2} wrap>
            <Tag href="#tag">{t({ en: 'Order 1042', ko: '주문 1042' })}</Tag>
            <Tag href="#tag" tone="info" icon={<Truck />}>{t({ en: 'Arrives tomorrow', ko: '내일 도착' })}</Tag>
            <Tag href="#tag" tone="success">{t({ en: 'Inspected', ko: '검수 완료' })}</Tag>
            <Tag href="#tag" tone="warning" variant="outline">{t({ en: 'Low stock', ko: '재고 부족' })}</Tag>
            <Tag href="https://example.com" target="_blank" tone="neutral" variant="outline">{t({ en: 'Carrier site', ko: '택배사 사이트' })}</Tag>
          </Stack>
        </Demo>
        <Demo col data-demo="tags-icon-size">
          <Text variant="subhead" tone="secondary">{t({ en: 'Pixel icons drawn on a 16 px grid, with --sg-tag-icon-size: 16px on the row so they stay sharp; the last one is composed of two SVGs, which keep their own sizes', ko: '16px 격자에 그린 픽셀 아이콘으로, 이 줄에 --sg-tag-icon-size: 16px을 주어 선명하게 보입니다. 마지막 아이콘은 SVG 두 개를 겹친 것으로, 각자 크기를 유지합니다.' })}</Text>
          <Stack direction="row" gap={2} wrap style={{ ['--sg-tag-icon-size' as string]: '16px' }}>
            <Tag tone="danger" icon={<PixelHeart />}>{t({ en: 'Favourite', ko: '즐겨찾기' })}</Tag>
            <Tag tone="warning" icon={<PixelKey />}>{t({ en: 'Key found', ko: '열쇠 획득' })}</Tag>
            <Tag icon={<span className="pixel-stack" aria-hidden="true"><PixelFolder /><PixelLockBadge /></span>}>{t({ en: 'Private', ko: '비공개' })}</Tag>
          </Stack>
        </Demo>
      </Section>

      <Section id="banner" refs={['Banner']} title={t({ en: 'Banner', ko: '배너' })} intro={<L
        en="A notice for a whole page or area, taking its own place in the page. Give a banner that appears later the live option, so that screen readers announce it."
        ko="페이지나 영역 전체에 해당하는 알림으로, 페이지 안에 자기 자리를 차지합니다. 나중에 나타나는 배너에는 live 옵션을 주어 스크린 리더에 알립니다." />}>
        <Demo col data-demo="banners">
          {shown && <Banner tone="info" title={t({ en: 'November maintenance', ko: '11월 정기 점검' })} onDismiss={() => setShown(false)} dismissLabel={t({ en: 'Dismiss notice', ko: '알림 닫기' })}>{t({ en: 'Order management will be unavailable for 30 minutes from 2 a.m. on 21 November.', ko: '11월 21일 새벽 2시부터 30분 동안 주문 관리를 잠시 쓸 수 없어요.' })}</Banner>}
          <Banner tone="success" title={t({ en: 'Settlement complete', ko: '정산이 끝났어요' })}>{t({ en: 'The October payout of ₩32,840,000 has been paid into your registered account.', ko: '10월 정산금 3,284만 원이 등록한 계좌로 입금됐어요.' })}</Banner>
          <Banner tone="warning" title={t({ en: '3 products will run out of stock within 7 days', ko: '재고가 7일 안에 바닥나는 상품이 3개 있어요' })} actions={<Button size="sm" variant="tinted">{t({ en: 'View products', ko: '상품 보기' })}</Button>} />
          <Banner tone="danger" title={t({ en: 'Lost connection to the payment provider', ko: '결제 대행사와 연결이 끊겼어요' })} live actions={<Button size="sm">{t({ en: 'Reconnect', ko: '다시 연결' })}</Button>}>{t({ en: 'Payments for new orders are not being approved.', ko: '새 주문의 결제가 승인되지 않아요.' })}</Banner>
          <Banner tone="neutral" icon={<WifiOff />}>{t({ en: 'You’re offline. Changes will be saved once you reconnect.', ko: '오프라인이에요. 연결되면 바뀐 내용을 저장할게요.' })}</Banner>
          {/* below the banners, there all along: a dismissed banner closes its gap and nothing takes its place */}
          <Button size="sm" variant="neutral" disabled={shown} onClick={() => setShown(true)} style={{ alignSelf: 'flex-start' }}>{t({ en: 'Show the banner again', ko: '배너 다시 보기' })}</Button>
        </Demo>
        <Usage example={BannerExample} code={bannerSrc} />
      </Section>

      <Section id="empty-state" refs={['EmptyState']} title={t({ en: 'Empty state', ko: '빈 상태' })} intro={<L
        en='When an area meant for content is empty, an empty state says what is missing and what to do next. When it stands for a page or a section of its own, give its title a heading level (level). Inside a table, or a card that already has a title, use the small size (size="sm") and no level.'
        ko="내용이 있어야 할 자리가 비었을 때, 무엇이 비었고 무엇을 하면 되는지 알려 줍니다. 페이지나 섹션 전체를 차지할 때는 제목에 헤딩 레벨(level)을 줍니다. 표 안이나 이미 제목이 있는 카드 안에서는 size=&quot;sm&quot;으로 작게 쓰고 level은 주지 않습니다." />}>
        <div className="grid grid--2">
          <Demo center data-demo="empty">
            <EmptyState icon={<Inbox />} level={3} title={t({ en: 'No orders yet', ko: '아직 주문이 없어요' })} description={t({ en: 'Once you publish products, new orders will collect here.', ko: '상품을 공개하면 들어온 주문이 여기에 쌓여요.' })} actions={<><Button size="sm">{t({ en: 'Publish products', ko: '상품 공개하기' })}</Button><Button size="sm" variant="neutral">{t({ en: 'Help', ko: '도움말' })}</Button></>} />
          </Demo>
          <Demo center data-demo="empty-sm">
            <EmptyState size="sm" icon={<PackageSearch />} title={t({ en: 'No products match ‘linen shirt’', ko: '‘리넨 셔츠’와 맞는 상품이 없어요' })} description={t({ en: 'Check the spelling or try another name.', ko: '철자를 확인하거나 다른 이름으로 찾아보세요.' })} actions={<Button size="sm" variant="plain">{t({ en: 'Clear search', ko: '검색어 지우기' })}</Button>} />
          </Demo>
        </div>
        <Usage example={EmptyStateExample} code={emptyStateSrc} />
      </Section>

      <Section id="tooltip" refs={['Tooltip']} title={t({ en: 'Tooltip', ko: '툴팁' })} intro={<L
        en="Use a tooltip for controls that need a short explanation, such as icon-only buttons. Touch devices do not show tooltips, so never put anything essential in one."
        ko="아이콘만 있는 버튼처럼 짧은 설명이 필요한 컨트롤에 씁니다. 터치 기기에서는 뜨지 않으므로 꼭 필요한 정보는 담지 않습니다." />}>
        <Demo data-demo="tooltips">
          <div className="tool-row" role="toolbar" aria-label={t({ en: 'Text style', ko: '글자 모양' })}>
            <Tooltip content={t({ en: 'Bold (⌘B)', ko: '굵게 (⌘B)' })}><IconButton data-case="bold" icon={<Bold />} label={t({ en: 'Bold', ko: '굵게' })} onClick={() => setCount((c) => c + 1)} /></Tooltip>
            <Tooltip content={t({ en: 'Italic (⌘I)', ko: '기울임 (⌘I)' })}><IconButton data-case="italic" icon={<Italic />} label={t({ en: 'Italic', ko: '기울임' })} /></Tooltip>
            <Tooltip content={t({ en: 'Underline (⌘U)', ko: '밑줄 (⌘U)' })}><IconButton icon={<Underline />} label={t({ en: 'Underline', ko: '밑줄' })} /></Tooltip>
            <Tooltip content={t({ en: 'Insert link (⌘K)', ko: '링크 넣기 (⌘K)' })} placement="bottom"><IconButton icon={<Link2 />} label={t({ en: 'Link', ko: '링크' })} /></Tooltip>
          </div>
          <Text variant="subhead" tone="secondary" as="span"><L
            en={<><Tooltip content="Order value minus discounts and refunds."><button type="button" className="term">Net sales</button></Tooltip> rose 4.2% from last week.</>}
            ko={<><Tooltip content="주문 금액에서 할인과 환불을 뺀 금액이에요."><button type="button" className="term">순매출</button></Tooltip>은 지난주보다 4.2% 늘었어요.</>} />
          </Text>
          {count > 0 && <Text variant="footnote" tone="tertiary" as="span">{t({ en: `Bold pressed ${count} ${count === 1 ? 'time' : 'times'}`, ko: `굵게 ${count}번` })}</Text>}
        </Demo>
      </Section>

      <Section id="streaming-and-thinking" refs={['Thinking', 'StreamingCaret', 'StreamStatus']} title={t({ en: 'Streaming and thinking', ko: '스트리밍과 생각 영역' })} intro={<L
        en={<>For an answer that arrives a piece at a time, such as a language model's. Thinking folds the model's reasoning under a header that shows a clock while it thinks, then how long it took or a summary. Without details, it is a status line that cannot be opened — a row like the others, or with <Code>plain</Code> a line in the run of the text for a whole turn: the current step in <Code>labels.thinking</Code> and its clock, with the details elsewhere. Thinking is not a live region; its clock is a timer that is not announced. The streaming caret marks the end of what has arrived: with a Markdown renderer such as react-markdown, a small rehype plugin adds a marker element in the places the caret example below shows, rendered as <Code>StreamingCaret</Code> through <Code>components</Code>. Keep one StreamStatus for the whole conversation: it tells screen readers when an answer starts and how it ends.</>}
        ko={<>언어 모델처럼 조금씩 도착하는 답변에 씁니다. 생각 영역(Thinking)은 모델의 추론을 머리글 아래에 접어 두고, 머리글에는 생각하는 동안 경과 시간을, 끝나면 걸린 시간이나 요약을 보여 줍니다. 펼칠 내용이 없으면 열 수 없는 상태 줄이 되는데, 기본은 다른 생각 영역과 같은 행 모양이고, <Code>plain</Code>을 주면 턴 전체의 상태를 글 흐름 속 한 줄로 보여 줍니다. 지금 하는 단계는 <Code>labels.thinking</Code>에 넣고 경과 시간이 그 뒤에 붙으며, 세부 내용은 다른 곳에 둡니다. 생각 영역은 어느 모양이든 라이브 영역이 아니고, 경과 시간은 알림을 내지 않는 타이머입니다. 스트리밍 캐럿(StreamingCaret)은 지금까지 도착한 내용의 끝을 표시합니다. react-markdown 같은 마크다운 렌더러에서는 작은 rehype 플러그인으로 아래 캐럿 예시의 자리에 마커 요소를 넣고, <Code>components</Code>에서 그 요소를 <Code>StreamingCaret</Code>으로 렌더링합니다. 상태 알림(StreamStatus)은 대화 전체에 하나만 두고, 답변이 시작되고 끝나는 것을 스크린 리더에 알립니다.</>} />}>
        <StreamDemo />
        <Demo col data-demo="thinking">
          <Thinking active startedAt={mountedAt}>
            <Text variant="subhead" tone="secondary">{t({ en: 'Reading the two plans and their prices.', ko: '두 요금제와 가격을 살펴보는 중입니다.' })}</Text>
          </Thinking>
          <Thinking startedAt={0} endedAt={65_000}>
            <Text variant="subhead" tone="secondary">{t({ en: 'The Team plan is £45 a month for up to ten people; five Personal plans come to £55.', ko: '팀 요금제는 열 명까지 한 달에 4만 5천 원이고, 개인 요금제 다섯 개는 5만 5천 원입니다.' })}</Text>
          </Thinking>
          <Thinking summary={t({ en: 'Compared the Team and Personal plans', ko: '팀 요금제와 개인 요금제를 비교함' })}>
            <Text variant="subhead" tone="secondary">{t({ en: 'Shared folders are only in the Team plan.', ko: '공유 폴더는 팀 요금제에만 있습니다.' })}</Text>
          </Thinking>
          <Thinking startedAt={0} endedAt={4_000} />
        </Demo>
        <StatusLineDemo startedAt={mountedAt} />
        <Demo col data-demo="stream-caret" caption={t({ en: 'Where the caret goes: alone on a line while nothing has arrived, at the end of a paragraph or list item, and on its own line after a block.', ko: '캐럿을 놓는 자리: 아직 아무것도 도착하지 않았을 때는 빈 줄에, 문단과 목록 항목은 끝에, 블록 다음에는 그 아래 줄에 둡니다.' })}>
          <Text data-case="empty" style={{ minHeight: '1lh' }}><StreamingCaret /></Text>
          <Text data-case="paragraph">{t({ en: 'The Team plan costs less for five people', ko: '다섯 명이라면 팀 요금제가 더 저렴합니다' })}<StreamingCaret /></Text>
          <ul data-case="list" style={{ margin: 0, paddingInlineStart: 22 }}>
            <li>{t({ en: 'Shared folders', ko: '공유 폴더' })}</li>
            <li>{t({ en: 'An admin console', ko: '관리자 콘솔' })}<StreamingCaret /></li>
          </ul>
          <div data-case="block">
            <CodeBlock code="npm i @satin-glass/react" />
            <Text style={{ minHeight: '1lh' }}><StreamingCaret /></Text>
          </div>
        </Demo>
        <Usage example={StreamExample} code={streamSrc} />
      </Section>
    </Page>
  );
}
