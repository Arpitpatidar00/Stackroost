import type { ExplorerNode, TreemapRect } from './SpaceExplorer.types';

/** Squarified treemap layout: Bruls, Huizing & van Wijk (2000).
 *  Produces a list of positioned rects from a list of nodes and a bounding box.
 *  Nodes are assumed already sorted by allocatedBytes descending. */
export function squarify(
  nodes: ExplorerNode[],
  x: number,
  y: number,
  w: number,
  h: number,
  depth = 0,
): TreemapRect[] {
  if (nodes.length === 0 || w <= 0 || h <= 0) return [];

  const total = nodes.reduce((s, n) => s + Math.max(n.allocatedBytes, 0), 0);
  if (total <= 0) return [];

  const rects: TreemapRect[] = [];
  let remaining = [...nodes];
  let bx = x;
  let by = y;
  let bw = w;
  let bh = h;

  while (remaining.length > 0) {
    const remTotal = remaining.reduce((s, n) => s + Math.max(n.allocatedBytes, 0), 0);
    if (remTotal <= 0) break;

    const isHorizontal = bw >= bh;
    const side = isHorizontal ? bh : bw;
    const { row, rest } = layoutRow(remaining, remTotal, side);
    remaining = rest;

    const rowTotal = row.reduce((s, n) => s + Math.max(n.allocatedBytes, 0), 0);
    const rowRatio = remTotal > 0 ? rowTotal / remTotal : 1;
    const rowSize = (isHorizontal ? bw : bh) * rowRatio;

    let pos = 0;
    for (const node of row) {
      const fraction = rowTotal > 0 ? Math.max(node.allocatedBytes, 0) / rowTotal : 0;
      const nodeSize = side * fraction;

      const rect: TreemapRect = isHorizontal
        ? { node, x: bx, y: by + pos, w: rowSize, h: nodeSize, depth }
        : { node, x: bx + pos, y: by, w: nodeSize, h: rowSize, depth };

      rects.push(rect);
      pos += nodeSize;
    }

    if (isHorizontal) {
      bx += rowSize;
      bw -= rowSize;
    } else {
      by += rowSize;
      bh -= rowSize;
    }
  }

  return rects;
}

/** Determine the best row of items to layout along a side. */
function layoutRow(
  items: ExplorerNode[],
  total: number,
  side: number,
): { row: ExplorerNode[]; rest: ExplorerNode[] } {
  if (items.length <= 1) return { row: items, rest: [] };

  const row: ExplorerNode[] = [items[0]];
  let rowTotal = Math.max(items[0].allocatedBytes, 0);
  let bestAspect = worstAspect(row, rowTotal, total, side);

  for (let i = 1; i < items.length; i++) {
    const candidate = items[i];
    const nextTotal = rowTotal + Math.max(candidate.allocatedBytes, 0);
    const nextRow = [...row, candidate];
    const nextAspect = worstAspect(nextRow, nextTotal, total, side);

    if (nextAspect >= bestAspect) {
      // Aspect ratio got worse or equal; stop here.
      break;
    }

    row.push(candidate);
    rowTotal = nextTotal;
    bestAspect = nextAspect;
  }

  return { row, rest: items.slice(row.length) };
}

/** The worst (highest) aspect ratio in the row.
 *  Lower is better (1.0 = perfectly square). */
function worstAspect(row: ExplorerNode[], rowTotal: number, total: number, side: number): number {
  if (total <= 0 || side <= 0 || rowTotal <= 0) return Infinity;

  const rowLength = (rowTotal / total) * side;
  if (rowLength <= 0) return Infinity;

  let worst = 0;
  for (const node of row) {
    const area = (Math.max(node.allocatedBytes, 0) / total) * (side * side);
    const nodeLength = area / rowLength;
    if (nodeLength <= 0 || rowLength <= 0) continue;
    const aspect = Math.max(rowLength / nodeLength, nodeLength / rowLength);
    if (aspect > worst) worst = aspect;
  }

  return worst;
}
