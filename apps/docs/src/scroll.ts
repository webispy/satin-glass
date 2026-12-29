/* Back and Forward return the reader to where they were. The gallery and the reference draw a page after the hash has
   changed (its code may still be loading), so the browser, which restores the scroll at once, finds the page too short
   and leaves it at the top. Here each history entry is marked (an id in history.state), the scroll of each is kept as
   the reader moves, and it is given back once the entry's page has drawn. In sessionStorage too, so that it holds
   across a reload and the three documents of the site. By the entry, not the hash: two entries may have the same one,
   and going from one to the other changes no hash. */
import { useSyncExternalStore } from 'react';

const STORE = 'sg-docs-scroll', MOST = 60;
/* how long the page's code may take; then, once drawn, how long its height may go on moving (fonts, images, charts
   that measure themselves), and how long it must have stood still for the place to be final */
const LOAD = 10_000, SETTLE = 3_000, STILL = 300;

/* the entries' places, the one used longest ago first: at most MOST of them */
const places = new Map<string, number>();
let entry = '';
/* where to return to, from the moment an entry is reopened until it is done or the reader takes over */
let target: number | null = null;
/* where a restore last put the page. Until the reader moves it from there the entry keeps the place it had, which a
   page that came back shorter could not reach */
const NOWHERE = -9;
let put = NOWHERE;
let stop = () => {};
const readers = new Set<() => void>();

const idOf = (): string | undefined => (history.state as { sgEntry?: string } | null)?.sgEntry;
const mark = () => {
  const id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  history.replaceState({ ...history.state, sgEntry: id }, '');
  return id;
};
const set = (id: string, y: number) => {
  places.delete(id); places.set(id, y);
  for (const old of places.keys()) { if (places.size <= MOST) break; places.delete(old); }
};
const note = () => {
  if (target !== null || Math.abs(scrollY - put) <= 1) return;
  put = NOWHERE; set(entry, scrollY);
};
/* the entry now open, and its place if it has one: the last to be dropped from here on */
const enter = (id: string | undefined) => {
  entry = id ?? mark();   /* no id: a new entry (a link), not one the reader comes back to */
  put = NOWHERE;
  target = places.get(entry) ?? null;
  if (target !== null) set(entry, target);
};
/* what the storage has, on top of what is here: a page the browser kept whole (pageshow) has missed what the documents
   after it wrote, and wrote its own as it left */
const load = () => {
  try {
    for (const [id, y] of JSON.parse(sessionStorage.getItem(STORE) ?? '[]') as [string, number][]) if (Number.isFinite(y)) set(id, y);
  } catch { /* storage off: this document's own entries are still in memory */ }
};
const keep = () => { note(); try { sessionStorage.setItem(STORE, JSON.stringify([...places])); } catch { /* as above */ } };

/** Starts keeping the scroll of each history entry (once per document, before it draws). */
export function keepScroll() {
  if (entry) return;
  history.scrollRestoration = 'manual';
  load();
  enter(idOf());   /* with a place: a reload, or back from another document */
  addEventListener('scroll', note, { passive: true });
  addEventListener('pagehide', keep);
  /* popstate comes before the routers draw the new page (they listen to hashchange), and finds the page still where it
     was; hashchange is for an engine that sends no popstate as a link is followed */
  const moved = () => {
    if (idOf() === entry) return;   /* an address rewritten in place */
    stop(); note();   /* (one left before its place was restored keeps that place) */
    enter(idOf());
    history.scrollRestoration = 'manual';   /* a new entry starts at 'auto' in WebKit */
    readers.forEach((f) => f());
  };
  addEventListener('popstate', moved);
  addEventListener('hashchange', moved);
  addEventListener('pageshow', (e) => { if (e.persisted) { load(); if (places.has(entry)) set(entry, places.get(entry)!); moved(); } });
}

/** The history entry now open: a new value when the reader moves to another, the same hash or not. */
export const useEntry = () => useSyncExternalStore((f) => { readers.add(f); return () => { readers.delete(f); }; }, () => entry);

/** Whether the page now drawing is one the reader comes back to, whose place is to be restored. */
export const returning = () => target !== null;

/* the keys that scroll the page, with any modifier (Shift+Space, Cmd+Up, Ctrl+Home), unless typed into a field */
const SCROLLS = /^( |PageUp|PageDown|Home|End|Arrow(Up|Down|Left|Right))$/;
const scrolls = (e: Event) => e.type !== 'keydown' || (SCROLLS.test((e as KeyboardEvent).key) && !(e.target as Element | null)?.closest?.('input, textarea, select, [contenteditable]'));

/** Called once the entry's page is drawn: brings an entry the reader came back to where it was, and says whether it is
    doing so. Never animated. A reader who scrolls meanwhile (the wheel, a finger, a scrolling key, the scrollbar) is
    left where they are; a press or another key is not a scroll, and does not end it. */
export function restoreScroll(): boolean {
  if (target === null) return false;
  stop();
  const y = target, root = document.documentElement, began = performance.now(), anchor = root.style.overflowAnchor;
  let raf = 0, height = -1, moved = 0, drawn = 0;
  put = NOWHERE;
  const TAKES = ['wheel', 'touchmove', 'keydown'];
  /* stopped for another entry: the target stays pending, so the place of this one stays as it was kept */
  stop = () => {
    cancelAnimationFrame(raf);
    for (const t of TAKES) removeEventListener(t, take, true);
    root.style.overflowAnchor = anchor; stop = () => {};
  };
  const done = () => { stop(); target = null; };
  const take = (e: Event) => { if (scrolls(e)) done(); };
  for (const t of TAKES) addEventListener(t, take, { capture: true, passive: true });
  root.style.overflowAnchor = 'none';   /* the browser's own correction would pass for the reader's scroll */
  const frame = () => {
    const now = performance.now(), end = root.scrollHeight - innerHeight;
    /* moved by something else since the last frame (the scrollbar): theirs. A page grown shorter moves it as well */
    if (put >= 0 && Math.abs(scrollY - put) > 2 && put <= end + 1) { done(); note(); return; }
    /* the page's own code still loading: its place stands empty */
    if (!document.querySelector('main .docs__page') || document.querySelector('main .docs__page:empty')) {
      if (now - began > LOAD) return done();
    } else {
      drawn ||= now;
      if (root.scrollHeight !== height) { height = root.scrollHeight; moved = now; }
      scrollTo({ top: y, behavior: 'instant' });
      put = scrollY;
      const there = Math.abs(put - y) <= 1;
      if ((there && now - moved > STILL && document.fonts.status === 'loaded') || now - drawn > SETTLE) return done();
    }
    raf = requestAnimationFrame(frame);
  };
  frame();
  return true;
}
