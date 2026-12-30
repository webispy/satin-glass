import { Children, isValidElement, type ReactNode } from 'react';
import { DEV } from './utils';
import { blank } from './dev-warning';

/* an icon that brings a name of its own: `<img alt>`, or an svg with a label or a `<title>` */
export const named = (icon: ReactNode): boolean => {
  if (!isValidElement(icon)) return false;
  const p = icon.props as Record<string, unknown>;
  return ![p['aria-label'], p.alt, p.title].every(blank) || Children.toArray(p.children as ReactNode).some((c) => isValidElement(c) && c.type === 'title');
};
/* development only: what to say of an icon's button that nothing names. Its name as it is drawn: the app's own `aria-label`
   or `title` takes the place of the one `label` gives, undefined too */
export const nameless = (own: { 'aria-label'?: string; 'aria-labelledby'?: string; title?: string }, label: unknown, icon: ReactNode, inTooltip: boolean): string | false => {
  if (!DEV || named(icon)) return false;
  const names = ['aria-label' in own ? own['aria-label'] : label, 'title' in own ? own.title : inTooltip ? undefined : label, own['aria-labelledby']];
  return names.every(blank) && 'it has no name for a screen reader: give it a `label` that says what it does (an `aria-label` or a `title` given too takes its place)';
};
