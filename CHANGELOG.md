# Changelog

## 0.8.0 — unreleased

### New
- **`Prose`** ([#14](https://github.com/webispy/satin-glass/issues/14)): styles for rich text the app renders (from Markdown, a CMS or an answer), with the class `sg-prose` on its container or the `Prose` component; no parser is bundled. Headings follow the type scale (`h1` at title 2 down to `h4`–`h6` at body weight 620), paragraphs are 12 px apart and the outer margins of the first and last blocks are trimmed; unordered, ordered and GFM task lists, quotes (a 3 px bar), `kbd`, `mark`, footnotes, `details`, definition lists, figures and captions are covered. Links take the `Link` look, inline code the `Code` look and code blocks the `CodeBlock` look (left to right unless the markup says otherwise). Tables have lines between rows; a wide one scrolls inside a `sg-prose-table-scroll` wrapper the renderer adds, so the table stays a table. `size="sm"` (`sg-prose--sm`) sets callout text with headings a step smaller, for chat bubbles. Every rule has zero specificity, so an app's own class on an element wins, and none reaches into a library component inside the text or a subtree marked `data-sg-prose-ignore`; only the scroll containers' inset focus ring is stronger. Pictures keep their own corners, and Korean breaks lines as elsewhere (header cells keep their words whole). The styles work outside a `ThemeProvider` too.
- **`Message`** and **`MessageCopyButton`** ([#13](https://github.com/webispy/satin-glass/issues/13)): one turn in a conversation. `speaker="user"` is the person's own message, a bubble at the inline end on the neutral fill (16 px corners, at most 80% of the column or 35rem; an opaque surface with a strong hairline in high contrast (by the nearest theme, or the system's setting) and with reduced transparency); `"assistant"` is an answer, open text across the column, for tables, code and long paragraphs; `"system"` is a centred notice. A string keeps its line breaks and is laid out in its own direction; anything else (the app's `Prose`, attachments) is placed as it is. Each message is an `<article>` named by who spoke and when: `author` (or "You" / "나", "Assistant" / "어시스턴트", "System" / "시스템") and `time` (the app's `<time>`, formatted by the app, so the server and the client agree); `avatar` goes beside the author. The app's buttons go in `actions`, after the content, always shown and in the Tab order (never only on hover), as a group named "Message actions" / "메시지 동작"; a pressed one (feedback) is filled. `MessageCopyButton` copies the exact text it is given (the answer's Markdown), says "Copied", and when the browser refuses, offers the text in a field (focused and selected if the focus is still where it was); the field keeps the refused text until it is left, even when the text changes. A message the person sent can be `status="sending"` ("Sending" / "보내는 중") or `"failed"` ("Not sent" / "보내지 못했습니다", in the text colour with a danger glyph), with a Retry button when `onRetry` is given; Retry pressed by the keyboard hands the focus to the first action (or the message) as it goes. `meta` adds the app's line after the content (model calls, time, a stop reason as a `Tag`), and `selected` marks the turn the app shows in detail (`aria-current="true"` and a check at the end of the author line; the app opens it from a button in `actions`, and can let a plain click on the turn do the same). Messages announce nothing themselves: the conversation does. The docs have a new Conversation page.
- **`AttachmentCard`** ([#17](https://github.com/webispy/satin-glass/issues/17)): a file attached to a message or a form, as a two-line card on a surface with a hairline (16 px corners; it is not a capsule, which is kept for chips, toggles and badges). The first line is the file name: a long one is cut with an ellipsis before its extension, so the extension stays in sight (an extension is cut only when it would not leave room for a letter and an ellipsis before it; it keeps its own direction after a right-to-left name), and the whole name is read by screen readers and shown in a tooltip. The second line says what the file is, "PDF · 482 kB": the type from `mimeType` or, failing that, the name's extension (File, Image, Video, Audio, PDF, Text, Archive, Spreadsheet / 파일, 이미지, 동영상, 오디오, PDF, 텍스트, 압축 파일, 스프레드시트), and the size from `bytes` in decimal units (1 kB is 1000 bytes), written the locale's way. The tile shows a document glyph, or `thumbnailSrc` (the glyph again if the picture fails to load). With `href` (and `download`) the tile and the name are a link to the file; with `onOpen`, a button, which with `expanded` (and `controls`) shows and hides a preview the app renders in place (`aria-expanded`, a chevron that turns). A picture viewer is the app's: pass `thumbnailRef` to a `MediaViewer`'s `getOrigin` and it opens out of the tile. `status="uploading"` writes "Uploading 42%" / "업로드 중 42%" and draws a 4 px bar along the bottom edge (`progress` from 0 to 1, or none for an upload of unknown size), with the amount in the server's markup; `status="error"` writes `error` (or "Upload failed" / "업로드 실패") in the danger colour with a danger edge. The card shows only the buttons it has callbacks for: Cancel while uploading (`onCancel`), Retry and Remove after a failure (`onRetry`, `onRemove`), Remove when done. In a slot too narrow for the name beside them (or with larger controls), the buttons move to a row of their own under the text. When an upload ends, a status region says "Uploaded report.pdf" or "Upload failed for report.pdf" once; mounting says nothing. When a status change removes the focused button (for instance, Retry once the upload starts), focus moves to the card's next button. Exported from the root and from `@satin-glass/react/data`.
- **`Thinking`**, **`StreamingCaret`** and **`StreamStatus`** ([#15](https://github.com/webispy/satin-glass/issues/15)): the states of an answer that arrives a piece at a time, such as a language model's. `Thinking` folds the model's reasoning (its `children`) under a header: "Thinking…" / "생각 중…" while `active`, with an m:ss clock from `startedAt` beside it (in tabular figures, with room kept for 10:00; a timer outside the button's name, so the name does not change every second; empty in server markup and ticking once hydrated); then "Thought for 1 minute 5 seconds" / "1분 5초 동안 생각함" from `startedAt` and `endedAt` (epoch milliseconds), `summary` in its place, or "Thinking complete" / "생각 완료" without usable times. It is closed by default, even while thinking (`open`, `defaultOpen`, `onOpenChange`); finishing changes the header in place and does not close a panel the reader opened, and closing it while the focus is inside moves the focus to the header. It opens and closes with the accordion's motion, following details that grow while it opens. Without `children` it is a plain status line. `StreamingCaret` marks the end of what has arrived: a 2 px stroke in the text's colour that takes no room (adding or removing it moves no text and changes no height, even after a space hanging at a line wrap; in WebKit, when the text fills its line exactly, the caret is drawn at the start of the next line instead, still moving nothing), does not blink, and is hidden from screen readers and copied text. `StreamStatus` is one visually hidden status region per conversation, mounted once and kept mounted (a remount, a new `key` included, is a new region that starts again from the state it mounts with): from `state` (`'idle' | 'streaming' | 'done' | 'stopped' | 'error'`) and `answerId`, it says "Answering…", "Answer ready", "Answer stopped" or "Could not finish the answer" (Korean: "답변을 작성하고 있습니다", "답변을 완료했습니다", "답변 작성을 중지했습니다", "답변을 완료하지 못했습니다") once per answer and outcome, nothing on the server, at hydration or for answers already finished when it mounts, and the same words again for a new answer. Built-in words under a `locale` of their own carry its `lang`.
- **`Composer`** ([#16](https://github.com/webispy/satin-glass/issues/16)): the message input of a conversation, an in-flow card on a surface with a hairline (16 px corners) that the conversation places under its list. Inside, 4 px in: the app's `attachments` in a tray that wraps in reading order and scrolls past a few rows (cards there take 16 − 4 = 12 px corners), the multi-line `TextField` in its groove, growing from `minRows` (default 1) to `maxRows` (default 8) and then scrolling, and a row with the app's `leading` controls, an Attach files button (with `onAttach`), the app's `trailing` controls and one button at the end. With nothing set (`<Composer onSend={send} />`) the field is named "Message" / "메시지" and the button is Send, unavailable until there is text. Enter sends and Shift+Enter adds a line; `sendKey="mod+enter"` sends with Ctrl+Enter or Command+Enter and leaves Enter to add a line (the same on touch screens; `enterkeyhint` follows). Nothing is sent while an IME is composing: the Enter that commits a Korean syllable only commits it, Send pressed mid-syllable sends once the text is committed, and a held key sends once. `onSend` gets the draft exactly as typed (spaces and line breaks included) when it has text that is not only spaces, or when `hasSendableAttachments` is set; an uncontrolled draft is emptied once `onSend` returns (a throw keeps it; the send is an undo boundary, so Undo does not bring the sent draft back), whereas a controlled one (`value` with the field's own `onChange`) is the app's to clear. When the draft cannot be sent, Enter adds a line to it (or does nothing in a blank one) and never stops an answer. The button is one element in every state, so it keeps its place, its size and the focus: Send; "Sending" / "보내는 중" with the button's loading look (`status="sending"`); "Stop answering" / "답변 중지" while an answer streams (`status="streaming"` with `onStop`; "Answering" / "답변 중", unavailable, without one); "Stopping" / "중지 중" with the loading look once Stop is pressed, until the request settles (`status="stopping"`, set by the app: clicks, pointer presses, Enter and Space do not call `onStop` or `onSend`, and the draft stays editable). Its glyph (an arrow up, a square) and name change at once. It is never natively disabled while it has the focus: unavailable states say so with `aria-disabled` and do nothing. `blockedReason` is shown under the row to explain why the app cannot send, read as the button's and the field's description, the button staying reachable by keyboard; `readOnly` locks the draft (Stop still works, so pairing `readOnly` with `status="streaming"` and `onStop` locks the draft while a turn runs; explain why in `blockedReason`, since a placeholder shows only when the draft is empty), and `disabled` locks the field and the composer's own buttons, Stop included (the app's controls in the slots and its attachment cards are the app's to disable). An unavailable button is dimmed by its colours rather than its opacity, so its focus ring keeps full strength. `onFiles` takes files pasted into the field or dropped on the composer (a dashed outline while files are dragged over it); text pasted or dropped is left to the field, and with files and text on the clipboard together the files go to `onFiles` and the text goes in. A drop also passes its `DataTransfer` to `onFiles` (a third argument) during the drop event, so an app can walk a dropped folder with `webkitGetAsEntry()` before its first `await` and keep relative paths (`onFiles` runs for a drop whose `files` list is not empty). For an Attach menu of its own ("Choose files", "Choose folder"), an app leaves `onAttach` out and puts an `IconButton` in `trailing` to anchor a `Menu`. A tray that scrolls becomes a stop in the Tab order named "Attachments" / "첨부 파일", so it can be scrolled from the keyboard. The row is a group named "Message options" / "메시지 옵션", in Tab order, and wraps at a narrow width without shrinking the button at the end; the shortcut is read with the field ("Enter to send. Shift+Enter for a new line." / "Enter로 보내고 Shift+Enter로 줄을 바꿉니다."). The composer announces nothing. The button is 40 px, 48 px where the pointer is coarse; high contrast (by the nearest theme, or the system's setting with no theme) draws the card's edge in the strong separator colour and the reason in the text colour; forced colours outline the card, the field and the button. The docs' Conversation page shows it with the layout of an agent app (two rows, Ctrl/Command+Enter, a configuration chip, a model chip with a menu, a tools chip with a popover, simulated uploads, a reason the Fast model cannot plan first, an answer to stop (briefly showing "Stopping")). Exported from the root and from `@satin-glass/react/data`.

## 0.7.0 — unreleased

### New
- **`Link`** ([#6](https://github.com/webispy/satin-glass/issues/6)): a text link in a sentence or a table cell. It takes the surrounding text's font, the new `--sg-link-text` colour (light: iris-700, which keeps 4.5:1 on the grouped background and on a selected table row; the other themes: their accent text) and an underline that is always there; hover, keyboard focus and press thicken the underline, and high contrast draws it at 2 px. `tone="inherit"` keeps the surrounding colour. `external` adds an arrow for a link that leaves the app; `target="_blank"` adds `noopener` to `rel`, the arrow, and "opens in a new tab or window" / "새 탭 또는 창에서 열림" as an accessible description (`labels.opensInNewTab`). A router's link goes in `component`, with its own options typed (`to`, a NavLink's `className` and `children` as functions). Visited links look the same unless an app sets `--sg-link-visited`. A plain anchor takes the same look with `class="sg-link"`.
- **`@satin-glass/a2ui`** (experimental, not yet published; [#62](https://github.com/webispy/satin-glass/issues/62)): draws A2UI agent surfaces (protocol v1.0 and v0.9.1, the 18 components of the basic catalog) with Satin Glass controls, in the app's theme and language. Where the catalog leaves the look open, an agent's screen takes Satin Glass's, so it reads as part of the app:
  - The agent's outermost Card is a surface card, and a Card inside it has a hairline. When the app already draws the surfaces on a card, sheet or bubble of its own, `ground="surface"` gives every agent Card a hairline, so nothing lifts twice. Inside a dialog the agent opens, the outermost Card is a surface card again.
  - Button labels use the control text role (`--sg-text-control-*`).
  - A medium or large feature image, or a header, at the top or bottom of a Card runs to the Card's sides and edge. It keeps the image's proportions, up to a 4:5 portrait (5/4 of the Card's width) and 400 px; a header is 200 px high. It fills that box (`cover`) unless the agent sets `fit`.
  - When that box crops the image (under `cover`, proportions more than 3% off the image's), the image is a button ("View the whole image") that opens it in full in the media viewer.
  - A single choice of two to four chips without a filter is drawn as a segmented control when the agent's value is one of the options and the labels fit on one line, and as chips otherwise.
  - A Column or Card with a `weight` in a Row keeps a minimum width of 15rem (or the whole row, when narrower), so a narrow Row stacks such panels instead of squeezing them.
  - The date and time pickers write dates and times in the session's language, and `formatDate` treats single-quoted text in its pattern as literal text (`'at'`) and parses a date-only value (`2025-12-28`) in Safari too, where web_core failed to parse it.
  - Rows and Columns align by the catalog's default (`stretch`); a Row with no `align` and no Column, Card or List aligns its children by their first baselines. A Row stays on one line, its Texts wrapping between words; it wraps only to stack panels, to move whole Buttons to another line when it holds only Buttons, or to move the Column beside a `mediumFeature` or `largeFeature` Image below it. A Column that contains only Texts keeps them 4 px apart.
  - An Image not at a Card's edge keeps its own size (a 50 px thumbnail was drawn 300 px wide), and an Icon sits in the middle of its box, at the Button's icon size inside a Button. A Button is as wide as its label, unless it has a `weight` in a Row.
  - In a Column, a Row with `justify: spaceBetween` and a field (TextField, Slider, DateTimeInput, ChoicePicker) take the Column's width; in a Column that does not stretch, `spaceAround` and `spaceEvenly` give each child up to 6rem. With a `weight` in a Row, the whole TextField takes its share.
  - Rows on one line with two or more weighted cells in a Column form a table: they share the width at which every cell keeps its longest word whole, so their columns stay in line with each other and with a header Row, and the Column scrolls sideways when it is narrower: an edge with more beyond it fades out, a flick past its end stops there, and the arrow keys scroll it (a named region in the Tab order). Their figures are tabular, and a number with group separators is never split.
  - A Button blocked by its checks is `aria-disabled` and gives its reason to a screen reader, but shows no message until someone presses it. A press sends nothing: it shows the reason below the Button, shows the errors of the fields its checks read, and moves the focus to the first of them that is still invalid and can take the focus. On each press, a live region announces the reason and, when any of those fields are invalid, how many need attention. A field's check message is now part of the field's accessible description (Satin's TextField let the agent's description replace it).
- **`Code`** and **`CodeBlock`** ([#10](https://github.com/webispy/satin-glass/issues/10)): `Code` marks code in a sentence, in the monospace font at 0.9 of the text around it, on a faint fill, in the surrounding colour. `CodeBlock` holds code to read and copy, on a surface with a hairline. The code is shown and copied exactly as given (whitespace, tabs and a final newline included), so an app formats it first (`JSON.stringify(value, null, 2)`). `label` names the block in its header ("JSON", "vite.config.ts") and names the code area for screen readers ("Code" / "코드" without one); `icon` goes before it. The copy button sits in the header, or beside the code when there is no label, so no button covers the code: it turns into a check for 1.5 s and says "Copied" / "복사했습니다"; when the browser refuses, it says so and selects the code where it is. `copyable={false}` drops the button, and empty code has none. `maxHeight` keeps long code to a height and scrolls it inside; the code area takes the keyboard focus, so the arrow keys scroll it. Long lines scroll sideways; `wrap` (or `defaultWrap`) wraps them, and `showWrapToggle` adds a "Wrap lines" / "줄바꿈" toggle where the copy button goes (in the header, or beside the code). No highlighter is bundled: `highlighted` takes your highlighter's markup for the same text. 2 MB of pretty-printed JSON scrolls at 60 fps at CPU ×4, and the code runs left to right in a right-to-left page. The docs' own code blocks and inline code now use them.
- **`KeyValueList`** ([#9](https://github.com/webispy/satin-glass/issues/9)): labels and their values, for a detail panel or an inspector, as a description list (`<dl>`, each row a `dt` and a `dd`). `items` takes `{ label, value }` rows (`value` any node; empty shows a dash, read as "None" / "없음"; `0` is a value). The labels share one column, as wide as the longest label or `labelWidth`, and never more than 40% of the list; values start at the same x on every row. `density="compact"` sets one-line rows to 36 px (44 px by default, as in `DataTable`), `mono` writes values in the monospace font, and `overflow="truncate"` keeps a string or number value to one line: a value that is cut becomes a button that opens it in place. `copyable` adds a copy button to each row with something to copy, named "Copy {label}" / "{label} 복사": it writes the value, or a row's `copyText`, turns into a check for 1.5 s and says "Copied" / "복사했습니다"; when the browser refuses, it says so and shows the text to copy in a field, selected (several lines in a text area). Below 320 px of the list's width, each label sits above its value. A new `CopyIcon` joins the built-in icons.
- **`NumberField`** ([#8](https://github.com/webispy/satin-glass/issues/8)): a number typed into a field. When not being edited, it is written the locale's way (`1,234.5`, `1.234,5`, `15%`, `€1,249.50`); focused, it shows the plain number to edit. It reads back what the locale writes, grouping and affixes in their places (German `1.234` is 1234; Arabic and Devanagari digits; Indian grouping), and keeps text that is not a number as typed, marked invalid with "Enter a number", so a form with it does not submit. `onChange` gets the number once it is committed (leaving the field, Enter, a step, a form submit) and only when it changed; `null` when emptied. `min`, `max` and `step` set the range and the increment (the arrow keys move one step, PageUp/PageDown ten, on the grid from `min`); a typed number outside the range is brought into it when it is committed, and screen readers announce the change once. `formatOptions` takes the Intl options it can read back (percent: the value is the fraction; currency; Intl units); `unit` puts a word ("kg", "명") at the end of the field. The mouse wheel steps it only with `wheel` and focus, and lets the page scroll at a limit. A form gets the plain number under `name`. It is a `spinbutton` named by its label, with `aria-valuetext` only where the formatting or a unit adds meaning. Server markup has the plain number, written the locale's way right after hydration. Stepper stays the control for small counts.
- `TextField multiline` grows with its text ([#7](https://github.com/webispy/satin-glass/issues/7)): it starts three lines tall with no resize handle (it was a fixed 88 px box with one), grows a line at a time as the text wraps or gets a new line, and shrinks back as text is deleted. `minRows` and `maxRows` set the bounds (`rows` sets the minimum when `minRows` is left out); past `maxRows` the text scrolls inside the field, and a field with a maximum keeps room for a classic scrollbar so the lines do not rewrap when it appears. There is no upper bound by default, so a long note does not scroll inside a scrolling page. The browser sizes the field (`field-sizing: content`: Chrome 123, Safari 26.2, Firefox 152), so the height is right in the first paint, server-rendered markup included; in older browsers TextField measures a hidden copy of the field instead. The height changes at once, without an animation. In a multi-line field the adornments and the clear button sit on the first line, and the clear button's room is kept while the field is empty, so typing into an empty field does not narrow the text area. Callers that passed `rows` now get a field that grows from that many lines.
- `RangeCalendar` and `DateRangePicker` take `months={2}`: two months side by side for ranges that span more than one month ([#5](https://github.com/webispy/satin-glass/issues/5)). One header serves both: the month and year chips name the first month, the second month's name sits over its own grid, and the previous and next buttons move one month. The band runs across both months, its head going from the first month's last day to the second's 1st, and the arrow keys cross from one grid to the other; past the second month, the pair moves on one month. Days of other months are left blank, so no day appears twice. Each grid is named by its month for screen readers, and the calendar's `aria-label` names the pair. Two months need 584 px: on the page, a narrower container shows one (the stylesheet decides before any script runs); a picker's panel shows two when the window is at least 632 px wide. When `min` and `max` are in the same month, one month is shown, and the pair never shows a month before `min` or after `max`. With `months` left out, both show one month, as before. Also: the arrow keys follow the direction of the days in a right-to-left page (the right arrow always went to the next day), the keys move from the day that has the focus however it got there, and a one-day range names its day as both the start and the end.

### Changed
- API clean-ups found while documenting ([#11](https://github.com/webispy/satin-glass/issues/11)):
  - `DateRangePicker` no longer takes `autoFocus` in its type, matching `DatePicker`: the field moves the focus into its panel when it opens. Remove the option if you pass it.
  - `TabBar` and `SegmentedControl` no longer inherit `children` from the HTML attributes (`TabBar` declares its own `children` for `Tab` elements; `SegmentedControl` draws its `options` and ignored children), and their `aria-label` is described in their own terms: the TabBar's landmark name (default "Tabs" / "탭"), and the SegmentedControl's group name (no default).
  - `BarChart` draws no bar for a negative value and keeps the axis at 0; the tooltip, the keyboard readout and the table pass the value to `yFormat` (or the default format) as it is, not raised to 0. This is now documented; for values below zero use a line chart. Bars below zero are tracked in [#156](https://github.com/webispy/satin-glass/issues/156).
  - The API tables: `Glass` and `Text` describe `as` each in their own words; a picker's `aria-label` and `DateRangePicker`'s `months` describe the picker; `Drawer`'s `onHeightChange` shows its callback type once and says when it is required; `RangeCalendar` says that choosing the start again completes a one-day range (it clears the start only with a `minLength` above 0); `SegmentedControl` notes that an icon-only segment shows a tooltip only for a string label.

### Fixed
- `TextField`: a read-only field with `clearable` showed the clear button, and pressing it erased an uncontrolled value. A read-only field has no clear button now.
- `@satin-glass/a2ui`: a long URL, email address or ID in a Text beside an Icon or an avatar ran out of a narrow card (320–390 px): a Text in a Row could not be narrower than its longest word. A stretch of more than 20 characters without a space may now break anywhere inside, as a last resort, so it wraps within the card. Ordinary words and grouped numbers stay whole; the cells of a table's rows and a Button's label keep even long tokens whole; Chinese, Japanese and Korean text keeps the browser's own line breaking; and a short label beside a long sentence stays on one line.
- Charts (`LineChart`, `BarChart`, `ScatterChart`, `DonutChart`, `Sparkline`): a change could hold still for a frame and then move two steps at once (seen in Firefox), and it stopped moving while another part of the page rendered in a transition. Each frame of a change is now drawn by that frame's own callback, and React renders only when the change starts and ends, so the charts keep moving while a deferred panel renders; the panel shows a little later for it (25 ms with six charts moving on a CPU slowed four times, where a render forced on every frame took 620 ms longer). `LineChart`'s crosshair dots now stay on the lines while the lines move; they sat at the new values. ([#85](https://github.com/webispy/satin-glass/issues/85))
- An open `Sheet`, `Drawer`, `Dialog`, `ActionSheet`, `MediaViewer` or anchored panel (`Menu`, `Popover`) hidden by `Suspense` or `Activity` (a page showing its loading state while the next one loads) kept its layer, focus trap and scroll lock: the loading page could not scroll, its content was hidden from assistive technology, and Escape still went to the hidden overlay. Shown again, the overlay set them up a second time, over layers opened after it, and the first set was never taken down. Now a hidden overlay is set aside in its place: it locks, hides and takes nothing, and a `MediaViewer`'s thumbnail shows again meanwhile. A press on the loading page, or the anchor hidden with the page, does not close a `Menu` or `Popover`; and an anchored panel whose `anchor` is set to none while it is open now keeps the anchor it has (from an element it closed before), since `anchor={ref.current}` reads none whenever React lets go of the ref, as it does while the page is hidden. Shown again, it is the same opening: no second layer and no entrance, nested overlays in the same order, the focus back inside unless a dialog opened above it meanwhile, anchored panels placed against their anchors again, outermost first (closed if the anchor did not come back), and a drag or a `Drawer` resize it was hidden in undone (the app is not told of the height). Closed or closing while hidden, it goes, and leaves the focus where it was moved meanwhile. In `@satin-glass/core`, `pushLayer`'s removal gains `pause(on)`, `trapFocus`'s release gains `resume()` and `drag()`'s removal gains `cancel()`.
- `RangeCalendar` (and `DateRangePicker`): an end picked while the preview's tint was still moving on its spring left the committed range with the faint preview tint once the spring settled; the band's frame loop painted with the render that started it. It now paints what is shown, so the range takes its committed tint. Hidden by `<Activity>` mid-spring and shown again, the band's spring starts again (it stayed marked as running, so an end picked then kept the faint tint).
- `ScatterChart`: new data while an axis switched between linear and log made the points and the gridlines jump; the new move started from a mix of the two scales' units. It now starts from where each point and gridline is drawn, as faded as it is, and carries on, also when the data changes again and again (a live feed) or the switch is reversed half way.
- `ScatterChart` kept the scale it moves from in a value written while rendering, so a render React started and threw away (a transition that suspended, an interrupted one) could leave a scale that was never shown: the next change could then move the points as if the axis had switched between linear and log, starting them from the wrong places. The history is now written only when a render is committed.
- `MediaViewer`: re-opened while still closing, it expanded the photo out of its thumbnail and then snapped it back there once the entrance finished, with the backdrop and the bars transparent again (and after a swipe to dismiss, the drag's last offset could hold the re-opened photo out of place); when the old close finished, it showed the thumbnail again and could take focus out of the open viewer. It now turns round from where it is and ends open — also when re-opened on a neighbouring photo, clearing the previous photo's exit too — and the old close leaves the new opening alone. Hidden by `<Suspense>` or `<Activity>` in the middle of a drag, a pan or a pinch, it lets go of the gesture, puts a dragged photo (and its backdrop) back at rest, and settles a pan or pinch within bounds. Shown again by `<Activity>`, which opens it afresh, it resets a zoomed photo to 1× instead of leaving it drawn zoomed while the arrow keys page instead of panning.
- `Sheet` (below 900 px, or with `adaptive={false}`), `ActionSheet` and `Drawer`: re-opened while still closing, they slid in and then sat offscreen again (or faded in and went transparent again with reduced motion), because the exit's end state applied again once the entrance finished; after a swipe away, the drag's last offset could also hold the re-opened panel part way out. They now turn round from where they are and end open. Closed while still coming in, they leave from where they are instead of first jumping to fully open. Opening and closing stop only the panel's own animations, so an app's animation on the panel keeps running.
- `RangeCalendar` (and `DateRangePicker`): after `weekStartsOn` changed, the calendar was resized below its 280 px maximum (or back), or a row or the weekday header changed height, the band stayed where the days had been and a moving tint carried on from the old place. It is now drawn again whenever the grid changes, using the unrounded column width (rounding each cell's width could leave it a few pixels off by the end of a week below 280 px), and a tint in motion jumps straight to its destination in the new grid. If reduced motion is switched on while the tint is moving, it jumps to its destination on the next frame. In Safari, the first preview after changing month no longer jumps to its end instead of springing (the grid was read as laid out anew when the month's slide ended).
- `Calendar` (and the pickers built on it): picking a shorter month from the month grid with the 31st focused put the focus back on the 31st of the month before, still shown in the new month's first row; it stays on the new month's last day, the day the grid marks as focused.
- Glass with reduced transparency: a hovered glass button (`Button` or `IconButton` with `variant="glass"`) stays solid; it shades its fill instead of mixing in the translucent highlight, which made it see-through again (alpha about 0.74 in dark themes, 0.91 in light). In the high-contrast themes a hovered glass button stays as opaque as at rest too (the transparent highlight mixed in took it to 70%). The glass search field keeps its glass on hover, as a glass button does, rather than the field's own groove tint, so it stays solid with reduced transparency and in high contrast; a focused one keeps its focus surface, and a disabled field, glass or not, no longer answers the pointer. Two theme tokens decide the hover tint, `--sg-glass-hover-ink` and `--sg-glass-hover-amount`, so the nearest theme decides it, system high contrast included.
- Glass where the browser has no backdrop filters: clear glass, standalone or as a glass button, sits on the same dark plate it takes with reduced transparency, so its white ink stays readable (it fell back to the white elevated fill in light themes); glass buttons are solid there too, at rest and hovered, and the glass search field at rest, rather than translucent without a blur behind them; glass inside glass stays flat over its parent's fill.
- The `sg-reduce-transparency` class on a `ThemeProvider` now reaches panels in portals: a menu or popover opened inside it is solid too, as inline glass was. The provider counts its own class as `reduceTransparency: true`, as the CSS already did. On an element that is not a provider, the class reaches its descendants up to the next `ThemeProvider`, which decides for itself; panels in portals take their provider's setting, so they follow such a class only where no `ThemeProvider` is above them (from `html` or `body`).

## 0.6.0 — 2026-11-26

New components and options for comparing items across several measures — a column chooser, a combobox that takes several values, a filter bar whose controls line up, tabs that wrap and a scatter chart — are shown together in a new model evaluation example. The theme gains a locale setting (`en-US` by default), and the sidebar gains named sections, a header and footer that stay in place, and an attached style for dense screens. Anchored panels and tooltips, tables and strips of tabs or segments follow a right-to-left layout, and reduced motion and reduced transparency are decided at the nearest boundary that sets them. Fixes run across overlays, charts, the data table and server rendering. Four changes break existing code: `SidebarSection`, `Sidebar`'s outer element, three internal helpers no longer exported, and the default locale (see below).

### Breaking changes
- **`SidebarSection` wraps its items and takes its heading as `header`.** It was a heading line put between items, and an app that wrapped a list in it got the heading's type on every item (weight 650 against the current item's 620, so the selection read backwards, and a 16 px line height). It is now a group named by its header for assistive technology: `<SidebarSection header="Library"><SidebarItem …/>…</SidebarSection>`; `header` is required, so the type checker finds every section still written the old way. Migration: move the heading text to `header` and the items after it inside the section; items with no heading go straight into the `Sidebar`.
- **`Sidebar`'s outer element is the panel, a `<div>`; the `<nav>` landmark is inside it** and holds only the list, so `header` and `footer` (below) stay out of the navigation. `aria-label`, `aria-labelledby`, `aria-describedby` and `role` still go to the landmark; the ref, `id`, `className`, `style` and other attributes go to the panel.
- **`useBridge`, `glassClass` and `cx` are no longer exported.** They were internal helpers exposed by the root and category entry points in 0.5, with no docs and no place in the README's tables. `useBridge` (from the root and `/controls`) is the selection-indicator hook shared by `SegmentedControl`, `TabBar` and `Tabs`; it relies on their markup, so use those components (there is no replacement hook). `glassClass` (from the root and `/foundation`): use `<Glass as={…} variant={…} level={…}>`, adding `pressable` only where the call passed it; `Glass` also attaches the pointer light (pass `light={false}` for the styling alone), and it keeps its own options (`variant`, `level`, `pressable`, `light`, `tint`, `radius`) rather than passing them to the component given as `as`. `cx` (from the root and `/foundation`): use any class-name helper, or `parts.filter(Boolean).join(' ')`. A test now holds every entry point's exports, and which of them are values, to a reviewed list, so internal helpers cannot become public API by accident again.
- **The default locale is `en-US`, set once in the theme.** Locale-aware components use their own `locale` option, then the nearest `ThemeProvider`'s `locale`, then `en-US`. Before this, the date, range, weekday and time components (`Calendar`, `DatePicker`, `RangeCalendar`, `DateRangePicker`, `WeekdayPicker`, `TimeWheel`, `TimePicker`) and `describeWeekdays` defaulted to `ko-KR`; charts' number formats and `DataTable`'s text sort used the runtime's locale; the words components write themselves (accessible names, announcements, placeholders) were English only. Migration: a Korean app sets `<ThemeProvider theme={createTheme({ locale: 'ko-KR' })}>`, and standalone `describeWeekdays` calls pass `{ locale: 'ko-KR' }`.

### New
- **`createTheme({ locale })`** and **`useLocale()`** (foundation): a BCP 47 tag for how dates, times and numbers are written, how table text sorts, and the words components write themselves. When unset, a nested theme inherits it from the outer one. The provider's element carries it as `lang`, and so do portalled panels (a picker given its own `locale` marks itself and its panel), so assistive technology reads them in that language. Formats follow any locale through `Intl`; built-in words exist in English and Korean (another language gets English), and explicit labels (`labels`, `dismissLabel`, `aria-label` …) always win. Nothing is read from the browser, so the server and the client render the same words. `DataTable` takes a `locale` option too, and `Meter` formats its default percentage for the locale.
- **`Sidebar` `attached`, `header`, `footer`** (navigation): `attached` draws the sidebar as an opaque surface with a line on its inner edge and no glass, rounded corners or shadow, to sit flush with the screen's start edge on dense screens (the app places it there), as `AppBar attached` does (`glass` is ignored then). `header` and `footer` stay in place while the list scrolls; the footer sits below a separator line. When they leave the list less than 120 px tall (a short window, large text), the whole panel scrolls, so every row and control can be reached. A list with more above or below fades 24 px at that edge, as a tab strip does sideways, so a row is not cut off hard under the header; the header keeps 8 px under its last control. The scrollbar sits in a strip kept clear of the fade (at least as wide as its own gutter where it has one), so it does not fade with the rows; a row reached by keyboard stops clear of the fade, and there is no fade in forced colours.
- **`SidebarItem` `subtitle`**: a second, smaller line under the label. The label and the subtitle each keep to one line and end in an ellipsis when too long. The item's name is its label and count, as they show; the subtitle is read as its description, not as part of the name. In an attached sidebar the current item takes the surface's accent tint, whose text passes contrast on the opaque panel.
- **`ColumnChooser`** (data) and **`DataTable` `hiddenColumns`**: a button that opens a popover of checkboxes grouped like the table's header; a group's own checkbox shows or hides the whole group (indeterminate when partly shown). Sticky columns are locked by default (`Column.hideable`), the last shown column cannot be hidden, and hiding the sorted column clears the sort.
- **`Combobox` `multiple`**: several values, shown as removable chips before the text. Choosing an option toggles it and keeps the list open (the search clears so the whole list returns); Backspace in an empty field removes the last chip; the listbox is multi-selectable and the chosen values are named in the field's description; one hidden input per value. `maxChips` shows a count instead of the chips when more are chosen, so a field in a filter bar stays on one line.
- **`FilterBar`** (controls), promoted from the 0.5 recipe: a named group of filters with a count of applied filters and one clear button, which moves focus to the first control. Every control in it takes the small control height (32 px), so search fields, comboboxes and segmented controls line up with filter selects and chips.
- **`Tabs` `variant="pill"`**: tabs that wrap onto several lines instead of scrolling, so every section stays in sight on a phone. The chosen pill is raised instead of marked by the sliding drop, which cannot travel between lines.
- **`ScatterChart`** (data): one point per item on two numeric axes, linear or log (`xScale`, `yScale`), with groups (each with its own colour and legend entry) and `highlight` to pick points out by name (larger and labelled, the rest recede; labels that would overlap move apart). The pointer finds the nearest point, arrow keys step through the points from left to right, and a data table is kept for screen readers. Points pop in from the left; new data and a new scale move together, as in the other charts.
- **`DataTable` `columnLines`**: `'none'` (default), `'groups'` (a line where the header group changes) or `'all'`. Lines are drawn between the visible columns, so hiding the column at a group's end moves the line with the group; they run from the header through the summary rows and body in the colour of the row lines (strong in high contrast), and inside a group `'all'` starts below the group label.
- **`SegmentedControl` `iconOnly`**: only the options' icons show, centred in their segments; the labels still name the segments for assistive technology and show as a tooltip, as an `IconButton`'s label does.
- Docs in **English and Korean** (English by default, Korean when the browser's first language is Korean; a switch in the sidebar). Each component page has an **API** tab with every option, generated from the types, and **Usage** cards: a small example run live beside its own source, ready to copy in full. An "On this page" list marks the section you are reading. New guides: getting started, theming and accessibility.
- Docs: a **model evaluation** example with made-up models, showing a filterable score matrix with optional summary rows, a shortlist compared side by side with intervals, a quality-against-price scatter chart, and model cards and details.

### Changed
- `DataTable`: a virtualised table flung half its height or more in a frame draws still placeholders in place of the rows flying past (each row's line and a bar where each column's text runs, on the table's surface) and renders the rows once it has slowed for 120 ms. Rendering every window of rows on the way took longer than a frame on slower machines. Placeholders are skipped while the grid holds focus and in forced colours; while they show, a data row's tab stop moves to its column's header, and focus coming in or a press brings the rows back at once.
- Controls that stand side by side take one height scale, the size tokens (32 / 40 / 48 px): `SegmentedControl` is 40 px (36 before) and 32 px at `size="sm"` (30 before), `Stepper` 40 px (36 before), `SearchField` 40 px through `--sg-size-control-md`. A small segmented control beside a small button, or a default one beside a default button, is no longer off by 2–4 px. Form text fields stay 44 px.
- `BarChart`: bars stand square on the baseline with only their tops rounded (each piece of a stack was rounded at all four corners, which notched every seam). A stack is one bar: only its top is rounded and its pieces are parted by a 2 px seam, so they read apart without relying on colour. Bars are narrower than their band (a stack at most 40 px, a group's bars 22 px each). On entrance each category rises as one bar instead of every piece springing from its own base; switching grouped ↔ stacked moves each bar's position, width and height together (bars used to jump sideways at once), and hiding a series passes the rounded top to the piece below without a jump.
- `Accordion`: a heading row tints edge to edge between its separators on hover and press, as list and table rows do (a rounded tint wedged between straight lines left a gap at each corner); its text and content sit 12 px in (4 before).
- Docs: the dashboard's order and product filters use `FilterBar`; its period segmented control and download button are the same height.
- Generated ids (on fields, lists, dialogs, tabs, charts' gradients) are written from React's `useId`, keeping letters, digits and `-` and writing any other character as `_<hex>_` (`sg-field-_5f_R_5f_1_5f_` with React 19.3, not `sg-field-1`), so they work in a CSS selector and stay apart under any `identifierPrefix`. They were never part of the API; give an `id` where a page needs a fixed one. A page that renders several roots separately (islands) gives each its own `identifierPrefix`, passed to both `renderToString` and `hydrateRoot`: without one, two roots repeat the same ids.
- The pointer sheen on glass costs far less per frame and looks and moves as before. `--sg-hx`, `--sg-hy` and `--sg-hk` are registered with `@property` as not inherited, so moving the pointer restyles each glass surface and its sheen instead of everything inside it (a slider's value bubble is passed its glass's values explicitly and keeps its sheen). Each frame reads every surface's position before writing any; a surface out of the light's reach stops being written once its sheen has faded out (over the theme's `--sg-duration-slow`, during which the sheen still follows the pointer); nested glass, whose sheen is hidden, is not written, and any other glass writes its strength once from the start (so a glass holding a slider never passes its outer glass's sheen to the value bubble); nesting and reduced motion are decided again when glass is added, removed or moved, the tree inside a glass surface changes, or a glass class or the setting changes, not on every frame and not when other parts of the page (a streaming log, a virtual table, a chart) add or remove nodes; the fade's length is read as the sheen goes out, so a theme changed while it shows is followed; a pressable glass held down with Space or Enter shows its sheen where the last pointer event puts it and follows the pointer until the key is released, as when every surface was written on every frame; `invalidateLight()` schedules nothing while no surface is registered (it no longer needs a DOM); a detached surface has its light values removed; and the listeners are removed when the last glass surface goes. The sheen keeps its compositing layer only while it shows or fades out (`[data-sg-lit]`), instead of a layer of up to 760 px on every glass surface at all times.

### Fixed
- Charts (`LineChart`, `BarChart`, `ScatterChart`, `DonutChart`, `Sparkline`) hidden mid-animation, by React's `<Activity>` or by a Suspense boundary showing its fallback, and then shown again stayed frozen where hiding had stopped them, and later data changes did not move them either: the interrupted animation was still marked as running (under Suspense it could also run on while hidden). When shown again, they now settle at their target at once, and later changes animate as usual (#82).
- Right to left no longer depends on `:dir()`. With Vite's default browser targets, its CSS minifier (lightningcss) rewrites `:dir(rtl)` into a list of right-to-left languages, so in a Vite build `DataTable`'s column lines and fling placeholders (which used `:dir(rtl)` alone) did not mirror under `dir="rtl"` unless the page's language was right to left too. Chrome and Edge 113–119, which the README lists, also lack `:dir()` and drop any rule that has it. `DataTable` and the `Meter` and `BarMeter` fills now take their inline start and end from the nearest explicit `dir="ltr"` or `dir="rtl"` on or above them, left to right when there is none (CSS `direction` alone does not set it, and `dir="auto"` keeps what it inherits). An LTR section inside an RTL page stays left to right, and a table cell with a `dir` of its own keeps the table's sides. The `Drawer` header pads with logical properties, which follow the computed direction. `NavigationStack`'s edge shadow follows the computed direction its motion already uses, read on mount and on every push and pop. A test keeps `:dir()` out of the stylesheets, and an e2e suite checks right to left through the docs' production build in three engines.
- `SidebarItem` sets its own type (the item text role, 15/20 px at weight 450, 620 when current): nothing around it changes its weight or line height any more. Its text and count are laid out by writing direction (`text-align: start`, the count at the inline end), the attached sidebar's line follows the inline end, and in forced colours the current item takes the system's selection colours (the tint and outline disappear there).
- `Divider` and `Slider` no longer vanish where nothing gives them a width. In a column that centres its items (`<Stack align="center">`, or `start` or `end`), a horizontal divider and a slider were 0 px wide (the slider showed only its thumb), and so was a slider beside a label in a row. Both now span their container (`width: stretch`: the width left after their margins, so an inset divider stays inside; `100%` where that is not supported), and a slider keeps at least 120 px (like `Meter`), so beside fixed siblings in a row it shrinks down to 120 px. An app's own `width` still wins (for a slider under 120 px, also set `min-width`), and a divider given a narrower width is placed by its container as before.
- **Reduced motion and reduced transparency are decided at the nearest boundary, at any depth.** A `ThemeProvider` with `reduceMotion: false` (or `reduceTransparency: false`) inside one set to `true`, or inside a page whose system asks for reduction, now keeps motion (or glass) for its contents, and a `true` inside it reduces again. Before, descendant selectors let an outer `true` win, and the system's reduced transparency could not be turned off at all. A nested `'system'` follows the system whatever surrounds it, and the page follows it where there is no provider. Each boundary sets an inherited flag that the components' rules and the spring tokens build their values on; ThemeProvider and Portal now also write `data-sg-reduce-transparency` (`true`, `false` or `system`; `system` until hydrated, so the CSS follows the browser's setting from the first paint where the browser reports it), and the `.sg-reduce-transparency` class still counts as `true`. Spring tokens are worked out again at each boundary: set an override with the provider's `theme.tokens`. The spring tokens no longer use `@scope`, so the reduced springs work back to the browsers the README lists.
- **Right to left.** Anchored panels (menus, popovers, selects, pickers) and tooltips place `start` and `end` by the anchor's writing direction (`bottom-start` lines up with the anchor's right edge). An anchored panel takes its anchor's direction (a context menu, its opener's), so a menu opened from inside it does too, and a panel that changes size while open keeps the edge that meets its anchor, inside the view's padding while the anchor is in view; the direction is read again when the panel is placed again (a breakpoint may change it). A strip of tabs or segments now scrolls a chosen item into view (it stayed put) and puts its edge fades on the sides where more items wait, by the strip's computed direction (marked `data-sg-rtl`, so CSS `direction` counts too); `createOverflowStrip`'s `reveal()` also measures the item in the strip's own frame, whatever its `offsetParent`, and in layout pixels under a scaled ancestor.
- `Switch` and `Slider` no longer throw when the page changes during a drag and the pointer moves on while the next page loads (a `TypeError` from the thumb's state, already cleared), and `PageControl` no longer changes page then: their drags are now taken down with the rest of the component, not after it. A drag cut short that way (the page hidden, then shown again) ends as a cancel: no pressed look or value bubble is left, and Space or Enter on a switch always toggles it.
- `<Glass light>` turns the pointer light on even under a theme with `light: false`, and `light={false}` turns it off under a theme with `light: true`: the component's own option comes first.
- Charts wrote numbers to at most one decimal, so a non-zero value below 0.05 in magnitude (0.04) read 0 and an axis stepped by 0.25 read 0.3 and 0.8. Linear axis ticks are now written with the digits their step needs: 0.25 and 0.75; scientific notation for a step below 0.0001 or ticks from 10¹⁵, such as 2E-12; compact notation for a tick from 10,000, as for values, keeping the digits the step needs, such as 1.25M or 125만. A tick fading out during a change of scale is the one that was drawn, with its own label, and the gutter for the labels moves with the scale instead of jumping (the plot no longer shifts sideways when the labels change width). Values elsewhere (tooltips, data tables, donut totals and legends, log-axis ticks) keep up to two significant digits below 1 (0.04) and use scientific notation below 0.0001 and from 10¹⁵; -0 reads 0. A format the app gives still wins.
- `DonutChart` with no data, or no positive values, draws its ring's empty track (in the groove colour, like an empty slider rail; the strong separator in high contrast, `GrayText` in forced colours) instead of nothing. It has no slice to point at or step to, and its name says it has no data.
- Anchored panels (`Menu`, `Popover`, `Select`, `DatePicker` …) following an anchor in a scrolling area forced a layout in every scroll frame: their scroll handler wrote the panel's place and then read the area and the panel's size, and the write also forced the reads of scroll handlers after it (an `AppBar` large title). The handler now only reads, and the panel is placed in the frame that follows, before it is drawn; its size is kept from a `ResizeObserver`, and it is clipped again when that size changes. A panel opened from inside another panel is measured after that panel has moved.
- `DataTable`: a virtualised table moved its window in a task of React's own after the frame that scrolled, so that frame showed the old rows and the new ones only appeared on the next; and it moved the window on every scroll event, several times a frame on a fast wheel. While scrolling, it now moves the window at most once a frame, just before the frame is drawn.
- `Menu`, `Popover` and the other anchored panels stay with an anchor that the page's scrolling does not carry (in a fixed bar, or a bar stuck to the top of the view): they were placed in document coordinates, so a page scrolled while one was open took it away from its anchor, as a finger dragging inside the panel does on iOS. Such a panel now sits in the view's coordinates and follows a sticky anchor until it sticks.
- Anchored panels (`Menu`, `Popover`, `Select`, `DatePicker` …) whose anchor loses its layout while they are open — hidden by a responsive layout that swaps one control for another, or removed — close with the new `CloseReason` `'anchor'`. They used to be placed against a 0 × 0 box and jump to the top left of the page.
- `DataTable`: a Shift-click range was anchored to a row position, so sorting or filtering in between extended it from a different row; it is now anchored to the row's key. The keyboard tab stop stays on the grid when rows are filtered out or columns are hidden under it. The roving tab stop no longer walks every cell on each render (two native queries instead), which mattered for wide comparison tables.
- Charts: the data table kept for screen readers could be wider than its 1 px box (a table grows to its content), so a chart with a wide table — a scatter chart's four columns — made a narrow page scroll sideways. The box is now a wrapper around the table.
- Overflowing strips: a strip remembered which element owned the last wheel gesture and cleared it only on a new wheel event over the strip, so a later page scroll that reached the strip mid-way could be taken by the owner left over from an earlier gesture. Each wheel gesture now has its own owner.
- `Button` and `IconButton` with an `href` but no `component` rendered `<button href>`, which goes nowhere; they render a link (`<a>`) now. A disabled or loading link drops its `href`, keeps the link role with `aria-disabled` and ignores clicks (a router link given as `component` sees the prevented click). Buttons rendered as links take `target`, `rel` and `download`, and a disabled link no longer tints under the pointer or when pressed.
- `Switch` mounted while hidden (`display: none`, such as a settings bar a narrow layout swaps for a menu) measured itself as 0 × 0 and showed a sliver of a thumb once it appeared. It measures again when its size changes and the thumb is at rest.
- `Accordion` inside an open section of another accordion opened every one of its own sections and turned every chevron: the open state's rules reached all descendants. They reach only the section's own heading and region now.
- `Sheet` `dismissible={false}` still closed on a swipe down. A swipe down no longer closes it: the sheet resists the drag, as it does upward, and springs back on release.
- `Select` `variant="filter"` shows no helper text or error, yet pointed `aria-describedby` at the missing message. It only refers to a message it shows.
- `LineChart` drew a missing value (`null`, or anything that is not a finite number) at the bottom of the axis; the line and the area now break there, and a value alone between gaps is a dot. A gap that fills in rises from the straight line between its neighbours, and one that opens breaks the line at once.
- `Chip` with `onRemove` put its `ref` on the remove button and dropped the other attributes (`id`, `data-*`, `aria-*`…); they go to the chip, as they do without `onRemove`.
- `Avatar` without a `name` was an unnamed image; it is decorative now (hidden from assistive technology). `ActionSheet` without a `title` was an unnamed dialog; it takes `aria-label` or `aria-labelledby`. `Badge` takes a `label` (or `aria-label`) that names it as an image, so a `dot` can say what it means.
- Server rendering and hydration (now tested: a page of representative components from each entry point rendered with `renderToString`, then hydrated):
  - generated ids, which tie labels, descriptions and lists to their controls, came from a counter: each server render numbered them on, and the browser's numbers differed from the server's. They come from React's `useId` now (each separately rendered root needs its own `identifierPrefix`; see Changed).
  - Charts drew a guessed 480 px wide chart on the server but an empty box in the browser. Both render the box until the width is measured.
  - A `ThemeProvider` following the system kept the server's light, motion-on attributes in a dark-mode or reduced-motion browser. It hydrates with the server's settings and switches to the system's right after. Until then reduced motion is written `data-sg-reduce-motion="system"`, neither on nor off, so the styles and the entrance animations in the hydration commit (a `DonutChart`'s, for example) follow the browser's own setting.
  - A dialog open from the start, and the `Toaster`, rendered a portal while hydrating, though the server writes none. A portal now appears right after hydration; opened later, it still appears in the same render as the opening.
  - `Calendar` marked today by the clock of whichever machine rendered it, and never moved on: a server in another time zone, or a page left open past midnight, marked the wrong day. Today is the browser's own now, marked once hydrated and moved on at midnight (the next midnight is measured again whenever the page is shown, so a change of time zone is followed). Today is compared as a day, not as a stored instant, and the day names are written again in the new zone, so moving from Honolulu to Auckland on the same day no longer marks tomorrow. The days a calendar or picker holds itself are kept as calendar days too, not instants: the month on show, the focused day, an uncontrolled value (`defaultValue`, or a day the user chose), a range's first day and the day previewed as its end. A calendar showing November 2026 in Auckland, with the 1st chosen, keeps both after a move to Honolulu (where that instant is 31 October), and a `DatePicker` still submits `2026-11-01`. A controlled `value` is still read in the zone in force. `DatePicker` and `DateRangePicker` write their fields, and `RangeCalendar` its status line, in the new zone, so a field shows the days the form submits. A range's length counts days on the calendar, whatever the times of day (1 November 00:00 to 2 November 23:00 is 2 days in the field and in its calendar alike); years 0–99 are no longer read as 1900–1999, and a field (and `toISODate`) writes the year in four digits (`0042-03-05`; before year 1 or after 9999, a sign and six digits, `-000001-11-15`, as in ISO 8601's expanded years and what `Date` parses); a `format` callback is given the day at local noon, like every day a calendar holds, not the time of day of the value (a `defaultValue` at 09:00 used to reach it as 09:00); a range being chosen in a `RangeCalendar` with a controlled value is kept when a change of time zone makes that value read as other days; a `RangeCalendar` calls the `onPartial` it was last given; and every calendar and picker on a page shares one midnight timer. The year picker centres the chosen year when it opens (once hydrated, on the list from the browser's today); when New Year moves the list, focus stays on the focused year, or the nearest one still shown, and in sight. A calendar with neither a value nor `defaultMonth` shows an empty grid until then in server-rendered HTML.
- `CardProps` was typed for a `<div>` even when `interactive` renders a `<button>`; an interactive card takes a button's attributes now (a union on `interactive`), and its `ref` is an `HTMLElement`.
- In Safari, a menu, popover or dialog opened from a button inside a focusable container (a tab panel, a scrolling region) gave focus back to the container on close, since Safari focuses the nearest focusable ancestor of a clicked button rather than the button. Focus now goes back to the pressed button, as it already did when nothing was focused. The media viewer returns focus to the thumbnail of the photo it closes on, not the one it opened from.
- Charts and data they did not expect. `niceTicks` never ended on a large, narrow domain (nanosecond timestamps: a step below the values' float resolution did not move them), rounded a tiny one to zeros, and gave `NaN`, `Infinity` or no ticks near the largest numbers; it now steps by index, never finer than the values can show, writes each tick at the step's precision, keeps every tick finite, widens the step rather than stop short of the domain's end, and never collapses onto one tick when both ends round to the same step (`0.31` to `0.31000000000000005` gave `[0.31]`, an axis spanning nothing). `LineChart`, `BarChart` and `DonutChart` threw when the pointer or the arrow keys met empty data, and all four charts (with `ScatterChart`) threw when the data shrank under a point being shown; such a point is let go, and does not come back when the data grows again. `BarChart` took `NaN` and `Infinity` as values (one `NaN` made the axis 0–1); they are gaps, as in `LineChart`. `DonutChart` showed a total of 1 when empty or all zero, and a `NaN` value spoilt every share; it shows the real total (0), a value that is not a finite number reads "—" and counts as 0. A negative value counted as 0 in the ring but showed a negative share (−50%); it shows 0%. Very long series no longer overflow the call stack (`Math.min(...values)`), gaps in a sparse `LineChart` are bridged in one pass instead of a search per gap, and the data table kept for screen readers is built when the data changes, not on every frame of a move.
- `MediaViewer`: opening it with no `items` threw after taking the page's focus and scroll (also from a `getOrigin` that looks the item up); it opens with its bar alone, and the page's scroll and focus are given back whatever goes wrong while it opens. A controlled `index` changed by the parent updated the caption and counter but left the photos where they were (a blank stage); the track pages there on the paging spring, or fades the photo in with reduced motion. A page change the parent declines (keeping its `index`) moved the photo on while the caption, counter and names stayed; the track follows the index the parent keeps, back from where a swipe let go. Sizes read from loaded images were kept by position, so new `items` took the old photos' shapes; they are kept by `src`, an item's own `width` and `height` come first, and a source that leaves `items` is forgotten. A page button disabled under the focus (its end reached, or the items changed) or removed (one item left) dropped the focus to the page, and the arrow keys with it; focus moves to the other page button, or to the viewer. A swipe down asked the browser for running animations on every move (a style recalculation per frame); it asks once per gesture.
- `DataTable`: in a virtualised table the focused cell and the only tab stop were lost when their row scrolled out of the rendered window; the nearest row in sight in the column takes both (clear of the sticky header and pinned rows, so focus does not sit unseen and the next arrow key does not scroll back), and focus only when the grid still held it. A resize measured the window with the first render's row height and row count (after `density` or the rows changed, it showed the wrong rows). Clearing the selection of many rows searched every key per selected key; `Date` values sorted by their text (by weekday) and now sort by time, with an invalid date among the empty values; a column mixing types sorts numbers, then dates, then text, the same whatever order its rows come in.
- Overlays opened from other overlays:
  - A list opened from a popover (a `Select`, `Menu` or `DatePicker` inside a `Popover`) is its own portal, so pressing one of its options counted as a press outside the popover and closed it. A press inside any layer opened above a panel no longer closes that panel.
  - A dialog opened by a `Menu` item or an `ActionSheet` row gave focus to the page when it closed, because the item had gone with its menu. Focus now goes where that menu or sheet would have returned it (the menu's button), also when the dialog closes while the menu is still folding away.
  - Tab from a popover's last control (or Shift+Tab from its first) left the popover open and could carry focus off the page, or out of the dialog around it. The popover now closes (`onClose('backdrop')`): Tab moves on from its anchor, inside the dialog's focus trap when there is one, and Shift+Tab lands on the button. A Tab that the popover's content handles itself (a text area that indents) is left to it. Through a menu opened in a popover in a dialog, Tab still ends up inside the dialog. Controls in a disabled `<fieldset>` do not count as the popover's last stop.
- `Menu` swallowed Tab. As in the WAI-ARIA menu pattern, Tab and Shift+Tab now close it (`onClose('backdrop')`) and move on from its anchor (not from a field that had focus when a shortcut opened it). Once its `open` turns false, an anchored panel is `inert` while it folds away, so Tab cannot land in it; a panel whose parent keeps it open stays usable.
- A `MenuItem` given an `onClick` lost its own click handling: the item no longer closed the menu or called `onSelect`. Both run now, the app's `onClick` first; calling `preventDefault()` in it keeps the menu open.
- Anchored panels whose anchor was hidden or removed without a scroll or resize stayed open where the anchor had been; they now close with `'anchor'` as soon as the anchor leaves the layout. A panel whose `anchor` option changes to another element while it is open also closes with `'anchor'`, instead of following the old element. A panel that opened with no anchor (a ref still `null` on the first render) or a `DOMRect` is placed against the new anchor when it arrives or moves, and follows it if it is an element.
- `Dialog` and `ActionSheet` called the `onClose` from the render they opened in when Escape was pressed; they call the latest one, as `Sheet` and `Drawer` do.
- Escape pressed to end an IME composition (Korean, Japanese) in a text field closed the overlay around it; it is left to the field now.
- A modal overlay left the whole app exposed to assistive technology when the app held a live region anywhere (a data table, stepper, chart or calendar announcement). Only a live region or the toaster at the top of `<body>` is left exposed now.
- Focus traps tried to focus controls inside a closed `Accordion` section (`inert`) or a disabled `<fieldset>`, under `visibility: hidden` or with `tabindex="-1"` (a `Tabs`' inactive tabs), and Tab stuck there. They skip them now, pass over a control that does not take focus, and stop once per group of native radio buttons (on the checked one), as browsers do.
- `Sheet`, `Drawer` and toasts could close when a swipe was cancelled (the system took the pointer). A cancelled swipe springs back.
- `ContextMenu` lost its right-click, long-press and keyboard listeners when its child replaced its element; they move to the new element.
- Core: for overlays built on `@satin-glass/core`, `inLayerAbove(el, target)` tells whether a press is inside a layer opened above `el`'s; `tabFrom(from, back)` moves focus on from an element as Tab would, inside the focus trap or layer that holds it; `canFocus(el)` tells whether Tab can stop on an element now; `pushLayer` takes `back` (where the layer gives focus back to, used when a layer opened from inside it loses its opener) and `tab` (the layer's own Tab handling, for `tabFrom`). A layer holds what is inside its own element (and a scrim beside it in its portal), so two panels mounted in one container are told apart.
- Toasts under reduced motion faded out in 140 ms instead of the 110 ms the design language sets for leaving.
- Docs: the option tables of components whose props type is a union listed only the options every member shares (`Skeleton` showed `variant` alone); every member's options are listed now, each marked with when it applies ("Only with `variant="circle"`"). Descriptions read as sentences, and the props check fails on an option without one.
- Disabled `Select`, `DatePicker`, `DateRangePicker` and `TimePicker` still submitted their value with a form; their hidden inputs are disabled with them now, as `Combobox`'s were. Disabled pickers were also dimmed twice (the field and its button each to half, about a quarter in all); they are dimmed once, to half, as a disabled `TextField` is.
- `Slider` without a value started at 0 even when `min` was above it, and announced 0; it starts at `min` now, and a value outside `min`–`max` is shown and announced within the range. After `min` or `max` changed, a resize placed the thumb by the old range, and `onChangeEnd` was the one from when dragging was last set up; both follow the latest props.
- `Stepper`: pressing and holding a button took one more step on release; the release ends the repeat. A tap and a keyboard press still take one step.
- `Combobox`: a choice the (controlled) parent did not take left the chosen text in the field while the form submitted the old value; the field shows the value's text again. A choice the parent takes, and a clear, no longer also report a `'restore'` to `onInputChange` (a refused choice still reports `'select'`, then the `'restore'` that puts the value's text back). A controlled value whose option arrives later (options loaded after the value) shows the option's text instead of the raw value, unless someone is typing. New results (a server search with `filter="none"`) keep the active option by its value, or make the first one active while the list is open, so Enter no longer takes whatever came to sit at the old position; a multiple choice that leaves the results (results that depend on the text) makes the first enabled option active, not the chosen one's old position.
- `DateRangePicker`: closing and reopening it within a moment of finishing a range closed the new opening; the close that follows a choice is cancelled by any other close or open.
- `Calendar`: Enter on the year grid threw when `min` was later than `max` (no years to show).
- `Select`: Tab left the list open (and Escape still bound to it) when there was nothing to choose — no options, or a disabled one active; Tab always closes it now. Space during a type-ahead search is part of the search ("new y"), as the WAI-ARIA practices describe, instead of choosing the option so far; a search ends when the list closes, and while it is closed a search that found nothing is not carried on ("z" then "n" finds New York).
- `Wheel` (and so `TimeWheel` and `TimePicker`): typing "7" found nothing on a column written with leading zeros ("07"). Type-ahead still looks for a row that starts with what was typed first; only when none does, it reads rows without their leading zeros, so "7" finds 07 on an hour or minute wheel, and still 70 on a wheel that has one.
- `Checkbox`: a click cleared the dash of an `indeterminate` box even when the app kept it indeterminate; it is put back.
- `Banner`: a double click on the close button called `onDismiss` twice.
- `FilterBar`: the clear button moved focus before the cleared controls rendered, so with a multiple `Combobox` it could land on a chip's remove button that then went away (focus fell to the page), and it did not pass over disabled controls. Focus now moves after the update, to the first control that takes it, links included (passing over one the layout hides).
- `Pagination`: in the narrow layout, where the page buttons are hidden, screen readers heard no current page (the "3 / 20" was hidden from them); it is said there ("Page 3 of 20"; with `labels.page`, the app's label and the count, "Seite 3 / 20").
- `TabBar` made `draggable` after it first rendered stayed tap-only, and `Tabs` switched from `variant="pill"` to the underline had no sliding drop and did not scroll; both set up again when these change (a change of `draggable` alone sets up only the drop, so the strip stays where it was scrolled). Taking the drop or the scrolling strip away (core `createBridge` and `createOverflowStrip`'s `destroy()`) now also clears what they marked on the track: the edge fades, and a press, drag or hover in progress; an edge-fade update already queued then is ignored.

## 0.5.0 — 2026-11-21

New components for screens that show and choose data (a meter, a group of people, a timeline, a drawer from any edge, a combobox, and a recipe for the filter row above a table); a theme setting for flat grooves; depth that reads in dark themes; motion reworked where it did not answer the hand (accordion, timeline, charts, switch, checkbox, media viewer, overflowing strips); and a consistency pass over every component against the design language, which fixed focus, stacking, right-to-left and reduced-motion faults and a Safari afterimage source.

### New
- **`Meter`** (data): a value within a known range (storage, a quota, a score), `role="meter"`. The track is a groove and the fill is flat from the inline start. `low` / `high` / `optimum` rate the value the way `<meter>` does (success, warning, danger), and `status` says it in words. An invalid value shows a localised "unavailable". It changes at once: the value comes from data, not a hand.
- **`AvatarGroup`** (controls): overlapping portraits parted by a ring in the colour they sit on (`--sg-avatar-ring`), and +N for the rest (`max`, `total` for a server count); +N is a button with `onMoreClick`, which gets the event so a popover can anchor to it.
- **`Timeline`, `TimelineItem`** (layout): an ordered list on a connecting line. Steps (`status`: done / current / upcoming, `aria-current="step"`, status read aloud via `labels.status`) and events (`tone`, `icon`) are separate in the type. A new current step sends the position dot along the line on the smooth spring, filling the lines it passes and drawing the checks of the steps it passes, then knocks the ring on arrival; chosen mid-way it turns from where it is, and however fast the steps change every mark ends right. Rows that come and go open and fold their height.
- **`Drawer`** (overlays): a modal panel from a side edge (`side` is logical), named by a title or an aria-label. It enters at the smooth spring's pace with the gentle one's damping, follows a drag toward its edge 1:1 and leaves past a third of its width or on a flick. It also docks to the top or bottom edge (`side="top" | "bottom"`, `height`, default half the screen): a full-width tool panel such as a console or a log, dragged away by its header. With `resizable` a grip on its free edge sets the height (dragged 1:1 between `minHeight` and `maxHeight`; a focusable separator, Up / Down by 16 px, Home / End), kept across openings or controlled with `height` + `onHeightChange`. Drawers enter at the smooth spring's pace with the gentle one's damping (the sheet's gentle spring dragged a wide panel in too slowly).
- **`Combobox`** (selection): a text field whose suggestions narrow as you type, for one value (WAI-ARIA editable combobox with list autocomplete). Server search with `filter="none"`, `inputValue` / `onInputChange`, `getOptionText`, `loading`; the typed part is emphasised; IME composition is left alone.
- **`createTheme({ grooves })`**: `'inset'` (default) cuts level −1 parts in (rails, fields, segmented and stepper troughs); `'flat'` draws the same parts as a flat tint. Only the grooves change. A nested theme inherits the setting unless it sets its own, and high contrast keeps the groove outline either way.
- **FilterBar recipe** on the tables page: search, filter selects and toggle chips in a named group, with the applied count and one clear.

### Changed
- Dark themes tell height by light: surfaces and glass step lighter than the page, raised and floating things get a lit top edge (`--sg-lit-edge`), and grooves are darker than their surroundings with a faint rim (`--sg-groove`, `--sg-groove-soft`, `--sg-groove-hover`).
- `Select` and the date, range and time picker triggers are grooves like the text fields beside them (they hold a form value). Inline and filter selects stay flat.
- Filled buttons are flat (the accent marks the main action; raised is for handles and the chosen value), and large buttons take the control radius, 12. Banners and outlined cards get the dark top light and their high-contrast outline; an interactive card brightens a little on hover instead of lifting. In high contrast the tab bar, sidebar and open calendar chip mark the selection by outline alone.
- `Accordion` opens as one motion, as the menus bloom: the region on the personality's smooth spring with the chevron on it, and the content coming out from behind the heading on the pop spring (a little small by the squash), folding back behind it on closing; a press mid-way turns back from where it is. The CSS `fr` transition, whose overshoot was cut off so every personality unfolded alike, is gone.
- Charts move their scale, gridlines, ticks and marks together on one progress when the data or the visible series change (the personality's smooth pace, no overshoot); leaving ticks fade out, new ones fade in. A resize redraws at once. The switch's knock against the end of its rail runs on the personality's pop spring instead of fixed keyframes.
- Overflowing segmented controls, tab bars and tabs can be browsed without choosing: a vertical mouse wheel scrolls the strip sideways (one wheel gesture stays with what it started on: at the strip's end it stops, and a fresh turn after a pause scrolls the page; a gesture begun on the page keeps scrolling the page over the strip), and a mouse drag that does not start on the selection pans the strip 1:1 and chooses nothing, coasting on from the speed it is let go at (a fling, as touch and trackpads do natively); wheel notches ease rather than jump. Only a drag that starts on the selection moves the drop. Strips that fit are unchanged.
- Badges take their own fill (`--sg-badge-fill`): the same red in light themes, a step calmer in dark ones, where the light theme's red glared. A tab bar badge's ring is the bar's own glass instead of an opaque ring that read as a dark border in dark themes.
- A modal layer (dialog, sheet, action sheet, media viewer, drawer) hides the rest of the page from assistive technology (`aria-hidden`); layers opened above it and live regions stay reachable. Anchored menus, even with a scrim, do not.
- `Avatar` shows the initials when its picture fails to load.
- Exits (sheet, action sheet, toast, anchored panels, media viewer) and the reduced-motion stand-in fades take their times and curves from named values in core (`timing`, `easing`), unchanged in pace. A dismissed banner fades without shrinking, then closes the gap.
- Design language: the navigation stack names `smooth` (quick, for back-and-forth); sheets drag by their grabber and action sheets do not; the sidebar changes its tint in place while the tab bar's travels; the last breadcrumb is marked by weight and colour; chosen-value markers (date beads, the wheel lens) stay raised inside glass picker panels.

### Fixed
- On an overflowing tab bar or segmented control on a phone, a drag that started on the selection scrolled the strip instead of moving the drop where the browser let the strip take the finger despite `touch-action` (iOS Safari). The first sideways move of a drop drag is now cancelled so nothing scrolls under it; an up-or-down swipe still scrolls the page.
- Timeline: the dot that travels between steps was the list's last child, so the last step was not `:last-child` and drew a line and a gap after it (and an `<ol>` held a non-item). The dot is now the list's first item, hidden from assistive technology.
- The media viewer closed into a thumbnail of a different shape: the whole photo shrank inside the square crop and swapped to the thumbnail at the last frame, and where scrollbars always show it landed half a scrollbar off (it measured the stage before the scroll lock widened it). The photo now folds into the thumbnail as the thumbnail shows it, cropped and rounded, and opens out of it the same way; it measures the stage itself. Paging by swipe keeps the top bar, as the buttons do (hiding it per flick made it bob).
- Where scrollbars always show (a mouse on Windows, macOS set to always), the browser's own scrollbar drew a grey bar on a white groove inside the sidebar, menus, select lists, dialogs, sheets and drawers. Their scroll areas now have a thin scrollbar with no groove, its thumb a faint tint while the pointer is over the area (solid in high contrast); overlay scrollbars are left as they are.
- In Safari, a layer opened by a click (dialog, sheet, drawer) gave focus back to nothing on close, since Safari does not focus a clicked button; the control last pressed stands in for it.
- Finished animations held their end values: each kept its own compositing layer (a source of Safari afterimages) and masked later inline style or class changes on the same property. `animate()` and the CSS entrances now let go once done (`fill: backwards`), as does `fade()` fading in; only exits and the navigation stack's pages and the lifted preview hold their end.
- The drawer closed on a spring; it leaves on the same short ease-in as the sheet, from wherever it is. The remaining literal timings (navigation fades, the lifted preview's return, the range band, a picker closing after a choice) are named in core `timing` / `easing`.
- Right to left, the navigation stack slid pages in from the wrong side and cast its edge shadow on the wrong edge (new `--sg-shadow-edge-end`), and the bar meter filled from the left. RTL rules also match a `[dir="rtl"]` ancestor, since bundlers rewrite `:dir()` into a language list.
- A cancelled swipe back returns on `smooth`, as other returns to place do.
- High contrast: a chosen chip gets the selection outline, and the current month or year keeps its stronger outline.
- Presses press by size: chips 0.965 like buttons, the +N avatar 0.9 like days and weekdays. Large button groups take the control radius, and their inner corners follow `--_nest`. The current page's bead fades its shadow in with its colour.
- Unchecking a checkbox undrew its tick on a bouncing spring that outlived the box's colour and, at its end, wrapped the dash into a speck. The tick now fades with the box; it draws only on the way in, and its draw stays inside the dash so the overshoot never opens a gap.
- Dragging a switch toward off showed a different rail colour from the resting off rail.
- Segmented controls, tab bars and tabs whose chosen item is disabled (or whose first item is disabled with no value) left the whole group out of the tab order; the first enabled item takes Tab now, and the default value skips disabled items.
- Toasts could be covered by a dialog opened after them; their portal now stacks above every dialog.
- A `Portal` with no `ThemeProvider` above wrote light, motion-on settings over the system ones (colour scheme, reduced motion).
- Menu and action sheet rows reached by keys show the focus ring, not only the fill a pointer shows; an invalid select keeps its focus halo (in the error colour), as text fields do.
- Right to left, the segmented, tab bar and tabs indicator stayed put or collapsed: its walls assumed the first item was leftmost.
- Reduced motion left a few presses and lifts moving (tab bar action, +N avatar, donut slice, context menu preview); press timings and the glass press light came from raw values and use the instant token now (the CSS rule check reads `transition-duration` and delays too).
- The tab bar sits on the bar layer (`--sg-z-bar`); the chosen segment has the raised sheen like the wheel lens; clear glass leaves the shadow to its level and keeps the solid rims in high contrast.
- Search fields showed the browser's own clear button beside the field's.

## 0.4.0 — 2026-11-20

The library gets its own name and its foundations: six design principles, a satin glass material, depth by part, corners from one source, focus, contrast and settings that hold everywhere, and checks that keep the CSS to these rules. It ships per category, and the wheel, calendar, action sheet and tab bar are redrawn in that language.

From this release on the changelog is in English; the entries for 0.3.0 and earlier are in Korean.

### Breaking changes
- **Renamed from Glass Layer to Satin Glass**, after satin (acid-etched) glass.
  - Packages: `@glass-layer/tokens|core|react` → `@satin-glass/tokens|core|react`.
  - CSS: classes `gl-*` → `sg-*`, custom properties `--gl-*` → `--sg-*`, data attributes `data-gl-*` → `data-sg-*`. The older entries below use the new names.
- `TabBar`: dragging the selection along the bar is opt-in with `draggable` (off by default; a tap selects).
- `TabBarAction` sits inside the bar after a hairline as an icon cell pressed like a tab, and has no `variant`.
- `Calendar`: the title is two chips (month and year, in the locale's order) that open month and year grids; `monthPicker="wheel"` keeps the wheels. `openTo` gains `'year'`.
- `TimePicker`: turning the wheels changes a draft; Done, Enter or a click outside commit it (`onChange` once), Cancel or Escape restore the previous time.
- Focus is drawn as an outline (`--sg-focus-outline`, `--sg-focus-offset`); `--sg-ring` is gone. `--sg-depth-well` is gone (a wheel's column is a groove).
- `Glass`: `variant` sets only fill and blur; `level="overlay"` casts the overlay shadow. Sheets, dialogs and action sheets are overlays; menus, popovers, list boxes, panels and toasts float.
- Components no longer take a `motion` prop (21 of them had one). The motion personality is set for the app with `createTheme({ motion })` and for a part of it, or a single component, with `<MotionScope motion>`; open panels follow it through their portal. `MotionScope` drops `bare` and keeps the same element when `motion` is unset.
- `TabBar`: `compact` becomes `showLabels={false}` (icons only; a tab without an icon keeps its label).
- `EmptyState`: `compact` becomes `size="sm"`. `Sheet`: `size` becomes `height` (`'auto'` | `'full'`).
- `Skeleton` takes `size` only with `variant="circle"`; `Checkbox` and `Radio` no longer pass the native `size` attribute.
- The calm motion personality's bouncy spring no longer overshoots (damping 0.72 → 0.9), and the pop springs of the three personalities are spread apart.

### Foundations
- **Six principles** open the docs and `docs/design-language.md`, highest first: satin glass, two lights, surface tension, fingertip touch, small and rare delights, and smooth for everyone.
- **Satin material**: a fine etched grain over the glass fill, and a wide, faint sheen that follows the pointer; the fixed top light keeps the form. No refraction.
- **Depth by part**: six levels (groove, page, surface, raised, floating glass, overlay) and depth tokens declared on every theme element. Paths (rails, slots, a range's band) are grooves; what is held or chosen is raised; a handle has a light face in every theme; a chosen value is an accent bead. How a selection shows is decided by its role, each with a high-contrast form.
- **Blur budget**, measured: glass inside glass draws flat, at most three blurred surfaces over any point and six large ones on a screen.
- **Corners** from one source: parents declare `--_radius` and `--_nest`, children use `calc(var(--_radius) - var(--_nest))`.
- **Focus, contrast and settings**: focus survives high contrast, selected states and forced colours; contrast is checked per state (hover, press, placeholders in fills, text on clear glass over a white photo); in high contrast depth becomes outlines from the same tokens; the nearest theme boundary decides shadows, reduced motion and reduced transparency, and portals carry the resolved settings.
- **Tokens reach every component**: control text roles (`--sg-text-control-*`, `label`, `item`), `Stack` gaps from the spacing scale, radii, shadows and times from tokens. The motion tables in the docs are generated from the springs.
- **One floating bar per screen**: `AppBar` takes `attached` (flush, opaque, a hairline under it); a floating tab bar goes with an attached top bar.

### Components
- New: **`RangeCalendar`** and **`DateRangePicker`** pick a start and an end on one grid (`minLength` / `maxLength`, days or nights, ISO 8601 interval in forms). The days between lie in a tinted groove whose head follows the pointer.
- `Wheel`, `WheelGroup`, `TimeWheel`: no drum or groove; a still, raised lens that squeezes the way the rows go and pops as a row arrives; a spring pulls the nearest row in (no scroll snap); `disabled`.
- `Calendar`: the year grid fades only where more years wait.
- `ActionSheet`: one glass panel with menu-like rows and a quiet close row.
- Anchored panels (popovers, menus) are clipped where the scroll area around their anchor clips it.
- 0.3 parts follow the depth rules: the bar meter's track is a groove, the current page is an accent bead, stat cards and banners take the card radius, and cards and list groups get an edge in high contrast.
- Menus and other blooms differ by motion personality (calm settles without overshoot, playful overshoots about 16 %).

### Packaging
- Three packages as before, versioned together; an app installs `@satin-glass/react` only.
- **Per-category entry points**: `@satin-glass/react/{foundation,controls,layout,navigation,selection,overlays,feedback,data}`; the root still exports everything.
- **Per-category stylesheets**: `css/<category>.css` (foundation first, then any order), `styles.css` with all of them, and `styles.layer.css` inside `@layer satin-glass`.
- Apache-2.0 license with `LICENSE` and `NOTICE` in each package; npm metadata (description, keywords, repository, `publishConfig.access`).

### Project
- English `README.md` with a Korean `README.ko.md`, and a short README per package.
- `CONTRIBUTING.md` (Linux kernel style commits in English, `Signed-off-by` under the DCO, `Reviewed-by` for reviewers, AI agents named with their model), `CODE_OF_CONDUCT.md` (Contributor Covenant 2.1), issue and pull request templates.
- The icon, in the README and as the docs' favicon and logo.

### Tests and tooling
- `pnpm test:changed` and `pnpm e2e:changed` run only what covers a change; the full `pnpm e2e` still gates releases.
- New e2e suites: `css-split`, `focus`, `settings`, `corners`, `blur-budget`, `wheel-motion`, `range`; `core/test/css-rules.test.ts` checks every stylesheet for animated properties (with an allowlist that gives a reason per exception) and for raw radii, shadows and times.

## 0.3.0 — 2026-11-19

표·차트·지표 같은 데이터 컴포넌트와 휠·시간·요일 선택, 단계 탐색(`NavigationStack`)을 추가했다. 새 컴포넌트를 기존 컴포넌트와 같은 어휘와 모션으로 맞췄고, 휴대폰에서 터치 끌기가 시작하자마자 끝나거나 hover가 남던 문제를 라이브러리 전체에서 고쳤다.

표, 차트, 지표처럼 숫자를 다루는 화면에 쓰는 컴포넌트를 추가했다. 처음에는 한 화면의 모양을 따라 만들었으나, 특정 화면에만 맞는 부분을 걷어 내고 기존 컴포넌트와 같은 어휘로 정리했다(아래 '정리' 참고).

### 문서 구성
- 컴포넌트는 기존처럼 범주별 페이지에서 하나씩 보여 준다.
  - 내비게이션: 탭, 페이지 이동
  - 선택: 필터 셀렉트
  - 구성과 미디어: 펼치는 구역
  - 새 페이지 '상태와 피드백': 태그, 배너, 빈 상태, 툴팁
  - 새 묶음 '데이터': '표', '차트와 지표'
- 대시보드 예제는 그다음에, 이 컴포넌트들만 조합한 가상 스토어 운영 화면으로 바꿨다(개요·주문·상품 탭, 제목이 있는 카드, 필터, 일괄 선택, 상품 시트). 데이터는 모두 지어낸 것이다.

### 새 컴포넌트: 휠, 시간, 요일, 단계 탐색
- **`Wheel` · `WheelGroup`**: 고정된 띠 아래로 값이 굴러가는 열. 많은 값 중 하나를 빨리 고를 때 쓴다(백 년 중 한 해, 시와 분).
  - 브라우저 자체 스크롤과 스크롤 스냅 위에 만들어, 손가락 튕기기와 트랙패드의 관성이 그대로 살고 한 칸에 멈춘다.
  - 마우스는 끌기(튕기기 포함), 휠 굴리기, 칸 누르기로 쓴다.
  - 띠에서 먼 칸은 원통처럼 기울며 흐려진다. 칸이 아니라 칸 안의 글자에 그려서, 스냅 위치가 흔들리지 않는다.
  - 열마다 spinbutton이다. 위아래는 한 칸, PageUp/PageDown은 `pageStep`칸, Home/End는 양 끝으로 간다. 숫자나 글자를 치면 그것으로 시작하는 칸으로 간다(1·9·8·0 → 1980년).
- **`TimePicker` · `TimeWheel`**: 시·분(·오전/오후) 휠.
  - 값은 24시간 "HH:mm"이다. 오전/오후 표시와 그 앞뒤 순서는 언어를 따른다(`오전 7:30` / `7:30 AM`, `hour12`로 바꿀 수 있음).
  - `minuteStep`으로 분 간격을 정한다.
  - 필드는 날짜 선택과 같은 고정 패널로 열린다. 값이 없으면 지금 시각(간격에 맞춤)이나 `openTo`에서 시작하고, Enter로 닫힌다.
- **`WeekdayPicker` · `describeWeekdays`**: 여러 요일을 고르는 둥근 토글이다(알람 반복, 영업일).
  - 달력 날짜와 같은 모양이고, 고르면 가운데에서 채워진다(pop 스프링).
  - `describeWeekdays`는 고른 요일을 '매일', '주중', '주말', '월, 수, 금'처럼 말로 바꾼다.
- **`Calendar` · `DatePicker`: 연도와 월로 바로 가기.**
  - 제목('2026년 11월')을 누르면 그 자리에 연도와 월 휠이 열린다. 크기가 같아서 패널이 튀지 않는다.
  - `openTo="month"`이면 처음부터 휠로 열리고, `defaultMonth`로 처음 보여 줄 달을 정한다(생년월일).
  - 연도 휠은 `min`~`max`, 없으면 오늘 앞뒤 100년이다. 범위 밖의 달은 건너뛴다.
- **`NavigationStack` · `NavigationPage` · `useNavigation`**: 한 영역 안에서 깊이 제한 없이 들어가고 나오는 탐색이다(설정 › 프로필 › 계정 보안 › …).
  - `push`하면 다음 페이지가 오른쪽에서 덮으며 들어온다. 아래 페이지는 3분의 1만큼 밀려나며 어두워진다.
  - 뒤로 버튼에는 아래 페이지의 이름이 붙는다. 터치에서는 왼쪽 가장자리에서 밀어도 돌아간다(손가락을 따라오고, 짧으면 제자리로 돌아감).
  - 아래 페이지는 그대로 두어 스크롤과 상태가 남는다. 숨겨진 페이지는 `inert`라 키보드와 화면 낭독기가 닿지 않는다.
  - 포커스는 들어가면 새 페이지 제목으로, 나오면 그 페이지를 연 줄로 간다. Safari처럼 클릭이 포커스를 주지 않으면 제목으로 간다.
  - 동작 줄이기에서는 교차 페이드다. `popToRoot`는 맨 위 페이지를 첫 페이지 위로 바로 밀어낸다.
  - 뒤로 갈 때 떠나는 페이지가 끝나는 순간 한 프레임 화면을 다시 덮던 번쩍임을 고쳤다(사용자 확인으로 발견). 끝난 애니메이션을 지우지 않고, 그대로 둔 채 페이지를 뺀다. 프레임마다 위치를 기록하는 회귀 검사를 넣었다.
- 문서:
  - '선택' 페이지: 생년월일 필드, '시간과 요일' 절(알람 예시)
  - '목록과 표시' 페이지: 4단계 설정 탐색 예시
- 검사:
  - `tests/e2e/pickers.mjs`(엔진 3종 + 모션·대비·동작 줄이기 변형)
  - `touch.mjs`에 실제 터치 검사 추가(휠 튕기기 관성, 가장자리 밀어 뒤로 가기)

### 일관성 검토로 맞춘 것 (0.3 컴포넌트를 0.1·0.2와 비교한 독립 검토)
- **차트 모션이 라이브러리 스프링을 따른다.**
  - 처음 그려질 때: 막대는 'bouncy', 도넛은 'smooth', 선은 넘치지 않는 'gentle' 스프링을 쓴다. 전에는 고정 이징으로 차분한 성격에서도 튀었다.
  - 데이터가 바뀔 때: 값마다 스프링으로 옮겨 가고, 도중에 다시 바뀌면 속도를 이어 간다.
  - 동작 줄이기: 다른 컴포넌트처럼 140ms 페이드로 나타난다.
- **툴팁 모양을 하나로**: `Tooltip`과 차트 툴팁 모두 테마 색의 작은 떠 있는 카드다(전에는 어두운 알약형과 흰 카드 두 가지). `Tooltip`은 이제 110ms로 사라진다. 다음 툴팁으로 넘어갈 때는 바로 사라진다.
- `Accordion`: 머리에 hover와 누름 표시를 더했다(목록 줄과 같다). 동작 줄이기에서도 화살표가 짧게 돈다.
- `Pagination`: 높이를 작은 컨트롤 크기(32px)에 맞추고, 버튼처럼 눌리면 들어간다(0.965).
- `Tabs`:
  - 숫자나 글자 배지는 라이브러리 `Badge`(중립)로 그린다. `TabBar`처럼 나타날 때 튀고 바뀌면 통통 튄다.
  - 굵게 바뀌어도 탭 폭이 그대로다(세그먼트와 같은 방식).
- `Tag`: 고대비에서 soft 태그에 테두리를 그리는 규칙이 적용되지 않던 것을 고쳤다.
- `DataTable`: 불러오는 중 막대가 동작 줄이기에서도 미끄러지던 것을 고쳤다(진행 표시처럼 깜박임). 막대가 왼쪽 밖에서 들어온다.
- 필터 셀렉트 높이를 칩, 작은 버튼과 같은 32px로 맞췄다.
- `BarMeter`의 `tone="info"` 색을 추가했다.
- 반경을 `--sg-radius-xs` 토큰으로, 포커스 링을 `--sg-ring`으로, 동작 줄이기 페이드를 140ms로 맞췄다. 배너가 닫힐 때 높이는 넘치지 않는 스프링으로 줄어든다.
- 그대로 둔 것: `motion` prop이 일부 컴포넌트(Accordion, Tooltip, Banner, 차트, DataTable)에 없다(상위의 `data-sg-motion`은 따름). 크기 이름도 섞여 있다(`density` / `compact` / `size`). API 차이라 0.4에서 함께 정리한다.

### 정리 (0.3 안에서 바뀐 API)
- 의미 색 이름을 `Tone`(`neutral`·`accent`·`info`·`success`·`warning`·`danger`) 하나로 맞췄다. `Tag`, `BarMeter`, `Sparkline`이 쓴다.
- `Tag`: `variant`는 `soft`·`outline`만 남겼다. 점선 밑줄 `text`는 뺐다(용어 설명은 `Tooltip`으로). 나머지 `span` 속성은 그대로 전달한다.
- `Level`(세기 막대)은 뺐다. 한 화면에만 쓰이던 표시다.
- `Tabs`: `variant="pill"`을 뺐다. 필터처럼 고르는 줄은 칩이나 세그먼트로 만든다. 탭이 많으면 세그먼트·탭 바처럼 가로로 스크롤되고 끝이 흐려진다.
- `Stat`: 방향을 읽어 주는 말을 `words` 대신 `labels`로 받는다(다른 컴포넌트와 같은 이름).
- 표 셀 클래스 이름을 바꿨다: `sg-cell-best` → `sg-cell-strong`, `sg-cell-warn` → `sg-cell-warning`, `sg-cell-alert` → `sg-cell-danger`, `sg-cell-bar` → `sg-cell-meter`.
- `DataTable`
  - 행 선택 상자는 라이브러리 체크박스와 같은 마크업·모양·모션(체크 표시가 그려짐)이다. 머리글은 `Checkbox`, 행은 같은 마크업을 컴포넌트 없이 그린다(5,000행을 빠르게 굴릴 때 행마다 컴포넌트를 두면 프레임이 떨어졌다).
  - 요약 행에서 해당 없는 칸은 "–" 대신 빈칸으로 둔다.
  - 높이가 정해진 표에서 Firefox가 스크롤 상자를 Tab 정지점으로 하나 더 만들던 것을 막았다.
- 새 `CardHeader`(제목, 설명, 오른쪽 컨트롤): 차트나 표를 담는 카드의 제목 줄.

### 화면 검토로 고친 것 (2× 확대, 엔진 3종, 프레임 단위 추적 + 독립 리뷰)
- **숫자가 같은 폭이 아니었다(라이브러리 전체).** 기본 스타일의 `font-feature-settings: "tnum" 0`이 표·지표·차트·페이지 이동의 `font-variant-numeric: tabular-nums`를 모두 덮고 있었다. 기본값과 같은 `"tnum" 0`을 빼서, 같은 폭 숫자를 요청한 곳에서 실제로 켜지게 했다.
- **표 머리글**
  - 끝 정렬 열의 머리글이 2px 높았다. 인라인 flex가 정렬 아이콘을 기준선으로 삼았기 때문이다. 이제 셀 아래쪽에 맞춘다.
  - 둘째 줄(단위)이 있는 열과 없는 열의 제목 높이가 달랐다. 이제 어느 열에든 둘째 줄이 있으면 나머지 열도 빈 줄을 두어 제목이 한 줄에 선다.
  - 정렬 화살표가 둘째 줄 옆에 붙던 것을 제목 옆으로 옮겼다.
  - WebKit에서 정렬 방향이 보이지 않았다. CSS `d` 속성이 없어서 위아래 화살표가 늘 같이 보였다. 이제 두 화살표를 transform·opacity로 바꾸고, 모든 엔진에서 스프링으로 움직인다.
- **전체 선택 상자**가 머리글 아래 선에 붙어 있었다. 이제 머리글 글자 줄 가운데에 둔다.
- **고정 요약 행**이 스크롤하면 머리글 밑으로 사라졌다. 이제 머리글 바로 아래에 붙어 있다.
- **고정 열**
  - 키보드로 옮긴 셀이 고정 머리글·요약 행·고정 열 뒤에 가려졌다. `scroll-padding`으로 피하게 했다.
  - 마지막 고정 열의 구분선(`box-shadow !important`)이 포커스 링을 지웠다.
  - 고정 열로만 이루어진 열 그룹의 이름도 함께 고정한다.
- **선 그리기:** Firefox에서 열 사이에 머리카락 같은 세로선이 생겼다. 폭이 소수인 셀의 inset 그림자 때문이었다. 선을 1px 배경 층으로 바꿨다.
- **다시 불러오는 동안의 진행선**이 머리글 뒤에 가려져(높이 0 셀에 잘려) 보이지 않았다. 이제 머리글 아래 선 위에 보인다. 행이 흐려졌다가 원래대로 돌아올 때도 순간 전환 대신 서서히 돌아온다.
- **셀 안 막대:** 숫자가 같은 줄의 다른 셀보다 2px 낮았다. 굵은 값은 자리가 넓어져 막대 끝이 들쭉날쭉했다. 이제 값 자리 폭을 고정한다.
- **불러오는 중의 자리 표시**가 숫자 열에서도 왼쪽에 붙고 고정 열과 함께 고정되지 않았다. 이제 실제 셀과 같은 정렬과 고정을 쓴다.
- **가상 스크롤:** 셀 내용이 행보다 높으면 행이 커져 스크롤이 튀었다. 이제 행 높이를 고정한다.
- **페이지 이동**
  - 페이지가 넘어가면 이전 화살표가 최대 24px 움직였다. 숫자·… 칸을 모두 가장 긴 페이지 번호 폭으로 맞춰 고정했다.
  - 좁은 곳에서 옆 글자와 겹쳤다. "3 / 20" 형태로 바뀌는 폭을 키웠다.
- **표 상자:** 모서리 반경이 마지막 행의 선 끝을 잘라 냈다. 반경을 없앴다.
- **터치 끌기가 시작하자마자 끝났다(시트, 스위치, 슬라이더, 페이지 점, 토스트, 세그먼트, 탭 바).**
  - 원인: 손가락이 닿으면 브라우저가 그 요소(예: 시트 손잡이 막대)에 포인터를 자동으로 붙잡는다. 끌기가 시작될 때 붙잡는 대상을 끌기 요소로 옮기면 손잡이 막대에 `lostpointercapture`가 생긴다. 이 이벤트가 부모로 전파되어, 끌기 코드가 "내 끌기가 끝남"으로 받았다.
  - 그래서 휴대폰에서 시트를 손잡이로 끌어 닫을 수 없었다. 마우스에는 이 자동 붙잡기가 없어 데스크톱 검사로는 드러나지 않았다.
  - 이제 끌기 요소 자신의 붙잡기가 끝날 때만 끝으로 본다. 실제 터치 입력(CDP)으로 끄는 회귀 검사 `tests/e2e/touch.mjs`를 추가했다.
- **터치에서 hover 흔적이 남았다(라이브러리 전체).** 스마트폰은 마지막으로 탭한 요소에 `:hover`를 남겨 두어, 손을 뗀 뒤에도 버튼·행·칩 등이 hover 상태로 보였다. 모든 `:hover` 규칙(31개)을 `@media (hover: hover)` 안으로 옮겼다. hover만이 반응이던 곳(페이지 번호, 사이드바·경로 항목, 칩 지우기)에는 누르는 동안의 표시(`:active`)를 더했다.
- **도넛을 탭하면 번쩍였다.** 터치에도 마우스 hover처럼 처리해서, 손을 떼는 순간 '나감'으로 선택이 풀렸다. 조각이 튀어나오는 4px도 경로를 다시 그려 순간이동했다.
  - 이제 마우스는 올리면 보이고, 터치는 탭하면 선택되어 남는다. 같은 조각이나 바깥을 탭하면 풀린다. 범례도 같다.
  - 튀어나오는 움직임은 transform 스프링이다.
- **탭 바 배지의 테두리 윗부분이 잘렸다.** 탭이 많을 때 가로로 스크롤되는 트랙은 위아래도 잘라 내는데, 배지와 그 테두리가 트랙 위로 2px 넘었다. 트랙이 막대의 위아래 여백까지 차지하게 했다(바깥 여백은 줄이고 안쪽 여백은 늘림). 선택 물방울의 크기는 그대로다.
- **탭의 숫자 배지에서 숫자가 2.5px 아래로 치우쳤다.** 탭의 24px 줄 높이를 이어받아 배지(18px)보다 높은 줄이 생겼다. `.sg-badge`처럼 `line-height: 1`로 맞췄다.
- **배너**
  - 한 줄짜리 배너에서 버튼만 세로 가운데에 놓이고 제목은 위에 붙었다. 이제 아이콘, 제목 첫 줄, 닫기 단추, 버튼이 같은 24px 첫 줄에 중심을 맞춘다. 한 줄이면 모두 가운데에 있고, 본문이 있으면 버튼이 제목과 나란하다.
  - 좁은 폭에서 버튼을 글 아래로 내리는 규칙(`@container`)에 잴 컨테이너가 없어 한 번도 적용되지 않았다. 그래서 휴대폰에서 버튼이 글 옆에 남아 글을 좁게 눌렀다. 글과 버튼을 묶는 `.sg-banner__main`을 더하고, 그 폭이 400px 이하이면 버튼이 글 아래로 내려가게 했다.
- **도넛 조각의 안쪽 가장자리에 마우스를 두면 선택과 해제를 끝없이 되풀이했다.** 조각이 바깥으로 4px 튀어나오면 포인터 아래에서 빠져나가 '나감'이 되고, 제자리로 돌아오면 다시 '들어옴'이 되었다. 이제 어느 조각인지는 움직이는 조각이 아니라 고정된 링 위의 각도와 거리로 정한다. 튀어나온 만큼과 조각 사이 틈도 포함하므로, 조각 사이를 지날 때도 선택이 깜박이지 않는다.
- **iOS에서 표의 스크롤 막대가 둘로 끊겨 보였다.** 고정 열·머리글의 `z-index`가 표 밖까지 미쳐 iOS가 그리는 스크롤 막대를 덮었다. 표 상자를 독립된 쌓임 영역(`isolation: isolate`)으로 만들었다.
- **높이를 정하지 않은 표**는 가로로만 스크롤한다. 전에는 iOS에서 표를 터치로 끌면 스크롤바가 두 개 생겼고, 세로로 쓸어도 페이지가 아니라 표가 움직임을 잡았다(`overscroll-behavior: contain`이 양방향에 걸려 있었음). 자리를 차지하는 스크롤바 환경에서는 가로 스크롤바 때문에 세로 스크롤바까지 생길 수 있었다.
- **툴팁:** 툴바에서 이웃 버튼으로 바로 옮기면 지연을 다 기다렸다. 앞 툴팁이 120ms 늦게 닫히는 동안 "방금 닫힘"이 없었기 때문이다. 이제 열린 툴팁이 있으면 바로 뜨고, 앞 툴팁은 즉시 닫힌다.
- 위 항목마다 회귀 검사를 추가했다(`tests/e2e/data.mjs`).

### 표
- **`DataTable`**
  - 열 그룹, 두 줄 머리글(단위·표본 수), 머리글 설명 툴팁, 끝 정렬 숫자(같은 폭 숫자)를 지원한다.
  - 정렬은 오름 → 내림 → 끔 순서로 바뀐다. 빈 값은 방향과 상관없이 늘 맨 뒤다. 정렬을 서버에 맡기는 `manualSort`도 있다.
  - 행 선택: 머리글 체크박스(일부 선택 시 미정 표시), Shift 범위 선택, Space, Ctrl/Cmd+A.
  - 고정 요약 행(합계·평균 등), 고정 머리글, 고정 앞쪽 열을 지원한다.
  - `maxHeight` 안에서 80행이 넘으면 가상 스크롤로 보이는 행만 그린다. 5,000행에서도 빠르게 휠을 굴릴 때 프레임 드롭이 없다.
  - WAI-ARIA 격자다. Tab 정지점은 하나이고, 방향키·Home/End·Ctrl+Home/End·PageUp/PageDown으로 이동한다. 칸 안에 컨트롤이 하나면 그 컨트롤로 포커스가 간다. 가상 스크롤 밖으로 이동하면 그 행을 그린 뒤 포커스를 옮긴다.
  - 불러오는 중(첫 로딩은 스켈레톤 행, 다시 불러올 때는 흐려진 행과 진행선), 빈 상태, 흐린 행(`rowState`), 서버 총 행 수(`rowCount`)를 지원한다.
  - 셀 강조용 클래스: `sg-cell-strong`, `sg-cell-warning`, `sg-cell-danger`, `sg-cell-muted`, `sg-cell-meter`.
- **`Pagination`**: 처음·끝과 현재 주변을 보여 주고, 빈 구간은 …로 접는다. 현재 페이지가 움직여도 버튼 개수가 그대로라 버튼이 포인터 밑에서 밀리지 않는다. 좁은 곳에서는 "3 / 20" 표시로 바뀐다(컨테이너 쿼리).

### 차트 (자체 SVG)
- **`LineChart`**(선·영역), **`BarChart`**(묶음·누적), **`DonutChart`**, **`Sparkline`**
  - 계열 색은 테마 토큰 `--sg-chart-1…6`을 쓴다. 네 테마 모두 카드 대비 3:1 이상이고, 빌드할 때 검사한다.
  - 범례로 계열을 숨기고 보일 수 있다(마지막 하나는 숨기지 않는다). 포인터를 따라가는 십자선 툴팁이 있다.
  - 키보드로 포커스해 방향키·Home/End로 점을 옮기면 스크린 리더가 읽는다. 전체 데이터는 숨긴 표로 제공한다.
  - 처음에는 선이 그려지고 막대가 바닥에서 올라오고 도넛이 돈다. 데이터가 바뀌면 이전 값에서 이어지고, 동작 줄이기에서는 바로 나타난다.
- **셀 안 표시**: `BarMeter`(숫자 옆 짧은 막대), `IntervalPlot`(점, 신뢰 구간, 기준선)

### 화면 구성·표시
- **`Tabs`**
  - 밑줄은 탭 바·세그먼트와 같은 물방울 선택 표시다.
  - WAI-ARIA 탭이고, 자동 또는 수동 활성화를 고를 수 있다. 새 패널은 이동한 쪽에서 들어온다.
  - 무거운 패널은 지연 렌더링되어, 탭을 누른 프레임을 막지 않는다.
- **`Stat`**(KPI): 값, 증감(화살표·색과 함께 말로도 알림, 올라가면 나쁜 지표는 `invert`), 추이선, 불러오는 중
- **`Tooltip`**
  - 마우스를 올리거나 키보드로 포커스하면 나타나고, 트리거를 설명한다(`aria-describedby`).
  - 포인터를 툴팁 위로 옮겨도 열려 있고, Esc로 닫는다. 연달아 훑을 때는 바로 뜬다.
- **`Banner`**: 정보·성공·경고·위험·중립. 닫으면 접히며 아래 내용이 올라온다. `live`로 알릴 수 있다.
- **`EmptyState`**, **`Accordion`**(단일·다중), **`Tag`**(옅은 채움·외곽선), **`CardHeader`**
- **`Select variant="filter"`**: "분류 전체 ▾" 같은 알약형 필터 셀렉트

### 항목이 많은 세그먼트·탭 바
- 한 줄에 다 들어가지 않으면 라벨을 "…"로 줄이지 않고 줄이 가로로 스크롤된다. 항목은 읽을 수 있는 최소 폭을 지킨다.
- 더 있는 쪽 끝이 흐려진다(IntersectionObserver로 표시해 스크롤 중에는 레이아웃을 읽지 않는다).
- 선택이 바뀌면 선택된 항목이 흐린 끝에 가리지 않게 보이는 곳으로 스크롤된다. 스크롤된 상태에서 끌어도 물방울이 손가락 아래 항목에 놓인다.
- 회귀 검사: 1280·390·320px, 탭·키보드·끌기·사용 안 함·거부된 값·동작 줄이기, 엔진 3종.

### 검증 시간 단축
- `pnpm e2e`가 세 단계로 돈다. 엔진 3종은 처음부터 동시에 돈다.
  1. 결과만 보는 검사(렌더 매트릭스, 예외 상황, 항목 많은 세그먼트, 데이터·대시보드): 최대 16개 동시. 렌더 매트릭스는 설정 조합별 조각(shard)으로 나눈다.
  2. 애니메이션을 재는 검사(상호작용, 선택, 구성과 미디어, 동작 줄이기): 8개 동시. 16개로 돌리면 기기가 바빠 측정이 흔들렸다.
  3. 성능·타이밍 검사: 기기가 조용해진 뒤 하나씩. 실패하면 한 번 더 돌리고, 두 번째에 통과하면 요약에 그렇게 적는다.
- 전체 45개 검사가 약 5분에 끝난다(이전에는 순서대로 돌아 훨씬 오래 걸렸고, 병렬 첫 버전은 6분 반). 연속 두 번 모두 재시도 없이 통과했다.
- `pnpm e2e:quick`: Chromium만. `E2E_ONLY=overflow`처럼 일부만, `E2E_JOBS`·`E2E_MOTION_JOBS`로 동시 실행 수를 바꿀 수 있다.
- 고정 대기 대신 상태를 기다리게 바꿨다: 항목 많은 세그먼트(물방울이 선택 위에 멈출 때까지), 대화상자 Esc, axe 전 등장 애니메이션 끝.

### 수정
- **'마일' 셀렉트 버그:** 마지막 항목(예: 마일)이 골라진 셀렉트를 열면, 유리 테두리와 항목이 4px 내려앉으며 계단처럼 움직였다.
  - 원인: 활성 항목을 보이게 하는 `scrollIntoView`가 목록뿐 아니라 피어나는 중인 패널 자체까지 스크롤했다.
  - 수정: 목록만 스크롤하고, 앵커형 패널은 스스로 스크롤되지 않게 했다(`overflow: clip`).
  - 회귀 검사를 추가했다.
- **탭 밑줄·세그먼트 물방울:** 애니메이션 중 매 프레임 레이아웃을 읽던 것을 이동을 시작할 때 한 번만 재게 했다.

## 0.2.0 — 2026-11-17

선택·입력 컴포넌트 7종과 구성·미디어 컴포넌트 4종을 추가했다. 앵커형 패널이 스크롤로 닫히지 않고 페이지에 붙어 움직이게 했고, 모달이 닫힐 때 옆으로 밀리던 현상을 고쳤다.

### 선택·입력 컴포넌트
- **`Checkbox`**
  - 실제 `<input type="checkbox">`라서 폼 제출, 키보드, 스크린 리더가 그대로 동작한다.
  - 미정(indeterminate) 상태를 지원한다.
  - 체크 표시가 그려지는 애니메이션이 있다.
  - 설명(description)을 달 수 있다.
- **`RadioGroup`·`Radio`**
  - 실제 라디오 버튼이다. 방향키로 옮기면 바로 선택되고, Tab은 선택된 항목으로 들어온다.
  - 점이 커지며 채워진다. `fieldset`·`legend`를 쓰고, 가로 배치도 된다.
- **`ChoiceList`**
  - 설정 화면처럼 목록 행이 곧 선택지다.
  - 단일 선택(radiogroup, 방향키로 이동하면 바로 선택)과 다중 선택(체크박스 묶음)을 지원한다.
  - 고른 행 오른쪽에 체크 표시가 나온다.
- **`Select`**
  - WAI-ARIA 표준 콤보박스 패턴(select-only combobox)이다.
  - 포커스는 버튼에 둔 채 ↑↓ Home End PageUp PageDown으로 움직이고, 글자를 쳐서 고를 수 있다(같은 글자 반복 시 순환).
  - Enter·Space·Tab·Alt+↑로 고르고, Esc나 바깥 클릭으로 바꾸지 않고 닫는다.
  - 그룹, 비활성 항목, 설명·아이콘을 지원한다. 숨은 input으로 폼에 값을 제출한다.
  - 필드형과 목록 행 안에 넣는 인라인형이 있다. 목록은 버튼에서 피어난다.
- **`Calendar`**
  - WAI-ARIA 날짜 그리드다. ←→↑↓로 하루·한 주, Home·End로 주의 처음·끝, PageUp·PageDown으로 한 달(Shift는 1년)씩 움직인다.
  - 최소·최대 날짜와 `isDateDisabled`를 지원한다. 키보드 이동은 최소~최대 범위 안에 머물고, 고를 수 없는 날도 포커스는 받는다(`aria-disabled`).
  - 로캘(기본 ko-KR)과 주 시작 요일을 정할 수 있다.
  - 달이 바뀌면 그쪽에서 미끄러져 들어온다. 동작 줄이기에서는 페이드로 바뀐다.
- **`DatePicker`**
  - 필드를 누르면 달력 패널이 열린다. 날짜를 고르면 닫히고 포커스가 필드로 돌아온다.
  - 숨은 input으로 yyyy-mm-dd 형식의 값을 제출한다.

### 구성과 미디어
- **`AppBar` 큰 제목 (개선)**
  - 큰 제목에서 작은 제목으로 넘어가는 과정이 스크롤 위치에 그대로 묶였다. 큰 제목이 유리 바 밑으로 들어가며 사라지고, 바의 작은 제목이 그만큼 떠오른다. 이전에는 정해진 지점에서 한 번에 바뀌었다.
  - 스크롤 처리는 DOM의 CSS 변수 하나만 바꾼다. 스크롤할 때마다 React가 다시 렌더링하던 것을 없앴다.
  - 맨 위의 투명한 바도 같은 방식이다. 큰 제목은 말줄임되고, 스크린 리더에는 제목이 한 번만 읽힌다.
- **`Breadcrumbs`**
  - `nav` 랜드마크 안에 현재 페이지가 마지막에 온다(`aria-current`, 링크 아님).
  - `maxItems`를 넘으면 가운데 단계를 … 버튼으로 접고, 누르면 숨은 단계가 메뉴로 열린다(키보드 가능).
  - 좁으면 각 단계를 말줄임한다. 링크(`href`)와 버튼(`onClick`)을 모두 지원한다.
- **`Skeleton`**
  - 글줄(여러 줄, 마지막 줄은 짧게), 원, 사각형 모양이 있다.
  - 페이지의 모든 스켈레톤이 시계 하나를 나눠 써서, 빛 한 줄기가 같은 박자로 지나간다(transform만 사용).
  - 동작 줄이기에서는 빛이 지나가지 않고 숨 쉬듯 밝아졌다 어두워진다. 고대비에서는 윤곽선이 생긴다. 스크린 리더에는 숨긴다.
- **`MediaViewer`**
  - 전체 화면 사진 보기다. 썸네일 자리에서 커지며 열리고, 보던 사진의 썸네일로 접혀 들어가며 닫힌다. 닫힌 뒤 포커스도 그 썸네일로 간다.
  - 좌우로 넘기기: 손가락을 따라가다 놓으면 속도를 이어받아 자리 잡고, 양 끝에서는 고무줄처럼 버틴다.
  - 확대: 두 번 탭·두 번 클릭, 핀치, Ctrl+휠(트랙패드 핀치), + − 0 키를 지원한다. 확대한 곳이 손가락 아래에 고정된다.
  - 확대한 채 끌면 사진 가장자리까지만 움직이고, 방향키로도 옮길 수 있다.
  - 아래로 쓸어 닫는다. 내린 거리만큼 배경이 옅어진다.
  - 터치에서는 한 번 탭하면 상단 바와 설명을 숨기거나 보인다.
  - 항상 다크 테마이고(고대비 유지), 앞뒤 사진은 미리 그려 둔다.
  - 모달이라 포커스를 가두고 페이지 스크롤을 막는다. ← → Home End로 넘기고 Esc로 닫는다.
  - 동작 줄이기에서는 열기·닫기·버튼으로 넘기기가 페이드로 바뀐다.

### 수정
- 모달 오버레이(대화상자, 시트, 액션 시트, 미디어 뷰어, 컨텍스트 메뉴)가 닫힐 때 스크롤바 폭의 절반(15px 스크롤바면 7.5px)만큼 옆으로 밀리던 현상을 고쳤다.
  - 원인: 페이지 스크롤 잠금이 닫힘 애니메이션 시작 시점에 풀렸다. 그 순간 스크롤바가 돌아와 화면 폭이 줄면서, 가운데 정렬된 패널이 사라지는 도중에 밀렸다.
  - 이제 잠금은 패널이 화면에서 완전히 빠진 다음 프레임에 풀린다(core `holdScrollLock`, 모든 오버레이가 쓰는 공통 생명주기에서 처리).
  - 검증: 실제 스크롤바가 보이는 브라우저로 열 때 페이지가 밀리지 않는지, 닫히는 모든 프레임에서 패널 위치가 열려 있을 때와 같은지 확인한다. 수정을 빼면 이 검사가 실패하는 것도 확인했다.
- 앵커에 붙어 열리는 패널(메뉴·팝오버·셀렉트·날짜 선택)이 페이지 스크롤로 닫히지 않는다.
  - 페이지의 일부처럼 앵커에 붙어 같이 움직인다. 앵커와 함께 화면 밖으로 나갔다가 돌아와도 그대로 열려 있다.
  - 패널을 문서 좌표에 놓아 페이지 스크롤은 브라우저가 직접 옮긴다(모든 프레임에서 앵커와 간격 차이 0). 안쪽 스크롤 영역은 스크롤 이벤트 안에서 바로 따라간다.
  - 스크롤 중에는 위치를 다시 계산하지 않아(뒤집기·가장자리 맞춤 없음) 튀지 않는다. 창 크기가 바뀌면 열린 쪽 그대로 다시 놓인다.
  - 닫는 방법은 Esc, 바깥 클릭, 항목 선택이다.
  - 컨텍스트 메뉴는 항목을 들어 올리고 배경을 어둡게 하는 집중 상태라, 열려 있는 동안 페이지 스크롤을 막는다(`Menu`의 `lockScroll`).
- 오버레이 내부 로직을 `overlay-hooks`로 분리했다. Menu·Popover·Select·DatePicker가 같은 위치 계산·피어남·정리 로직을 쓴다.
- Safari: 셀렉트에서 마우스로 항목을 고른 뒤에도 포커스가 셀렉트에 남게 했다.

### 검증
- **단위 테스트:** 40개(새로 24개)
- **e2e:** 선택 컴포넌트 검사(`tests/e2e/selection.mjs`)와 구성·미디어 검사(`tests/e2e/display.mjs`)를 추가했다. 둘 다 3개 엔진과 경쾌·다크+고대비+투명도 줄이기·동작 줄이기 조건에서 돌린다. 핀치는 Chromium에서 실제 두 손가락 터치로 검사한다.
- **성능:** CPU 4배 감속에서 큰 제목 스크롤, 스켈레톤, 미디어 뷰어 열기·넘기기·끌기·확대·이동·쓸어 닫기 모두 프레임 드롭 0이다.
- **기존 검사에 추가:** 렌더링 매트릭스에 선택 페이지를, 예외 상황 검사에 다음 항목을 넣었다.
  - 연타, 40개 항목, 긴 항목, 값이 거부되는 셀렉트, 비활성 셀렉트
  - 이번 달만 고를 수 있는 날짜 선택, 터치 입력, axe 접근성 검사
- **동작 줄이기 점검:** 셀렉트 목록, 체크 표시, 라디오 점, 달 전환, 미디어 뷰어 열기·넘기기, 스켈레톤을 추가했다.

## 0.1.0 — 2026-11-17

Satin Glass의 첫 버전. 빛을 따르는 유리 재질 위에 만든 React UI 라이브러리다(자체 디자인 언어).

### 패키지
- `@satin-glass/tokens`: 디자인 토큰과 `tokens.css`. 들어 있는 것은 아래와 같다.
  - OKLCH 팔레트 11색 × 11단계
  - 테마 4종(라이트·다크·라이트 고대비·다크 고대비)
  - 간격·반경·글자·크기 값
  - 모션 성격 3종(`calm`·`lively`·`playful`)과 동작 줄이기용 `reducedMotion`
  - 빌드할 때 글자 대비를 검사한다. 기준에 못 미치면 빌드가 실패한다.
- `@satin-glass/core`: 프레임워크 없는 동작과 컴포넌트 CSS(`styles.css`). 들어 있는 것은 아래와 같다.
  - 스프링(속도를 이어가는 JS 스프링, CSS용 `linear()` 이징)
  - 포인터를 따르는 빛
  - 물방울 선택 표시
  - 오버레이: 위치 계산, 피어남 애니메이션, 포커스 가두기, 레이어 스택
  - 끌기, 길게 누르기
  - 동작 줄이기 범위 판단
- `@satin-glass/react`: React 컴포넌트 40여 개.
  - 기반: `ThemeProvider` `createTheme` `MotionScope` `Glass` `Text` `Stack` `Divider` `Portal`
  - 버튼: `Button` `IconButton` `ButtonGroup`
  - 입력: `TextField` `SearchField` `Switch` `Slider` `Stepper` `SegmentedControl` `Chip`
  - 내비게이션: `TabBar` `Tab` `TabBarAction` `AppBar` `ScrollFade` `Sidebar` `PageControl`
  - 표시: `List` `ListItem` `ListSection` `Card` `Avatar` `Badge` `Progress` `Spinner`
  - 오버레이: `Dialog` `Sheet` `Menu` `Popover` `ActionSheet` `ContextMenu` `Toaster`·`useToast`

### 디자인
- **재질:** 빛을 따르는 유리. 빛을 받는 쪽 테두리만 밝고, 포인터 하이라이트가 따라오며, 배경색이 옅게 스며드는 틴트를 쓸 수 있다.
- **모양:** 고정 반경을 쓴다. 컨트롤 12, 카드 16, 바·패널 22, 시트 28이다.
- **글꼴:** Pretendard를 권장한다(라이브러리에는 넣지 않음).
- **모션:**
  - 이름 붙은 스프링 5종과 성격 3종을 쓴다.
  - 탭·세그먼트 선택은 물방울 다리 방식이다(트랙 밖으로 나가지 않음).
  - 스위치는 물방울 손잡이에 도착할 때 눌림 효과가 있다.
  - 슬라이더 손잡이는 젤리처럼 늘어난다.
  - 메뉴·팝오버는 앵커에서 피어난다.
  - 짧게 움직이는 컨트롤일수록 빠른 스프링을 쓴다.
- **접근성:**
  - 고대비 테마 2종, 투명도 줄이기, 동작 줄이기를 지원한다. 셋 다 운영체제 설정을 따르거나 앱 안에서 켤 수 있다.
  - 동작 줄이기에서 작은 변화는 짧고 넘치지 않게 움직이고, 큰 움직임은 페이드로 바뀐다.
  - 키보드 조작, 포커스 링, 스크린 리더용 역할·이름을 갖춘다.

### 검증 (`pnpm test`, `pnpm e2e`)
- **단위 테스트:** core 8개, react 16개.
- **렌더링 매트릭스:**
  - 범위: 테마 × 고대비 × 투명도 줄이기 × 동작 줄이기 16가지 조합, 12페이지, 데스크톱·모바일 폭. WebKit·Firefox는 8가지 조합이다.
  - 항목: 페이지 오류, 가로 넘침, 글자 잘림, 실제 배경 기준 글자 대비(고대비 7:1), 투명도 줄이기 적용.
- **상호작용:**
  - 엔진: Chromium·WebKit·Firefox
  - 조건: 모션 성격 calm·playful, 다크+고대비+투명도 줄이기, 라이트+고대비
- **동작 줄이기:** 앱 안 토글과 시스템 설정 두 경로를 3개 엔진에서 검사한다. 동작을 줄이지 않으면 같은 검사가 모두 실패하는지도 함께 확인한다(검사가 실제 움직임을 잡아낸다는 확인).
- **예외 상황 (3개 엔진):**
  - 연타, 애니메이션 중 창 크기 변경·페이지 이동, 끌기 중 페이지 이동
  - 경계값, 비활성, 값이 거부되는 제어 컴포넌트
  - 긴 텍스트, 터치(탭·길게 누르기·스와이프), 키보드만으로 조작
  - 320px 폭, 열고 닫기 48회 뒤 남는 것이 없는지
  - axe 접근성 검사(심각·치명 위반 0)
- **성능:** CPU 4배 감속에서 주요 전환의 프레임 드롭 0. 페이지 첫 오버레이만 준비 비용으로 첫 프레임이 1번 늦을 수 있다.

### 알려진 한계
- 실제 iOS·Android 기기와 스크린 리더(VoiceOver·TalkBack)에서는 아직 확인하지 않았다. 자동 검사는 데스크톱 엔진의 터치·키보드 모방이다.
- SSR(Next.js)에서 렌더링하는 것까지만 고려했고, 하이드레이션 테스트는 없다.
