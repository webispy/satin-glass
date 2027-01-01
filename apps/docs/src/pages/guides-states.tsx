import { Code, Link } from '@satin-glass/react';
import { GuideTable, Page, Section, Snippet } from '../shared';
import { L, useT, type Pair } from '../i18n';
import { useSite } from '../frame';

/* R-503 (b): [the moment, what to show, what a screen reader is told] */
const MOMENTS: [Pair, Pair, Pair][] = [
  [{ en: 'First load', ko: '첫 로딩' }, { en: 'The shape of what is coming: DataTable with loading and no rows, or Skeleton', ko: '곧 나올 내용의 모양. 행 없이 loading을 지정한 DataTable, 또는 Skeleton' }, { en: 'Nothing yet', ko: '아직 없음' }],
  [{ en: 'Refresh', ko: '새로고침' }, { en: 'The old content, still usable, with one sign of progress: the line of a DataTable with loading, or loading on the Button pressed, as when the table has no rows in view', ko: '기존 내용을 계속 쓸 수 있게 두고, 진행 표시는 하나만. loading을 지정한 DataTable의 진행선, 또는 누른 Button의 loading. 표에 보이는 행이 없을 때도 Button의 loading' }, { en: 'Nothing yet', ko: '아직 없음' }],
  [{ en: 'Empty: nothing yet', ko: '비어 있음: 아직 없음' }, { en: 'EmptyState: what will be here, and the first thing to do', ko: 'EmptyState. 무엇이 표시될 곳인지와 처음 할 일' }, { en: 'That there is nothing', ko: '내용이 없다는 것' }],
  [{ en: 'Empty: nothing matches', ko: '비어 있음: 조건에 맞는 것이 없음' }, { en: 'EmptyState in the table, with a button that clears the filters', ko: '표 안의 EmptyState와 필터를 초기화하는 버튼' }, { en: 'That nothing matches', ko: '맞는 것이 없다는 것' }],
  [{ en: 'First load failed', ko: '첫 로딩 실패' }, { en: 'EmptyState in the place of the content: what failed, and Retry', ko: '내용이 있을 자리에 EmptyState. 무엇이 실패했는지와 다시 시도' }, { en: 'What failed', ko: '무엇이 실패했는지' }],
  [{ en: 'Refresh failed', ko: '새로고침 실패' }, { en: 'The old content, and a Banner above it: what failed, how old the content is, and Retry', ko: '기존 내용과 그 위의 Banner. 무엇이 실패했는지, 언제 불러온 내용인지, 다시 시도' }, { en: 'What failed, and that the old content is still here', ko: '무엇이 실패했는지와 기존 내용이 남아 있다는 것' }],
  [{ en: 'Done', ko: '완료' }, { en: 'The new content in place. A toast only for a result that is out of sight and safe to miss', ko: '제자리에 새 내용. 토스트는 결과가 화면 밖에 있고 놓쳐도 될 때만' }, { en: 'What is there now', ko: '지금 무엇이 있는지' }],
];

const CODE = `{/* outside the part that is loading, and there from the start */}
<VisuallyHidden role="status">{message}</VisuallyHidden>

{/* the button shows the progress only where the table has no rows to show it over */}
<Button loading={loading && rows && found.length === 0} aria-disabled={loading} onClick={refresh}>Refresh</Button>

{failed && rows && (
  <Banner tone="danger" title="Could not refresh" actions={retry}>
    Loaded at {time}.
  </Banner>
)}
{!rows && failed ? <EmptyState title="Could not load the parcels" actions={retry} />
  : rows?.length === 0 ? <EmptyState title="No parcels yet" />
  : <DataTable rows={found} loading={loading && (!rows || found.length > 0)}
      empty={<EmptyState title="No parcels match" actions={clear} />} … />}`;

export function States() {
  const t = useT(), site = useSite();
  return (
    <Page title={t({ en: 'Loading, empty and failed', ko: '로딩, 빈 상태, 실패' })}
      intro={<L en="What to show in the same place from the first load to the result, so that nobody loses what they were reading or wonders whether anything happened."
        ko="첫 로딩부터 결과까지 같은 자리에 무엇을 보여 줄지 정리했습니다. 사용자가 읽던 내용을 잃거나, 요청이 처리됐는지 몰라 헤매지 않게 하기 위한 기준입니다." />}>
      <Section id="moments" title={t({ en: 'What to show', ko: '보여 줄 것' })}>
        <div className="guide">
          <GuideTable label={t({ en: 'What to show at each moment', ko: '상황별로 보여 줄 것' })} code={false}
            head={[t({ en: 'Moment', ko: '상황' }), t({ en: 'Show', ko: '보여 줄 것' }), t({ en: 'Tell a screen reader', ko: '스크린 리더에 알릴 것' })]}
            rows={MOMENTS.map(([m, ...cells]) => [t(m), ...cells.map((c) => t(c))])} />
          <p><L en={<>The gallery's <Link href={site('gallery', '#/states')}>States of a task</Link> page takes a table and a conversation through each of them.</>}
            ko={<>갤러리의 <Link href={site('gallery', '#/states')}>작업의 상태</Link> 페이지에서 표와 대화가 이 상황을 차례로 거치는 모습을 볼 수 있습니다.</>} /></p>
        </div>
      </Section>
      <Section id="app" title={t({ en: 'What your app does', ko: '앱이 할 일' })}>
        <div className="guide">
          <ul>
            <li><L en={<><strong>Announce the result once.</strong> A skeleton is hidden from screen readers and <Code>aria-busy</Code> says nothing by itself. Keep one <Code>role="status"</Code> outside the part that loads. Leave out <Code>live</Code> on a Banner when that status already says the same; a toast announces itself.</>}
              ko={<><strong>결과는 한 번만 알리세요.</strong> 스켈레톤은 스크린 리더에 읽히지 않고, <Code>aria-busy</Code>만으로는 아무것도 안내되지 않습니다. 로딩되는 부분 바깥에 <Code>role="status"</Code>를 하나 두세요. 여기서 이미 알린 내용이라면 Banner에 <Code>live</Code>를 지정하지 마세요. 토스트는 스스로 알립니다.</>} /></li>
            <li><L en={<><strong>Keep the focus.</strong> A Retry or Clear filters button goes away when it is pressed. Move the focus to something that stays, such as the Refresh button or the search field. <Code>loading</Code> on a Button keeps its focus; <Code>disabled</Code> does not.</>}
              ko={<><strong>포커스를 잃지 않게 하세요.</strong> 다시 시도나 필터 초기화 버튼은 누르면 사라집니다. 새로고침 버튼이나 검색 필드처럼 계속 남아 있는 곳으로 포커스를 옮기세요. Button은 <Code>loading</Code>이면 포커스를 유지하지만 <Code>disabled</Code>면 잃습니다.</>} /></li>
            <li><L en={<><strong>Hold the space.</strong> A loading table with no rows draws six, which is rarely how many arrive, and a notice above the content pushes down what is under it. Give the region a fixed height and let the notice take its room from the content area, which scrolls.</>}
              ko={<><strong>자리를 유지하세요.</strong> 행 없이 로딩 중인 표는 여섯 행을 그리는데, 실제 행 수와는 대개 다릅니다. 내용 위에 나타나는 알림도 아래에 있는 요소를 밀어냅니다. 전체 높이를 고정하고, 알림이 차지한 만큼 내용 영역이 줄어들어 스크롤되게 하세요.</>} /></li>
            <li><L en={<><strong>Send one request at a time.</strong> While a request is out, give Refresh and Retry <Code>aria-disabled</Code> and ignore a press.</>}
              ko={<><strong>요청은 한 번에 하나만 보내세요.</strong> 응답을 기다리는 동안에는 새로고침과 다시 시도에 <Code>aria-disabled</Code>를 지정하고, 눌러도 동작하지 않게 하세요.</>} /></li>
          </ul>
          <Snippet>{CODE}</Snippet>
        </div>
      </Section>
      <Section id="conversation" title={t({ en: 'In a conversation', ko: '대화에서' })}>
        <div className="guide">
          <p><L en="Three things load or fail separately in a conversation, each in its own place." ko="대화에서는 세 가지가 따로 로딩되거나 실패하며, 표시하는 자리도 각각 다릅니다." /></p>
          <ul>
            <li><L en={<><strong>The conversation itself</strong> is your app's, by the same rules. Checking for messages adds to it: keep what was sent or loaded in the meantime.</>} ko={<><strong>대화 자체</strong>는 위의 기준대로 앱이 처리합니다. 새 메시지를 확인할 때는 기존 대화에 더하고, 그사이 보내거나 불러온 메시지를 지우지 마세요.</>} /></li>
            <li><L en={<><strong>Earlier messages</strong> are the <Code>MessageList</Code>'s: return a promise from <Code>onLoadOlder</Code>, and the button above the messages shows the loading, and loads again when pressed after a failure. The list shows the failure under the button and announces it.</>}
              ko={<><strong>이전 메시지</strong>는 <Code>MessageList</Code>가 처리합니다. <Code>onLoadOlder</Code>에서 프로미스를 반환하면 메시지 위의 버튼에 로딩이 표시되고, 실패한 뒤에 누르면 다시 불러옵니다. 실패는 목록이 버튼 아래에 표시하고 스크린 리더에도 알립니다.</>} /></li>
            <li><L en={<><strong>A message being sent</strong> has its own <Code>status</Code>: <Code>sending</Code>, or <Code>failed</Code> with a Retry button when <Code>onRetry</Code> is given. Once sent, it shows no status. Keep the failed message in the list, with its text, and announce the failure from your own <Code>role="status"</Code>: the message does not.</>}
              ko={<><strong>보내는 메시지</strong>에는 <Code>status</Code>가 있습니다. 보내는 동안에는 <Code>sending</Code>, 실패하면 <Code>failed</Code>를 지정하세요. <Code>onRetry</Code>를 함께 지정하면 다시 시도 버튼이 나옵니다. 전송이 끝나면 상태를 표시하지 않습니다. 실패한 메시지는 내용과 함께 목록에 남겨 두세요. 메시지가 실패를 스스로 알리지는 않으므로 앱의 <Code>role="status"</Code>로 알리세요.</>} /></li>
          </ul>
        </div>
      </Section>
    </Page>
  );
}
