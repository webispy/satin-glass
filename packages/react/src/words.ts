/* The words components write themselves (visible text, accessible names, announcements), in English and Korean.
   Formats (dates, numbers, sorting) follow any locale through Intl; words exist only in these two, picked by the
   locale's language subtag: 'ko' gets Korean, anything else English. A component's `labels` / label props win over
   these. Internal: not exported from the package. Plain data and functions (src/pure.ts); the hooks that pick the
   words for a component are in messages.ts. */
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
/* 을 after a final consonant, 를 after a vowel ("체크인을", "날짜를"); 을 for anything that is not Hangul */
const objectParticle = (w: string) => { const c = w.trim().charCodeAt(w.trim().length - 1) - 0xac00; return c >= 0 && c < 11172 && c % 28 === 0 ? '를' : '을'; };

/* the tables are shared by every component: frozen, so nothing can change them. Each call to freeze is marked pure,
   so a bundle that uses none of the words (a server component calling niceTicks) leaves both tables out (#819) */
const freeze = <T extends object>(o: T): T => { for (const v of Object.values(o)) if (v && typeof v === 'object') freeze(v); return Object.freeze(o); };

const en = /* @__PURE__ */ freeze({
  /** the button that empties a field (TextField, SearchField, Combobox) */
  clear: 'Clear',
  /** the button that closes a panel (Drawer, the media viewer) */
  close: 'Close',
  /** the button that leaves without a choice (an ActionSheet's, a SearchField's, a TimePicker's) */
  cancel: 'Cancel',
  /** the button that goes back a page (NavigationStack) */
  back: 'Back',
  /** the button that takes a notice away (Banner, a toast) */
  dismiss: 'Dismiss',
  /** what a Spinner is called when it has no label of its own */
  loading: 'Loading',
  /** the button to the previous item (the media viewer) */
  previous: 'Previous',
  /** the button to the next item (the media viewer) */
  next: 'Next',
  /** a SearchField's name and placeholder when the app gives neither */
  search: 'Search',
  /** a TabBar's name when it has no label */
  tabs: 'Tabs',
  /** a StatusBar's name when it has no label */
  statusBar: 'Status bar',
  /** a Progress bar's name when it has no label */
  progress: 'Progress',
  /** a handle that resizes a panel (Drawer) */
  resize: 'Resize',
  /** a handle that resizes one of a SplitView's panes, by the pane's name */
  resizePane: (label: string) => `Resize ${label}`,
  /** the button that removes a chip (Chip, a Combobox's chips), by its name when it has one */
  remove: (name?: string) => (name ? `Remove ${name}` : 'Remove'),
  /** a Stepper's name when it has no label */
  value: 'Value',
  /** a Stepper's minus button, by the field's name */
  decrease: (label: string) => `Decrease ${label}`,
  /** a Stepper's plus button, by the field's name */
  increase: (label: string) => `Increase ${label}`,
  /** a PageControl's name when it has no label */
  page: 'Page',
  /** a PageControl's dot: the control's name, the page and how many there are */
  pageOf: (label: string, n: number, count: number) => `${label} ${n} of ${count}`,
  /** an AvatarGroup's name: how many people it shows */
  people: (n: number) => plural(n, 'person', 'people'),
  /** an AvatarGroup's overflow chip: how many more there are */
  more: (n: number) => `${n} more`,
  /** a Breadcrumbs' name when it has no label */
  breadcrumb: 'Breadcrumb',
  /** the Breadcrumbs button that shows the levels folded away */
  hiddenLevels: 'Show hidden levels',
  /** a link with target="_blank": the browser decides whether it is a tab or a window */
  opensInNewTab: 'opens in a new tab or window',
  /** a NumberField whose text is not a number, under the field and announced */
  numberInvalid: 'Enter a number',
  /** a NumberField whose number is out of its range, under the field and announced: the lowest and the highest allowed, as
      the field writes them with their unit, either left out where there is none */
  numberRange: (min: string | undefined, max: string | undefined) => (min === undefined ? `Enter at most ${max}` : max === undefined ? `Enter at least ${min}` : `Enter a value from ${min} to ${max}`),
  /** a NumberField whose whole number has more digits than can be held exactly */
  numberTooLong: 'Enter a number with fewer digits',
  /** under a NumberField with `outOfRange="clamp"`, and announced, when it moves a typed number into its range as it is
      committed (leaving it, Enter, a form submit) */
  numberClamped: (value: string, bound: 'min' | 'max') => `Changed to ${value}, the ${bound === 'max' ? 'highest' : 'lowest'} allowed`,
  /* "Choose" is the word for giving a field its value (a Select, a date, a time): its placeholder, its panel's name
     and its message say the same. "Select" is for marking what is already there: rows, cards, text (#811) */
  /** a Select's text while nothing is chosen, unless the app gives a placeholder; also the name of one with no label */
  selectPlaceholder: 'Choose…',
  /** a required choice field (Select, Combobox, ChipGroup) left empty when its form is submitted: under it and as the
      form's message */
  chooseRequired: 'Choose an option',
  /** read as the description of a required field whose role cannot say so (a date or time field's button) */
  required: 'Required',
  /** Combobox: no matching option, options loading, the button that shows them, and how many are chosen */
  combobox: { empty: 'No results', loading: 'Loading…', toggle: 'Show suggestions', count: (n: number) => `${n} selected` },
  /** FilterBar: its clear button and how many filters are on */
  filters: { clear: 'Clear', applied: (n: number) => `${n} applied` },
  /** the full-screen media viewer's name */
  mediaViewer: 'Media viewer',
  /** the Toaster's region, where toasts are announced */
  notifications: 'Notifications',
  /** the Toaster's button for the toasts behind the ones shown: how many, and whether they are all errors */
  earlierToasts: (n: number, errors: boolean) => (errors ? plural(n, 'earlier error', 'earlier errors') : plural(n, 'earlier notification', 'earlier notifications')),
  /** the same button once it has shown them */
  showLess: 'Show less',
  /** Pagination: its name, its previous and next buttons, and each page button (keep the page number a separate
      word in `page`: "3 페이지", not "3페이지") */
  pagination: { nav: 'Pagination', previous: 'Previous page', next: 'Next page', page: (n: number) => `Page ${n}` },
  /** Stat: the direction of its change, said with the number */
  stat: { up: 'Up', down: 'Down', flat: 'No change' },
  /** a Meter whose value cannot be shown */
  unavailable: 'Unavailable',
  /** DataTable and ColumnChooser: selection, sorting, the empty table, the column chooser and copying */
  table: {
    selectAll: 'Select all rows', selectRow: 'Select row', empty: 'No data', sortedAsc: 'sorted ascending', sortedDesc: 'sorted descending',
    /** announced after the column's name when its sort is turned off */
    sortCleared: 'no longer sorted',
    columns: 'Columns', showAll: 'Show all',
    /** what a ColumnChooser button's count means, read after its name */
    columnsShown: (shown: number, total: number) => `${shown} of ${total} shown`,
    /** said after a copy from a copyable DataTable */
    copied: (count: number) => (count === 1 ? '1 row copied' : `${count} rows copied`),
    /** a resizable column's grip, by the column's name */
    resizeColumn: (label: string) => `Resize ${label}`,
    /** the width panel a grip opens, and its field; its two step buttons; and the button that puts every column back to
        its own width */
    columnWidth: (label: string) => `${label} width`, narrower: 'Narrower', wider: 'Wider', resetWidths: 'Reset all widths',
    /** read with a header that holds more than one control: how the keyboard gets to them */
    headerKeys: 'Press F2 to reach the controls',
    /** a row that opens: its button's words, read with the row's first cell ("Details for Alice"; Korean puts the cell
        first), and the header of the buttons' column */
    rowDetail: 'Details for', details: 'Details',
    /** a row with rows under it: its button's words, read with the row's first cell in the same way ("Rows under Alice") */
    rowsUnder: 'Rows under',
    /** a row group's heading when its key is blank and no `groupLabel` is given; and how many rows it has, for screen readers */
    unnamedGroup: 'Unnamed group', groupRows: (n: number) => `${n} ${n === 1 ? 'row' : 'rows'}`,
  },
  /** Timeline: the state of each step, said with it */
  timeline: { done: 'Completed', current: 'Current', upcoming: 'Upcoming' },
  /** copy buttons (KeyValueList): the button's name, what is said after a copy, and the field that holds the text
      when the browser refuses to copy it */
  copy: { action: (label: string) => `Copy ${label}`, done: 'Copied', failed: 'Could not copy. Copy it from the field under the value.', field: (label: string) => `${label}, to copy` },
  /** KeyValueList: a missing value (also a DataTable's empty cell), and the button that shows a long one whole */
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
  /** DiffView: its name when it has no label, the side names, each kind of row (read, not shown), the folded run's
      button (shown and hidden), the summary when nothing changed, the word read before a number, the summary as read
      ("12 added, 3 removed, 2 changed"; a count of 0 is left out), what an unchanged row's after cell reads (its text
      is the before cell's), and the wrap toggle */
  diffView: {
    changes: 'Changes', before: 'Before', after: 'After',
    kind: { added: 'Added', removed: 'Removed', changed: 'Changed', same: 'Unchanged' },
    unchanged: (n: number, num: string) => `Show ${num} unchanged ${new Intl.PluralRules('en').select(n) === 'one' ? 'row' : 'rows'}`,
    hide: (n: number, num: string) => `Hide ${num} unchanged ${new Intl.PluralRules('en').select(n) === 'one' ? 'row' : 'rows'}`,
    noChanges: 'No changes', position: 'Line',
    summary: (counts: { added: number; removed: number; changed: number }, f: { added: string; removed: string; changed: string }) =>
      [counts.added && `${f.added} added`, counts.removed && `${f.removed} removed`, counts.changed && `${f.changed} changed`].filter(Boolean).join(', '),
    sameAsBefore: 'Same as before', wrap: 'Wrap lines',
  },
  /** TreeView: a branch's children loading and failing to load, each called with the branch's label for the status
      line that is read ("Loading src") and without one for the line shown in the tree ("Loading…"); the failed line's
      Retry, and the words shown when the tree has no items */
  treeView: {
    loading: (label?: string) => (label === undefined ? 'Loading…' : `Loading ${label}`),
    loadFailed: (label?: string) => (label === undefined ? 'Could not load' : `Could not load ${label}`),
    retry: 'Retry', empty: 'No items',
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
  /** Composer: the field's name, the placeholder of a field with no visible label, its one button's names (send, stop the answer, a send being handed off, an answer
      that cannot be stopped, an answer being stopped), the Attach button, the shortcut read with the field (one per
      send key), what an empty draft's button says, the row's group name, the attachment tray's name (when it
      scrolls), and the attachment limit: its name, its visible file count (`used` and `max` in the locale's digits;
      the plural is English's, by `max`), what a screen reader hears for a byte size (`used`, `max` written as sizes)
      and a file count, and the words for reaching and passing it */
  composer: {
    field: 'Message', placeholder: 'Type a message', send: 'Send', stop: 'Stop answering', sending: 'Sending', answering: 'Answering', stopping: 'Stopping', attach: 'Attach files',
    hintEnter: 'Enter to send. Shift+Enter for a new line.', hintMod: 'Ctrl+Enter or Command+Enter to send. Enter for a new line.',
    empty: 'Enter a message to send.', group: 'Message options', attachments: 'Attachments',
    limit: 'Attachment limit',
    limitFiles: (used: string, max: string, n: number) => `${used} / ${max} ${new Intl.PluralRules('en').select(n) === 'one' ? 'file' : 'files'}`,
    limitOf: (used: string, max: string) => `${used} of ${max}`,
    limitFilesOf: (used: string, max: string, n: number) => `${used} of ${max} ${new Intl.PluralRules('en').select(n) === 'one' ? 'file' : 'files'}`,
    limitReached: 'limit reached', limitOver: 'over the limit',
    limitOverShort: 'Over the limit', limitOverNotice: 'Over the attachment limit',
    suggestionsHint: (char: string, label: string) => `Type ${char} for ${label}.`,
    suggestionsEmpty: 'No results', suggestionsLoading: 'Loading…', suggestionsFailed: 'Could not load the list',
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
  /** a chart's legend: its name, from the chart's */
  chartSeries: (chart: string) => `${chart} — series`,
  /** the header of the series column in a chart's table for screen readers (a ScatterChart with `group`) */
  chartSeriesColumn: 'Series',
  /** a donut with nothing to share out (no data, or no positive value), or a heatmap with no value */
  chartEmpty: (chart: string) => `${chart}: no data`,
  /** SpanChart (#416): its table's headings; a span that ended without a known end (in a sentence, and as the value of
      a Duration row or cell); the line at the current time; a
      chart with no lanes, and lanes with nothing to draw; a span's start and end ("started at 2 seconds"), and how long
      a running one has run so far ("3.4 seconds so far"); an item's parts (the table's column, and the start of their
      list in a bar's description) and one part, its kind's name and how long it took ("Waiting: 1.2 seconds"; its start
      follows, in `startedAt`'s words); on a value axis (#35), the headings of a range's start, end and width, and
      the three read together ("from 1,200 to 5,400, width 4,200"). Its statuses are `agent.status`'s */
  spanChart: {
    lane: 'Lane', start: 'Start', end: 'End', duration: 'Duration', status: 'Status',
    durationUnknown: 'duration unknown', unknown: 'Unknown', now: 'Now', noData: 'No data', noSpans: 'No spans',
    startedAt: (time: string) => `started at ${time}`, endedAt: (time: string) => `ended at ${time}`,
    soFar: (duration: string) => `${duration} so far`,
    parts: 'Parts', part: (label: string, duration: string) => `${label}: ${duration}`,
    valueStart: 'Start', valueEnd: 'End', width: 'Width',
    range: (start: string, end: string, width: string) => `from ${start} to ${end}, width ${width}`,
  },
  /** Heatmap (#34): a cell without a value (tooltip, announcement, table); a heatmap with no rows or no columns; a
      keyboard move's announcement; the hint read with the plot; the legend's ends and note when each column has its
      own scale; a column's range */
  heatmap: {
    noValue: 'No value', noData: 'No data', cell: (row: string, column: string, value: string) => `${row}, ${column}: ${value}`,
    hint: 'Arrow keys read the cells', low: 'Low', high: 'High', perColumn: 'Scaled within each column',
    range: (lo: string, hi: string) => `${lo}–${hi}`,
  },
  /** CalendarHeatmap (#591): a day's keyboard announcement and table cell; a week's row heading in the table (by its
      first day); the hint read with the plot. Days without a value and an empty chart use `heatmap`'s words */
  calendarHeatmap: {
    cell: (date: string, value: string) => `${date}: ${value}`, weekOf: (date: string) => `Week of ${date}`,
    hint: 'Arrow keys read the days: up and down by day, left and right by week',
  },
  /** TransitionGraph (#546): its two tables' headings, and the name of the nodes' table from the graph's; the edge
      states and the mark of an edge it could not draw (a missing node, a repeated pair); what a node is read with (its
      edges out and in as lists of links, a link to itself, no edges at all) and a node read with the arrow keys; the
      hint read with the plot; a graph with no nodes */
  transitionGraph: {
    from: 'From', to: 'To', node: 'Node', value: 'Value', state: 'State', description: 'Description', kind: 'Kind',
    nodes: (chart: string) => `${chart} — nodes`,
    unused: 'Unused', unexpected: 'Unexpected', notDrawn: 'Not drawn',
    outgoing: (list: string) => `to ${list}`, incoming: (list: string) => `from ${list}`,
    link: (label: string, value: string) => `${label} (${value})`, self: (value: string) => `to itself (${value})`,
    selfNoValue: 'to itself', noEdges: 'no edges', read: (label: string, details: string) => `${label}: ${details}`,
    hint: 'Arrow keys read the nodes', noData: 'No data',
  },
  /** SequenceChart (#561): its table's headings and caption; a message's route, type and state, and the mark of a message it
      could not draw (a missing lifeline, a repeated id, a message from a lifeline to itself); where a message stands in its
      exchange; a message read with the arrow keys; the hint read with the plot; a chart with no messages to draw */
  sequenceChart: {
    order: 'Order', from: 'From', to: 'To', message: 'Message', type: 'Type', state: 'State',
    messages: (chart: string) => `${chart} — messages`,
    request: 'Request', reply: 'Reply', unrecorded: 'Not recorded', notDrawn: 'Not drawn',
    route: (from: string, to: string) => `${from} to ${to}`,
    exchange: (i: number, n: number) => `${i} of ${n} in this exchange`,
    read: (label: string, details: string) => `${label}: ${details}`,
    hint: 'Up and down arrow keys read the messages', noData: 'No data',
  },
  /** RibbonChart (#575): its table's headings and caption, and the mark of a card or a ribbon it could not draw; what a card
      sends on and what came to it, read with the card; the hint read with the cards; a chart with no cards to draw */
  ribbonChart: {
    from: 'From', to: 'To', what: 'Carried on', state: 'State',
    ribbons: (chart: string) => `${chart} — ribbons`, notDrawn: 'Not drawn',
    outgoing: (to: string, what: string) => `to ${to}: ${what}`, incoming: (from: string, what: string) => `from ${from}: ${what}`,
    hint: 'Arrow keys move between cards', choose: 'Enter or Space selects a card', noData: 'No data',
  },
  /** WeekdayPicker and describeWeekdays: no day, every day, Monday to Friday, Saturday and Sunday */
  weekdays: { never: 'Never', every: 'Every day', weekdays: 'Weekdays', weekends: 'Weekends' },
  /** TimePicker and TimeWheel: the wheels' names, the panel's name, the field's text while empty, its done button and
      the form's message when a required one is left empty */
  time: { hour: 'Hour', minute: 'Minute', period: 'AM/PM', choose: 'Choose a time', placeholder: 'Choose a time', done: 'Done', required: 'Choose a time' },
  /** DateTimePicker: the name of the field, its panel and the panel's tabs when the app gives none, the field's text
      while empty, the form's message when a required one is left empty, and the labels of the date and time tabs in a
      narrow panel */
  dateTime: { choose: 'Choose a date and time', placeholder: 'Choose a date and time', required: 'Choose a date and time', date: 'Date', time: 'Time' },
  /** Calendar, RangeCalendar, DatePicker and DateRangePicker: the ends of a range, the length of a stay, moving by
      month and year, the field's text while empty and the form's messages when a required one is left empty */
  date: {
    rangeStart: 'start date', rangeEnd: 'end date', pickNext: (x: string) => `Choose the ${x}`,
    partial: (label: string, date: string) => `${label[0].toUpperCase()}${label.slice(1)}: ${date}`,
    days: (n: number) => plural(n, 'day', 'days'), nights: (n: number) => plural(n, 'night', 'nights'),
    chooseRange: 'Choose dates', prev: 'Previous month', next: 'Next month', prevYear: 'Previous year', nextYear: 'Next year',
    prevYears: 'Earlier years', nextYears: 'Later years', today: 'Today', choose: 'Choose a date', placeholder: 'Choose a date',
    required: 'Choose a date', requiredRange: 'Choose a start and end date',
    pick: 'Choose month and year', year: 'Year', month: 'Month', pickYear: 'Choose a year', pickMonth: 'Choose a month',
  },
});
/** Every word components write themselves, with none left out: MessagesOverride with every key required. To translate
    them all and have TypeScript say what is missing, write `const ja = { … } satisfies Messages` and pass it to a theme's
    `messages`. A release may add words, in a minor version too: the check then fails until they are translated, while
    the app itself runs on, with the built-in words for the new ones. `Pick<Messages, 'time' | 'date'>` checks those
    sections alone; a component may read words outside its section (a TimePicker's Cancel is `cancel`). A blank word is
    not caught. A key no longer in use is caught when written directly in the object literal, not when spread into it. */
export type Messages = typeof en;

const ko: Messages = /* @__PURE__ */ freeze({
  clear: '지우기', close: '닫기', cancel: '취소', back: '뒤로', dismiss: '닫기', loading: '불러오는 중',
  previous: '이전', next: '다음', search: '검색', tabs: '탭', statusBar: '상태 표시줄', progress: '진행률', resize: '크기 조절', resizePane: (label: string) => `${label} 크기 조절`,
  remove: (name) => (name ? `${name} 제거` : '제거'),
  value: '값', decrease: (label) => `${label} 줄이기`, increase: (label) => `${label} 늘리기`,
  page: '페이지', pageOf: (label, n, count) => `${count}개 중 ${n}번째 ${label}`,
  people: (n) => `${n}명`, more: (n) => `${n}명 더`,
  breadcrumb: '이동 경로', hiddenLevels: '숨은 경로 보기',
  opensInNewTab: '새 탭 또는 창에서 열림',
  numberInvalid: '숫자를 입력하세요',
  numberRange: (min, max) => (min === undefined ? `${max} 이하로 입력하세요` : max === undefined ? `${min} 이상으로 입력하세요` : `${min} 이상 ${max} 이하로 입력하세요`),
  numberTooLong: '자릿수가 더 적은 숫자를 입력하세요',
  numberClamped: (value, bound) => `${bound === 'max' ? '최댓값' : '최솟값'} ${value}에 맞췄습니다`,
  selectPlaceholder: '선택…',
  chooseRequired: '항목을 선택하세요',
  required: '필수',
  combobox: { empty: '결과 없음', loading: '불러오는 중…', toggle: '목록 보기', count: (n) => `${n}개 선택됨` },
  filters: { clear: '초기화', applied: (n) => `${n}개 적용됨` },
  mediaViewer: '미디어 뷰어',
  notifications: '알림', earlierToasts: (n, errors) => `이전 ${errors ? '오류' : '알림'} ${n}개`, showLess: '접기',
  /* "3 페이지", spaced: the name must contain the visible "3" as a word (WCAG 2.5.3 label in name) */
  pagination: { nav: '페이지 이동', previous: '이전 페이지', next: '다음 페이지', page: (n) => `${n} 페이지` },
  stat: { up: '증가', down: '감소', flat: '변화 없음' },
  unavailable: '알 수 없음',
  table: {
    selectAll: '모든 행 선택', selectRow: '행 선택', empty: '데이터 없음', sortedAsc: '오름차순 정렬', sortedDesc: '내림차순 정렬',
    sortCleared: '정렬 해제', columns: '열', showAll: '모두 보기', columnsShown: (shown, total) => `${total}개 중 ${shown}개 표시`,
    copied: (count) => `행 ${count}개를 복사했습니다`,
    resizeColumn: (label) => `${label} 열 너비 조절`, columnWidth: (label) => `${label} 열 너비`, narrower: '좁히기', wider: '넓히기', resetWidths: '모든 열을 원래 너비로',
    headerKeys: 'F2를 누르면 헤더 안의 컨트롤로 이동합니다', rowDetail: '상세 정보', details: '상세 정보', rowsUnder: '하위 행', unnamedGroup: '이름 없는 그룹', groupRows: (n) => `${n}행`,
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
  diffView: {
    changes: '변경 사항', before: '이전', after: '이후',
    kind: { added: '추가됨', removed: '삭제됨', changed: '변경됨', same: '변경 없음' },
    unchanged: (_n, num) => `변경 없는 행 ${num}개 보기`, hide: (_n, num) => `변경 없는 행 ${num}개 숨기기`,
    noChanges: '변경 사항 없음', position: '줄',
    summary: (counts, f) => [counts.added && `${f.added}개 추가`, counts.removed && `${f.removed}개 삭제`, counts.changed && `${f.changed}개 변경`].filter(Boolean).join(', '),
    sameAsBefore: '이전과 같음', wrap: '줄바꿈',
  },
  treeView: {
    loading: (label) => (label === undefined ? '불러오는 중…' : `${label} 불러오는 중`),
    loadFailed: (label) => (label === undefined ? '불러오지 못했습니다' : `불러오지 못했습니다: ${label}`),
    retry: '다시 시도', empty: '항목 없음',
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
    field: '메시지', placeholder: '메시지를 입력하세요', send: '보내기', stop: '답변 중지', sending: '보내는 중', answering: '답변 중', stopping: '중지 중', attach: '파일 첨부',
    hintEnter: 'Enter로 보내고 Shift+Enter로 줄을 바꿉니다.', hintMod: 'Ctrl+Enter 또는 Command+Enter로 보내고 Enter로 줄을 바꿉니다.',
    empty: '보낼 메시지를 입력하세요.', group: '메시지 옵션', attachments: '첨부 파일',
    limit: '첨부 파일 한도',
    limitFiles: (used, max) => `${used} / ${max}개`,
    limitOf: (used, max) => `${max} 중 ${used}`,
    limitFilesOf: (used, max) => `${max}개 중 ${used}개`,
    limitReached: '한도 도달', limitOver: '한도 초과',
    limitOverShort: '한도 초과', limitOverNotice: '첨부 파일이 한도를 넘었습니다',
    suggestionsHint: (char, label) => `${char} 입력으로 ${label} 목록을 엽니다.`,
    suggestionsEmpty: '결과 없음', suggestionsLoading: '불러오는 중…', suggestionsFailed: '목록을 불러오지 못했습니다',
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
  spanChart: {
    lane: '레인', start: '시작', end: '종료', duration: '소요 시간', status: '상태',
    durationUnknown: '소요 시간 알 수 없음', unknown: '알 수 없음', now: '현재', noData: '데이터 없음', noSpans: '구간 없음',
    startedAt: (time) => `${time}에 시작`, endedAt: (time) => `${time}에 종료`,
    soFar: (duration) => `지금까지 ${duration}`,
    parts: '세부 구간', part: (label, duration) => `${label}: ${duration}`,
    valueStart: '시작', valueEnd: '끝', width: '폭',
    range: (start, end, width) => `${start}부터 ${end}까지, 폭 ${width}`,
  },
  heatmap: {
    noValue: '값 없음', noData: '데이터 없음', cell: (row, column, value) => `${row}, ${column}: ${value}`,
    hint: '방향키로 칸을 읽습니다', low: '낮음', high: '높음', perColumn: '열마다 따로 매긴 단계',
    range: (lo, hi) => `${lo}–${hi}`,
  },
  calendarHeatmap: {
    cell: (date, value) => `${date}: ${value}`, weekOf: (date) => `${date}부터 한 주`,
    hint: '방향키로 날짜를 읽습니다. 위아래는 하루, 좌우는 한 주씩 이동합니다',
  },
  transitionGraph: {
    from: '출발', to: '도착', node: '노드', value: '값', state: '상태', description: '설명', kind: '종류',
    nodes: (chart) => `${chart} — 노드`,
    unused: '미사용', unexpected: '예상 밖', notDrawn: '그리지 않음',
    outgoing: (list) => `나가는 엣지: ${list}`, incoming: (list) => `들어오는 엣지: ${list}`,
    link: (label, value) => `${label} (${value})`, self: (value) => `자기 자신으로 가는 엣지 (${value})`,
    selfNoValue: '자기 자신으로 가는 엣지', noEdges: '엣지 없음', read: (label, details) => `${label}: ${details}`,
    hint: '방향키로 노드를 읽습니다', noData: '데이터 없음',
  },
  sequenceChart: {
    order: '순서', from: '출발', to: '도착', message: '메시지', type: '유형', state: '상태',
    messages: (chart) => `${chart} — 메시지`,
    request: '요청', reply: '응답', unrecorded: '기록되지 않음', notDrawn: '그리지 않음',
    route: (from, to) => `출발 ${from}, 도착 ${to}`,
    exchange: (i, n) => `같은 교환의 ${n}개 중 ${i}번째`,
    read: (label, details) => `${label}: ${details}`,
    hint: '위아래 방향키로 메시지를 읽습니다', noData: '데이터 없음',
  },
  ribbonChart: {
    from: '출발', to: '도착', what: '이어진 내용', state: '상태',
    ribbons: (chart) => `${chart} — 리본`, notDrawn: '그리지 않음',
    outgoing: (to, what) => `나가는 리본, ${to}: ${what}`, incoming: (from, what) => `들어오는 리본, ${from}: ${what}`,
    hint: '방향키로 카드 사이를 이동합니다', choose: 'Enter나 Space로 카드를 선택합니다', noData: '데이터 없음',
  },
  weekdays: { never: '안 함', every: '매일', weekdays: '주중', weekends: '주말' },
  time: { hour: '시', minute: '분', period: '오전/오후', choose: '시간 선택', placeholder: '시간 선택', done: '완료', required: '시간을 선택하세요' },
  dateTime: { choose: '날짜와 시간 선택', placeholder: '날짜와 시간 선택', required: '날짜와 시간을 선택하세요', date: '날짜', time: '시간' },
  date: {
    rangeStart: '시작일', rangeEnd: '종료일', pickNext: (x) => `${x}${objectParticle(x)} 선택하세요`, partial: (label, date) => `${label} ${date}`,
    days: (n) => `${n}일`, nights: (n) => `${n}박 ${n + 1}일`,
    chooseRange: '기간 선택', prev: '이전 달', next: '다음 달', prevYear: '이전 해', nextYear: '다음 해',
    prevYears: '이전 연도 보기', nextYears: '다음 연도 보기', today: '오늘', choose: '날짜 선택', placeholder: '날짜 선택',
    required: '날짜를 선택하세요', requiredRange: '시작일과 종료일을 선택하세요',
    pick: '연도와 월 선택', year: '연도', month: '월', pickYear: '연도 선택', pickMonth: '월 선택',
  },
});

/* a cache of what a locale tag works out to, kept small: tags can come from requests, and a server lives long */
const cached = (work: (locale: string) => string) => {
  const seen = new Map<string, string>();
  return (locale: string) => {
    let s = seen.get(locale);
    if (s === undefined) {
      s = work(locale);
      if (seen.size >= 64) seen.clear();
      seen.set(locale, s);
    }
    return s;
  };
};
/** the language of a BCP 47 locale, canonical and lower case ('ja' for 'ja-JP', 'ko' for 'kor'): used to pick the
    built-in table, and to mark and order words */
export const languageOf = /* @__PURE__ */ cached((locale) => {
  try { return new Intl.Locale(locale.replace(/_/g, '-')).language.toLowerCase(); } catch { return locale.split(/[-_]/)[0].toLowerCase(); }
});

/** the built-in words for a BCP 47 locale: Korean for 'ko', English for anything else */
export const messagesFor = (locale: string): Messages => (languageOf(locale) === 'ko' ? ko : en);

/** what one set of an app's words is written for: the language and its script ('ja-Jpan', 'zh-Hant' for 'zh-TW',
    'zh-Hans' for 'zh-CN'), so regional variants share words and two scripts of one language do not */
export const wordsScope = /* @__PURE__ */ cached((locale) => {
  try { const l = new Intl.Locale(locale.replace(/_/g, '-')).maximize(); return `${l.language.toLowerCase()}-${l.script ?? ''}`; } catch { return languageOf(locale); }
});

type Partly<T> = T extends (...a: never[]) => unknown ? T : T extends object ? { [K in keyof T]?: Partly<T[K]> } : T;
/** Any part of the words components write themselves (visible text, accessible names, announcements), for a theme's
    `messages`: sections as the components use them (`time`, `date`, `table`…), each word a string or, where the
    built-in word is built from a number or a name, a function. Every key at any depth may be left out. The keys are
    part of the contract; the built-in English and Korean wording is not */
export type MessagesOverride = Partly<Messages>;

type Loose = Record<string, unknown>;
/* an app's words, kept only where they fit the built-in table: a known key, a word of the same kind (a string, not
   blank, for a string; a function for a function), a section for a section. Anything else is left out, so the next
   word down shows (an outer theme's, else the built-in one) */
const clean = (kinds: Loose, o: Loose): Loose | undefined => {
  let out: Loose | undefined;
  for (const [k, v] of Object.entries(o)) {
    if (!Object.prototype.hasOwnProperty.call(kinds, k)) continue;
    const was = kinds[k];
    let keep: unknown;
    if (typeof was === 'string') keep = typeof v === 'string' && v.trim() !== '' ? v : undefined;
    else if (typeof was === 'function') keep = typeof v === 'function' ? v : undefined;
    else if (was && typeof was === 'object' && v && typeof v === 'object' && !Array.isArray(v)) keep = clean(was as Loose, v as Loose);
    if (keep !== undefined) (out ??= {})[k] = keep;
  }
  return out;
};
const deepMerge = (a: Loose, b: Loose): Loose => {
  const out: Loose = { ...a };
  for (const [k, v] of Object.entries(b)) out[k] = v && typeof v === 'object' && a[k] && typeof a[k] === 'object' ? deepMerge(a[k] as Loose, v as Loose) : v;
  return out;
};
/** an outer theme's words with an inner one's put over them, word by word; the inner theme's words that do not fit
    the built-in table are left out, so the outer word stays */
export function addMessages(outer: MessagesOverride | undefined, inner: MessagesOverride | undefined): MessagesOverride | undefined {
  const mine = inner && clean(en as unknown as Loose, inner as Loose);
  if (!mine) return outer;
  return (outer ? deepMerge(outer as Loose, mine) : mine) as MessagesOverride;
}

/* the words an app supplied, by section: a word found here is in the app's language, not the built-in one */
const supplied = new WeakMap<object, Set<string>>();
/** whether `section[key]` is a word an app supplied through `messages` (in the theme's language), not a built-in one */
export const isSupplied = (section: object, key: string) => supplied.get(section)?.has(key) ?? false;

/** the built-in table with an app's words put in, word by word (keeping only those that fit, as addMessages does) */
export function mergeMessages(base: Messages, over: MessagesOverride | undefined): Messages {
  const fit = over && clean(base as unknown as Loose, over as Loose);
  if (!fit) return base;
  const merge = (b: Loose, o: Loose): Loose => {
    const out: Loose = { ...b }, mine = new Set<string>();
    for (const [k, v] of Object.entries(o)) {
      if (typeof v === 'object') out[k] = merge(b[k] as Loose, v as Loose);
      else if (typeof v === 'function') {
        /* a word built by the app's function: a blank one gives the built-in word instead, so a control is never
           left without a name. Limit: that word is still counted as the app's (no lang of its own), and is built
           from the arguments as the component formats them for the app's words (a duration in the locale) */
        const own = v as (...a: unknown[]) => unknown, built = b[k] as (...a: unknown[]) => unknown;
        out[k] = (...a: unknown[]) => { const r = own(...a); return typeof r === 'string' && r.trim() !== '' ? r : built(...a); };
        mine.add(k);
      } else { out[k] = v; mine.add(k); }
    }
    if (mine.size) supplied.set(out, mine);
    return Object.freeze(out);
  };
  return merge(base as unknown as Loose, fit) as unknown as Messages;
}
