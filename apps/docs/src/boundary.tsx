/* What the gallery and the reference show in place of a page that failed: one whose code did not come, or one that
   threw as it drew. */
import { Component, type ErrorInfo, type ReactNode } from 'react';
import { Button, Text } from '@satin-glass/react';
import { L } from './i18n';

/* a page's code that did not come. Marked where it is imported, as opposed to a page that threw while drawing. An import()
   fails when its file cannot be fetched, but also when the file came and threw as it ran, or does not parse; only the
   first is known by its words (Chromium's and Firefox's, WebKit's, and Vite's for a stylesheet), and only it is told
   as one of the connection */
const UNFETCHED = /dynamically imported module|^Importing a module script failed|^Unable to preload CSS/i;
class LoadError extends Error {
  unfetched: boolean;
  constructor(cause: unknown) {
    super(cause instanceof Error ? cause.message : String(cause), { cause });
    this.name = 'LoadError'; this.unfetched = cause instanceof Error && UNFETCHED.test(cause.message);
  }
}
/** A page's import(), its failure marked as one of loading. Firefox drops what is still on its way as soon as the reader
    leaves for another document, and the import() fails while this one is still shown: that failure is held back, for a
    while only, since the reader may stay after all (a download, an address that answers with nothing). Listened for
    only while the code loads: a `beforeunload` listener can keep a page out of the back/forward cache. */
export const fetched = async <T,>(code: Promise<T>): Promise<T> => {
  let leaving = false;
  const leave = () => { leaving = true; };
  addEventListener('beforeunload', leave);
  try { return await code.finally(() => removeEventListener('beforeunload', leave)); } catch (e) {
    if (leaving) await new Promise((r) => { setTimeout(r, 10000); });
    throw new LoadError(e);
  }
};

type State = { error: unknown; failed: boolean; stack: string; page: string };

/* a page that fails says so in its place, instead of taking the whole docs app down with it. Another page clears it.
   Not keyed by the page: a page left while the next one loads stays mounted, hidden, and must come back as it was
   (edge cases check it) */
export class PageBoundary extends Component<{ page: string; children: ReactNode }, State> {
  state: State = { error: null, failed: false, stack: '', page: this.props.page };
  static getDerivedStateFromError(error: unknown) { return { failed: true, error, stack: '' }; }
  static getDerivedStateFromProps(p: { page: string }, s: State) { return p.page === s.page ? null : { failed: false, error: null, stack: '', page: p.page }; }
  componentDidCatch(_: unknown, info: ErrorInfo) { this.setState({ stack: info.componentStack ?? '' }); }
  /* drawn again from nothing; the button pressed goes with the message, so the focus goes to the page */
  retry = () => { document.getElementById('content')?.focus(); this.setState({ failed: false, error: null, stack: '' }); };
  render() {
    const { failed, error, stack } = this.state;
    if (!failed) return this.props.children;
    return error instanceof LoadError ? <NotLoaded error={error} /> : <Crashed error={error} stack={stack} retry={this.retry} />;
  }
}

/* the error as the browser and React wrote it, in English: its words, then where it was. Chromium's stack starts with
   the words, the others' does not */
function Details({ error, stack = '' }: { error: unknown; stack?: string }) {
  const words = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
  return (
    <details className="docs__error">
      <summary><L en="Error details" ko="오류 상세 정보" /></summary>
      <pre lang="en" tabIndex={0}>{[words, stack.startsWith(words) ? stack.slice(words.length) : stack].map((x) => x.replace(/^\n+|\s+$/g, '')).filter(Boolean).join('\n')}</pre>
    </details>
  );
}

function NotLoaded({ error }: { error: LoadError }) {
  const { cause, unfetched } = error;
  return (
    <div className="docs__page docs__page--none" role="alert">
      <header>
        <Text variant="display"><L en="Couldn’t load this page" ko="이 페이지를 불러오지 못했습니다" /></Text>
        <Text variant="callout" tone="secondary" as="p" style={{ marginTop: 8 }}>{unfetched
          ? <L en="Its code could not be fetched. Check your connection, then reload." ko="페이지의 코드를 가져오지 못했습니다. 네트워크 연결을 확인한 뒤 다시 불러오세요." />
          : <L en="This page’s code could not be loaded. The other pages still work." ko="페이지의 코드를 불러오는 중에 오류가 발생했습니다. 다른 페이지는 그대로 사용할 수 있습니다." />}</Text>
      </header>
      <Button variant="tinted" onClick={() => location.reload()}><L en="Reload" ko="다시 불러오기" /></Button>
      <Details error={cause} stack={cause instanceof Error ? cause.stack : ''} />
    </div>
  );
}

function Crashed({ error, stack, retry }: { error: unknown; stack: string; retry: () => void }) {
  return (
    <div className="docs__page docs__page--none" role="alert">
      <header>
        <Text variant="display"><L en="This page stopped working" ko="이 페이지가 동작하지 않습니다" /></Text>
        <Text variant="callout" tone="secondary" as="p" style={{ marginTop: 8 }}><L en="An error occurred while rendering this page. The other pages still work." ko="페이지를 렌더링하는 중에 오류가 발생했습니다. 다른 페이지는 그대로 사용할 수 있습니다." /></Text>
      </header>
      <div className="docs__retry">
        <Button variant="tinted" onClick={retry}><L en="Try again" ko="다시 시도" /></Button>
        <Button variant="plain" onClick={() => location.reload()}><L en="Reload" ko="다시 불러오기" /></Button>
      </div>
      <Details error={error} stack={stack} />
    </div>
  );
}
