/* The words components write themselves (visible text, accessible names, announcements), in English and Korean.
   Formats (dates, numbers, sorting) follow any locale through Intl; words exist only in these two, picked by the
   locale's language subtag: 'ko' gets Korean, anything else English. A component's `labels` / label props win over
   these. Internal: not exported from the package. */
import { useLocale } from './foundation';

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
/* 을 after a final consonant, 를 after a vowel ("체크인을", "날짜를"); 을 for anything that is not Hangul */
const objectParticle = (w: string) => { const c = w.trim().charCodeAt(w.trim().length - 1) - 0xac00; return c >= 0 && c < 11172 && c % 28 === 0 ? '를' : '을'; };

const en = {
  clear: 'Clear', close: 'Close', cancel: 'Cancel', back: 'Back', dismiss: 'Dismiss', loading: 'Loading',
  previous: 'Previous', next: 'Next', search: 'Search', tabs: 'Tabs', progress: 'Progress', resize: 'Resize',
  remove: (name?: string) => (name ? `Remove ${name}` : 'Remove'),
  value: 'Value', decrease: (label: string) => `Decrease ${label}`, increase: (label: string) => `Increase ${label}`,
  page: 'Page', pageOf: (label: string, n: number, count: number) => `${label} ${n} of ${count}`,
  people: (n: number) => plural(n, 'person', 'people'), more: (n: number) => `${n} more`,
  breadcrumb: 'Breadcrumb', hiddenLevels: 'Show hidden levels',
  /** a link with target="_blank": the browser decides whether it is a tab or a window */
  opensInNewTab: 'opens in a new tab or window',
  /** a NumberField whose text is not a number, under the field and announced */
  numberInvalid: 'Enter a number',
  /** announced when a NumberField moves a typed number into its range as it is committed (leaving it, Enter, a form submit) */
  numberClamped: (value: string, bound: 'min' | 'max') => `Changed to ${value}, the ${bound === 'max' ? 'highest' : 'lowest'} allowed`,
  selectPlaceholder: 'Select…',
  /** a required choice field (Select, Combobox, ChipGroup) left empty when its form is submitted: under it and as the
      form's message */
  chooseRequired: 'Choose an option',
  /** read as the description of a required field whose role cannot say so (a date or time field's button) */
  required: 'Required',
  combobox: { empty: 'No results', loading: 'Loading…', toggle: 'Show suggestions', count: (n: number) => `${n} selected` },
  filters: { clear: 'Clear', applied: (n: number) => `${n} applied` },
  mediaViewer: 'Media viewer',
  notifications: 'Notifications',
  pagination: { nav: 'Pagination', previous: 'Previous page', next: 'Next page', page: (n: number) => `Page ${n}` },
  stat: { up: 'Up', down: 'Down', flat: 'No change' },
  unavailable: 'Unavailable',
  table: {
    selectAll: 'Select all rows', selectRow: 'Select row', empty: 'No data', sortedAsc: 'sorted ascending', sortedDesc: 'sorted descending',
    /** announced after the column's name when its sort is turned off */
    sortCleared: 'no longer sorted',
    columns: 'Columns', showAll: 'Show all',
    /** what a ColumnChooser button's count means, read after its name */
    columnsShown: (shown: number, total: number) => `${shown} of ${total} shown`,
    /** said after a copy from a copyable DataTable */
    copied: (count: number) => (count === 1 ? '1 row copied' : `${count} rows copied`),
  },
  timeline: { done: 'Completed', current: 'Current', upcoming: 'Upcoming' },
  /** copy buttons (KeyValueList): the button's name, what is said after a copy, and the field that holds the text
      when the browser refuses to copy it */
  copy: { action: (label: string) => `Copy ${label}`, done: 'Copied', failed: 'Could not copy. Copy it from the field under the value.', field: (label: string) => `${label}, to copy` },
  keyValue: { empty: 'None', showAll: 'Show in full' },
  /** CodeBlock: its copy button, its wrap toggle, the code area's name when the block has no label, and what is said
      after a refused copy (the code is there to select) */
  codeBlock: { copy: 'Copy code', wrap: 'Wrap lines', code: 'Code', failed: 'Could not copy. You can select the code and copy it yourself.' },
  /** LogView: its title and name, its buttons' names, what is said after a copy and after a refused one, the refused
      copy's field's name, the active match and none, the jump button and the lines since, the button that shows every line */
  logView: {
    log: 'Log', copy: 'Copy log', copied: 'Copied', copyFailed: 'Could not copy. Select the text below to copy it.', field: 'Log text to copy',
    wrap: 'Wrap lines', search: 'Search log', closeSearch: 'Close search', previous: 'Previous match', next: 'Next match',
    matches: (_n: number, _count: number, _line: number, f: { n: string; count: string; line: string }) => `${f.n} of ${f.count}, line ${f.line}`,
    noMatches: 'No matches', jumpToEnd: 'Jump to end',
    newLines: (n: number, num: string) => `${num} new ${new Intl.PluralRules('en').select(n) === 'one' ? 'line' : 'lines'}`,
    showAll: 'Show all lines',
  },
  /** Message: who spoke (for a message with no author), the delivery line, its Retry button, the actions group, and the
      copy button's words */
  message: {
    you: 'You', assistant: 'Assistant', system: 'System', sending: 'Sending', notSent: 'Not sent', retry: 'Retry', actions: 'Message actions',
    copy: 'Copy message', copyFailed: 'Could not copy. Select the text below to copy it.', copyField: 'Message text to copy',
  },
  /** VariantPager: its buttons' names and the position as said */
  variant: { previous: 'Previous version', next: 'Next version', position: (n: number, count: number) => `Version ${n} of ${count}` },
  /** AttachmentCard: its buttons' names, its second line while queued (before the size), while uploading and after a
      failure, the progress bar's name, what is said when an upload ends, and the type words on its second line */
  attachment: {
    remove: (name: string) => `Remove ${name}`, cancel: (name: string) => `Cancel upload of ${name}`, retry: (name: string) => `Retry upload of ${name}`,
    queued: 'Uploads when sent',
    uploading: 'Uploading', uploadingPercent: (percent: string) => `Uploading ${percent}`, progressName: (name: string) => `Uploading ${name}`,
    failed: 'Upload failed', announceDone: (name: string) => `Uploaded ${name}`, announceFailed: (name: string) => `Upload failed for ${name}`,
    types: { file: 'File', image: 'Image', video: 'Video', audio: 'Audio', pdf: 'PDF', text: 'Text', archive: 'Archive', spreadsheet: 'Spreadsheet' },
  },
  /** StreamStatus: what is said when an answer starts being written, is ready, is stopped and cannot be finished */
  stream: { answering: 'Answering…', done: 'Answer ready', stopped: 'Answer stopped', error: 'Could not finish the answer' },
  /** Thinking: the header while thinking, around how long it took ("12 seconds", "1 minute 5 seconds"), and when
      there is no duration to give */
  thinking: { active: 'Thinking…', thoughtFor: (duration: string) => `Thought for ${duration}`, complete: 'Thinking complete' },
  /** the agent components (#19–#21): a state in words (read in a row's description), and a tool call's details */
  agent: {
    status: { pending: 'Not started', running: 'Running', waiting: 'Waiting for you', done: 'Done', failed: 'Failed', skipped: 'Not run', stopped: 'Stopped', unknown: 'State unknown' },
    input: 'Arguments', output: 'Result',
    /** a group of repeated calls, read in the description after the state (the name keeps the ×2 it shows) */
    calls: (n: number) => plural(n, 'call', 'calls'),
    /** how many calls of a group failed (`failedCount`), shown after ×n and read after the number of calls */
    failed: (n: number) => `${n} failed`,
    /** TaskItem: how a step changed since the list's version before (#412), and the words before its status in that
        version ("Previous: Running", a space between) */
    change: { added: 'Added', removed: 'Removed', edited: 'Edited' },
    previous: 'Previous:',
    /** ApprovalRequest: what a screen reader hears before the card's title, its buttons ("always" with what the grant
        covers, as the app words it), and the record each decision leaves */
    approval: {
      needed: 'Approval needed', once: 'Allow once', always: (scope: string) => `Always allow ${scope}`, deny: 'Deny',
      decided: { once: 'Allowed once', always: 'Always allowed', deny: 'Denied' },
      /** an "always" record when the card knows what it covers */
      decidedAlways: (scope: string) => `Always allowed: ${scope}`,
    },
    /** QuestionRequest: what a screen reader hears before the question, the answer field's label, Skip, and the record
        of a skipped question (Send is the composer's) */
    question: { needed: 'Answer needed', answer: 'Your answer', skip: 'Skip', skipped: 'Skipped' },
  },
  /** Composer: the field's name, its one button's names (send, stop the answer, a send being handed off, an answer
      that cannot be stopped, an answer being stopped), the Attach button, the shortcut read with the field (one per
      send key), what an empty draft's button says, the row's group name, the attachment tray's name (when it
      scrolls), and the attachment limit: its name, its visible file count (`used` and `max` in the locale's digits;
      the plural is English's, by `max`), what a screen reader hears for a byte size (`used`, `max` written as sizes)
      and a file count, and the words for reaching and passing it */
  composer: {
    field: 'Message', send: 'Send', stop: 'Stop answering', sending: 'Sending', answering: 'Answering', stopping: 'Stopping', attach: 'Attach files',
    hintEnter: 'Enter to send. Shift+Enter for a new line.', hintMod: 'Ctrl+Enter or Command+Enter to send. Enter for a new line.',
    empty: 'Enter a message to send.', group: 'Message options', attachments: 'Attachments',
    limit: 'Attachment limit',
    limitFiles: (used: string, max: string, n: number) => `${used} / ${max} ${new Intl.PluralRules('en').select(n) === 'one' ? 'file' : 'files'}`,
    limitOf: (used: string, max: string) => `${used} of ${max}`,
    limitFilesOf: (used: string, max: string, n: number) => `${used} of ${max} ${new Intl.PluralRules('en').select(n) === 'one' ? 'file' : 'files'}`,
    limitReached: 'limit reached', limitOver: 'over the limit',
    limitOverShort: 'Over the limit', limitOverNotice: 'Over the attachment limit',
  },
  /** MessageList: the scroller's name, the jump button and its count (`num` is the count in the locale's digits; the
      plural is English's), the older-history button, its loading text and failure, the button that renders every
      loaded message, and the day labels relative to today */
  messageList: {
    conversation: 'Conversation', jumpToLatest: 'Jump to latest',
    newMessages: (n: number, num: string) => `${num} new ${new Intl.PluralRules('en').select(n) === 'one' ? 'message' : 'messages'}`,
    loadOlder: 'Load earlier messages', loadingOlder: 'Loading earlier messages…', loadOlderFailed: 'Could not load earlier messages',
    showAll: 'Show all loaded messages', today: 'Today', yesterday: 'Yesterday',
  },
  /** Citation's name (the visible number stays a word in it) and SourceList's heading */
  citation: { source: (n: number, title: string) => `Source ${n}: ${title}`, sources: 'Sources' },
  chartSeries: (chart: string) => `${chart} — series`,
  /** the header of the series column in a chart's table for screen readers (a ScatterChart with `group`) */
  chartSeriesColumn: 'Series',
  /** a donut with nothing to share out (no data, or no positive value) */
  chartEmpty: (chart: string) => `${chart}: no data`,
  weekdays: { never: 'Never', every: 'Every day', weekdays: 'Weekdays', weekends: 'Weekends' },
  time: { hour: 'Hour', minute: 'Minute', period: 'AM/PM', choose: 'Choose a time', placeholder: 'Select a time', done: 'Done', required: 'Choose a time' },
  date: {
    rangeStart: 'start date', rangeEnd: 'end date', pickNext: (x: string) => `Choose the ${x}`,
    partial: (label: string, date: string) => `${label[0].toUpperCase()}${label.slice(1)}: ${date}`,
    days: (n: number) => plural(n, 'day', 'days'), nights: (n: number) => plural(n, 'night', 'nights'),
    chooseRange: 'Choose dates', prev: 'Previous month', next: 'Next month', prevYear: 'Previous year', nextYear: 'Next year',
    prevYears: 'Earlier years', nextYears: 'Later years', today: 'Today', choose: 'Choose a date', placeholder: 'Select a date',
    required: 'Choose a date', requiredRange: 'Choose a start and end date',
    pick: 'Choose month and year', year: 'Year', month: 'Month', pickYear: 'Choose a year', pickMonth: 'Choose a month',
  },
};
export type Messages = typeof en;

const ko: Messages = {
  clear: '지우기', close: '닫기', cancel: '취소', back: '뒤로', dismiss: '닫기', loading: '불러오는 중',
  previous: '이전', next: '다음', search: '검색', tabs: '탭', progress: '진행률', resize: '크기 조절',
  remove: (name) => (name ? `${name} 제거` : '제거'),
  value: '값', decrease: (label) => `${label} 줄이기`, increase: (label) => `${label} 늘리기`,
  page: '페이지', pageOf: (label, n, count) => `${count}개 중 ${n}번째 ${label}`,
  people: (n) => `${n}명`, more: (n) => `${n}명 더`,
  breadcrumb: '이동 경로', hiddenLevels: '숨은 경로 보기',
  opensInNewTab: '새 탭 또는 창에서 열림',
  numberInvalid: '숫자를 입력하세요',
  numberClamped: (value, bound) => `${bound === 'max' ? '최댓값' : '최솟값'} ${value}에 맞췄습니다`,
  selectPlaceholder: '선택…',
  chooseRequired: '항목을 선택하세요',
  required: '필수',
  combobox: { empty: '결과 없음', loading: '불러오는 중…', toggle: '목록 보기', count: (n) => `${n}개 선택됨` },
  filters: { clear: '초기화', applied: (n) => `${n}개 적용됨` },
  mediaViewer: '미디어 뷰어',
  notifications: '알림',
  /* "3 페이지", spaced: the name must contain the visible "3" as a word (WCAG 2.5.3 label in name) */
  pagination: { nav: '페이지 이동', previous: '이전 페이지', next: '다음 페이지', page: (n) => `${n} 페이지` },
  stat: { up: '증가', down: '감소', flat: '변화 없음' },
  unavailable: '알 수 없음',
  table: {
    selectAll: '모든 행 선택', selectRow: '행 선택', empty: '데이터 없음', sortedAsc: '오름차순 정렬', sortedDesc: '내림차순 정렬',
    sortCleared: '정렬 해제', columns: '열', showAll: '모두 보기', columnsShown: (shown, total) => `${total}개 중 ${shown}개 표시`,
    copied: (count) => `행 ${count}개를 복사했습니다`,
  },
  timeline: { done: '완료', current: '진행 중', upcoming: '예정' },
  copy: { action: (label) => `${label} 복사`, done: '복사했습니다', failed: '복사하지 못했습니다. 값 아래 입력란에서 직접 복사하세요.', field: (label) => `복사할 ${label}` },
  keyValue: { empty: '없음', showAll: '전체 보기' },
  codeBlock: { copy: '코드 복사', wrap: '줄바꿈', code: '코드', failed: '복사하지 못했습니다. 코드를 선택해 직접 복사하세요.' },
  logView: {
    log: '로그', copy: '로그 복사', copied: '복사했습니다', copyFailed: '복사하지 못했습니다. 아래 텍스트를 선택해 직접 복사하세요.', field: '복사할 로그 텍스트',
    wrap: '줄바꿈', search: '로그 검색', closeSearch: '검색 닫기', previous: '이전 결과', next: '다음 결과',
    matches: (_n, _count, _line, f) => `${f.count}개 중 ${f.n}번째, ${f.line}번째 줄`,
    noMatches: '결과 없음', jumpToEnd: '로그 끝으로 이동', newLines: (_n, num) => `새 로그 ${num}줄`,
    showAll: '모든 줄 보기',
  },
  message: {
    you: '나', assistant: '어시스턴트', system: '시스템', sending: '보내는 중', notSent: '보내지 못했습니다', retry: '다시 시도', actions: '메시지 동작',
    copy: '메시지 복사', copyFailed: '복사하지 못했습니다. 아래 텍스트를 선택해 직접 복사하세요.', copyField: '복사할 메시지 텍스트',
  },
  variant: { previous: '이전 버전', next: '다음 버전', position: (n, count) => `${count}개 중 ${n}번째 버전` },
  attachment: {
    remove: (name) => `${name} 제거`, cancel: (name) => `${name} 업로드 취소`, retry: (name) => `${name} 업로드 다시 시도`,
    queued: '보낼 때 업로드',
    uploading: '업로드 중', uploadingPercent: (percent) => `업로드 중 ${percent}`, progressName: (name) => `${name} 업로드 중`,
    failed: '업로드 실패', announceDone: (name) => `${name} 업로드를 완료했습니다`, announceFailed: (name) => `${name} 업로드에 실패했습니다`,
    types: { file: '파일', image: '이미지', video: '동영상', audio: '오디오', pdf: 'PDF', text: '텍스트', archive: '압축 파일', spreadsheet: '스프레드시트' },
  },
  stream: { answering: '답변을 작성하고 있습니다', done: '답변을 완료했습니다', stopped: '답변 작성을 중지했습니다', error: '답변을 완료하지 못했습니다' },
  thinking: { active: '생각 중…', thoughtFor: (duration) => `${duration} 동안 생각함`, complete: '생각 완료' },
  agent: {
    status: { pending: '시작 전', running: '실행 중', waiting: '응답 대기 중', done: '완료', failed: '실패', skipped: '실행 안 함', stopped: '중지됨', unknown: '상태를 알 수 없음' },
    input: '인수', output: '결과',
    calls: (n) => `${n}회 호출`,
    failed: (n) => `${n}회 실패`,
    change: { added: '추가됨', removed: '삭제됨', edited: '수정됨' },
    previous: '이전:',
    approval: {
      needed: '승인 필요', once: '한 번 허용', always: (scope) => `${scope} 항상 허용`, deny: '거부',
      decided: { once: '한 번 허용함', always: '항상 허용함', deny: '거부함' },
      decidedAlways: (scope) => `항상 허용함: ${scope}`,
    },
    question: { needed: '응답 필요', answer: '답변', skip: '건너뛰기', skipped: '건너뜀' },
  },
  composer: {
    field: '메시지', send: '보내기', stop: '답변 중지', sending: '보내는 중', answering: '답변 중', stopping: '중지 중', attach: '파일 첨부',
    hintEnter: 'Enter로 보내고 Shift+Enter로 줄을 바꿉니다.', hintMod: 'Ctrl+Enter 또는 Command+Enter로 보내고 Enter로 줄을 바꿉니다.',
    empty: '보낼 메시지를 입력하세요.', group: '메시지 옵션', attachments: '첨부 파일',
    limit: '첨부 파일 한도',
    limitFiles: (used, max) => `${used} / ${max}개`,
    limitOf: (used, max) => `${max} 중 ${used}`,
    limitFilesOf: (used, max) => `${max}개 중 ${used}개`,
    limitReached: '한도 도달', limitOver: '한도 초과',
    limitOverShort: '한도 초과', limitOverNotice: '첨부 파일이 한도를 넘었습니다',
  },
  messageList: {
    conversation: '대화', jumpToLatest: '최신 메시지로 이동', newMessages: (_n, num) => `새 메시지 ${num}개`,
    loadOlder: '이전 메시지 불러오기', loadingOlder: '이전 메시지를 불러오는 중…', loadOlderFailed: '이전 메시지를 불러오지 못했습니다',
    showAll: '불러온 메시지 모두 보기', today: '오늘', yesterday: '어제',
  },
  citation: { source: (n, title) => `출처 ${n}: ${title}`, sources: '출처' },
  chartSeries: (chart) => `${chart} — 계열`,
  chartSeriesColumn: '계열',
  chartEmpty: (chart) => `${chart}: 데이터 없음`,
  weekdays: { never: '안 함', every: '매일', weekdays: '주중', weekends: '주말' },
  time: { hour: '시', minute: '분', period: '오전/오후', choose: '시간 선택', placeholder: '시간 선택', done: '완료', required: '시간을 선택하세요' },
  date: {
    rangeStart: '시작일', rangeEnd: '종료일', pickNext: (x) => `${x}${objectParticle(x)} 선택하세요`, partial: (label, date) => `${label} ${date}`,
    days: (n) => `${n}일`, nights: (n) => `${n}박 ${n + 1}일`,
    chooseRange: '기간 선택', prev: '이전 달', next: '다음 달', prevYear: '이전 해', nextYear: '다음 해',
    prevYears: '이전 연도 보기', nextYears: '다음 연도 보기', today: '오늘', choose: '날짜 선택', placeholder: '날짜 선택',
    required: '날짜를 선택하세요', requiredRange: '시작일과 종료일을 선택하세요',
    pick: '연도와 월 선택', year: '연도', month: '월', pickYear: '연도 선택', pickMonth: '월 선택',
  },
};

/** the words for a BCP 47 locale: Korean for 'ko', English for anything else */
export const messagesFor = (locale: string): Messages => (locale.split(/[-_]/)[0].toLowerCase() === 'ko' ? ko : en);

/** the locale in effect for a component: its own `locale` prop, else the theme's (else 'en-US') */
export function useLocaleOf(own?: string): string {
  const theme = useLocale();
  return own ?? theme;
}

/** the words for a component: by its own `locale` prop when it has one, else by the theme's locale */
export const useMessages = (own?: string): Messages => messagesFor(useLocaleOf(own));
