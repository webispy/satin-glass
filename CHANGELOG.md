# Changelog

Each entry under Breaking changes starts with the package or packages it concerns: `[react]` is `@satin-glass/react`, `[a2ui]` is `@satin-glass/a2ui`, and so on. A block under an entry shows the code before (`-`) and after (`+`).

## 0.11.0 — 2026-12-27

Table columns a reader can resize and rows that open to show details, a date and time picker, a page grid, a heatmap, a transition graph and a sequence chart, high contrast that follows the nearest theme, and a review of the whole library: some 290 points of correctness, keyboard use, contrast, layout and motion.

### Breaking changes
- [react] **`DataTable`**: a cell that holds a field, a slider or a group such as `SegmentedControl` keeps the focus itself instead of handing it to the control, so the arrow keys go on through the grid. F2 (or Enter, in a table without `onRowClick`) goes in, and Escape or F2 comes back out; update tests that arrow to such a cell and type. In a selectable table, Space on an app's own control stays the control's, and a press on a `<select>`, a `<textarea>`, an editor or a `<summary>` no longer calls `onRowClick`. (#600, #31)
- [react] **`Breadcrumbs`**: a level folded into the "…" menu is a link the browser follows, `onClick` first, as in the trail; before, its `onClick` replaced the link. If `onClick` does its own navigation, call `preventDefault()` on the event, which is now the press itself, its `currentTarget` the menu's item. In tests, check the item's `href`, not a call of `location.assign`. (#600, #623)
  ```diff
  - onClick: () => router.push('/orders')
  + onClick: (e) => { e.preventDefault(); router.push('/orders'); }
  ```
- [react] **`Slider`**: a `max` that is not a whole number of steps from `min` is no longer reached: the top is the last step below it, by key, drag and End alike (0 to 10 by 3 ends at 9). Give a `max` on the grid, or a `step` that reaches it. (#603)
- [react] **`Slider`**: `onChangeEnd` gives the value the user asked for last, not the one the app kept, and a key that changes nothing (End at the top) no longer calls it. An app that adjusts or declines a value in `onChange` should do the same in `onChangeEnd`. (#603)
- [react] **`Slider`** under a finger or a pen: a tap sets the value on release, and a drag from 6 px sideways, so that a vertical swipe scrolls the page. A mouse sets it as it presses, as before. Update tests that press a slider by touch and expect `onChange` before the release. (#602)
- [react] **`Combobox`** `readOnly` now prevents editing, as on a native input: no list opens, the clear, chip-remove and list buttons are not shown, and `required` does not hold back the form. Leave it out of a field that should stay editable. (#603)
- [react] **`ContextMenu`**: a child that is an HTML element is no longer wrapped in a `<span style="display: contents">`. Update selectors and snapshots that go through the span; a component's element is still wrapped, so in a table or a list give the `<tr>` or `<li>` itself, with the component inside it. (#606)
- [react] **`SourceList`, `Citation`, `AttachmentCard`**: an address outside the allowed schemes is no longer a link, so a `javascript:` address no longer runs in the app's page under React 18. A `Source`'s `url` links when it is `http`, `https`, `mailto` or has no scheme, and is shown as text otherwise; an `AttachmentCard`'s `href` links when it is `http`, `https`, `blob`, `data` or has no scheme, and is left out otherwise. For a scheme of your own, draw a `Link`, or open the file with `onOpen`. (#606)
- [react] **`Composer`**: a paste of plain text and HTML whose only files are images goes in as text and no longer calls `onFiles`, as Excel, PowerPoint and OneNote put a picture of the copied text beside it. To take that picture, read the clipboard in your own `onPaste`. (#607)
- [react] **`Dialog`, `Sheet`, `Drawer`, `Menu`** and the other overlays stay open on an Escape whose event was already prevented. If a handler of yours calls `preventDefault()` on Escape and still expects the overlay to close, leave the event alone. (#600)
- [react] **`ListItem`, `Breadcrumbs`**: `href=""` is a link to the current document, as it is on `Button`, `SidebarItem` and `Tag`; before, it drew a plain row or a button. Leave `href` out, or pass `undefined`, where there is no link. (#611)
- [react] **Types**: `MenuItemProps` is a union of `MenuItemButtonProps` and `MenuItemLinkProps`, so an `interface` can no longer extend it: extend `MenuItemButtonProps`, or write a `type` with `&`. `ComponentProps<typeof SpanChart>` is a union too; `SpanChartProps` is still the time form. (#623, #35)
  ```diff
  - interface RowItemProps extends MenuItemProps { count: number }
  + interface RowItemProps extends MenuItemButtonProps { count: number }
  ```
- [react] **Tests that look for words or roles**: charts write a negative number with the minus sign (−), not a hyphen; `Pagination` draws the gap as three dots, not the character "…"; a queued `AttachmentCard`'s state and size are separate elements; and `ApprovalRequest` and `QuestionRequest` hold a `role="alert"` element from the start, empty until there is an error. Update tests that match the old text, or that take any `role="alert"` for an error: check its words. (#605, #609)
- [a2ui] `A2uiSurface` draws nothing until the agent has created its surface, and nothing again once it is deleted; `A2uiSurfaces` has no role or name while it holds no surface, except while it has the focus. Put a placeholder, or a style that must stay, on an element of your own. (#605)
- [a2ui] `useA2ui` refuses a message with more than 100,000 values (or more than 20,000 besides the text, numbers and nulls in a list's records) and reports it through `onReport`. A `Table` of 5,000 rows with 18 fields still fits the message limit; for more, have the agent fill the data model over several `updateDataModel` messages. (#684)
- [a2ui] `A2uiWords` has a new required key, `scrollList`: add it to a full dictionary, or type one that overrides only some words as `Partial<A2uiWords>`. A filterable `ChoicePicker` also says "No matching options" in a `role="status"` element, so `getByText` finds the words twice: find the status by its role. (#605)

### Added
- `DataTable` columns a reader can resize: `resizable` and `minWidth` on a column, and `columnWidths`, `defaultColumnWidths` and `onColumnWidthsChange` on the table. A column is dragged by its end edge in the header; pressing the grip opens a panel with the width, two steps and a reset, which the keyboard reaches too. (#32)
- `DataTable` rows that open to show details across the table: `renderDetail`, `canExpand`, `expanded`, `defaultExpanded`, `onExpandedChange` and `labels.detail`, also in a table of thousands of rows. (#31)
- `DataTable` column `width: 'auto'`: as wide as the column's widest content on one line, over every row given. A table that shows such a column draws all its rows (no virtualisation). (#378)
- `DataTable` column `meter`: a bar, the number and short secondary text on one line, lined up across the rows, with `min`, `max`, `tone`, `format` and `secondary`; sorting, copying and CSV follow it; the types `ColumnMeter` and `ColumnMeterContext`. (#563)
- `DateTimePicker`: a date and a time in one field, with the calendar and the time wheels side by side, or as Date and Time tabs in a narrow window. Its value is a wall-clock string (`YYYY-MM-DDTHH:mm`) with no time zone; `min`, `max` and `minuteStep` bound it, and `toDateTimeString()` writes one from a `Date`, in a server component too. (#36)
- `DatePicker`, `DateRangePicker`, `TimePicker` and `DateTimePicker`: `clearable` shows a Clear button in the panel when there is a value, and `onClear` is called when it is pressed (`onChange` is not). (#607)
- `Grid`, `GridItem` and `Container`: equal columns, as many as fit (`minColumnWidth`) or a set number per width (`columns`, a number or `base`, `sm`, `md`, `lg`), items that span several (`span`), and a centred page width with its padding (`maxWidth`, `padding`, `safeArea`). The counts follow the nearest `Container`'s width, or the window's, in CSS alone. (#37)
- `Heatmap`: values by two categories, coloured in five classes on a `sequential` or `diverging` scale, with `center`, `domain`, a scale for each column (`scaleBy="column"`) and the values written in the cells where they fit. (#34)
- `TransitionGraph`: a graph of counted steps, such as how an agent's requests or an order's steps followed one another, with unused and unexpected edges marked, `kinds` in a legend and nodes that can be chosen (`selectable`). (#546)
- `SequenceChart`: messages between lifelines in order, such as requests through a proxy, with replies dashed, unrecorded messages marked, lifelines in groups, exchanges that can be chosen (`selectable`) and `maxHeight`. (#561)
- `SpanChart` `axis="value"`: ranges of numbers, such as price bands, in place of times, with a numeric `start` and `end` on each item and `valueFormat` to write them; the types `SpanValueChartProps`, `SpanValueItem` and `SpanValuePart`. (#35)
- `SpanChart` item `parts`: stretches of a bar in another kind's colour, such as a model call's wait for its first response, listed in the tooltip, the table and the bar's description; the type `SpanPart`. (#527)
- `BarChart` `valueLabels`: each bar's value at its end, upright or horizontal. No labels are shown on a stacked chart, or where any label would not fit. (#381)
- `MenuItem` with `href` (and `target`, `rel`, `download`) is a link, with a link's own context menu, middle click and modifier keys. (#623)
- `ChoiceList` `columns` (the most columns its options flow into, each at least `--sg-choice-min-width`, 160 px, wide), `density="compact"` and `variant="cells"`, each option a rounded cell of its own. (#564)
- `dataAttributes`, `data-*` attributes such as a test's hook, on the items of `SegmentedControl`, `ChipGroup`, `Tabs`, `Select`, `Combobox`, `KeyValueList` and `TreeView`, on a `Select`'s groups and on a `TabBar`'s `Tab`; `chooserDataAttributes` on a column, for its checkbox in a `ColumnChooser`; the type `DataAttributes`. (#568, #676)
- `Stepper` `disabled`; `List` `titleLines={2}`, a row's title on two lines before its ellipsis; and `locale` on `Pagination`, `Meter`, `Stat` and `Timeline`, for the built-in words of one component. (#565, #607)
- CSS variables: `--sg-toaster-inset`, which an app sets to keep toasts clear of a bar at their edge; `--sg-scroll-lock-gap`, the width of the scrollbar a modal has hidden, for an app's own fixed bar to read; `--sg-list-inset`, how far in a plain `List`'s text sits; `--sg-depth-thumb`, the edge and shadow of a `Slider`'s thumb; and the heatmap's scales, `--sg-chart-seq-1` to `-5` and `--sg-chart-div-1` to `-5`, each with its `-ink`. (#600, #34, #608, #609)
- Built-in words for the new components and parts, in English and Korean, which a theme's `messages` can replace. (#31, #32, #34, #36, #546, #561)
- `@satin-glass/react/controls` exports `SpinnerProps`, `BadgeProps`, `BadgeAnchorProps` and `ProgressProps`, as the root entry does. (#607)
- `@satin-glass/a2ui`: `label` on `A2uiSurface` and `A2uiSurfaces` names the region, for a page that draws several (one per message, say). (#605)

### Changed
- High contrast follows the nearest theme, or the system's setting where there is no theme, and a default theme inside a high-contrast one keeps its own look. An app's single-class CSS rule now wins over the high-contrast look as it did over the default one: check your overrides there. (#608)
- High contrast is easier to read: tinted and neutral buttons, unchosen chips, pill tabs and citation pills are outlined; disabled buttons and chips keep their text undimmed, with a dashed edge; `PageControl`'s dots are opaque; glass has an even rim; `Meter`, `BarMeter` and `IntervalPlot` have clearer marks, the last two in forced colours too; and the focus ring of text fields, `Select` and a glass search field takes the focus colour. (#600, #605, #608)
- Tinted buttons and chosen things (chips, combobox values, an attached sidebar's current item, a log's current match) have a firmer tint, `--sg-accent-on-soft` is a little darker in the light theme, `Avatar` initials are calmer in the dark one, and a `Slider`'s thumb is clearer in the light one. (#608)
- `Breadcrumbs` in a narrow space: the levels share the width evenly and keep about three characters of each name, and levels that still do not fit go into the "…" menu, whatever `maxItems` says (`maxItems={0}` still never folds). A rich `label` is drawn a second time, out of sight, to be measured: keep an `id` or a `ref` out of it. (#600)
- `DataTable` column titles wrap between words only, in Korean too, and a word too long for its column ends in an ellipsis instead of breaking. (#600)
- With a `Dialog`, `Sheet` or `Drawer` open, Tab goes from its last control to the buttons of the toasts shown over it, and on to its first; no key led to them before. (#605)
- `Drawer`: a mouse or a pen drags a side drawer only by its header, so that text in its body can be selected; a touch still swipes it from anywhere. (#602)
- `Sheet`, `ActionSheet` and `Drawer` sit 12 px from the screen's edges, not 8; every toast is 400 px wide, or as wide as a narrower screen allows; and an adaptive `Sheet`, centred from 900 px, has no grabber and does not drag. (#609, #611)
- `Composer` shows a built-in placeholder, "Type a message", when it has neither a visible `label` nor a `placeholder`; `placeholder=""` shows none. (#607)
- `ThemeProvider` treats a `theme` with the same settings as unchanged (`tokens` and `messages` compared by identity), so `theme={createTheme(…)}` written inline no longer renders every component that reads the theme again. An app that changes a `tokens` object in place must pass a new one. (#606)
- `ChoiceList`: right to left, the left and right arrow keys swap, as in `SegmentedControl` and `Tabs`. (#564)
- `SplitView` drops the dragged size when `sidePlacement` moves the side pane to the other axis, and its grip is three dots. (#602, #611)
- Charts: a tooltip opened by a pointer stays clear of the pointer's path along the chart; `LineChart` with `area` or `zero` puts zero on the axis for values below zero too, and its fill closes there; `BarChart` labels every category when the labels fit, always labels the last one, and keeps a dense group's bars from disappearing; `ScatterChart` keeps the other points at 55 % opacity, not 35 %, while some are picked. (#604, #605, #608)
- `DiffView`, side by side, shows − or + beside each side's text instead of one mark at the far left; a wrapped line runs on at its own indent, and a rule parts neighbouring changes of several lines. `LogView` is 308 px high by default, not 320, so that the top line is whole. (#609)
- `StatusBar`: in a bar narrower than 480 px whose items do not all fit, a `StatusButton` with an icon shows the icon alone; one with an icon and words has a `title` at any width. In a `FilterBar`, a `Combobox`'s chips that do not fit give way to their count. (#610)
- A pressed toggle button draws its fill 1 px inside its box, so it no longer looks larger as it comes on; one that an app gives a border of its own narrows by 2 px when pressed. (#608)
- A tinted button among a toned `Banner`'s actions takes the banner's tone, not the accent; `Glass variant="clear"` with a `tint` mixes it into the clear fill, so white text stays readable. (#600)
- Motion: chart bars grow without passing their value; a `NavigationStack` page swings less; the scrim leaves together with its panel; `Accordion`, `Thinking` and the agent blocks unfold from the heading, first line first; lists as wide as their field no longer swing past its sides; a `Tabs` panel fades in faster. (#610)
- Smaller layout changes: an attached `AppBar` with nothing at its start begins its title 16 px in; pill `Tabs` lie in one groove; `TimeWheel` is at least 184 px wide, not 216; `ToolCall` with `wrap` puts `trailing` after the summary; `AttachmentCard` keeps a long name's last three letters beside its extension; and actions, numbers and checkboxes in `Message`, `SourceList`, `KeyValueList`, `AvatarGroup` and `TreeView` line up. (#609, #611)
- `DataTable` on its own is 61 kB (minified and gzipped, React excluded), from 26 kB, for its new options. (#718)
- Less work on each update in `LogView`, `SpanChart`, `ToolCall`, `BarChart` and `AppBar`, and in `@satin-glass/a2ui`'s tables. (#606)
- `@satin-glass/a2ui`: a `Slider` with no `steps` between whole bounds more than 1 apart moves in whole numbers, so a rating from 1 to 5 writes 2, not 1.96; an agent's regular expression is refused when it would be slow, which includes some accepted before, such as the unanchored email `[^@\s]+@[^@\s]+`; and labels, borderless buttons and a `DateTimeInput`'s two fields line up. (#600, #604, #606, #609)

### Fixed
- Modals: the focus stays inside when the focused control is removed, and returns when a script moves it into the hidden page; the content's own Tab handler goes first, and Tab reaches editable text, a `<summary>`, an `<iframe>`, a player and a control with `position: fixed`; and the page's scrolling stops where the root element has its own `overflow`. (#600, #602, #605)
- Toasts no longer move sideways when a modal hides a scrollbar that takes room, nor cover the controls at the top of a `MediaViewer`. (#600, #620)
- A `Sheet` or `Drawer` swiped away goes back to rest when the app keeps it open; a `Drawer` reverts a height change the app refuses, and its drags follow a `side` or `resizable` changed while it is open. (#602, #607)
- An open `Menu`, `Popover`, picker or `Tooltip` follows its anchor through a scroll, a resize or a layout change, and takes another `placement` while open; a `Tooltip` closes once its trigger is out of sight or it is disabled. (#602, #603, #607)
- A drag no longer hangs when the press starts the browser's own drag and drop, from selected text, a link or an image, in a `Sheet`, a `Drawer`, a `TabBar`, a `SegmentedControl` or a `MediaViewer`. What an app marks `draggable` still drags. (#702, #703)
- `DataTable`: a column with no `render` shows a date instead of throwing, and true or false instead of a blank cell; a cell with several controls can be used from the keyboard; the tab stop follows its row through sorting and filtering; a table inside a cell keeps its own keys and text size; and in WebKit a table of thousands of rows, scrolled to its end by a script, comes to rest. (#600, #605, #609, #716)
- `DataTable`: right to left, frozen columns stay in place and the arrow keys go to the cell on their side; and under a grouped header, the header cell of a column shown again sticks in its own row. (#580, #604, #607)
- `TimePicker` takes the row a wheel is still turning to when it closes; `Wheel` never lands on a disabled row, keeps a clicked row through a change of its list, carries quick key presses on, and keeps its lens's pace at a low frame rate. (#600, #603, #610, #666)
- `RangeCalendar` and `DateRangePicker`: a range is not completed from a first day that has since been disabled, and one the app refuses is not left on show; the pickers stay inside a low window, such as a phone on its side. (#602, #603, #610)
- `Combobox`: a press on a group heading, a gap or the list's scrollbar no longer closes it or drops the typed text, and the match is marked on the right characters in decomposed Hangul and after "İ"; `Select` keeps its active option when the options change while it is open. (#603, #606, #607)
- `Slider` and `Stepper` keep a `step` finer than six decimal places; a controlled `Stepper` does not count past a value the app leaves unchanged, and a held press stops when a context menu opens, a `fieldset` is disabled or the window loses the focus. (#565, #603)
- `Slider` and `Progress` show their value in the HTML a server sends; `TextField` and `SearchField` show the clear button for text the browser restored; `Avatar` shows the initials for an image that failed before hydration; and a `Progress` with a `max` of 0, or a value that is not finite, is indeterminate. (#603, #606)
- `SegmentedControl`, `TabBar` and `Tabs`: the indicator is placed when items load late and stays on its item when another changes, a press let go outside no longer leaves it following the mouse, and `Tabs` picks the first enabled tab when none holds the value. (#602)
- `NavigationStack` and `NavigationPage`: after a keyboard push the focus ring shows whole on the large title; going back sends the focus to the page's title when the control that opened the page is gone; and a stack hidden in the middle of a swipe can still be used. (#600, #602, #605)
- `MediaViewer`: a swipe goes on through an image loading or a resize, a zoomed photo stays inside its bounds, two taps zoom back out by touch, the browser's shortcuts work while it is open, and with a single item the app's actions stay at the bar's end. (#603, #605, #710)
- Charts: Escape closes a tooltip the pointer opened, wherever the focus is, and the pointer can move onto it; a moving axis's ticks fade out at the plot's edge; a series hidden in the legend shows when it is the only one left; `Sparkline` draws a value that is not finite as a gap; `DonutChart` keeps its slices right when labels repeat; and in a crowd of close bars a press reaches the `SpanChart` bar under the pointer. (#600, #604, #605)
- `Accordion`: a section hidden while it opens is whole when shown again, follows content that grows as it opens, and no longer jumps when taken out and brought back; `Timeline` no longer throws when its current step is removed. (#602, #604, #610)
- `MessageList`: Page Up after End goes one page up from the end, and a press on the scrollbar whose release the page never hears no longer stops the list following new messages. `LogView` searches again when a line in the middle is rewritten. (#603, #604, #605)
- `ApprovalRequest` and `QuestionRequest` announce an error to a screen reader when it appears, and again when a retry fails. (#605)
- `Menu` and `ContextMenu`: a disabled `MenuItem` no longer runs its `onClick`, a pinch no longer opens a context menu, and a `ContextMenu` around a `<tr>` hydrates. (#602, #605, #606)
- A 0 shows in its place in the slots of `Accordion`, `ListItem`, `ListSection`, `Meter`, `Stat` and `TimelineItem`, and in a source's `date`, where it was bare text or missing. (#600)
- `Pagination` with a `pageCount` that is not whole, `HoverCard` with a child that changes, `KeyValueList` without a `ResizeObserver`, and `AttachmentCard` and `Composer` with a locale `Intl` refuses no longer throw or show nonsense; `Skeleton` applies `height` to each of its lines; `Stat` reads "+0%" as no change; an empty `error` on a field is no error; and `useImageTint` drops the colour of an image taken away. (#602, #603, #604, #607)
- Right to left: the spacing in search fields, chips, banners, toasts and `Select`, the labels in `Menu` and `ActionSheet`, the arrow keys in `Calendar`'s month and year grids and the way a `Tabs` panel slides in are mirrored. (#607)
- `@satin-glass/a2ui`: `Text` keeps dates such as "2025. 12. 17.", names with underscores and "2 * 3 * 4" as written, and long runs of brackets no longer freeze it; an envelope that cannot be read, an icon name such as `__proto__` or an `allowUrl` that throws no longer takes the surface or the feed down; and the check for slow regular expressions no longer lets one through behind `[]`. (#600, #606, #607)
- `@satin-glass/a2ui`: `Tabs` keeps the selected tab as the agent changes its tabs, a `DateTimeInput`'s limits are worked out in its value's own offset, a horizontal `List` scrolls by the keyboard in Safari too, a `Modal` behind a labelled `Icon` opens from the keyboard, and a table is measured again when only its weights change. (#604, #605, #606)

### Docs and tooling
- The gallery has demos for the new components and options, shorter descriptions in both languages and tidier phone layouts; the reference lists options and roles it had left out, and explains that a `Banner` is not for clear glass and how to keep toasts clear of a `ComposerDock`. (#600, #608, #609, #610, #611, #687)
- The tests wait for the conditions they check instead of set times, `test:changed` and `e2e:affected` pick more exactly what a change reaches, and the e2e runner fails when it would run no suite. (#568, #612)

## 0.10.0 — 2026-12-16

A split view whose side pane folds into a sheet and collapses, a status bar, a tree view, a diff view and a span chart for an agent's run, tags that link, built-in words in any language through the theme, plain functions a server component can call, a ref and an app's attributes on nearly every component, open shadow roots, the Satin catalog for `@satin-glass/a2ui`, and fixes from an audit of the packages (#395, #460).

### Breaking changes
- [react] **`MenuItem`, `ActionSheet` actions, `ListItem`, `Text`**: the type of `tone` no longer takes `'default'`, deprecated in 0.9. Use `'neutral'`, or leave the option out; at run time `'default'` still draws the plain tone. (#460)
  ```diff
  - <Text tone="default">Saved</Text>
  + <Text tone="neutral">Saved</Text>
  ```
- [react] **`DataTable`**: a row's checkbox is named after its row, the built-in words and the row's header cell (the first column shown) in the language's order ("Select row Alice", "Alice 행 선택"), not the plain "Select row" ("행 선택"). Find a row's checkbox by its new name, or name it yourself with `labels.selectRow`, which may now return `undefined` or a blank string for the built-in name. (#395)
- [react] **`DataTable`**: an app's `aria-describedby` goes on the `grid` table, beside its `aria-label`, not on the box that scrolls around it. Read it from `role="grid"`; to describe a region around the table, wrap the table in an element of your own and describe that. (#407)
- [react] **`SearchField`**'s `search` landmark is named after its field (an app's `aria-labelledby`, else `aria-label`, `label` or the built-in word), so `getByLabelText('Search')` finds two elements. Use `getByRole('searchbox', { name: 'Search' })`; `landmark={false}` leaves the landmark out. (#395)
- [react] **`TabBar`** leaves the up and down arrows to the page, as a horizontal tab list should, so they scroll the page instead of selecting a tab. Use Left and Right; update tests that step a tab bar by Up or Down. (#389)
- [a2ui] The default URL policy loads an agent's media (image, video, audio, poster) only from the page's own origin and from `data:` media URLs, no longer from any https origin, and requests images with no referrer. Allow another origin, such as your CDN, with `allowUrl` on top of `defaultAllowUrl`, as `@satin-glass/a2ui`'s README shows. (#460)
  ```diff
  - useA2ui({ onOutbound })
  + useA2ui({ onOutbound, allowUrl: (url, use) => url.origin === 'https://cdn.example.com' || defaultAllowUrl(url, use) })
  ```
- [a2ui] `A2uiWords` has five new required keys (`loading`, `rowsShown`, `up`, `down`, `noChange`): add them to a full dictionary, or type one that overrides only some words as `Partial<A2uiWords>`. `Diagnostic.code` has four new cases (`invalid-data`, `rows-cut`, `refused-catalog`, `unknown-ref`) for an exhaustive switch to handle. (#407, #408)
- [a2ui] A surface region is named by a hidden span inside it, and its content sits in an inner wrapper (which carries the agent's `lang` when given), so surfaces are no longer the region's direct children and an empty region's `textContent` holds its name. Update selectors and tests that rely on either. (#454)

### Added
- `SplitView` and `useSplitView`: a main pane and a side pane, split from `breakpoint` (900 px of its own width) and below it in a sheet or a drawer the app opens; `sidePlacement`, `variant` (`attached` or `panels`), `resizable` (a separator dragged, moved by the arrow keys or stepped by a press), `collapsed` to fold the side pane away while wide and bring it back at its size, and panes that nest. (#418, #26)
- `StatusBar`, `StatusItem` and `StatusButton`: a 32 px opaque bar along the bottom of an app's shell for state, counts and quick settings, whose items give way with an ellipsis, then scroll. (#27)
- `TreeView`: nested items that open, close and select (one or many), with children loaded as a branch opens (`onLoadChildren`), type-ahead, Shift ranges and `indentGuides` (lines or connectors). (#28)
- `DiffView` and `diffLines()`: rows marked added, removed, changed or unchanged, side by side or in one column by the view's own width, unchanged runs folded with `context`, and glyphs and words as well as colour. `diffLines` compares two texts line by line, in a server component too. (#29)
- `SpanChart`: spans of time on lanes, such as an agent's model calls and tool runs, a lane for it and one for each sub-agent, with running, failed, stopped and skipped marks, elapsed or clock time, kinds in a legend, a "Now" line and bars that can be chosen; only items that ran at the same time stack. (#416, #531)
- `Tag` with `href` or `component` links to its subject: a 24 px target with a chevron at rest, and `target="_blank"` handled as `Link` handles it; the types `TagLinkProps` and `TagComponentProps`. (#547)
- A theme's `messages`: the built-in words in any language, word by word, under a component's own labels; an inner `ThemeProvider` of the same language and script adds its words to the outer one's. `useTheme().messages` gives the theme's words in effect (`undefined` when none are set), and the type `MessagesOverride` lists the keys. Built-in English left on a page in another language is marked with `lang`. (#460)
- `ToolCall`: `wrap`, `trailing` (a few words or a `Tag` after the title), a group's `failedCount`, and `summarizeToolCallStatuses()` for a group's status. (#414, #415, #417)
- `TaskItem` `change` (`added`, `removed`, `edited`) and `previousStatus`, for how a step changed between saved versions of a plan; `TaskList` `labels.change` and `labels.was`. (#412, #413)
- `Tabs` `keepMounted`: each tab's content stays mounted, hidden, once shown, so its state survives switching tabs. (#395)
- `DatePicker`, `DateRangePicker` and `TimePicker` `labelLang`; `MediaItem` `lang` and `referrerPolicy`; `Stat` `deltaMeaning`, and its labels may be elements; a `Source`'s `id` and `lang`. (#407, #408, #425, #460)
- Every component that renders an element (all but `MotionScope` and `Tab`) gives a ref and an app's other attributes to one element of its own (a field's control, an overlay's panel, a chart's figure, `DataTable`'s scrolling box …); an app's `onClick` and `onKeyDown` run first and `preventDefault()` stops the component's own. The roles, names and states a component owns stay its own. New types: `BadgeProps`, `BadgeAnchorProps`, `DividerProps`, `PortalProps`, `ProgressProps`, `SpinnerProps`. (#395)
- Open shadow roots in the same document: inside one, the arrow keys, overlays and their focus return, a press outside an anchored panel, and a form's submit and reset work (`Select`, `Combobox`, `Tooltip` and `HoverCard` not yet). `@satin-glass/core` gains `activeIn`, `isFocused`, `holdsFocus` and `deepActive`. (#460)
- `@satin-glass/core` `pastClosed`: where the focus goes back to past overlays that have closed. (#372)
- CSS variables for a rounded frame: `--sg-splitview-panel-radius`, passed down as `--sg-frame-radius` so that an attached `AppBar`'s end buttons in a panel stay concentric with it, and `--sg-sidebar-radius`, which a floating `Sidebar`'s rows and footer button follow. (#484)
- A console warning when a second copy of `@satin-glass/react` loads in a page, naming what breaks. (#460)
- `@satin-glass/a2ui`: the Satin catalog, `satinCatalogV1` from `@satin-glass/a2ui/satin`, an A2UI v1.0 catalog of `Table`, `Facts` and `Stat`, and of an agent's `Plan`, `Sources`, `CitedText` and `Log`, opted into with `useA2ui`'s `additionalCatalogs`; `timeZone` and `clockOffset` on `useA2ui` and `A2uiProvider`. (#407, #408)

### Changed
- Every package has a top-level `main` and `types` (and `@satin-glass/react` and `@satin-glass/a2ui` a `typesVersions` map for their other entries), so TypeScript's `moduleResolution: "node"` finds the types; every conditional entry in `exports` also gives a `default` condition. (#395, #460)
- The `layout` CSS category now needs `controls.css` and `overlays.css`, for `SplitView`'s narrow sheet. (#418)
- A tap only presses glass in: the light no longer gathers under a finger. Under a mouse or pen it does, as before.
- In forced colours, every control and choice keeps an inset outline in `CanvasText`, what is on or chosen is filled with `Highlight` (a 2 px ring for a segmented control's and a tab bar's drop), and disabled controls are `GrayText`. (#59)
- `CardHeader` wraps its actions onto a row of their own, under the title, when the title's column would be narrower than 112 px. (#548)
- Toasts move inward, at once, where they would cover the top drawer's or sheet's handles or header. (#469)
- A press on a resizable `Drawer`'s grip, without dragging, steps its height through the smallest, the default and the largest; a drag now starts after 4 px. (#467)
- A `Menu`'s type-ahead takes letters typed within 600 ms as one search, and a Hangul consonant finds the syllables it begins, as `Select` and the wheels do. (#395)
- `Stepper` keeps its value within `min` and `max` when it shows and steps from it: with `value={0}` and `min={10}`, the first + gives 11. `Slider` and `Stepper` take a `step` that is not a positive number as 1. (#395)
- `DataTable`'s selection checkboxes belong to no form, so resetting a form around the table leaves the selection as it is. (#395)
- The table rules no longer use `!important`, so an app can restyle the check, group, empty and busy cells under `styles.layer.css`; the few `!important` declarations left are described in [Getting started](https://webispy.github.io/satin-glass/reference/?lang=en#/guide/start) (in 0.10.0, they were in the README) and listed in [`css-allowlist.json`](https://github.com/webispy/satin-glass/blob/main/packages/core/test/css-allowlist.json). (#460)
- `@satin-glass/a2ui` takes any A2UI 0.17 patch release as a peer (`~0.17.0`). (#395)

### Fixed
- A server component can call the plain functions (`createTheme`, `tableToCSV`, `niceTicks`, `pageWindow`, `toISODate`, `toTimeString`, `describeWeekdays`, `meterTone`, `summarizeToolCallStatuses`, `diffLines`): they are built without `'use client'`. `createTheme({ locale })` in a Next.js root layout failed `next build`. (#460)
- The focus goes back to the right place when a menu open in a `Dialog` outlives it (the `Dialog` closed, unmounted, or closed while an `<Activity>` hides it), and when an outer `Dialog` reopened from another button while hidden closes; a press in Safari still counts when a hidden overlay is shown again. (#358, #372, #435, #439)
- `Checkbox` and `RadioGroup` go back to their defaults on a form's reset. (#395)
- A controlled `TextField` no longer throws "Maximum update depth exceeded" under fast typing; an edit the app refuses no longer leaves the clear button on an empty field, and a value of 0 counts as text. (#562)
- A callback or value an app passes takes effect when its render commits, so a render React throws away (a suspended transition) no longer changes what a shown component calls or acts on. (#488, #498, #521)
- A `TaskList` or `Timeline` row opens to its content's height when that changes on the way, and an app's inline style on the row stands. (#387)
- A held `Stepper` press is announced once, where it stops, not at every number it passes. (#395)
- `ContextMenu` lifts a copy of the item's nodes, without its ids, names or focusable controls and with its fields' current values, instead of its markup. (#395)
- A chart's table for screen readers has no empty header cell; a grouped `ScatterChart`'s group column reads "Series". (#395)
- `DatePicker`, `DateRangePicker` and `TimePicker` join an app's `aria-describedby` with their own instead of overwriting the app's; an app's `className` is added to `VisuallyHidden`'s and `CardMedia`'s own; `Popover` given a ref keeps its own in React 19. (#395, #452)
- A titled `ToolCall` hydrates without a warning where the server and the browser cut its name differently. (#429)
- A `Drawer` grip press held through a close and a reopening no longer steps its height on release, and closing a `Drawer` mid-resize cancels the resize. (#469, #493)
- `Wheel`: in Firefox, a notch whose event and scroll reach the page out of step still squeezes and pops the lens.
- `LogView` draws a frame whose last line is `Number.MAX_SAFE_INTEGER`. (#408)
- `@satin-glass/a2ui`: the agent's words and the session's words are each marked with their own language in portalled pickers, viewers and dialogs, in check messages, on a cropped image's opener and in a surface's name; a single picker reads the agent's description. (#425, #451, #452, #453, #454)

The docs site's gallery has a form example and an agent workspace example (with full screen and a floating composer), demos for each new component, and an "Inside a shadow root" demo in the edge-case lab; the reference has a Forms guide; the A2UI page shows the Satin catalog with live demos; on a phone, the introduction keeps its header links instead of a menu; the sidebar sits a layer above the header, out of its shadow; heading order and landmark names are fixed. (#30, #395, #407, #408)

Tests and tooling: the e2e suites, all but the timing and performance scripts, run under Playwright Test (#60) and find controls by role and hook rather than by the docs' Korean words (#39); visual baselines cover the header, the display settings and the overlays (#38); a suite checks the 24 px target-size floor (#508); axe fails on every impact, scans overlays while open, and scans every reference page each night; the performance suite left `pnpm e2e` for `pnpm perf` (#253); CI checks that every workflow's run steps parse as bash (#428) and builds a Next.js app with the packed packages (#460).

## 0.9.0 — 2026-12-10

Components for an agent's work (tool calls, a task list, approval and question requests, cited sources, versions of an answer, a streaming log), a single-choice chip group and a status dot, tables that copy, export and fit their columns, horizontal bar charts, required choice fields, overlays that always stack in the order they were opened, a minified stylesheet, and `@satin-glass/a2ui` published with the other packages.

### Breaking changes
- [react] **`Dialog`** is a `dialog` unless `role` says otherwise (it was an `alertdialog`). Set `role="alertdialog"` on a confirmation that needs an answer at once, such as deleting; 0.8 already takes it, so it can be set before upgrading. (#419)
- [react] **`Card`** renders one native control or none: a plain card is a `div` or the container tag `as` names (`article`, `section`, `li`…) and takes no `onClick`; `interactive` is a `<button>`; `href` is an `<a>`, and `component` takes a router's link. `as` no longer takes `"a"`, `"button"` or a component, and `interactive as={X}` is gone: use `interactive`, `href` or `component`. (#303)
  ```diff
  - const OrdersLink = (props: object) => <RouterLink to="/orders" {...props} />;
  - <Card interactive as={OrdersLink}>Orders</Card>
  + <Card component={RouterLink} to="/orders">Orders</Card>
  ```
- [react] **`ListSection`**'s header is an `h2` (it was an `h3`). Pass `level={3}` for the old element. (#303)
- [react] **`AppBar`**'s large title is an `aria-hidden` `div`, no longer an `aria-hidden` `h2`: the bar's own heading names the page. Update selectors or tests that find it as an `h2`. (#303)
- [react] **`Toaster`**: toasts no longer carry `role="status"` or `role="alert"` each; one pair of hidden live regions per `Toaster` announces them, so find a visible toast in the notifications region, or by its text. A toast with an `action` and no `duration` now stays until it is dismissed: pass a `duration` to keep it timed, and make its action reachable another way too. Every toast has a dismiss button. (#311)
- [react] **Accessible names**: a `WeekdayPicker` day is named by its label, then its full name when they differ ("T (Thursday)", "화 (화요일)"), not by the full name alone. Update tests that find days by exact name. (#303)
- [react] **`Slider`, `SegmentedControl`, `PageControl`**: an app's `onKeyDown` runs first and no longer replaces the component's keys; call `preventDefault()` to stop them. (#395)
- [react] **`TextField`, `Checkbox`, `Radio`**: an app's `aria-describedby` is joined with the component's own, the app's ids first, instead of replacing it. Update tests that check an exact `aria-describedby`. (#395)
- [react] **`Wheel`** (and `TimePicker`'s wheels): Up and Page Up raise the value and Down and Page Down lower it, as a spin button's do, and Home and End go to the lowest and highest values. On a column that counts up, that reverses the arrow keys. Update tests that step a wheel by key. (#301)

### Added
- `ToolCall`: a row for a call an agent made to a tool, with its status, name, `title`, `icon`, main argument, running clock or time taken, and its input, output or grouped calls in a disclosure. (#19, #376, #377)
- `TaskList` and `TaskItem`: an agent's plan, each step with its live state and time, selectable with `onClick` and `selected`; titles wrap unless `wrap={false}`. (#21, #376, #380)
- `ApprovalRequest` and `QuestionRequest`: a card where an agent waits for an approval or an answer, folding into a short record once the app gives back the `decision` or `response`. (#20)
- `StatusDot`: a 12 px mark for a row's state, each state with its own shape (`idle`, `running`, `done`, `failed`, `waiting`, `skipped`, `stopped`, `unknown`); named by `label`, otherwise hidden. (#127, #376)
- `HoverCard`, a preview on hover or focus that a press pins; `Citation`, a numbered source chip in the text with a card; `SourceList`, the numbered sources under an answer. (#22)
- `VariantPager`: previous and next between versions of an answer, for a `Message`'s actions. (#24)
- `LogView`: long, streaming monospace output that follows its end, with line numbers, wrapping, search, copy and windowed rows. (#25)
- `ChipGroup`: chips that choose one of many, a radio group with a caption, keyboard and form support. (#126)
- `DataTable`: `copyable` copies the selected or focused rows as text, and `tableToCSV()` writes what the table shows as CSV (columns gain `headerText` and `textValue`); columns take `grow` and `wrap`; `rowState` can return `highlighted`. (#33, #128)
- `BarChart` `orientation="horizontal"`: a row per category with its full name beside the bars. (#129)
- `Select`, `Combobox`, `DatePicker`, `DateRangePicker`, `TimePicker` and `ChipGroup` take `required`, `requiredMessage` and `form`, and go back to their default on a form's reset. (#395)
- `Accordion` `variant="inset"`; `ComposerDock` `keepAbove`, to keep an alert above the card while "Jump to latest" shows. (#221, #375)
- Heading levels: `level` on `AppBar` (default 1), `NavigationPage`, `ListSection` (default 2) and `EmptyState` (none by default). (#303)
- `ColumnChooser` `placement`. (#303)
- `ErrorIcon`, a circle with an exclamation mark, for what failed; the CSS variable `--sg-badge-rim`. (#252, #303)
- `styles.min.css` in `@satin-glass/core` and `@satin-glass/react`: the stylesheet minified, with a source map (294 kB, 45 kB gzipped; `styles.css` is 457 kB, 99 kB gzipped). (#395)
- `@satin-glass/core`: the order of nested overlays for a library of its own (`createLayerOrder`, `setLayerOrder`, `pushLayer`'s `order`), and `openedInside`, `openedIn`, `wayBackIn`, `modalCover`, `heldAbove`, `closeHidden` and `trapFocus`'s `from`. (#104)
- `@satin-glass/a2ui` is published with the other packages, still experimental: its options may change in a minor release. It advertises A2UI v1.0 and v0.9.1. (#62)

### Changed
- What failed is drawn with `ErrorIcon` instead of the warning triangle: a failed attachment, a message not sent, earlier messages that did not load, a danger `Banner` and a danger toast. Pass `icon={<AlertIcon />}` on a `Banner`, or `icon: <AlertIcon />` on a toast, to keep the triangle. (#252, #311)
- A plain or neutral `Button` or `IconButton` with `aria-pressed="true"` has a pressed look: the strong fill, an inset line and text in the label colour. (#382)
- `MenuItem`, `ActionSheet` actions, `ListItem` and `Text` call their plain tone `'neutral'`; `'default'` is still accepted, deprecated, and will leave the types in 0.10. (#395)
- `@satin-glass/react` and `@satin-glass/core` depend on their sibling packages with a caret range (`^0.9.0`), not an exact version, so a package manager can share one copy; nightlies stay exact. (#395)
- Focus rings stay at 3:1 on glass and photos: a focused menu or action sheet row and `MediaViewer`'s buttons lie on an opaque plate; `DatePicker` cells, the wheel, `TabBar` and a floating `Sidebar` draw the ring between two bands; the option `Select` and `Combobox` move to by key is ringed; `Stepper` and a loading `DataTable`'s focused row keep their ring. (#286, #355)
- `PageControl` dots are 24 px apart and no longer shrink; a danger `Badge` has a rim in dark themes; an empty checkbox or radio darkens its ring under the pointer; `DataTable` fades its end edge where columns wait; a disabled tab dims to 0.42; with reduced transparency, `AppBar` `transparentAtTop` stays clear at the top. (#303)
- `EmptyState`'s icon stands alone, without its 52 px circle, at 32 px (24 px when small). (#303)
- `Message`: a user's bubble uses the chat type size (15/22), and a user message's actions keep to its end when they wrap. (#24, #302)

### Fixed
- Overlays stack in the order they were opened: one opened inside another is always above it (for Escape, painting, the hiding of the rest from screen readers and the focus), also when both mount together or `<Activity>` shows them again, and an overlay `<Activity>` shows again resumes without its entrance, its focus back where it was. Copies of `@satin-glass/core` in one app share one overlay stack. (#104, #395)
- The focus goes back to the right place when an overlay closes: past an `autoFocus` field inside it, an opener in an overlay that closed with it, or a menu that went with it. While a modal overlay closes, neither its scrim nor its panel takes a press or the focus. (#290, #291, #307, #308, #368, #369)
- `Wheel`: a turn of the mouse wheel is no longer pulled back a row on a slow device. (#299)
- an empty `TimePicker` keeps its placeholder while open until a wheel moves; `ActionSheet` brings its heading back with the first action reached by key; `ContextMenu`'s child names its keys (`aria-keyshortcuts`); `VisuallyHidden` text no longer lands outside a scroll area; `Stat`'s skeletons have a skeleton's corners. (#301)
- `Composer`: removing an attachment hands the focus to its neighbour and the other cards slide into place; `ComposerDock`'s chips and "Jump to latest" no longer overlap; a failed load keeps `MessageList`'s focused button in view; `AttachmentCard`'s chevron is centred. (#302, #312)
- Right to left, the arrow keys of `SegmentedControl`, `TabBar` and `Tabs` follow the drawn direction. (#62)
- A `Tooltip` or `HoverCard` keeps its trigger's ref in React 18, callback refs given to a component run their React 19 cleanup, `Avatar` and `StatusDot` take a ref and an app's attributes (so a `Tooltip` works on them), and an `IconButton` or `TabBarAction` inside a `Tooltip` shows one tooltip. (#395)
- `BarChart` spaces its labels by the widest name, so long names no longer run into each other. (#129)
- A `Switch` no longer flashes its old colour as it toggles in Chrome. Its rail is drawn by `::before` and `::after` now, not by `.sg-switch`'s background: recolour it with `--sg-groove` and `--sg-accent`. (#361)

The docs site's reference gives every public export an entry (components, types, hooks and functions, each with its import line); a reference entry's links to its demos show their sections' titles; the menu drawer on a phone keeps Tab inside; the gallery has demos for each new component and toggle buttons; the Korean terms are kept as a glossary checked in CI. (#297, #298, #300, #393)

Tests and tooling: the unit tests also run under React 18; a pull request's e2e runs in up to eight jobs; the nightly is published as each Nightly run ends; many timing-dependent suites now wait for states instead of fixed times. (#396, #398, #401)

## 0.8.0 — 2026-12-06

A floating composer dock and a fuller composer, selected and compact list rows, a radio group for menus, anchored panels that keep clear of a phone's keyboard, one scrollbar for every scroll area, and fixes from an audit of every component.

### Breaking changes
- [react] **`ListItem`** with `href` and `onClick` now calls `onClick` on a click, before the link is followed, as `Button` and `Link` do. Drop `onClick` where it must not run. (#270)
- [react] **`Composer`**: `onFiles` is also called, with `[]` and the `DataTransfer`, for a drop that has file items but no files. Check the length before reading `files[0]`. (#196)
- [react] **`Composer`**: Attach now comes before `leading` (in the Tab order too), the control row scrolls on one line instead of wrapping, and `blockedReason` shows on a ledge above the card. Set `controlsOverflow="wrap"` (or `composerControlsOverflow: 'wrap'` in `createTheme`) to keep the wrapping row and the old order. (#251)
- [react] **`MessageList`** is now the containing block of anything its messages place absolutely. Put a menu or popover that must leave the list in a portal. (#255)
- [react] **Accessible names**: a `ChoiceList` option is named by its title alone (its description and `trailing` describe it); a badged `TabBar` tab reads "Saved 3", not "3 Saved"; an empty `DataTable` cell reads "None"; a `ColumnChooser` with hidden columns reads "Columns 8/10", not "Columns8/10". Update tests that find these by exact name. (#125, #268, #270)
- [react] **`PageControl`**: the focus roves on the dots; the group itself is no longer focusable and ignores keys sent to it. Focus the current dot (`aria-current="true"`) instead of the group. (#269)
- [react] **`Tag`, `ListItem`, `ChoiceList`**: icon slots size only an `<svg>` given directly or alone in one `<span>`. Pass the icon so, or size a deeper one yourself. (#131)

### Added
- `ComposerDock`: a `Composer` floating over a `MessageList`, with `above`, `below`, `bottomInset` and `maxWidth`. `MessageList` gains `--sg-messagelist-end-inset` and `--sg-messagelist-frame-radius`, and handles Page Up, Page Down, Space and Shift+Space itself. (#246, #250, #258, #263)
- `Composer`: a notice ledge for `blockedReason`, `attachmentsSummary` and `attachmentsLimit` (a meter of files or bytes); `layout="inline"`; `controlsOverflow`. (#194, #251)
- `AttachmentCard` `status="queued"`, for files that upload when the message is sent. (#194)
- `Thinking` `plain`: a status line in the run of the text instead of a row. (#193)
- `MenuRadioGroup`: single-choice menu items announced as radios. (#118)
- `Popover` `width`. (#132)
- `List` `density="compact"` and `separators={false}`; `ListItem` `selected`. (#124)
- `ChoiceList` options take `trailing` and `plainIcon`. (#125)
- `Breadcrumbs`: a `title` on each level, for the full text of a truncated one. (#133)
- `Badge` `appear`. (#223)
- CSS variables: `--sg-kv-inset` (#195); `--sg-tag-icon-size` and `--sg-list-leading-icon-size` (#131); `--sg-scroll-fade-size` and `--sg-scroll-fade-solid`, for a fade under a floating bar (#201); `--sg-badge-ring` (#269).
- `@satin-glass/core` and `@satin-glass/tokens`: `viewRect()`; `place()`'s `shrink`; an initial velocity for `springTiming()`, `springAt()`, `springDuration()` and `springEasing()`. (#191, #218, #240)

### Changed
- Every scroll area draws one thin, grooveless scrollbar at 3:1 contrast: always in tables, code and conversations, on hover or focus in panels. (#207)
- After a drag on `Sheet`, `Drawer` or `NavigationStack`, a snap-back, pop or dismissal carries on at the finger's speed. (#218)
- `Badge` pops in only when it arrives in an empty slot, not with the page or a route. (#223)
- Disabled fields and `WeekdayPicker` dim to 0.42, as other controls do; `SegmentedControl` greys disabled segments and uses 14 px text on small ones. (#269, #271)
- `Composer`'s controls sit 6 px in; `CodeBlock`'s head buttons and `Drawer`'s close button follow their corners; `Thinking`'s head is an inset row. (#213, #217, #272)
- A rectangle `Skeleton` has a 6 px radius; a link `ListItem` has no underline; `Prose` task boxes use the library's checkbox; a vertical `Divider` outside a row is 1em tall. (#269, #270)
- `DataTable`'s sort arrow sits beside the title, and shows at rest on touch screens. (#268)
- The light focus ring is `#5e6bfd`, 3:1 on grouped pages too; `MediaViewer` draws the dark theme's ring in a light app. (#150)

### Fixed
- Anchored panels are placed in what the reader sees, above a phone's keyboard or in a pinch zoom; a list too tall for either side is capped rather than covering its field; a resize keeps a panel against its anchor. (#191, #240, #271)
- Scroll areas keep the scrollbar off rounded corners, and `Drawer`, `Sheet` and `Dialog` reserve its gutter, so text does not rewrap; vertical scroll areas no longer bounce sideways. (#212, #242, #244, #245, #250)
- Focus: an overlay closed while hidden leaves it in a modal opened meanwhile (#115); clicking blank space in a modal panel keeps it inside; a dismissed `Banner` moves it to the next control and a dismissed toast returns it; `Drawer` puts the first focus in its body. (#272)
- Focus: a menu or popover whose anchor has gone no longer gives the focus to the container Safari focused in place of the clicked button. (#292)
- `Toaster` pauses toasts while hovered or focused, and animates them out when dismissed or displaced; `Dialog` fits the visible screen; a tall `ActionSheet` scrolls; `MediaViewer`'s side buttons stay reachable by screen reader and keyboard on touch screens and narrow windows. (#272)
- Date and time panels close on Tab past their ends; `TimePicker` stays empty when left untouched; type-ahead matches Korean initials. (#271)
- Right to left, `Slider`, `Switch`, `Progress`, navigation arrows and list rows mirror. (#270, #283)
- A `RadioGroup` with no value no longer draws every radio as chosen. (#278)
- `Slider` shows no ring after a mouse press; `PageControl` dots are larger targets and a roving tab stop; `ThemeProvider` switches every colour in one frame. (#269)
- Dragging a `Switch`, `SegmentedControl`, `PageControl` or `TabBar` no longer swipes its `Drawer`. (#211)
- `AppBar` ends a long title before its buttons; `Pagination` goes compact before long counts spill. (#270)
- Charts, meters, `Stat` and `DataTable`: fixes to loading height, labels, tooltips, round ends and announcements. (#267, #268)
- `MessageList` no longer makes the page as tall as its history (#255), keeps "Jump to latest" solid in glass (#192), and scrolls smoothly by wheel, finishing its bounce past the end (#265, #275); a selected `Message` keeps its actions in place (#197).

The docs site is three documents under one header: an introduction, a gallery and a reference with each component's options and spec; pages open at once, read on a phone and explain more briefly; `CardMedia`, `ScrollFade` and `Wheel` have demos. (#203, #206, #210, #266, #271, #284)

Tests and tooling: e2e and CI run only the suites a change reaches; a failing suite runs again; a `parts` suite covers small components; WebKit on macOS nightly; `main` published nightly to npm (`nightly`); releases from GitHub Actions. (#198, #199, #200, #204, #205, #225, #261)

## 0.7.0 — 2026-12-02

Components for a conversation with an agent or a language model (messages, the message list, the composer, attachments, streaming states, rich text and code), new form fields, two-month range calendars and negative bars, with fixes across overlays, charts and bundle size.

### Breaking changes
- [react] **`Tabs`** mounts each tab's content afresh when the tab changes, so state inside a tab is not kept for a return. Hold state that must survive in the app, above `Tabs`. (#121)
- [react] **`ListItem`** with `onClick` or `href` gives its `ref`, `style` and most other attributes to its button or link, not the list item; the `ref` type widens from `HTMLLIElement` to `HTMLElement`. Use `ref.current?.closest('li')` to reach the list item. (#117)
  ```diff
  - const item = ref.current;
  + const item = ref.current?.closest('li');
  ```
- [react] **`Select`, `Combobox`, `DatePicker`, `DateRangePicker`, `TimePicker`, `RadioGroup`**: a non-blank `aria-label` now replaces `label` as the accessible name. A `Select`'s name omits its value and placeholder ("Select…" when unlabelled); an unlabelled picker adds what it shows, or its built-in placeholder ("Select a date", for one). Update tests that find these controls by exact name. (#120)
- [react] **`Button`, `IconButton`**: a `loading` button is no longer natively disabled once hydrated; it keeps the focus and uses `aria-disabled`. Code and tests that expect `disabled` should check `aria-disabled`. (#122)
- [react] **`Menu`, `Popover`**: an open panel whose `anchor` becomes `null` keeps its current anchor instead of closing. Close it with `open={false}`.
- [react] **`TextField multiline`** grows with its text from `minRows` (or `rows`, 3 by default) with no upper bound and no resize handle; it was a fixed 88 px box. Set `maxRows` to cap it. (#7)
- [react] **`BarChart`** draws negative values below a zero line. To keep the old drawing, clamp finite negative values to 0, leaving gaps as gaps. (#156)
- [react] **`DateRangePicker`** no longer takes `autoFocus`, and **`SegmentedControl`** no longer takes `children` (which it ignored). Remove these options. (#11)

### Added
- `Message` and `MessageCopyButton`: one turn of a conversation — the user's bubble, an assistant's open text or a system notice — with author, time, actions and send status. (#13)
- `MessageList`: a conversation's messages in a scroller that follows new ones, with "Jump to latest", loading earlier history, day labels and virtualisation for long conversations. (#12)
- `Composer`: the message input, with an attachment tray, Enter or Ctrl/Command+Enter to send, Send/Stop states, file paste and drop, and IME-safe sending. (#16)
- `AttachmentCard`: a file attached to a message or form, with name, type and size, upload progress, errors and Cancel/Retry/Remove. (#17)
- `Thinking`, `StreamingCaret` and `StreamStatus`: a model's folded reasoning with a timer, a caret at the end of streaming text, and one announcement per answer. (#15)
- `Prose` (and the `sg-prose` class): styles for rich text the app renders, from Markdown, a CMS or an answer, using `Link`, `Code` and `CodeBlock` looks. (#14)
- `Code` and `CodeBlock`: inline code, and a block to read and copy with a label, copy button, optional wrapping and `maxHeight`; no highlighter is bundled. (#10)
- `Link`: a text link with an always-visible underline, `external` and `target="_blank"` handling, and router support through `component`. (#6)
- `NumberField`: a number field in the locale's format, with `min`, `max`, `step`, percent, currency and units, reading input written the locale's way. (#8)
- `KeyValueList`: labels and values for a detail panel, as a description list, with compact density, truncation and per-row copy; plus `CopyIcon`. (#9)
- `RangeCalendar` and `DateRangePicker` take `months={2}` to show two months side by side. (#5)
- `@satin-glass/a2ui` (experimental, not yet published): draws A2UI agent screens (v1.0 and v0.9.1, basic catalog) with Satin Glass controls, in the app's theme and language. (#62)
- `@satin-glass/core`: `pushLayer`'s removal gains `pause(on)`, `trapFocus`'s release `resume()`, and `drag()`'s removal `cancel()`.

### Changed
- `BarChart` stacks positive values up and negative ones down from zero, and animates bars that change sign through the zero line. (#156)
- `TabBar` declares its own `children` (`Tab` elements) instead of inheriting HTML's; API descriptions clarified across components. (#11)
- `Tag` puts its text in a span of its own, `sg-tag__label`. (#123)

### Fixed
- Importing one component no longer bundles unused ones with it (`DataTable` alone drops from 48 kB to 16 kB gzipped).
- Overlays (`Sheet`, `Drawer`, `Dialog`, `ActionSheet`, `MediaViewer`, `Menu`, `Popover`) hidden by `Suspense` or `Activity` no longer keep their focus trap, scroll lock and layer; shown again, they resume as they were.
- `Sheet`, `ActionSheet`, `Drawer` and `MediaViewer` reopened while closing now turn round and end open; `MediaViewer` lets go of a gesture cut short by hiding.
- `Accordion` and `NavigationStack` under React 18 keep hidden content out of the Tab order (React 18 dropped boolean `inert`). (#161)
- `Chip`: a disabled chip now looks disabled and ignores hover and press. (#167)
- `Select variant="filter"`: a long value ends in an ellipsis inside the pill. (#119)
- `Tag`: a long tag stays within its card or cell and ends in an ellipsis. (#123)
- `TextField`: a read-only field no longer shows a clear button.
- `ListItem`: a current row is announced on focus, its `ref` can focus it, and hidden rows hide their separator; link rows take `target`, `rel` and `download`. (#117)
- `Tabs`: content of one tab no longer carries state over to another; focus inside removed content moves to the panel. (#121)
- `Button`, `IconButton`: a keyboard press that starts `loading` no longer drops the focus to the page. (#122)
- `Select`, `Combobox`, pickers and `RadioGroup` can take a longer `aria-label` beside a short visible label. (#120)
- Charts keep moving while another part of the page renders in a transition; `LineChart`'s crosshair dots stay on the lines; `ScatterChart` no longer jumps when data changes during a linear/log switch. (#85)
- `RangeCalendar`, `DateRangePicker` and `Calendar`: the range band keeps its committed tint and follows grid and size changes; picking a shorter month from the 31st keeps focus on its last day.
- Glass with reduced transparency, high contrast or no backdrop filter stays solid and readable at rest and on hover; `sg-reduce-transparency` on a `ThemeProvider` reaches portalled panels.
- `MessageList` keeps the reader's place through size changes the browser has not reported yet. (#165)
- `@satin-glass/a2ui`: long URLs and IDs wrap inside narrow cards.

## 0.6.0 — 2026-11-26

Components for comparing items across several measures (column chooser, multi-value combobox, filter bar, wrapping tabs, scatter chart), a theme locale, a richer sidebar, right-to-left layout and many overlay, chart, table and server-rendering fixes.

### Breaking changes
- [react] **`SidebarSection`** wraps its items and takes its heading as the required `header`: `<SidebarSection header="Library"><SidebarItem …/></SidebarSection>`. Move the heading text to `header` and the items inside; items with no heading go straight into `Sidebar`.
  ```diff
  - <SidebarSection>Library</SidebarSection><SidebarItem>Albums</SidebarItem>
  + <SidebarSection header="Library"><SidebarItem>Albums</SidebarItem></SidebarSection>
  ```
- [react] **`Sidebar`**'s outer element is a `<div>` panel with the `<nav>` landmark inside it. `aria-label`, `aria-labelledby`, `aria-describedby` and `role` still go to the landmark; the ref, `id`, `className`, `style` and other attributes go to the panel.
- [react] **`useBridge`, `glassClass` and `cx` are no longer exported.** Replace `useBridge` with `SegmentedControl`, `TabBar` or `Tabs`; `glassClass` with `<Glass as={…} variant={…} level={…}>` (add `pressable` where it was passed, `light={false}` for the styling alone); `cx` with any class-name helper.
  ```diff
  - <button className={glassClass('regular', true)}>Save</button>
  + <Glass as="button" pressable light={false}>Save</Glass>
  ```
- [react] **The default locale is `en-US`.** Date, time and weekday components and `describeWeekdays` defaulted to `ko-KR`; charts and `DataTable` sorting used the runtime's locale. A Korean app sets `createTheme({ locale: 'ko-KR' })`; standalone `describeWeekdays` calls pass `{ locale: 'ko-KR' }`.

### Added
- `createTheme({ locale })` and `useLocale()`: one locale for dates, numbers, table sorting and built-in words (English and Korean); a component's own `locale` wins.
- `Sidebar`: `attached` (flush, opaque style for dense screens), `header` and `footer` that stay in place; `SidebarItem` `subtitle`.
- `ColumnChooser` and `DataTable` `hiddenColumns`: show or hide columns, grouped like the table's header.
- `DataTable` `columnLines` (`'none'` by default, `'groups'`, `'all'`) and a `locale` option.
- `Combobox` `multiple`: several values as removable chips, with `maxChips`.
- `FilterBar`: a named group of filters with an applied count and a clear button; its controls share the 32 px small control height.
- `Tabs` `variant="pill"`: tabs that wrap onto several lines instead of scrolling.
- `ScatterChart`: points on two linear or log axes, with groups, `highlight`, keyboard stepping and a data table for screen readers.
- `SegmentedControl` `iconOnly`.
- Anchored panels close with the new `CloseReason` `'anchor'` when their anchor leaves the layout or changes.
- `@satin-glass/core`: `inLayerAbove`, `tabFrom` and `canFocus`; `pushLayer` takes `back` and `tab`.

### Changed
- Side-by-side controls share one height scale: `SegmentedControl` 40 px (32 px at `size="sm"`), `Stepper` and `SearchField` 40 px; text fields stay 44 px.
- Generated ids come from React's `useId` (e.g. `sg-field-_5f_R_5f_1_5f_`); give an `id` where a page needs a fixed one, and give each separately rendered root its own `identifierPrefix`.
- Reduced motion and reduced transparency are decided at the nearest `ThemeProvider` that sets them, at any depth; a nested `false` overrides an outer `true` or the system setting.
- `<Glass light>` overrides the theme's `light` setting in either direction.
- `BarChart`: square bases, one rounded top per stack, seams between pieces and narrower bars.
- `Accordion`: heading rows tint edge to edge, with text 12 px in.
- `DataTable`: a fast fling shows still placeholders until scrolling slows.
- `Avatar` without a `name` is decorative; `ActionSheet` takes `aria-label`/`aria-labelledby`; `Badge` takes a `label`.
- `Menu`: Tab closes it and moves on from the anchor; a `Popover` closes on Tab past its last control.
- `MenuItem` with `onClick` still closes the menu and calls `onSelect`; `preventDefault()` keeps it open.
- `Combobox`: a choice the parent takes, and a clear, no longer also report `'restore'` to `onInputChange`.
- `CardProps` with `interactive` takes a button's attributes; its `ref` is an `HTMLElement`.
- The pointer sheen on glass costs far less per frame and looks the same.

### Fixed
- Right to left: anchored panels, tooltips, `DataTable`, meters, tab and segment strips and `NavigationStack` follow the writing direction in every supported browser.
- Server rendering and hydration: matching ids, charts, system theme settings, portals and `Calendar`'s today; calendars and pickers keep calendar days across time-zone changes.
- Overlays: lists opened from a popover no longer close it; focus returns correctly after a dialog opened from a menu, and in Safari; Escape ending an IME composition stays with the field.
- Modal overlays hide the rest of the app from assistive technology even with a live region; focus traps skip inert and hidden controls.
- Anchored panels follow anchors in scrolling, fixed or sticky containers without forced layouts, and close when the anchor is hidden or removed.
- Charts settle after being hidden mid-animation (#82), write small values and fine ticks with the digits they need, and no longer fail on empty or shrinking data.
- `LineChart` breaks the line at missing values, `DonutChart` draws an empty track when empty, and charts' hidden data tables no longer widen narrow pages.
- `DataTable`: virtual scrolling updates within the frame, keeps focus, follows the selection anchor by key and sorts dates by time.
- `MediaViewer`: opens with no `items`, follows a controlled `index`, and keeps the focus when a page button becomes disabled.
- `Divider` and `Slider` no longer collapse to 0 px in centred stacks; `Slider` starts at `min`.
- `Switch` and `Slider` no longer throw, and `PageControl` no longer changes page, when the page changes mid-drag; a `Switch` mounted hidden measures itself when shown.
- `Button` and `IconButton` with `href` render a link; a disabled `Select` or picker no longer submits its value, and disabled pickers are dimmed once.
- `Accordion` nested sections, `Sheet` swipe with `dismissible={false}`, `Select` type-ahead and Tab, `Combobox` refused choices and late options, and `Chip`'s `ref` with `onRemove` work as documented.
- Smaller fixes in `Checkbox`, `Banner`, `Stepper`, `Wheel` type-ahead, `DateRangePicker`, `Calendar`, `FilterBar`, `Pagination`, `TabBar`, `ContextMenu` and toasts.

### Docs
- The docs read in English and Korean, with an API tab and live Usage examples on each component page, new guides, and a model evaluation example.

## 0.5.0 — 2026-11-21

Components for showing and choosing data, flat grooves as a theme option, depth that reads in dark themes, motion that answers the hand, and a consistency pass over every component.

### Added
- `Meter`: a value within a known range, rated by `low`, `high` and `optimum`.
- `AvatarGroup`: overlapping portraits with a +N count, a button with `onMoreClick`.
- `Timeline` and `TimelineItem`: steps and events on a connecting line.
- `Drawer`: a modal panel from any edge, optionally `resizable` when docked top or bottom.
- `Combobox`: a text field whose suggestions narrow as you type, with server search.
- `createTheme({ grooves })`: `'inset'` (default) or `'flat'` grooves.

### Changed
- Dark themes show height by light: lighter surfaces, a lit top edge, darker grooves.
- `Select` and picker triggers are grooves like text fields; filled buttons are flat, and large buttons take the 12 px control radius.
- `Accordion`, charts and the switch's knock move on the theme's springs.
- Overflowing segmented controls, tab bars and tabs scroll with the mouse wheel and pan by drag without choosing.
- Badges take their own fill (`--sg-badge-fill`), calmer in dark themes.
- Modal layers hide the rest of the page from assistive technology.
- `Avatar` shows initials when its picture fails to load.

### Fixed
- `MediaViewer` opens from and closes into the thumbnail as it is cropped.
- Thin, grooveless scrollbars in panels where scrollbars always show.
- Safari returns focus to the pressed control after a layer closes.
- Finished animations no longer leave afterimages in Safari.
- Right to left: navigation stack, bar meter and selection indicators.
- Disabled chosen items no longer take `SegmentedControl`, `TabBar` or `Tabs` out of the Tab order.
- Toasts stack above dialogs; a `Portal` without a `ThemeProvider` keeps the system settings.
- Fixed in checkbox unchecking, switch dragging, high-contrast chips, keyboard focus rings in menus, reduced-motion presses, timeline markup and duplicate search clear buttons.

## 0.4.0 — 2026-11-20

The library becomes Satin Glass, with written design principles, a satin glass material, depth by part, per-category packaging, and redrawn wheels, calendar, action sheet and tab bar.

### Breaking changes
- [tokens, core, react] **Renamed from Glass Layer to Satin Glass**: packages `@glass-layer/tokens|core|react` → `@satin-glass/tokens|core|react`; CSS classes `gl-*` → `sg-*`, custom properties `--gl-*` → `--sg-*`, data attributes `data-gl-*` → `data-sg-*`.
  ```diff
  - import { Button } from '@glass-layer/react';
  + import { Button } from '@satin-glass/react';
  ```
- [react] **`TabBar`**: dragging the selection is opt-in with `draggable` (off by default; a tap selects).
- [react] **`TabBarAction`** sits inside the bar after a hairline and has no `variant`.
- [react] **`Calendar`**: the title is month and year chips opening grids; use `monthPicker="wheel"` to keep the wheels. `openTo` gains `'year'`.
- [react] **`TimePicker`**: the wheels change a draft; Done, Enter or a click outside commit it (`onChange` once), Cancel or Escape restore the previous time.
- [core, react] **Focus** is an outline (`--sg-focus-outline`, `--sg-focus-offset`); `--gl-ring` is removed.
- [react] **`Glass`**: `variant` sets only fill and blur; use `level="overlay"` for the overlay shadow.
- [react] **`motion` prop removed** from the 21 components that had one. Set the personality with `createTheme({ motion })` or `<MotionScope motion>`; `MotionScope` drops `bare`.
  ```diff
  - <Slider motion="calm" />
  + <MotionScope motion="calm"><Slider /></MotionScope>
  ```
- [react] **`TabBar`** `compact` → `showLabels={false}`; **`EmptyState`** `compact` → `size="sm"`; **`Sheet`** `size` → `height` (`'auto'` | `'full'`).
  ```diff
  - <TabBar compact><Tab value="home" label="Home" /></TabBar>
  + <TabBar showLabels={false}><Tab value="home" label="Home" /></TabBar>
  - <EmptyState compact title="No results" />
  + <EmptyState size="sm" title="No results" />
  - <Sheet size="full" open={open} onClose={() => setOpen(false)} />
  + <Sheet height="full" open={open} onClose={() => setOpen(false)} />
  ```
- [react] **`Skeleton`** takes `size` only with `variant="circle"`; **`Checkbox`** and **`Radio`** no longer pass the native `size` attribute.
- [tokens, core, react] The calm personality's bouncy spring overshoots less, and the three personalities' pop springs are spread apart.

### Added
- `RangeCalendar` and `DateRangePicker`: a start and end on one grid, with `minLength`/`maxLength` and ISO 8601 intervals in forms.
- `AppBar` `attached`: flush and opaque with a hairline. `Wheel` (and `WheelGroup`, `TimeWheel`) `disabled`.
- Per-category entry points `@satin-glass/react/{foundation,controls,layout,navigation,selection,overlays,feedback,data}` and stylesheets `css/<category>.css`, `styles.css`, `styles.layer.css`.
- Apache-2.0 licence and npm metadata in each package.

### Changed
- Satin material (etched grain and a pointer-following sheen), six depth levels, nested corners from one source, and focus and contrast that hold in every theme and setting.
- `Wheel` has a raised lens and spring-pulled rows instead of a drum; `ActionSheet` is one glass panel with menu-like rows.
- Anchored panels are clipped by the scroll area around their anchor; menus bloom differently per motion personality.

### Docs
- Six design principles open the docs; English README with a Korean translation, contributing guide and code of conduct.

### Tests and tooling
- `pnpm test:changed` and `pnpm e2e:changed` run only what covers a change; new e2e suites and a stylesheet rule check.

## 0.3.0 — 2026-11-19

Data components (tables, charts, metrics), wheel, time and weekday pickers, and in-place navigation (`NavigationStack`), plus fixes for touch dragging and sticky hover across the library.

### Added
- `DataTable`: column groups, sorting (`manualSort`), row selection, a sticky header and leading columns, pinned summary rows, virtual scrolling, grid keyboard navigation and loading states.
- `Pagination`, collapsing to "3 / 20" in narrow spaces.
- `LineChart`, `BarChart`, `DonutChart`, `Sparkline`, `BarMeter` and `IntervalPlot`, with legends, tooltips, keyboard reading and theme colours.
- `Tabs`, `Stat`, `Tooltip`, `Banner`, `EmptyState`, `Accordion`, `Tag`, `CardHeader` and `Select variant="filter"`.
- `Wheel` and `WheelGroup`; `TimePicker` and `TimeWheel` (24-hour `"HH:mm"` values); `WeekdayPicker` and `describeWeekdays`.
- `Calendar` and `DatePicker` jump to a year and month (`openTo="month"`, `defaultMonth`).
- `NavigationStack`, `NavigationPage` and `useNavigation`: push and pop pages within an area, with edge swipe back.
- One `Tone` type (`neutral`, `accent`, `info`, `success`, `warning`, `danger`) for `Tag`, `BarMeter` and `Sparkline`; table cell classes `sg-cell-strong`, `-warning`, `-danger`, `-muted`, `-meter`.

### Changed
- Overflowing segmented controls and tab bars scroll sideways with faded edges instead of truncating labels.
- Charts animate on the library's springs; `Tooltip` and chart tooltips share one look.

### Fixed
- Touch drags (sheets, switches, sliders, page dots, toasts, segments, tab bar) no longer end as soon as they start.
- Hover no longer sticks after a tap on touch screens.
- Tabular figures now apply across the library.
- Visual fixes to `DataTable` headers, sticky rows and columns, `DonutChart`, `TabBar` badges, `Banner`, `Tooltip` and table scrollbars on iOS.
- A `Select` with its last option chosen no longer jumps when opened.

### Docs
- New "Status and feedback" and "Data" pages, and a made-up store dashboard example.

### Tests and tooling
- `pnpm e2e` runs in three parallel stages (about 5 minutes); `pnpm e2e:quick` runs Chromium only.

## 0.2.0 — 2026-11-17

Seven selection and input components, three layout and media components, a better `AppBar` large title, anchored panels that stay open while the page scrolls, and modals that no longer shift as they close.

### Added
- `Checkbox`, `RadioGroup` and `Radio`, `ChoiceList`, `Select`, `Calendar` (locale `ko-KR` by default) and `DatePicker`.
- `Breadcrumbs`, `Skeleton` and `MediaViewer` (zoom, swipe, swipe down to close).

### Changed
- `AppBar`'s large title hands over to the small title as the page scrolls.
- Anchored panels (menus, popovers, selects, date pickers) stay attached to their anchor while the page scrolls instead of closing; `Menu` takes `lockScroll`.

### Fixed
- Modal overlays no longer shift sideways by half a scrollbar as they close.
- Safari keeps the focus on a `Select` after choosing with the mouse.

### Tests and tooling
- Unit and e2e tests for the new components in three engines, with reduced motion and performance checks.

## 0.1.0 — 2026-11-17

The first version: a React UI library on a glass material that follows the light, with its own design language.

### Added
- `@satin-glass/tokens`: an OKLCH palette, four themes (light, dark and both high contrast), spacing, radius and type values, and three motion personalities (`calm`, `lively`, `playful`).
- `@satin-glass/core`: springs, pointer light, the selection indicator, overlay positioning and focus trapping, dragging, and the component stylesheet.
- `@satin-glass/react`: about 40 components, from `ThemeProvider` and `Glass` to buttons, inputs, navigation, lists, cards and overlays.
- High-contrast themes, reduced transparency and reduced motion, each following the system or set in the app.

### Tests and tooling
- Unit tests, and e2e render, interaction, reduced-motion, edge-case and performance checks in three engines.

Known limits: not yet checked on real iOS and Android devices or with VoiceOver and TalkBack; server rendering only, no hydration tests.
