import { forwardRef, useContext, useEffect, useRef, type ButtonHTMLAttributes, type HTMLAttributes, type ReactElement, type ReactNode } from 'react';
import { BadgeSlot } from './badge-slot';
import { cx, dataAttrs, DEV, type DataAttributes, InTooltip, tabStop, useControllable } from './utils';
import { useDevWarning } from './dev-warning';
import { useGlassLight } from './foundation';
import { glassClass } from './glass-class';
import { useBridge } from './use-bridge';
import { useMessages } from './messages';
import { elements } from './elements';
import { rovingKeys } from './roving-keys';
import { nameless } from './icon-name';

export type TabProps = {
  /** `data-*` attributes for the tab's button (role tab), such as a test's hook. A `data-*` prop written straight on
      the Tab (`<Tab data-case="x" />`) is ignored */
  dataAttributes?: DataAttributes;
  /** the value this tab stands for: what TabBar's `value` and `onChange` carry when it is selected */
  value: string;
  /** the tab's text, under its icon; with TabBar's `showLabels={false}` it still names the tab for screen readers */
  label: ReactNode;
  /** the icon above the label */
  icon?: ReactNode;
  /** a mark on the tab's icon, such as a Badge with a count */
  badge?: ReactNode;
  /** the tab cannot be selected: a press, a drag and the arrow keys pass it by */
  disabled?: boolean;
};
/** One tab of a TabBar, written as its child (directly, or in a fragment). TabBar reads its options and draws the
    tab: Tab renders nothing on its own. */
export function Tab(_: TabProps): null {
  /* TabBar reads a Tab's options and never renders it: one that React renders is somewhere else */
  useDevWarning('Tab', 'outside a TabBar', 'it shows nothing here; put it directly in a TabBar, or in a fragment there');
  return null;
}

export type TabBarProps = Omit<HTMLAttributes<HTMLElement>, 'onChange' | 'defaultValue' | 'aria-label' | 'children'> & {
  value?: string; defaultValue?: string; onChange?: (v: string) => void;
  /** the tabs: one or more `Tab` elements, in the order they are shown (TabBar reads their options and draws them; a
      Tab renders nothing on its own) */
  children: ReactElement<TabProps> | readonly ReactElement<TabProps>[];
  /** an action at the end of the bar, after a hairline (e.g. search): a TabBarAction. It is not a tab, so the
      selection never travels to it */
  action?: ReactNode;
  /** the selection can be dragged across the tabs and lands where it is released (off by default: a tap selects) */
  draggable?: boolean;
  /** `false` shows icons only, in a shorter bar; the labels stay for screen readers, and a tab without an icon
      keeps its label visible */
  showLabels?: boolean;
  /** the name of the bar's navigation landmark (default: "Tabs", "탭" in Korean, from the locale) */
  'aria-label'?: string;
};
/* a Tab, known by the two options every Tab must have and not by its type: one written in a server component may
   arrive as a reference that cannot be compared with Tab, and an app's own component with a Tab's options has always
   been read. A field with a `value`, or a component that makes its label inside, is not one */
const isTab = (el: ReactElement): el is ReactElement<TabProps> => typeof el.type !== 'string' && typeof (el.props as Partial<TabProps>).value === 'string' && 'label' in (el.props as object);
const typeName = ({ type }: ReactElement) => (typeof type === 'string' ? type : (type as { displayName?: string } | undefined)?.displayName || (type as { name?: string } | undefined)?.name || 'Component');

export const TabBar = /* @__PURE__ */ forwardRef<HTMLElement, TabBarProps>(function TabBar({ value, defaultValue, onChange, children, action, draggable = false, showLabels = true, className, 'aria-label': labelProp, ...rest }, ref) {
  const words = useMessages(), label = labelProp ?? words.tabs;
  const kids = elements(children), tabs = kids.filter(isTab).map((c) => c.props);
  /* said once per bar in the browser's console, in development only (never from the server) */
  const stray = kids.find((c) => !isTab(c)), strayName = stray && typeName(stray), warned = useRef(false);
  useEffect(() => {
    if (!DEV || !strayName || warned.current) return;
    warned.current = true;
    console.warn(`@satin-glass/react TabBar: <${strayName}> is not a Tab and is left out; pass \`<Tab>\` elements directly or in a fragment (the options of a Tab that a component returns cannot be read)`);
  }, [strayName]);
  const [v, setV] = useControllable(value, defaultValue ?? (tabs.find((t) => !t.disabled) ?? tabs[0])?.value, onChange);
  const bar = useRef<HTMLDivElement>(null), ind = useRef<HTMLSpanElement>(null);
  const lightRef = useGlassLight();
  const index = Math.max(0, tabs.findIndex((t) => t.value === v));
  useBridge(bar, ind, index, (i) => !tabs[i].disabled && setV(tabs[i].value), draggable);
  const stop = tabStop(index, tabs.length, (i) => !!tabs[i].disabled);
  return (
    <nav ref={ref} className={cx('sg-tabbar', !showLabels && 'sg-tabbar--icons', className)} aria-label={label} {...rest}>
      {/* the glass clips; the track inside scrolls when the tabs do not fit (a scrolling glass would drag its rim along) */}
      <div ref={lightRef} className={cx('sg-tabbar__bar', glassClass('regular'))}>
        {/* draggable: the selection is dragged along the track, so a surface swiped away (Drawer) leaves the drag to it;
            the action beside it does not drag, and a swipe from there still moves the drawer */}
        <div ref={bar} role="tablist" data-sg-nodrag={draggable ? '' : undefined} className="sg-tabbar__track" onKeyDown={(e) => rovingKeys(e, tabs.length, index, (i) => setV(tabs[i].value), (i) => !!tabs[i].disabled, false)}>
          <span ref={ind} className="sg-tabbar__indicator" aria-hidden="true" />
          {tabs.map((t, i) => (
            <button {...dataAttrs(t.dataAttributes)} key={t.value} type="button" role="tab" data-sg-item aria-selected={i === index} tabIndex={i === stop ? 0 : -1} disabled={t.disabled} className={cx('sg-tabbar__item', !t.icon && 'sg-tabbar__item--text')} onClick={() => setV(t.value)}>
              {/* the label comes first, so the name is "Saved 3" (as in Tabs and Sidebar), not "3 Saved"; the
                  stylesheet draws the icon above it */}
              <span className="sg-tabbar__label">{t.label}</span>
              <span className="sg-tabbar__icon">{t.icon}<BadgeSlot content={t.badge}>{t.badge}</BadgeSlot></span>
            </button>
          ))}
        </div>
        {action && <><span className="sg-tabbar__divider" aria-hidden="true" />{action}</>}
      </div>
    </nav>
  );
});

export type TabBarActionProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> & {
  /** the icon, the only visible content */
  icon: ReactNode;
  /** the accessible name, also shown as the browser's tooltip (`title`) unless one is given; as a Tooltip's trigger it
      is left out, and the Tooltip shows instead */
  label: string;
};
/** An action in a TabBar's `action` slot: an icon at the end of the bar, on the same glass, pressed like a tab. */
export const TabBarAction = /* @__PURE__ */ forwardRef<HTMLButtonElement, TabBarActionProps>(function TabBarAction({ icon, label, className, ...rest }, ref) {
  const inTooltip = useContext(InTooltip);
  useDevWarning('TabBarAction', 'no name', nameless(rest, label, null, inTooltip));   /* its icon is hidden: no name comes from it */
  return (
    <button ref={ref} type="button" aria-label={label} title={inTooltip ? undefined : label} className={cx('sg-tabbar__action', className)} {...rest}>
      <span className="sg-tabbar__icon" aria-hidden="true">{icon}</span>
    </button>
  );
});
