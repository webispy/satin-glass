/* The docs before they were split (one app at the site's root, #/page): what an old link meant, so that the
   introduction can send it to where the same thing is now (home/main.tsx) and the reference can list a page's former
   API tab. Frozen: a page added after the split has no old link. */

/** Each page's API tab, page id → the exports it listed (components, then types), in the order it listed them. */
export const LEGACY_API: Record<string, string[]> = {
  buttons: ['Button', 'IconButton', 'ButtonGroup'],
  inputs: ['TextField', 'NumberField', 'SearchField', 'Switch', 'Slider', 'Stepper', 'SegmentedControl', 'Chip', 'SegmentOption'],
  selection: ['Checkbox', 'RadioGroup', 'Radio', 'ChoiceList', 'Select', 'Combobox', 'DatePicker', 'Calendar', 'DateRangePicker', 'RangeCalendar', 'TimePicker', 'TimeWheel', 'WeekdayPicker', 'SelectOption', 'ChoiceOption'],
  navigation: ['TabBar', 'TabBarAction', 'Tabs', 'Pagination', 'AppBar', 'ScrollFade', 'Sidebar', 'SidebarItem', 'SidebarSection', 'PageControl'],
  lists: ['List', 'ListItem', 'ListSection', 'KeyValueList', 'AttachmentCard', 'NavigationStack', 'NavigationPage', 'Card', 'CardMedia', 'CardBody', 'Avatar', 'AvatarGroup', 'Badge', 'BadgeAnchor', 'Progress', 'Spinner'],
  feedback: ['Tag', 'Banner', 'EmptyState', 'Tooltip', 'Thinking', 'StreamingCaret', 'StreamStatus'],
  conversation: ['Message', 'MessageCopyButton', 'MessageList', 'Composer', 'ComposerDock'],
  overlays: ['Menu', 'MenuItem', 'MenuRadioGroup', 'MenuLabel', 'Popover', 'Dialog', 'ActionSheet', 'Sheet', 'Drawer', 'ContextMenu', 'Toaster'],
  display: ['AppBar', 'Breadcrumbs', 'Timeline', 'TimelineItem', 'Accordion', 'Skeleton', 'MediaViewer'],
  table: ['DataTable', 'Column', 'ColumnChooser', 'FilterBar'],
  charts: ['Stat', 'Meter', 'LineChart', 'BarChart', 'ScatterChart', 'DonutChart', 'Sparkline', 'BarMeter', 'IntervalPlot'],
  'type': ['Text', 'Link', 'Code', 'CodeBlock', 'Prose'],
};

/** The guides, now in the reference (#/guide/<id>). */
export const LEGACY_GUIDES = ['start', 'theming', 'a11y'];

/** Every other page, now in the gallery under the same hash. */
export const LEGACY_GALLERY = ['material', 'colors', 'type', 'motion', 'buttons', 'inputs', 'selection', 'navigation', 'lists', 'feedback',
  'conversation', 'overlays', 'display', 'table', 'charts', 'showcase', 'dashboard', 'evaluation', 'conversation-example', 'lab', 'a2ui'];

/** What legacyLink reads: a copy of it goes into the introduction's page (prerender.mjs). */
export const LEGACY = { guides: LEGACY_GUIDES, gallery: LEGACY_GALLERY, api: Object.keys(LEGACY_API) };

/** Where an old link at the introduction goes now, by its hash (#/buttons, and #buttons as the old router also took
    it), relative to the introduction and with its query; null: it is no old link, and the introduction shows (its own
    #home-install, a word nobody knows). Its source also goes into the page's inline script, so that both agree:
    nothing from outside the function. */
export function legacyLink(hash: string, query: string, known: typeof LEGACY): string | null {
  const [page = '', sub = '', ...rest] = hash.replace(/^#\/?/, '').split('/');
  const to = (doc: string, at: string) => `./${doc}/${query}#/${at}`;
  if (page === 'spec') return to('reference', sub);
  if (known.guides.includes(page)) return to('reference', `guide/${page}`);
  if (sub === 'api' && known.api.includes(page)) return to('reference', `page/${page}`);
  if (known.gallery.includes(page)) return to('gallery', [page, sub, ...rest].filter(Boolean).join('/'));
  return null;
}
