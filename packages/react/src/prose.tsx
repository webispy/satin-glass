/* Prose (#14): rich text the app renders (from Markdown, a CMS or an answer), styled by the library: headings on
   the type scale, paragraphs, lists and task lists, quotes, links (the Link look), inline code and code blocks (the
   Code and CodeBlock looks), tables, pictures, footnotes. No parser is bundled. The styles live in the CSS (class
   "sg-prose", foundation.css), so server-rendered HTML takes them with the class alone; this component only sets
   the class. It adds no role, name or words: the text keeps its own semantics. */
import { forwardRef, type ComponentPropsWithRef, type ComponentPropsWithoutRef, type ElementType } from 'react';
import { cx } from './utils';

export type ProseOwnProps = {
  /** the text size: 'md' (default) is body text with headings from title 2 down, for pages and wide answers; 'sm' is
      callout text with headings a step smaller, for chat bubbles and side panels */
  size?: 'md' | 'sm';
};

export type ProseProps<E extends ElementType = 'div'> = ProseOwnProps & {
  /** the element or component to render (default: a div), whose attributes or options Prose then accepts; it must be
      able to hold block content (not a p, which cannot hold headings or lists) */
  as?: E;
} & Omit<ComponentPropsWithoutRef<E>, keyof ProseOwnProps | 'as'>;

/** Rich text the app renders, styled with the library's typography: put the rendered HTML or elements inside. The same
    styles apply to any element with the class "sg-prose" (plus "sg-prose--sm" for the smaller size). */
export const Prose = /* @__PURE__ */ forwardRef(function Prose<E extends ElementType = 'div'>(
  { as, size = 'md', className, ...rest }: ProseProps<E>, ref: React.Ref<HTMLElement>,
) {
  const Comp = (as ?? 'div') as ElementType;
  return <Comp ref={ref} className={cx('sg-prose', size === 'sm' && 'sg-prose--sm', className)} {...rest} />;
/* the ref follows `as`: an HTMLDivElement by default, the element's (or the component's) own otherwise */
}) as <E extends ElementType = 'div'>(p: ProseProps<E> & { ref?: ComponentPropsWithRef<E>['ref'] }) => React.ReactElement | null;
