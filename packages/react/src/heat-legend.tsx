/* The heatmaps' legend for one scale (Heatmap, CalendarHeatmap): five swatches with the six class bounds under their
   edges, a diverging scale's centre over the middle one; or one swatch and its value, when every value is the same. */
import type { Bands } from './heat-scale';

export const heatSwatch = (k: number) => <span key={k} className="sg-heatmap__swatch" data-step={k + 1} />;

export function HeatLegend({ bands, center, format }: { bands: Bands; center: number | null; format: (v: number) => string }) {
  if ('constant' in bands) return (
    <div className="sg-heatmap__legend" data-constant="">
      <div className="sg-heatmap__swatches" aria-hidden="true">{heatSwatch(2)}</div>
      <div className="sg-heatmap__bounds"><span>{format(bands.constant)}</span></div>
    </div>
  );
  return (
    <div className="sg-heatmap__legend">
      {center !== null && <div className="sg-heatmap__center"><span>{format(center)}</span></div>}
      <div className="sg-heatmap__swatches" aria-hidden="true">{[0, 1, 2, 3, 4].map(heatSwatch)}</div>
      <div className="sg-heatmap__bounds">{bands.b.map((v, i) => <span key={i}>{format(v)}</span>)}</div>
    </div>
  );
}
