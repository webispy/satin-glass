import type { ThemeName } from './index';
import { palette as p } from './palette';

/** Internal. The fill of a rail that shows a value or a state (a slider, a progress bar, a switch, a meter), where the
    theme's own colour is under 3:1 from the empty rail (R-497): the nearest step of the same hue that is clearly over it.
    Light high contrast's danger had 3.16:1 on a grouped page; it takes the same step as the other three.
    A theme that is not here, or a colour it does not name, has none, and the part draws the colour itself. On dark high
    contrast the accent is a deep shade, made for white text: 2.05:1 there, and 1.94:1 on a card. So marks with no text on them draw its
    step too (#918): a tab's line, a timeline's steps, a dot, a Sparkline. That step is also dark enough for the light knob and a
    white tick on it */
export const onRail: Partial<Record<ThemeName, Record<string, string>>> = {
  'light-hc': { success: p.jade[700], warning: p.amber[700], danger: p.ruby[700], info: p.azure[700] },
  'dark-hc': { accent: p.iris[500] },
};
