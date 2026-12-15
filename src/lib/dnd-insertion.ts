/** Layout axis for drop insertion — never infer from item aspect ratio. */
export type DnDAxis = "x" | "y";

/**
 * Pure insertion index (before-position) from geometry.
 * - axis `y` (list): below midpoint → after
 * - axis `x` (spine): RTL → left of midpoint is after (right→left order)
 */
export function insertionIndexFromPoint(params: {
  axis: DnDAxis;
  rtl: boolean;
  index: number;
  rect: { left: number; top: number; width: number; height: number };
  x: number;
  y: number;
}): number {
  const { axis, rtl, index, rect, x, y } = params;
  if (axis === "y") {
    const midY = rect.top + rect.height / 2;
    return index + (y > midY ? 1 : 0);
  }
  const midX = rect.left + rect.width / 2;
  const after = rtl ? x < midX : x > midX;
  return index + (after ? 1 : 0);
}
