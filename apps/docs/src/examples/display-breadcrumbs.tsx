import { Breadcrumbs } from '@satin-glass/react';

export default function Example() {
  return (
    /* each href is a page of your app. The last level is the current page, so it needs none. Over maxItems (5 unless
       set), the middle folds into a "…" button that opens a menu */
    <Breadcrumbs maxItems={4} items={[
      { label: 'Home', href: '#/display' },
      { label: 'Documents', href: '#/display' },
      { label: '2026', href: '#/display' },
      { label: 'Travel plans', href: '#/display' },
      { label: 'Autumn walking route' },
    ]} />
  );
}
