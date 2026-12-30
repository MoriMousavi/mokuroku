/** Stacking order for record sheets. Later sheets open above earlier ones. */
let nextSheetZIndex = 210;

export function claimSheetZIndex(): number {
  nextSheetZIndex += 10;
  return nextSheetZIndex;
}
