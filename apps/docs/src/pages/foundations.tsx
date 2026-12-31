import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react';
import { contrast, palette, STEPS, motions, springAt, springDuration, typography, SPRING_NAMES, type Hue, type MotionName, type SpringName, reducedMotion, springEasing } from '@satin-glass/tokens';
import { Button, Card, CardBody, Code, CodeBlock, DiffView, diffLines, TreeView, type TreeItem, KeyValueList, LogView, Prose, Stat, type DiffRow, Glass, Link, Stack, Text, SegmentedControl, Switch, Slider, Stepper, Progress, PageControl, TabBar, Tab, MotionScope, Menu, MenuItem, Badge, useTheme } from '@satin-glass/react';
import { Home, Map, Bookmark, User, Footprints, Bike, Car } from 'lucide-react';
import { Sun, Sparkles, MousePointer2, Braces, File, FileCode2, FileText, Folder, Image as ImageIcon } from 'lucide-react';
import { Snippet, Demo, jump, Page, Photo, Section, Usage, sceneTint } from '../shared';
import { L, useLocale, useT, type Pair } from '../i18n';
import { useNarrow, useSite } from '../frame';
import TypeLink from '../examples/type-link';
import typeLinkSrc from '../examples/type-link?raw';
import TypeCode from '../examples/type-code';
import typeCodeSrc from '../examples/type-code?raw';
import TypeLog from '../examples/type-log';
import typeLogSrc from '../examples/type-log?raw';
import TypeDiff from '../examples/type-diff';
import typeDiffSrc from '../examples/type-diff?raw';
import TypeTree from '../examples/type-tree';
import typeTreeSrc from '../examples/type-tree?raw';
import TypeProse from '../examples/type-prose';
import typeProseSrc from '../examples/type-prose?raw';


export function Colors() {
  const t = useT(), phone = useNarrow('(max-width: 640px)');
  const sem = ['bg', 'bg-grouped', 'surface', 'label', 'label-secondary', 'label-tertiary', 'separator', 'fill', 'accent', 'accent-soft', 'success', 'warning', 'danger', 'info', 'glass-fill', 'glass-selection'];
  return (
    <Page title={t({ en: 'Colour', ko: '색' })} intro={<L
      en="A palette of our own, built in OKLCH so that a step starts from a similar lightness in every hue; the accent is ‘iris’, a blue leaning towards violet. Contrast still differs by hue, so text and status marks use the semantic colours, which pass the checks, not step numbers."
      ko="OKLCH로 만든 자체 팔레트라 같은 단계는 어떤 색이든 비슷한 밝기에서 출발합니다. 강조색은 보라 쪽으로 기운 파랑 ‘iris’입니다. 그래도 대비는 색마다 다르므로, 글자와 상태 표시에는 단계 번호가 아니라 검사를 통과한 시맨틱 컬러를 씁니다." />}>
      <Section title={t({ en: 'Palette', ko: '팔레트' })} intro={<L
        en="11 hues × 11 steps. The number in a swatch is the contrast of the more readable text on it (white or black); hover a swatch to see both."
        ko="11가지 색 × 11단계. 칸 안의 숫자는 그 색 위에서 더 잘 읽히는 쪽(흰 글자 또는 검은 글자)의 대비이고, 칸에 마우스를 올리면 두 대비를 모두 보여 줍니다." />}>
        <Demo col>
          {/* on a phone the steps scroll sideways: a stop for the keyboard there */}
          <div className="swatches" {...(phone ? { role: 'region', 'aria-label': t({ en: 'Palette', ko: '팔레트' }), tabIndex: 0,
            /* WebKit scrolls nothing sideways by itself */
            onKeyDown: (e: KeyboardEvent<HTMLDivElement>) => { const by = { ArrowRight: 44, ArrowLeft: -44, End: 1e4, Home: -1e4 }[e.key]; if (by) { e.preventDefault(); e.currentTarget.scrollBy({ left: by }); } } } : {})}>
            <span />{STEPS.map((s) => <span key={s} style={{ textAlign: 'center' }}>{s}</span>)}
            {(Object.keys(palette) as Hue[]).map((h) => [
              <b key={h} style={{ fontWeight: 600, color: 'var(--sg-label-secondary)' }}>{h}</b>,
              ...STEPS.map((s) => {
                const c = palette[h][s], w = contrast('#ffffff', c), k = contrast('#000000', c), onWhite = w >= k;
                const r = onWhite ? w : k;
                /* the digits are a sample of the swatch itself (the better of white or black text on it); the full
                   figures are in the title and for screen readers */
                return <i key={h + s} className="swatch" style={{ background: c, color: onWhite ? '#fff' : '#000' }} title={t({ en: `${h}-${s} ${c} · white text ${w.toFixed(2)}:1 · black text ${k.toFixed(2)}:1`, ko: `${h}-${s} ${c} · 흰 글자 ${w.toFixed(2)}:1 · 검은 글자 ${k.toFixed(2)}:1` })}>
                  <span className="swatch__ratio" aria-hidden="true">{r.toFixed(1)}</span>
                  <span className="sg-visually-hidden">{t({ en: `${h}-${s}: white text ${w.toFixed(1)} to 1, black text ${k.toFixed(1)} to 1`, ko: `${h}-${s}: 흰 글자 ${w.toFixed(1)} 대 1, 검은 글자 ${k.toFixed(1)} 대 1` })}</span>
                </i>;
              }),
            ])}
          </div>
        </Demo>
      </Section>
      <Section title={t({ en: 'Semantic colours', ko: '시맨틱 컬러' })} intro={<L
        en="Colour names whose values change with the theme (light, dark and two high-contrast themes). The build checks their WCAG contrast — at least 7:1 for body text and 4.5:1 for secondary text."
        ko="테마(라이트·다크·고대비 2종)에 따라 값이 바뀌는 색 이름입니다. 빌드 시 WCAG 대비를 검사합니다 — 본문 7:1, 보조 텍스트 4.5:1 이상." />}>
        <div className="grid grid--4">
          {sem.map((k) => (
            <div key={k} className="token-chip"><i style={{ background: `var(--sg-${k})` }} /><Code>--sg-{k}</Code></div>
          ))}
        </div>
      </Section>
    </Page>
  );
}

export function Typography() {
  const t = useT(), site = useSite();
  return (
    <Page title={t({ en: 'Typography', ko: '타이포그래피' })} refs={['Text']} intro={<L
      en="Body text is 16 px (on the web), and letter spacing tightens as the size grows. The font is Pretendard, then the system font."
      ko="본문은 16px(웹 기준)이고, 크기가 커질수록 자간을 좁힙니다. 글꼴은 Pretendard를 먼저, 없으면 시스템 글꼴을 씁니다." />}>
      <Section id="styles" title={t({ en: 'Text styles', ko: '텍스트 스타일' })}>
        <Demo col>
          {(Object.keys(typography) as (keyof typeof typography)[]).map((k) => (
            <div key={k} className="label-row" style={{ borderBottom: '1px solid var(--sg-separator)', paddingBottom: 8 }}>
              {/* a sample of the style, not a heading of the page: a paragraph, whatever element the variant makes by default */}
              <Text variant={k} as="p">{t({ en: 'The view through the glass — Satin Glass', ko: '유리 너머의 풍경 — Satin Glass' })}</Text>
              <Text variant="footnote" tone="secondary" as="span" style={{ flex: 'none', fontVariantNumeric: 'tabular-nums' }}>{k} · {typography[k][0]}/{typography[k][1]}</Text>
            </div>
          ))}
        </Demo>
      </Section>
      <Section id="links" refs={['Link']} title={t({ en: 'Links', ko: '링크' })} intro={<L
        en={<>A link in a sentence takes the sentence's font and is always underlined, so colour is not the only thing that sets it apart. <Code>tone="inherit"</Code> keeps the surrounding colour, for secondary text or a table cell; <Code>external</Code> adds an arrow for a link that leaves the app.</>}
        ko={<>문장 속의 링크는 문장의 글꼴을 따르고 늘 밑줄이 있어서, 색만으로 구분하지 않습니다. <Code>tone="inherit"</Code>는 주변 텍스트 색을 그대로 써서 보조 텍스트나 표 셀에 맞고, <Code>external</Code>은 앱 밖으로 나가는 링크에 화살표를 붙입니다.</>} />}>
        <Demo col>
          <Text>{t({ en: 'Read the ', ko: '배포 전에 ' })}<Link href={site('reference', '#/guide/a11y')}>{t({ en: 'accessibility guide', ko: '접근성 가이드' })}</Link>{t({ en: ' before you ship.', ko: '를 읽어 보세요.' })}</Text>
          <Text variant="footnote" tone="secondary">{t({ en: 'Icons from ', ko: '아이콘: ' })}<Link href="https://lucide.dev" external target="_blank" tone="inherit">Lucide</Link>{t({ en: ', ISC License.', ko: ', ISC 라이선스.' })}</Text>
        </Demo>
        <Usage example={TypeLink} code={typeLinkSrc} />
        <Text variant="subhead" tone="secondary" as="p" style={{ margin: '16px 0 8px' }}><L
          en={<>A <Code>ThemeProvider</Code> with a <Code>linkComponent</Code> sends the links to your app's own pages through your router. Where one link needs the router's own options, the router's link goes in <Code>component</Code>, and Link takes its options (<Code>to</Code>, and a NavLink's <Code>className</Code> and <Code>children</Code> as functions) in place of <Code>href</Code>:</>}
          ko={<><Code>ThemeProvider</Code>에 <Code>linkComponent</Code>를 지정하면 앱 안의 페이지로 가는 링크가 라우터를 거칩니다. 링크 하나에 라우터 링크의 옵션이 필요하면 그 링크를 <Code>component</Code>에 넘기고, <Code>href</Code> 대신 그 링크의 옵션(<Code>to</Code>, NavLink의 함수형 <Code>className</Code>·<Code>children</Code>)을 씁니다.</>} /></Text>
        <Snippet lang="tsx">{`import { Link } from '@satin-glass/react';
import { NavLink } from 'react-router';

<Link component={NavLink} to="/settings">Settings</Link>`}</Snippet>
      </Section>
      <CodeSection />
      <LogSection />
      <DiffSection />
      <TreeSection />
      <ProseSection />
    </Page>
  );
}

/* a model call's request body, as an app that shows them would print it (JSON.stringify(body, null, 2)) */
const REQUEST = JSON.stringify({
  model: 'claude-opus-5-5', max_tokens: 4096, stream: false,
  system: 'You answer in the language of the question and name the files you read before you change any of them.',
  messages: [
    { role: 'user', content: [{ type: 'text', text: 'Summarise the failing test and propose a fix.' }] },
    { role: 'assistant', content: [{ type: 'tool_use', id: 'toolu_01HX4Q7ZK2M9WB3TPJ6RDN8VYC', name: 'read_file', input: { path: 'packages/react/src/keyvalue.tsx' } }] },
    { role: 'user', content: [{ type: 'tool_result', tool_use_id: 'toolu_01HX4Q7ZK2M9WB3TPJ6RDN8VYC', content: 'export const KeyValueList = forwardRef(function KeyValueList(…' }] },
  ],
  metadata: { run_id: 'run_7f3c9a1e-58d2-4b6f-9e0a-2c41d7b8f6e3' },
}, null, 2);

/* what an app's highlighter would return, in miniature: the keys and strings of JSON as spans, in the colours of the
   A2UI page's JSON. The spans hold the very same text, so a copy and a refused copy's selection read the same */
function highlightJson(json: string) {
  const out: ReactNode[] = [], token = /"(?:[^"\\]|\\.)*"(?=(\s*:)?)/g;
  let at = 0;
  for (let m = token.exec(json); m; m = token.exec(json)) {
    out.push(json.slice(at, m.index), <span key={m.index} style={{ color: m[1] ? 'var(--sg-label-secondary)' : 'var(--sg-accent-text)' }}>{m[0]}</span>);
    at = m.index + m[0].length;
  }
  out.push(json.slice(at));
  return out;
}

function CodeSection() {
  const t = useT();
  return (
    <Section id="code" refs={['Code', 'CodeBlock']} title={t({ en: 'Code', ko: '코드' })} intro={<L
      en={<><Code>Code</Code> marks code in a sentence; <Code>CodeBlock</Code> holds code to read and copy, shown and copied exactly as given, so format it first. No highlighter is bundled: pass your highlighter's markup in <Code>highlighted</Code>, and it must read as the same text as <Code>code</Code>.</>}
      ko={<><Code>Code</Code>는 문장 속 코드를, <Code>CodeBlock</Code>은 읽고 복사할 코드를 담습니다. 코드는 받은 그대로 보여 주고 복사하므로 포맷은 앱이 먼저 합니다. 하이라이터는 들어 있지 않으니 쓰는 하이라이터의 마크업을 <Code>highlighted</Code>에 넘기되, <Code>code</Code>와 같은 텍스트로 읽혀야 합니다.</>} />}>
      <div className="grid grid--2">
        <Demo col data-demo="code">
          <Text>{t({ en: 'Pass ', ko: '' })}<Code>locale</Code>{t({ en: ' to ', ko: '을 ' })}<Code>createTheme</Code>{t({ en: ' to change the built-in words.', ko: '에 넘기면 내장 문구가 바뀝니다.' })}</Text>
          <Text variant="footnote" tone="secondary">{t({ en: 'A long token such as ', ko: '' })}<Code>run_7f3c9a1e-58d2-4b6f-9e0a-2c41d7b8f6e3</Code>{t({ en: ' breaks only when it does not fit the line.', ko: '처럼 긴 토큰은 한 줄에 들어가지 않을 때만 끊깁니다.' })}</Text>
          {/* nothing set: no label and no header, the copy button beside the code */}
          <CodeBlock code="npm i @satin-glass/react" />
        </Demo>
        <Demo col data-demo="code-block">
          <CodeBlock code={REQUEST} highlighted={highlightJson(REQUEST)} label={t({ en: 'Request body', ko: '요청 본문' })} icon={<Braces />} maxHeight={260} showWrapToggle />
        </Demo>
      </div>
      <Usage example={TypeCode} code={typeCodeSrc} />
    </Section>
  );
}

/* a build log made up as it goes, lines of 11 to about 400 characters: a step, then its files, a warning now and then,
   an error with its stack trace on one line, fullwidth characters (two columns each, and not Korean, which an English page must not show) in some, a tab-separated table in others */
const LOG_STEPS = ['resolve', 'compile', 'bundle', 'minify', 'test', 'deploy'];
/* ?log=even: every line as wide as the next, a log whose widest line is dropped with every batch (the perf suite's
   equal-width case) */
const LOG_EVEN = typeof location !== 'undefined' && new URLSearchParams(location.search).get('log') === 'even';
function logLine(i: number): string {
  if (LOG_EVEN) return `${String(i).padStart(9, '0')} INFO  compile: src/module-${String(i % 1000).padStart(3, '0')}.ts`;
  const step = LOG_STEPS[(i >> 6) % LOG_STEPS.length], ms = (i * 37) % 900;
  const t = `${String(10 + ((i / 3600) | 0) % 14).padStart(2, '0')}:${String(((i / 60) | 0) % 60).padStart(2, '0')}:${String(i % 60).padStart(2, '0')}`;
  if (i % 211 === 0) return `${t} ERROR ${step}: TypeError: Cannot read properties of undefined (reading 'length')${Array.from({ length: 4 }, (_, k) => ` at handle${k} (packages/react/src/very/deeply/nested/module-${i}/part-${k}.tsx:${(i * (k + 3)) % 900}:${k * 7 + 3})`).join('')}`;
  if (i % 29 === 0) return `${t} ok`;
  if (i % 97 === 0) return `${t} WARN  ${step}: packages/react/src/very/deeply/nested/folder/structure/component-${i}.tsx took ${ms} ms, over the budget of 500 ms; see https://example.com/build/${i}/details?step=${step}&reason=budget`;
  if (i % 53 === 0) return `${t} INFO  ${step}:\tfiles\t${i % 400}\tcached\t${(i * 7) % 300}`;
  if (i % 41 === 0) return `${t} INFO  ${step}: ＣＨＥＣＫＥＤ ${i} ｍｏｄｕｌｅｓ`;
  return `${t} INFO  ${step}: src/module-${i}.ts (${ms} ms)`;
}
const LOG_CAP = 100_000;

function LogSection() {
  const t = useT();
  const [log, setLog] = useState(() => ({ lines: Array.from({ length: 2000 }, (_, i) => logLine(i + 1)), first: 1, next: 2001 }));
  const [running, setRunning] = useState(false);
  const [follow, setFollow] = useState(true);
  /* streaming: a batch of 50 lines every frame, the pace of a busy build; past 100,000 the oldest are dropped (one copy
     of the array a batch: the new lines go on the end of the slice that drops the oldest) */
  useEffect(() => {
    if (!running) return;
    let id = requestAnimationFrame(function f() {
      setLog(({ lines, first, next }) => {
        const drop = Math.max(0, lines.length + 50 - LOG_CAP), all = drop ? lines.slice(drop) : lines.slice();
        for (let i = 0; i < 50; i++) all.push(logLine(next + i));
        return { lines: all, first: first + drop, next: next + 50 };
      });
      id = requestAnimationFrame(f);
    });
    return () => cancelAnimationFrame(id);
  }, [running]);
  const fill = () => setLog(({ next }) => ({ lines: Array.from({ length: LOG_CAP }, (_, i) => logLine(next + i)), first: next, next: next + LOG_CAP }));
  return (
    <Section id="log" refs={['LogView']} title={t({ en: 'Log', ko: '로그' })} intro={<L
      en={<><Code>LogView</Code> shows growing logs and terminal output. It opens at the last line and follows new lines as they arrive. The app manages the lines. When you remove lines from the start, increase <Code>firstLine</Code> by the number removed.</>}
      ko={<><Code>LogView</Code>는 빌드 로그나 터미널 출력처럼 계속 늘어나는 내용을 보여 줍니다. 마지막 줄에서 열리고 새 줄이 들어오면 끝을 따라갑니다. 줄은 앱이 관리합니다. 앞에서 오래된 줄을 지우면 지운 줄 수만큼 <Code>firstLine</Code>을 올리세요.</>} />}>
      <Demo col data-demo="log" caption={<L
        en={<>Start adds 50 lines every frame, as fast as a busy build; past 100,000 the oldest are dropped. Follow is the log's <Code>follow</Code> option, which the log turns off as you scroll up and back on at the end. Selecting with the pointer covers only the lines drawn; Copy copies them all.</>}
        ko={<>시작을 누르면 출력이 많은 빌드처럼 프레임마다 50줄씩 붙고, 10만 줄을 넘으면 오래된 줄부터 지웁니다. 따라가기는 로그의 <Code>follow</Code> 옵션이고, 위로 스크롤하면 로그가 끄고 끝으로 돌아오면 다시 켭니다. 포인터로 선택하면 그려진 줄만 선택되고, 복사 버튼은 모든 줄을 복사합니다.</>} />}>
        <Stack direction="row" gap={2} wrap>
          <Button size="sm" variant="tinted" data-case={running ? 'stop' : 'start'} onClick={() => setRunning(!running)}>{running ? t({ en: 'Stop', ko: '중지' }) : t({ en: 'Start', ko: '시작' })}</Button>
          <Button size="sm" variant="neutral" data-case="follow" aria-pressed={follow} onClick={() => setFollow(!follow)}>{t({ en: 'Follow', ko: '따라가기' })}</Button>
          <Button size="sm" variant="neutral" data-case="drop-half" onClick={() => setLog(({ lines, first, next }) => { const drop = lines.length >> 1; return { lines: lines.slice(drop), first: first + drop, next }; })}>{t({ en: 'Drop the oldest half', ko: '앞쪽 절반 지우기' })}</Button>
          <Button size="sm" variant="neutral" data-case="fill" onClick={fill}>{t({ en: '100,000 lines', ko: '10만 줄' })}</Button>
          <Button size="sm" variant="neutral" data-case="clear" onClick={() => setLog(({ next }) => ({ lines: [], first: next, next }))}>{t({ en: 'Clear', ko: '비우기' })}</Button>
        </Stack>
        <LogView lines={log.lines} firstLine={log.first} follow={follow} onFollowChange={setFollow} label={t({ en: 'Build log', ko: '빌드 로그' })} style={{ width: '100%' }} />
      </Demo>
      <Usage example={TypeLog} code={typeLogSrc} pause />
    </Section>
  );
}

/* a config file's two versions, for diffLines */
const DIFF_BEFORE = `import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'node:path';

const root = resolve(__dirname, 'src');

export default defineConfig({
  root,
  base: '/',
  plugins: [react()],
  resolve: {
    alias: {
      '@': root,
      '~styles': resolve(root, 'styles'),
    },
  },
  server: {
    port: 5173,
    strictPort: false,
    open: true,
  },
  build: {
    outDir: resolve(__dirname, 'dist'),
    emptyOutDir: true,
    sourcemap: false,
    target: 'es2020',
    rollupOptions: {
      input: {
        main: resolve(root, 'index.html'),
      },
    },
  },
  preview: {
    port: 4173,
  },
});
`;

const DIFF_AFTER = `import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'node:path';

const root = resolve(__dirname, 'src');

export default defineConfig({
  root,
  base: './',
  plugins: [react({ babel: { plugins: [] } })],
  resolve: {
    alias: {
      '@': root,
      '~styles': resolve(root, 'styles'),
      '~fixtures': resolve(__dirname, 'test/fixtures'),
    },
  },
  server: {
    port: 5173,
    strictPort: true,
  },
  build: {
    outDir: resolve(__dirname, 'dist'),
    emptyOutDir: true,
    sourcemap: true,
    target: 'es2022',
    rollupOptions: {
      input: {
        main: resolve(root, 'index.html'),
        embed: resolve(root, 'embed.html'),
      },
    },
  },
  preview: {
    port: 4173,
  },
});
`;

/* two consecutive requests an agent made to a model (made up): the conversation so far, compared item by item */
type Msg = { role: string; content: unknown };
function requests(ko: boolean): [Msg[], Msg[]] {
  const task = ko ? '파서 모듈에서 실패하는 테스트를 찾아 고쳐 줘.' : 'Find the failing test in the parser module and fix it.';
  const sys: Msg = { role: 'system', content: ko ? '저장소에서 작업하는 코딩 에이전트입니다. 도구를 써서 확인한 뒤 답하세요.' : 'You are a coding agent working in a repository. Check with the tools before you answer.' };
  const user: Msg = { role: 'user', content: task };
  const call = { type: 'tool_use', id: 'call_07', name: 'run_tests', input: { path: 'packages/parser' } };
  const a41: Msg = { role: 'assistant', content: [{ type: 'text', text: ko ? '테스트를 먼저 돌려 보겠습니다.' : 'I will run the tests first.' }, call] };
  const t41: Msg = { role: 'user', content: [{ type: 'tool_result', tool_use_id: 'call_07', content: ko ? '2개 실패: parses empty input, keeps trailing comma' : '2 failed: parses empty input, keeps trailing comma', cache_control: { type: 'ephemeral' } }] };
  const t42: Msg = { role: 'user', content: [{ type: 'tool_result', tool_use_id: 'call_07', content: ko ? '2개 실패: parses empty input, keeps trailing comma' : '2 failed: parses empty input, keeps trailing comma' }] };
  const a42: Msg = { role: 'assistant', content: [{ type: 'text', text: ko ? '빈 입력에서 토크나이저가 마지막 토큰을 버립니다. 파일을 열어 보겠습니다.' : 'The tokenizer drops the last token on empty input. Opening the file.' }, { type: 'tool_use', id: 'call_08', name: 'read_file', input: { path: 'packages/parser/src/tokenize.ts' } }] };
  const r42: Msg = { role: 'user', content: [{ type: 'tool_result', tool_use_id: 'call_08', content: 'export function tokenize(src: string) { … }', cache_control: { type: 'ephemeral' } }] };
  return [[sys, user, a41, t41], [sys, user, a41, t42, a42, r42]];
}

/* the app marks the rows: by position, through the longer array */
function byPosition(a: Msg[], b: Msg[]): DiffRow[] {
  const rows: DiffRow[] = [];
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const x = a[i] && JSON.stringify(a[i], null, 2), y = b[i] && JSON.stringify(b[i], null, 2);
    if (x !== undefined && y !== undefined) rows.push(x === y ? { kind: 'same', text: x, beforeNumber: i, afterNumber: i, id: String(i) } : { kind: 'changed', before: x, after: y, beforeNumber: i, afterNumber: i, id: String(i) });
    else if (y !== undefined) rows.push({ kind: 'added', after: y, afterNumber: i, id: String(i) });
    else if (x !== undefined) rows.push({ kind: 'removed', before: x, beforeNumber: i, id: String(i) });
  }
  return rows;
}

function DiffSection() {
  const t = useT(), locale = useLocale();
  const config = useMemo(() => diffLines(DIFF_BEFORE, DIFF_AFTER), []);
  const [a, b] = useMemo(() => requests(locale.startsWith('ko')), [locale]);
  const messages = useMemo(() => byPosition(a, b), [a, b]);
  const nf = new Intl.NumberFormat(locale);
  const was = (n: number) => t({ en: `Request 41: ${nf.format(n)}`, ko: `요청 41: ${nf.format(n)}` });
  return (
    <Section id="diff" refs={['DiffView', 'diffLines']} title={t({ en: 'Diff', ko: '변경 비교' })} intro={<L
      en={<><Code>DiffView</Code> compares two versions row by row, marking each row added, removed, changed or unchanged. In a wide view the versions appear side by side. In a narrow view each changed row shows the old content above the new.</>}
      ko={<><Code>DiffView</Code>는 두 버전을 행 단위로 비교해 각 행에 추가됨·삭제됨·변경됨·변경 없음을 표시합니다. 뷰가 넓으면 두 버전을 나란히 보여 주고, 좁으면 변경된 행의 이전 내용과 이후 내용을 위아래로 보여 줍니다.</>} />}>
      <Demo col data-demo="diffview" caption={<L
        en={<>To compare two texts, pass <Code>diffLines(before, after)</Code>. <Code>{"context={3}"}</Code> keeps three unchanged lines on either side of each change and folds the rest. Without this option, all rows are visible, so the browser's Find command can reach every line.</>}
        ko={<>두 텍스트를 비교할 때는 <Code>diffLines(before, after)</Code>를 넘깁니다. <Code>{"context={3}"}</Code>을 지정하면 변경된 줄 앞뒤로 변경 없는 줄을 세 줄씩 남기고 나머지는 접습니다. 이 옵션을 생략하면 모든 행이 보여 브라우저의 페이지 내 검색으로 모든 줄을 찾을 수 있습니다.</>} />}>
        <DiffView rows={config} label="vite.config.ts" context={3} showWrapToggle />
      </Demo>
      <Demo col data-demo="diffview-rows" caption={<L
        en="When items have a position or a key, the app marks the rows itself. Here two consecutive requests to a model are compared item by item. The labels option changes the wording, and a context of 0 folds the unchanged items."
        ko="위치나 키가 있는 항목을 비교할 때는 앱이 행의 종류를 정합니다. 여기서는 모델에 연달아 보낸 두 요청을 항목별로 비교합니다. labels 옵션으로 문구를 바꾸고, context를 0으로 지정해 변경 없는 항목을 접었습니다." />}>
        <div className="grid grid--3 stat-grid">
          <Stat label={t({ en: 'Messages', ko: '메시지' })} value={nf.format(b.length)} delta={`+${nf.format(b.length - a.length)}`} deltaMeaning="neutral" hint={was(a.length)} />
          <Stat label={t({ en: 'Input tokens', ko: '입력 토큰' })} value={nf.format(13902)} delta={`+${nf.format(1422)}`} deltaMeaning="neutral" hint={was(12480)} />
          <Stat label={t({ en: 'Cache reads', ko: '캐시 읽기' })} value={nf.format(12416)} delta={`+${nf.format(1152)}`} deltaMeaning="increase-is-good" hint={was(11264)} />
        </div>
        <KeyValueList mono density="compact" locale={locale} items={[
          { id: 'ct', label: 'content-type', value: 'application/json' },
          { id: 'ua', label: 'user-agent', value: 'agent-runner/0.3' },
          { id: 'req', label: 'x-request-id', value: 'req_7f3a92c4e1' },
        ]} />
        <DiffView rows={messages} label="messages" context={0} showWrapToggle locale={locale} labels={{
          before: t({ en: 'Request 41', ko: '요청 41' }), after: t({ en: 'Request 42', ko: '요청 42' }),
          kind: { added: t({ en: 'Only in 42', ko: '42에만 있음' }), removed: t({ en: 'Only in 41', ko: '41에만 있음' }) },
          position: t({ en: 'Position', ko: '위치' }),
        }} />
      </Demo>
      <Usage example={TypeDiff} code={typeDiffSrc} />
    </Section>
  );
}

/* a workspace's files (invented): folders open and close, files are chosen; "generated" loads its children when it
   first opens */
const folder = <Folder />, codeIcon = <FileCode2 />, textIcon = <FileText />, fileIcon = <File />, imageIcon = <ImageIcon />;
const WORKSPACE = (ko: boolean): TreeItem[] => [
  { id: 'apps', dataAttributes: { 'data-case': 'apps' }, label: 'apps', icon: folder, selectable: false, children: [
    { id: 'apps/web', dataAttributes: { 'data-case': 'web' }, label: 'web', icon: folder, selectable: false, children: [
      { id: 'apps/web/src', dataAttributes: { 'data-case': 'src' }, label: 'src', icon: folder, selectable: false, children: [
        { id: 'w/grid', dataAttributes: { 'data-case': 'data-grid' }, label: 'DataGrid.tsx', icon: codeIcon },
        { id: 'w/head', dataAttributes: { 'data-case': 'data-grid-header' }, label: 'DataGridHeader.tsx', icon: codeIcon },
        { id: 'w/hook', dataAttributes: { 'data-case': 'long-test' }, label: 'useKeyboardSelectionWithTypeAheadAndShiftRanges.test.ts', icon: codeIcon },
        { id: 'w/main', dataAttributes: { 'data-case': 'main' }, label: 'main.tsx', icon: codeIcon },
      ] },
      { id: 'apps/web/generated', dataAttributes: { 'data-case': 'generated' }, label: 'generated', icon: folder, selectable: false, hasChildren: true },
      { id: 'apps/web/pkg', dataAttributes: { 'data-case': 'package-json' }, label: 'package.json', icon: fileIcon },
    ] },
  ] },
  { id: 'notes', dataAttributes: { 'data-case': 'notes' }, label: ko ? '회의록' : 'notes', icon: folder, selectable: false, children: [
    { id: 'n/plan', dataAttributes: { 'data-case': 'plan' }, label: ko ? '4분기 계획.md' : 'Quarterly plan.md', icon: textIcon },
    { id: 'n/retro', dataAttributes: { 'data-case': 'retro' }, label: ko ? '회고.md' : 'Retrospective.md', icon: textIcon },
  ] },
  { id: 'readme', dataAttributes: { 'data-case': 'readme' }, label: 'README.md', icon: textIcon },
];
const GENERATED: TreeItem[] = [{ id: 'g/schema', dataAttributes: { 'data-case': 'schema' }, label: 'schema.ts', icon: codeIcon }, { id: 'g/client', dataAttributes: { 'data-case': 'client' }, label: 'client.ts', icon: codeIcon }];
const putChildren = (list: readonly TreeItem[], id: string, children: TreeItem[]): TreeItem[] =>
  list.map((it) => (it.id === id ? { ...it, children } : it.children ? { ...it, children: putChildren(it.children, id, children) } : it));
const ATTACH = (ko: boolean): TreeItem[] => [
  { id: 'a/reports', dataAttributes: { 'data-case': 'reports' }, label: ko ? '보고서' : 'Reports', icon: folder, selectable: false, children: [
    { id: 'a/q3', dataAttributes: { 'data-case': 'q3-review' }, label: ko ? '3분기 사용량 검토.pdf' : 'Q3 usage review.pdf', icon: textIcon, trailing: '2.4 MB' },
    { id: 'a/q4', dataAttributes: { 'data-case': 'q4-forecast' }, label: ko ? '4분기 지역별 예측과 가정 정리.xlsx' : 'Q4 forecast with regional breakdown.xlsx', icon: textIcon, trailing: '860 KB' },
  ] },
  { id: 'a/shots', dataAttributes: { 'data-case': 'screenshots' }, label: ko ? '스크린샷' : 'Screenshots', icon: folder, selectable: false, children: [
    { id: 'a/s1', dataAttributes: { 'data-case': 'onboarding-1' }, label: 'onboarding-01.png', icon: imageIcon, trailing: '1.1 MB' },
    { id: 'a/s2', dataAttributes: { 'data-case': 'onboarding-2' }, label: 'onboarding-02.png', icon: imageIcon, trailing: '1.3 MB' },
    { id: 'a/s3', dataAttributes: { 'data-case': 'error-state' }, label: 'error-state.png', icon: imageIcon, trailing: '640 KB', disabled: true },
  ] },
  { id: 'a/notes', dataAttributes: { 'data-case': 'meeting-notes' }, label: ko ? '회의 기록.md' : 'Meeting notes.md', icon: textIcon, trailing: '12 KB' },
];

function TreeSection() {
  const t = useT(), locale = useLocale(), ko = locale.startsWith('ko');
  const base = useMemo(() => WORKSPACE(ko), [ko]);
  const [loaded, setLoaded] = useState<TreeItem[] | null>(null);
  const files = useMemo(() => (loaded ? putChildren(base, 'apps/web/generated', loaded) : base), [base, loaded]);
  const [opened, setOpened] = useState('DataGrid.tsx');
  const load = () => new Promise<void>((done) => { setTimeout(() => { setLoaded(GENERATED); done(); }, 800); });
  const attach = useMemo(() => ATTACH(ko), [ko]);
  const [chosen, setChosen] = useState<string[]>(['a/q3']);
  const nf = new Intl.NumberFormat(locale);
  return (
    <Section id="tree" refs={['TreeView']} title={t({ en: 'Tree view', ko: '트리 뷰' })} intro={<L
      en={<><Code>TreeView</Code> shows nested items that you can expand and collapse. Use it to browse a workspace's files, choose attachments or inspect the steps of an agent run. Move between rows with the arrow keys or type the first letters of a name to find a row.</>}
      ko={<><Code>TreeView</Code>는 계층 구조의 항목을 펼치고 접을 수 있게 보여 줍니다. 작업 공간의 파일을 탐색하거나 첨부 파일을 고르거나 에이전트의 실행 단계를 살펴볼 때 씁니다. 방향키로 행 사이를 이동하거나 이름의 앞부분을 입력해 원하는 행을 찾을 수 있습니다.</>} />}>
      <Demo col data-demo="treeview" caption={<L
        en={<><Code>selectable="single"</Code> lets people choose one file. A click or Enter selects it and calls <Code>onItemActivate</Code>; Space only selects it. Folders have <Code>selectable: false</Code>. The “generated” folder loads its children through <Code>onLoadChildren</Code> when first opened.</>}
        ko={<><Code>selectable="single"</Code>로 파일을 하나만 고릅니다. 파일을 클릭하거나 Enter를 누르면 선택되고 <Code>onItemActivate</Code>가 호출되며, Space는 선택만 합니다. 폴더는 <Code>selectable: false</Code>라서 선택할 수 없습니다. “generated” 폴더는 처음 펼칠 때 <Code>onLoadChildren</Code>으로 자식을 불러옵니다.</>} />}>
        <div style={{ width: '100%', maxWidth: 520 }}>
          <TreeView label={t({ en: 'Workspace files', ko: '작업 공간 파일' })} items={files} selectable="single" defaultSelected={['w/grid']} indentGuides="connectors"
            defaultExpanded={['apps', 'apps/web', 'apps/web/src', 'notes']} onLoadChildren={load}
            onItemActivate={(it) => setOpened(typeof it.label === 'string' ? it.label : it.id)} />
        </div>
        <Text variant="footnote" tone="secondary" data-demo-out="opened">{t({ en: 'Showing: ', ko: '보고 있는 파일: ' })}<strong>{opened}</strong></Text>
      </Demo>
      <Demo col data-demo="treeview-attach" caption={<L
        en={<>Use <Code>selectable="multiple"</Code> to choose several items. Click a row or press Space to select or deselect one item. Shift-click or use Shift+↑ or Shift+↓ to select a range. Ctrl/Cmd+A selects all visible items that can be selected.</>}
        ko={<><Code>selectable="multiple"</Code>로 여러 항목을 고릅니다. 행을 클릭하거나 Space를 눌러 항목 하나를 선택하거나 선택을 해제합니다. Shift를 누른 채 행을 클릭하거나 Shift+↑·↓로 범위를 선택합니다. Ctrl/Cmd+A를 누르면 화면에 보이는 항목 중 선택할 수 있는 항목이 모두 선택됩니다.</>} />}>
        <div style={{ width: '100%', maxWidth: 520 }}>
          <TreeView label={t({ en: 'Files to attach', ko: '첨부할 파일' })} items={attach} selectable="multiple" selected={chosen} onSelectedChange={setChosen} defaultExpanded={['a/reports', 'a/shots']} />
        </div>
        <Text variant="footnote" tone="secondary" data-case="count">{t({ en: `${nf.format(chosen.length)} chosen`, ko: `${nf.format(chosen.length)}개 선택됨` })}</Text>
      </Demo>
      <Usage example={TypeTree} code={typeTreeSrc} />
    </Section>
  );
}

/* rich text as an app's Markdown renderer would give it: headings, a list, a task list, a quote, code, a table in its
   scroller, a footnote, a long URL in a Korean sentence; one at the page's size, one at a chat bubble's */

function ProseSample({ size }: { size: 'md' | 'sm' }) {
  const t = useT(), id = `prose-${size}`;
  return (
    <Prose as="article" size={size} lang={t({ en: 'en', ko: 'ko' })}>
      <h2>{t({ en: 'Getting started', ko: '시작하기' })}</h2>
      <p>{t({ en: 'Install the package, then wrap the app in a ', ko: '패키지를 설치한 뒤 앱을 ' })}<code>ThemeProvider</code>{t({ en: '. Every component reads its theme and its locale from there', ko: '로 감쌉니다. 모든 컴포넌트가 여기서 테마와 로케일을 읽습니다' })}<sup><a href={`#${id}-fn1`} id={`${id}-ref1`} tabIndex={-1} aria-describedby={`${id}-fns`} onClick={jump(`${id}-fn1`)}>1</a></sup>.</p>
      <pre tabIndex={0} role="group" aria-label={t({ en: 'Install command', ko: '설치 명령' })}><code>npm install @satin-glass/react react react-dom</code></pre>
      <h3>{t({ en: 'What you get', ko: '들어 있는 것' })}</h3>
      <ul>
        <li><strong>{t({ en: 'Components', ko: '컴포넌트' })}</strong>{t({ en: ' with keyboard support and both languages.', ko: ': 키보드로 다룰 수 있고 두 언어를 지원합니다.' })}</li>
        <li>{t({ en: 'Styles for text you render yourself, such as this page.', ko: '이 글처럼 앱이 렌더링하는 텍스트를 위한 스타일.' })}
          <ol><li>{t({ en: 'Headings, lists and quotes', ko: '제목, 목록, 인용' })}</li><li>{t({ en: 'Tables and code', ko: '표와 코드' })}</li></ol>
        </li>
      </ul>
      {/* a task list as GFM renders it (static: disabled boxes, each named by its text) */}
      <ul className="contains-task-list">
        <li className="task-list-item"><input type="checkbox" checked disabled aria-labelledby={`${id}-t1`} /> <span id={`${id}-t1`}>{t({ en: 'Read the guide', ko: '가이드 읽기' })}</span></li>
        <li className="task-list-item"><input type="checkbox" disabled aria-labelledby={`${id}-t2`} /> <span id={`${id}-t2`}>{t({ en: 'Try the examples', ko: '예제 따라 해 보기' })}</span></li>
      </ul>
      <blockquote><p>{t({ en: 'A selection stretches towards where it is going, and clings once it arrives.', ko: '선택은 가는 쪽으로 늘어났다가 도착하면 달라붙는다.' })}</p></blockquote>
      <p>{t({ en: 'The full reference lives at ', ko: '전체 문서는 ' })}<a href="https://github.com/webispy/satin-glass/blob/main/docs/design-language.md#8-%EA%B9%8A%EC%9D%B4%EC%99%80-%EB%A0%88%EC%9D%B4%EC%96%B4">https://github.com/webispy/satin-glass/blob/main/docs/design-language.md#8-depth-and-layers</a>{t({ en: ', with every value and the reason for it. Press ', ko: '에 있고, 값마다 이유를 적어 두었습니다. ' })}<kbd>Esc</kbd>{t({ en: ' to close a sheet.', ko: '를 누르면 시트가 닫힙니다.' })}</p>
      <div className="sg-prose-table-scroll" tabIndex={0} role="group" aria-labelledby={`${id}-cap`}>
        <table>
          <caption id={`${id}-cap`}>{t({ en: 'Text sizes', ko: '글자 크기' })}</caption>
          <thead><tr><th>{t({ en: 'Role', ko: '역할' })}</th><th align="right">{t({ en: 'Size', ko: '크기' })}</th><th align="right">{t({ en: 'Line height', ko: '줄 높이' })}</th><th>{t({ en: 'Where', ko: '쓰는 곳' })}</th></tr></thead>
          <tbody>
            <tr><td>body</td><td align="right">16</td><td align="right">24</td><td>{t({ en: 'Pages and wide answers', ko: '페이지와 넓은 답변 영역' })}</td></tr>
            <tr><td>callout</td><td align="right">15</td><td align="right">22</td><td>{t({ en: 'Chat bubbles and side panels', ko: '채팅 말풍선과 사이드 패널' })}</td></tr>
          </tbody>
        </table>
      </div>
      {size === 'md' && <CodeBlock code={"const theme = createTheme({ locale: 'ko-KR' });"} label="theme.ts" />}
      <section data-footnotes className="footnotes" id={`${id}-fns`} aria-label={size === 'md' ? t({ en: 'Footnotes (page size)', ko: '각주 (페이지 크기)' }) : t({ en: 'Footnotes (chat bubble size)', ko: '각주 (말풍선 크기)' })}>
        <ol><li id={`${id}-fn1`} tabIndex={-1}>{t({ en: 'A component’s own locale option comes first. ', ko: '컴포넌트의 locale 옵션이 먼저입니다. ' })}<a href={`#${id}-ref1`} aria-label={t({ en: 'Back to reference 1', ko: '참조 1로 돌아가기' })} onClick={jump(`${id}-ref1`)}>↩</a></li></ol>
      </section>
    </Prose>
  );
}

function ProseSection() {
  const t = useT();
  return (
    <Section id="prose" refs={['Prose']} title={t({ en: 'Prose', ko: '리치 텍스트' })} intro={<L
      en={<>Wrap rendered Markdown, CMS content or an answer in <Code>Prose</Code>, or add the <Code>sg-prose</Code> class to its container, to apply the library's typography. No parser is included. Your own classes can restyle the text, and elements under <Code>data-sg-prose-ignore</Code> are left alone. Wrap a wide table in an element with the class <Code>sg-prose-table-scroll</Code> to let it scroll sideways. Right-align number columns with <Code>---:</Code> in Markdown, or in your renderer.</>}
      ko={<>앱이 렌더링한 마크다운, CMS 글, 답변을 <Code>Prose</Code>로 감싸거나 컨테이너에 <Code>sg-prose</Code> 클래스를 붙이면 라이브러리의 타이포그래피가 적용됩니다. 파서는 들어 있지 않습니다. 텍스트의 모양은 앱의 클래스로 바꿀 수 있고, <Code>data-sg-prose-ignore</Code> 아래 요소에는 적용되지 않습니다. 넓은 표는 <Code>sg-prose-table-scroll</Code> 클래스를 붙인 요소로 감싸면 가로로 스크롤됩니다. 숫자 열은 마크다운의 <Code>---:</Code>나 렌더러에서 오른쪽으로 정렬하세요.</>} />}>
      <div className="grid grid--2">
        <Demo col data-demo="prose"><ProseSample size="md" /></Demo>
        <Demo col data-demo="prose-sm"><ProseSample size="sm" /></Demo>
      </div>
      <Usage example={TypeProse} code={typeProseSrc} />
    </Section>
  );
}

const PERSONAS: { id: MotionName; label: Pair; note: Pair }[] = [
  { id: 'calm', label: { en: 'Calm', ko: '차분 calm' }, note: { en: 'Stops with no visible overshoot. Work tools, dense screens', ko: '눈에 띄는 넘침 없이 멈춤. 업무용·정보 밀도 높은 화면' } },
  { id: 'lively', label: { en: 'Lively (default)', ko: '생동 lively (기본)' }, note: { en: 'Overshoots slightly once, then settles. Moderate stretch and squash. Most apps', ko: '한 번 살짝 넘쳤다가 자리 잡음. 늘어남·눌림이 적당함. 대부분의 앱' } },
  { id: 'playful', label: { en: 'Playful', ko: '경쾌 playful' }, note: { en: 'Springy, with clear stretch and squash. Consumer apps, onboarding', ko: '탄성이 크고 늘어남·눌림이 뚜렷함. 소비자 앱·온보딩' } },
];

/* the two personalities not in use, each with its own dash, on the plots and in their key */
const DASH: Record<MotionName, string> = { calm: '7 4', lively: '7 3 1.5 3', playful: '1.5 3.5' };
/* every plot covers the same time, so the springs can be compared: just past the longest (playful bouncy, 920 ms) */
const PLOT_SECONDS = 0.95;

/** Which line is which personality: the first card of the grid, so the five springs fill it. */
function SpringKey({ motion }: { motion: MotionName }) {
  const t = useT();
  return (
    <div className="sg-card spring-key">
      <Text variant="headline" as="h3">{t({ en: 'Reading the curves', ko: '곡선 읽는 법' })}</Text>
      <ul>{PERSONAS.map((p) => (
        <li key={p.id}>
          <svg viewBox="0 0 40 8" aria-hidden="true"><line x1="1" x2="39" y1="4" y2="4" className={p.id === motion ? 'spring-plot__now' : 'spring-plot__other'} strokeDasharray={p.id === motion ? undefined : DASH[p.id]} /></svg>
          <Text variant="subhead">{t(p.label)}</Text>
        </li>
      ))}</ul>
      <Text variant="footnote" tone="secondary">{t({ en: `Left to right is ${PLOT_SECONDS} s on every card. The faint level line is where the movement ends; a curve that rises above it swings past and comes back.`, ko: `가로축은 모든 카드에서 ${PLOT_SECONDS}초입니다. 옅은 가로선이 도착점이고, 곡선이 그 위로 올라간 만큼 지나쳤다가 돌아옵니다.` })}</Text>
    </div>
  );
}

function SpringPlot({ name, motion }: { name: SpringName; motion: MotionName }) {
  const t = useT();
  const s = motions[motion][name], d = springDuration(s) / 1000, W = 300, H = 110;
  const pts = (m: MotionName) => { const p = motions[m][name], dd = springDuration(p) / 1000; return Array.from({ length: 121 }, (_, i) => { const u = (PLOT_SECONDS * i) / 120; return `${(u / PLOT_SECONDS) * W},${H - 14 - Math.min(1.3, springAt(p, Math.min(u, dd))) * (H - 40)}`; }).join(' '); };
  /* every press runs the same way: from the start to the mark, on the spring of the curve above it. The dot rests at
     the mark by the stylesheet, so it is there at any width */
  const track = useRef<HTMLDivElement>(null), dot = useRef<HTMLDivElement>(null);
  const [there, setThere] = useState(false), [runs, setRuns] = useState(0);
  useLayoutEffect(() => {
    const el = dot.current, w = track.current?.clientWidth;
    if (!runs || !el || !w) return;
    const forced = el.closest('[data-sg-reduce-motion]')?.getAttribute('data-sg-reduce-motion');
    const m = forced === 'true' || (forced !== 'false' && matchMedia('(prefers-reduced-motion: reduce)').matches) ? reducedMotion[name] : motions[motion][name];
    el.getAnimations().forEach((a) => a.cancel());
    el.animate([{ transform: `translateX(${9 - w * 0.75}px)` }, { transform: 'none' }], { duration: springDuration(m), easing: springEasing(m) });
  }, [runs]);   // eslint-disable-line react-hooks/exhaustive-deps -- a press plays it, not a change of personality
  const play = () => { setThere(true); setRuns((n) => n + 1); };
  return (
    <div className="sg-card" style={{ padding: 14, borderRadius: 'var(--sg-radius-lg)' }}>
      <div className="label-row"><Text variant="headline" as="h3">{name}</Text><Code>{s.response}s · ζ {s.damping} · {Math.round(d * 1000)}ms</Code></div>
      <svg className="spring-plot" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true">
        <line x1="0" x2={W} y1={26} y2={26} stroke="var(--sg-separator-strong)" strokeDasharray="3 4" />
        {PERSONAS.filter((p) => p.id !== motion).map((p) => <polyline key={p.id} points={pts(p.id)} className="spring-plot__other" strokeDasharray={DASH[p.id]} />)}
        <polyline points={pts(motion)} className="spring-plot__now" />
      </svg>
      <div className="label-row" style={{ marginTop: 6 }}>
        <div ref={track} className="spring-track" dir="ltr"><div ref={dot} className="spring-dot" data-there={there || undefined} /></div>
        <Button size="sm" variant="plain" onClick={play}>{t({ en: 'Play', ko: '재생' })}</Button>
      </div>
    </div>
  );
}

/** One column of live controls in a given personality. */
function MotionColumn({ motion }: { motion: MotionName }) {
  const t = useT();
  const [seg, setSeg] = useState('walk');
  const [sw, setSw] = useState(false);
  const [val, setVal] = useState(30);
  const [n, setN] = useState(0);
  const [page, setPage] = useState(0);
  const [tab, setTab] = useState('home');
  const [prog, setProg] = useState(30);
  const [menu, setMenu] = useState(false);
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const p = PERSONAS.find((x) => x.id === motion)!;
  return (
    <MotionScope motion={motion}>
      <div className="sg-card" style={{ padding: 16, borderRadius: 'var(--sg-radius-lg)', display: 'flex', flexDirection: 'column', gap: 14, minWidth: 0 }}>
        <div><Text variant="headline" as="h3">{t(p.label)}</Text><Text variant="footnote" tone="secondary">{t(p.note)}</Text></div>
        <SegmentedControl size="sm" aria-label={t({ en: `${motion} segments`, ko: `${motion} 세그먼트` })} value={seg} onChange={setSeg} options={[{ value: 'walk', label: t({ en: 'Walk', ko: '도보' }), icon: <Footprints /> }, { value: 'bike', label: t({ en: 'Bike', ko: '자전거' }), icon: <Bike /> }, { value: 'car', label: t({ en: 'Car', ko: '차' }), icon: <Car /> }]} />
        <TabBar showLabels={false} value={tab} onChange={setTab} aria-label={t({ en: `${motion} tabs`, ko: `${motion} 탭` })} style={{ padding: 0 }}>
          <Tab value="home" label={t({ en: 'Home', ko: '홈' })} icon={<Home />} /><Tab value="map" label={t({ en: 'Map', ko: '지도' })} icon={<Map />} /><Tab value="saved" label={t({ en: 'Saved', ko: '저장' })} icon={<Bookmark />} badge={n > 0 && <Badge>{n}</Badge>} /><Tab value="me" label={t({ en: 'Me', ko: '나' })} icon={<User />} />
        </TabBar>
        <div className="label-row"><Text variant="subhead">{t({ en: 'Switch', ko: '스위치' })}</Text><Switch checked={sw} onChange={setSw} aria-label={t({ en: `${motion} switch`, ko: `${motion} 스위치` })} /></div>
        <Slider value={val} onChange={setVal} aria-label={t({ en: `${motion} slider`, ko: `${motion} 슬라이더` })} format={(v) => `${v}%`} />
        <div className="label-row"><Text variant="subhead">{t({ en: 'Stepper · badge', ko: '스테퍼 · 배지' })}</Text><Stepper value={n} onChange={setN} min={0} max={20} label={t({ en: `${motion} count`, ko: `${motion} 개수` })} /></div>
        <div className="label-row" style={{ gap: 12 }}><Progress value={prog} label={t({ en: `${motion} progress`, ko: `${motion} 진행` })} style={{ flex: '1 1 0' }} /><Button size="sm" variant="neutral" data-case="raise" style={{ flex: 'none' }} onClick={() => setProg((v) => (v >= 90 ? 10 : v + 30))}>+30</Button></div>
        <div className="label-row"><PageControl count={5} page={page} onPageChange={setPage} label={t({ en: `${motion} pages`, ko: `${motion} 페이지` })} />
          <Button size="sm" variant="tinted" data-case="menu" ref={setAnchor as never} onClick={() => setMenu((v) => !v)}>{t({ en: 'Menu', ko: '메뉴' })}</Button></div>
        <Menu open={menu} onClose={() => setMenu(false)} anchor={anchor} placement="bottom-end" aria-label={t({ en: `${motion} menu`, ko: `${motion} 메뉴` })}>
          <MenuItem icon={<Footprints />}>{t({ en: 'Walk', ko: '도보' })}</MenuItem><MenuItem icon={<Bike />}>{t({ en: 'Bike', ko: '자전거' })}</MenuItem><MenuItem icon={<Car />}>{t({ en: 'Car', ko: '자동차' })}</MenuItem>
        </Menu>
      </div>
    </MotionScope>
  );
}

export function Motion() {
  const t = useT();
  const theme = useTheme();
  const current = theme.motion ?? 'lively';
  return (
    <Page title={t({ en: 'Motion', ko: '모션' })} intro={<L
      en={<>Movement is built from five named springs, in one of three personalities. In Display settings, at the top right, you can change the personality across these docs. In an app, set it with <Code>{'createTheme({ motion })'}</Code>, or wrap one area in <Code>MotionScope</Code>.</>}
      ko={<>움직임은 이름이 붙은 스프링 다섯 가지로 만들고, 그 성격(personality)을 세 가지 중에서 고릅니다. 오른쪽 위의 표시 설정에서 이 문서 전체의 성격을 바꿀 수 있습니다. 앱에서는 <Code>{'createTheme({ motion })'}</Code>으로 정하고, 한 영역만 다르게 하려면 그 영역을 <Code>MotionScope</Code>로 감쌉니다.</>} />}>
      <Section id="personalities" refs={['MotionScope']} title={t({ en: 'Personalities side by side', ko: '성격 비교' })} intro={<L
        en="The same controls in each of the three personalities. Press the segments and tabs, drag the slider fast, and raise the stepper from 0: the badge pops in as it arrives, then bumps at each new number. With reduced motion, the badge fades in briefly and the number changes at once."
        ko="같은 컨트롤을 세 성격으로 나란히 놓았습니다. 세그먼트·탭을 눌러 보고, 슬라이더를 빠르게 끌어 보고, 스테퍼를 0에서 올려 보세요. 배지가 처음 생길 때 튀어나오고, 숫자가 바뀔 때마다 살짝 커졌다 돌아옵니다. 동작 줄이기에서는 배지가 짧게 페이드되어 나타나고 숫자는 바로 바뀝니다." />}>
        <div className="grid grid--3 personas">{PERSONAS.map((p) => <MotionColumn key={p.id} motion={p.id} />)}</div>
      </Section>
      <Section title={t({ en: 'How to use', ko: '쓰는 법' })}>
        <Demo col>
          <Code>{'createTheme({ motion: "playful" })'}</Code>
          <Code>{'<MotionScope motion="calm">…</MotionScope>'}</Code>
          <Code>{'<MotionScope motion="playful"><SegmentedControl … /></MotionScope>'}</Code>
          <Text variant="subhead" tone="secondary"><L
            en="Transitions, the springs that follow your finger, and menus and sheets in portals all use the same personality. With Reduce motion on, movement ends short with no overshoot, and large movements become fades. To change one component, wrap it in MotionScope: it makes no layout box but is still the DOM parent, so wrap a group, such as a button group or a tab bar, as a whole."
            ko="전환 효과, 손가락을 따르는 스프링, 포털로 뜨는 메뉴·시트가 모두 같은 성격을 씁니다. 동작 줄이기를 켜면 넘침 없이 짧게 끝나고, 큰 움직임은 페이드로 바뀝니다. 컴포넌트 하나만 바꿀 때는 MotionScope로 감쌉니다. 레이아웃 박스는 만들지 않지만 DOM 부모는 되므로, 버튼 그룹이나 탭 바처럼 묶인 것은 그룹 전체를 감쌉니다." /></Text>
        </Demo>
      </Section>
      <Section title={`${t({ en: 'Spring curves', ko: '스프링 곡선' })} — ${t(PERSONAS.find((p) => p.id === current)!.label)}`} intro={<L
        en="The bold solid line is the current personality; the thinner broken lines are the other two."
        ko="굵은 실선이 현재 성격, 모양이 서로 다른 가는 선이 나머지 두 성격입니다." />}>
        <div className="grid grid--2"><SpringKey motion={current} />{SPRING_NAMES.map((n) => <SpringPlot key={n} name={n} motion={current} />)}</div>
      </Section>
      <Section title={t({ en: 'Where each is used', ko: '쓰임' })}>
        <ul className="rules">
          <li><b>snappy</b> — {t({ en: 'taps, toggles, presses, numbers', ko: '탭, 토글, 눌림, 숫자' })}</li>
          <li><b>smooth</b> — {t({ en: 'moving a selection, returning to place, screen transitions, progress', ko: '선택 이동, 제자리 복귀, 화면 전환, 진행' })}</li>
          <li><b>bouncy</b> — {t({ en: 'dialogs, toasts, badges', ko: '대화상자, 토스트, 배지' })}</li>
          <li><b>gentle</b> — {t({ en: 'sheets', ko: '시트' })}</li>
          <li><b>pop</b> — {t({ en: 'menus, popovers', ko: '메뉴, 팝오버' })}</li>
        </ul>
      </Section>
    </Page>
  );
}

/* depth and layers: one cross-section, each level drawn on what it actually sits on (a groove in a card, a card on the
   page, glass over content), so colour means something: a groove is a tinted fill, a raised thing is opaque, glass
   shows what is behind it */
function DepthTile({ level }: { level: string }) {
  switch (level) {
    case '−1': return <span className="depth-tile depth-tile--card"><span className="depth-groove"><span className="depth-knob" /></span></span>;
    case '0': return <span className="depth-tile depth-tile--page" />;
    case '1': return <span className="depth-tile depth-tile--page"><span className="depth-card" /></span>;
    case '2': return <span className="depth-tile depth-tile--card"><span className="depth-groove"><span className="depth-chip" /></span></span>;
    /* 3 and 4 are the same small screen: content with a floating bar; 4 dims all of it and a sheet rises above */
    case '3': return <span className="depth-tile depth-tile--screen"><Photo scene={0} className="depth-photo" /><Glass variant="regular" className="depth-bar" /></span>;
    default: return (
      <span className="depth-tile depth-tile--screen">
        <Photo scene={0} className="depth-photo" /><Glass variant="regular" className="depth-bar" /><span className="depth-scrim" />
        <Glass variant="strong" level="overlay" className="depth-sheet"><span className="depth-handle" /></Glass>
      </span>
    );
  }
}
const LEVELS: { n: string; name: Pair; what: Pair; where: Pair }[] = [
  { n: '−1', name: { en: 'Groove', ko: '홈' }, what: { en: 'The track a value moves along, or the place a value goes. Shaded along the inner top edge. A faint fill tint in light mode, darker than its surroundings in dark mode', ko: '값이 움직이는 길이나 값이 들어가는 자리. 안쪽 윗변이 그늘짐. 라이트에서는 옅은 채움 틴트, 다크에서는 주변보다 어두운 면' }, where: { en: 'The rails of switches, sliders and progress bars, the troughs of segmented controls and steppers, and places a value goes, such as text fields, selects and date pickers', ko: '스위치·슬라이더·진행 막대의 레일, 세그먼트 컨트롤·스테퍼의 트랙, 입력란·셀렉트·날짜 선택기처럼 값이 들어가는 자리' } },
  { n: '0', name: { en: 'Base', ko: '바탕' }, what: { en: 'The page itself', ko: '페이지 자체' }, where: { en: 'The background, the space between lists', ko: '배경, 목록 사이 여백' } },
  { n: '1', name: { en: 'Surface', ko: '표면' }, what: { en: 'An opaque panel on the base. A very faint shadow or a hairline', ko: '바탕 위의 불투명한 판. 아주 옅은 그림자 또는 헤어라인' }, where: { en: 'Cards, list groups, tables', ko: '카드, 목록 그룹, 표' } },
  { n: '2', name: { en: 'Raised', ko: '볼록' }, what: { en: 'What you hold and what is selected. Opaque, with a bright top edge, a shaded bottom edge and a short shadow', ko: '잡는 것과 선택한 것. 불투명하고, 윗변이 밝고 아랫변이 그늘지며 짧은 그림자' }, where: { en: 'Switch and slider thumbs, the selected segment, the wheel lens, the selected date, month, year or weekday (an accent bead)', ko: '스위치·슬라이더 손잡이, 세그먼트의 선택한 칸, 휠 렌즈, 선택한 날짜·월·연도·요일(강조색 구슬)' } },
  { n: '3', name: { en: 'Floating glass', ko: '떠 있는 유리' }, what: { en: 'Satin glass floating over content. What is behind shows through softly, with a wide shadow', ko: '내용 위에 뜬 새틴 유리. 뒤가 부드럽게 비치고 넓은 그림자' }, where: { en: 'App bars, tab bars, sidebars, menus, popovers, select lists, date and time panels, toasts', ko: '앱 바, 탭 바, 사이드바, 메뉴, 팝오버, 셀렉트 목록, 날짜·시간 패널, 토스트' } },
  { n: '4', name: { en: 'Overlay', ko: '오버레이' }, what: { en: 'Dims the whole screen (floating glass too), with dense glass rising above it. The widest shadow', ko: '화면 전체(떠 있는 유리까지)를 어둡게 덮고 그 위에 올라오는 진한 유리. 가장 넓은 그림자' }, where: { en: 'Sheets, dialogs, action sheets, the media viewer', ko: '시트, 대화상자, 액션 시트, 미디어 뷰어' } },
];
function DepthSection() {
  const t = useT();
  return (
    <Section title={t({ en: 'Depth and layers', ko: '깊이와 레이어' })} intro={<L
      en="Every component sits on one of the six levels below, each drawn on what it really sits on. Light comes from above: a raised thing has a bright top edge, a shaded bottom edge and a short shadow, and a recessed one is shaded along its inner top edge."
      ko="모든 컴포넌트는 아래 여섯 층 중 하나에 놓이며, 예시는 각 층을 실제로 놓이는 바탕 위에 그렸습니다. 빛은 위에서 옵니다. 볼록한 것은 윗변이 밝고 아랫변이 그늘지며 짧은 그림자가 지고, 오목한 것은 안쪽 윗변이 그늘집니다." />}>
      <Demo col>
        <div className="depth-table">
          {LEVELS.map((l) => (
            <div key={l.n} className="depth-row">
              <span className="depth-n">{l.n}</span>
              <DepthTile level={l.n} />
              <span className="depth-text"><b>{t(l.name)}</b> — {t(l.what)}<br /><span className="depth-where">{t(l.where)}</span></span>
            </div>
          ))}
        </div>
      </Demo>
      <Demo center caption={t({ en: 'Real components: the rails are grooves (−1); the thumbs and the selected segment are raised (2). Pressed, a raised thing sinks a little towards the surface.', ko: '실제 컴포넌트: 레일은 홈(−1), 손잡이와 선택한 칸은 볼록(2). 누르면 볼록한 것이 표면 쪽으로 살짝 들어갑니다.' })}>
        <Stack direction="row" gap={6} align="center" wrap justify="center">
          <Switch defaultChecked aria-label={t({ en: 'Depth example switch', ko: '깊이 예시 스위치' })} />
          <div style={{ width: 160 }}><Slider defaultValue={40} aria-label={t({ en: 'Depth example slider', ko: '깊이 예시 슬라이더' })} /></div>
          <SegmentedControl aria-label={t({ en: 'Depth example segments', ko: '깊이 예시 세그먼트' })} defaultValue="b" options={[{ value: 'a', label: t({ en: 'Day', ko: '일' }) }, { value: 'b', label: t({ en: 'Week', ko: '주' }) }, { value: 'c', label: t({ en: 'Month', ko: '월' }) }]} />
          <Stepper defaultValue={2} aria-label={t({ en: 'Depth example stepper', ko: '깊이 예시 스테퍼' })} />
          <div style={{ width: 120 }}><Progress value={60} aria-label={t({ en: 'Depth example progress', ko: '깊이 예시 진행' })} /></div>
        </Stack>
      </Demo>
      <ul className="rules">
        <li><L en={<><b>One per level</b> — glass never stacks on glass (a button group is one glass with flat buttons on it). Raised things sit only on grooves or surfaces.</>}
          ko={<><b>한 층에 하나씩</b> — 유리 위에 유리를 겹치지 않습니다(버튼 그룹은 유리 하나에 평평한 버튼). 볼록한 것은 홈이나 표면 위에만 놓입니다.</>} /></li>
        <li><L en={<><b>Selected is raised</b> — what marks a selection sits above its path (the groove). When the accent colour marks a selection, it is an accent bead (a sheen across the top, an accent shadow).</>}
          ko={<><b>선택한 것은 볼록</b> — 선택을 표시하는 것은 그 길(홈)보다 위에 있습니다. 강조색으로 선택을 표시할 때는 강조색 구슬(윗부분의 광택, 강조색 그림자)을 씁니다.</>} /></li>
        <li><L en={<><b>Light, not colour</b> — levels differ by bright top edges, shade and shadow. Only grooves carry a fill tint (a grey cast); raised things and surfaces are opaque, and glass shows what is behind.</>}
          ko={<><b>색이 아니라 빛으로</b> — 층은 밝은 윗변, 그늘, 그림자로 구분합니다. 홈만 채움 틴트(회색 기운)를 갖고, 볼록과 표면은 불투명, 유리는 뒤를 비춥니다.</>} /></li>
        <li><L en={<><b>Motion keeps the level</b> — a drop that stretches and clings, a menu that blooms open: these happen within one level. The level changes only when an overlay opens.</>}
          ko={<><b>움직임은 층을 바꾸지 않음</b> — 늘어나고 달라붙는 물방울, 메뉴가 피어나는 움직임은 같은 층 안에서 일어납니다. 층이 바뀌는 것은 오버레이가 열릴 때뿐입니다.</>} /></li>
        <li><L en={<><b>High contrast</b> — depth tokens become outlines: 1 px on grooves and fields, 1.5 px on thumbs and selected things.</>}
          ko={<><b>고대비</b> — 깊이 토큰이 윤곽선으로 바뀝니다(홈과 입력란 1px, 손잡이와 선택한 것 1.5px).</>} /></li>
        <li><L en={<><b>Groove style</b> — with <Code>{'createTheme({ grooves: "flat" })'}</Code> grooves become a flat tint with no inner shade. Only grooves change (Inset or Flat in the display settings at the top).</>}
          ko={<><b>홈 모양</b> — <Code>{'createTheme({ grooves: "flat" })'}</Code>이면 홈이 안쪽 그늘 없는 평평한 틴트가 됩니다. 바뀌는 것은 홈뿐입니다(위쪽 표시 설정의 오목·평면).</>} /></li>
        <li className="rules__tokens"><L en={<>Tokens: <Code>--sg-depth-inset</Code> <Code>--sg-depth-raised</Code> <Code>--sg-depth-raised-bg</Code> <Code>--sg-depth-raised-accent</Code> <Code>--sg-depth-sheen</Code> <Code>--sg-depth-sheen-accent</Code> · shadows <Code>--sg-shadow-sm / md / lg</Code> · glass <Code>Glass variant</Code></>}
          ko={<>토큰: <Code>--sg-depth-inset</Code> <Code>--sg-depth-raised</Code> <Code>--sg-depth-raised-bg</Code> <Code>--sg-depth-raised-accent</Code> <Code>--sg-depth-sheen</Code> <Code>--sg-depth-sheen-accent</Code> · 그림자 <Code>--sg-shadow-sm / md / lg</Code> · 유리 <Code>Glass variant</Code></>} /></li>
      </ul>
    </Section>
  );
}

/* corners: radii by role, and the concentric rule for boxes inside boxes */
function Nested({ outer, gap, inner, label, good }: { outer: number; gap: number; inner: number; label: string; good: boolean }) {
  return (
    <div className="corner-demo" data-corners-skip={good ? undefined : ''}>
      <div className="corner-outer" style={{ borderRadius: outer, padding: gap }}>
        <div className="corner-inner" style={{ borderRadius: inner }} />
      </div>
      <span className="corner-cap" data-good={good || undefined}>{good ? '✓' : '✕'} {label}</span>
    </div>
  );
}
const RADII: { role: Pair; token: string; size: string; use: Pair }[] = [
  { role: { en: 'Tiny', ko: '아주 작은 것' }, token: '--sg-radius-xs', size: ' 6', use: { en: 'Table cell highlights, small marks', ko: '표 셀 강조, 작은 표시' } },
  { role: { en: 'Small controls', ko: '작은 컨트롤' }, token: '--sg-radius-sm', size: ' 9', use: { en: 'Calendar chips, small buttons, the selected segment (12 − 3)', ko: '달력 칩, 작은 버튼, 세그먼트의 선택한 칸(12 − 3)' } },
  { role: { en: 'Controls', ko: '컨트롤' }, token: '--sg-radius-md', size: ' 12', use: { en: 'Buttons, fields, segmented controls, steppers, lenses, grid cells', ko: '버튼, 입력란, 세그먼트, 스테퍼, 렌즈, 그리드 칸' } },
  { role: { en: 'Cards', ko: '카드' }, token: '--sg-radius-lg', size: ' 16', use: { en: 'Cards, list groups, menus, wheel columns', ko: '카드, 목록 그룹, 메뉴, 휠의 열' } },
  { role: { en: 'Bars, panels', ko: '바·패널' }, token: '--sg-radius-xl', size: ' 22', use: { en: 'App bars, tab bars, sidebars, action sheets, date panels', ko: '앱 바, 탭 바, 사이드바, 액션 시트, 날짜 패널' } },
  { role: { en: 'Sheets', ko: '시트' }, token: '--sg-radius-2xl', size: ' 28', use: { en: 'Sheets, dialogs', ko: '시트, 대화상자' } },
  { role: { en: 'Capsules', ko: '캡슐' }, token: '--sg-radius-full', size: '', use: { en: 'Chips, toggles, badges, progress bars — a capsule in a capsule is concentric by itself', ko: '칩, 토글, 배지, 진행 막대 — 캡슐 안의 캡슐은 저절로 같은 중심' } },
];
function CornerSection() {
  const t = useT();
  return (
    <Section title={t({ en: 'Corners', ko: '모서리' })} intro={<L
      en="Radius follows role, not size. A box inside another, near its corner, takes the outer radius minus the gap, so the two curves share a centre and the band between them keeps one thickness round the corner."
      ko="반경은 크기가 아니라 역할로 정합니다. 상자 안의 상자가 바깥 모서리 가까이에 있으면 안쪽 반경을 바깥 반경 − 간격으로 맞춥니다. 그러면 두 곡선의 중심이 같아 두 테두리 사이의 띠가 모서리에서도 같은 두께로 이어집니다." />}>
      <Demo center caption={t({ en: 'Outer 22 px, gap 6 px. At 16 px inside, the band keeps its thickness round the corner; left at 22 px, the band thickens at the corner; at 10 px it thins, and the corner looks bent.', ko: '바깥 22px, 간격 6px. 안쪽이 16px이면 띠의 두께가 모서리까지 같고, 22px 그대로면 모서리에서 띠가 두꺼워지며, 10px이면 얇아져 모서리가 꺾여 보입니다.' })}>
        <Stack direction="row" gap={6} wrap justify="center">
          <Nested outer={22} gap={6} inner={16} label="16 = 22 − 6" good />
          <Nested outer={22} gap={6} inner={22} label={t({ en: '22 (unchanged)', ko: '22 (그대로)' })} good={false} />
          <Nested outer={22} gap={6} inner={10} label={t({ en: '10 (too small)', ko: '10 (너무 작음)' })} good={false} />
        </Stack>
      </Demo>
      <Demo col>
        <div className="corner-table">
          <span><b>{t({ en: 'Role', ko: '역할' })}</b></span><span><b>{t({ en: 'Radius', ko: '반경' })}</b></span><span><b>{t({ en: 'Examples', ko: '예' })}</b></span>
          {RADII.map((r) => [
            <span key={`${r.token}-r`}>{t(r.role)}</span>,
            <span key={`${r.token}-t`}><Code>{r.token}</Code>{r.size}</span>,
            <span key={`${r.token}-u`}>{t(r.use)}</span>,
          ])}
        </div>
      </Demo>
      <Demo col>
        <ul className="rules">
          <li><L en={<><b>Concentric</b>: when an inner box sits a gap g from the outer corner and g is smaller than the outer radius R, the inner radius is <b>R − g</b> (at least 4 px). For example: tab bar 22 − 5 = 17, menu 16 − 6 = 10.</>}
            ko={<><b>같은 중심</b>: 안쪽 상자가 바깥 모서리에서 간격 g만큼 떨어져 있고 g가 바깥 반경 R보다 작으면, 안쪽 반경은 <b>R − g</b>(최소 4px)입니다. 예: 탭 바 22 − 5 = 17, 메뉴 16 − 6 = 10.</>} /></li>
          <li><L en={<><b>Far off, its own role</b>: when the gap is larger than the outer radius, the curves cannot look out of line, so the inner box uses its own role's radius (a button in the middle of a panel is 12).</>}
            ko={<><b>멀리 있으면 자기 역할대로</b>: 간격이 바깥 반경보다 크면 두 곡선이 어긋나 보일 일이 없으므로, 안쪽은 자기 역할의 반경을 씁니다(패널 안 가운데의 버튼은 12).</>} /></li>
          <li><L en={<><b>Flush, the outer clips</b>: something that touches the edge with no gap (a card's photo) gets no radius; the outer box clips it.</>}
            ko={<><b>꽉 차면 바깥이 자름</b>: 간격 0으로 붙는 것(카드의 사진)에는 반경을 두지 않고 바깥이 잘라냅니다.</>} /></li>
          <li><L en={<><b>Fitting the outside</b>: when the inner shape is fixed, the outer one fits it. A capsule switch 24 px high (radius 12 px) with an 8 px gap around it gives the outer bar a radius of 12 + 8 = 20 px.</>}
            ko={<><b>바깥을 맞추는 경우</b>: 안쪽이 정해진 모양이면 바깥을 맞춥니다. 높이 24px의 캡슐 스위치(반경 12px) 둘레에 간격 8px을 두면 바깥 바의 반경은 12 + 8 = 20px입니다.</>} /></li>
          <li><L en={<><b>Not fitted to the screen</b>: a bar floating in an area that acts as a screen (a navigation stack, the media viewer) does not follow that area's corner. The bar uses its role's radius (22).</>}
            ko={<><b>화면에는 맞추지 않음</b>: 화면 역할을 하는 영역(내비게이션 스택, 미디어 뷰어)의 모서리에 떠 있는 바를 맞추지 않습니다. 바는 자기 역할의 반경(22)을 씁니다.</>} /></li>
          <li><L en={<><b>CSS</b>: the outer box holds <Code>--_radius</Code>, and the inner one uses <Code>calc(var(--_radius) - gap)</Code>. No radius number is written twice, so the inner follows when the outer changes.</>}
            ko={<><b>CSS</b>: 바깥이 <Code>--_radius</Code>를 갖고, 안쪽은 <Code>calc(var(--_radius) - 간격)</Code>을 씁니다. 반경 숫자를 따로 적지 않아 바깥이 바뀌면 안쪽이 따라옵니다.</>} /></li>
        </ul>
      </Demo>
    </Section>
  );
}

/* a glass panel that scrolls: the glass clips, the element inside it scrolls (#130) */
const GLASS_SCROLL = `<Glass as="aside" style={{ display: 'flex', flexDirection: 'column', height: 480 }}>
  <div style={{ flex: 1, minHeight: 0, overflow: 'auto', padding: 20 }}>
    {/* a long list */}
  </div>
</Glass>`;

export function Material() {
  const t = useT();
  const [scene, setScene] = useState('0');

  const s = Number(scene);
  const [tinted, setTinted] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { box.current?.scrollIntoView({ block: 'nearest' }); }, []);
  const tintLabel = t({ en: 'Tint regular with the background colour', ko: 'regular에 배경 색 스며들게 하기' });
  return (
    <Page title={t({ en: 'Material', ko: '재질' })} intro={<L
      en="Satin glass scatters light evenly instead of bending it, so what is behind shows through softly, the same in every browser. A fixed light from above gives the edge a bright top and a shaded bottom, and a faint sheen spreads where a mouse or pen is. Touch shows no sheen: a finger would cover the spot, and a glow switching on and off under it reads as a flash."
      ko="새틴 유리는 빛을 굴절시키지 않고 고르게 흩뜨려서 뒤가 부드럽게 비치며, 모든 브라우저에서 같은 모습입니다. 위에서 오는 고정된 빛이 테두리의 밝은 윗변과 그늘진 아랫변을 만들고, 마우스·펜 포인터가 있는 곳에 옅은 광택이 번집니다. 터치에는 광택이 없습니다. 손가락이 닿은 자리를 가리고, 그 아래에서 켜졌다 꺼지는 빛은 번쩍임으로 보이기 때문입니다." />}>
      <Section id="variants" refs={['Glass']} title={t({ en: 'Variants', ko: '변형' })} intro={<L
        en="regular · strong (panels) · subtle (secondary surfaces) · clear (over photos). Small text on subtle is hard to read over a bright photo in the dark theme, or a dark one in the light theme: use another variant there. Move the pointer over the cards."
        ko="regular · strong(패널) · subtle(보조 표면) · clear(사진 위). 다크 테마에서 밝은 사진 위나 라이트 테마에서 어두운 사진 위에서는 subtle의 작은 글자가 잘 읽히지 않으니, 그런 곳에는 다른 변형을 쓰세요. 포인터를 카드 위로 움직여 보세요." />}>
        <div ref={box}>
          <Photo scene={s} style={{ borderRadius: 'var(--sg-radius-xl)', padding: 28, minHeight: 320 }}>
            <div style={{ position: 'relative', zIndex: 1, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 16 }}>
              {/* four samples: with the docs' header and sidebar that is the six large glass surfaces the blur
                  budget allows; the tint is a switch on the regular one */}
              {(['regular', 'strong', 'subtle', 'clear'] as const).map((v) => (
                <Glass key={v} variant={v} pressable tint={v === 'regular' && tinted ? sceneTint(s) : undefined} style={{ padding: 18, minHeight: 120, borderRadius: 'var(--sg-radius-xl)' }}>
                  <Stack gap={2}>
                    {v === 'regular' && tinted ? <Sparkles size={18} /> : <MousePointer2 size={18} />}
                    <Text variant="headline" as="h3">{v === 'regular' && tinted ? 'regular + tint' : v}</Text>
                    <Text variant="footnote">{v === 'clear' ? t({ en: 'Controls over photos and video', ko: '사진·영상 위 컨트롤' }) : v === 'strong' ? t({ en: 'Menus, sheets, dialogs', ko: '메뉴, 시트, 대화상자' }) : v === 'subtle' ? t({ en: 'Secondary surfaces', ko: '보조 표면' }) : tinted ? t({ en: 'Glass tinted by the background (useImageTint)', ko: '배경 색이 스며든 유리 (useImageTint)' }) : t({ en: 'Bars, buttons', ko: '바, 버튼' })}</Text>
                  </Stack>
                </Glass>
              ))}
            </div>
          </Photo>
        </div>
        {/* the two controls of the demo in one row under it: the background on the left, the tint on the right */}
        <div className="material-controls">
          <SegmentedControl size="sm" aria-label={t({ en: 'Background scene', ko: '배경 장면' })} value={scene} onChange={setScene} options={[0, 1, 2, 3, 4, 5].map((i) => ({ value: String(i), label: t({ en: `Scene ${i + 1}`, ko: `장면 ${i + 1}` }) }))} />
          <Switch label={tintLabel} checked={tinted} onChange={setTinted} />
        </div>
      </Section>
      <DepthSection />
      <CornerSection />
      <Section title={t({ en: 'Performance rules', ko: '성능 규칙' })} intro={<L
        en="Glass is an expensive effect, so rules keep it in check."
        ko="유리는 비싼 효과라서 규칙으로 제한합니다." />}>
        <Demo col>
          <ul className="rules">
            <li>{t({ en: 'At most three blur layers stacked over any point (a bar, one panel, one sheet), and at most six large glass surfaces on a screen. No full-screen blur; backgrounds are only dimmed.', ko: '한 지점에 겹치는 블러 레이어는 세 개까지(바, 패널 하나, 시트 하나), 화면 하나의 큰 유리 면은 여섯 개까지 둡니다. 전체 화면 블러는 쓰지 않고, 배경은 어둡게만 합니다.' })}</li>
            <li>{t({ en: 'The highlight moves only by transform, the edge light is one mask rather than layers of shadows, and no refraction filter is used.', ko: '하이라이트는 transform으로만 움직이고, 테두리 빛은 그림자를 여러 겹 쌓지 않고 마스크 한 장으로 그리며, 굴절 필터는 쓰지 않습니다.' })}</li>
            <li>{t({ en: 'Glass itself does not scroll: its edge light and highlight would scroll away with the content. To scroll a glass panel, make it a flex column and scroll an element inside it, as sidebars and dialogs do.', ko: '유리 자체는 스크롤하지 않습니다. 테두리 빛과 하이라이트가 내용과 함께 밀려나기 때문입니다. 유리 패널을 스크롤하려면 사이드바나 대화상자처럼 유리를 세로 flex로 두고 안쪽 요소가 스크롤하게 합니다.' })}</li>
          </ul>
          <Snippet lang="tsx">{GLASS_SCROLL}</Snippet>
          <Text variant="subhead" tone="secondary"><Sun size={14} style={{ verticalAlign: '-2px' }} /> {t({ en: 'With Reduce transparency on, glass turns into an opaque surface.', ko: '투명도 줄이기를 켜면 유리가 불투명 표면으로 바뀝니다.' })}</Text>
        </Demo>
      </Section>
    </Page>
  );
}
