/* Pixel-art icons drawn on a 16 px grid, for the icon size demos (#131): shown at 16 or 32 px every pixel is the same
   size, at 12 or 18 px they come out uneven (crispEdges) or blurred. Each row is a string, '#' a filled pixel; runs of
   pixels become one rect. Their own size is 24 px, so a slot that stopped sizing them would show it (edge.spec.mjs
   measures them at the slot's size). */
import type { SVGProps } from 'react';

function bitmap(rows: string[]) {
  const rects: [number, number, number][] = [];
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      if (row[x] !== '#') continue;
      let w = 1;
      while (row[x + w] === '#') w++;
      rects.push([x, y, w]);
      x += w - 1;
    }
  });
  return rects;
}

function make(rows: string[]) {
  const rects = bitmap(rows);
  return function PixelIcon(props: SVGProps<SVGSVGElement>) {
    return (
      <svg viewBox="0 0 16 16" width={24} height={24} fill="currentColor" shapeRendering="crispEdges" aria-hidden="true" {...props}>
        {rects.map(([x, y, w]) => <rect key={`${x},${y}`} x={x} y={y} width={w} height={1} />)}
      </svg>
    );
  };
}

export const PixelHeart = make([
  '',
  '',
  '  ###    ###',
  ' #####  #####',
  '##############',
  '##############',
  '##############',
  ' ############',
  '  ##########',
  '   ########',
  '    ######',
  '     ####',
  '      ##',
].map((r) => ` ${r}`));

export const PixelKey = make([
  '',
  '',
  '    ####',
  '   ######',
  '  ###  ###',
  '  ##    ##',
  '  ##    ##',
  '  ###  ###',
  '   ######',
  '    ####',
  '     ##',
  '     #####',
  '     ##',
  '     ####',
  '     ##',
]);

export const PixelFolder = make([
  '',
  '',
  ' #####',
  ' ######',
  ' ##############',
  ' ##############',
  ' ##############',
  ' ##############',
  ' ##############',
  ' ##############',
  ' ##############',
  ' ##############',
  ' ##############',
]);

/* the overlay of a composed icon: a small lock on an 8 px grid, drawn at half the wrapper's size in its corner */
export function PixelLockBadge(props: SVGProps<SVGSVGElement>) {
  const rects = bitmap(['  ####', ' #    #', ' #    #', '########', '########', '###  ###', '########', '########']);
  return (
    <svg viewBox="0 0 8 8" width={8} height={8} fill="currentColor" shapeRendering="crispEdges" aria-hidden="true" {...props}>
      {rects.map(([x, y, w]) => <rect key={`${x},${y}`} x={x} y={y} width={w} height={1} />)}
    </svg>
  );
}
