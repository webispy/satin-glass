import { Children, cloneElement, Fragment, isValidElement, type ReactElement, type ReactNode } from 'react';

/* the elements among the children, a fragment's in its place, each keyed by its path. The path is joined with ':',
   which Children.toArray writes as '=2' inside an app's own key: a fragment's child cannot take a direct child's key */
export function elements(children: ReactNode, path = ''): ReactElement[] {
  return Children.toArray(children).filter(isValidElement).flatMap((el) =>
    el.type === Fragment ? elements((el.props as { children?: ReactNode }).children, `${path}${String(el.key)}:`) : [path ? cloneElement(el, { key: `${path}${String(el.key)}` }) : el]);
}
