# #382 contract, draft 1: a pressed look for a Button with aria-pressed

## The need (from the issue)
An app has a plain text Button in a Message's actions ("Show the process"). It opens that turn's model calls in a
side pane. The button of the turn being shown is `aria-pressed="true"`, and that is the only mark of the chosen turn
in the list. Satin draws a pressed look only for:
- plain icon buttons in `.sg-message__actions` (data.css 287–314);
- CodeBlock's buttons (`.sg-codeblock__button`, 121–157);
- LogView's buttons (`.sg-logview__button`, 171–217).

A plain text button with `aria-pressed="true"` looks the same as an unpressed one, so the app copies satin's rules.

The gap is wider than the issue:
- the docs app already has `aria-pressed` on a neutral Button (LogView's "Follow", foundations.tsx 196);
- it has one on a tinted Button (Start/Stop, 195);
- it has one on a plain IconButton in an app bar (Full screen, conversation-example.tsx 713).

None of these shows a pressed look.

## Proposal
`aria-pressed` stays the whole public contract. Button passes it through as it does today, and no new option is added.

### Which variants
The stylesheet gives a pressed look to these two variants:

| variant | at rest | pressed (`aria-pressed="true"`) |
|---|---|---|
| plain | no fill, the tone's text colour | `--sg-fill-strong` fill; text: neutral tone → `--sg-label`, accent tone → stays `--sg-accent-text`, danger → stays the danger text |
| neutral | `--sg-fill`, `--sg-label` | `--sg-fill-strong`, `--sg-label` (the same as its own `:active`) |

For both variants:
- **Hover:** a pressed button keeps `--sg-fill-strong` under the pointer, so hover does not lighten it.
- **`:active`:** it keeps `--sg-fill-strong`, and the press scale (0.965) is unchanged.
- **High contrast** (`[data-sg-theme$="-hc"]`): `box-shadow: var(--sg-selection-outline)` is added. This is the existing rule for a toggled chip.
- **Forced colours:** Highlight background with HighlightText text, at rest, on `:active` and on hover. The focus outline is HighlightText.

These are the rules the three containers already use.

The three container rules (message actions, CodeBlock, LogView) become the shared rule. Each container keeps only its own colour:
- at rest it stays `--sg-label-secondary`;
- pressed, it goes to `--sg-label`.

The message-actions rule then also covers text buttons, not only icon buttons. That is the issue's case.

### Not covered: filled, tinted, glass
- **filled:** it is already the strongest look. No darker step is left to say "on".
- **tinted:** its tint is the look of a toggled chip, which is accent-soft. A pressed tinted button would need its own step, and the obvious one, the filled accent, reads as the main action.
- **glass:** it floats over content. A fill-strong layer over the glass needs its own study.

The `variant` JSDoc and the reference say this: for a button that turns something on and off, use plain or neutral. The docs app's tinted Start/Stop button changes its own label, so it is not a toggle. Its `aria-pressed` is dropped, because a name that changes and a pressed state say the same thing twice (APG Button pattern).

### `aria-pressed="mixed"`
It is not styled, and it looks the same as false. A tri-state toggle button is rare. An app that needs one can style it.

### Links
A Button with `href` is a link, and `aria-pressed` is not allowed on a link. Nothing is done for links.

### Design language
§8.2 gains a row:

| 역할 | 표시 | 예 | 고대비 |
|---|---|---|---|
| 켜고 끄는 버튼 | 진한 중립 채움(`--sg-fill-strong`). 강조색이 아니다: 강조색 틴트는 켜진 칩과 tinted 버튼의 모습이다 | 플레인·neutral 버튼의 `aria-pressed`: 메시지 동작(피드백, 과정 보기), 코드 블록의 줄바꿈, 로그의 따라가기, 전체 화면 | 채움에 윤곽선을 더함 |

The reason in §8.2: a toggle button is not a chosen value, a range or a choice in a group, so it does not take the accent. It takes the same fill as the press itself, held. "Held down" is what pressed means.

### Motion
None is added. The fill change uses the button's existing background-colour transition (duration-fast), started by the click.

### Server rendering
CSS only. A server-rendered `aria-pressed` shows the look before hydration.

### Docs
- The gallery's Button demo gains a toggle row:
  - a plain text button "Show details"/"자세히 보기", pressed or not;
  - a plain IconButton (bookmark) with `aria-pressed`;
  - a neutral "Follow".
  Each has a caption saying the name does not change, only the pressed state.
- The conversation gallery's Message demo gains a plain text action with `aria-pressed`, which is the issue's case.

### Tests
- core: the CSS test checks that each of the shared rules exists, for plain and for neutral, in every state.
- e2e: in the buttons suite, the computed background of a pressed plain and a pressed neutral button is checked in light, dark and both high-contrast themes, including hover.
- e2e: the message-actions text button is checked the same way.
- e2e: contrast of the accent text on `--sg-fill-strong`, in four themes, at 4.5:1 or more.

## Questions for the reviewer
1. Is "plain and neutral only" the right scope, or should tinted, filled or glass get a pressed look too? What would it be?
2. Plain with the accent tone keeps its accent text on the pressed fill. Is that right, or should the text become `--sg-label`, as in the containers?
3. Does a global `.sg-button--plain[aria-pressed="true"]` risk breaking apps that set `aria-pressed` and style the button themselves? Their selectors would have to beat (0,2,0) plus the state.
4. Is `--sg-fill-strong` enough to tell pressed from at rest for neutral, whose rest is `--sg-fill`? Or does neutral need more, such as `--sg-label` weight or an inset?
5. Is anything missing: RTL, reduced transparency, a Button inside the media viewer (layout.css 157)?
