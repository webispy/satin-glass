/* right to left as the styles draw it: the nearest dir="rtl" (foundation.css, --_sg-flip), not CSS direction alone,
   so a drag or an arrow key moves the way the thumb is drawn. Read at each press and move: a dir changed mid-drag
   turns the mapping with the drawing */
export const drawnRtl = (n: Element) => getComputedStyle(n).getPropertyValue('--_sg-flip').trim() === '-1';
