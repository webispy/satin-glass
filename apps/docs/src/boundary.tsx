/* What the gallery and the reference show in place of a page that failed to load. */
import { Component, type ReactNode } from 'react';
import { Button } from '@satin-glass/react';

/* a page whose code failed to load (a network error while fetching or prefetching it) says so and offers a reload,
   instead of taking the whole docs app down with it. Another page clears it. Not keyed by the page: a page left while
   the next one loads stays mounted, hidden, and must come back as it was (edge cases check it) */
export class PageBoundary extends Component<{ page: string; children: ReactNode }, { failed: boolean; page: string }> {
  state = { failed: false, page: this.props.page };
  static getDerivedStateFromError() { return { failed: true }; }
  static getDerivedStateFromProps(p: { page: string }, s: { failed: boolean; page: string }) { return p.page === s.page ? null : { failed: false, page: p.page }; }
  render() {
    if (!this.state.failed) return this.props.children;
    return <div className="docs__page" role="alert"><p>Couldn’t load this page. · 이 페이지를 불러오지 못했습니다.</p><Button onClick={() => location.reload()}>Reload · 다시 불러오기</Button></div>;
  }
}
